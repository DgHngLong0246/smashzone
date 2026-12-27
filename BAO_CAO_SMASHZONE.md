# SmashZone · Báo cáo nghiệm thu 27/12/2026

- **Phase 3** đã lên main. Render trả về danh sách ưu đãi rỗng vì chưa cấu hình giá vốn và bật chính sách cho SKU. Mã thủ công cũng cần SKU đủ điều kiện.
- **Phase 4** bổ sung hàng đợi xác nhận, hẹn liên hệ, sửa giao hàng, cảnh báo, nhật ký và đóng gói. Đơn COD chỉ ghi nhận doanh số sau khi giao và xác nhận đã thu tiền. Xác nhận lặp chỉ tạo một sự kiện.
- **Phase 5** tối ưu ảnh WebP, tải từng phần trang chủ, tìm kiếm, đánh giá sau mua và tách gói React. Gói JS lớn nhất khoảng 263 kB. Build thành công, còn cảnh báo chú thích Zod.
- **Kiểm thử** đạt 9/9 trên PostgreSQL riêng, lint và Prisma validate đều đạt. Chrome chạy luồng khách đặt hàng tới Admin đóng gói trên 7 trang, 6 độ rộng từ 320 đến 1440 px, sáng và tối. Không phát sinh giao dịch thật.
- **Trước khi lên main** cần phê duyệt migration 20261227000300_order_review trên Neon. Kiểm tra trạng thái migration từ bản sạch của nhánh smashzone/phase4-5 trước khi cập nhật. Không reset hoặc seed database thật.

## Kiểm tra nhanh

1. Vào /admin/promotions, chọn SKU và xem trước mức giảm theo chi phí thật.
2. Mở cửa sổ riêng tư, đặt đơn COD trên môi trường thử, kiểm tra mã đơn và tra cứu.
3. Vào /admin/orders, xác nhận, đóng gói, giao hàng rồi xác nhận thu COD. Kiểm tra doanh số và lịch sử.
