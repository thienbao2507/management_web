import React, { useMemo } from "react"
import { AlertTriangle } from "lucide-react"
import type { TimetableEntry, TimetableOccurrence } from "@/services/api"
import {
  COLOR_BAR_CLASSES,
  COLOR_CLASSES,
  COLOR_TIME_CLASSES,
  WEEKDAY_LABELS,
  WEEKDAY_LONG_LABELS,
  formatDayLabel,
  todayInVN,
} from "./timetableUtils"

interface MonthGridProps {
  dates: string[]
  monthDate: string
  entriesById: Record<string, TimetableEntry>
  occurrences: TimetableOccurrence[]
  onSelectDate: (date: string) => void
  onSelectOccurrence: (occurrence: TimetableOccurrence) => void
  onCreate: (date: string) => void
}

const focusClassName = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"

export const MonthGrid: React.FC<MonthGridProps> = ({ dates, monthDate, entriesById, occurrences, onSelectDate, onSelectOccurrence, onCreate }) => {
  const today = todayInVN()
  const monthKey = monthDate.slice(0, 7)
  const occurrencesByDate = useMemo(() => Object.fromEntries(dates.map((date) => [
    date,
    occurrences
      .filter((occurrence) => occurrence.date === date)
      .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.end_time.localeCompare(b.end_time)),
  ])), [dates, occurrences])

  return (
    <div className="h-full min-w-0 p-3">
      <div className="h-full overflow-y-auto rounded-2xl border border-border bg-muted dark:bg-card">
        <div className="sticky top-0 z-20 grid grid-cols-7 border-b border-border bg-muted text-center dark:bg-card">
          {WEEKDAY_LABELS.map((label, index) => (
            <div key={label} className="min-w-0 py-2 text-xs font-medium text-muted-foreground">
              <span className="md:hidden">{label}</span>
              <span className="hidden md:inline">{WEEKDAY_LONG_LABELS[index]}</span>
            </div>
          ))}
        </div>
        <div className="grid min-h-[264px] grid-cols-7 auto-rows-[minmax(44px,1fr)] md:min-h-[42rem] md:auto-rows-[minmax(7rem,1fr)]">
          {dates.map((date) => {
            const dayOccurrences = occurrencesByDate[date]
            const visibleOccurrences = dayOccurrences.slice(0, 3)
            const outsideMonth = !date.startsWith(monthKey)
            const dayLabel = `${formatDayLabel(date)}, ${dayOccurrences.length} lịch`
            const dayNumberClassName = date === today
              ? "bg-foreground text-background"
              : outsideMonth ? "text-muted-foreground" : "text-foreground"

            return (
              <div key={date} className={`min-w-0 border-b border-r border-border/60 ${outsideMonth ? "bg-background/40" : "bg-card/50"}`}>
                <button
                  type="button"
                  aria-label={dayLabel}
                  onClick={() => onSelectDate(date)}
                  className={`flex min-h-11 w-full flex-col items-center justify-center gap-1 p-1 md:hidden ${focusClassName}`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${dayNumberClassName}`}>{Number(date.slice(8))}</span>
                  <span className="flex h-2 items-center justify-center gap-1" aria-hidden="true">
                    {visibleOccurrences.map((occurrence) => {
                      const entry = entriesById[occurrence.entry_id]
                      return entry ? <span key={`${occurrence.entry_id}-${occurrence.start_time}`} className={`h-1.5 w-1.5 rounded-full ${COLOR_BAR_CLASSES[entry.color]}`} /> : null
                    })}
                  </span>
                </button>

                <div className="relative hidden h-full min-h-28 p-1.5 md:block">
                  <button
                    type="button"
                    aria-label={`Thêm lịch ${formatDayLabel(date)}`}
                    onClick={() => onCreate(date)}
                    className={`absolute inset-0 w-full ${focusClassName}`}
                  />
                  <div className="pointer-events-none relative z-10">
                    <button
                      type="button"
                      aria-label={dayLabel}
                      onClick={() => onSelectDate(date)}
                      className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${dayNumberClassName} ${focusClassName}`}
                    >
                      {Number(date.slice(8))}
                    </button>
                    <div className="mt-1 space-y-1">
                      {visibleOccurrences.map((occurrence) => {
                        const entry = entriesById[occurrence.entry_id]
                        if (!entry) return null
                        const cancelled = occurrence.status === "cancelled"
                        return (
                          <button
                            key={`${occurrence.entry_id}-${occurrence.start_time}`}
                            type="button"
                            title={`${occurrence.start_time} ${entry.title}`}
                            onClick={() => onSelectOccurrence(occurrence)}
                            className={`pointer-events-auto flex w-full min-w-0 items-center gap-1 rounded-md px-1 py-0.5 text-left text-[11px] leading-4 text-foreground ${COLOR_CLASSES[entry.color]} ${cancelled ? "opacity-60 line-through" : ""} ${focusClassName}`}
                          >
                            <span aria-hidden="true" className={`h-4 w-0.5 shrink-0 rounded-full ${COLOR_BAR_CLASSES[entry.color]}`} />
                            <span className={`shrink-0 font-medium tabular-nums ${COLOR_TIME_CLASSES[entry.color]}`}>{occurrence.start_time}</span>
                            <span className="truncate font-semibold">{entry.title}</span>
                            {occurrence.conflict_entry_ids.length > 0 && <AlertTriangle className="ml-auto h-3 w-3 shrink-0 text-amber-600 dark:text-amber-300" aria-label="Trùng giờ" />}
                          </button>
                        )
                      })}
                      {dayOccurrences.length > 3 && (
                        <button type="button" onClick={() => onSelectDate(date)} className={`pointer-events-auto rounded px-1 text-[11px] font-medium text-muted-foreground hover:text-foreground ${focusClassName}`}>
                          +{dayOccurrences.length - 3} lịch nữa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
