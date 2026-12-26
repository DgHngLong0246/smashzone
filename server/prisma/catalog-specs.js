import { pathToFileURL } from 'node:url'
import { Prisma } from '@prisma/client'
import { prisma } from '../src/config/prisma.js'

const yonex2025 = 'https://www.yonex.com/media/wysiwyg/Badminton_Catalog_2025_1.pdf'
const yonex2026 = 'https://www.yonex.com/media/wysiwyg/Catalog/Yonex_Badminton_2026.pdf'
const bagCatalog = 'https://www.yonex.com/media/wysiwyg/2024-Yonex-Badminton-Catalog.pdf'

export const specs = [
  ['yonex-astrox-77-pro', 'AX77-P', yonex2026, {
    'Độ cứng': 'Trung bình', 'Mức căng dây': '4U: 20–28 lb, 3U: 21–29 lb',
  }],
  ['yonex-nanoflare-700-pro', '2NF-700P', yonex2025, {
    'Độ cứng': 'Trung bình', 'Mức căng dây': '4U: 20–28 lb, 5U: 19–27 lb',
  }],
  ['yonex-arcsaber-11-pro', 'ARC11-P', 'https://www.yonex.com/badminton/racquets/arc11-p', {
    'Độ cứng': 'Cứng', 'Mức căng dây': '4U: 19–27 lb, 3U: 20–28 lb', 'Xuất xứ': 'Nhật Bản',
  }],
  ['yonex-pro-racket-bag-92429', 'BA92429', bagCatalog, {
    'Sức chứa': '9 vợt', 'Kích thước': '78 × 36 × 36 cm',
  }],
  ['yonex-pro-racket-bag-92426', 'BA92426', bagCatalog, {
    'Sức chứa': '6 vợt', 'Kích thước': '78 × 28 × 36 cm',
  }],
  ['yonex-aerosensa-30', 'AS-30', 'https://www.yonex.com/aerosensa-3', {
    'Quy cách': '12 quả/ống',
  }],
  ['yonex-aerosensa-50', null, 'https://us.yonex.com/products/aerosensa-50', {
    'Loại cầu': 'Cầu lông vũ',
  }],
  ['yonex-mavis-350', 'M350', 'https://www.yonex.com/m-350', {
    'Chất liệu': 'Váy nylon, đế bần tự nhiên', 'Quy cách': '6 quả/ống',
  }],
  ['yonex-bg65', 'BG65', yonex2025, { 'Đường kính dây': '0,70 mm' }],
  ['yonex-bg65-titanium', 'BG65TI', 'https://www.yonex.com/badminton/bg65ti', { 'Đường kính dây': '0,70 mm' }],
  ['yonex-bg66-ultimax', null, yonex2025, { 'Đường kính dây': '0,65 mm' }],
  ['yonex-bg80-power', null, yonex2025, { 'Đường kính dây': '0,68 mm' }],
  ['yonex-exbolt-63', 'BGXB63', 'https://www.yonex.com/badminton/bgxb63', { 'Đường kính dây': '0,63 mm' }],
  ['yonex-exbolt-65', null, yonex2025, { 'Đường kính dây': '0,65 mm' }],
  ['yonex-astrox-88d-pro', '3AX88D-P', 'https://us.yonex.com/products/astrox-88d-pro', {
    'Độ cứng': 'Cứng', 'Điểm cân bằng': 'Nặng đầu', 'Mức căng dây': '4U: 20–28 lb',
  }],
  ['yonex-astrox-99-pro', '3AX99-P', 'https://www.yonex.com/badminton/astrox-99-pro-3ax99-p', {
    'Độ cứng': 'Cứng', 'Mức căng dây': '4U: 20–28 lb, 3U: 21–29 lb', 'Xuất xứ': 'Nhật Bản',
  }],
  ['li-ning-axforce-80', null, 'https://shopvnb.com/vot-cau-long-lining-axforce-80.html', {
    'Độ cứng': 'Cứng', 'Điểm cân bằng': 'Nặng đầu', 'Điểm cân bằng tham khảo': '305 mm',
    'Phiên bản trọng lượng': '3U, 4U, 5U',
  }],
  ['li-ning-halbertec-9000', null, 'https://shopvnb.com/vot-cau-long-lining-halbertec-9000.html', {
    'Độ cứng': 'Rất cứng', 'Đường kính đũa': '6,6 mm', 'Phiên bản trọng lượng': '3U, 4U',
  }],
  ['victor-thruster-f-enhanced', 'TK-F-C', 'https://www.victorsports.my/product/victor-thruster-f-enhanced-edition-badminton-racket-tk-f-c-27-lbs-unless-special-request-at-remark', {
    'Dòng vợt': 'Thruster F Enhanced Edition',
  }],
  ['kumpoo-power-control-k520-pro', 'K520 Pro', 'https://shopvnb.com/vot-cau-long-kumpoo-power-control-k520-pro.html', {
    'Độ cứng': 'Trung bình', 'Trọng lượng': '4U', 'Mức căng dây': '24–28 lb',
  }],
  ['vnb-v88', 'V88', 'https://shopvnb.com/vot-cau-long-vnb-v88.html', {
    'Độ cứng': 'Trung bình', 'Trọng lượng': '4U', 'Chiều dài': '675 mm', 'Chu vi cán': 'G5',
  }],
  ['yonex-aerus-z2', null, 'https://shopvnb.com/giay-cau-long-yonex-aerus-z2-men.html', {
    'Chất liệu thân giày': 'Vải lưới', 'Điểm nổi bật': 'Siêu nhẹ',
  }],
  ['yonex-comfort-z3', null, 'https://shopvnb.com/giay-cau-long-yonex-comfort-z3.html', {
    'Công nghệ': 'Power Cushion', 'Điểm nổi bật': 'Êm ái',
  }],
  ['yonex-power-cushion-65z3', null, 'https://shopvnb.com/tim-kiem?tu_khoa=65z3', {
    'Công nghệ': 'Power Cushion',
  }],
  ['yonex-sonic-smash', null, 'https://shopvnb.com/giay-cau-long-yonex-sonic-smash.html', {
    'Đế ngoài': 'Cao su vân tổ ong', 'Phân khúc': 'Phổ thông',
  }],
  ['victor-a970-ace', 'A970ACE', 'https://shopvnb.com/giay-cau-long-victor-a970ace.html', {
    'Công nghệ': 'HYPEREVA và E-TPU',
  }],
  ['li-ning-aytt001-2', 'AYTT001-2', 'https://thegioicaulong.vn/p/giay-cau-long-li-ning-nu-p-aytt001-2', {
    'Đối tượng': 'Nữ', 'Công nghệ': 'CLOUD và PROBAR LOC',
  }],
  ['mizuno-wave-claw-3', '71GA2443', 'https://mys.mizuno.com/products/wave-claw-3-71ga2443-2025aw', {
    'Công nghệ': 'MIZUNO WAVE và MIZUNO ENERZY NXT', 'Điểm nổi bật': 'Nhẹ',
  }],
  ['victor-br9615', 'BR9615', 'https://shopvnb.com/tui-cau-long-victor-br9615.html', {
    'Kích thước': '76 × 18 × 33 cm', 'Chất liệu': 'PU và polyester', 'Loại túi': 'Túi đựng vợt',
  }],
  ['victor-br5618', 'BR5618', 'https://shopvnb.com/tui-cau-long-victor-br5618-a-chinh-hang.html', {
    'Loại túi': 'Túi đựng vợt', 'Kích thước phiên bản A': '75 × 18 × 32 cm',
  }],
  ['li-ning-abjp078-3', 'ABJP078-3', 'https://shopvnb.com/tui-cau-long-lining-abjp-078-3-chinh-hang.html', {
    'Kích thước': '76 × 24 × 28 cm', 'Loại túi': 'Túi đựng vợt',
  }],
  ['kumpoo-kb-661', 'KB-661', 'https://shopvnb.com/tui-cau-long-kumpoo-kb-661.html', {
    'Kích thước': '59 × 22 × 31 cm', 'Chất liệu': 'Vải', 'Loại túi': 'Túi đựng vợt',
  }],
  ['balo-kumpoo-kb-524', 'KB-524', 'https://shopvnb.com/balo-cau-long-kumpoo-kb-524.html', {
    'Kích thước': '32 × 17 × 50 cm', 'Loại túi': 'Balo',
  }],
  ['balo-victor-br9016ex', 'BR9016EX', 'https://shopvnb.com/balo-cau-long-victor-br9016ex-ab-trang-xanh-duong-chinh-hang.html', {
    'Loại túi': 'Balo', 'Kích thước phiên bản AB': '32 × 22 × 50 cm',
  }],
  ['kizuna-z66', 'Z66', 'https://www.jellysportshop.com/products/z66-add-on', {
    'Đường kính dây': '0,66 mm', 'Chiều dài dây': '10 m',
  }],
  ['ao-cau-long-victec-avt09', 'AVT09', 'https://shopvnb.com/ao-cau-long-victec-avt09-nam-trang.html', {
    'Giới tính': 'Nam',
  }],
  ['victor-lark-5', 'Lark 5', 'https://nvbplay.vn/product/cau-long-victor-lark-5', {
    'Chất liệu': 'Lông vũ tự nhiên, đế bần tổng hợp',
  }],
  ['vina-star-do', null, 'https://shopvnb.com/ong-cau-long-vina-star-do.html', {
    'Chất liệu': 'Lông vũ tự nhiên', 'Quy cách': '12 quả/ống', 'Xuất xứ': 'Việt Nam',
  }],
  ['yonex-ac102ex', 'AC102EX', 'https://www.yonex.com/news/zheng-jie-advances-to-the-third-round-steadily-2/', {
    'Dòng sản phẩm': 'Super Grap',
  }],
  ['yonex-ac402ex', 'AC402EX', 'https://shopvnb.com/vnb-nha-trang/quan-can-cau-long.html', {
    'Loại quấn cán': 'Quấn cốt cán',
  }],
  ['victor-gr50', 'GR50', 'https://www.sportscenter.co.id/index.php/product/v/new-color-grip-cushion-wrap-victor-gr-50-gr-50-gr50', {
    'Chất liệu': 'Polyurethane', 'Loại quấn cán': 'Lớp đệm cán',
  }],
  ['kumpoo-k003', 'K003', 'https://shopvnb.com/quan-can-vot-cau-long-kumpoo-k003.html', {
    'Chất liệu': 'Cao su',
  }],
  ['taro-tr024', 'TR024', 'https://shopvnb.com/quan-can-cau-long-taro-tr024.html', {
    'Chất liệu': 'Cao su',
  }],
  ['t-t-pro-tt103', 'TT103', 'https://shopvnb.com/quan-can-cau-long-t-t-pro-tt103.html', {
    'Chất liệu': 'Polyurethane và cao su',
  }],
]

export async function enrichCatalogSpecs() {
  const entries = specs.map(([key, modelCode, source, specifications]) =>
    Prisma.sql`(${key}::text, ${modelCode}::text, ${JSON.stringify({ ...specifications, 'Nguồn thông số': source })}::jsonb)`)
  return prisma.$executeRaw`
    UPDATE "Product" p
    SET specifications = v.specs || COALESCE(p.specifications, '{}'::jsonb),
        "modelCode" = COALESCE(NULLIF(p."modelCode", ''), v.code),
        "updatedAt" = CURRENT_TIMESTAMP
    FROM (VALUES ${Prisma.join(entries)}) AS v(key, code, specs)
    WHERE p."catalogKey" = v.key AND NOT p.archived
      AND (p.specifications IS DISTINCT FROM v.specs || COALESCE(p.specifications, '{}'::jsonb)
        OR p."modelCode" IS DISTINCT FROM COALESCE(NULLIF(p."modelCode", ''), v.code))
  `
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const updated = await enrichCatalogSpecs()
    console.log('Đã bổ sung thông số cho', updated, 'sản phẩm.')
  } catch (error) {
    console.error('Không thể bổ sung thông số:', error.code || error.name)
    process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}
