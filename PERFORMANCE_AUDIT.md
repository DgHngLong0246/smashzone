# Kiểm toán hiệu năng SmashZone

- Build trước thay đổi bằng Vite trên Windows cho JS entry **117,32 kB gzip**, CSS **7,60 kB gzip**, thời gian build **2,36 giây**. Số liệu build chưa phản ánh tốc độ mạng hay hiệu năng trình duyệt.
- Trang chủ tải mô-đun giao diện ở entry và hiển thị danh sách bán chạy dựa trên bộ đếm tích lũy. Không có phạm vi ngày hoặc xác minh từng đơn đã hoàn tất trong truy vấn trang chủ.
- Catalog đã phân trang ở backend, nhưng lọc tồn và đếm danh mục có thể chạy truy vấn tổng hợp combo. Chưa có EXPLAIN ANALYZE trên bản sao staging đủ dữ liệu.
- API dùng một Prisma Client mỗi process, các thao tác đơn hàng dùng transaction, phiên nằm trong PostgreSQL. Rate limit mặc định theo IP và mỗi instance. Khi đo từ một nguồn tải duy nhất, HTTP 429 có thể phản ánh hạn mức IP.
- Hero cũ dùng ảnh nền CSS. Danh mục trang chủ dùng icon và giới hạn bảy mục. Header chưa có tìm gợi ý hoặc drawer riêng cho mobile.
