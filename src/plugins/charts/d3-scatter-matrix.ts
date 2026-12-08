import { ascending, extent, max, quantileSorted, sum, thresholdSturges } from 'd3-array'
import { format } from 'd3-format'
import { polygonContains } from 'd3-polygon'
import { scaleLinear, scalePoint, scaleUtc } from 'd3-scale'
import { select, type Selection } from 'd3-selection'
import { utcFormat } from 'd3-time-format'
import { DEFAULT_CHART_COLORS } from '@/plugins/util/colors'
import { buildDimensions, buildSeries, type Dimension, type Series, type UserSelection } from './d3-scatter-matrix-data'
import { SYMBOLS, symbolPath } from './symbols'

export type ClickHandler = (dbId: number) => void
export type SelectionHandler = (dbIds: number[]) => void
export type DiagonalType = 'histogram' | 'box' | 'scatter'
export type DragMode = 'select' | 'lasso'

export interface ScatterMatrixParams {
  element: HTMLElement
  darkMode: boolean
  columnsToIgnore: string[]
  colors?: string[]
  userSelection?: UserSelection
  /** Fixed size in px. Leave unset to follow the container. */
  width?: number
  height?: number
  clickHandler?: ClickHandler
  selectionHandler?: SelectionHandler
  groups?: { [index: string]: string }
  datasets?: { [index: string]: string }
  diagonal?: DiagonalType
  dragMode?: DragMode
  showUpperHalf?: boolean
  /** Below this cell size the chart scrolls instead of shrinking. */
  minCellSize?: number
  pointSize?: number
  bins?: number
}

type Scale = {
  pos: (v: number | string) => number
  ticks: { at: number, label: string }[]
}

interface Cell { col: number, row: number, x: number, y: number }

interface Bar { cell: Cell, x0: number, x1: number, y0: number, label: string, series: Series, rows: number[] }

const MARGIN = { top: 8, right: 8, bottom: 52, left: 70 }
const GAP = 6

export class ScatterMatrix {
  private config: ScatterMatrixParams
  private rows: any[] = []
  private dims: Dimension[] = []
  private series: Series[] = []
  private hidden = new Set<string>()
  private selected = new Set<number>()

  private cells: Cell[] = []
  private size = 0
  private xScales: Scale[] = []
  private yScales: Scale[] = []
  private bars: Bar[] = []

  private root: HTMLDivElement
  private stage: HTMLDivElement
  private base: SVGSVGElement
  private canvas: HTMLCanvasElement
  private overlay: SVGSVGElement
  private tooltip: HTMLDivElement
  private legend: HTMLDivElement

  private observer: ResizeObserver
  private frame = 0
  private lastWidth = 0
  private drag: { cell: Cell, path: [number, number][], moved: boolean, additive: boolean } | null = null

  constructor (config: ScatterMatrixParams) {
    this.config = { ...config }

    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, style: string, parent: HTMLElement) => {
      const el = document.createElement(tag)
      el.style.cssText = style
      parent.appendChild(el)
      return el
    }
    const makeSvg = (style: string) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      el.style.cssText = style
      this.stage.appendChild(el)
      return el
    }

    this.root = make('div', 'position:relative;width:100%;min-width:0;font-family:sans-serif', config.element)
    const scroller = make('div', 'width:100%;overflow-x:auto', this.root)
    this.stage = make('div', 'position:relative', scroller)
    this.base = makeSvg('position:absolute;left:0;top:0')
    this.canvas = make('canvas', 'position:absolute;left:0;top:0', this.stage)
    this.overlay = makeSvg('position:absolute;left:0;top:0;touch-action:none;cursor:crosshair;user-select:none;outline:none')
    this.overlay.setAttribute('tabindex', '0')
    this.legend = make('div', 'display:flex;flex-wrap:wrap;gap:4px 14px;padding:6px 8px;font-size:12px', this.root)
    this.tooltip = make('div', 'position:absolute;display:none;pointer-events:none;z-index:10;padding:6px 8px;border-radius:4px;font-size:12px;line-height:1.4;white-space:pre;box-shadow:0 2px 8px rgba(0,0,0,.3)', this.root)

    this.overlay.addEventListener('pointerdown', this.onDown)
    this.overlay.addEventListener('pointermove', this.onMove)
    this.overlay.addEventListener('pointerup', this.onUp)
    this.overlay.addEventListener('pointercancel', this.onCancel)
    this.overlay.addEventListener('pointerleave', this.onLeave)
    this.overlay.addEventListener('dblclick', this.onDoubleClick)
    this.overlay.addEventListener('keydown', this.onKey)

    this.observer = new ResizeObserver(() => {
      if (this.config.element.clientWidth === this.lastWidth) {
        return
      }
      cancelAnimationFrame(this.frame)
      this.frame = requestAnimationFrame(() => this.render())
    })
    this.observer.observe(config.element)
  }

  /* ---------- public API ---------- */

  create (rows: any[]) {
    this.rows = rows
    this.selected.clear()
    this.hidden.clear()
    this.prepare()
    this.render()
  }

  update (changes: Partial<ScatterMatrixParams>) {
    if ('userSelection' in changes && JSON.stringify(changes.userSelection) !== JSON.stringify(this.config.userSelection)) {
      this.hidden.clear()
    }
    Object.assign(this.config, changes)
    this.prepare()
    this.render()
  }

  clearSelection () {
    this.setSelected(new Set())
  }

  destroy () {
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.root.remove()
  }

  /* ---------- setup ---------- */

  private prepare () {
    const c = this.config
    this.dims = buildDimensions(this.rows, c.columnsToIgnore)
    this.series = buildSeries(this.rows, c.userSelection, c.groups, c.datasets)
  }

  private get ink () {
    return this.config.darkMode ? 'white' : 'black'
  }

  private get diagonal (): DiagonalType {
    return this.config.diagonal ?? 'histogram'
  }

  private get radius () {
    return (this.config.pointSize ?? 6) / 2
  }

  private get visibleSeries () {
    return this.series.filter(s => !this.hidden.has(s.key))
  }

  private color (s: Series) {
    const colors: string[] = this.config.colors?.length ? this.config.colors : DEFAULT_CHART_COLORS
    return colors[s.styleIndex % colors.length]
  }

  private symbol (s: Series) {
    return symbolPath(SYMBOLS[s.styleIndex % SYMBOLS.length], this.radius)
  }

  private makeScale (dim: Dimension, range: [number, number]): Scale {
    const count = Math.max(2, Math.floor(this.size / 45))

    if (dim.type === 'category') {
      const domain = [...new Set(dim.values.filter(v => v !== null) as string[])].sort(ascending)
      const scale = scalePoint<string>().domain(domain).range(range).padding(0.5)
      const step = Math.ceil(domain.length / count)
      return {
        pos: v => scale(v as string)!,
        ticks: domain.filter((_, i) => i % step === 0).map(v => ({ at: scale(v)!, label: v })),
      }
    }

    let [min, max] = extent(dim.values as number[]) as [number, number]
    if (min === undefined) {
      [min, max] = [0, 1]
    }
    const pad = (max - min) * 0.05 || (dim.type === 'date' ? 86_400_000 : Math.abs(min) * 0.05 || 1)

    if (dim.type === 'date') {
      const scale = scaleUtc().domain([min - pad, max + pad]).range(range)
      const format = utcFormat('%Y-%m-%d')
      return {
        pos: v => scale(v as number),
        ticks: scale.ticks(Math.max(4, Math.floor(this.size / 55))).map(t => ({ at: scale(t), label: format(t) })),
      }
    }

    const scale = scaleLinear().domain([min - pad, max + pad]).range(range)
    const format = scale.tickFormat(count)
    return {
      pos: v => scale(v as number),
      ticks: scale.ticks(count).map(t => ({ at: scale(t), label: format(t) })),
    }
  }

  /* ---------- drawing ---------- */

  private render () {
    this.lastWidth = this.config.element.clientWidth
    this.hideHover()
    this.drag = null

    const n = this.dims.length
    const width = this.config.width ?? this.lastWidth
    // Not laid out yet (e.g. hidden tab): the ResizeObserver calls us again
    if (!width) {
      return
    }
    const height = this.config.height ?? width

    const fit = Math.min(width - MARGIN.left - MARGIN.right, height - MARGIN.top - MARGIN.bottom)
    this.size = n ? Math.max(this.config.minCellSize ?? 90, (fit - GAP * (n - 1)) / n) : 0
    const inner = n ? n * this.size + GAP * (n - 1) : 0
    const w = n ? MARGIN.left + inner + MARGIN.right : width
    const h = n ? MARGIN.top + inner + MARGIN.bottom : 0

    this.cells = []
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (col > row && !this.config.showUpperHalf) {
          continue
        }
        this.cells.push({ col, row, x: MARGIN.left + col * (this.size + GAP), y: MARGIN.top + row * (this.size + GAP) })
      }
    }
    this.xScales = this.dims.map(d => this.makeScale(d, [0, this.size]))
    this.yScales = this.dims.map(d => this.makeScale(d, [this.size, 0]))

    this.stage.style.width = `${w}px`
    this.stage.style.height = `${h}px`
    for (const svg of [this.base, this.overlay]) {
      svg.setAttribute('width', String(w))
      svg.setAttribute('height', String(h))
    }
    const ratio = window.devicePixelRatio || 1
    this.canvas.width = w * ratio
    this.canvas.height = h * ratio
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0)

    this.drawAxes()
    this.drawDiagonal()
    this.drawPoints()
    this.drawLegend()
  }

  private drawAxes () {
    const base = select(this.base)
    base.selectAll('*').remove()
    const dark = this.config.darkMode
    const grid = dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'
    const n = this.dims.length

    const text = (x: number, y: number, value: string, anchor = 'middle', transform: string | null = null) => {
      const max = Math.max(8, Math.floor(this.size / 6))
      const node = base.append('text')
        .attr('x', x)
        .attr('y', y)
        .attr('text-anchor', anchor)
        .attr('transform', transform)
        .attr('fill', this.ink)
        .attr('font-size', 10)
        .text(value.length > max ? `${value.slice(0, max - 1)}…` : value)
      node.append('title').text(value)
    }

    for (const c of this.cells) {
      const g = base.append('g').attr('transform', `translate(${c.x},${c.y})`)
      g.append('rect').attr('width', this.size).attr('height', this.size).attr('fill', dark ? 'rgba(45,45,45,0.3)' : 'rgba(240,240,240,0.3)')

      const isDiagonal = c.col === c.row
      const xTicks = this.xScales[c.col].ticks
      const yTicks = isDiagonal && this.diagonal === 'histogram' ? [] : this.yScales[c.row].ticks
      if (!(isDiagonal && this.diagonal === 'box')) {
        xTicks.forEach(t => g.append('line').attr('x1', t.at).attr('x2', t.at).attr('y2', this.size).attr('stroke', grid))
      }
      yTicks.forEach(t => g.append('line').attr('y1', t.at).attr('y2', t.at).attr('x2', this.size).attr('stroke', grid))

      if (c.col === 0) {
        yTicks.forEach(t => text(c.x - 4, c.y + t.at + 3, t.label, 'end'))
      }
      if (c.row === n - 1) {
        xTicks.forEach(t => {
          const x = c.x + t.at
          const y = c.y + this.size + 10
          text(x, y, t.label, 'end', `rotate(-35,${x},${y})`)
        })
        text(c.x + this.size / 2, c.y + this.size + MARGIN.bottom - 4, this.dims[c.col].key)
      }
      if (c.col === 0) {
        const y = c.y + this.size / 2
        text(12, y, this.dims[c.row].key, 'middle', `rotate(-90,12,${y})`)
      }
    }
  }

  private drawDiagonal () {
    this.bars = []
    select(this.base).selectAll('.diagonal').remove()
    if (this.diagonal === 'scatter') {
      return
    }

    for (const cell of this.cells.filter(c => c.col === c.row)) {
      const dim = this.dims[cell.col]
      const g = select(this.base).append('g').attr('class', 'diagonal').attr('transform', `translate(${cell.x},${cell.y})`)
      if (this.diagonal === 'box' && dim.type !== 'category') {
        this.drawBoxes(g, cell, dim)
      } else {
        this.drawHistogram(g, cell, dim)
      }
    }
  }

  /** Stacked by series; the selected share of each bar is drawn solid. */
  private drawHistogram (g: Selection<SVGGElement, unknown, null, undefined>, cell: Cell, dim: Dimension) {
    const scale = this.xScales[cell.col]
    const series = this.visibleSeries
    const bins: { x0: number, x1: number, label: string, rows: number[][] }[] = []
    const emptyRows = () => series.map(() => [] as number[])

    if (dim.type === 'category') {
      const categories = [...new Set(dim.values.filter(v => v !== null) as string[])].sort(ascending)
      const width = this.size / categories.length
      categories.forEach(category => bins.push({
        x0: scale.pos(category) - width / 2,
        x1: scale.pos(category) + width / 2,
        label: category,
        rows: series.map(s => s.rows.filter(i => dim.values[i] === category)),
      }))
    } else {
      const values = dim.values.filter(v => v !== null) as number[]
      const [min, max] = extent(values) as [number, number]
      if (min === undefined) {
        return
      }
      const count = this.config.bins ?? Math.min(30, Math.max(5, thresholdSturges(values)))
      const step = (max - min) / count || (dim.type === 'date' ? 86_400_000 : 1)
      const total = max === min ? 1 : count
      const fmt = dim.type === 'date' ? (v: number) => utcFormat('%Y-%m-%d')(new Date(v)) : format('.4~g')
      for (let b = 0; b < total; b++) {
        const from = min + b * step - (max === min ? step / 2 : 0)
        bins.push({ x0: scale.pos(from), x1: scale.pos(from + step), label: `${fmt(from)} – ${fmt(from + step)}`, rows: emptyRows() })
      }
      series.forEach((s, si) => s.rows.forEach(i => {
        const v = dim.values[i] as number | null
        if (v !== null) {
          bins[Math.min(total - 1, Math.floor((v - min) / step))].rows[si].push(i)
        }
      }))
    }

    const tallest = max(bins, b => sum(b.rows, r => r.length)) || 1
    const h = scaleLinear().domain([0, tallest]).range([0, this.size * 0.92])
    const anySelected = this.selected.size > 0

    for (const bin of bins) {
      let top = this.size
      series.forEach((s, si) => {
        const rows = bin.rows[si]
        if (rows.length === 0) {
          return
        }
        const height = h(rows.length)
        top -= height
        const rect = (value: number, opacity: number) => g.append('rect')
          .attr('x', bin.x0)
          .attr('y', top + height - value)
          .attr('width', Math.max(0.5, bin.x1 - bin.x0 - (dim.type === 'category' ? 2 : 0.5)))
          .attr('height', value)
          .attr('fill', this.color(s))
          .attr('fill-opacity', opacity)
        rect(height, anySelected ? 0.2 : 0.75)
        if (anySelected) {
          rect(h(rows.filter(i => this.selected.has(i)).length), 0.9)
        }
        this.bars.push({ cell, x0: bin.x0, x1: bin.x1, y0: top, label: `${dim.key}: ${bin.label}`, series: s, rows })
      })
    }
  }

  /** One Tukey box per series; selected values are overlaid as dots. */
  private drawBoxes (g: Selection<SVGGElement, unknown, null, undefined>, cell: Cell, dim: Dimension) {
    const scale = this.yScales[cell.row]
    const series = this.visibleSeries
    const slot = this.size / Math.max(1, series.length)
    const fmt = dim.type === 'date' ? (v: number) => utcFormat('%Y-%m-%d')(new Date(v)) : format('.4~g')

    series.forEach((s, si) => {
      const rows = s.rows.filter(i => dim.values[i] !== null)
      const values = rows.map(i => dim.values[i] as number).sort(ascending)
      if (values.length === 0) {
        return
      }
      const [q1, median, q3] = [0.25, 0.5, 0.75].map(p => quantileSorted(values, p)!)
      const low = values.find(v => v >= q1 - 1.5 * (q3 - q1))!
      const high = [...values].reverse().find(v => v <= q3 + 1.5 * (q3 - q1))!
      const cx = slot * (si + 0.5)
      const half = Math.min(slot * 0.35, 18)
      const color = this.color(s)
      const line = (x1: number, y1: number, x2: number, y2: number, stroke = color, width = 1) => g.append('line')
        .attr('x1', x1)
        .attr('y1', y1)
        .attr('x2', x2)
        .attr('y2', y2)
        .attr('stroke', stroke)
        .attr('stroke-width', width)

      line(cx, scale.pos(low), cx, scale.pos(high))
      line(cx - half / 2, scale.pos(low), cx + half / 2, scale.pos(low))
      line(cx - half / 2, scale.pos(high), cx + half / 2, scale.pos(high))
      g.append('rect')
        .attr('x', cx - half)
        .attr('width', half * 2)
        .attr('y', scale.pos(q3))
        .attr('height', Math.max(1, scale.pos(q1) - scale.pos(q3)))
        .attr('fill', color)
        .attr('fill-opacity', 0.35)
        .attr('stroke', color)
      line(cx - half, scale.pos(median), cx + half, scale.pos(median), this.ink, 1.5)

      const dot = (v: number, filled: boolean) => g.append('circle')
        .attr('cx', cx)
        .attr('cy', scale.pos(v))
        .attr('r', 2)
        .attr('fill', filled ? color : 'none')
        .attr('stroke', filled ? this.ink : color)
      values.filter(v => v < low || v > high).forEach(v => dot(v, false))
      rows.filter(i => this.selected.has(i)).forEach(i => dot(dim.values[i] as number, true))

      const label = `${dim.key}\nMax: ${fmt(values[values.length - 1])}\nQ3: ${fmt(q3)}\nMedian: ${fmt(median)}\nQ1: ${fmt(q1)}\nMin: ${fmt(values[0])}`
      this.bars.push({ cell, x0: cx - half, x1: cx + half, y0: -1, label, series: s, rows })
    })
  }

  private isScatter (c: Cell) {
    return c.col !== c.row || this.diagonal === 'scatter'
  }

  private position (cell: Cell, row: number): [number, number] | null {
    const x = this.dims[cell.col].values[row]
    const y = this.dims[cell.row].values[row]
    if (x === null || y === null) {
      return null
    }
    return [cell.x + this.xScales[cell.col].pos(x), cell.y + this.yScales[cell.row].pos(y)]
  }

  private drawPoints (target = this.canvas, ratio = window.devicePixelRatio || 1) {
    const ctx = target.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, target.width, target.height)

    // One pre-rendered sprite per series keeps large datasets fast
    const box = Math.ceil(this.radius * 4)
    const sprites = this.visibleSeries.map(series => {
      const sprite = document.createElement('canvas')
      sprite.width = sprite.height = box * ratio
      const s = sprite.getContext('2d')!
      s.scale(ratio, ratio)
      s.translate(box / 2, box / 2)
      s.fillStyle = this.color(series)
      // eslint-disable-next-line unicorn/no-array-fill-with-reference-type
      s.fill(new Path2D(this.symbol(series)))
      return { series, sprite }
    })

    const any = this.selected.size > 0
    // Dimmed points first so that selected ones stay on top
    for (const highlighted of any ? [false, true] : [true]) {
      ctx.globalAlpha = highlighted ? 0.7 : 0.12
      for (const cell of this.cells.filter(c => this.isScatter(c))) {
        for (const { series, sprite } of sprites) {
          for (const row of series.rows) {
            if (any && this.selected.has(row) !== highlighted) {
              continue
            }
            const p = this.position(cell, row)
            if (p) {
              ctx.drawImage(sprite, p[0] - box / 2, p[1] - box / 2, box, box)
            }
          }
        }
      }
    }
  }

  private drawLegend () {
    this.legend.replaceChildren()
    this.legend.style.color = this.ink
    if (this.series.length < 2) {
      return
    }

    for (const s of this.series) {
      const item = document.createElement('button')
      item.type = 'button'
      item.setAttribute('aria-pressed', String(!this.hidden.has(s.key)))
      item.title = 'Click to show or hide, double-click to isolate'
      item.style.cssText = `display:flex;align-items:center;gap:4px;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;opacity:${this.hidden.has(s.key) ? 0.4 : 1}`
      const icon = select(item).append('svg').attr('width', 12).attr('height', 12).attr('viewBox', '-6 -6 12 12')
      icon.append('path').attr('d', this.symbol(s)).attr('fill', this.color(s))
      item.append(s.name)

      item.addEventListener('click', event => {
        // The second click of a double-click is handled by dblclick
        if (event.detail > 1) {
          return
        }
        if (!this.hidden.delete(s.key)) {
          this.hidden.add(s.key)
        }
        this.refreshLegendState()
      })
      item.addEventListener('dblclick', () => {
        const others = this.series.filter(o => o.key !== s.key)
        const isolated = !this.hidden.has(s.key) && others.every(o => this.hidden.has(o.key))
        this.hidden = new Set(isolated ? [] : others.map(o => o.key))
        this.refreshLegendState()
      })
      this.legend.appendChild(item)
    }
  }

  /** Updates the legend in place so the buttons survive between the clicks of a double-click. */
  private refreshLegendState () {
    this.legend.querySelectorAll('button').forEach((button, i) => {
      const off = this.hidden.has(this.series[i].key)
      button.style.opacity = off ? '0.4' : '1'
      button.setAttribute('aria-pressed', String(!off))
    })
    this.drawDiagonal()
    this.drawPoints()
  }

  /* ---------- interaction ---------- */

  private pointer (event: MouseEvent): [number, number] {
    const rect = this.overlay.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }

  private cellAt ([x, y]: [number, number]) {
    return this.cells.find(c => x >= c.x && x <= c.x + this.size && y >= c.y && y <= c.y + this.size)
  }

  private nearest (cell: Cell, [x, y]: [number, number]) {
    let best: { row: number, series: Series, distance: number } | null = null
    for (const series of this.visibleSeries) {
      for (const row of series.rows) {
        const p = this.position(cell, row)
        if (!p) {
          continue
        }
        const distance = Math.hypot(p[0] - x, p[1] - y)
        if (distance <= this.radius + 4 && (!best || distance <= best.distance)) {
          best = { row, series, distance }
        }
      }
    }
    return best
  }

  private barAt (cell: Cell, [x, y]: [number, number]) {
    const lx = x - cell.x
    const ly = y - cell.y
    const inColumn = this.bars.filter(b => b.cell === cell && lx >= b.x0 && lx < b.x1)
    // Histogram segments are stacked bottom-up: take the lowest one that reaches the pointer
    return this.diagonal === 'box' && this.dims[cell.col].type !== 'category'
      ? inColumn[0]
      : inColumn.find(b => ly >= b.y0)
  }

  private onDown = (event: PointerEvent) => {
    const p = this.pointer(event)
    const cell = this.cellAt(p)
    if (!cell || event.button !== 0) {
      return
    }
    this.overlay.setPointerCapture(event.pointerId)
    this.overlay.focus({ preventScroll: true })
    this.drag = { cell, path: [p], moved: false, additive: event.shiftKey }
  }

  private onMove = (event: PointerEvent) => {
    const p = this.pointer(event)
    const drag = this.drag
    if (drag && this.isScatter(drag.cell)) {
      const clamp = (v: number, from: number) => Math.max(from, Math.min(from + this.size, v))
      const q: [number, number] = [clamp(p[0], drag.cell.x), clamp(p[1], drag.cell.y)]
      drag.moved ||= Math.hypot(q[0] - drag.path[0][0], q[1] - drag.path[0][1]) > 4
      if (!drag.moved) {
        return
      }
      drag.path.push(q)
      this.hideHover()
      this.drawDragShape()
      return
    }
    this.showHover(p)
  }

  private onUp = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag) {
      return
    }
    this.drag = null
    select(this.overlay).selectAll('.drag').remove()

    if (drag.moved) {
      this.selectArea(drag.cell, drag.path, drag.additive)
      return
    }

    const p = this.pointer(event)
    if (this.isScatter(drag.cell)) {
      const hit = this.nearest(drag.cell, p)
      const id = hit ? Number.parseInt(this.rows[hit.row].dbId) : Number.NaN
      if (!Number.isNaN(id)) {
        this.config.clickHandler?.(id)
      }
    } else {
      const bar = this.barAt(drag.cell, p)
      if (bar) {
        this.setSelected(new Set([...(drag.additive ? this.selected : []), ...bar.rows]))
      }
    }
  }

  private onCancel = () => {
    this.drag = null
    select(this.overlay).selectAll('.drag').remove()
  }

  private onLeave = () => this.hideHover()
  private onDoubleClick = () => this.clearSelection()
  private onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      this.clearSelection()
    }
  }

  private drawDragShape () {
    const { path, cell } = this.drag!
    const overlay = select(this.overlay)
    overlay.selectAll('.drag').remove()
    const [x0, y0] = path[0]
    const [x1, y1] = path[path.length - 1]
    const d = this.config.dragMode === 'lasso'
      ? `M${path.join('L')}Z`
      : `M${x0},${y0}H${x1}V${y1}H${x0}Z`
    overlay.append('path').attr('class', 'drag').attr('d', d).attr('data-cell', `${cell.col},${cell.row}`).attr('fill', 'rgba(128,128,128,0.15)').attr('stroke', this.ink).attr('stroke-dasharray', '3 3')
  }

  private selectArea (cell: Cell, path: [number, number][], additive: boolean) {
    const [x0, x1] = extent([path[0][0], path[path.length - 1][0]]) as [number, number]
    const [y0, y1] = extent([path[0][1], path[path.length - 1][1]]) as [number, number]
    const inside = this.config.dragMode === 'lasso'
      ? (p: [number, number]) => polygonContains(path, p)
      : ([x, y]: [number, number]) => x >= x0 && x <= x1 && y >= y0 && y <= y1

    const next = new Set(additive ? this.selected : [])
    this.visibleSeries.forEach(s => s.rows.forEach(row => {
      const p = this.position(cell, row)
      if (p && inside(p)) {
        next.add(row)
      }
    }))
    this.setSelected(next)
  }

  private setSelected (next: Set<number>) {
    if (next.size === 0 && this.selected.size === 0) {
      return
    }
    this.selected = next
    this.drawDiagonal()
    this.drawPoints()

    const ids = [...next].map(i => Number.parseInt(this.rows[i].dbId)).filter(id => !Number.isNaN(id))
    this.config.selectionHandler?.([...new Set(ids)])
  }

  /** Tooltip, plus a ring around the hovered record in every cell. */
  private showHover (p: [number, number]) {
    this.hideHover()
    const cell = this.cellAt(p)
    if (!cell) {
      return
    }

    if (!this.isScatter(cell)) {
      const bar = this.barAt(cell, p)
      if (bar) {
        this.showTooltip(p, `${bar.label}\nCount: ${bar.rows.length}\nSeries: ${bar.series.name}`, this.color(bar.series))
      }
      return
    }

    const hit = this.nearest(cell, p)
    if (!hit) {
      return
    }

    const overlay = select(this.overlay)
    for (const other of this.cells.filter(c => this.isScatter(c))) {
      const q = this.position(other, hit.row)
      if (q) {
        overlay.append('circle').attr('class', 'hover').attr('cx', q[0]).attr('cy', q[1]).attr('r', this.radius + 3).attr('fill', 'none').attr('stroke', this.ink).attr('stroke-width', 1.5)
      }
    }

    const x = this.dims[cell.col]
    const y = this.dims[cell.row]
    this.showTooltip(p, `${x.key}: ${x.labels[hit.row]}\n${y.key}: ${y.labels[hit.row]}\nItem: ${this.rows[hit.row].name ?? ''}\nSeries: ${hit.series.name}`, this.color(hit.series))
  }

  private showTooltip ([x, y]: [number, number], text: string, color: string) {
    const tip = this.tooltip
    tip.textContent = text
    tip.style.borderRight = `4px solid ${color}`
    tip.style.display = 'block'
    tip.style.background = this.config.darkMode ? '#222' : '#fff'
    tip.style.color = this.ink

    const stage = this.stage.getBoundingClientRect()
    const root = this.root.getBoundingClientRect()
    let left = stage.left - root.left + x + 12
    if (left + tip.offsetWidth > root.width) {
      left -= tip.offsetWidth + 24
    }
    tip.style.left = `${Math.max(0, left)}px`
    tip.style.top = `${Math.max(0, y + 12 + tip.offsetHeight > stage.height ? y - tip.offsetHeight - 12 : y + 12)}px`
  }

  private hideHover () {
    this.tooltip.style.display = 'none'
    select(this.overlay).selectAll('.hover').remove()
  }

  async toPngBlob (scale = 2): Promise<Blob> {
    const width = Number(this.base.getAttribute('width'))
    const height = Number(this.base.getAttribute('height'))

    const output = document.createElement('canvas')
    output.width = Math.round(width * scale)
    output.height = Math.round((height + this.legend.offsetHeight) * scale)
    const ctx = output.getContext('2d')!
    // ctx.fillStyle = this.config.darkMode ? '#1e1e1e' : '#ffffff'
    // ctx.fillRect(0, 0, output.width, output.height)
    ctx.scale(scale, scale)

    // Axes and diagonal
    const svg = this.base.cloneNode(true) as SVGSVGElement
    svg.removeAttribute('style')
    svg.setAttribute('font-family', 'sans-serif')
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    svg.setAttribute('width', String(output.width))
    svg.setAttribute('height', String(Math.round(height * scale)))
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    await image.decode()
    ctx.drawImage(image, 0, 0, width, height)

    // Points, redrawn at the export resolution
    const points = document.createElement('canvas')
    points.width = output.width
    points.height = Math.round(height * scale)
    this.drawPoints(points, scale)
    ctx.drawImage(points, 0, 0, width, height)

    // The legend is HTML, so draw it by hand
    const origin = this.legend.getBoundingClientRect()
    ctx.font = '12px sans-serif'
    ctx.textBaseline = 'middle'
    this.legend.querySelectorAll('button').forEach((button, i) => {
      const series = this.series[i]
      const box = button.getBoundingClientRect()
      const x = box.left - origin.left
      const y = height + box.top - origin.top + box.height / 2
      ctx.globalAlpha = this.hidden.has(series.key) ? 0.4 : 1
      ctx.save()
      ctx.translate(x + 6, y)
      ctx.fillStyle = this.color(series)
      // eslint-disable-next-line unicorn/no-array-fill-with-reference-type
      ctx.fill(new Path2D(this.symbol(series)))
      ctx.restore()
      ctx.fillStyle = this.ink
      ctx.fillText(series.name, x + 16, y)
    })

    return new Promise((resolve, reject) => output.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'))
  }
}

export { type UserSelection } from './d3-scatter-matrix-data'
