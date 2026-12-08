// Canvas equivalents of the Plotly marker symbols, in the same order.

export const SYMBOLS = ['circle', 'square', 'diamond', 'cross', 'x', 'triangle-up', 'triangle-down', 'triangle-left', 'triangle-right', 'triangle-ne', 'triangle-se', 'triangle-sw', 'triangle-nw', 'pentagon', 'hexagon', 'hexagon2', 'octagon', 'star', 'hexagram', 'star-triangle-up', 'star-triangle-down', 'star-square', 'star-diamond', 'diamond-tall', 'diamond-wide', 'hourglass', 'bowtie']

type Point = [number, number]

/** Vertices on a circle; angles in degrees, 0 = up, clockwise. `inner` makes a star. */
function radial (r: number, n: number, rotation = 0, inner?: number): Point[] {
  const count = inner === undefined ? n : n * 2
  return Array.from({ length: count }, (_, i) => {
    const radius = inner !== undefined && i % 2 === 1 ? r * inner : r
    const a = (rotation + (360 / count) * i) * Math.PI / 180
    return [radius * Math.sin(a), -radius * Math.cos(a)] as Point
  })
}

function plus (r: number): Point[] {
  const w = r / 3
  return [[-w, -r], [w, -r], [w, -w], [r, -w], [r, w], [w, w], [w, r], [-w, r], [-w, w], [-r, w], [-r, -w], [-w, -w]]
}

function vertices (name: string, r: number): Point[] {
  const s = r * 0.85
  switch (name) {
    case 'square': return [[-s, -s], [s, -s], [s, s], [-s, s]]
    case 'diamond': return radial(r * 1.2, 4)
    case 'cross': return plus(r * 1.15)
    case 'x': return plus(r * 1.15).map(([x, y]) => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2])
    case 'triangle-up': return radial(r * 1.2, 3)
    case 'triangle-down': return radial(r * 1.2, 3, 180)
    case 'triangle-left': return radial(r * 1.2, 3, 270)
    case 'triangle-right': return radial(r * 1.2, 3, 90)
    case 'triangle-ne': return [[-r, -s], [s, -s], [s, r]]
    case 'triangle-se': return [[s, -r], [s, s], [-r, s]]
    case 'triangle-sw': return [[r, s], [-s, s], [-s, -r]]
    case 'triangle-nw': return [[-s, r], [-s, -s], [r, -s]]
    case 'pentagon': return radial(r * 1.1, 5)
    case 'hexagon': return radial(r * 1.1, 6)
    case 'hexagon2': return radial(r * 1.1, 6, 30)
    case 'octagon': return radial(r * 1.05, 8, 22.5)
    case 'star': return radial(r * 1.4, 5, 0, 0.45)
    case 'hexagram': return radial(r * 1.3, 6, 0, 0.58)
    case 'star-triangle-up': return radial(r * 1.5, 3, 0, 0.35)
    case 'star-triangle-down': return radial(r * 1.5, 3, 180, 0.35)
    case 'star-square': return radial(r * 1.4, 4, 45, 0.45)
    case 'star-diamond': return radial(r * 1.4, 4, 0, 0.45)
    case 'diamond-tall': return [[0, -r * 1.4], [r * 0.7, 0], [0, r * 1.4], [-r * 0.7, 0]]
    case 'diamond-wide': return [[0, -r * 0.7], [r * 1.4, 0], [0, r * 0.7], [-r * 1.4, 0]]
    case 'hourglass': return [[-r, -r], [r, -r], [-r, r], [r, r]]
    case 'bowtie': return [[-r, -r], [r, r], [r, -r], [-r, r]]
    default: return []
  }
}

export function symbolPath (name: string, r: number): string {
  const points = vertices(name, r)
  if (points.length === 0) {
    return `M${-r},0a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`
  }
  return `M${points.map(p => p.join(',')).join('L')}Z`
}
