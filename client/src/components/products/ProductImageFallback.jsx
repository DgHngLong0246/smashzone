import { Backpack, CircleDashed, Footprints, Package, Shirt, Cable, Wind } from 'lucide-react'
import { Shuttle } from '../layout/DecorativeBackground.jsx'

function Racket() {
  return <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.5">
    <g transform="rotate(38 32 32)">
      <ellipse cx="32" cy="20" rx="14" ry="18" />
      <path d="M32 38v23M32 49v12" strokeWidth="4" />
      <path d="M25 5v30M32 3v34M39 5v30M20 12h24M18 20h28M20 28h24" strokeWidth="1" />
    </g>
  </svg>
}

function Birdie() {
  return <svg viewBox="0 0 100 100" stroke="currentColor" strokeWidth="4" fill="none"><Shuttle /></svg>
}

const symbols = {
  'vot-cau-long': Racket, 'giay-cau-long': Footprints, 'quan-ao-cau-long': Shirt,
  'tui-va-balo': Backpack, 'cau-long': Birdie, 'day-cuoc': Cable, 'quan-can': CircleDashed, 'phu-kien': Wind,
}

export default function ProductImageFallback({ product }) {
  const Icon = symbols[product.category?.slug] ?? Package
  return <span className="product-art" role="img" aria-label={'Hình minh họa cho ' + product.name}>
    <Icon aria-hidden="true" />
    <strong>{product.brand?.name || product.category?.name}</strong>
    <small>Hình minh họa</small>
  </span>
}
