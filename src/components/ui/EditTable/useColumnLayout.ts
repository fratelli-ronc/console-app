import { useCallback, useMemo, useState } from 'react'
import { useUserStore } from '@/store'

// Bump when the stored shape changes; old entries are then ignored.
const STORAGE_VERSION = 'v1'

const storageKeysFor = (userId: string, tableKey: string) => {
  const base = `ronc.${userId}.table.${tableKey}`
  return {
    order: `${base}.columnOrder.${STORAGE_VERSION}`,
    pins: `${base}.columnPins.${STORAGE_VERSION}`,
    widths: `${base}.columnWidths.${STORAGE_VERSION}`,
  }
}

type StorageKeys = ReturnType<typeof storageKeysFor>

// Column widths in px, keyed by column key.
export type ColumnWidths = Record<string, number>

// localStorage can throw (quota, disabled storage) — a missing preference
// just falls back to the default.
function readJson<V>(
  key: string | undefined,
  isValid: (value: unknown) => value is V,
): V | null {
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isValid(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeJson(key: string | undefined, value: unknown, isEmpty: boolean) {
  if (!key) return
  try {
    if (isEmpty) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Non-critical UI preference — ignore.
  }
}

const isKeyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((k) => typeof k === 'string')

const isWidthMap = (v: unknown): v is ColumnWidths =>
  typeof v === 'object' &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v).every((w) => typeof w === 'number' && w > 0)

// Reconciles a saved key order with the current column set: saved keys that
// no longer exist are dropped, and columns added since the order was saved
// are slotted in right after the column that precedes them by default (or
// first, when they lead the default order).
function applyOrder<C extends { key: string }>(
  columns: C[],
  saved: string[] | null,
): C[] {
  if (!saved) return columns

  const byKey = new Map(columns.map((c) => [c.key, c]))
  const result = saved.flatMap((key) => {
    const col = byKey.get(key)
    return col ? [col] : []
  })
  const placed = new Set(result.map((c) => c.key))

  columns.forEach((col, defaultIndex) => {
    if (placed.has(col.key)) return
    const prevKey = columns[defaultIndex - 1]?.key
    const at = prevKey ? result.findIndex((c) => c.key === prevKey) + 1 : 0
    result.splice(at, 0, col)
    placed.add(col.key)
  })

  return result
}

// Moves activeKey into overKey's slot (sortable-list semantics).
function moveKey(keys: string[], activeKey: string, overKey: string) {
  const next = [...keys]
  const from = next.indexOf(activeKey)
  const to = next.indexOf(overKey)
  if (from === -1 || to === -1) return null
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

const load = (keys: StorageKeys | null) => ({
  keys,
  order: readJson(keys?.order, isKeyList),
  pins: readJson(keys?.pins, isKeyList),
  widths: readJson(keys?.widths, isWidthMap),
})

// Per-user, locally persisted column order, pins and widths for a table.
// Pinned columns come first, in the order they were pinned; the rest follow
// the saved order, which pinning never touches — so unpinning a column puts
// it back where it was. Widths override each column's declared width.
// Without a tableKey nothing is persisted: changes live only in memory.
export function useColumnLayout<C extends { key: string }>(
  columns: C[],
  tableKey?: string,
) {
  const userId = useUserStore((s) => s.user?.id)
  const storageKeys = useMemo(
    () => (tableKey && userId ? storageKeysFor(userId, tableKey) : null),
    [tableKey, userId],
  )

  // Track which storage keys the in-memory state was loaded for, so a user
  // or table switch re-reads storage instead of reusing stale preferences.
  const [state, setState] = useState(() => load(storageKeys))
  const current = state.keys === storageKeys ? state : load(storageKeys)
  if (state.keys !== storageKeys) setState(current)
  const { order: savedOrder, pins: savedPins, widths: savedWidths } = current

  // The column order ignoring pins.
  const baseColumns = useMemo(
    () => applyOrder(columns, savedOrder),
    [columns, savedOrder],
  )

  const pinnedKeys = useMemo(() => {
    const existing = new Set(columns.map((c) => c.key))
    return [...new Set(savedPins ?? [])].filter((k) => existing.has(k))
  }, [columns, savedPins])

  const orderedColumns = useMemo(() => {
    const byKey = new Map(columns.map((c) => [c.key, c]))
    const pinned = new Set(pinnedKeys)
    return [
      ...pinnedKeys.map((k) => byKey.get(k)!),
      ...baseColumns.filter((c) => !pinned.has(c.key)),
    ]
  }, [columns, baseColumns, pinnedKeys])

  const columnWidths = useMemo<ColumnWidths>(() => {
    const existing = new Set(columns.map((c) => c.key))
    return Object.fromEntries(
      Object.entries(savedWidths ?? {}).filter(([k]) => existing.has(k)),
    )
  }, [columns, savedWidths])

  const isCustomized =
    pinnedKeys.length > 0 ||
    Object.keys(columnWidths).length > 0 ||
    baseColumns.some((col, i) => col.key !== columns[i]?.key)

  const update = useCallback(
    (patch: { order?: string[]; pins?: string[]; widths?: ColumnWidths }) => {
      if (patch.order)
        writeJson(storageKeys?.order, patch.order, !patch.order.length)
      if (patch.pins)
        writeJson(storageKeys?.pins, patch.pins, !patch.pins.length)
      if (patch.widths)
        writeJson(
          storageKeys?.widths,
          patch.widths,
          !Object.keys(patch.widths).length,
        )
      setState({
        keys: storageKeys,
        order: patch.order ?? savedOrder,
        pins: patch.pins ?? savedPins,
        widths: patch.widths ?? savedWidths,
      })
    },
    [storageKeys, savedOrder, savedPins, savedWidths],
  )

  // Columns only move within their own zone: pinned among pinned, unpinned
  // among unpinned. A drop across the boundary is ignored.
  const reorder = useCallback(
    (activeKey: string, overKey: string) => {
      if (activeKey === overKey) return
      const activePinned = pinnedKeys.includes(activeKey)
      if (activePinned !== pinnedKeys.includes(overKey)) return

      if (activePinned) {
        const pins = moveKey(pinnedKeys, activeKey, overKey)
        if (pins) update({ pins })
      } else {
        const order = moveKey(
          baseColumns.map((c) => c.key),
          activeKey,
          overKey,
        )
        if (order) update({ order })
      }
    },
    [pinnedKeys, baseColumns, update],
  )

  const togglePin = useCallback(
    (key: string) => {
      update({
        pins: pinnedKeys.includes(key)
          ? pinnedKeys.filter((k) => k !== key)
          : [...pinnedKeys, key],
      })
    },
    [pinnedKeys, update],
  )

  const resize = useCallback(
    (key: string, width: number) => {
      update({ widths: { ...columnWidths, [key]: Math.round(width) } })
    },
    [columnWidths, update],
  )

  const reset = useCallback(() => {
    writeJson(storageKeys?.order, null, true)
    writeJson(storageKeys?.pins, null, true)
    writeJson(storageKeys?.widths, null, true)
    setState({ keys: storageKeys, order: null, pins: null, widths: null })
  }, [storageKeys])

  return {
    orderedColumns,
    pinnedKeys,
    columnWidths,
    reorder,
    togglePin,
    resize,
    reset,
    isCustomized,
  }
}
