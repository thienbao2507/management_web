import React, { useEffect, useState } from "react"
import { CalendarClock, Copy, ExternalLink, Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog"
import { api, type TimetableEntry } from "@/services/api"
import { CATEGORY_LABELS, WEEKDAY_LONG_LABELS, formatDate } from "./timetableUtils"

interface EntryDetailDialogProps {
  open: boolean
  entry: TimetableEntry | null
  occurrenceDate?: string
  onClose: () => void
  onEdit: (entry: TimetableEntry) => void
  onDuplicate: (entry: TimetableEntry) => void
  onChanged: () => Promise<void>
}

const inputClassName = "h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"

export const EntryDetailDialog: React.FC<EntryDetailDialogProps> = ({ open, entry, occurrenceDate, onClose, onEdit, onDuplicate, onChanged }) => {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showModify, setShowModify] = useState(false)
  const [startTime, setStartTime] = useState("")
  const [endTime, setEndTime] = useState("")
  const [location, setLocation] = useState("")
  const [note, setNote] = useState("")

  const exception = entry?.exceptions.find((item) => item.occurrence_date === occurrenceDate)

  useEffect(() => {
    if (!open || !entry) return
    setPending(false)
    setError(null)
    setConfirmDelete(false)
    setShowModify(false)
    setStartTime(exception?.start_time || entry.start_time)
    setEndTime(exception?.end_time || entry.end_time)
    setLocation(exception?.location ?? entry.location ?? "")
    setNote(exception?.note || "")
  }, [entry, exception?.end_time, exception?.location, exception?.note, exception?.start_time, open])

  if (!entry) return null

  const run = async (action: () => Promise<unknown>) => {
    setPending(true)
    setError(null)
    try {
      await action()
      await onChanged()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể cập nhật lịch.")
    } finally {
      setPending(false)
    }
  }

  const saveModified = () => {
    if (!occurrenceDate) return
    if (endTime <= startTime) { setError("Giờ kết thúc phải sau giờ bắt đầu."); return }
    void run(() => api.setTimetableException(entry.id, occurrenceDate, {
      kind: "modified",
      start_time: startTime,
      end_time: endTime,
      location: location.trim() || null,
      note: note.trim() || null,
    }))
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !pending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{entry.title}</DialogTitle>
          <DialogDescription>{CATEGORY_LABELS[entry.category]} • {entry.recurrence === "weekly" ? "Lặp hàng tuần" : "Lịch một lần"}</DialogDescription>
        </DialogHeader>
        {error && <div role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">{error}</div>}

        <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Thời gian</dt><dd className="font-medium">{entry.start_time}–{entry.end_time}</dd></div>
          <div><dt className="text-muted-foreground">Lịch</dt><dd className="font-medium">{entry.recurrence === "weekly" ? entry.weekdays.map((day) => WEEKDAY_LONG_LABELS[day]).join(", ") : entry.start_date ? formatDate(entry.start_date) : "—"}</dd></div>
          <div><dt className="text-muted-foreground">Hiệu lực</dt><dd>{entry.recurrence === "weekly" ? `${entry.start_date ? formatDate(entry.start_date) : "Không giới hạn"} – ${entry.end_date ? formatDate(entry.end_date) : "Không giới hạn"}` : "Một ngày"}</dd></div>
          <div><dt className="text-muted-foreground">Học kỳ</dt><dd>{entry.semester || "—"}</dd></div>
          <div><dt className="text-muted-foreground">Phòng / địa điểm</dt><dd>{entry.location || "—"}</dd></div>
          <div><dt className="text-muted-foreground">Giảng viên / phụ trách</dt><dd>{entry.instructor || "—"}</dd></div>
          <div><dt className="text-muted-foreground">Dự án</dt><dd>{entry.project_name || "Không liên kết"}</dd></div>
          <div><dt className="text-muted-foreground">Màu</dt><dd className="capitalize">{entry.color}</dd></div>
          {entry.online_url && <div className="sm:col-span-2"><dt className="text-muted-foreground">Liên kết online</dt><dd><a href={entry.online_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-2">Mở liên kết <ExternalLink className="h-3 w-3" /></a></dd></div>}
          {entry.notes && <div className="sm:col-span-2"><dt className="text-muted-foreground">Ghi chú</dt><dd className="mt-1 whitespace-pre-wrap rounded-md bg-muted/60 p-2">{entry.notes}</dd></div>}
        </dl>

        {entry.recurrence === "weekly" && occurrenceDate && (
          <section className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4" />Buổi ngày {formatDate(occurrenceDate)}</h3>
            {exception && <p className="text-xs text-muted-foreground">Đang áp dụng: {exception.kind === "cancelled" ? "Nghỉ buổi này" : "Đổi lịch"}{exception.note ? ` • ${exception.note}` : ""}</p>}
            <div className="flex flex-wrap gap-2">
              {exception?.kind !== "cancelled" && <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => api.setTimetableException(entry.id, occurrenceDate, { kind: "cancelled" }))}>Nghỉ buổi này</Button>}
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setShowModify((value) => !value)}>Đổi giờ-phòng buổi này</Button>
              {exception && <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => api.deleteTimetableException(entry.id, occurrenceDate))}><RotateCcw className="mr-1 h-3.5 w-3.5" />Khôi phục như lịch gốc</Button>}
            </div>
            {showModify && (
              <div className="grid gap-2 rounded-md border border-border bg-background p-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">Giờ bắt đầu<input type="time" className={inputClassName} value={startTime} onChange={(event) => setStartTime(event.target.value)} disabled={pending} /></label>
                <label className="space-y-1 text-xs">Giờ kết thúc<input type="time" className={inputClassName} value={endTime} onChange={(event) => setEndTime(event.target.value)} disabled={pending} /></label>
                <label className="space-y-1 text-xs sm:col-span-2">Phòng / địa điểm<input className={inputClassName} value={location} onChange={(event) => setLocation(event.target.value)} maxLength={200} disabled={pending} /></label>
                <label className="space-y-1 text-xs sm:col-span-2">Ghi chú ngoại lệ<input className={inputClassName} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} /></label>
                <div className="sm:col-span-2"><Button size="sm" onClick={saveModified} disabled={pending}>{pending && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}Lưu đổi lịch</Button></div>
              </div>
            )}
          </section>
        )}

        {confirmDelete ? (
          <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs">
            <p className="font-semibold">Xoá “{entry.title}” và mọi ngoại lệ?</p>
            <p className="mt-1 text-muted-foreground">Thao tác này không thể hoàn tác.</p>
            <div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setConfirmDelete(false)} disabled={pending}>Huỷ</Button><Button size="sm" variant="destructive" disabled={pending} onClick={() => void run(() => api.deleteTimetableEntry(entry.id))}>{pending && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}Xác nhận xoá</Button></div>
          </div>
        ) : (
          <DialogFooter className="flex-wrap sm:justify-between">
            <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)} disabled={pending}><Trash2 className="mr-1 h-3.5 w-3.5" />Xoá</Button>
            <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => onDuplicate(entry)} disabled={pending}><Copy className="mr-1 h-3.5 w-3.5" />Nhân bản</Button><Button size="sm" onClick={() => onEdit(entry)} disabled={pending}><Pencil className="mr-1 h-3.5 w-3.5" />Sửa</Button></div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
