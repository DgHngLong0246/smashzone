# Hướng dẫn mở rộng SmashZone

1. Chạy trước profile smoke 10 VU trên staging. Ghi số instance, CPU, RAM, cấu hình Postgres và pool. Quan sát p95/p99, 429, 5xx và kết nối DB tại từng bậc tải.
2. Tăng tải qua baseline rồi stress. Giữ think time và phân biệt VU với RPS. Dừng tăng khi tỷ lệ lỗi hoặc độ trễ vượt mục tiêu.
3. Dùng pooled URL của PostgreSQL cho API khi phù hợp. Định cỡ pool theo tổng số instance và ngân sách kết nối của DB. Giữ chỗ cho migration và vận hành. Dùng EXPLAIN ANALYZE trên staging cho truy vấn bán chạy và lọc tồn trước khi thêm index.
4. Phiên và idempotency nằm trong DB. Cache bảng bán chạy và rate limit hiện nằm từng process, nên quan sát hiệu quả và sai khác khi có nhiều instance. Tách kiểm thử VNPAY Sandbox khỏi tải nội bộ.
5. Dùng readiness và mã request để nối lỗi frontend/backend. Thu CPU, RAM và số kết nối qua dashboard Render/PostgreSQL khi chạy tải. Đánh giá Redis hoặc nâng hạ tầng khi số liệu cho thấy cần.

Ví dụ PowerShell trên staging được phép

```powershell
$env:STAGING_URL = 'https://staging.example.com'
$env:ALLOW_STAGING_LOAD = '1'
$env:PRODUCT_SLUG = 'slug-san-pham-thu-nghiem'
k6 run tests/load/smoke.js
```
