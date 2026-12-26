// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import {
  Archive, BookOpen, ClipboardCheck, Columns2, Crop, Eye, FileDown, FileImage, FileInput, FileSearch,
  FileSpreadsheet, FileText, Files, Fingerprint, Hash, Highlighter, Image, Layers, ListOrdered, Minimize2,
  Paintbrush, Paperclip, Printer, RotateCw, ScanText, Scissors, Shield, Stamp, Wrench,
} from 'lucide-react';
import type { LauncherItem } from '@ui/components/ToolLauncher';

export type PdfToolId = 'merge' | 'assemble' | 'split' | 'extract' | 'rotate' | 'halves' | 'blanks'
  | 'impose' | 'booklet' | 'crop' | 'overlay' | 'numbers' | 'watermark' | 'markup' | 'redact'
  | 'form' | 'flatten' | 'metadata' | 'clean' | 'attachments' | 'view' | 'word' | 'excel'
  | 'images' | 'from-images' | 'text' | 'ocr' | 'compress' | 'repair' | 'compare' | 'grayscale';

export const PDF_TOOLS: readonly LauncherItem<PdfToolId>[] = [
  { id: 'merge', title: 'Gộp PDF', description: 'Nối nhiều tệp theo thứ tự bạn chọn', category: 'Trang PDF', color: 'blue', icon: Layers },
  { id: 'split', title: 'Tách PDF', description: 'Theo khoảng, từng trang hoặc chẵn/lẻ', category: 'Trang PDF', color: 'blue', icon: Scissors },
  { id: 'compress', title: 'Nén PDF scan', description: 'Giảm dung lượng một tệp hoặc cả lô', category: 'Tối ưu', color: 'teal', icon: Minimize2 },
  { id: 'word', title: 'PDF sang Word', description: 'Trích văn bản thành tệp DOCX', category: 'Chuyển đổi', color: 'blue', icon: FileText },
  { id: 'excel', title: 'PDF sang Excel', description: 'Nhận dòng và cột từ lớp chữ của PDF', category: 'Chuyển đổi', color: 'green', icon: FileSpreadsheet },
  { id: 'ocr', title: 'OCR và ZIP hóa đơn', description: 'Nhận chữ tiếng Việt bằng Tesseract tùy chọn', category: 'Chuyển đổi', color: 'violet', icon: ScanText },
  { id: 'assemble', title: 'Sắp xếp trang', description: 'Chèn, bỏ và nhân bản trang từ nhiều PDF', category: 'Trang PDF', color: 'blue', icon: Files },
  { id: 'compare', title: 'So sánh hai PDF', description: 'Xem cạnh nhau và đối chiếu lớp chữ', category: 'Kiểm tra', color: 'violet', icon: Columns2 },
  { id: 'redact', title: 'Che thông tin', description: 'Tạo bản từ ảnh đã che vùng chọn', category: 'Riêng tư', color: 'rose', icon: Shield },
  { id: 'extract', title: 'Trích trang', description: 'Xuất các trang được chọn theo thứ tự nhập', category: 'Trang PDF', color: 'blue', icon: FileDown },
  { id: 'rotate', title: 'Xoay PDF', description: 'Xoay đồng loạt hoặc chỉ các trang cần sửa', category: 'Trang PDF', color: 'blue', icon: RotateCw },
  { id: 'halves', title: 'Tách trang đôi', description: 'Chia hai nửa theo chiều đọc của bản scan', category: 'Trang PDF', color: 'blue', icon: Columns2 },
  { id: 'blanks', title: 'Bỏ trang trắng', description: 'Dò ứng viên, xem trước số trang rồi xác nhận', category: 'Trang PDF', color: 'blue', icon: FileSearch },
  { id: 'impose', title: 'Nhiều trang một mặt', description: 'Dàn 1–9 trang trên A4, A3 hoặc Letter', category: 'Dàn trang', color: 'amber', icon: Printer },
  { id: 'booklet', title: 'In sách gập', description: 'Xếp trang theo thứ tự đóng sách hai mặt', category: 'Dàn trang', color: 'amber', icon: BookOpen },
  { id: 'crop', title: 'Cắt lề', description: 'Thu vùng hiển thị theo bốn lề', category: 'Dàn trang', color: 'amber', icon: Crop },
  { id: 'overlay', title: 'Chồng lớp PDF', description: 'Phủ mẫu biểu hoặc giấy tiêu đề lên tài liệu', category: 'Dàn trang', color: 'amber', icon: Layers },
  { id: 'numbers', title: 'Đánh số trang', description: 'Thêm số thứ tự vào bản xuất', category: 'Đánh dấu', color: 'violet', icon: ListOrdered },
  { id: 'watermark', title: 'Đóng dấu chìm', description: 'Đặt nhãn tiếng Việt trên các trang đã chọn', category: 'Đánh dấu', color: 'violet', icon: Hash, keywords: 'watermark' },
  { id: 'markup', title: 'Tô sáng và đóng dấu', description: 'Vẽ vùng tô, nhãn chữ hoặc dấu PNG', category: 'Đánh dấu', color: 'violet', icon: Highlighter, keywords: 'chữ ký ảnh' },
  { id: 'form', title: 'Điền biểu mẫu', description: 'Điền văn bản, đánh dấu và chọn mục AcroForm', category: 'Biểu mẫu', color: 'green', icon: ClipboardCheck },
  { id: 'flatten', title: 'Khóa trường biểu mẫu', description: 'Chuyển trường AcroForm thành nội dung trang', category: 'Biểu mẫu', color: 'green', icon: Stamp },
  { id: 'metadata', title: 'Sửa thông tin PDF', description: 'Đổi tiêu đề, tác giả, chủ đề và từ khóa', category: 'Riêng tư', color: 'rose', icon: Fingerprint },
  { id: 'clean', title: 'Xóa thông tin PDF', description: 'Bỏ metadata cấp tài liệu', category: 'Riêng tư', color: 'rose', icon: Paintbrush },
  { id: 'attachments', title: 'Tệp đính kèm', description: 'Thêm tệp vào PDF hoặc trích riêng thành ZIP', category: 'Chuyển đổi', color: 'green', icon: Paperclip },
  { id: 'view', title: 'Xem PDF', description: 'Đọc từng trang và kiểm tra dấu hiệu chữ ký', category: 'Kiểm tra', color: 'violet', icon: Eye },
  { id: 'images', title: 'PDF sang ảnh', description: 'Xuất JPG của từng trang vào một ZIP', category: 'Chuyển đổi', color: 'green', icon: FileImage },
  { id: 'from-images', title: 'Ảnh sang PDF', description: 'Gộp nhiều ảnh JPG hoặc PNG thành PDF', category: 'Chuyển đổi', color: 'green', icon: Image },
  { id: 'text', title: 'PDF sang văn bản', description: 'Lưu lớp chữ thành TXT theo trang', category: 'Chuyển đổi', color: 'green', icon: FileInput },
  { id: 'repair', title: 'Sửa và tối ưu PDF', description: 'Kiểm tra, sửa và tối ưu web với qpdf tùy chọn', category: 'Tối ưu', color: 'teal', icon: Wrench },
  { id: 'grayscale', title: 'PDF thang xám', description: 'Tạo bản scan xám để in hoặc lưu trữ', category: 'Tối ưu', color: 'teal', icon: Archive },
];
