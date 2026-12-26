// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import type { DeckSlide } from '@infrastructure/fileAdapters';

function template(name: string, theme: string, pages: [string, string[]][]) {
  return {
    name, theme,
    slides: pages.map(([title, bullets], i): DeckSlide => ({
      id: String(i + 1), title, bullets, subtitle: i ? '' : name, notes: '',
    })),
  };
}

export const DECK_TEMPLATES = [
  template('Báo cáo tài chính tháng', 'teal', [
    ['Kết quả kinh doanh tháng [MM/YYYY]', ['Doanh thu thuần và biên lợi nhuận', 'Biến động chính so với ngân sách']],
    ['Dòng tiền và công nợ', ['Số dư tiền đầu kỳ và cuối kỳ', 'Công nợ quá hạn và kế hoạch thu hồi']],
    ['Đề xuất quản trị', ['Quyết định cần phê duyệt', 'Người phụ trách và hạn hoàn thành']],
  ]),
  template('Báo cáo nhân sự', 'navy', [
    ['Tổng quan nhân sự [Kỳ]', ['Số lao động đầu kỳ, tăng, giảm, cuối kỳ', 'Tỷ lệ nghỉ việc và vị trí cần bổ sung']],
    ['Chi phí lương và phúc lợi', ['Lương, bảo hiểm, làm thêm giờ', 'Chênh lệch so với ngân sách']],
    ['Kế hoạch kỳ tới', ['Ưu tiên tuyển dụng và đào tạo', 'Chỉ tiêu và người phụ trách']],
  ]),
  template('Onboarding nhân viên mới', 'slate', [
    ['Chào mừng đến với [Công ty]', ['Giới thiệu đội ngũ, người hướng dẫn và đầu mối HR']],
    ['Ngày đầu tiên', ['Nhận thiết bị, tài khoản và quyền truy cập', 'Nội quy và quy trình hỗ trợ']],
    ['Kế hoạch 30 ngày', ['Mục tiêu tuần đầu', 'Lịch phản hồi và đánh giá thử việc']],
  ]),
  template('Rà soát thuế cuối kỳ', 'teal', [
    ['Hồ sơ thuế [Kỳ]', ['Phạm vi hồ sơ và doanh nghiệp', 'Tình trạng tập hợp hóa đơn, chứng từ']],
    ['Đối chiếu trước khi kê khai', ['Hóa đơn và sổ kế toán', 'Chứng từ thanh toán và số thuế chuyển kỳ']],
    ['Các việc cần chốt', ['Sai lệch cần xử lý', 'Người kiểm tra, người duyệt và hạn chốt']],
  ]),
  template('Báo cáo tiến độ dự án', 'dark', [
    ['Tiến độ [Dự án]', ['Mốc đã hoàn thành', 'Mốc sắp tới và phần việc chậm']],
    ['Rủi ro và phụ thuộc', ['Vấn đề cần quyết định', 'Ảnh hưởng tới ngân sách hoặc thời hạn']],
    ['Kế hoạch kỳ tới', ['Đầu việc, người thực hiện và hạn bàn giao']],
  ]),
  template('Đề xuất ngân sách', 'navy', [
    ['Ngân sách [Bộ phận]', ['Mục tiêu và giả định lập ngân sách', 'Tổng nguồn lực đề nghị']],
    ['Chi phí theo hạng mục', ['Chi phí cố định và biến đổi', 'Giải thích thay đổi so với kỳ trước']],
    ['Phương án phê duyệt', ['Các khoản bắt buộc và khoản có thể giãn', 'Mốc giải ngân và người duyệt']],
  ]),
  template('Họp giao ban tuần', 'teal', [
    ['Ưu tiên tuần [Tuần]', ['Ba mục tiêu chính', 'Thay đổi cần thông báo']],
    ['Công việc tồn', ['Việc chậm và nguyên nhân', 'Nguồn lực cần hỗ trợ']],
    ['Kết luận', ['Người phụ trách, đầu ra và thời hạn']],
  ]),
  template('Kế hoạch tuyển dụng quý', 'navy', [
    ['Nhu cầu tuyển dụng', ['Vị trí, số lượng và mức ưu tiên', 'Ngân sách và mốc nhận việc']],
    ['Kênh và quy trình', ['Nguồn ứng viên', 'Phân công từng vòng tuyển dụng']],
    ['Theo dõi hiệu quả', ['Thời gian tuyển, chi phí và tỷ lệ nhận việc']],
  ]),
  template('Đào tạo an toàn và nội quy', 'slate', [
    ['Mục tiêu buổi đào tạo', ['Áp dụng nội quy vào công việc', 'Quy trình báo cáo và liên hệ hỗ trợ']],
    ['Tình huống thực hành', ['Tình huống thường gặp', 'Cách xử lý và người cần thông báo']],
    ['Xác nhận tham dự', ['Ghi nhận kết quả và câu hỏi còn mở']],
  ]),
  template('Báo cáo công nợ', 'teal', [
    ['Tổng quan công nợ', ['Phải thu và phải trả cuối kỳ', 'Tỷ trọng khoản quá hạn']],
    ['Các khoản cần ưu tiên', ['Đối tác, mức dư và số ngày quá hạn', 'Nguyên nhân và kế hoạch xử lý']],
    ['Cam kết kỳ tới', ['Mục tiêu thu hồi và mốc đối chiếu']],
  ]),
  template('Bàn giao dự án', 'dark', [
    ['Phạm vi bàn giao', ['Đầu ra đã nghiệm thu', 'Tài liệu, dữ liệu và quyền truy cập']],
    ['Vận hành', ['Đầu mối hỗ trợ', 'Việc còn tồn và thời gian xử lý']],
    ['Xác nhận', ['Điều kiện chấp nhận và ngày bàn giao']],
  ]),
];
