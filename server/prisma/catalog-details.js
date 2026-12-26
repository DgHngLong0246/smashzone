// Only factual fields from the sources listed in catalog-media.json or catalog-specs.js.
export const details = {
  'yonex-nanoflare-700-pro': {
    'Trọng lượng': '4U, 5U', 'Chu vi cán vợt': '4U: G5 · 5U: G5, G6', 'Điểm cân bằng': 'Nhẹ đầu',
    'Vật liệu': 'HM Graphite, NANOMETRIC DR, M40X, Super HMG, Ultra PE Fiber',
    'Công nghệ': 'Sonic Flare System, Aero Frame, Solid Feel Core', 'Màu ảnh': 'Midnight Purple',
  },
  'yonex-arcsaber-11-pro': {
    'Trọng lượng': '3U, 4U', 'Chu vi cán vợt': 'G5', 'Điểm cân bằng': 'Cân bằng',
    'Vật liệu': 'HM Graphite, Super HMG, Ultra PE Fiber',
    'Công nghệ': 'Pocketing Booster, Control-Assist Bumper, Isometric', 'Màu ảnh': 'Grayish Pearl',
  },
  'yonex-astrox-88d-pro': {
    'Vật liệu': 'HM Graphite, CSR, Tungsten, 2G-Namd Flex Force',
    'Công nghệ': 'Rotational Generator System, Power-Assist Bumper', 'Chu vi cán vợt (bản 4U)': 'G5',
  },
  'victor-thruster-f-enhanced': {
    'Chu vi cán vợt': 'G5', 'Mức căng dây': '3U: tối đa 32 lb · 4U: tối đa 31 lb',
    'Vật liệu khung': 'Graphite, PYROFIL, Hard Cored Technology', 'Vật liệu trục': 'Graphite, PYROFIL',
    'Đường kính đũa': '6,5 mm', 'Công nghệ': 'Anti-Torsion',
  },
  'li-ning-axforce-80': { 'Chu vi cán vợt': 'S2 (G5)', 'Chiều dài': '675 mm', 'Đường kính đũa': '6,6 mm' },
  'li-ning-halbertec-9000': { 'Chu vi cán vợt': 'G5', 'Mức căng dây': 'Tối đa 30 lb', 'Điểm cân bằng': '296 ± 2 mm', 'Chiều dài': '675 mm', 'Vật liệu': 'T1100, Ultra-Modulus Graphite' },
  'kumpoo-power-control-k520-pro': { 'Chu vi cán vợt': 'G5', 'Chiều dài': '675 mm', 'Vật liệu khung và thân': 'Sợi carbon' },
  'vnb-v88': { 'Điểm cân bằng': '300 ± 3 mm', 'Mức căng dây': 'Tối đa 30 lb', 'Vật liệu khung và thân': 'High Modulus Graphite' },
  'li-ning-aytt001-2': {
    'Chất liệu thân giày': 'Da tổng hợp và vải dệt', 'Màu ảnh': 'Trắng và xanh ngọc',
    'Bảng size': 'Các mã cỡ hãng liệt kê cho AYTT001-2: 4.5 · 5 · 5.5 · 6.5. Đây là cỡ tham khảo, không phản ánh tồn kho của cửa hàng.',
  },
  'victor-p9200': { 'Đế ngoài': 'Cao su VSR', 'Chất liệu thân giày': 'PU microfiber, V-Tough, lưới đôi', 'Dải chiều dài bản A': '230–295 mm' },
  'victor-a970-ace': { 'Đế ngoài': 'Cao su VSR', 'Chất liệu thân giày': 'PU microfiber và lưới đôi' },
  'yonex-aerus-z2': { 'Công nghệ': 'Power Cushion+, Durable Skin Light, 3D Power Graphite', 'Đế ngoài': 'Cao su', 'Phiên bản trong ảnh': 'Nam' },
  'yonex-comfort-z3': { 'Đế ngoài': 'Cao su', 'Công nghệ đệm': 'Power Cushion+, Feather Bounce Foam', 'Phiên bản trong ảnh': 'Nữ' },
  'ao-cau-long-victec-avt09': { 'Kỹ thuật in': 'In chuyển nhiệt' },
  'yonex-pro-racket-bag-92426': { 'Chất liệu': '90% polyester, 10% polyurethane' },
  'yonex-aerosensa-30': { 'Chất liệu': 'Lông ngỗng, đế bần đặc' },
  'yonex-aerosensa-50': { 'Chất liệu': 'Lông ngỗng, đế bần đặc' },
  'yonex-mavis-350': { 'Công nghệ': 'Wing Rib' },
  'hai-yen-s70': { 'Chất liệu': 'Lông gia cầm tự nhiên' },
  'hai-yen-s80': { 'Chất liệu': 'Lông gia cầm tự nhiên' },
  'cau-long-phuong-huong': { 'Chất liệu': 'Lông gia cầm tự nhiên' },
  'li-ning-no-1': { 'Lõi dây': 'Nylon đa sợi chịu nhiệt' },
  'yonex-ac102ex': { 'Chất liệu': 'Polyurethane' },
  'yonex-ac108ex': { 'Chất liệu': 'Polyurethane' },
  'yonex-ac402ex': { 'Chất liệu': '100% cotton' },
  'li-ning-gm100': { 'Chất liệu': 'PU', 'Kích thước': '7 cm × 27 m', 'Loại quấn cán': 'Lớp đệm cán' },
  'binh-nuoc-the-thao-750ml': { 'Dung tích': '750 ml' },
}
for (const key of ['bg65', 'bg65-titanium', 'bg66-ultimax', 'exbolt-63', 'exbolt-65']) {
  details['yonex-' + key] = { 'Chiều dài bộ dây': '10 m', 'Cấu trúc': 'Dây bện' }
}

const care = {
  'vot-cau-long': 'Chọn trọng lượng và cỡ cán vừa tay. Khi đan dây, đối chiếu mức căng ghi trên thân vợt. Lau khô cán và cất vợt trong bao sau khi chơi.',
  'giay-cau-long': 'Đo cả hai bàn chân khi mang tất thi đấu và dùng số đo lớn hơn để đối chiếu bảng size của hãng. Sau buổi tập, tháo lót nếu có thể và hong giày trong bóng râm.',
  'quan-ao-cau-long': 'Khi thử đồ, hãy thực hiện động tác vươn người và chùng gối để kiểm tra độ thoải mái. Giặt theo nhãn chăm sóc và phơi nơi thoáng mát.',
  'tui-va-balo': 'Đối chiếu chiều dài túi với vợt trước khi chọn. Để riêng đồ ẩm và mở túi cho thoáng sau khi rời sân.',
  'cau-long': 'Sản phẩm được bán theo ống. Kiểm tra hình dạng tán cầu trước khi giao cầu và đậy nắp ống sau khi sử dụng.',
  'day-cuoc': 'Chọn mức căng theo khuyến nghị của khung vợt và cảm giác tay. Kiểm tra vùng dây giao nhau sau mỗi buổi tập để phát hiện sớm điểm sờn.',
  'quan-can': 'Quấn đều từ cuối cán lên trên, giữ các mép chồng nhẹ để bề mặt không bị gồ. Thay lớp quấn khi mất độ bám hoặc bị ẩm lâu.',
}

const advice = {
  'yonex-nanoflare-700-pro': 'Đầu vợt nhẹ giúp đổi hướng nhanh khi chặn cầu và chuyển từ thủ sang công. Phù hợp với người thường xuyên đánh đôi ở giữa sân.',
  'yonex-arcsaber-11-pro': 'Thân cứng và điểm cân bằng trung tính phù hợp với người thích điều cầu, đổi góc và kiểm soát nhịp đánh.',
  'yonex-astrox-88d-pro': 'Dành cho người đánh đôi thiên về tấn công cuối sân. Đầu vợt nặng hỗ trợ những cú đập có đà vung dài.',
  'victor-thruster-f-enhanced': 'Đũa mảnh với công nghệ chống xoắn phù hợp với lối chơi tấn công cần độ ổn định khi tiếp cầu.',
  'tat-the-thao-yonex': 'Chọn tất vừa chân để hạn chế nếp gấp bên trong giày. Giặt và hong khô sau mỗi buổi chơi.',
  'binh-nuoc-the-thao-750ml': 'Dùng để mang nước ra sân tập. Rửa sạch bình và để mở nắp cho khô sau khi dùng.',
  'khan-lau-mo-hoi': 'Dùng lau tay trong thời gian nghỉ giữa các hiệp. Giặt sau mỗi lần dùng và phơi khô trước khi cất.',
  'phan-hut-mo-hoi-tay': 'Dùng một lượng nhỏ trên tay khô trước khi cầm vợt. Đậy kín hộp và tránh để phấn rơi xuống mặt sân.',
  'de-lot-giay-cau-long': 'Đối chiếu chiều dài và hình dạng với lót giày đang dùng. Hong khô sau khi tập.',
  'bong-tap-co-tay-power-ball': 'Dụng cụ tập cổ tay ngoài sân. Bắt đầu với tốc độ chậm và cất ở nơi khô ráo.',
  'moc-khoa-hinh-vot-cau-long': 'Gắn vào chùm chìa khóa hoặc khóa kéo túi thể thao để dễ nhận ra đồ dùng của mình. Tránh kéo mạnh phần móc.',
  'luoi-san-cau-long': 'Kiểm tra chiều rộng sân và vị trí cột trước khi lắp. Cuộn lưới khi khô để tránh rối và ẩm mốc.',
  'bo-gen-bao-ve-khung-vot': 'Đối chiếu đường kính lỗ và kiểu gen với khung vợt trước khi thay. Kiểm tra gen mỗi lần đan lại dây.',
}

export function describe(key, category, name, specs) {
  const facts = Object.entries(specs).filter(([label, value]) => value && !label.startsWith('Nguồn'))
    .slice(0, 3).map(([label, value]) => label + ': ' + value).join(' · ')
  const guidance = advice[key] || (key.startsWith('bang-bao-ve-') ? 'Đo chu vi vị trí đeo để chọn cỡ vừa vặn. Giặt theo hướng dẫn trên nhãn và để khô tự nhiên.' : '')
  return [name, guidance, facts, care[category]].filter(Boolean).join('\n\n')
}

export const chartSources = {}
function sizeGuide(keys, source, chart) {
  for (const key of keys) {
    details[key] = { ...details[key], 'Bảng size': 'Tham khảo theo hãng (cm → EU), không phải tồn kho: ' + chart }
    chartSources[key] = source
  }
}
sizeGuide(['yonex-aerus-z2', 'yonex-comfort-z3', 'yonex-power-cushion-65z3', 'yonex-sonic-smash'],
  'https://www.racket-world.de/media/image/storage/opc/yonex-grtab-schuhe.pdf',
  '22 → 35 · 22,5 → 36 · 23 → 37 · 23,5 → 37,5 · 24 → 38 · 24,5 → 39 · 25 → 39,5 · 25,5 → 40 · 26 → 40,5 · 26,5 → 41 · 27 → 42 · 27,5 → 43 · 28 → 44 · 28,5 → 44,5 · 29 → 45 · 29,5 → 45,5')
sizeGuide(['victor-p9200', 'victor-a970-ace'],
  'https://www.racket-world.de/media/image/storage/opc/victor-schuhe-mae-fr-grtab.pdf',
  'Nam: 23 → 37 · 24 → 38 · 24,5 → 39 · 25,5 → 40 · 26,5 → 41 · 27 → 42 · 27,5 → 43 · 28 → 44 · 29 → 45')
sizeGuide(['mizuno-wave-claw-3'], 'https://mys.mizuno.com/products/wave-claw-pro-2',
  '23,5 → 37 · 24 → 38 · 24,5 → 38,5 · 25 → 39 · 25,5 → 40 · 26 → 40,5 · 26,5 → 41 · 27 → 42')
