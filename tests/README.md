# Kiểm tra tự động (không ảnh hưởng app — index.html không gọi thư mục này)
- `node tests/run.js [backup.json]` : kiểm tra cú pháp, phép tính OT/quota/kỳ công/ngưỡng/Chủ nhật liên tiếp, mở từng trang không lỗi; có file backup thì kiểm tra thêm dữ liệu thật.
- `node tests/audit-ux.js [backup.json]` : rà UX/khả năng tiếp cận ở màn hình lớn và điện thoại, chụp ảnh vào `tests/shots/`.
Cần: `npm i -g playwright` (đã có sẵn trên máy mình). Không sửa dữ liệu, không gọi Firebase.
