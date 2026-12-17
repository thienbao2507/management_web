import React, { useMemo } from "react"
import { AlertTriangle, Video } from "lucide-react"
import type { TimetableEntry, TimetableOccurrence } from "@/services/api"
import { COLOR_BAR_CLASSES, COLOR_CLASSES, COLOR_TIME_CLASSES, WEEKDAY_LABELS, formatDate, getWeekDates, todayInVN } from "./timetableUtils"

interface MobileDayViewProps {
  weekStart: string
  entriesById: Record<string, TimetableEntry>
  occurrences: TimetableOccurrence[]
  selectedDate: string
  onSelectDate: (date: string) => void
  onSelectOccurrence: (occurrence: TimetableOccurrence) => void
}

export const MobileDayView: React.FC<MobileDayViewProps> = ({ weekStart, entriesById, occurrences, selectedDate, onSelectDate, onSelectOccurrence }) => {
  const dates = useMemo(() => getWeekDates(weekStart), [weekStart])
  const today = todayInVN()

  const dayOccurrences = occurrences.filter((occurrence) => occurrence.date === selectedDate)

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden md:hidden">
      <div className="grid shrink-0 grid-cols-7 gap-1 border-b border-border bg-card p-2">
        {dates.map((date, index) => (
          <button
            key={date}
            type="button"
            onClick={() => onSelectDate(date)}
            aria-label={`${WEEKDAY_LABELS[index]} ${formatDate(date)}`}
            aria-pressed={selectedDate === date}
            className="flex min-w-0 flex-col items-center gap-1 rounded-lg py-1 text-xs text-muted-foreground"
          >
            <span>{WEEKDAY_LABELS[index]}</span>
            <span className={`flex h-9 w-9 items-center justify-center rounded-full text-base font-semibold tabular-nums ${selectedDate === date ? "bg-foreground text-background" : date === today ? "text-foreground ring-1 ring-inset ring-foreground" : "text-foreground hover:bg-muted"}`}>{Number(date.slice(8))}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {dayOccurrences.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Ngày này chưa có lịch.</p>
        ) : (
          <div className="space-y-2">
            {dayOccurrences.map((occurrence) => {
              const entry = entriesById[occurrence.entry_id]
              if (!entry) return null
              const cancelled = occurrence.status === "cancelled"
              const details = [occurrence.location, entry.instructor].filter(Boolean).join(" · ")
              return (
                <button
                  key={`${occurrence.entry_id}-${occurrence.date}`}
                  type="button"
                  onClick={() => onSelectOccurrence(occurrence)}
                  className={`flex w-full gap-3 rounded-xl p-3 text-left text-foreground ${COLOR_CLASSES[entry.color]} ${cancelled ? "opacity-60" : ""}`}
                >
                  <span aria-hidden="true" className={`w-1 shrink-0 self-stretch rounded-full ${COLOR_BAR_CLASSES[entry.color]}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`flex items-center gap-1.5 text-xs font-medium tabular-nums ${COLOR_TIME_CLASSES[entry.color]}`}>
                      {entry.online_url && <Video className="h-3.5 w-3.5 shrink-0" aria-label="Có link online" />}
                      <span className={cancelled ? "line-through" : ""}>{occurrence.start_time}–{occurrence.end_time}</span>
                      {occurrence.conflict_entry_ids.length > 0 && <AlertTriangle className="ml-auto h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-label="Trùng giờ" />}
                    </span>
                    <span className={`mt-0.5 block break-words text-[15px] font-semibold leading-snug ${cancelled ? "line-through" : ""}`}>{entry.title}</span>
                    {details && <span className="mt-0.5 block break-words text-xs text-foreground/70">{details}</span>}
                    {cancelled && <span className="mt-1 block text-xs font-semibold">Nghỉ</span>}
                    {occurrence.status === "modified" && <span className="mt-1 block text-xs font-semibold">Đổi lịch</span>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
