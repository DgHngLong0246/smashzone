# Báo cáo kiểm thử tải

Chưa chạy tải staging vì môi trường này chưa có k6 và URL staging được phép. PostgreSQL nhúng được dùng cho kiểm thử nghiệp vụ, không dùng làm số liệu công suất.

| Chỉ số | Kết quả |
|---|---|
| Cấu hình hosting / PostgreSQL đích | Chưa xác định |
| VU / thời lượng | Chưa đo |
| RPS / độ trễ trung bình / p95 / p99 | Chưa đo |
| Tỷ lệ lỗi | Chưa đo |
| CPU / RAM / kết nối DB | Chưa đo |
| Công suất tối đa xác minh | Chưa xác minh |

Các profile trong tests/load gồm smoke, baseline, stress, spike và soak. Hiện chỉ tạo truy vấn API công khai dạng GET, có think time. Giỏ/checkout đồng thời cần thêm fixture, tài khoản và cơ sở dữ liệu staging riêng. Kịch bản không gọi trực tiếp VNPAY hoặc Cloudinary.
