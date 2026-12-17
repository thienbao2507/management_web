import React, { useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { api, type ApiProject, type TimetableCategory, type TimetableEntry, type TimetableEntryPayload, type TimetableOccurrence } from "@/services/api"
import { EntryDetailDialog } from "./EntryDetailDialog"
import { EntryFormDialog } from "./EntryFormDialog"
import { EntryListView } from "./EntryListView"
import { MobileDayView } from "./MobileDayView"
import { MonthGrid } from "./MonthGrid"
import { WeekGrid } from "./WeekGrid"
import { CATEGORY_LABELS, addDays, addMonths, formatDayLabel, formatMonth, formatWeekRange, getMonthGridDates, getWeekDates, getWeekStart, todayInVN, weekdayOf } from "./timetableUtils"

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
  const handledCreateRequest = useRef(createRequestId)

  useEffect(() => {
    const controller = new AbortController()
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
          />
          <MobileDayView weekStart={weekStart} entriesById={entriesById} occurrences={filteredOccurrences} selectedDate={anchorDate} onSelectDate={setAnchorDate} onSelectOccurrence={openOccurrence} />
        </div>
      )}

      <EntryFormDialog
        open={Boolean(form)}
        entry={form?.entry || null}
        duplicate={form?.duplicate || false}
        defaults={form?.defaults}
        projects={projects}
        onClose={() => setForm(null)}
        onSaved={refresh}
      />
      <EntryDetailDialog
        open={Boolean(detail)}
        entry={detail?.entry || null}
        occurrenceDate={detail?.date}
        onClose={() => setDetail(null)}
        onEdit={(entry) => { setDetail(null); setForm({ entry, duplicate: false }) }}
        onDuplicate={(entry) => { setDetail(null); setForm({ entry, duplicate: true }) }}
        onChanged={refresh}
      />
    </section>
  )
}
