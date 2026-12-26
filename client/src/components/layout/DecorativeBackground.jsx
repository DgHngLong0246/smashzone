import { Circle, Heart, Sparkle, Sparkles, Zap } from 'lucide-react'

function Racket() {
  return <g transform="rotate(36 50 50)">
    <ellipse cx="50" cy="31" rx="21" ry="27" />
    <path d="M42 7v48m8-51v53m8-50v48M34 15h32M30 25h40M30 35h40M33 45h34" strokeWidth="1" />
    <path d="M50 58v35M50 80v16" /><path strokeWidth="7" d="M50 80v16" />
  </g>
}

export function Shuttle() {
  return <g transform="rotate(32 50 50)">
    <path d="M37 68 15 12l12 6 11-9 12 8 12-8 11 9 12-6-22 56ZM27 18l16 50M50 17v51m23-50L57 68M29 48h42M35 61h30" />
    <path d="M37 70h26v8a13 13 0 0 1-26 0Z" fill="currentColor" />
  </g>
}

const motifs = [
  [Racket, 2, 14, 154, 'violet'], [Sparkle, 17, 10, 32, 'pink'],
  [Heart, 76, 13, 40, 'pink'], [Shuttle, 92, 20, 116, 'blue'],
  [Circle, 4, 45, 28, 'teal'], [Sparkles, 95, 52, 55, 'pink'],
  [Zap, 1, 67, 64, 'blue'], [Shuttle, 11, 86, 96, 'pink'],
  [Sparkle, 54, 77, 28, 'violet'], [Circle, 67, 91, 16, 'blue'],
  [Racket, 91, 78, 160, 'teal'],
]

export default function DecorativeBackground({ quiet }) {
  return <div className="aurora" aria-hidden="true" data-quiet={quiet}>
    <svg className="court" viewBox="0 0 100 100" fill="none" stroke="currentColor">
      <path d="M26 3h48v94H26zM31 3v94M69 3v94M26 10h48M26 90h48M26 36h48M26 50h48M26 64h48M50 3v33m0 28v33" />
    </svg>
    <svg className="flight" viewBox="0 0 400 160" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M0 140C170 155 225 0 150 34S237 163 390 9" strokeDasharray="6 9" />
    </svg>
    {motifs.map(([Icon, x, y, size, color], i) => {
      const custom = Icon === Racket || Icon === Shuttle
      return <svg key={i} viewBox={custom ? '0 0 100 100' : '0 0 24 24'}
        width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"
        style={{ left: x + '%', top: y + '%', color: 'var(--' + color + ')',
          animationDuration: (16 + i) + 's', animationDelay: (-i * 3) + 's' }}>
        <Icon />
      </svg>
    })}
  </div>
}
