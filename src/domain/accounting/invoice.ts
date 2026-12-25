// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { defaultRuleEngine, type RegulatoryRuleEngine } from '../rules/engine';
import { normalizeTaxCode, validateVietnameseTaxCode } from '../shared/vietnamese';

export type InvoiceDirection = 'input' | 'output' | 'unknown';
export type InvoiceLifecycle = 'original' | 'adjustment' | 'replacement' | 'adjusted' | 'replaced' | 'cancelled';

export interface InvoiceLineItem {
  lineNo: number;
  nature: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  amountBeforeTax: number;
  taxRateLabel: string;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

export interface ParsedInvoice {
  id: string;
  sourceFileName: string;
  pairedPdfName?: string;
  direction: InvoiceDirection;
  lifecycle: InvoiceLifecycle;
  invoiceFormCode: string; // KHMSHDon
  invoiceSerial: string; // KHHDon
  invoiceNumber: string; // SHDon
  issueDate: string; // YYYY-MM-DD
  currency: string;
  exchangeRate: number;
  paymentMethod: string;
  taxAuthorityCode: string; // MCCQT
  sellerName: string;
  sellerTaxCode: string;
  sellerAddress: string;
  buyerName: string;
  buyerTaxCode: string;
  buyerAddress: string;
  items: InvoiceLineItem[];
  totalBeforeTax: number;
  totalDiscount: number;
  totalTax: number;
  totalPayment: number;
  hasDigitalSignature: boolean;
  signatureCommonName?: string;
  warnings: string[];
  originalXml: string;
  duplicateKey: string;
}

export interface MisaMappingRule {
  taxCode: string;
  partnerCode: string;
  defaultDebitAccount: string;
  defaultCreditAccount: string;
  defaultTaxAccount: string;
  defaultItemCode: string;
  departmentCode: string;
  projectCode: string;
}

function getTagText(parent: Element | Document | null, tagName: string): string {
  if (!parent) return '';
  const el = parent.getElementsByTagName(tagName)[0];
  return el?.textContent?.trim() ?? '';
}

function parseNum(value: string): number {
  const cleaned = value.replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseTaxRate(label: string): number {
  const trimmed = label.trim().toUpperCase();
  if (!trimmed || trimmed === 'KCT' || trimmed === 'KKKNT') return 0;
  const numeric = Number(trimmed.replace('%', ''));
  if (!Number.isFinite(numeric)) return 0;
  return numeric > 1 ? numeric / 100 : numeric;
}

function inferLifecycle(ttChung: Element | null, rawXml: string): InvoiceLifecycle {
  const tchatText = getTagText(ttChung, 'TChat').toLowerCase();
  const thDon = getTagText(ttChung, 'THDon').toLowerCase();
  const lq = ttChung?.getElementsByTagName('TTHDLQuan')[0];
  const lqType = getTagText(lq ?? null, 'TCHDon');

  if (thDon.includes('hủy') || tchatText.includes('hủy')) return 'cancelled';
  if (lqType === '1' || thDon.includes('thay thế') || rawXml.includes('<TCHDon>1</TCHDon>')) return 'replacement';
  if (lqType === '2' || thDon.includes('điều chỉnh') || rawXml.includes('<TCHDon>2</TCHDon>')) return 'adjustment';
  return 'original';
}

export function parseInvoiceXml(
  xmlText: string,
  fileName: string,
  companyTaxCode: string,
  ruleEngine: RegulatoryRuleEngine = defaultRuleEngine
): { ok: boolean; invoice?: ParsedInvoice; error?: string } {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const parserErr = doc.getElementsByTagName('parsererror')[0];
    if (parserErr) {
      return { ok: false, error: `Invalid XML in ${fileName}: ${parserErr.textContent?.slice(0, 140) ?? 'Parse error'}` };
    }

    const ttChung = doc.getElementsByTagName('TTChung')[0] ?? null;
    const nBan = doc.getElementsByTagName('NBan')[0] ?? null;
    const nMua = doc.getElementsByTagName('NMua')[0] ?? null;
    const tToan = doc.getElementsByTagName('TToan')[0] ?? null;

    if (!ttChung && !nBan && !nMua) {
      return { ok: false, error: `${fileName} does not match Vietnamese e-invoice XML structure (<TTChung>/<NBan>/<NMua>).` };
    }

    const invoiceFormCode = getTagText(ttChung, 'KHMSHDon');
    const invoiceSerial = getTagText(ttChung, 'KHHDon');
    const invoiceNumber = getTagText(ttChung, 'SHDon');
    const rawDate = getTagText(ttChung, 'NLap');
    const issueDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : rawDate;

    const sellerTaxCode = normalizeTaxCode(getTagText(nBan, 'MST'));
    const buyerTaxCode = normalizeTaxCode(getTagText(nMua, 'MST'));
    const normalizedCompany = normalizeTaxCode(companyTaxCode);

    let direction: InvoiceDirection = 'unknown';
    if (normalizedCompany) {
      if (sellerTaxCode === normalizedCompany) direction = 'output';
      else if (buyerTaxCode === normalizedCompany) direction = 'input';
    }

    const itemNodes = Array.from(doc.getElementsByTagName('HHDVu'));
    const items: InvoiceLineItem[] = itemNodes.map((node, idx) => {
      const qty = parseNum(getTagText(node, 'SLuong'));
      const price = parseNum(getTagText(node, 'DGia'));
      const discount = parseNum(getTagText(node, 'STCKhau'));
      const beforeTax = parseNum(getTagText(node, 'ThTien')) || Math.max(0, qty * price - discount);
      const rateLabel = getTagText(node, 'TSuat') || '0%';
      const taxRate = parseTaxRate(rateLabel);
      const taxAmtNode = getTagText(node, 'TThue');
      const taxAmount = taxAmtNode ? parseNum(taxAmtNode) : Math.round(beforeTax * taxRate);

      return {
        lineNo: Number(getTagText(node, 'STT')) || idx + 1,
        nature: getTagText(node, 'TChat') || '1',
        itemCode: getTagText(node, 'MHHDVu'),
        itemName: getTagText(node, 'THHDVu'),
        unit: getTagText(node, 'DVTinh'),
        quantity: qty,
        unitPrice: price,
        discount,
        amountBeforeTax: beforeTax,
        taxRateLabel: rateLabel,
        taxRate,
        taxAmount,
        totalAmount: beforeTax + taxAmount,
      };
    });

    const sumBeforeTax = items.reduce((s, x) => s + x.amountBeforeTax, 0);
    const sumTax = items.reduce((s, x) => s + x.taxAmount, 0);

    const totalBeforeTax = parseNum(getTagText(tToan, 'TgTCThue')) || sumBeforeTax;
    const totalDiscount = parseNum(getTagText(tToan, 'TTCKTMai'));
    const totalTax = parseNum(getTagText(tToan, 'TgTThue')) || sumTax;
    const totalPayment = parseNum(getTagText(tToan, 'TgTTTBSo')) || totalBeforeTax + totalTax;

    const sigNodes = doc.getElementsByTagName('SignatureValue');
    const certNodes = doc.getElementsByTagName('X509SubjectName');
    const hasDigitalSignature = sigNodes.length > 0 && (sigNodes[0].textContent?.trim().length ?? 0) > 10;
    const signatureCommonName = certNodes[0]?.textContent?.trim() || undefined;

    const warnings: string[] = [];
    if (!hasDigitalSignature) {
      warnings.push('Không tìm thấy thẻ chữ ký số (<SignatureValue>) trong XML.');
    }
    if (sellerTaxCode && !validateVietnameseTaxCode(sellerTaxCode).valid) {
      warnings.push(`MST người bán không hợp lệ (${sellerTaxCode}).`);
    }
    if (buyerTaxCode && !validateVietnameseTaxCode(buyerTaxCode).valid) {
      warnings.push(`MST người mua không hợp lệ (${buyerTaxCode}).`);
    }
    if (Math.abs(totalBeforeTax + totalTax - totalPayment) > 5) {
      warnings.push('Lệch số học giữa tiền hàng + tiền thuế và tổng thanh toán.');
    }
    if (direction === 'input' && issueDate) {
      const vatRule = ruleEngine.resolveVatRule(issueDate);
      if (totalPayment >= vatRule.nonCashPaymentThresholdVnd) {
        const pm = getTagText(ttChung, 'HTTToan').toLowerCase();
        if (pm.includes('tiền mặt') && !pm.includes('chuyển khoản')) {
          warnings.push(
            `Tổng thanh toán >= ${vatRule.nonCashPaymentThresholdVnd.toLocaleString('vi-VN')} đ (theo ${vatRule.legalBasis.documentNumber}) nhưng hình thức ghi tiền mặt — kiểm tra điều kiện khấu trừ.`
          );
        }
      }
    }
    if (direction === 'unknown' && normalizedCompany) {
      warnings.push(`MST doanh nghiệp (${normalizedCompany}) không khớp cả người bán lẫn người mua.`);
    }

    const duplicateKey = `${sellerTaxCode}|${invoiceFormCode}|${invoiceSerial}|${invoiceNumber}`.toUpperCase();

    return {
      ok: true,
      invoice: {
        id: `inv-${Math.random().toString(36).slice(2, 10)}`,
        sourceFileName: fileName,
        direction,
        lifecycle: inferLifecycle(ttChung, xmlText),
        invoiceFormCode,
        invoiceSerial,
        invoiceNumber,
        issueDate,
        currency: getTagText(ttChung, 'DVTTe') || 'VND',
        exchangeRate: parseNum(getTagText(ttChung, 'TGia')) || 1,
        paymentMethod: getTagText(ttChung, 'HTTToan'),
        taxAuthorityCode: getTagText(doc, 'MCCQT'),
        sellerName: getTagText(nBan, 'Ten'),
        sellerTaxCode,
        sellerAddress: getTagText(nBan, 'DChi'),
        buyerName: getTagText(nMua, 'Ten'),
        buyerTaxCode,
        buyerAddress: getTagText(nMua, 'DChi'),
        items,
        totalBeforeTax,
        totalDiscount,
        totalTax,
        totalPayment,
        hasDigitalSignature,
        signatureCommonName,
        warnings,
        originalXml: xmlText,
        duplicateKey,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : `Failed to parse ${fileName}` };
  }
}

export function detectDuplicateInvoices(invoices: ParsedInvoice[]): Set<string> {
  const counts = new Map<string, number>();
  for (const inv of invoices) {
    if (!inv.invoiceNumber) continue;
    counts.set(inv.duplicateKey, (counts.get(inv.duplicateKey) ?? 0) + 1);
  }
  const dupes = new Set<string>();
  for (const inv of invoices) {
    if ((counts.get(inv.duplicateKey) ?? 0) > 1) {
      dupes.add(inv.id);
    }
  }
  return dupes;
}

export function pairInvoicesWithPdfs(invoices: ParsedInvoice[], pdfFileNames: string[]): ParsedInvoice[] {
  const normalizedPdfs = pdfFileNames.map((name) => ({
    raw: name,
    stem: name.replace(/\.pdf$/i, '').toLowerCase(),
  }));
  return invoices.map((inv) => {
    const xmlStem = inv.sourceFileName.replace(/\.xml$/i, '').toLowerCase();
    const exact = normalizedPdfs.find((p) => p.stem === xmlStem);
    const byNumber = inv.invoiceNumber
      ? normalizedPdfs.find((p) => p.stem.includes(inv.invoiceNumber.toLowerCase()) && p.stem.includes(inv.invoiceSerial.toLowerCase()))
      : undefined;
    const hit = exact ?? byNumber;
    return hit ? { ...inv, pairedPdfName: hit.raw } : inv;
  });
}

export function buildMisaPurchaseRows(
  invoices: ParsedInvoice[],
  rules: MisaMappingRule[],
  targetPlatform: 'MISA_AMIS' | 'MISA_SME'
): Record<string, string | number>[] {
  const ruleMap = new Map(rules.map((r) => [normalizeTaxCode(r.taxCode), r]));
  const rows: Record<string, string | number>[] = [];

  for (const inv of invoices.filter((i) => i.direction !== 'output' && i.lifecycle !== 'cancelled')) {
    const mapRule = ruleMap.get(inv.sellerTaxCode);
    const docDate = inv.issueDate;
    const voucherNo = `MH-${inv.invoiceSerial}-${inv.invoiceNumber}`;
    const lineList = inv.items.length
      ? inv.items
      : [
          {
            lineNo: 1,
            nature: '1',
            itemCode: '',
            itemName: 'Hàng hóa/dịch vụ theo hóa đơn',
            unit: 'Lần',
            quantity: 1,
            unitPrice: inv.totalBeforeTax,
            discount: 0,
            amountBeforeTax: inv.totalBeforeTax,
            taxRateLabel: '',
            taxRate: 0,
            taxAmount: inv.totalTax,
            totalAmount: inv.totalPayment,
          },
        ];

    for (const item of lineList) {
      rows.push({
        'Nền tảng': targetPlatform,
        'Ngày hạch toán': docDate,
        'Ngày chứng từ': docDate,
        'Số chứng từ': voucherNo,
        'Mẫu số HĐ': inv.invoiceFormCode,
        'Ký hiệu HĐ': inv.invoiceSerial,
        'Số hóa đơn': inv.invoiceNumber,
        'Ngày hóa đơn': inv.issueDate,
        'Mã nhà cung cấp': mapRule?.partnerCode || inv.sellerTaxCode,
        'Tên nhà cung cấp': inv.sellerName,
        'MST nhà cung cấp': inv.sellerTaxCode,
        'Mã hàng': item.itemCode || mapRule?.defaultItemCode || 'DV-KHAC',
        'Tên hàng': item.itemName,
        'TK Nợ': mapRule?.defaultDebitAccount || '6422',
        'TK Có': mapRule?.defaultCreditAccount || '331',
        'TK Thuế GTGT': mapRule?.defaultTaxAccount || '1331',
        'ĐVT': item.unit,
        'Số lượng': item.quantity,
        'Đơn giá': item.unitPrice,
        'Thành tiền': item.amountBeforeTax,
        'Thuế suất GTGT': item.taxRateLabel,
        'Tiền thuế GTGT': item.taxAmount,
        'Tổng thanh toán': item.totalAmount,
        'Phòng ban': mapRule?.departmentCode || '',
        'Dự án / Công trình': mapRule?.projectCode || '',
      });
    }
  }
  return rows;
}
