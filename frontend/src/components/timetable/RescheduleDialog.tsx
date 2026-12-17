import React, { useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog"
import type { TimetableEntry, TimetableOccurrence } from "@/services/api"
import { WEEKDAY_LONG_LABELS, formatDate, weekdayOf } from "./timetableUtils"

export type RescheduleScope = "occurrence" | "series"

interface RescheduleDialogProps {
  entry: TimetableEntry
  occurrence: TimetableOccurrence
  date: string
  startTime: string
  endTime: string
  allWeeksReason: string | null
  onChoose: (scope: RescheduleScope) => Promise<void>
  onCancel: () => void
}

const dateTimeLabel = (date: string, startTime: string, endTime: string) => `${WEEKDAY_LONG_LABELS[weekdayOf(date)]}, ${formatDate(date)} · ${startTime}–${endTime}`

export const RescheduleDialog: React.FC<RescheduleDialogProps> = ({ entry, occurrence, date, startTime, endTime, allWeeksReason, onChoose, onCancel }) => {
  const [pending, setPending] = useState<RescheduleScope | null>(null)

  const choose = async (scope: RescheduleScope) => {
    setPending(scope)
    await onChoose(scope)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onCancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Dời “{entry.title}”</DialogTitle>
          <DialogDescription>Chọn phạm vi áp dụng cho lịch lặp hàng tuần.</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-[4rem_1fr]">
          <dt className="text-muted-foreground">Từ</dt><dd className="font-medium">{dateTimeLabel(occurrence.date, occurrence.start_time, occurrence.end_time)}</dd>
          <dt className="text-muted-foreground">Đến</dt><dd className="font-medium">{dateTimeLabel(date, startTime, endTime)}</dd>
        </dl>
        {entry.weekdays.length > 1 && <p className="text-xs text-muted-foreground">“Mọi tuần” đổi giờ cho: {entry.weekdays.map((day) => WEEKDAY_LONG_LABELS[day]).join(", ")}.</p>}
        {allWeeksReason && <p role="note" className="rounded-md border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">Không thể áp dụng mọi tuần: {allWeeksReason}</p>}
        <DialogFooter className="flex-wrap gap-2 sm:space-x-0">
          <Button variant="outline" onClick={onCancel} disabled={Boolean(pending)}>Huỷ</Button>
          <Button variant="outline" onClick={() => void choose("occurrence")} disabled={Boolean(pending)}>{pending === "occurrence" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Chỉ buổi này</Button>
          <Button onClick={() => void choose("series")} disabled={Boolean(pending) || Boolean(allWeeksReason)}>{pending === "series" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Mọi tuần</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
