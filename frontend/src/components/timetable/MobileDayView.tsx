import React, { useEffect, useMemo, useState } from "react"
import { AlertTriangle, MapPin } from "lucide-react"
import type { TimetableEntry, TimetableOccurrence } from "@/services/api"
import { COLOR_CLASSES, WEEKDAY_LABELS, formatShortDate, getWeekDates, todayInVN } from "./timetableUtils"

interface MobileDayViewProps {
  weekStart: string
  entriesById: Record<string, TimetableEntry>
  occurrences: TimetableOccurrence[]
  onSelectOccurrence: (occurrence: TimetableOccurrence) => void
}

export const MobileDayView: React.FC<MobileDayViewProps> = ({ weekStart, entriesById, occurrences, onSelectOccurrence }) => {
  const dates = useMemo(() => getWeekDates(weekStart), [weekStart])
  const today = todayInVN()
  const [selectedDate, setSelectedDate] = useState(() => dates.includes(today) ? today : weekStart)

  useEffect(() => {
    setSelectedDate(dates.includes(today) ? today : weekStart)
  }, [dates, today, weekStart])

  const dayOccurrences = occurrences.filter((occurrence) => occurrence.date === selectedDate)

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden md:hidden">
      <div className="grid shrink-0 grid-cols-7 gap-1 border-b border-border bg-card p-2">
        {dates.map((date, index) => (
          <button
            key={date}
            type="button"
            onClick={() => setSelectedDate(date)}
            className={`min-w-0 rounded-md px-0.5 py-1.5 text-center text-[10px] ${selectedDate === date ? "bg-primary text-primary-foreground" : date === today ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}
          >
            <span className="block font-semibold">{WEEKDAY_LABELS[index]}</span>
            <span className="block truncate">{formatShortDate(date)}</span>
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
              return (
                <button
                  key={`${occurrence.entry_id}-${occurrence.date}`}
                  type="button"
                  onClick={() => onSelectOccurrence(occurrence)}
                  className={`w-full rounded-lg border p-3 text-left shadow-sm ${COLOR_CLASSES[entry.color]} ${cancelled ? "opacity-60" : ""}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className={`font-semibold ${cancelled ? "line-through" : ""}`}>{entry.title}</span>
                    {occurrence.conflict_entry_ids.length > 0 && <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />}
                  </span>
                  <span className={`mt-1 block text-xs ${cancelled ? "line-through" : ""}`}>{occurrence.start_time}–{occurrence.end_time}</span>
                  {occurrence.location && <span className="mt-1 flex items-center gap-1 text-xs opacity-80"><MapPin className="h-3 w-3" />{occurrence.location}</span>}
                  {cancelled && <span className="mt-1 inline-block rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-bold dark:bg-white/10">Nghỉ</span>}
                  {occurrence.status === "modified" && <span className="mt-1 inline-block rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-bold dark:bg-white/10">Đổi lịch</span>}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
