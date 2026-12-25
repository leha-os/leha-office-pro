// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import type { ParsedInvoice } from '../accounting/invoice';
import { defaultRuleEngine } from '../rules/engine';
import type { AuditFormulaIssue } from '../spreadsheet/formulaEngine';
import { formatVnd } from '../shared/types';

export interface LocalAssistantContext {
  activeModule: string;
  sheetName?: string;
  formulaIssues?: AuditFormulaIssue[];
  invoices?: ParsedInvoice[];
  documentPreview?: string;
}

export interface AssistantReply {
  mode: 'local-offline';
  title: string;
  body: string;
  citations?: string[];
  suggestedFormula?: string;
}

const FORMULA_CATALOG: Array<{ keywords: string[]; formula: string; explanation: string }> = [
  {
    keywords: ['xlookup', 'tra cứu', 'tìm kiếm', 'lookup'],
    formula: '=XLOOKUP(A2, DanhMuc!A:A, DanhMuc!B:B, "Không tìm thấy")',
    explanation: 'Tra cứu giá trị A2 trong cột A của sheet DanhMuc và trả về cột tương ứng ở cột B, không phụ thuộc thứ tự sắp xếp.',
  },
  {
    keywords: ['sumifs', 'tổng có điều kiện', 'cộng nhiều điều kiện'],
    formula: '=SUMIFS(D2:D100, B2:B100, "Mua vào", C2:C100, "8%")',
    explanation: 'Tính tổng cột D khi thỏa mãn đồng thời nhiều điều kiện ở cột B và cột C.',
  },
  {
    keywords: ['đọc số', 'thành chữ', 'vn_words', 'bằng chữ'],
    formula: '=VN_WORDS(E10, "VND")',
    explanation: 'Hàm mở rộng của LEHA Office Pro: chuyển số tiền sang chữ tiếng Việt đúng chuẩn kế toán.',
  },
  {
    keywords: ['vat', 'gtgt', 'trước thuế', 'sau thuế'],
    formula: '=VAT_FROM_GROSS(E2, 0.08)',
    explanation: 'Tách nhanh tiền thuế GTGT từ tổng thanh toán đã gồm thuế (ví dụ 8% hoặc 10%).',
  },
  {
    keywords: ['duy nhất', 'unique', 'lọc trùng'],
    formula: '=UNIQUE(A2:A100)',
    explanation: 'Trích xuất danh sách giá trị duy nhất không trùng lặp từ vùng chọn.',
  },
  {
    keywords: ['lãi vay', 'pmt', 'trả góp'],
    formula: '=PMT(0.09/12, 60, 1000000000)',
    explanation: 'Tính khoản trả góp cố định mỗi tháng (gốc + lãi) cho khoản vay 1 tỷ, lãi 9%/năm, kỳ hạn 60 tháng.',
  },
  {
    keywords: ['khấu hao', 'sln'],
    formula: '=SLN(120000000, 0, 36)',
    explanation: 'Tính mức khấu hao đường thẳng đều hàng kỳ theo nguyên giá, giá trị thanh lý và số kỳ sử dụng.',
  },
];

/**
 * Deterministic offline assistant. Never sends company accounting, payroll, or contract data off-device.
 */
export function runLocalAssistant(query: string, ctx: LocalAssistantContext): AssistantReply {
  const q = query.trim().toLowerCase();

  if (!q) {
    return {
      mode: 'local-offline',
      title: 'Trợ lý nội bộ (Offline 100%)',
      body: 'Hỏi về công thức Excel, kiểm tra lỗi bảng tính, tóm tắt hóa đơn đã nhập hoặc tra cứu quy định thuế/lao động theo ngày hiệu lực. Không có dữ liệu nào bị gửi ra khỏi máy.',
    };
  }

  // Formula help / generator
  const hitFormula = FORMULA_CATALOG.find((item) => item.keywords.some((k) => q.includes(k)));
  if (hitFormula || q.includes('công thức') || q.includes('hàm')) {
    const pick = hitFormula ?? FORMULA_CATALOG[0];
    return {
      mode: 'local-offline',
      title: 'Gợi ý & giải thích công thức',
      body: pick.explanation,
      suggestedFormula: pick.formula,
    };
  }

  // Invoice diagnostics
  if (q.includes('hóa đơn') || q.includes('bất thường') || q.includes('sai lệch') || q.includes('đối soát')) {
    const invoices = ctx.invoices ?? [];
    if (!invoices.length) {
      return {
        mode: 'local-offline',
        title: 'Phân tích hóa đơn',
        body: 'Chưa có hóa đơn XML nào được nạp trong phiên làm việc. Vào phân hệ Kế toán → Hóa đơn điện tử để kéo thả file XML/ZIP.',
      };
    }
    const inputSum = invoices.filter((i) => i.direction === 'input').reduce((s, i) => s + i.totalPayment, 0);
    const outputSum = invoices.filter((i) => i.direction === 'output').reduce((s, i) => s + i.totalPayment, 0);
    const warnCount = invoices.filter((i) => i.warnings.length > 0).length;
    const noSig = invoices.filter((i) => !i.hasDigitalSignature).length;
    return {
      mode: 'local-offline',
      title: `Tổng hợp ${invoices.length} hóa đơn đang mở`,
      body: `• Tổng mua vào: ${formatVnd(inputSum, true)}\n• Tổng bán ra: ${formatVnd(outputSum, true)}\n• Hóa đơn có cảnh báo cần rà soát: ${warnCount}\n• Hóa đơn chưa thấy thẻ chữ ký số: ${noSig}`,
    };
  }

  // Formula audit diagnostics
  if (q.includes('lỗi') || q.includes('vòng lặp') || q.includes('bảng tính')) {
    const issues = ctx.formulaIssues ?? [];
    if (!issues.length) {
      return {
        mode: 'local-offline',
        title: 'Kiểm toán công thức bảng tính',
        body: `Không phát hiện lỗi công thức hoặc tham chiếu vòng lặp trong workbook hiện tại${ctx.sheetName ? ` (${ctx.sheetName})` : ''}.`,
      };
    }
    const lines = issues.slice(0, 8).map((i) => `• ${i.sheetName}!${i.address}: ${i.error} — ${i.message}`).join('\n');
    return {
      mode: 'local-offline',
      title: `Phát hiện ${issues.length} cảnh báo công thức`,
      body: lines,
    };
  }

  // Legal citation search
  const articles = defaultRuleEngine.searchArticles(q, 'ALL');
  if (articles.length > 0) {
    const top = articles.slice(0, 3);
    return {
      mode: 'local-offline',
      title: `Tra cứu pháp lý (${articles.length} kết quả)`,
      body: top.map((a) => `• [${a.documentNumber}] ${a.title}\n  Hiệu lực từ: ${a.effectiveFrom}\n  ${a.summary}`).join('\n\n'),
      citations: top.map((a) => `${a.documentNumber} — ${a.sourceUrl}`),
    };
  }

  // Document summary
  if ((q.includes('tóm tắt') || q.includes('văn bản')) && ctx.documentPreview) {
    const words = ctx.documentPreview.trim().split(/\s+/).filter(Boolean).length;
    const excerpt = ctx.documentPreview.trim().slice(0, 320);
    return {
      mode: 'local-offline',
      title: 'Tóm tắt văn bản đang mở (cục bộ)',
      body: `Số từ ước tính: ${words} từ.\n\nTrích đoạn mở đầu:\n${excerpt}${ctx.documentPreview.length > 320 ? '...' : ''}`,
    };
  }

  return {
    mode: 'local-offline',
    title: 'Không tìm thấy khớp trực tiếp (Chế độ Offline)',
    body: 'Thử từ khóa cụ thể hơn như: "XLOOKUP", "SUMIFS", "VN_WORDS", "kiểm tra lỗi bảng tính", "phân tích hóa đơn", "giảm trừ gia cảnh", "GTGT 8%", hoặc "Nghị định 30". Để hỏi đáp ngôn ngữ tự nhiên nâng cao, bạn có thể chủ động cấu hình API cá nhân (mặc định tắt để bảo mật dữ liệu).',
  };
}
