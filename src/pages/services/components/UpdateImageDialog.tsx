import { useEffect, useMemo, useRef, useState } from 'react'
import {
  listImageTags,
  listServicesByImage,
  requestRestartResource,
  updateServiceImageTag,
} from '@/client/coolify'
import { cn } from '@/lib/utils'
import { useUpdateImageStore } from '../store/updateImageStore'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FilledButton,
  RunSpinner,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  StatusDot,
  TextButton,
} from '@/components'

const REGISTRY_HOST = '10.0.10.69'
const CALL_DELAY_MS = 2000
const POLL_INTERVAL_MS = 8000
const CONFIRM_TIMEOUT_MS = 3 * 60 * 1000

const TRANSITIONAL_STATUSES = new Set([
  'restarting',
  'stopping',
  'starting:healthy',
  'starting:unhealthy',
])

type ServiceRunStatus =
  | 'processing'
  | 'success'
  | 'degraded'
  | 'failed'
  | 'unconfirmed'

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// The tag is the segment after the last ":" only when that segment has no "/".
// "host:5000/app:1.2.3" → "1.2.3"; "host:5000/app" → "".
function imageTag(image: string): string {
  const separator = image.lastIndexOf(':')
  if (separator === -1 || image.slice(separator).includes('/')) return ''
  return image.slice(separator + 1)
}

function nextRunStatus(
  current: ServiceRunStatus,
  service: { image: string; status: string } | undefined,
  version: string,
  elapsedMs: number,
): ServiceRunStatus {
  if (current !== 'processing') return current

  const timedOut = elapsedMs >= CONFIRM_TIMEOUT_MS
  if (!service || imageTag(service.image) !== version) {
    return timedOut ? 'unconfirmed' : 'processing'
  }

  switch (service.status) {
    case 'running:healthy':
    case 'running:unknown':
      return 'success'
    case 'running:unhealthy':
    case 'degraded:unhealthy':
      return 'degraded'
    case 'exited':
      return 'failed'
    default:
      return TRANSITIONAL_STATUSES.has(service.status) && !timedOut
        ? 'processing'
        : 'unconfirmed'
  }
}

const accepted = (result: unknown) => result != null

export const UpdateImageDialog: React.FC = () => {
  const { isOpen, imageName, versions, close, markCompleted } =
    useUpdateImageStore()

  const [tags, setTags] = useState<string[] | null>(null)
  const [selectedTag, setSelectedTag] = useState<string | undefined>()
  const [customTag, setCustomTag] = useState('')
  const [selectedUuids, setSelectedUuids] = useState<Set<string>>(new Set())
  const [isUpdating, setIsUpdating] = useState(false)
  const [serviceStatus, setServiceStatus] = useState<
    Record<string, ServiceRunStatus>
  >({})

  const isUpdatingRef = useRef(false)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const justResetRef = useRef(false)
  const runIdRef = useRef(0)
  const serviceStatusRef = useRef<Record<string, ServiceRunStatus>>({})
  const processingSinceRef = useRef<Record<string, number>>({})

  useEffect(() => {
    isUpdatingRef.current = isUpdating
  }, [isUpdating])

  const applyStatus = (
    updater: (
      prev: Record<string, ServiceRunStatus>,
    ) => Record<string, ServiceRunStatus>,
  ) => {
    setServiceStatus((prev) => {
      const next = updater(prev)
      serviceStatusRef.current = next
      return next
    })
  }

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }

  const hasProcessing = () =>
    Object.values(serviceStatusRef.current).some(
      (status) => status === 'processing',
    )

  const finishIfSettled = () => {
    if (hasProcessing() || isUpdatingRef.current) return
    stopPolling()
    markCompleted()
  }

  const pollServiceStatuses = async (version: string, runId: number) => {
    if (!imageName || runIdRef.current !== runId) return
    if (!hasProcessing() && !isUpdatingRef.current) {
      finishIfSettled()
      return
    }

    const res = await listServicesByImage()
    if (!res || runIdRef.current !== runId) return

    const services = Object.values(res[imageName] ?? {}).flat()
    const byUuid = new Map(services.map((s) => [s.uuid, s] as const))
    const now = Date.now()

    applyStatus((prev) => {
      const next = { ...prev }
      for (const uuid of Object.keys(prev)) {
        const elapsed = now - (processingSinceRef.current[uuid] ?? now)
        next[uuid] = nextRunStatus(
          next[uuid],
          byUuid.get(uuid),
          version,
          elapsed,
        )
      }
      return next
    })

    finishIfSettled()
  }

  const startPolling = (version: string, runId: number) => {
    stopPolling()
    pollTimerRef.current = setInterval(
      () => pollServiceStatuses(version, runId),
      POLL_INTERVAL_MS,
    )
  }

  useEffect(() => stopPolling, [])

  const isPrivateImage = useMemo(
    () => imageName?.split('/')[0]?.startsWith(REGISTRY_HOST) ?? false,
    [imageName],
  )

  const rows = useMemo(
    () =>
      Object.entries(versions).flatMap(([version, services]) =>
        services.map((service) => ({ ...service, version })),
      ),
    [versions],
  )

  useEffect(() => {
    if (!isOpen) {
      stopPolling()
      return
    }
    justResetRef.current = true
    setTags(null)
    setSelectedTag(undefined)
    setCustomTag('')
    setSelectedUuids(new Set(rows.map((r) => r.uuid)))
    setIsUpdating(false)
    isUpdatingRef.current = false
    serviceStatusRef.current = {}
    processingSinceRef.current = {}
    setServiceStatus({})

    if (!imageName || !isPrivateImage) return

    const imageNameWithoutRegistry = imageName.split('/').at(-1)
    if (!imageNameWithoutRegistry) return

    listImageTags(imageNameWithoutRegistry).then((res) =>
      setTags(
        (res?.tags ?? [])
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
          .slice(0, 6),
      ),
    )
  }, [isOpen, imageName, isPrivateImage, rows])

  const selectedVersion = isPrivateImage ? selectedTag : customTag.trim()

  const disabledUuids = useMemo(() => {
    if (!selectedVersion) return new Set<string>()
    return new Set(
      rows.filter((r) => r.version === selectedVersion).map((r) => r.uuid),
    )
  }, [rows, selectedVersion])

  useEffect(() => {
    if (justResetRef.current) {
      justResetRef.current = false
      return
    }
    if (disabledUuids.size === 0) return
    setSelectedUuids((prev) => {
      let changed = false
      const next = new Set(prev)
      disabledUuids.forEach((uuid) => {
        if (next.delete(uuid)) changed = true
      })
      return changed ? next : prev
    })
  }, [disabledUuids])

  const toggleRow = (uuid: string) =>
    setSelectedUuids((prev) => {
      const next = new Set(prev)
      if (next.has(uuid)) next.delete(uuid)
      else next.add(uuid)
      return next
    })

  const selectableRows = useMemo(
    () => rows.filter((r) => !disabledUuids.has(r.uuid)),
    [rows, disabledUuids],
  )

  const allSelected =
    selectableRows.length > 0 &&
    selectableRows.every((r) => selectedUuids.has(r.uuid))
  const someSelected = selectedUuids.size > 0 && !allSelected

  const toggleAll = () =>
    setSelectedUuids(
      allSelected ? new Set() : new Set(selectableRows.map((r) => r.uuid)),
    )

  const requestClose = () => {
    runIdRef.current += 1
    isUpdatingRef.current = false
    stopPolling()
    if (Object.keys(serviceStatusRef.current).length > 0) markCompleted()
    close()
  }

  const handleUpdate = async () => {
    if (!selectedVersion || selectedUuids.size === 0) return

    const runId = ++runIdRef.current
    const version = selectedVersion
    const targetUuids = rows
      .filter((r) => selectedUuids.has(r.uuid))
      .map((r) => r.uuid)

    setIsUpdating(true)
    isUpdatingRef.current = true
    startPolling(version, runId)

    for (const uuid of targetUuids) {
      if (runIdRef.current !== runId) return

      applyStatus((prev) => ({ ...prev, [uuid]: 'processing' }))
      processingSinceRef.current[uuid] = Date.now()

      const tagged = await updateServiceImageTag(uuid, version)
      if (runIdRef.current !== runId) return
      await delay(CALL_DELAY_MS)
      if (runIdRef.current !== runId) return

      if (!accepted(tagged)) {
        applyStatus((prev) => ({ ...prev, [uuid]: 'failed' }))
        continue
      }

      const restarted = await requestRestartResource(uuid)
      if (runIdRef.current !== runId) return
      await delay(CALL_DELAY_MS)
      if (runIdRef.current !== runId) return

      if (!accepted(restarted)) {
        applyStatus((prev) => ({ ...prev, [uuid]: 'failed' }))
      }
    }

    if (runIdRef.current !== runId) return
    isUpdatingRef.current = false
    setIsUpdating(false)
    finishIfSettled()
  }

  const trackedUuids = Object.keys(serviceStatus)
  const hasPendingConfirmation = trackedUuids.some(
    (uuid) => serviceStatus[uuid] === 'processing',
  )
  const isRunning = isUpdating || hasPendingConfirmation
  const isSettled = !isRunning && trackedUuids.length > 0
  const formLocked = isRunning || isSettled

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && requestClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Aggiorna versione</DialogTitle>
          <DialogDescription className="font-mono">
            {imageName}
          </DialogDescription>
        </DialogHeader>

        {isPrivateImage ? (
          <Select
            value={selectedTag}
            onValueChange={setSelectedTag}
            disabled={tags === null || tags.length === 0 || formLocked}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={
                  tags === null
                    ? 'Caricamento versioni…'
                    : tags.length === 0
                      ? 'Nessuna versione disponibile'
                      : 'Seleziona una versione'
                }
              />
            </SelectTrigger>
            <SelectContent>
              {tags?.map((tag) => (
                <SelectItem key={tag} value={tag}>
                  {tag}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <input
            type="text"
            value={customTag}
            onChange={(e) => setCustomTag(e.target.value)}
            placeholder="Es. latest, 1.2.3…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={formLocked}
            className="w-full h-9 px-3 text-sm bg-background border border-border rounded-lg outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring placeholder:text-placeholder transition disabled:opacity-50"
          />
        )}

        <div className="rounded-lg border border-border overflow-hidden">
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="sticky top-0 bg-muted/50 border-b border-border">
                  <th className="w-9 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected
                      }}
                      onChange={toggleAll}
                      disabled={selectableRows.length === 0 || formLocked}
                      className={cn(
                        'h-4 w-4 rounded border-border accent-primary',
                        selectableRows.length === 0 || formLocked
                          ? 'cursor-not-allowed opacity-50'
                          : 'cursor-pointer',
                      )}
                    />
                  </th>
                  <th className="text-left px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Server
                  </th>
                  <th className="text-left px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Versione
                  </th>
                </tr>
              </thead>
              <tbody className="bg-card divide-y divide-border">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-4 text-center text-xs text-muted-foreground"
                    >
                      Nessun servizio trovato.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const isDisabled = disabledUuids.has(row.uuid)
                    const status = serviceStatus[row.uuid]
                    const tagLanded =
                      (status === 'success' || status === 'degraded') &&
                      selectedVersion
                    return (
                      <tr
                        key={row.uuid}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedUuids.has(row.uuid)}
                            onChange={() => toggleRow(row.uuid)}
                            disabled={isDisabled || formLocked}
                            className={cn(
                              'h-4 w-4 rounded border-border accent-primary',
                              isDisabled || formLocked
                                ? 'cursor-not-allowed opacity-50'
                                : 'cursor-pointer',
                            )}
                          />
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2',
                            isDisabled
                              ? 'text-muted-foreground'
                              : 'text-foreground',
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {status === 'processing' && (
                              <RunSpinner className="h-3 w-3" />
                            )}
                            {status === 'success' && (
                              <StatusDot
                                variant="success"
                                className="h-3 w-3"
                              />
                            )}
                            {status === 'degraded' && (
                              <StatusDot
                                variant="warning"
                                className="h-3 w-3"
                              />
                            )}
                            {(status === 'failed' ||
                              status === 'unconfirmed') && (
                              <StatusDot variant="failed" className="h-3 w-3" />
                            )}
                            {row.serverName}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                          {tagLanded ? (
                            <span className="inline-flex items-center gap-1">
                              {row.version}
                              <span className="text-muted-foreground/60">
                                →
                              </span>
                              <span
                                className={
                                  status === 'success'
                                    ? 'text-green-600'
                                    : 'text-yellow-700'
                                }
                              >
                                {selectedVersion}
                              </span>
                            </span>
                          ) : (
                            row.version
                          )}
                          {status === 'degraded' && (
                            <span className="ml-1.5 font-sans text-[11px] text-muted-foreground/70">
                              (degradato)
                            </span>
                          )}
                          {status === 'unconfirmed' && (
                            <span className="ml-1.5 font-sans text-[11px] text-muted-foreground/70">
                              (esito non confermato)
                            </span>
                          )}
                          {isDisabled && (
                            <span className="ml-1.5 font-sans text-[11px] text-muted-foreground/70">
                              (già aggiornato)
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter>
          {isSettled ? (
            <FilledButton type="button" onClick={requestClose}>
              Chiudi
            </FilledButton>
          ) : (
            <>
              <TextButton type="button" onClick={requestClose}>
                Annulla
              </TextButton>
              <FilledButton
                type="button"
                onClick={handleUpdate}
                disabled={
                  !selectedVersion || selectedUuids.size === 0 || isRunning
                }
                className="flex items-center gap-2"
              >
                {isRunning && <Spinner className="h-3.5 w-3.5" />}
                {isRunning ? 'In corso…' : 'Aggiorna'}
              </FilledButton>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
