import React, { useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { api, type ApiProject, type TimetableCategory, type TimetableEntry, type TimetableEntryPayload, type TimetableOccurrence } from "@/services/api"
import { EntryDetailDialog } from "./EntryDetailDialog"
import { EntryFormDialog } from "./EntryFormDialog"
import { EntryListView } from "./EntryListView"
import { MobileDayView } from "./MobileDayView"
import { WeekGrid } from "./WeekGrid"
import { CATEGORY_LABELS, addDays, formatWeekRange, getWeekStart, todayInVN } from "./timetableUtils"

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

const selectClassName = "h-8 max-w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"

export const TimetablePage: React.FC<TimetablePageProps> = ({ projects, searchQuery, createRequestId }) => {
  const [weekStart, setWeekStart] = useState(() => getWeekStart(todayInVN()))
  const [entries, setEntries] = useState<TimetableEntry[]>([])
  const [occurrences, setOccurrences] = useState<TimetableOccurrence[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [view, setView] = useState<"grid" | "list">("grid")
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
      api.getTimetableOccurrences(weekStart, addDays(weekStart, 6), controller.signal),
    ]).then(([nextEntries, nextOccurrences]) => {
      setEntries(nextEntries)
      setOccurrences(nextOccurrences)
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Không thể tải thời khóa biểu.")
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [reloadToken, weekStart])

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
  const filteredOccurrences = useMemo(() => occurrences.filter((occurrence) => filteredEntryIds.has(occurrence.entry_id)), [filteredEntryIds, occurrences])
  const entriesById = useMemo(() => Object.fromEntries(entries.map((entry) => [entry.id, entry])), [entries])

  const refresh = async () => {
    setDetail(null)
    setReloadToken((value) => value + 1)
  }

  const openOccurrence = (occurrence: TimetableOccurrence) => {
    const entry = entriesById[occurrence.entry_id]
    if (entry) setDetail({ entry, date: occurrence.date })
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background/80">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card/70 px-3 py-2">
        <div className="flex items-center gap-1">
          <Button size="sm" variant="outline" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Tuần trước"><ChevronLeft className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" onClick={() => setWeekStart(getWeekStart(todayInVN()))}>Hôm nay</Button>
          <Button size="sm" variant="outline" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Tuần sau"><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <strong className="min-w-[150px] text-xs sm:text-sm">{formatWeekRange(weekStart)}</strong>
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
          <div className="flex rounded-md border border-border p-0.5 text-xs">
            <button type="button" className={`rounded px-2 py-1 ${view === "grid" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`} onClick={() => setView("grid")}>Lưới tuần</button>
            <button type="button" className={`rounded px-2 py-1 ${view === "list" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`} onClick={() => setView("list")}>Danh sách</button>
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
      ) : (
        <div className="min-h-0 flex-1 overflow-hidden">
          <WeekGrid
            weekStart={weekStart}
            entriesById={entriesById}
            occurrences={filteredOccurrences}
            onSelectOccurrence={openOccurrence}
            onCreate={(defaults) => setForm({ entry: null, duplicate: false, defaults })}
          />
          <MobileDayView weekStart={weekStart} entriesById={entriesById} occurrences={filteredOccurrences} onSelectOccurrence={openOccurrence} />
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
