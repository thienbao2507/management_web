import React, { useEffect, useMemo, useState } from "react"
import { AlertTriangle } from "lucide-react"
import type { TimetableEntry, TimetableEntryPayload, TimetableOccurrence } from "@/services/api"
import {
  COLOR_CLASSES,
  WEEKDAY_LABELS,
  formatShortDate,
  getDisplayHourRange,
  getWeekDates,
  layoutDayColumns,
  minutesToTime,
  nowMinutesInVN,
  timeToMinutes,
  todayInVN,
} from "./timetableUtils"

interface WeekGridProps {
  weekStart: string
  entriesById: Record<string, TimetableEntry>
  occurrences: TimetableOccurrence[]
  onSelectOccurrence: (occurrence: TimetableOccurrence) => void
  onCreate: (defaults: Partial<TimetableEntryPayload>) => void
}

const HOUR_HEIGHT = 72

export const WeekGrid: React.FC<WeekGridProps> = ({ weekStart, entriesById, occurrences, onSelectOccurrence, onCreate }) => {
  const dates = useMemo(() => getWeekDates(weekStart), [weekStart])
  const today = todayInVN()
  const { startHour, endHour } = useMemo(() => getDisplayHourRange(occurrences), [occurrences])
  const totalMinutes = (endHour - startHour) * 60
  const gridHeight = (endHour - startHour) * HOUR_HEIGHT
  const [nowMinutes, setNowMinutes] = useState(nowMinutesInVN)

  useEffect(() => {
    const update = () => setNowMinutes(nowMinutesInVN())
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const byDate = useMemo(() => Object.fromEntries(dates.map((date) => [
    date,
    layoutDayColumns(occurrences.filter((occurrence) => occurrence.date === date)),
  ])), [dates, occurrences])

  const createAt = (event: React.MouseEvent<HTMLDivElement>, weekday: number) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const clickedMinutes = startHour * 60 + ((event.clientY - rect.top) / rect.height) * totalMinutes
    const start = Math.max(0, Math.round(clickedMinutes / 30) * 30)
    onCreate({
      recurrence: "weekly",
      weekdays: [weekday],
      start_time: minutesToTime(start),
      end_time: minutesToTime(start + 90),
    })
  }

  return (
    <div className="hidden h-full min-w-0 flex-col overflow-hidden md:flex">
      <div className="grid shrink-0 grid-cols-[3.25rem_repeat(7,minmax(0,1fr))] border-b border-border bg-card text-center text-xs">
        <div className="border-r border-border" />
        {dates.map((date, index) => (
          <div key={date} className={`border-r border-border px-1 py-2 last:border-r-0 ${date === today ? "bg-primary/10 text-primary" : ""}`}>
            <div className="font-semibold">{WEEKDAY_LABELS[index]}</div>
            <div className="text-[11px] text-muted-foreground">{formatShortDate(date)}</div>
          </div>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex" style={{ height: gridHeight }}>
          <div className="relative w-[3.25rem] shrink-0 border-r border-border bg-card/60">
            {Array.from({ length: endHour - startHour + 1 }, (_, index) => (
              <span key={index} className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: index * HOUR_HEIGHT }}>
                {String(startHour + index).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-7">
            {dates.map((date, weekday) => (
              <div
                key={date}
                role="button"
                tabIndex={0}
                aria-label={`Thêm lịch ${WEEKDAY_LABELS[weekday]} ${formatShortDate(date)}`}
                className={`relative min-w-0 cursor-crosshair border-r border-border/70 last:border-r-0 ${date === today ? "bg-primary/[0.04]" : ""}`}
                style={{ backgroundImage: "linear-gradient(to bottom, hsl(var(--border) / .55) 1px, transparent 1px)", backgroundSize: `100% ${HOUR_HEIGHT}px` }}
                onClick={(event) => createAt(event, weekday)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onCreate({ recurrence: "weekly", weekdays: [weekday], start_time: "09:00", end_time: "10:30" })
                }}
              >
                {byDate[date].map((occurrence) => {
                  const entry = entriesById[occurrence.entry_id]
                  if (!entry) return null
                  const top = ((timeToMinutes(occurrence.start_time) - startHour * 60) / totalMinutes) * 100
                  const height = ((timeToMinutes(occurrence.end_time) - timeToMinutes(occurrence.start_time)) / totalMinutes) * 100
                  const left = (occurrence.column / occurrence.columnCount) * 100
                  const width = 100 / occurrence.columnCount
                  const cancelled = occurrence.status === "cancelled"
                  return (
                    <button
                      key={`${occurrence.entry_id}-${occurrence.date}`}
                      type="button"
                      onClick={(event) => { event.stopPropagation(); onSelectOccurrence(occurrence) }}
                      className={`absolute z-[1] overflow-hidden rounded-md border px-1.5 py-1 text-left text-[10px] shadow-sm transition hover:z-[2] hover:brightness-95 ${COLOR_CLASSES[entry.color]} ${cancelled ? "opacity-55 line-through" : ""}`}
                      style={{ top: `${top}%`, height: `${Math.max(height, 2.8)}%`, left: `calc(${left}% + 2px)`, width: `calc(${width}% - 4px)` }}
                      title={`${entry.title} • ${occurrence.start_time}–${occurrence.end_time}`}
                    >
                      <span className="flex items-start justify-between gap-1 font-semibold leading-tight"><span className="truncate">{entry.title}</span>{occurrence.hasConflict && <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-300" />}</span>
                      <span className="block truncate">{occurrence.start_time}–{occurrence.end_time}</span>
                      {occurrence.location && <span className="block truncate opacity-80">{occurrence.location}</span>}
                      {cancelled && <span className="font-bold no-underline">Nghỉ</span>}
                      {occurrence.status === "modified" && <span className="font-bold">Đổi lịch</span>}
                    </button>
                  )
                })}
                {date === today && nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60 && (
                  <div className="pointer-events-none absolute inset-x-0 z-[3] border-t-2 border-red-500" style={{ top: `${((nowMinutes - startHour * 60) / totalMinutes) * 100}%` }}>
                    <span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
