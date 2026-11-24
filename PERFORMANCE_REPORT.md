# Báo cáo hiệu năng sau nâng cấp

| Chỉ số build | Trước | Sau |
|---|---:|---:|
| JS entry gzip | 117,32 kB | 115,50 kB |
| CSS gzip | 7,60 kB | 8,31 kB |
| Thời gian build một lần | 2,36 s | 2,89 s |

JS entry giảm 1,82 kB gzip. Trang chủ được tách thành chunk tải theo route. Tổng JS tải khi vào trang chủ có thể khác JS entry. CSS tăng 0,71 kB gzip cùng các bố cục mới.

Bảng bán chạy đọc OrderItem của đơn đã giao và đã thanh toán. Cache theo bốn khoảng thời gian cố định, TTL 60 giây trong mỗi process và dùng chung promise giữa các request cùng khóa. Catalog hiển thị 12 mục mỗi trang. Gợi ý tìm kiếm giới hạn bốn mục, đợi 350 ms và hủy request cũ khi đổi truy vấn. Log API ghi thời gian xử lý cho lỗi và phản hồi từ 800 ms.

Build và kiểm tra cú pháp đạt. Kiểm thử API trên PostgreSQL nhúng đã xác minh kết quả bán chạy từ đơn hoàn tất và kiểm tra khoảng thời gian sai. Chưa đo Lighthouse, LCP, INP, CLS hoặc p95/p99 trên staging. Chưa có căn cứ để thêm index, đổi pool hoặc cam kết công suất.
