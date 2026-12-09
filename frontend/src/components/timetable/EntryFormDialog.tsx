import React, { useEffect, useId, useState } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog"
import {
  api,
  type ApiProject,
  type TimetableCategory,
  type TimetableColor,
  type TimetableConflict,
  type TimetableEntry,
  type TimetableEntryPayload,
  type TimetableRecurrence,
} from "@/services/api"
import { CATEGORY_LABELS, COLOR_LABELS, WEEKDAY_LONG_LABELS } from "./timetableUtils"

interface EntryFormDialogProps {
  open: boolean
  entry: TimetableEntry | null
  duplicate: boolean
  defaults?: Partial<TimetableEntryPayload>
  projects: ApiProject[]
  onClose: () => void
  onSaved: () => Promise<void>
}

const inputClassName = "h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
const quickTimes = [["07:00", "09:00"], ["09:00", "11:00"], ["13:00", "15:00"], ["15:00", "17:00"], ["18:00", "20:00"]]
const colors: TimetableColor[] = ["blue", "green", "amber", "red", "violet", "pink", "teal", "slate"]
const colorDots: Record<TimetableColor, string> = {
  blue: "bg-blue-500", green: "bg-green-500", amber: "bg-amber-500", red: "bg-red-500",
  violet: "bg-violet-500", pink: "bg-pink-500", teal: "bg-teal-500", slate: "bg-slate-500",
}

const emptyPayload: TimetableEntryPayload = {
  title: "",
  category: "class",
  recurrence: "weekly",
  weekdays: [],
  start_date: null,
  end_date: null,
  start_time: "07:00",
  end_time: "08:30",
  location: null,
  online_url: null,
  instructor: null,
  semester: null,
  notes: null,
  color: "blue",
  project_id: null,
}

function payloadFromEntry(entry: TimetableEntry): TimetableEntryPayload {
  const { title, category, recurrence, weekdays, start_date, end_date, start_time, end_time, location, online_url, instructor, semester, notes, color, project_id } = entry
  return { title, category, recurrence, weekdays, start_date, end_date, start_time, end_time, location, online_url, instructor, semester, notes, color, project_id }
}

function normalized(payload: TimetableEntryPayload): TimetableEntryPayload {
  const clean = (value: string | null) => value?.trim() || null
  return {
    ...payload,
    title: payload.title.trim(),
    weekdays: payload.recurrence === "weekly" ? [...new Set(payload.weekdays)].sort() : [],
    start_date: clean(payload.start_date),
    end_date: payload.recurrence === "weekly" ? clean(payload.end_date) : null,
    location: clean(payload.location),
    online_url: clean(payload.online_url),
    instructor: clean(payload.instructor),
    semester: clean(payload.semester),
    notes: clean(payload.notes),
    project_id: clean(payload.project_id),
  }
}

function validate(payload: TimetableEntryPayload): string | null {
  if (!payload.title) return "Vui lòng nhập tên lịch."
  if (payload.title.length > 200) return "Tên lịch tối đa 200 ký tự."
  if (payload.recurrence === "weekly" && payload.weekdays.length === 0) return "Vui lòng chọn ít nhất một thứ."
  if (payload.recurrence === "once" && !payload.start_date) return "Vui lòng chọn ngày diễn ra."
  if (payload.end_time <= payload.start_time) return "Giờ kết thúc phải sau giờ bắt đầu."
  if (payload.end_date && payload.start_date && payload.end_date < payload.start_date) return "Ngày kết thúc phải từ ngày bắt đầu trở đi."
  if ((payload.location?.length || 0) > 200 || (payload.instructor?.length || 0) > 200) return "Phòng và giảng viên tối đa 200 ký tự."
  if ((payload.semester?.length || 0) > 100) return "Học kỳ tối đa 100 ký tự."
  if ((payload.notes?.length || 0) > 5000) return "Ghi chú tối đa 5000 ký tự."
  if (payload.online_url) {
    if (payload.online_url.length > 1000 || /\s/.test(payload.online_url)) return "Liên kết online không hợp lệ."
    try {
      const url = new URL(payload.online_url)
      if (!["http:", "https:"].includes(url.protocol) || !url.host) return "Liên kết online phải dùng http:// hoặc https://."
    } catch {
      return "Liên kết online không hợp lệ."
    }
  }
  return null
}

export const EntryFormDialog: React.FC<EntryFormDialogProps> = ({ open, entry, duplicate, defaults, projects, onClose, onSaved }) => {
  const formId = useId()
  const [draft, setDraft] = useState<TimetableEntryPayload>(emptyPayload)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<TimetableConflict[]>([])
  const [checkingConflicts, setCheckingConflicts] = useState(false)

  useEffect(() => {
    if (!open) return
    const source = entry ? payloadFromEntry(entry) : emptyPayload
    setDraft({ ...source, ...defaults, title: duplicate && entry ? `${entry.title} (bản sao)` : source.title })
    setError(null)
    setConflicts([])
  }, [defaults, duplicate, entry, open])

  useEffect(() => {
    if (!open) return
    const payload = normalized(draft)
    if (validate(payload)) {
      setConflicts([])
      setCheckingConflicts(false)
      return
    }
    let active = true
    setCheckingConflicts(true)
    const timer = window.setTimeout(() => {
      api.checkTimetableConflicts({ ...payload, ...(!duplicate && entry ? { exclude_entry_id: entry.id } : {}) })
        .then((result) => { if (active) setConflicts(result.conflicts) })
        .catch(() => { if (active) setConflicts([]) })
        .finally(() => { if (active) setCheckingConflicts(false) })
    }, 400)
    return () => { active = false; window.clearTimeout(timer) }
  }, [draft, duplicate, entry, open])

  const update = <K extends keyof TimetableEntryPayload>(key: K, value: TimetableEntryPayload[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const toggleWeekday = (weekday: number) => update("weekdays", draft.weekdays.includes(weekday) ? draft.weekdays.filter((value) => value !== weekday) : [...draft.weekdays, weekday].sort())

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const payload = normalized(draft)
    const validationError = validate(payload)
    if (validationError) { setError(validationError); return }
    setPending(true)
    setError(null)
    try {
      if (entry && !duplicate) await api.updateTimetableEntry(entry.id, payload)
      else await api.createTimetableEntry(payload)
      await onSaved()
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu lịch.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !pending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{duplicate ? "Nhân bản lịch" : entry ? "Sửa lịch" : "Thêm lịch"}</DialogTitle>
          <DialogDescription>Nhập lịch một lần hoặc lịch lặp hàng tuần. Cảnh báo trùng không ngăn bạn lưu.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">{error}</div>}
          {conflicts.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-50 p-3 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">
              <p className="flex items-center gap-1 font-semibold"><AlertTriangle className="h-4 w-4" />Lịch này trùng với:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{conflicts.map((conflict, index) => <li key={`${conflict.entry_id}-${index}`}>{conflict.title} • {conflict.date || (conflict.weekday != null ? WEEKDAY_LONG_LABELS[conflict.weekday] : "")}, {conflict.start_time}–{conflict.end_time}</li>)}</ul>
            </div>
          )}

          <label className="block space-y-1 text-xs font-medium">Tên lịch *
            <input className={inputClassName} value={draft.title} onChange={(event) => update("title", event.target.value)} maxLength={200} disabled={pending} autoFocus />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">Loại
              <select className={inputClassName} value={draft.category} onChange={(event) => update("category", event.target.value as TimetableCategory)} disabled={pending}>
                {(Object.entries(CATEGORY_LABELS) as [TimetableCategory, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">Kiểu lịch
              <select className={inputClassName} value={draft.recurrence} onChange={(event) => update("recurrence", event.target.value as TimetableRecurrence)} disabled={pending}>
                <option value="weekly">Lặp hàng tuần</option><option value="once">Một lần</option>
              </select>
            </label>
          </div>

          {draft.recurrence === "weekly" && (
            <fieldset><legend className="mb-1 text-xs font-medium">Thứ trong tuần *</legend>
              <div className="grid grid-cols-7 gap-1">{WEEKDAY_LONG_LABELS.map((label, weekday) => <button key={label} type="button" onClick={() => toggleWeekday(weekday)} disabled={pending} className={`rounded-md border px-1 py-2 text-[10px] sm:text-xs ${draft.weekdays.includes(weekday) ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}>{label}</button>)}</div>
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">{draft.recurrence === "once" ? "Ngày diễn ra *" : "Bắt đầu hiệu lực"}
              <input type="date" className={inputClassName} value={draft.start_date || ""} onChange={(event) => update("start_date", event.target.value || null)} disabled={pending} />
            </label>
            {draft.recurrence === "weekly" && <label className="space-y-1 text-xs font-medium">Kết thúc hiệu lực
              <input type="date" className={inputClassName} value={draft.end_date || ""} min={draft.start_date || undefined} onChange={(event) => update("end_date", event.target.value || null)} disabled={pending} />
            </label>}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">Giờ bắt đầu *<input type="time" className={inputClassName} value={draft.start_time} onChange={(event) => update("start_time", event.target.value)} disabled={pending} /></label>
            <label className="space-y-1 text-xs font-medium">Giờ kết thúc *<input type="time" className={inputClassName} value={draft.end_time} onChange={(event) => update("end_time", event.target.value)} disabled={pending} /></label>
          </div>
          <div className="flex flex-wrap gap-1">{quickTimes.map(([start, end]) => <button key={start} type="button" onClick={() => setDraft((current) => ({ ...current, start_time: start, end_time: end }))} className="rounded border border-border px-2 py-1 text-[10px] hover:bg-muted" disabled={pending}>{start}–{end}</button>)}</div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">Phòng / địa điểm<input className={inputClassName} value={draft.location || ""} onChange={(event) => update("location", event.target.value)} maxLength={200} disabled={pending} /></label>
            <label className="space-y-1 text-xs font-medium">Giảng viên / người phụ trách<input className={inputClassName} value={draft.instructor || ""} onChange={(event) => update("instructor", event.target.value)} maxLength={200} disabled={pending} /></label>
            <label className="space-y-1 text-xs font-medium">Học kỳ<input className={inputClassName} value={draft.semester || ""} onChange={(event) => update("semester", event.target.value)} maxLength={100} disabled={pending} /></label>
            <label className="space-y-1 text-xs font-medium">Liên kết online<input type="url" className={inputClassName} value={draft.online_url || ""} onChange={(event) => update("online_url", event.target.value)} maxLength={1000} placeholder="https://..." disabled={pending} /></label>
            <label className="space-y-1 text-xs font-medium sm:col-span-2">Dự án liên kết
              <select className={inputClassName} value={draft.project_id || ""} onChange={(event) => update("project_id", event.target.value || null)} disabled={pending}>
                <option value="">Không liên kết dự án</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name} ({project.key})</option>)}
              </select>
            </label>
          </div>

          <fieldset><legend className="mb-1 text-xs font-medium">Màu</legend>
            <div className="flex flex-wrap gap-2">{colors.map((color) => <button key={color} type="button" title={COLOR_LABELS[color]} aria-label={COLOR_LABELS[color]} aria-pressed={draft.color === color} onClick={() => update("color", color)} disabled={pending} className={`flex h-8 w-8 items-center justify-center rounded-full border-2 ${draft.color === color ? "border-foreground" : "border-transparent"}`}><span className={`h-5 w-5 rounded-full ${colorDots[color]}`} /></button>)}</div>
          </fieldset>
          <label className="block space-y-1 text-xs font-medium">Ghi chú
            <textarea className="min-h-24 w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring disabled:opacity-50" value={draft.notes || ""} onChange={(event) => update("notes", event.target.value)} maxLength={5000} disabled={pending} />
          </label>
          {checkingConflicts && <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Đang kiểm tra lịch trùng...</p>}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Huỷ</Button>
          <Button type="submit" form={formId} disabled={pending}>{pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{entry && !duplicate ? "Lưu thay đổi" : "Lưu lịch"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
