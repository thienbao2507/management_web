import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Loader2, Redo2, RefreshCw, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { api, type ApiProject, type TimetableCategory, type TimetableEntry, type TimetableEntryPayload, type TimetableException, type TimetableExceptionPayload, type TimetableOccurrence } from "@/services/api"
import { EntryDetailDialog } from "./EntryDetailDialog"
import { EntryFormDialog } from "./EntryFormDialog"
import { EntryListView } from "./EntryListView"
import { MobileDayView } from "./MobileDayView"
import { MonthGrid } from "./MonthGrid"
import { RescheduleDialog, type RescheduleScope } from "./RescheduleDialog"
import { WeekGrid, type TimetableMove } from "./WeekGrid"
import { TimetableHistory, type TimetableHistoryCommand } from "./timetableHistory"
import { CATEGORY_LABELS, WEEKDAY_LONG_LABELS, addDays, addMonths, formatDate, formatDayLabel, formatMonth, formatWeekRange, getMonthGridDates, getWeekDates, getWeekStart, todayInVN, weekdayOf } from "./timetableUtils"

interface TimetablePageProps {
  projects: ApiProject[]
  searchQuery: string
  createRequestId: number
}

type FormState = {
  entry: TimetableEntry | null
  duplicate: boolean
  defaults?: Partial<TimetableEntryPayload>
}

type Notice = { kind: "success" | "error"; message: string; undoable?: boolean }

type PendingReschedule = {
  move: TimetableMove
  entry: TimetableEntry
  resolve: () => void
}

const errorMessage = (failure: unknown) => failure instanceof Error ? failure.message : "Không thể cập nhật lịch."

const payloadFromEntry = (entry: TimetableEntry): TimetableEntryPayload => ({
  title: entry.title,
  category: entry.category,
  recurrence: entry.recurrence,
  weekdays: [...entry.weekdays],
  start_date: entry.start_date,
  end_date: entry.end_date,
  start_time: entry.start_time,
  end_time: entry.end_time,
  location: entry.location,
  online_url: entry.online_url,
  instructor: entry.instructor,
  semester: entry.semester,
  notes: entry.notes,
  color: entry.color,
  project_id: entry.project_id,
})

const exceptionPayload = (exception: TimetableException): TimetableExceptionPayload => ({
  kind: exception.kind,
  start_time: exception.start_time,
  end_time: exception.end_time,
  location: exception.location,
  note: exception.note,
})

const restoreException = (entryId: string, date: string, exception: TimetableException | TimetableExceptionPayload | null) => exception
  ? api.setTimetableException(entryId, date, "occurrence_date" in exception ? exceptionPayload(exception) : exception)
  : api.deleteTimetableException(entryId, date)

const isEditableTarget = (target: EventTarget | null) => target instanceof HTMLElement
  && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))

const selectClassName = "h-9 max-w-full rounded-full border border-border bg-card px-3 text-xs text-foreground"

export const TimetablePage: React.FC<TimetablePageProps> = ({ projects, searchQuery, createRequestId }) => {
  const [anchorDate, setAnchorDate] = useState(todayInVN)
  const [view, setView] = useState<"day" | "week" | "month" | "list">("week")
  const weekStart = useMemo(() => getWeekStart(anchorDate), [anchorDate])
  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart])
  const monthDates = useMemo(() => getMonthGridDates(anchorDate), [anchorDate])
  const rangeStart = view === "month" ? monthDates[0] : weekStart
  const rangeEnd = view === "month" ? monthDates[41] : addDays(weekStart, 6)
  const [entries, setEntries] = useState<TimetableEntry[]>([])
  const [occurrenceState, setOccurrenceState] = useState<{ start: string; end: string; items: TimetableOccurrence[] }>({ start: "", end: "", items: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [semester, setSemester] = useState("")
  const [category, setCategory] = useState<TimetableCategory | "">("")
  const [form, setForm] = useState<FormState | null>(null)
  const [detail, setDetail] = useState<{ entry: TimetableEntry; date?: string } | null>(null)
  const [reschedule, setReschedule] = useState<PendingReschedule | null>(null)
  const [gridBusy, setGridBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [, setHistoryVersion] = useState(0)
  const handledCreateRequest = useRef(createRequestId)
  const [history] = useState(() => new TimetableHistory())
  const latestLoad = useRef({ id: 0, start: "", end: "" })

  useEffect(() => {
    const controller = new AbortController()
    latestLoad.current = { id: latestLoad.current.id + 1, start: rangeStart, end: rangeEnd }
    setLoading(true)
    setError(null)
    Promise.all([
      api.getTimetableEntries({}, controller.signal),
      api.getTimetableOccurrences(rangeStart, rangeEnd, controller.signal),
    ]).then(([nextEntries, nextOccurrences]) => {
      setEntries(nextEntries)
      setOccurrenceState({ start: rangeStart, end: rangeEnd, items: nextOccurrences })
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Không thể tải thời khóa biểu.")
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [rangeEnd, rangeStart, reloadToken])

  // Reloads whatever range is on screen now; a response overtaken by a newer load is dropped.
  const refreshQuiet = useCallback(async () => {
    const { start, end } = latestLoad.current
    const id = ++latestLoad.current.id
    const [nextEntries, nextOccurrences] = await Promise.all([
      api.getTimetableEntries({}),
      api.getTimetableOccurrences(start, end),
    ])
    if (latestLoad.current.id !== id) return
    setEntries(nextEntries)
    setOccurrenceState({ start, end, items: nextOccurrences })
  }, [])

  const showNotice = useCallback((nextNotice: Notice) => setNotice(nextNotice), [])
  const bumpHistory = useCallback(() => setHistoryVersion((value) => value + 1), [])
  const clearHistory = useCallback(() => {
    history.clear()
    bumpHistory()
  }, [bumpHistory, history])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5_000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (createRequestId === handledCreateRequest.current) return
    handledCreateRequest.current = createRequestId
    setDetail(null)
    setForm({ entry: null, duplicate: false })
  }, [createRequestId])

  const semesters = useMemo(() => Array.from(new Set(entries.map((entry) => entry.semester).filter((value): value is string => Boolean(value)))).sort(), [entries])
  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("vi")
    return entries.filter((entry) => {
      if (semester && entry.semester !== semester) return false
      if (category && entry.category !== category) return false
      return !query || [entry.title, entry.location, entry.instructor].some((value) => value?.toLocaleLowerCase("vi").includes(query))
    })
  }, [category, entries, searchQuery, semester])
  const filteredEntryIds = useMemo(() => new Set(filteredEntries.map((entry) => entry.id)), [filteredEntries])
  const filteredOccurrences = useMemo(() => occurrenceState.start === rangeStart && occurrenceState.end === rangeEnd
    ? occurrenceState.items.filter((occurrence) => filteredEntryIds.has(occurrence.entry_id))
    : [], [filteredEntryIds, occurrenceState, rangeEnd, rangeStart])
  const entriesById = useMemo(() => Object.fromEntries(entries.map((entry) => [entry.id, entry])), [entries])

  const refresh = async () => {
    setDetail(null)
    setReloadToken((value) => value + 1)
  }

  const openOccurrence = (occurrence: TimetableOccurrence) => {
    const entry = entriesById[occurrence.entry_id]
    if (entry) setDetail({ entry, date: occurrence.date })
  }

  const updateEntryState = (...updatedEntries: TimetableEntry[]) => {
    setEntries((current) => {
      const updates = new Map(updatedEntries.map((entry) => [entry.id, entry]))
      return [...current.map((entry) => updates.get(entry.id) || entry), ...updatedEntries.filter((entry) => !current.some((item) => item.id === entry.id))]
    })
  }

  const updateMovedOccurrence = (move: TimetableMove, entry: TimetableEntry, status: TimetableOccurrence["status"], location: string | null, exceptionNote: string | null = null) => {
    updateEntryState(entry)
    setOccurrenceState((current) => ({
      ...current,
      items: current.items.map((item) => item.entry_id === move.occurrence.entry_id && item.date === move.occurrence.date ? {
        ...item,
        date: move.date,
        start_time: move.start_time,
        end_time: move.end_time,
        status,
        location,
        exception_note: exceptionNote,
      } : item),
    }))
  }

  const moveMessage = (move: TimetableMove, entry: TimetableEntry) => move.mode === "move"
    ? `Đã dời ${entry.title} sang ${WEEKDAY_LONG_LABELS[weekdayOf(move.date)]}, ${move.start_time}–${move.end_time}`
    : `Đã đổi giờ ${entry.title} thành ${move.start_time}–${move.end_time}`

  const recordMove = (command: TimetableHistoryCommand, message: string) => {
    history.record(command)
    bumpHistory()
    showNotice({ kind: "success", message, undoable: true })
    void refreshQuiet().catch((failure) => showNotice({ kind: "error", message: `Đã lưu nhưng không thể tải lại dữ liệu: ${errorMessage(failure)}` }))
  }

  const commitOnceMove = async (move: TimetableMove, entry: TimetableEntry) => {
    const before: Partial<TimetableEntryPayload> = { start_date: entry.start_date, start_time: entry.start_time, end_time: entry.end_time }
    const after: Partial<TimetableEntryPayload> = { start_date: move.date, start_time: move.start_time, end_time: move.end_time }
    const updated = await api.updateTimetableEntry(entry.id, after)
    updateMovedOccurrence(move, updated, "normal", move.occurrence.location)
    recordMove({
      label: `Dời ${entry.title}`,
      undo: async (context) => { await api.updateTimetableEntry(context.resolveId(entry.id), before) },
      redo: async (context) => { await api.updateTimetableEntry(context.resolveId(entry.id), after) },
    }, moveMessage(move, entry))
  }

  const commitSeriesMove = async (move: TimetableMove, entry: TimetableEntry) => {
    const oldWeekday = weekdayOf(move.occurrence.date)
    const newWeekday = weekdayOf(move.date)
    const before: Partial<TimetableEntryPayload> = { start_time: entry.start_time, end_time: entry.end_time, weekdays: [...entry.weekdays] }
    const weekdays = oldWeekday === newWeekday ? [...entry.weekdays] : entry.weekdays.map((day) => day === oldWeekday ? newWeekday : day).sort((a, b) => a - b)
    const after: Partial<TimetableEntryPayload> = { start_time: move.start_time, end_time: move.end_time, ...(oldWeekday === newWeekday ? {} : { weekdays }) }
    const updated = await api.updateTimetableEntry(entry.id, after)
    updateEntryState(updated)
    setOccurrenceState((current) => ({
      ...current,
      items: current.items.flatMap((item) => {
        if (item.entry_id !== entry.id || item.status !== "normal") return [item]
        const date = oldWeekday !== newWeekday && weekdayOf(item.date) === oldWeekday ? addDays(item.date, newWeekday - oldWeekday) : item.date
        if (date < current.start || date > current.end) return []
        return [{ ...item, date, start_time: move.start_time, end_time: move.end_time }]
      }),
    }))
    recordMove({
      label: `Dời mọi tuần của ${entry.title}`,
      undo: async (context) => { await api.updateTimetableEntry(context.resolveId(entry.id), before) },
      redo: async (context) => { await api.updateTimetableEntry(context.resolveId(entry.id), after) },
    }, moveMessage(move, entry))
  }

  const commitOccurrenceMove = async (move: TimetableMove, entry: TimetableEntry) => {
    const previous = entry.exceptions.find((item) => item.occurrence_date === move.occurrence.date) || null
    if (move.date !== move.occurrence.date) {
      const payload: TimetableEntryPayload = {
        ...payloadFromEntry(entry),
        recurrence: "once",
        weekdays: [],
        start_date: move.date,
        end_date: null,
        start_time: move.start_time,
        end_time: move.end_time,
        location: move.occurrence.location,
      }
      const cancelled: TimetableExceptionPayload = { kind: "cancelled", note: `Chuyển sang ${formatDate(move.date)}` }
      const created = await api.createTimetableEntry(payload)
      let updatedSource: TimetableEntry
      try {
        updatedSource = await api.setTimetableException(entry.id, move.occurrence.date, cancelled)
      } catch (failure) {
        await api.deleteTimetableEntry(created.id)
        throw failure
      }
      updateEntryState(updatedSource, created)
      setOccurrenceState((current) => ({
        ...current,
        items: [
          ...current.items.map((item) => item.entry_id === entry.id && item.date === move.occurrence.date ? { ...item, status: "cancelled" as const, exception_note: cancelled.note || null } : item),
          { entry_id: created.id, date: move.date, start_time: move.start_time, end_time: move.end_time, location: move.occurrence.location, status: "normal", exception_note: null, conflict_entry_ids: [] },
        ],
      }))
      recordMove({
        label: `Dời buổi ${entry.title}`,
        undo: async (context) => {
          await restoreException(context.resolveId(entry.id), move.occurrence.date, previous)
          await api.deleteTimetableEntry(context.resolveId(created.id))
        },
        redo: async (context) => {
          const recreated = await api.createTimetableEntry(payload)
          try {
            await api.setTimetableException(context.resolveId(entry.id), move.occurrence.date, cancelled)
          } catch (failure) {
            await api.deleteTimetableEntry(recreated.id)
            throw failure
          }
          context.replaceId(created.id, recreated.id)
        },
      }, moveMessage(move, entry))
      return
    }

    const removeException = move.occurrence.status === "modified"
      && move.start_time === entry.start_time
      && move.end_time === entry.end_time
      && !previous?.location
      && !previous?.note
    const nextException: TimetableExceptionPayload | null = removeException ? null : {
      kind: "modified",
      start_time: move.start_time,
      end_time: move.end_time,
      ...(previous ? { location: previous.location, note: previous.note } : {}),
    }
    const updated = await restoreException(entry.id, move.occurrence.date, nextException)
    updateMovedOccurrence(move, updated, removeException ? "normal" : "modified", previous?.location ?? move.occurrence.location, previous?.note ?? null)
    recordMove({
      label: `Đổi buổi ${entry.title}`,
      undo: async (context) => { await restoreException(context.resolveId(entry.id), move.occurrence.date, previous) },
      redo: async (context) => { await restoreException(context.resolveId(entry.id), move.occurrence.date, nextException) },
    }, moveMessage(move, entry))
  }

  const recoverMoveFailure = async (failure: unknown) => {
    showNotice({ kind: "error", message: errorMessage(failure) })
    try { await refreshQuiet() } catch { /* Keep the original API error visible. */ }
  }

  const handleMove = async (move: TimetableMove) => {
    const entry = entriesById[move.occurrence.entry_id]
    if (!entry) return
    try {
      if (entry.recurrence === "once") await commitOnceMove(move, entry)
      else if (move.occurrence.status === "modified") await commitOccurrenceMove(move, entry)
      else await new Promise<void>((resolve) => setReschedule({ move, entry, resolve }))
    } catch (failure) {
      await recoverMoveFailure(failure)
    }
  }

  const allWeeksReason = useMemo(() => {
    if (!reschedule) return null
    const oldWeekday = weekdayOf(reschedule.move.occurrence.date)
    const newWeekday = weekdayOf(reschedule.move.date)
    if (oldWeekday !== newWeekday && reschedule.entry.weekdays.includes(newWeekday)) return `${WEEKDAY_LONG_LABELS[newWeekday]} đã có trong lịch này.`
    if (reschedule.entry.start_date && reschedule.move.date < reschedule.entry.start_date) return `Ngày mới trước ${formatDate(reschedule.entry.start_date)}.`
    if (reschedule.entry.end_date && reschedule.move.date > reschedule.entry.end_date) return `Ngày mới sau ${formatDate(reschedule.entry.end_date)}.`
    return null
  }, [reschedule])

  const cancelReschedule = () => {
    reschedule?.resolve()
    setReschedule(null)
  }

  const chooseReschedule = async (scope: RescheduleScope) => {
    const pending = reschedule
    if (!pending) return
    try {
      if (scope === "series") await commitSeriesMove(pending.move, pending.entry)
      else await commitOccurrenceMove(pending.move, pending.entry)
    } catch (failure) {
      await recoverMoveFailure(failure)
    } finally {
      pending.resolve()
      setReschedule(null)
    }
  }

  const performHistory = useCallback(async (direction: "undo" | "redo") => {
    const label = direction === "undo" ? history.undoLabel : history.redoLabel
    try {
      const changed = direction === "undo" ? await history.undo() : await history.redo()
      if (!changed) return false
      bumpHistory()
      showNotice({ kind: "success", message: `${direction === "undo" ? "Đã hoàn tác" : "Đã làm lại"}: ${label}` })
      try { await refreshQuiet() } catch (failure) { showNotice({ kind: "error", message: `Đã cập nhật nhưng không thể tải lại dữ liệu: ${errorMessage(failure)}` }) }
      return true
    } catch (failure) {
      bumpHistory()
      showNotice({ kind: "error", message: errorMessage(failure) })
      try { await refreshQuiet() } catch { /* Keep the command error visible. */ }
      return false
    }
  }, [bumpHistory, history, refreshQuiet, showNotice])

  const dialogOpen = Boolean(form || detail || reschedule)

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isEditableTarget(event.target) || dialogOpen || gridBusy || history.isRunning) return
      const key = event.key.toLowerCase()
      const direction = key === "y" || (key === "z" && event.shiftKey) ? "redo" : key === "z" ? "undo" : null
      if (!direction || (direction === "undo" ? !history.canUndo : !history.canRedo)) return
      event.preventDefault()
      void performHistory(direction)
    }
    window.addEventListener("keydown", handleShortcut)
    return () => window.removeEventListener("keydown", handleShortcut)
  }, [dialogOpen, gridBusy, history, performHistory])

  const periodLabel = view === "day" ? "Ngày" : view === "month" ? "Tháng" : "Tuần"
  const rangeLabel = view === "day" ? formatDayLabel(anchorDate) : view === "month" ? formatMonth(anchorDate) : formatWeekRange(weekStart)
  const moveAnchor = (direction: -1 | 1) => setAnchorDate((date) => view === "day"
    ? addDays(date, direction)
    : view === "month" ? addMonths(date, direction) : addDays(date, direction * 7))
  const openDay = (date: string) => {
    setAnchorDate(date)
    setView("day")
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background/80">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card/70 px-3 py-2">
        <div className="flex items-center rounded-full border border-border bg-card p-0.5">
          <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => moveAnchor(-1)} aria-label={`${periodLabel} trước`}><ChevronLeft className="h-4 w-4" /></button>
          <strong className="px-1 text-center text-xs font-semibold tabular-nums sm:min-w-[150px] sm:text-sm">{rangeLabel}</strong>
          <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => moveAnchor(1)} aria-label={`${periodLabel} sau`}><ChevronRight className="h-4 w-4" /></button>
        </div>
        <Button size="sm" variant="outline" className="h-9 rounded-full px-4" onClick={() => setAnchorDate(todayInVN())}>Hôm nay</Button>
        {(view === "day" || view === "week") && (
          <div className="hidden items-center rounded-full border border-border bg-card p-0.5 md:flex">
            <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40" aria-label="Hoàn tác" title="Hoàn tác (Ctrl/Cmd+Z)" disabled={gridBusy || dialogOpen || history.isRunning || !history.canUndo} onClick={() => void performHistory("undo")}><Undo2 className="h-4 w-4" /></button>
            <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40" aria-label="Làm lại" title="Làm lại (Ctrl/Cmd+Y hoặc Ctrl/Cmd+Shift+Z)" disabled={gridBusy || dialogOpen || history.isRunning || !history.canRedo} onClick={() => void performHistory("redo")}><Redo2 className="h-4 w-4" /></button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="timetable-semester">Học kỳ</label>
          <select id="timetable-semester" className={selectClassName} value={semester} onChange={(event) => setSemester(event.target.value)}>
            <option value="">Mọi học kỳ</option>
            {semesters.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <label className="sr-only" htmlFor="timetable-category">Loại lịch</label>
          <select id="timetable-category" className={selectClassName} value={category} onChange={(event) => setCategory(event.target.value as TimetableCategory | "")}>
            <option value="">Mọi loại</option>
            {(Object.entries(CATEGORY_LABELS) as [TimetableCategory, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <div className="flex rounded-full border border-border bg-card p-0.5 text-xs">
            {([["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["list", "Danh sách"]] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={view === value} className={`rounded-full px-3 py-1.5 font-medium transition-colors ${view === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`} onClick={() => setView(value)}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <div role="alert" className="m-auto flex max-w-md flex-col items-center gap-3 p-6 text-center text-sm text-red-600 dark:text-red-400">
          <p>{error}</p><Button variant="outline" onClick={() => setReloadToken((value) => value + 1)}><RefreshCw className="mr-2 h-4 w-4" />Thử lại</Button>
        </div>
      ) : loading ? (
        <div className="m-auto flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Đang tải thời khóa biểu...</div>
      ) : view === "list" ? (
        <EntryListView entries={filteredEntries} onSelect={(entry) => setDetail({ entry })} />
      ) : view === "month" ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <MonthGrid
            dates={monthDates}
            monthDate={anchorDate}
            entriesById={entriesById}
            occurrences={filteredOccurrences}
            onSelectDate={openDay}
            onSelectOccurrence={openOccurrence}
            onCreate={(date) => setForm({ entry: null, duplicate: false, defaults: { recurrence: "weekly", weekdays: [weekdayOf(date)], start_time: "09:00", end_time: "10:30" } })}
          />
        </div>
      ) : view === "day" ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <WeekGrid
            dates={[anchorDate]}
            entriesById={entriesById}
            occurrences={filteredOccurrences}
            onSelectOccurrence={openOccurrence}
            onCreate={(defaults) => setForm({ entry: null, duplicate: false, defaults })}
            onMove={handleMove}
            onInteractionChange={setGridBusy}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-hidden">
          <WeekGrid
            dates={weekDates}
            entriesById={entriesById}
            occurrences={filteredOccurrences}
            onSelectOccurrence={openOccurrence}
            onCreate={(defaults) => setForm({ entry: null, duplicate: false, defaults })}
            onMove={handleMove}
            onInteractionChange={setGridBusy}
          />
          <MobileDayView weekStart={weekStart} entriesById={entriesById} occurrences={filteredOccurrences} selectedDate={anchorDate} onSelectDate={setAnchorDate} onSelectOccurrence={openOccurrence} />
        </div>
      )}

      {(view === "day" || view === "week") && notice && (
        <div className="shrink-0 px-3 pb-2">
          <div role={notice.kind === "error" ? "alert" : "status"} className={`flex min-h-9 items-center gap-3 rounded-lg border px-3 py-2 text-xs ${notice.kind === "error" ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300" : "border-border bg-card text-foreground"}`}>
            <span className="min-w-0 flex-1">{notice.message}</span>
            {notice.undoable && history.canUndo && <button type="button" className="shrink-0 rounded font-semibold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => void performHistory("undo")}>Hoàn tác</button>}
          </div>
        </div>
      )}

      {reschedule && (
        <RescheduleDialog
          entry={reschedule.entry}
          occurrence={reschedule.move.occurrence}
          date={reschedule.move.date}
          startTime={reschedule.move.start_time}
          endTime={reschedule.move.end_time}
          allWeeksReason={allWeeksReason}
          onChoose={chooseReschedule}
          onCancel={cancelReschedule}
        />
      )}

      <EntryFormDialog
        open={Boolean(form)}
        entry={form?.entry || null}
        duplicate={form?.duplicate || false}
        defaults={form?.defaults}
        projects={projects}
        onClose={() => setForm(null)}
        onSaved={async () => { if (form?.entry && !form.duplicate) clearHistory(); await refresh() }}
      />
      <EntryDetailDialog
        open={Boolean(detail)}
        entry={detail?.entry || null}
        occurrenceDate={detail?.date}
        onClose={() => setDetail(null)}
        onEdit={(entry) => { setDetail(null); setForm({ entry, duplicate: false }) }}
        onDuplicate={(entry) => { setDetail(null); setForm({ entry, duplicate: true }) }}
        onChanged={async () => { clearHistory(); await refresh() }}
      />
    </section>
  )
}
