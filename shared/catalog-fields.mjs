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
  'giay-cau-long': { size, color, gender },
  'quan-ao-cau-long': { size, color, gender, garment: ['Loại trang phục'] },
  'tui-va-balo': { bagType: ['Loại túi'], capacity: ['Sức chứa'], color },
  'day-cuoc': { gauge: ['Đường kính dây'], stringType: ['Đặc tính dây'], color },
  'cau-long': { speed: ['Tốc độ'], material: ['Chất liệu'] },
  'quan-can': { color, material: ['Chất liệu'] },
}
