import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Modifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { Check, GripVertical, Pin, RotateCcw, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Checkbox } from '../Checkbox'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '../ContextMenu'
import { CellSelect } from './CellSelect'
import { SearchableCellSelect } from './SearchableCellSelect'
import { useColumnLayout } from './useColumnLayout'
import {
  useEditTable,
  type EditTableRebaseResult,
  type EditTableSaveFn,
  type RowKey,
} from './useEditTable'

export type EditTableCellType = 'text' | 'number' | 'boolean' | 'select'

export interface EditTableSelectOption {
  value: string
  label: string
}

export interface EditTableColumn<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  key: keyof T & string
  label: string
  // e.g. '10rem'; when any column sets it the table switches to sized,
  // user-resizable columns with horizontal scroll (columns without one get
  // DEFAULT_COL_WIDTH). Content that doesn't fit is truncated.
  width?: string
  editable?: boolean
  // Picks the built-in cell editor. Defaults to 'text'.
  type?: EditTableCellType
  // Required for type 'select'.
  options?: EditTableSelectOption[]
  // Only for type 'select': swap the plain option list for a searchable
  // dropdown. Use it when the list is long (e.g. picking a group).
  searchable?: boolean
  // Display-only formatting; editing always uses the built-in editor.
  renderFn?: (value: unknown, row: T) => React.ReactNode
}

export interface EditTableHandle<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  save: () => Promise<void>
  discard: () => void
  addRow: (seed: T) => void
  // Refetches from fetchFn, discarding any unsaved edits. Use after a bulk
  // action that changed rows out from under the grid (e.g. a selection
  // targeting an immediate API call rather than the save buffer).
  reload: () => void
  // Refetches from fetchFn and replays the unsaved edits on top, flagging
  // the cells someone else changed too. Use after a save was refused
  // because the rows changed underneath (a version conflict).
  rebase: () => Promise<EditTableRebaseResult>
}

export interface EditTableSelection {
  selectedKeys: Set<RowKey>
  onSelectionChange: (selectedKeys: Set<RowKey>) => void
}

interface EditTableProps<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  columns: EditTableColumn<T>[]
  className?: string
  fetchFn: () => Promise<T[]>
  onSave?: EditTableSaveFn<T>
  onDirtyChange?: (isDirty: boolean, pendingCount: number) => void
  rowKey?: (row: T) => RowKey | null | undefined
  // Client-side view filter: non-matching rows are hidden but kept in state.
  filterFn?: (row: T) => boolean
  // Adds an "Elimina riga" item to the row's context menu (buffered like any
  // other edit until save).
  deletable?: boolean
  // Renders a leading checkbox column for bulk row selection. Rows without a
  // key (unsaved new rows) can't be selected since bulk actions target
  // persisted rows.
  selection?: EditTableSelection
  // Shown centered in the body when there are no rows.
  emptyMessage?: React.ReactNode
  // Enables drag-to-reorder headers; the order, pins and resized widths are
  // persisted per user under this key. Omit to keep the columns in their
  // declared order (resizing then only lasts until unmount).
  columnOrderKey?: string
  // Items (ContextMenuItem etc.) for the right-click menu of a row. Return
  // null for no custom items; with no items and no delete entry the row
  // keeps the native menu.
  rowContextMenu?: (row: T) => React.ReactNode
  // Floats over the bottom of the scroll area (above the footer). The body
  // gets extra bottom space while it's shown so the last rows stay reachable.
  overlay?: React.ReactNode
}

function isColEditable(col: EditTableColumn<any>): boolean {
  return col.editable !== false
}

// Boolean cells toggle in place and never enter the editing state.
function canEnterEdit(col: EditTableColumn<any>): boolean {
  return isColEditable(col) && col.type !== 'boolean'
}

function coerceCellValue(
  col: EditTableColumn<any>,
  raw: string,
  original: unknown,
): unknown {
  if (col.type === 'number') {
    const trimmed = raw.trim()
    if (trimmed === '') return null
    const parsed = Number(trimmed)
    return Number.isNaN(parsed) ? original : parsed
  }
  return raw
}

const BooleanCell: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    className={cn(
      'inline-flex items-center justify-center w-4 h-4 rounded border transition-colors',
      checked
        ? 'bg-primary border-primary text-primary-foreground'
        : 'border-border bg-background',
    )}
  >
    {checked && <Check size={11} strokeWidth={3} />}
  </span>
)

const headerCellClass =
  'text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap'

// Each header cell sticks to the top on its own (rather than the <tr>) so
// pinned header cells can also stick to the left. Keep it last in cn():
// it must win over the `relative` from columnDragClass.
const headerStickyClass = 'sticky top-0 z-10 bg-muted'

// Cell backgrounds are pre-mixed with the surface color instead of using
// alpha (bg-x/10), so every cell is opaque: pinned cells must hide the
// columns scrolling underneath them.
const cellBg = {
  base: 'bg-card',
  rowMenu: 'bg-[color-mix(in_srgb,var(--color-muted)_60%,var(--color-card))]',
  modified:
    'bg-[color-mix(in_srgb,var(--color-yellow-500)_10%,var(--color-card))]',
  conflicted:
    'bg-[color-mix(in_srgb,var(--color-destructive)_15%,var(--color-card))]',
  selected: 'bg-[color-mix(in_srgb,var(--color-primary)_5%,var(--color-card))]',
  hover:
    'hover:bg-[color-mix(in_srgb,var(--color-muted)_30%,var(--color-card))]',
  dropTarget:
    'bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-card))]',
  headerDropTarget:
    'bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-muted))]',
}

// Sticky key of the selection checkbox column, which is always fixed first.
const SELECT_COL = '__select'
const SELECT_COL_WIDTH = '2.75rem'

// Sized mode: width of a column that declares none, and the narrowest a
// column can be dragged to (px).
const DEFAULT_COL_WIDTH = '10rem'
const MIN_COL_WIDTH = 56

// Marks the element holding a cell's content, measured by auto-fit.
const CELL_CONTENT = 'data-cell-content'

// Shows the full text as a tooltip, but only when the cell truncates it.
function titleIfTruncated(e: React.MouseEvent<HTMLElement>) {
  const el = e.currentTarget
  if (el.scrollWidth > el.clientWidth) el.title = el.textContent ?? ''
  else el.removeAttribute('title')
}

// The natural width of a cell (th or td): its content laid out on one line,
// plus the cell's padding and borders. A Range measures the content even
// when it's truncated or narrower than the cell.
function naturalCellWidth(cell: HTMLElement, range: Range): number {
  const content = cell.querySelector(`[${CELL_CONTENT}]`)
  if (!content) return 0
  range.selectNodeContents(content)
  const s = getComputedStyle(cell)
  return (
    range.getBoundingClientRect().width +
    parseFloat(s.paddingLeft) +
    parseFloat(s.paddingRight) +
    parseFloat(s.borderLeftWidth) +
    parseFloat(s.borderRightWidth)
  )
}

// The grab area on a header cell's right edge: drag to resize, double-click
// to fit the content.
const ColumnResizeHandle: React.FC<{
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void
  onAutoFit: () => void
}> = ({ onPointerDown, onAutoFit }) => (
  <span
    aria-hidden
    title="Trascina per ridimensionare, doppio clic per adattare"
    onPointerDown={onPointerDown}
    onDoubleClick={onAutoFit}
    className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize touch-none after:absolute after:inset-y-1.5 after:right-0 after:w-0.5 after:rounded-full after:bg-primary after:opacity-0 after:transition-opacity hover:after:opacity-100 data-active:after:opacity-100"
  />
)

// Soft edge on the last fixed column while the body is scrolled sideways
// beneath it.
const stickyEdgeClass =
  'shadow-[6px_0_6px_-4px_color-mix(in_srgb,var(--color-foreground)_15%,transparent)]'

type StickyCell = { className?: string; style?: React.CSSProperties }

// The header drag ghost only slides sideways — columns reorder on one axis.
const restrictToHorizontalAxis: Modifier = ({ transform }) => ({
  ...transform,
  y: 0,
})

// An in-flight header drag: the column being moved and the one under the
// pointer (null when it's outside every header, or in the other pin zone).
type ColumnDrag = { activeKey: string; overKey: string | null }

// Drag feedback for any cell (header or body) of column `key`: the dragged
// column fades out, and the drop-target column is tinted with a line on the
// side the dragged column will land. Applied to every row, so the line runs
// the full table height.
function columnDragClass(
  drag: ColumnDrag | null,
  columns: { key: string }[],
  key: string,
  surface: 'header' | 'body',
): string | false {
  if (!drag) return false
  if (key === drag.activeKey) return 'opacity-40'
  if (key !== drag.overKey) return false
  const indexOf = (k: string) => columns.findIndex((c) => c.key === k)
  const side =
    indexOf(drag.overKey) > indexOf(drag.activeKey) ? 'right' : 'left'
  return cn(
    'relative before:pointer-events-none before:absolute before:inset-y-0 before:w-[3px] before:bg-primary',
    surface === 'header' ? cellBg.headerDropTarget : cellBg.dropTarget,
    side === 'left' ? 'before:-left-px' : 'before:-right-px',
  )
}

// A draggable header cell. It deliberately ignores the sortable transform:
// shifting headers mid-drag would misalign them from their body cells, so
// the column only moves on drop and columnDragClass marks the slot meanwhile.
const SortableHeaderCell: React.FC<{
  id: string
  label: string
  className?: string | false
  pinned: boolean
  sticky: StickyCell
  onTogglePin: () => void
  resizeHandle?: React.ReactNode
}> = ({ id, label, className, pinned, sticky, onTogglePin, resizeHandle }) => {
  const { attributes, listeners, setNodeRef } = useSortable({
    id,
    // Keep table semantics; useSortable would otherwise stamp role="button".
    attributes: { role: 'columnheader' },
  })

  const pinLabel = pinned ? 'Sblocca colonna' : 'Fissa colonna'

  return (
    <th
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-sticky-col={pinned ? id : undefined}
      data-col={id}
      style={sticky.style}
      className={cn(
        headerCellClass,
        'group pr-9 border-b border-r border-border last:border-r-0 cursor-grab select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60',
        className,
        headerStickyClass,
        sticky.className,
      )}
    >
      <GripVertical
        size={12}
        className="absolute left-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-60"
      />
      <span
        {...{ [CELL_CONTENT]: '' }}
        className="block truncate"
        onMouseEnter={titleIfTruncated}
      >
        {label}
      </span>
      <button
        type="button"
        aria-label={pinLabel}
        aria-pressed={pinned}
        title={pinLabel}
        // Keep the click from starting a column drag (pointer or keyboard).
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={onTogglePin}
        className={cn(
          'absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-6 items-center justify-center rounded-md cursor-pointer transition-opacity hover:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
          pinned
            ? 'text-primary'
            : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground',
        )}
      >
        <Pin size={12} className={cn(pinned && 'fill-current')} />
      </button>
      {resizeHandle}
    </th>
  )
}

// The reorderable header cells of a table row. Owns the whole drag
// interaction; the ghost and the screen-reader live region are portaled to
// <body> since a <tr> can't host their <div>s.
function SortableHeaderCells({
  columns,
  onReorder,
  drag,
  onDragChange,
  pinnedKeys,
  onTogglePin,
  stickyFor,
  resizeHandleFor,
}: {
  columns: { key: string; label: string }[]
  onReorder: (activeKey: string, overKey: string) => void
  // Lifted to the table so body cells can render the drop feedback too.
  drag: ColumnDrag | null
  onDragChange: (drag: ColumnDrag | null) => void
  pinnedKeys: string[]
  onTogglePin: (key: string) => void
  stickyFor: (key: string, layer: 'header') => StickyCell
  resizeHandleFor: (key: string) => React.ReactNode
}) {
  // Columns only reorder within their pin zone, so a target in the other
  // zone gets no drop feedback.
  const sameZone = (a: string, b: string) =>
    pinnedKeys.includes(a) === pinnedKeys.includes(b)

  const draggingColumn = columns.find((c) => c.key === drag?.activeKey)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToHorizontalAxis]}
      // Horizontal auto-scroll only: the header sits in the top edge zone,
      // so vertical auto-scroll would yank the body back to the top.
      autoScroll={{ threshold: { x: 0.2, y: 0 } }}
      accessibility={{ container: document.body }}
      onDragStart={({ active }) =>
        onDragChange({ activeKey: String(active.id), overKey: null })
      }
      onDragOver={({ active, over }) =>
        onDragChange({
          activeKey: String(active.id),
          overKey:
            over && sameZone(String(active.id), String(over.id))
              ? String(over.id)
              : null,
        })
      }
      onDragEnd={({ active, over }) => {
        onDragChange(null)
        if (over) onReorder(String(active.id), String(over.id))
      }}
      onDragCancel={() => onDragChange(null)}
    >
      <SortableContext
        items={columns.map((c) => c.key)}
        strategy={horizontalListSortingStrategy}
      >
        {columns.map(({ key, label }) => (
          <SortableHeaderCell
            key={key}
            id={key}
            label={label}
            className={columnDragClass(drag, columns, key, 'header')}
            pinned={pinnedKeys.includes(key)}
            sticky={stickyFor(key, 'header')}
            onTogglePin={() => onTogglePin(key)}
            resizeHandle={resizeHandleFor(key)}
          />
        ))}
      </SortableContext>

      {createPortal(
        <DragOverlay dropAnimation={null}>
          {draggingColumn && (
            <div
              className={cn(
                headerCellClass,
                'rounded-md border border-primary/60 bg-muted text-foreground shadow-lg cursor-grabbing',
              )}
            >
              {draggingColumn.label}
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}

type NavDirection = 'tab' | 'shift-tab' | 'up' | 'down' | 'left' | 'right'

function navigateCell(
  row: number,
  colKey: string,
  direction: NavDirection,
  columns: EditTableColumn<any>[],
  rowCount: number,
): { row: number; key: string } | null {
  const colIndex = columns.findIndex((c) => c.key === colKey)
  if (colIndex === -1) return null

  if (direction === 'tab' || direction === 'shift-tab') {
    const editableCols = columns.filter(isColEditable)
    if (editableCols.length === 0) return null

    const fwd = direction === 'tab'
    if (fwd) {
      const next = editableCols.find(
        (c) => columns.findIndex((col) => col.key === c.key) > colIndex,
      )

      if (next) return { row, key: next.key }

      if (row < rowCount - 1) return { row: row + 1, key: editableCols[0].key }

      return null
    } else {
      const prev = [...editableCols]
        .reverse()
        .find((c) => columns.findIndex((col) => col.key === c.key) < colIndex)

      if (prev) return { row, key: prev.key }

      if (row > 0)
        return { row: row - 1, key: editableCols[editableCols.length - 1].key }

      return null
    }
  }

  switch (direction) {
    case 'up':
      return row > 0 ? { row: row - 1, key: colKey } : null
    case 'down':
      return row < rowCount - 1 ? { row: row + 1, key: colKey } : null
    case 'left':
      return colIndex > 0 ? { row, key: columns[colIndex - 1].key } : null
    case 'right':
      return colIndex < columns.length - 1
        ? { row, key: columns[colIndex + 1].key }
        : null
  }
}

function EditTableInner<
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  {
    columns: declaredColumns,
    className,
    fetchFn,
    onSave,
    onDirtyChange,
    rowKey,
    filterFn,
    deletable,
    selection,
    emptyMessage = 'Nessun elemento.',
    columnOrderKey,
    rowContextMenu,
    overlay,
  }: EditTableProps<T>,
  ref: React.ForwardedRef<EditTableHandle<T>>,
) {
  const {
    containerRef,
    currentData,
    totalRowCount,
    editingCell,
    selectedCell,
    inputValue,
    setInputValue,
    isCellModified,
    isCellConflicted,
    keyOf,
    commitEdit,
    addRow,
    deleteRow,
    setEditingCell,
    setSelectedCell,
    handleDiscard,
    handleSave,
    reload,
    rebase,
  } = useEditTable<T>({ fetchFn, onSave, onDirtyChange, rowKey, filterFn })

  // Everything below (rendering, keyboard navigation) works off this ordered
  // list; cells and edits are addressed by column key, never by position.
  const {
    orderedColumns: columns,
    pinnedKeys,
    columnWidths,
    reorder,
    togglePin,
    resize,
    reset: resetColumnLayout,
    isCustomized: isColumnLayoutCustomized,
  } = useColumnLayout(declaredColumns, columnOrderKey)
  const [columnDrag, setColumnDrag] = useState<ColumnDrag | null>(null)
  // Row whose context menu is open; highlighted while the menu shows.
  const [menuRow, setMenuRow] = useState<number | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const headerRowRef = useRef<HTMLTableRowElement>(null)
  const colRefs = useRef(new Map<string, HTMLTableColElement>())

  // Sized mode: every column has an exact width (resized, else declared,
  // else the default) and the table is as wide as their sum, so dragging one
  // edge moves only that column. A trailing filler column takes up any slack
  // when the columns are narrower than the container.
  const hasWidths = columns.some((c) => c.width)

  // Natural width of each header (label + padding, px). A column that hasn't
  // been resized is never narrower than this, so its title isn't truncated
  // by default; the user can still drag it narrower.
  const [headerWidths, setHeaderWidths] = useState<Record<string, number>>({})
  const headerSig = columns.map((c) => `${c.key}\t${c.label}`).join('\n')
  useLayoutEffect(() => {
    const row = headerRowRef.current
    if (!hasWidths || !row) return
    const measure = () => {
      const range = document.createRange()
      const next: Record<string, number> = {}
      row.querySelectorAll<HTMLElement>('th[data-col]').forEach((cell) => {
        next[cell.dataset.col!] = Math.ceil(naturalCellWidth(cell, range))
      })
      setHeaderWidths((prev) =>
        Object.keys(next).length === Object.keys(prev).length &&
        Object.keys(next).every((k) => prev[k] === next[k])
          ? prev
          : next,
      )
    }
    measure()
    // Labels measured before the web font loads come out with the wrong
    // width; measure again once it has.
    let cancelled = false
    document.fonts.ready.then(() => {
      if (!cancelled) measure()
    })
    return () => {
      cancelled = true
    }
  }, [hasWidths, headerSig])

  const widthOf = (col: EditTableColumn<T>) => {
    const px = columnWidths[col.key]
    if (px != null) return `${px}px`
    const declared = col.width ?? DEFAULT_COL_WIDTH
    const header = headerWidths[col.key]
    return header ? `max(${declared}, ${header}px)` : declared
  }
  const tableWidth = hasWidths
    ? `calc(${[
        ...(selection ? [SELECT_COL_WIDTH] : []),
        ...columns.map(widthOf),
      ].join(' + ')})`
    : undefined

  // Drag-resizes a column. While dragging, the <col> and table widths are
  // set on the DOM directly (re-rendering every row per pointer move would
  // lag on big tables); the final width is committed on release.
  const startResize = (key: string, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    // Keep the press from starting a column drag or selecting text.
    e.preventDefault()
    e.stopPropagation()

    const handle = e.currentTarget
    const cell = handle.closest('th')
    const colEl = colRefs.current.get(key)
    const table = tableRef.current
    const container = containerRef.current
    if (!cell || !colEl || !table || !container) return

    const startX = e.clientX
    const startWidth = cell.getBoundingClientRect().width
    const startTableWidth = table.style.width
    let width = startWidth

    handle.setPointerCapture(e.pointerId)
    handle.dataset.active = ''
    container.dataset.resizing = ''

    const onMove = (ev: PointerEvent) => {
      width = Math.max(MIN_COL_WIDTH, startWidth + ev.clientX - startX)
      colEl.style.width = `${width}px`
      table.style.width = `calc(${startTableWidth} + ${width - startWidth}px)`
    }
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('lostpointercapture', onEnd)
      delete handle.dataset.active
      delete container.dataset.resizing
      // A plain click (e.g. the first half of a double-click) changes
      // nothing, so it shouldn't save a width either.
      if (width !== startWidth) resize(key, width)
    }
    handle.addEventListener('pointermove', onMove)
    // Fires on release and on any interruption (pointercancel, unmount).
    handle.addEventListener('lostpointercapture', onEnd)
  }

  // Sizes a column to its widest content among the rendered rows and the
  // header label.
  const autoFit = (key: string) => {
    const container = containerRef.current
    if (!container) return
    const range = document.createRange()
    let width = MIN_COL_WIDTH
    container
      .querySelectorAll<HTMLElement>(`[data-col="${CSS.escape(key)}"]`)
      .forEach((cell) => {
        width = Math.max(width, naturalCellWidth(cell, range))
      })
    resize(key, Math.ceil(width))
  }

  const resizeHandleFor = (key: string) =>
    hasWidths ? (
      <ColumnResizeHandle
        onPointerDown={(e) => startResize(key, e)}
        onAutoFit={() => autoFit(key)}
      />
    ) : null

  // Fixed columns, left to right: the selection checkbox, then the pinned
  // columns. Each sticks at the summed width of the fixed columns before it.
  const stickyKeys = [...(selection ? [SELECT_COL] : []), ...pinnedKeys]
  const lastStickyKey = stickyKeys.at(-1)
  const [stickyLayout, setStickyLayout] = useState<{
    lefts: Record<string, number>
    width: number
  }>({ lefts: {}, width: 0 })
  const [scrolledX, setScrolledX] = useState(false)

  // Widths are measured rather than read from the column config: they mix
  // rem and px, and track a column's live width while it's being resized.
  const stickyKeysSig = stickyKeys.join('\n')
  useLayoutEffect(() => {
    const row = headerRowRef.current
    if (!row) return
    const cells = () =>
      Array.from(row.querySelectorAll<HTMLElement>('th[data-sticky-col]'))
    const measure = () => {
      const lefts: Record<string, number> = {}
      let width = 0
      for (const cell of cells()) {
        lefts[cell.dataset.stickyCol!] = width
        width += cell.getBoundingClientRect().width
      }
      setStickyLayout((prev) =>
        prev.width === width &&
        Object.keys(lefts).every((k) => prev.lefts[k] === lefts[k])
          ? prev
          : { lefts, width },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    cells().forEach((cell) => observer.observe(cell))
    return () => observer.disconnect()
  }, [stickyKeysSig])

  // Sticky positioning for a fixed column's cell; empty for the others.
  // Pinned body cells stay below the header (z-10); a pinned cell being
  // edited goes one above the other pinned cells so its dropdown isn't
  // covered by the rows below.
  const stickyFor = (
    key: string,
    layer: 'header' | 'body' | 'editing',
  ): StickyCell => {
    if (!stickyKeys.includes(key)) return {}
    return {
      className: cn(
        'sticky',
        layer === 'header' ? 'z-20' : layer === 'editing' ? 'z-2' : 'z-1',
        scrolledX && key === lastStickyKey && stickyEdgeClass,
      ),
      style: { left: stickyLayout.lefts[key] ?? 0 },
    }
  }

  useImperativeHandle(ref, () => ({
    save: handleSave,
    discard: handleDiscard,
    addRow: (seed: T) => {
      addRow(seed)
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
      })
    },
    reload,
    rebase,
  }))

  const inputRef = useRef<HTMLInputElement>(null)
  const pendingNavRef = useRef<{ row: number; key: string } | null>(null)
  const editTriggeredByTypingRef = useRef(false)

  const focusCell = (row: number, key: string) => {
    requestAnimationFrame(() => {
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${key}"]`)
        ?.focus()
    })
  }

  // Commits a raw editor value onto a cell; unchanged raw text closes the
  // editor without touching history.
  const commitCell = (
    rowIndex: number,
    col: EditTableColumn<T>,
    raw: string,
  ) => {
    const original = currentData[rowIndex]?.[col.key]
    const value =
      String(original ?? '') === raw
        ? original
        : coerceCellValue(col, raw, original)
    commitEdit(rowIndex, col.key, value)
  }

  const toggleCell = (rowIndex: number, col: EditTableColumn<T>) => {
    commitEdit(rowIndex, col.key, !currentData[rowIndex]?.[col.key])
  }

  const startEdit = (
    rowIndex: number,
    col: EditTableColumn<T>,
    seed?: string,
  ) => {
    setSelectedCell(null)
    setEditingCell({ row: rowIndex, key: col.key })
    setInputValue(seed ?? String(currentData[rowIndex]?.[col.key] ?? ''))
  }

  const displayValue = (col: EditTableColumn<T>, row: T): React.ReactNode => {
    const value = row[col.key]
    if (col.renderFn) return col.renderFn(value, row)
    if (col.type === 'boolean') return <BooleanCell checked={!!value} />
    if (col.type === 'select')
      return (
        col.options?.find((o) => o.value === value)?.label ??
        String(value ?? '')
      )
    return String(value ?? '')
  }

  const selectableKeys = selection
    ? currentData
        .map((row) => keyOf(row))
        .filter((key): key is RowKey => key != null)
    : []

  return (
    <div
      ref={containerRef}
      className={cn(
        'rounded-xl border border-border flex flex-col overflow-hidden',
        // Keep the resize cursor while dragging over cells that set their own.
        'data-resizing:select-none data-resizing:**:cursor-col-resize!',
        className,
      )}
    >
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollRef}
          className="flex-1 overflow-auto overscroll-none"
          // Keyboard focus scrolls cells into view clear of the fixed columns.
          style={{ scrollPaddingLeft: stickyLayout.width }}
          onScroll={(e) => {
            const next = e.currentTarget.scrollLeft > 0
            if (next !== scrolledX) setScrolledX(next)
          }}
        >
          <table
            ref={tableRef}
            style={{ width: tableWidth }}
            className={cn(
              'text-sm border-separate border-spacing-0 table-fixed',
              hasWidths ? 'min-w-full' : 'w-full',
            )}
          >
            {hasWidths && (
              <colgroup>
                {selection && <col style={{ width: SELECT_COL_WIDTH }} />}
                {columns.map((col) => (
                  <col
                    key={col.key}
                    ref={(el) => {
                      if (el) colRefs.current.set(col.key, el)
                      else colRefs.current.delete(col.key)
                    }}
                    style={{ width: widthOf(col) }}
                  />
                ))}
                <col />
              </colgroup>
            )}

            <thead>
              <tr ref={headerRowRef}>
                {selection && (
                  <th
                    data-sticky-col={SELECT_COL}
                    style={stickyFor(SELECT_COL, 'header').style}
                    className={cn(
                      'w-10 px-4 py-2.5 border-b border-r border-border',
                      headerStickyClass,
                      stickyFor(SELECT_COL, 'header').className,
                    )}
                  >
                    <Checkbox
                      checked={
                        selectableKeys.length > 0 &&
                        selectableKeys.every((key) =>
                          selection.selectedKeys.has(key),
                        )
                          ? true
                          : selectableKeys.some((key) =>
                                selection.selectedKeys.has(key),
                              )
                            ? 'indeterminate'
                            : false
                      }
                      disabled={selectableKeys.length === 0}
                      onCheckedChange={(checked) =>
                        selection.onSelectionChange(
                          checked ? new Set(selectableKeys) : new Set(),
                        )
                      }
                      aria-label="Seleziona tutto"
                    />
                  </th>
                )}
                {columnOrderKey ? (
                  <SortableHeaderCells
                    columns={columns}
                    onReorder={reorder}
                    drag={columnDrag}
                    onDragChange={setColumnDrag}
                    pinnedKeys={pinnedKeys}
                    onTogglePin={togglePin}
                    stickyFor={stickyFor}
                    resizeHandleFor={resizeHandleFor}
                  />
                ) : (
                  columns.map(({ key, label }) => (
                    <th
                      key={key}
                      data-col={key}
                      className={cn(
                        headerCellClass,
                        'border-b border-r border-border last:border-r-0',
                        headerStickyClass,
                      )}
                    >
                      <span
                        {...{ [CELL_CONTENT]: '' }}
                        className="block truncate"
                        onMouseEnter={titleIfTruncated}
                      >
                        {label}
                      </span>
                      {resizeHandleFor(key)}
                    </th>
                  ))
                )}
                {hasWidths && (
                  <th
                    aria-hidden
                    className={cn('border-b border-border', headerStickyClass)}
                  />
                )}
              </tr>
            </thead>

            <tbody className="bg-card">
              {currentData.map((item, rowIndex) => {
                const rowSelectKey = selection ? keyOf(item) : null
                const rowSelected =
                  rowSelectKey != null &&
                  (selection?.selectedKeys.has(rowSelectKey) ?? false)

                const customItems = rowContextMenu?.(item)
                const menuItems =
                  customItems || deletable ? (
                    <>
                      {customItems}
                      {customItems && deletable && <ContextMenuSeparator />}
                      {deletable && (
                        <ContextMenuItem
                          variant="destructive"
                          onSelect={() => deleteRow(rowIndex)}
                        >
                          <Trash2 size={14} />
                          Elimina riga
                        </ContextMenuItem>
                      )}
                    </>
                  ) : null

                const rowBg =
                  menuRow === rowIndex ? cellBg.rowMenu : cellBg.base

                const rowEl = (
                  <tr key={rowIndex}>
                    {selection && (
                      <td
                        style={stickyFor(SELECT_COL, 'body').style}
                        className={cn(
                          'px-4 py-2 text-center align-middle border-r border-border',
                          rowBg,
                          rowIndex < currentData.length - 1 &&
                            'border-b border-border',
                          stickyFor(SELECT_COL, 'body').className,
                        )}
                      >
                        {rowSelectKey != null && (
                          <Checkbox
                            checked={rowSelected}
                            onCheckedChange={(checked) => {
                              const next = new Set(selection.selectedKeys)
                              if (checked) next.add(rowSelectKey)
                              else next.delete(rowSelectKey)
                              selection.onSelectionChange(next)
                            }}
                            aria-label="Seleziona riga"
                          />
                        )}
                      </td>
                    )}
                    {columns.map((col) => {
                      const { key } = col

                      const isEditable = isColEditable(col)
                      const isEditing =
                        editingCell?.row === rowIndex &&
                        editingCell?.key === key

                      const modified = isCellModified(rowIndex, key)
                      const conflicted = isCellConflicted(rowIndex, key)

                      const isSelected =
                        !isEditing &&
                        selectedCell?.row === rowIndex &&
                        selectedCell?.key === key

                      if (isEditing) {
                        const editSticky = stickyFor(key, 'editing')
                        const editCellClass = cn(
                          'px-4 py-2 border-b border-r border-border last:border-r-0 ring-2 ring-inset ring-primary/60 bg-background',
                          editSticky.className,
                        )
                        if (col.type === 'select' && col.options) {
                          const SelectEditor = col.searchable
                            ? SearchableCellSelect
                            : CellSelect
                          return (
                            <td
                              key={key}
                              style={editSticky.style}
                              className={editCellClass}
                            >
                              <SelectEditor
                                value={inputValue}
                                options={col.options}
                                onCommit={(finalValue: string) => {
                                  commitCell(rowIndex, col, finalValue)
                                  setSelectedCell({ row: rowIndex, key })
                                  focusCell(rowIndex, key)
                                }}
                                onCancel={() => {
                                  setEditingCell(null)
                                  setSelectedCell({ row: rowIndex, key })
                                  focusCell(rowIndex, key)
                                }}
                              />
                            </td>
                          )
                        }

                        return (
                          <td
                            key={key}
                            style={editSticky.style}
                            className={editCellClass}
                          >
                            <input
                              ref={inputRef}
                              autoFocus
                              value={inputValue}
                              inputMode={
                                col.type === 'number' ? 'decimal' : undefined
                              }
                              onChange={(e) => setInputValue(e.target.value)}
                              onFocus={(e) => {
                                if (editTriggeredByTypingRef.current) {
                                  editTriggeredByTypingRef.current = false
                                  const len = e.target.value.length
                                  e.target.setSelectionRange(len, len)
                                } else {
                                  e.target.select()
                                }
                              }}
                              onBlur={() => {
                                const nav = pendingNavRef.current
                                pendingNavRef.current = null
                                commitCell(rowIndex, col, inputValue)
                                if (nav) {
                                  const nextCol = columns.find(
                                    (c) => c.key === nav.key,
                                  )!
                                  if (canEnterEdit(nextCol)) {
                                    setSelectedCell(null)
                                    setEditingCell(nav)
                                    setInputValue(
                                      String(
                                        currentData[nav.row]?.[nav.key] ?? '',
                                      ),
                                    )
                                  } else {
                                    setSelectedCell(nav)
                                    focusCell(nav.row, nav.key)
                                  }
                                }
                              }}
                              onKeyDown={(e) => {
                                const nav = (dir: NavDirection) => {
                                  e.preventDefault()
                                  pendingNavRef.current = navigateCell(
                                    rowIndex,
                                    key,
                                    dir,
                                    columns,
                                    currentData.length,
                                  )
                                  inputRef.current?.blur()
                                }
                                switch (e.key) {
                                  case 'Tab':
                                    nav(e.shiftKey ? 'shift-tab' : 'tab')
                                    break
                                  case 'Enter':
                                    nav(e.shiftKey ? 'up' : 'down')
                                    break
                                  case 'ArrowUp':
                                    nav('up')
                                    break
                                  case 'ArrowDown':
                                    nav('down')
                                    break
                                  case 'Escape':
                                    e.preventDefault()
                                    setEditingCell(null)
                                    setSelectedCell({ row: rowIndex, key })
                                    focusCell(rowIndex, key)
                                    break
                                }
                              }}
                              className="block h-5 w-full bg-transparent outline-none text-foreground text-sm"
                            />
                          </td>
                        )
                      }

                      const sticky = stickyFor(key, 'body')

                      return (
                        <td
                          key={key}
                          style={sticky.style}
                          tabIndex={isEditable ? 0 : -1}
                          data-row={rowIndex}
                          data-col={key}
                          title={
                            conflicted
                              ? 'Modificato anche da un altro utente: salvando, il tuo valore sostituirà il suo.'
                              : undefined
                          }
                          onClick={() => {
                            if (!isEditable) return
                            if (col.type === 'boolean') {
                              toggleCell(rowIndex, col)
                              return
                            }
                            startEdit(rowIndex, col)
                          }}
                          onFocus={() =>
                            setSelectedCell({ row: rowIndex, key })
                          }
                          onBlur={() => setSelectedCell(null)}
                          onKeyDown={(e) => {
                            const moveSelection = (dir: NavDirection) => {
                              e.preventDefault()
                              const next = navigateCell(
                                rowIndex,
                                key,
                                dir,
                                columns,
                                currentData.length,
                              )
                              if (!next) return
                              setSelectedCell(next)
                              focusCell(next.row, next.key)
                            }

                            switch (e.key) {
                              case 'Tab':
                                // only intercept if there's a target; otherwise let browser Tab out
                                {
                                  const next = navigateCell(
                                    rowIndex,
                                    key,
                                    e.shiftKey ? 'shift-tab' : 'tab',
                                    columns,
                                    currentData.length,
                                  )
                                  if (next) {
                                    e.preventDefault()
                                    setSelectedCell(next)
                                    focusCell(next.row, next.key)
                                  }
                                }
                                break
                              case 'ArrowUp':
                                moveSelection('up')
                                break
                              case 'ArrowDown':
                                moveSelection('down')
                                break
                              case 'ArrowLeft':
                                moveSelection('left')
                                break
                              case 'ArrowRight':
                                moveSelection('right')
                                break
                              case ' ':
                                if (isEditable && col.type === 'boolean') {
                                  e.preventDefault()
                                  toggleCell(rowIndex, col)
                                }
                                break
                              case 'Enter':
                              case 'F2':
                                if (!isEditable) break
                                e.preventDefault()
                                if (col.type === 'boolean') {
                                  toggleCell(rowIndex, col)
                                } else {
                                  startEdit(rowIndex, col)
                                }
                                break
                              default:
                                if (
                                  canEnterEdit(col) &&
                                  e.key.length === 1 &&
                                  !e.ctrlKey &&
                                  !e.metaKey &&
                                  !e.altKey
                                ) {
                                  e.preventDefault()
                                  const isFreeInput = col.type !== 'select'
                                  editTriggeredByTypingRef.current = isFreeInput
                                  startEdit(
                                    rowIndex,
                                    col,
                                    isFreeInput ? e.key : undefined,
                                  )
                                }
                            }
                          }}
                          className={cn(
                            'px-4 py-2 text-muted-foreground focus:outline-none border-r border-border last:border-r-0 whitespace-nowrap',
                            col.type === 'boolean' && 'text-center',
                            rowBg,
                            modified && cellBg.modified,
                            conflicted && cellBg.conflicted,
                            isSelected && [
                              'ring-2 ring-inset ring-primary/40',
                              cellBg.selected,
                            ],
                            isEditable
                              ? [
                                  'cursor-pointer hover:text-foreground',
                                  cellBg.hover,
                                ]
                              : 'ring-muted',
                            rowIndex < currentData.length - 1 &&
                              'border-b border-border',
                            columnDragClass(columnDrag, columns, key, 'body'),
                            sticky.className,
                          )}
                        >
                          <div
                            {...{ [CELL_CONTENT]: '' }}
                            className="truncate"
                            // The conflict warning on the <td> takes priority.
                            onMouseEnter={
                              conflicted ? undefined : titleIfTruncated
                            }
                          >
                            {displayValue(col, item)}
                          </div>
                        </td>
                      )
                    })}
                    {hasWidths && (
                      <td
                        aria-hidden
                        className={cn(
                          rowBg,
                          rowIndex < currentData.length - 1 &&
                            'border-b border-border',
                        )}
                      />
                    )}
                  </tr>
                )

                if (!menuItems) return rowEl

                // Disabled while a cell in this row is being edited so the
                // input keeps the native copy/paste menu.
                return (
                  <ContextMenu
                    key={rowIndex}
                    onOpenChange={(open) =>
                      setMenuRow((current) =>
                        open ? rowIndex : current === rowIndex ? null : current,
                      )
                    }
                  >
                    <ContextMenuTrigger
                      asChild
                      disabled={editingCell?.row === rowIndex}
                    >
                      {rowEl}
                    </ContextMenuTrigger>
                    <ContextMenuContent>{menuItems}</ContextMenuContent>
                  </ContextMenu>
                )
              })}
            </tbody>
          </table>

          {currentData.length === 0 && (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              {emptyMessage}
            </div>
          )}

          {overlay && <div aria-hidden className="h-24 shrink-0" />}
        </div>

        {overlay && (
          <div className="absolute inset-x-3 bottom-3 z-30">{overlay}</div>
        )}
      </div>

      <div className="flex items-center justify-end px-4 py-2.5 bg-muted/20 border-t border-border">
        {isColumnLayoutCustomized && (
          <button
            type="button"
            onClick={resetColumnLayout}
            className="mr-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <RotateCcw size={12} />
            Ripristina colonne
          </button>
        )}
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalRowCount !== currentData.length
            ? `${currentData.length} di ${totalRowCount} righe`
            : currentData.length === 1
              ? '1 riga'
              : `${currentData.length} righe`}
        </span>
      </div>
    </div>
  )
}

export const EditTable = forwardRef(EditTableInner) as <
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  props: EditTableProps<T> & { ref?: React.Ref<EditTableHandle<T>> },
) => React.ReactElement | null
