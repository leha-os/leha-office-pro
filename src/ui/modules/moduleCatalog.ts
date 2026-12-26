// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import {
  Aperture, Archive, BarChart3, BookOpen, Calculator, CalendarDays, Clipboard, ClipboardCheck,
  Columns2, Database, Eraser, FileCode, FileDown, FileImage, FilePenLine, FileSpreadsheet,
  FileText, Fingerprint, GanttChartSquare, Mail, MessageSquare, Play, QrCode, ReceiptText,
  Search, Settings, Sun, Wallet, Network, Workflow,
} from 'lucide-react';
import type { ModuleId } from '@application/appStore';
import type { LauncherItem } from '@ui/components/ToolLauncher';

type Card = [string, string, string, string, LauncherItem<string>['icon']];
type ModuleTools = { description: string; cards: LauncherItem<string>[] };
function catalog(color: LauncherItem<string>['color'], description: string, cards: Card[]): ModuleTools {
  return { description, cards: cards.map(([id, title, subtitle, category, icon]) =>
    ({ id, title, description: subtitle, category, color, icon })) };
}

export const MODULE_TOOLS: Record<Exclude<ModuleId, 'home' | 'pdf'>, ModuleTools> = {
  diagram: catalog('violet', 'Vẽ sơ đồ tổ chức và lưu đồ. Mở hoặc lưu bản vẽ diagrams.net ngay trên máy.', [
    ['new', 'Sơ đồ trống', 'Thêm khối, nối bước, đặt nhãn và đổi màu', 'Bắt đầu', Network],
    ['org', 'Mẫu sơ đồ tổ chức', 'Bố cục phòng ban và cấp quản lý', 'Nhân sự', Network],
    ['onboarding', 'Mẫu onboarding', 'Theo dõi các bước từ nhận việc tới đánh giá thử việc', 'Nhân sự', ClipboardCheck],
    ['approval', 'Mẫu duyệt chi', 'Vẽ luồng kiểm tra, bổ sung và phê duyệt chứng từ', 'Kế toán', Wallet],
    ['invoices', 'Mẫu xử lý hóa đơn', 'Tiếp nhận, đối chiếu và lưu hồ sơ hóa đơn', 'Kế toán', ReceiptText],
    ['handover', 'Mẫu bàn giao hồ sơ', 'Vẽ các bước lập danh mục, xác nhận và lưu nhật ký', 'Hành chính', Workflow],
  ]),
  document: catalog('blue', 'Soạn thảo, dùng mẫu hành chính và rà soát tài liệu Word.', [
    ['edit', 'Soạn văn bản', 'Mở DOCX hoặc soạn văn bản theo thể thức hành chính', 'Soạn thảo', FilePenLine],
    ['templates', 'Mẫu văn bản', 'Chọn mẫu để bắt đầu công văn, quyết định hoặc biên bản', 'Soạn thảo', FileText],
    ['find', 'Tìm và thay thế', 'Tìm cụm từ hoặc thay hàng loạt trong nội dung', 'Rà soát', Search],
    ['merge', 'Trộn thư hàng loạt', 'Ghép dữ liệu bảng tính vào các trường trong văn bản', 'Soạn thảo', Mail],
    ['compare', 'So sánh hai tệp Word', 'Đối chiếu nội dung của hai phiên bản tài liệu', 'Rà soát', Columns2],
  ]),
  spreadsheet: catalog('green', 'Mở bảng tính, tổng hợp và kiểm tra dữ liệu kế toán hoặc nhân sự.', [
    ['edit', 'Mở và sửa bảng tính', 'Nhập XLSX, XLS, CSV hoặc làm việc với bảng đang mở', 'Bảng tính', FileSpreadsheet],
    ['templates', 'Mẫu bảng tính', 'Chấm công, công nợ, dòng tiền, kiểm kê và hành chính', 'Bảng tính', BookOpen],
    ['find', 'Tìm, lọc và thay thế', 'Tra cứu ô, thay nội dung và lọc theo cột', 'Dữ liệu', Search],
    ['pivot', 'Bảng tổng hợp Pivot', 'Nhóm dữ liệu và tổng hợp theo cột giá trị', 'Dữ liệu', BarChart3],
    ['clean', 'Làm sạch bảng tính', 'Rà khoảng trắng, chuẩn hóa và xử lý dữ liệu', 'Dữ liệu', Eraser],
    ['compare', 'So sánh hai tệp Excel', 'Đối chiếu bảng tính theo từng trang và từng ô', 'Rà soát', Columns2],
    ['audit', 'Kiểm tra công thức', 'Kiểm tra các công thức cần chú ý trong bảng tính', 'Rà soát', ClipboardCheck],
  ]),
  presentation: catalog('amber', 'Tạo và trình bày báo cáo từ bộ mẫu có sẵn.', [
    ['templates', 'Thư viện mẫu trình chiếu', 'Tạo bài trình chiếu từ bố cục soạn sẵn', 'Bắt đầu', BookOpen],
    ['edit', 'Chỉnh sửa slide', 'Sửa nội dung, bố cục và ghi chú người trình bày', 'Soạn thảo', FilePenLine],
    ['present', 'Trình chiếu', 'Mở chế độ trình bày có bộ đếm giờ', 'Trình bày', Play],
  ]),
  project: catalog('violet', 'Lập tiến độ, theo dõi phụ thuộc và xuất kế hoạch.', [
    ['templates', 'Mẫu kế hoạch dự án', 'Bắt đầu từ cấu trúc công việc theo loại dự án', 'Lập kế hoạch', BookOpen],
    ['tasks', 'Danh sách công việc', 'Chỉnh thời lượng, người phụ trách và công việc tiền nhiệm', 'Lập kế hoạch', ClipboardCheck],
    ['gantt', 'Biểu đồ Gantt', 'Xem lịch và đường găng của dự án', 'Theo dõi', GanttChartSquare],
  ]),
  accounting: catalog('green', 'Tập hợp hóa đơn, đối soát và xử lý số liệu tài chính.', [
    ['invoices', 'Hóa đơn điện tử', 'Nhập, kiểm tra và đóng gói chứng từ', 'Hóa đơn', ReceiptText],
    ['misa', 'Xuất dữ liệu kế toán', 'Khai báo mapping và tạo tệp nhập theo mẫu', 'Hóa đơn', FileDown],
    ['reconcile', 'Đối soát số liệu', 'So khớp hóa đơn với sổ sách hoặc sao kê', 'Đối soát', Columns2],
    ['finance', 'Công cụ tài chính', 'Khấu hao, tuổi nợ, khoản vay và phân tích đầu tư', 'Tài chính', Calculator],
  ]),
  tax: catalog('amber', 'Chuẩn bị hồ sơ, tra cứu nghĩa vụ và quản lý bộ quy tắc.', [
    ['vat01', 'Tờ khai thuế GTGT', 'Tổng hợp đầu vào và đầu ra cho mẫu 01/GTGT', 'Kê khai', ReceiptText],
    ['cit', 'Ước tính thuế TNDN', 'Tính số thuế dự kiến và đối chiếu khoản đã tạm nộp', 'Kê khai', Calculator],
    ['records', 'Hồ sơ thuế', 'Tập hợp chứng từ và theo dõi hồ sơ cần chuẩn bị', 'Kê khai', Archive],
    ['calendar', 'Lịch nghĩa vụ thuế', 'Theo dõi các mốc kê khai và nộp thuế', 'Lịch và quy định', CalendarDays],
    ['library', 'Thư viện pháp lý', 'Tra cứu theo văn bản, loại chính sách và ngày hiệu lực', 'Lịch và quy định', BookOpen],
    ['rules', 'Cập nhật quy tắc', 'Kiểm tra, xem trước và áp dụng gói quy tắc thuế', 'Lịch và quy định', Settings],
  ]),
  hr: catalog('violet', 'Tính lương, xử lý bảng lương và lập kịch bản ngân sách.', [
    ['gross', 'Tính Gross sang Net', 'Tính thực nhận, thuế TNCN và bảo hiểm', 'Tính lương', Wallet],
    ['net', 'Tính Net sang Gross', 'Tính mức lương trước khấu trừ từ số tiền thực nhận', 'Tính lương', Calculator],
    ['batch', 'Bảng lương hàng loạt', 'Tổng hợp lương nhân viên và xuất bảng lương', 'Bảng lương', FileSpreadsheet],
    ['scenarios', 'Kịch bản lương', 'So sánh chi phí và thực nhận theo các phương án', 'Bảng lương', BarChart3],
  ]),
  scan: catalog('teal', 'Số hóa chứng từ và so sánh hai phiên bản tệp.', [
    ['scan', 'Scan và đóng gói hóa đơn', 'Nhận chữ tiếng Việt và xuất PDF, Excel, ZIP', 'Số hóa', FileImage],
    ['compare', 'So sánh hai tệp', 'Đối chiếu Word, Excel, PDF và các tệp văn bản hỗ trợ', 'Rà soát', Columns2],
  ]),
  image: catalog('rose', 'Sửa ảnh chứng từ, chữ ký và con dấu trên máy.', [
    ['adjust', 'Xoay và thu nhỏ ảnh', 'Điều chỉnh góc, kích thước và độ tương phản', 'Chỉnh ảnh', Aperture],
    ['background', 'Tách nền chữ ký', 'Chuyển vùng nền trắng thành trong suốt', 'Chỉnh ảnh', Eraser],
    ['whiten', 'Làm rõ ảnh tài liệu', 'Làm trắng nền và tăng độ tương phản', 'Chỉnh ảnh', Sun],
    ['export', 'Xuất PNG sạch/PDF', 'Tạo tệp mới từ ảnh đã chỉnh', 'Xuất tệp', FileDown],
    ['batch', 'Chuyển đổi ảnh hàng loạt', 'Chuẩn hóa kích thước, đổi định dạng và tải một ZIP', 'Xuất tệp', Archive],
  ]),
  data: catalog('teal', 'Chuyển đổi, kiểm tra và chuẩn hóa tệp.', [
    ['encoding', 'Bảng mã tiếng Việt', 'Chuyển đổi nội dung và kiểm tra ký tự', 'Chuyển đổi', FileText],
    ['convert', 'Chuyển đổi và tách CSV', 'Xuất hoặc tách bộ dữ liệu theo nhóm', 'Chuyển đổi', Database],
    ['qr', 'Tạo mã QR', 'Tạo mã từ nội dung văn bản hoặc liên kết', 'Tiện ích', QrCode],
    ['hash', 'Kiểm tra tệp trùng', 'Đối chiếu mã SHA-256 của các tệp', 'Tiện ích', Fingerprint],
    ['rename', 'Đổi tên hàng loạt', 'Xem trước tên chuẩn hóa theo quy tắc', 'Tiện ích', FileCode],
  ]),
  productivity: catalog('blue', 'Tổ chức việc hằng ngày và thực hiện các thao tác nhanh.', [
    ['notes', 'Ghi chú nhanh', 'Lưu nội dung cần tra lại trong ứng dụng', 'Công việc', FilePenLine],
    ['tasks', 'Nhắc việc', 'Theo dõi việc đến hạn và đánh dấu hoàn thành', 'Công việc', CalendarDays],
    ['calculator', 'Máy tính và mã màu', 'Tính biểu thức và lấy mã màu', 'Tiện ích', Calculator],
    ['clipboard', 'Clipboard và phím tắt', 'Quản lý nội dung đã lưu và tra phím tắt', 'Tiện ích', Clipboard],
  ]),
  workflow: catalog('violet', 'Chạy các bước liên phân hệ và lấy kết quả thành một gói ZIP.', [
    ['presets', 'Quy trình theo mẫu', 'Chọn pipeline hóa đơn hoặc hợp đồng từ thư viện đã lưu', 'Tự động hóa', Archive],
  ]),
  ai: catalog('teal', 'Tra cứu trên dữ liệu đang mở hoặc cấu hình nhà cung cấp tùy chọn.', [
    ['ask', 'Hỏi đáp dữ liệu', 'Tra cứu số liệu và nội dung đang làm việc', 'Trợ lý', MessageSquare],
    ['settings', 'Cấu hình AI', 'Kiểm tra tùy chọn mô hình và nhà cung cấp', 'Cài đặt', Settings],
  ]),
};
