# Tiến độ triển khai SmashZone

Cập nhật 24/11/2026. Mã nguồn và migration ở workspace. Kiểm thử API dùng PostgreSQL nhúng tách biệt. Kết quả và giới hạn xác minh có trong [TEST_REPORT.md](TEST_REPORT.md).

## Phase 1 – Nền tảng và bảo mật

- Hoàn thành cấu hình rewrite API cùng origin, readiness PostgreSQL, mã tra log và kiểm tra cú pháp. Giữ phân quyền role, owner, CSRF và cookie tại backend. Xóa email cá nhân có sẵn và secret mẫu yếu khỏi file môi trường mẫu.
- File chính gồm `vercel.ts`, `render.yaml`, `server/src/app.js`, `server/src/routes/health.js`, các mẫu môi trường, `scripts/lint.mjs`, `scripts/smoke.mjs` và `.github/workflows/ci.yml`. Phase 1 dùng schema có sẵn.
- Smoke cục bộ và kiểm thử quyền đạt. Truy vấn đọc với URL PostgreSQL hiện tại chưa chạy được. Sau khi cập nhật hai dependency gián tiếp của Prisma, npm audit báo 0 lỗ hổng.

## Phase 2 – Catalog, giỏ hàng, đơn hàng và VNPAY

- Catalog chuyển sang thẻ danh mục từ DB, có đếm còn hàng, điều hướng, khuyến mãi, trang riêng, lọc URL và giá theo SKU. Ảnh Phụ kiện tạo bằng ImageGen tích hợp và nén còn khoảng 39 kB ở `client/public/images/category-8.jpg`. Prompt dùng ảnh catalog studio nền xám nhạt với khăn thể thao xanh, băng cổ tay đen và bình nước xanh lime, bố cục giữa khung và không có chữ hay logo.
- Giỏ hỗ trợ chọn dòng và mua ngay theo số lượng. Đặt đơn yêu cầu idempotency key, truy lại đơn vừa gửi, tính giá ở DB, trừ tồn nguyên tử và lưu snapshot. Trang đơn hàng hỗ trợ tìm mã và bộ lọc quản trị.
- VNPAY có URL ký backend, Return URL, IPN, QueryDr, lịch sử, thử lại và hoàn tiền thủ công. Test cục bộ đã chạy IPN và kiểm tra tồn. QueryDr qua mạng và cổng thanh toán chờ merchant Sandbox và staging HTTPS.
- File chính gồm `client/src/pages/public/{Storefront,Catalog,ProductDetail,Cart,Checkout}.jsx`, `client/src/pages/user/{Orders,PaymentResult}.jsx`, trang quản trị, `shared/catalog-fields.mjs` và các module `catalog`, `cart`, `orders`, `payments`, `vnpay`.
- Migration gồm `20261124000100_checkout_idempotency`, `20261124000200_category_catalog`, `20261124000300_vnpay_enums` và `20261124000400_vnpay_payments`.

## Phase 3 – UI, báo cáo và ảnh

- Thêm so sánh 2–3 vợt, dialog bộ lọc trên mobile, liên hệ và chính sách có cấu hình, báo cáo doanh thu đã giao và thực thu COD/VNPAY. Tối ưu cách tải ảnh và dữ liệu ảnh ở danh sách. Dọn ảnh có chế độ xem trước và kiểm tra tham chiếu.
- File chính gồm `client/src/styles.css`, `client/src/components/products/ProductCard.jsx`, `client/src/pages/admin/Dashboard.jsx`, `client/src/pages/public/InfoPages.jsx`, `server/src/routes/{admin,uploads}.js`, `server/src/services/images.js` và `server/prisma/prune-images.js`. Cột theo dõi ảnh và hoàn tiền ở migration `20261124000800_asset_and_refund_tracking`.
- Build, API dashboard và xác định ảnh có thể dọn đã chạy. Cần nghiệm thu trình duyệt tại 360, 768 và 1280 px, hiệu năng mạng và upload Cloudinary.

## Phase 4 – Tiện ích, nghiệp vụ và vận hành

- Thêm yêu thích, mã ưu đãi, đánh giá sau giao hàng, sổ địa chỉ, căng dây theo quy tắc từng vợt, combo theo tồn thành phần, gợi ý qua bộ lọc và banner. Hướng dẫn triển khai có backup, phục hồi và đối soát.
- File chính gồm `client/src/pages/user/Shopping.jsx`, `client/src/pages/admin/ManageShopping.jsx`, `client/src/pages/public/ProductReviews.jsx`, `server/src/routes/shopping.js`, `server/src/services/{coupons,inventory}.js`, `server/prisma/schema.prisma` và [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
- Migration gồm `20261124000500_shopping_tools`, `20261124000600_stringing_banners` và `20261124000700_bundle_inventory`. Kiểm thử đã bao phủ quyền địa chỉ, mã hết lượt, xét duyệt đánh giá, tiền căng dây, tồn combo và banner. Triển khai từ xa phụ thuộc cấu hình của chủ cửa hàng.

## Phase 5 – Nghiệm thu

- Kiểm tra hai bộ API, build, cú pháp, Prisma, smoke và diễn tập giữ dữ liệu COD cũ qua migration và phục hồi. Các file chính gồm `server/test/{fixture,api.test,shopping.test}.js` và [TEST_REPORT.md](TEST_REPORT.md).
- Mốc còn lại gồm PostgreSQL nhiều kết nối, duyệt trên trình duyệt và kiểm thử dịch vụ bên ngoài.

## Đợt tối ưu hiệu năng và giao diện

Đã đo build trước/sau, cập nhật trang chủ, điều hướng, gợi ý, bảng bán chạy và log độ trễ. Đã tạo profile tải đọc. Nghiệm thu còn lại gồm màn hình thật, Lighthouse, query plan, staging load và mở rộng trường quản trị banner.
