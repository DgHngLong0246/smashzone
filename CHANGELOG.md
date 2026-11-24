# Nhật ký thay đổi SmashZone

## 24/11/2026

- Catalog ưu tiên thẻ danh mục, tìm kiếm và khuyến mãi. Bổ sung ảnh Phụ kiện, quản lý ảnh/thứ tự danh mục, giá theo SKU, bộ lọc kỹ thuật và so sánh vợt.
- Giỏ hỗ trợ chọn dòng, mua ngay theo số lượng, khóa idempotency, truy hồi đơn vừa gửi và snapshot đơn hàng.
- Tích hợp VNPAY 2.1.0 gồm xác minh IPN, tra cứu, xử lý gửi lại, hết hạn, gắn giao dịch đến muộn và theo dõi hoàn tiền thủ công. COD dùng chung luồng quản lý đơn.
- Thêm mã ưu đãi, yêu thích, sổ địa chỉ, đánh giá sau giao hàng, banner, cấu hình căng dây và combo trừ tồn theo thành phần.
- Dashboard phân biệt doanh thu đơn đã giao và tiền thu. Bổ sung lọc ngày, số liệu theo phương thức, bán chạy và đơn hủy.
- Thêm trang chính sách cấu hình được, ảnh responsive, kiểm tra tham chiếu để dọn ảnh, readiness và định danh lỗi HTTP.
- Cập nhật CI, cấu hình Vercel/Render và tài liệu cài đặt, triển khai, kiểm thử, đối soát và phục hồi.
- Áp dụng bản vá có phạm vi cho `deepmerge-ts` và `effect` dưới `@prisma/config`, giữ Prisma 6.19.3.
