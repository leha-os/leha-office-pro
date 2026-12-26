// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { createEmptySheet, toCellAddress, type SheetData, type WorkbookData } from './types';

const templates: Array<{ name: string; columns: string[]; formulas: Record<number, string>; money: number[] }> = [
  { name: 'Công nợ phải thu', columns: ['Mã KH', 'Khách hàng', 'Số hóa đơn', 'Hạn thanh toán', 'Phải thu', 'Đã thu', 'Còn lại'], formulas: { 6: '=E2-F2' }, money: [4, 5, 6] },
  { name: 'Chấm công tháng', columns: ['Mã NV', 'Họ tên', 'Phòng ban', 'Công chuẩn', 'Công thực tế', 'OT thường', 'OT nghỉ tuần', 'OT lễ', 'Công chênh'], formulas: { 8: '=E2-D2' }, money: [] },
  { name: 'Dự toán chi phí', columns: ['Mã khoản', 'Hạng mục', 'Đơn vị', 'Số lượng', 'Đơn giá', 'Dự toán', 'Thực chi', 'Còn lại'], formulas: { 5: '=D2*E2', 7: '=F2-G2' }, money: [4, 5, 6, 7] },
  { name: 'Theo dõi hóa đơn GTGT', columns: ['Số hóa đơn', 'MST', 'Ngày hóa đơn', 'Đối tác', 'Tiền trước thuế', 'Thuế suất', 'Thuế GTGT', 'Tổng tiền'], formulas: { 6: '=ROUND(E2*F2,0)', 7: '=E2+G2' }, money: [4, 6, 7] },
  { name: 'Đối chiếu sao kê ngân hàng', columns: ['Ngày', 'Mã giao dịch', 'Nội dung', 'Theo sao kê', 'Theo sổ', 'Chênh lệch', 'Người xử lý'], formulas: { 5: '=D2-E2' }, money: [3, 4, 5] },
  { name: 'Kiểm kê tài sản', columns: ['Mã tài sản', 'Tên tài sản', 'Bộ phận', 'Theo sổ', 'Thực tế', 'Chênh lệch', 'Tình trạng'], formulas: { 5: '=E2-D2' }, money: [] },
  { name: 'Kế hoạch dòng tiền', columns: ['Tuần', 'Số dư đầu kỳ', 'Thu dự kiến', 'Chi dự kiến', 'Số dư cuối kỳ', 'Ghi chú'], formulas: { 4: '=B2+C2-D2' }, money: [1, 2, 3, 4] },
  { name: 'Đăng ký và theo dõi phép', columns: ['Mã NV', 'Họ tên', 'Bộ phận', 'Phép đầu kỳ', 'Phép phát sinh', 'Đã nghỉ', 'Còn lại'], formulas: { 6: '=D2+E2-F2' }, money: [] },
  { name: 'Danh sách ứng viên', columns: ['Mã hồ sơ', 'Ứng viên', 'Vị trí', 'Nguồn', 'Vòng hiện tại', 'Ngày hẹn', 'Người phụ trách', 'Kết quả'], formulas: {}, money: [] },
  { name: 'Theo dõi hạn hợp đồng', columns: ['Mã NV', 'Họ tên', 'Loại hợp đồng', 'Ngày bắt đầu', 'Ngày hết hạn', 'Hạn nhắc', 'Trạng thái'], formulas: {}, money: [] },
  { name: 'Tạm ứng và hoàn ứng', columns: ['Mã khoản', 'Người nhận', 'Mục đích', 'Số tạm ứng', 'Số quyết toán', 'Chênh lệch', 'Hạn hoàn ứng'], formulas: { 5: '=D2-E2' }, money: [3, 4, 5] },
  { name: 'Sổ văn bản đến và đi', columns: ['Số văn bản', 'Loại', 'Ngày', 'Nơi gửi', 'Nơi nhận', 'Trích yếu', 'Hạn xử lý', 'Trạng thái'], formulas: {}, money: [] },
];

export const SHEET_TEMPLATE_NAMES = templates.map(({ name }) => name);

export function appendTemplateSheet(workbook: WorkbookData, index: number): WorkbookData {
  const template = templates[index];
  let name = template.name;
  for (let suffix = 2; workbook.sheets.some((sheet) => sheet.name === name); suffix++) name = `${template.name} ${suffix}`;
  const sheet: SheetData = createEmptySheet(name, 32, template.columns.length);
  const formulaEntries = Object.entries(template.formulas);
  template.columns.forEach((heading, col) => {
    sheet.cells[toCellAddress(0, col)] = { raw: heading, style: { bold: true, bg: '#E2E8F0' } };
    sheet.colWidths[col] = Math.max(100, 42 + heading.length * 7);
    for (let row = 1; row <= 24; row++) {
      const formula = formulaEntries.find(([key]) => Number(key) === col)?.[1];
      const format = template.money.includes(col) ? 'currency' : heading === 'Thuế suất' ? 'percent' : /^(Mã|MST|Số hóa đơn)/.test(heading) ? 'text' : 'general';
      sheet.cells[toCellAddress(row, col)] = {
        raw: formula?.replace(/([A-Z])2\b/g, (_, letter: string) => letter + (row + 1)) ?? '',
        style: { format },
      };
    }
  });
  for (const col of template.money) {
    sheet.cells[toCellAddress(25, col)] = {
      raw: `=SUM(${toCellAddress(1, col)}:${toCellAddress(24, col)})`, style: { format: 'currency', bold: true },
    };
  }
  if (template.money.length) sheet.cells.A26 = { raw: 'Tổng', style: { bold: true } };
  return { ...workbook, sheets: [...workbook.sheets, sheet], activeSheetId: sheet.id, updatedAt: new Date().toISOString() };
}
