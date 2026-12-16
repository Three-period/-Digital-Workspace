import type { Item } from './model'
import type { Positions } from './graphLayout'

// A visual preference only; keep the existing database and backup schema untouched.
const KEY = 'xuji:graph-layout:v1'
export const positionKey = (item: Item) => item.id + '|' + item.created

export function readGraphPositions(): Positions {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) || '{}')
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(
      Object.entries(value).filter(([, p]) => p && Number.isFinite(p.x) && Number.isFinite(p.y)),
    )
  } catch {
    return {}
  }
}
export function writeGraphPositions(positions: Positions) {
  try {
    localStorage.setItem(KEY, JSON.stringify(positions))
  } catch {
    // Still usable for this session if browser storage is unavailable.
  }
}
