# Kế hoạch phát triển SmashZone

## Ưu tiên và trạng thái ngày 24/11/2026

| Hạng mục | Ưu tiên | Tiến độ và mốc xác nhận tiếp theo |
|---|---|---|
| T1–T2 · Nền tảng, API và bảo mật | P0/P1 | Đã viết cấu hình proxy, readiness, lint và kiểm thử quyền. Smoke cục bộ đạt, npm audit báo 0 sau khi vá. Cần smoke Vercel/Render và chạy trên PostgreSQL 17 thực. |
| T3 · Chọn dòng, đặt hàng và tồn | P1 | Đã có idempotency, khôi phục đơn, tồn nguyên tử và snapshot. Test API cục bộ đạt. Cần chạy ca tranh SKU với nhiều kết nối PostgreSQL. |
| T4 · Catalog theo danh mục | P1 | Đã có thẻ, lọc URL, giá SKU, quản trị danh mục và bảng so sánh. Cần rà trên thiết bị và bổ sung thông số cửa hàng. |
| T5 · Quản lý đơn hàng | P1 | Đã có tìm mã, lọc ngày/trạng thái/phương thức và lịch sử thanh toán. Ca COD và hủy đã kiểm tra API. |
| T13 · VNPAY Sandbox | **P1** | Đã viết tích hợp và chạy ca IPN cục bộ. Cần merchant Sandbox, HTTPS, IPN đã khai báo và chạy QueryDr qua cổng. Hoàn tiền qua portal. |
| T6–T9 · Lọc, so sánh, báo cáo, UI và ảnh | P2 | Đã cập nhật mã nguồn. Cần kiểm tra bàn phím, ba kích thước, LCP và upload Cloudinary. |
| T11–T12 · Tiện ích và nghiệp vụ cầu lông | P2/P3 | Đã kết nối DB và kiểm tra các luồng chính. Cần xác nhận quy tắc kinh doanh, nhập dữ liệu và chạy thử trên trình duyệt. |
| T10 · Phát hành và vận hành | P1 trước bán thật | Đã viết cấu hình và hướng dẫn. Cần biến môi trường, nội dung chính sách, diễn tập backup/restore PostgreSQL thực và nghiệm thu staging. |

Chi tiết xem [tiến độ](IMPLEMENTATION_PROGRESS.md) và [kiểm thử](TEST_REPORT.md). Ước lượng bên dưới thuộc kế hoạch ban đầu.

Dành cho một sinh viên đã quen với React, Express và Prisma. Thời lượng tính theo ngày công, mỗi ngày khoảng 5–6 giờ tập trung. Ước lượng gồm triển khai và kiểm tra nhiệm vụ, chưa gồm thời gian chờ tài khoản dịch vụ hoặc chuẩn bị toàn bộ ảnh sản phẩm. Giữ React, Express và PostgreSQL hiện tại.

| Phạm vi | Kết quả cần đạt |
|---|---|
| Bắt buộc để hoàn thành đồ án | Có bản demo hoạt động, khách tìm và chọn SKU, giỏ, đặt COD, xem/hủy đơn; admin tạo sản phẩm, xử lý đơn; đúng quyền, giá và tồn. Hoàn thành T1–T5. |
| Giúp đồ án nổi bật | Lọc theo đặc tính vợt, bảng so sánh, dashboard bán chạy và trình bày tốt trên mobile. Ưu tiên T6–T8 theo thời gian còn lại. |
| Cần để kinh doanh thực tế | Dữ liệu/ảnh thật, liên hệ, bảo hành/đổi trả, phí giao rõ ràng, đối soát COD, sao lưu/khôi phục, giám sát và cấu hình email triển khai. Hoàn thiện thêm T8–T10. COD có thể là phương thức duy nhất khi phù hợp vận hành. |
| Phát triển tương lai | Thanh toán trực tuyến, coupon, wishlist, đánh giá, sổ địa chỉ, banner động, dịch vụ căng dây, combo, gợi ý nâng cao. Chọn theo nhu cầu sử dụng. |

Các mức ưu tiên P0/P1/P2/P3 tương ứng nghiêm trọng, cao, trung bình và thấp.

## Phase 1 – Sửa lỗi nghiêm trọng và bảo mật

| Nhiệm vụ | Vấn đề | Giải pháp đề xuất | File/module | Ưu tiên | Độ khó | Thời lượng | Phụ thuộc | Tiêu chí hoàn thành |
|---|---|---|---|---|---|---|---|---|
| T1. Nối API staging | SPA fallback có thể trả HTML cho /api khi triển khai mặc định | Thêm cấu hình proxy staging trước fallback, đặt origin và cookie HTTPS, dùng Node 22 để tái hiện đích deploy | vercel.ts, render.yaml, README.md, scripts/smoke.mjs, client/src/services/api.js | P0 | Vừa | 1 ngày | Có endpoint Render và môi trường staging | Smoke đạt deep link, asset, health, catalog JSON và 401; trình duyệt đăng nhập và tải lại vẫn nhận phiên |
| T2. Nghiệm thu nền tảng và bảo mật | Thiếu DB riêng và chưa có kết quả audit dependency | Chuẩn bị PostgreSQL thử nghiệm, chạy validate/migrate/test và npm audit khi registry truy cập được; thêm lint tối thiểu và chuỗi kiểm tra chạy trên Node 22; xác minh CSRF, role, owner, giá, upload và cookie | package.json, server/test/api.test.js, middleware, validators, migrations, README.md | P1 | Vừa | 2–3 ngày | PostgreSQL tách biệt; phần kiểm tra cookie staging cần T1 | DB mới áp đủ migration; test đạt và báo kết quả advisory; user bị từ chối ở admin, đơn khác chủ không đọc/hủy được, giá server dùng DB, cấu hình cookie phù hợp |

## Phase 2 – Hoàn thiện chức năng cốt lõi

| Nhiệm vụ | Vấn đề | Giải pháp đề xuất | File/module | Ưu tiên | Độ khó | Thời lượng | Phụ thuộc | Tiêu chí hoàn thành |
|---|---|---|---|---|---|---|---|---|
| T3. Gửi lại đơn an toàn | Thất lạc phản hồi khiến khách không biết đơn đã tạo | Tạo mã cho lần submit và giữ qua retry, lưu unique theo user + mã trong transaction; trả đơn cũ khi gửi lại cùng payload, từ chối khi dùng lại mã với dữ liệu khác | Checkout.jsx, CartContext.jsx, routes/orders.js, validators/checkout.js, services/orders.js, schema.prisma và migration | P1 | Cao | 2–3 ngày | T2 | Hai yêu cầu đồng thời hoặc retry sau mất phản hồi cho đúng một đơn và một lần trừ tồn; giỏ mới vẫn nguyên khi lấy lại đơn cũ |
| T4. Nghiệm thu danh mục và SKU | Dữ liệu demo ảnh chung và thông số ít, chưa kiểm tra chu trình admin → public | Tạo bộ mẫu có ảnh đúng, size giày/quần áo và trọng lượng vợt, đúng SKU/tồn; kiểm tra ẩn/hiện, lọc tên có/không dấu, empty state và mua ngay | seed-data.js, seed.js, Catalog.jsx, ProductDetail.jsx, ProductEditor.jsx, services/catalog.js | P1 | Vừa | 2–3 ngày | T1–T2 | Admin thêm, sửa và ẩn sản phẩm; catalog/slug phản ánh sau tải lại; SKU hết hàng không đặt được; dữ liệu đơn cũ vẫn hiển thị |
| T5. Nghiệm thu và tìm đơn | Admin lọc được trạng thái nhưng chưa tìm theo mã; chưa chạy trọn chu trình | Bổ sung tìm mã, duy trì phân trang; thống nhất điều kiện hủy trong UI và API; viết checklist demo và chạy đủ tám luồng audit | ManageOrders.jsx, Orders.jsx, routes/orders.js, validators/checkout.js, services/orders.js, server/test/api.test.js | P1 | Vừa | 2–3 ngày | T2–T4 | Tìm đúng đơn theo mã và lọc trạng thái; khách thấy cập nhật sau tải lại; hủy đơn hợp lệ hoàn tồn đúng một lần; đơn đã giao từ chối hủy; đủ tám kịch bản có kết quả |

**Mốc nghiệm thu đồ án sau Phase 2.** Tổng dự kiến 9–13 ngày công. Có thể triển khai T3 và chuẩn bị dữ liệu T4 độc lập sau khi môi trường kiểm thử sẵn sàng.

## Phase 3 – Tối ưu UI/UX và nghiệp vụ

| Nhiệm vụ | Vấn đề | Giải pháp đề xuất | File/module | Ưu tiên | Độ khó | Thời lượng | Phụ thuộc | Tiêu chí hoàn thành |
|---|---|---|---|---|---|---|---|---|
| T6. Bộ lọc vợt và so sánh | Thuộc tính JSON tự do và chưa lọc | Chuẩn hóa trọng lượng SKU, độ cứng và lối chơi trước; thêm cân bằng, căng dây, trình độ khi có dữ liệu. So sánh 2–3 vợt cùng danh mục | schema.prisma nếu cần, validators/catalog.js, services/catalog.js, Catalog.jsx, ProductDetail.jsx, ProductEditor.jsx | P2 | Vừa | 3–5 ngày | T4 | Lọc 3U/4U/5U theo SKU khả dụng, kết hợp bộ lọc đúng, URL giữ tiêu chí; bảng so sánh xử lý trường thiếu |
| T7. Dashboard và báo cáo đơn giản | Đếm user lẫn admin; thiếu bán chạy và khoảng thời gian | Đếm riêng customer, ghi rõ doanh thu đơn đã giao gồm/tách phí, thêm top bán chạy và khoảng ngày, xem trước khi cân nhắc CSV | routes/admin.js, Dashboard.jsx, test/api.test.js | P2 | Vừa | 2–3 ngày | T5 | Fixture gồm đơn chờ/hủy/giao cho tổng, top và kỳ báo cáo đúng; ranh giới ngày theo múi giờ cửa hàng được kiểm tra |
| T8. Nghiệm thu giao diện và nội dung cửa hàng | Responsive, focus, thông báo và link sâu chưa chạy; liên hệ/bảo hành còn thiếu | Kiểm tra 360/768/1280 px và bàn phím; cải thiện field error, focus, ảnh đại diện và nội dung liên hệ/bảo hành/đổi trả; đồng bộ phí trên UI và API | styles.css, StoreLayout.jsx, UI.jsx, InfoPages.jsx, Checkout.jsx, ProductCard.jsx | P2 | Vừa | 2–4 ngày | T4–T5; có nội dung chính sách nếu bán thật | Tìm, lọc, giỏ và checkout dùng được ở ba kích thước; focus quay về nút sau dialog; tải trực tiếp route được; thông tin hỗ trợ và phí rõ ràng |
| T9. Vòng đời ảnh và hiệu năng | Ảnh bỏ dở còn trên Cloudinary; chưa đo payload | Ghi nhận ảnh tạm và dọn ảnh không tham chiếu sau thời gian chờ; ảnh responsive, đo hiệu năng trước khi sửa query hay thêm index | uploads.js, services/catalog.js, ProductEditor.jsx, ProductCard.jsx, seed.js | P2 | Vừa | 2–4 ngày | T2, T4, Cloudinary staging | Gỡ ảnh/đóng form an toàn, ảnh đang sử dụng còn nguyên; ghi kích thước payload, ảnh hero và LCP trước/sau trên cùng điều kiện |

## Phase 4 – Bổ sung chức năng nâng cao và triển khai

| Nhiệm vụ | Vấn đề | Giải pháp đề xuất | File/module | Ưu tiên | Độ khó | Thời lượng | Phụ thuộc | Tiêu chí hoàn thành |
|---|---|---|---|---|---|---|---|---|
| T10. Chuẩn bị vận hành thật | Chưa xác minh SMTP, readiness, sao lưu và COD | Chốt quy trình thu/đối soát COD, cấu hình SMTP/Cloudinary và biến môi trường, tách liveness/readiness, ghi log tối thiểu; kiểm tra khôi phục trên DB riêng | routes/health.js, routes/auth.js, services/email.js, services/orders.js, render.yaml, README.md | P1 trước bán thật | Vừa | 3–5 ngày | T1–T5, nội dung T8 và ảnh T9 | Smoke staging đạt, email reset dùng một lần, upload đạt; có quy trình đối soát, cảnh báo lỗi và biên bản khôi phục DB riêng |
| T11. Tiện ích mua sắm | Thiếu coupon, wishlist, review, sổ địa chỉ và chương trình nổi bật | Làm từng tiện ích theo nhu cầu; khi thêm coupon tính giá ở server, lưu số tiền giảm trong snapshot và cập nhật ràng buộc tổng tiền | App.jsx, trang Account/Catalog/Checkout, routes/admin.js, services/orders.js, Prisma | P2–P3 | Vừa | 2–4 ngày cho mỗi tiện ích | T3, T5 | Mỗi mẫu dữ liệu đúng owner; wishlist không trùng; review có chính sách duyệt; coupon hết hạn hoặc vượt lượt bị chặn; địa chỉ sửa không đổi đơn cũ |
| T12. Dịch vụ cầu lông | Thiếu căng dây theo tùy chọn, combo và gợi ý trình độ/ngân sách | Ưu tiên phụ phí căng dây theo lựa chọn hợp lệ, snapshot dây và lực căng; combo trừ tồn thành phần, gợi ý dựa trên bộ lọc; thêm banner động khi cần chiến dịch | ProductDetail.jsx, Catalog.jsx, Checkout.jsx, services/orders.js, validators, schema.prisma | P3 | Cao | 3–6 ngày cho mỗi nghiệp vụ | T3, T5–T6 | Lực căng vượt giới hạn bị từ chối; tổng tiền phản ánh lựa chọn; combo hết một thành phần không đặt được; gợi ý giữ giới hạn ngân sách |
| T13. Thanh toán VNPAY | Cần thanh toán trực tuyến bên cạnh COD | Dùng VNPAY 2.1.0, xác minh IPN/QueryDr, lưu giao dịch và ghi nhận hoàn tiền qua quy trình merchant | Checkout.jsx, routes/payments.js, services/vnpay.js, services/payments.js, Prisma | P1 | Cao | 5–8 ngày | T3, T5, HTTPS và tài khoản Sandbox | Sandbox xác minh thành công, thất bại, IPN lặp, lệch tiền, hết hạn và hoàn tiền; trạng thái đơn và thanh toán khớp |

Các ước lượng Phase 3–4 dùng để chọn phạm vi theo thời gian. T10 là mốc trước khi mở bán. T11–T13 có thể tách riêng theo nhu cầu sau khi bản COD ổn định.

## Mốc hiệu năng tiếp theo

Ưu tiên P1 cho kiểm thử tải staging và đo trên PostgreSQL thật. Ưu tiên P2 cho Lighthouse/responsive và mở rộng quản trị banner gồm loại, lịch phát và nội dung giải đấu đã xác minh. Chọn cấu hình pool, index và cache tiếp theo theo số liệu trong [hướng dẫn mở rộng](SCALING_GUIDE.md).
