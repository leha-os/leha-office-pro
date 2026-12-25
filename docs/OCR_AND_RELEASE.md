# OCR, đối chiếu tệp và phát hành Windows

## Cài tùy chọn OCR

LEHA Office Pro xử lý văn bản có sẵn trong PDF ngay sau khi cài. Để nhận dạng ảnh và trang scan, cài [Tesseract Windows x64](https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.3) vào vị trí mặc định. Bản portable cũng nhận thư mục `Tesseract-OCR` đặt cạnh `leha-office-pro.exe`, chứa bản engine hoàn chỉnh.

Trong **Scan & So sánh tệp → Scan hóa đơn**, nhấn **Tải mô hình tiếng Việt** rồi kiểm tra trạng thái. Ứng dụng tải tệp `vie.traineddata` từ một commit được khóa của tessdata_fast và so sánh SHA-256 trước khi lưu. OCR chạy cục bộ sau khi có engine và mô hình. Có thể cài ngoại tuyến bằng cách đặt `vie.traineddata` trong thư mục `tessdata` của Tesseract.

## Sử dụng

- Chọn một lô hóa đơn PDF hoặc ảnh, chỉnh kỳ lưu và bấm **Scan và xuất hồ sơ**. Tệp ZIP gồm PDF, lớp chữ xuất TXT và CSV rà soát. Tệp trùng và lỗi được ghi trong CSV.
- PDF đủ chữ dùng nguyên tệp. Với PDF cần OCR, app kết hợp trang có chữ cùng bản OCR của trang scan. Giữ tệp gốc để lưu trữ và xác minh chữ ký.
- Tra cứu trong lô theo tên tệp, nội dung, MST hoặc số hóa đơn. Dò MST và số hóa đơn chỉ tạo gợi ý từ phần văn bản nhận được.
- **So sánh hai tệp** kiểm tra trùng byte. Với DOCX, đối chiếu văn bản trích xuất. Với bảng tính, đối chiếu theo tên sheet, địa chỉ, dữ liệu và công thức. Với PDF, xem cạnh nhau và đối chiếu lớp chữ theo trang. Có thể xuất bảng khác biệt đã lọc sang Excel.
- Trong **Kế toán → Hóa đơn điện tử**, nạp cả XML và PDF rồi chọn **Tải chung ZIP XML + PDF**. ZIP có từng cặp tệp, PDF chưa ghép và bảng kê CSV. Đóng gói sử dụng tệp đã nạp trong phiên làm việc.

## PDF Studio

- **Lắp ghép trang** cho phép xem, đổi thứ tự, nhân bản, xoay, chèn và bỏ trang. Có thể tách tệp đang chọn thành ZIP theo từng trang, trang chẵn/lẻ hoặc từng nhóm.
- **Dàn trang in** hỗ trợ A4, A3 và Letter, tối đa 9 trang mỗi mặt và sách gập. Có thêm cắt lề, chồng lớp PDF và chuyển trường AcroForm thành nội dung trang.
- **Đánh dấu và che thông tin** nhận chữ tiếng Việt và ảnh dấu PNG. Bản che thông tin được dựng lại từ ảnh trang đã xóa vùng chọn. Hãy xem lại bản xuất trước khi chia sẻ.
- **Sửa và tối ưu** dùng qpdf tùy chọn. Tải bản ZIP Windows ở [qpdf Releases](https://github.com/qpdf/qpdf/releases/tag/v12.4.4), giải nén sao cho tệp chạy nằm tại `qpdf/bin/qpdf.exe` cạnh `leha-office-pro.exe` cùng các DLL của qpdf, rồi nhấn **Kiểm tra cài đặt**.

## Phát hành GitHub

1. Đưa thư mục nguồn lên kho `leha-os/leha-office-pro`, giữ `.github/workflows` và `.gitignore`. Gói source không chứa tài liệu nghiệp vụ hoặc sản phẩm build. Xác nhận quyền chủ kho và đối tượng có thể tải bản phát hành.
2. Đẩy thẻ phiên bản, ví dụ `v0.4.0`, khi duyệt bản Windows. Workflow Release chạy kiểm thử, build NSIS và phát hành bộ cài, bản portable, `leha-rules.json` và SHA-256.
3. Để cập nhật chính sách độc lập, sửa gói nguồn trong `src/domain/rules/defaultRules.ts`, tăng phiên bản, chạy kiểm thử rồi chạy **Publish regulatory rules** trên nhánh `main`. Workflow ghi tài sản vào tag `regulatory-rules`, tách khỏi thẻ phiên bản Windows.
4. Trên máy Windows, mở **Thuế → Rule Engine & Cập nhật → Kiểm tra ngay**. Bản 0.3.0 ưu tiên tài sản ở tag `regulatory-rules` và dùng tài sản của bản phần mềm mới nhất nếu tag chưa tồn tại. Gói mới hơn chờ người dùng xem căn cứ và duyệt.
