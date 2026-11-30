const racket = {
  weight: ['Trọng lượng', 'variant'],
  stiffness: ['Độ cứng'],
  balance: ['Điểm cân bằng'],
  tension: ['Mức căng dây'],
  playStyle: ['Lối chơi'],
  level: ['Trình độ'],
}
const color = ['Màu sắc', 'variant']
const size = ['Kích cỡ', 'variant']
const gender = ['Giới tính']

export const categoryFields = {
  'vot-cau-long': racket,
  'giay-cau-long': {
    size, gender: ['Đối tượng'], highlight: ['Điểm nổi bật'], fit: ['Form giày'],
    court: ['Loại sân'], segment: ['Phân khúc'], technology: ['Công nghệ'], color,
  },
  'quan-ao-cau-long': { size, color, gender, garment: ['Loại trang phục'] },
  'tui-va-balo': { bagType: ['Loại túi'], capacity: ['Sức chứa'], color },
  'day-cuoc': { gauge: ['Đường kính dây'], stringType: ['Đặc tính dây'], color },
  'cau-long': { speed: ['Tốc độ'], material: ['Chất liệu'] },
  'quan-can': { color, material: ['Chất liệu'] },
}

export const garmentTypes = ['Áo', 'Quần', 'Váy', 'Bộ quần áo']

export const priceRanges = [
  { label: 'Dưới 500.000 ₫', max: 499999.99 },
  { label: '500.000 ₫ đến dưới 1 triệu', min: 500000, max: 999999.99 },
  { label: '1 đến dưới 2 triệu', min: 1000000, max: 1999999.99 },
  { label: '2 đến dưới 3 triệu', min: 2000000, max: 2999999.99 },
  { label: 'Từ 3 triệu', min: 3000000 },
]
