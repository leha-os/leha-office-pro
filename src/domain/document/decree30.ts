// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0

export type Decree30DocType = 'cong-van' | 'quyet-dinh' | 'thong-bao' | 'to-trinh' | 'bien-ban' | 'hop-dong-ld' | 'thu-moi'
  | 'ban-giao' | 'doi-chieu-cong-no' | 'de-nghi-thanh-toan' | 'xac-nhan-cong-tac'
  | 'nghi-phep' | 'danh-gia-thu-viec' | 'yeu-cau-tuyen-dung' | 'tam-ung' | 'kiem-ke' | 'luan-chuyen-ho-so';

export interface DocumentTemplate {
  id: Decree30DocType;
  label: string;
  issuingOrg: string;
  docNumber: string;
  placeAndDate: string;
  title: string;
  subject: string;
  bodyParagraphs: string[];
  recipients: string[];
  signerRole: string;
  signerName: string;
  marginsMm: { top: number; bottom: number; left: number; right: number };
}

function internalTemplate(
  id: Decree30DocType, label: string, title: string, subject: string, bodyParagraphs: string[],
): DocumentTemplate {
  return {
    id, label, title, subject, bodyParagraphs,
    issuingOrg: '{{ten_cong_ty}}', docNumber: 'Số: {{so_van_ban}}',
    placeAndDate: '{{dia_danh}}, ngày {{ngay_lap}}', recipients: ['- Bộ phận liên quan;', '- Lưu hồ sơ.'],
    signerRole: '{{chuc_danh_nguoi_ky}}', signerName: '{{nguoi_ky}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  };
}

export const DECREE30_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'cong-van',
    label: 'Công văn hành chính',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: .../CV-HC',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: '',
    subject: 'V/v {{noi_dung_trich_yeu}}',
    bodyParagraphs: [
      'Kính gửi: {{nguoi_nhan}}.',
      'Căn cứ tình hình hoạt động sản xuất kinh doanh và các quy định pháp luật hiện hành,',
      '{{ten_cong_ty}} trân trọng thông báo/đề nghị Quý cơ quan/Quý đơn vị xem xét nội dung sau: ...',
      'Kính mong Quý đơn vị phối hợp thực hiện. Trân trọng cảm ơn./.',
    ],
    recipients: ['- Như trên;', '- Ban Giám đốc (để b/c);', '- Lưu: VT, HC.'],
    signerRole: 'GIÁM ĐỐC',
    signerName: '{{ten_giam_doc}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'quyet-dinh',
    label: 'Quyết định nội bộ',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: .../QĐ-GĐ',
    placeAndDate: 'Hà Nội, ngày ... tháng ... năm 2026',
    title: 'QUYẾT ĐỊNH',
    subject: 'Về việc {{tieu_de_quyet_dinh}}',
    bodyParagraphs: [
      'Căn cứ Bộ luật Lao động và Điều lệ tổ chức hoạt động của Công ty;',
      'Xét đề nghị của Trưởng phòng Hành chính - Nhân sự;',
      'QUYẾT ĐỊNH:',
      'Điều 1. {{noi_dung_dieu_1}}',
      'Điều 2. Quyết định này có hiệu lực kể từ ngày {{ngay_hieu_luc}}.',
      'Điều 3. Các phòng/ban liên quan và Ông/Bà {{ho_ten}} chịu trách nhiệm thi hành Quyết định này./.',
    ],
    recipients: ['- Như Điều 3;', '- Lưu: VT, NS.'],
    signerRole: 'GIÁM ĐỐC',
    signerName: '{{ten_giam_doc}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'thong-bao',
    label: 'Thông báo',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: .../TB-HC',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: 'THÔNG BÁO',
    subject: 'Về việc {{noi_dung_thong_bao}}',
    bodyParagraphs: [
      'Ban Giám đốc Công ty trân trọng thông báo tới toàn thể cán bộ, nhân viên về nội dung sau:',
      '1. Thời gian áp dụng: ...',
      '2. Phạm vi thực hiện: Toàn bộ các phòng ban và bộ phận trực thuộc.',
      'Đề nghị các bộ phận nghiêm túc phối hợp triển khai thực hiện./.',
    ],
    recipients: ['- Ban Giám đốc;', '- Toàn thể CBNV;', '- Lưu: VT, HC.'],
    signerRole: 'GIÁM ĐỐC',
    signerName: '{{ten_giam_doc}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'to-trinh',
    label: 'Tờ trình',
    issuingOrg: 'PHÒNG KẾ TOÁN - TÀI CHÍNH',
    docNumber: 'Số: .../TTr-TCKT',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: 'TỜ TRÌNH',
    subject: 'Về việc phê duyệt {{noi_dung_de_xuat}}',
    bodyParagraphs: [
      'Kính gửi: Ban Giám đốc Công ty.',
      '1. Sự cần thiết: ...',
      '2. Nội dung đề xuất và dự toán chi phí: ...',
      '3. Kiến nghị: Kính trình Ban Giám đốc xem xét, phê duyệt./.',
    ],
    recipients: ['- Như trên;', '- Lưu: VT, KT.'],
    signerRole: 'TRƯỞNG PHÒNG',
    signerName: '{{ten_truong_phong}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'bien-ban',
    label: 'Biên bản họp/điều chỉnh HĐ',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: .../BB-HĐĐT',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: 'BIÊN BẢN',
    subject: 'Về việc {{noi_dung_bien_ban}}',
    bodyParagraphs: [
      'Hôm nay, ngày ... tháng ... năm 2026, chúng tôi gồm có:',
      'Bên A (Bên bán): {{ten_ben_a}} - MST: {{mst_ben_a}}',
      'Bên B (Bên mua): {{ten_ben_b}} - MST: {{mst_ben_b}}',
      'Hai bên thống nhất lập biên bản xác nhận nội dung điều chỉnh/sai sót theo quy định hiện hành.',
      'Biên bản được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản./.',
    ],
    recipients: ['- Bên A;', '- Bên B;', '- Lưu: KT.'],
    signerRole: 'ĐẠI DIỆN CÁC BÊN',
    signerName: '',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'hop-dong-ld',
    label: 'Hợp đồng lao động (Mail Merge)',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: {{ma_nv}}/2026/HĐLĐ',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: 'HỢP ĐỒNG LAO ĐỘNG',
    subject: 'Xác định thời hạn/Không xác định thời hạn',
    bodyParagraphs: [
      'Người sử dụng lao động: {{ten_cong_ty}} (MST: {{mst_cong_ty}}).',
      'Người lao động: Ông/Bà {{ho_ten}} — CCCD: {{cccd}} — Chức danh: {{chuc_vu}}.',
      'Phòng ban: {{phong_ban}}.',
      'Điều 1. Thời hạn và công việc hợp đồng: Thực hiện theo mô tả công việc tại bộ phận {{phong_ban}}.',
      'Điều 2. Chế độ làm việc và tiền lương: Mức lương gộp thỏa thuận {{luong}} đồng/tháng.',
      'Điều 3. Nghĩa vụ bảo hiểm và thuế TNCN thực hiện theo quy định pháp luật hiện hành./.',
    ],
    recipients: ['- Người lao động;', '- Lưu: NS.'],
    signerRole: 'NGƯỜI SỬ DỤNG LAO ĐỘNG',
    signerName: '{{ten_giam_doc}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  {
    id: 'thu-moi',
    label: 'Thư mời/Offer Letter',
    issuingOrg: 'CÔNG TY TNHH {{ten_cong_ty}}',
    docNumber: 'Số: .../TM-NS',
    placeAndDate: 'TP. Hồ Chí Minh, ngày ... tháng ... năm 2026',
    title: 'THƯ MỜI NHẬN VIỆC',
    subject: 'Vị trí: {{chuc_vu}}',
    bodyParagraphs: [
      'Thân gửi Anh/Chị {{ho_ten}},',
      'Chúng tôi trân trọng mời Anh/Chị gia nhập {{ten_cong_ty}} ở vị trí {{chuc_vu}} thuộc bộ phận {{phong_ban}}.',
      'Mức thu nhập dự kiến: {{luong}} đồng/tháng.',
      'Rất mong nhận được phản hồi xác nhận từ Anh/Chị./.',
    ],
    recipients: ['- Như trên;', '- Lưu: NS.'],
    signerRole: 'PHÒNG NHÂN SỰ',
    signerName: '{{ten_truong_phong}}',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
  },
  internalTemplate('ban-giao', 'Bàn giao nhân sự, tài sản', 'BIÊN BẢN BÀN GIAO', 'Công việc và tài sản tại {{phong_ban}}', [
    'Người bàn giao: {{nguoi_ban_giao}}. Người tiếp nhận: {{nguoi_tiep_nhan}}.',
    'Danh mục hồ sơ, tài khoản và tài sản: {{danh_muc}}.',
    'Việc đang xử lý, người phụ trách tiếp theo và hạn hoàn thành: {{viec_dang_xu_ly}}.',
    'Các bên kiểm đếm và xác nhận tình trạng bàn giao tại ngày {{ngay_ban_giao}}.',
  ]),
  internalTemplate('doi-chieu-cong-no', 'Biên bản đối chiếu công nợ', 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', 'Kỳ đối chiếu {{ky_doi_chieu}}', [
    'Đơn vị đối chiếu: {{ten_doi_tac}} — MST {{mst_doi_tac}}.',
    'Dư đầu kỳ {{du_dau_ky}}, phát sinh tăng {{phat_sinh_tang}}, phát sinh giảm {{phat_sinh_giam}} đồng.',
    'Dư cuối kỳ theo bên A {{du_ben_a}} đồng và theo bên B {{du_ben_b}} đồng.',
    'Giải trình chênh lệch và chứng từ kèm theo: {{chenh_lech}}.',
  ]),
  internalTemplate('de-nghi-thanh-toan', 'Đề nghị thanh toán nội bộ', 'GIẤY ĐỀ NGHỊ THANH TOÁN', 'Khoản chi {{noi_dung_chi}}', [
    'Người đề nghị: {{ho_ten}} thuộc {{phong_ban}}.',
    'Số tiền đề nghị thanh toán: {{so_tien}} đồng. Bằng chữ: {{bang_chu}}.',
    'Người thụ hưởng và thông tin thanh toán: {{thu_huong}}.',
    'Chứng từ đính kèm: {{chung_tu}}. Ngày thanh toán đề nghị: {{han_thanh_toan}}.',
  ]),
  internalTemplate('xac-nhan-cong-tac', 'Xác nhận công tác', 'GIẤY XÁC NHẬN CÔNG TÁC', 'Xác nhận theo hồ sơ nhân sự', [
    '{{ten_cong_ty}} xác nhận Ông/Bà {{ho_ten}}, mã nhân viên {{ma_nv}}, đang công tác tại {{phong_ban}}.',
    'Chức danh {{chuc_vu}}. Ngày bắt đầu làm việc {{ngay_vao_lam}}.',
    'Mục đích cấp xác nhận: {{muc_dich}}.',
  ]),
  internalTemplate('nghi-phep', 'Đơn đề nghị nghỉ phép', 'ĐƠN ĐỀ NGHỊ NGHỈ PHÉP', 'Kỳ nghỉ từ {{tu_ngay}} đến {{den_ngay}}', [
    'Người đề nghị: {{ho_ten}}. Bộ phận: {{phong_ban}}.',
    'Loại nghỉ: {{loai_nghi}}. Thời gian: {{tu_ngay}} đến {{den_ngay}}.',
    'Công việc cần bàn giao và người tiếp nhận: {{ban_giao}}.',
    'Ý kiến quản lý trực tiếp và xác nhận của nhân sự: {{xac_nhan}}.',
  ]),
  internalTemplate('danh-gia-thu-viec', 'Phiếu đánh giá thử việc', 'PHIẾU ĐÁNH GIÁ THỬ VIỆC', 'Nhân sự {{ho_ten}}', [
    'Vị trí: {{vi_tri}}. Kỳ đánh giá: {{ky_danh_gia}}.',
    'Mục tiêu giao trong kỳ và kết quả có minh chứng: {{ket_qua}}.',
    'Điểm cần phát triển và hỗ trợ cần thiết: {{ho_tro}}.',
    'Đề xuất và ý kiến các bên: {{de_xuat}}.',
  ]),
  internalTemplate('yeu-cau-tuyen-dung', 'Phiếu yêu cầu tuyển dụng', 'PHIẾU YÊU CẦU TUYỂN DỤNG', 'Bộ phận {{phong_ban}}', [
    'Vị trí, số lượng, loại hình công việc: {{nhu_cau}}.',
    'Lý do tuyển và yêu cầu chuyên môn: {{ly_do}}.',
    'Ngân sách dự kiến và ngày cần nhận việc: {{ngan_sach}}.',
    'Đầu mối tuyển dụng và xác nhận phê duyệt: {{xac_nhan}}.',
  ]),
  internalTemplate('tam-ung', 'Giấy đề nghị tạm ứng', 'GIẤY ĐỀ NGHỊ TẠM ỨNG', 'Khoản tạm ứng {{ma_khoan}}', [
    'Người nhận: {{ho_ten}}. Bộ phận: {{phong_ban}}.',
    'Số tiền bằng số và bằng chữ: {{so_tien}}.',
    'Mục đích sử dụng và chứng từ kèm theo: {{muc_dich}}.',
    'Hạn hoàn ứng và phương thức thanh toán: {{han_hoan_ung}}.',
  ]),
  internalTemplate('kiem-ke', 'Biên bản kiểm kê tài sản', 'BIÊN BẢN KIỂM KÊ', 'Kiểm kê tại {{dia_diem}}', [
    'Thành phần kiểm kê: {{thanh_phan}}. Thời điểm: {{thoi_diem}}.',
    'Danh mục, số lượng theo sổ và số lượng thực tế: {{danh_muc}}.',
    'Chênh lệch, tình trạng và xử lý kiến nghị: {{kien_nghi}}.',
    'Xác nhận của người quản lý tài sản và tổ kiểm kê: {{xac_nhan}}.',
  ]),
  internalTemplate('luan-chuyen-ho-so', 'Phiếu chuyển hồ sơ', 'PHIẾU CHUYỂN HỒ SƠ', 'Hồ sơ {{ma_ho_so}}', [
    'Đơn vị giao: {{don_vi_giao}}. Đơn vị nhận: {{don_vi_nhan}}.',
    'Danh sách tài liệu, số bản và tình trạng hồ sơ: {{danh_sach}}.',
    'Việc cần xử lý, thời hạn và cách trả kết quả: {{yeu_cau}}.',
    'Thời điểm nhận và xác nhận người tiếp nhận: {{xac_nhan}}.',
  ]),
];

export interface FormatCheckIssue {
  rule: string;
  severity: 'ok' | 'warning' | 'error';
  message: string;
}

export function checkDecree30Compliance(doc: {
  issuingOrg: string;
  docNumber: string;
  placeAndDate: string;
  title: string;
  subject: string;
  bodyText: string;
  recipients: string;
  signerRole: string;
  marginsMm: { top: number; bottom: number; left: number; right: number };
}): FormatCheckIssue[] {
  const issues: FormatCheckIssue[] = [];
  const { top, bottom, left, right } = doc.marginsMm;

  if (top >= 20 && top <= 25 && bottom >= 20 && bottom <= 25 && left >= 30 && left <= 35 && right >= 15 && right <= 20) {
    issues.push({ rule: 'Lề trang A4', severity: 'ok', message: 'Đạt chuẩn Nghị định 30/2020/NĐ-CP (20-25/20-25/30-35/15-20 mm).' });
  } else {
    issues.push({ rule: 'Lề trang A4', severity: 'error', message: `Lề hiện tại (${top}/${bottom}/${left}/${right} mm) chưa đạt chuẩn NĐ 30.` });
  }

  if (!doc.issuingOrg.trim()) {
    issues.push({ rule: 'Cơ quan ban hành', severity: 'error', message: 'Thiếu tên cơ quan/tổ chức ban hành.' });
  } else {
    issues.push({ rule: 'Cơ quan ban hành', severity: 'ok', message: 'Đã có tên cơ quan ban hành.' });
  }

  if (!/Số:\s*.+\/.+/i.test(doc.docNumber.trim())) {
    issues.push({ rule: 'Số, ký hiệu văn bản', severity: 'warning', message: 'Nên theo định dạng "Số: 01/QĐ-GĐ" hoặc "Số: 12/CV-HC".' });
  } else {
    issues.push({ rule: 'Số, ký hiệu văn bản', severity: 'ok', message: 'Số và ký hiệu đúng cấu trúc.' });
  }

  if (!/ngày\s+.+\s+tháng\s+.+\s+năm\s+\d{4}/i.test(doc.placeAndDate)) {
    issues.push({ rule: 'Địa danh & ngày tháng', severity: 'warning', message: 'Nên ghi rõ "Địa danh, ngày ... tháng ... năm YYYY".' });
  } else {
    issues.push({ rule: 'Địa danh & ngày tháng', severity: 'ok', message: 'Đạt chuẩn dòng địa danh và thời gian.' });
  }

  if (!doc.recipients.trim()) {
    issues.push({ rule: 'Nơi nhận', severity: 'warning', message: 'Thiếu mục Nơi nhận và Lưu trữ.' });
  } else {
    issues.push({ rule: 'Nơi nhận', severity: 'ok', message: 'Đã khai báo mục Nơi nhận.' });
  }

  if (doc.bodyText.trim() && !doc.bodyText.trim().endsWith('./.')) {
    issues.push({ rule: 'Dấu kết thúc', severity: 'warning', message: 'Văn bản hành chính chuẩn NĐ 30 thường kết thúc bằng "./.".' });
  }

  return issues;
}

export function lintVietnameseText(text: string): string[] {
  const warnings: string[] = [];
  if (/[ \t]{2,}/.test(text)) warnings.push('Phát hiện nhiều dấu cách liên tiếp thừa.');
  if (/\s+[,.;:!?]/.test(text)) warnings.push('Phát hiện khoảng trắng đứng trước dấu câu.');
  if (/[,;:][^\s\d\n./]/.test(text)) warnings.push('Thiếu khoảng trắng sau dấu phẩy/chấm phẩy/hai chấm.');
  if (/\b(\w+)\s+\1\b/i.test(text)) warnings.push('Phát hiện từ có khả năng bị lặp liên tiếp.');
  if (/{{[^}]+}}/.test(text)) warnings.push('Vẫn còn thẻ Mail Merge {{...}} chưa được thay thế dữ liệu.');
  return warnings;
}

export function extractMergeFields(templateText: string): string[] {
  const matches = templateText.matchAll(/{{\s*([a-zA-Z0-9_]+)\s*}}/g);
  return Array.from(new Set(Array.from(matches, (m) => m[1])));
}

export function applyMailMerge(templateText: string, record: Record<string, string>): string {
  return templateText.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (full, key: string) => {
    const val = record[key];
    return val !== undefined ? val : full;
  });
}
