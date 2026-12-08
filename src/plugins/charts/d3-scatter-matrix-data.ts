// Pure data preparation: parsing, dimension typing and series grouping (no DOM).

export interface UserSelection {
  type: string
  selectedItems: string[]
}

export type DimType = 'number' | 'date' | 'category'

export interface Dimension {
  key: string
  type: DimType
  /** One entry per row. Dates are epoch milliseconds, missing values are null. */
  values: (number | string | null)[]
  /** Original text per row, used in tooltips. */
  labels: string[]
}

export interface Series {
  key: string
  name: string
  /** Position in the colour and symbol lists. */
  styleIndex: number
  rows: number[]
}

const parseList = (json: any): string[] => json ? JSON.parse(json).map(String) : []

const matchers: { [type: string]: (row: any, value: string) => boolean } = {
  group: (r, v) => parseList(r.groups).includes(v),
  datasets: (r, v) => parseList(r.dataset_ids).includes(v),
  plot: (r, v) => `${r.trial_row}|${r.trial_column}` === v,
  taxonomies: (r, v) => String(r.taxonomy) === v,
  germplasm: (r, v) => String(r.name) === v,
  reps: (r, v) => String(r.rep) === v,
  treatments: (r, v) => String(r.treatment) === v,
  year: (r, v) => String(r.year) === v,
  location: (r, v) => `${r.country} | ${r.name}` === v,
}

const isMissing = (v: unknown) => v === null || v === undefined || v === ''

function parseDate (raw: unknown, key: string): number | null {
  const text = String(raw)
  // eslint-disable-next-line regexp/no-unused-capturing-group
  if (key !== 'Date' && !/^\d{4}-\d{1,2}-\d{1,2}([ T].*)?$/.test(text)) {
    return null
  }
  const time = Date.parse(text)
  return Number.isNaN(time) ? null : time
}

function buildDimension (rows: any[], key: string): Dimension {
  const present = rows.map(r => r[key]).filter(v => !isMissing(v))
  let type: DimType = 'category'
  if (key === 'Date' || present.every(v => parseDate(v, key) !== null)) {
    type = 'date'
  } else if (present.every(v => Number.isFinite(Number(v)))) {
    type = 'number'
  }

  const values = rows.map(r => {
    const raw = r[key]
    if (isMissing(raw)) {
      return null
    }
    if (type === 'date') {
      return parseDate(raw, key)
    }
    return type === 'number' ? Number(raw) : String(raw)
  })

  return { key, type, values, labels: rows.map(r => isMissing(r[key]) ? '' : String(r[key])) }
}

export function buildDimensions (rows: any[], columnsToIgnore: string[]): Dimension[] {
  const keys = new Set<string>()
  rows.forEach(r => Object.keys(r).forEach(k => keys.add(k)))

  return [...keys]
    .filter(k => !columnsToIgnore.includes(k))
    .filter(k => {
      const present = rows.map(r => r[k]).filter(v => !isMissing(v))
      // A single date on every row carries no information
      return k === 'Date' ? new Set(present).size > 1 : present.length > 0
    })
    .map(k => buildDimension(rows, k))
}

export function buildSeries (
  rows: any[],
  userSelection?: UserSelection,
  groups?: { [index: string]: string },
  datasets?: { [index: string]: string },
): Series[] {
  const all = rows.map((_, i) => i)
  const type = userSelection?.type
  const match = type ? matchers[type] : undefined

  if (!userSelection || !type || !match) {
    return [{ key: 'all', name: 'All data', styleIndex: 0, rows: all }]
  }

  const matched = new Set<number>()
  const selected = userSelection.selectedItems.map((item, index) => {
    const members = all.filter(i => match(rows[i], String(item)))
    members.forEach(i => matched.add(i))

    let name = item || 'N/A'
    if (type === 'group') {
      name = groups?.[item] || 'N/A'
    } else if (type === 'datasets') {
      name = datasets?.[item] || 'N/A'
    }

    return { key: `item:${item}`, name, styleIndex: index + 1, rows: members }
  })

  const rest = all.filter(i => !matched.has(i))
  return rest.length > 0
    ? [{ key: 'rest', name: 'N/A', styleIndex: 0, rows: rest }, ...selected]
    : selected
}
