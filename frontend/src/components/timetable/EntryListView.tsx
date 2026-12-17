import React, { useMemo } from "react"
import { CalendarRange, MapPin, UserRound } from "lucide-react"
import type { TimetableEntry } from "@/services/api"
import { CATEGORY_LABELS, COLOR_BAR_CLASSES, COLOR_CLASSES, WEEKDAY_LONG_LABELS, formatDate } from "./timetableUtils"

interface EntryListViewProps {
  entries: TimetableEntry[]
  onSelect: (entry: TimetableEntry) => void
}

export const EntryListView: React.FC<EntryListViewProps> = ({ entries, onSelect }) => {
  const groups = useMemo(() => {
    const grouped = new Map<string, TimetableEntry[]>()
    for (const entry of entries) {
      const key = entry.semester || "Chưa xếp học kỳ"
      grouped.set(key, [...(grouped.get(key) || []), entry])
    }
    return Array.from(grouped.entries()).sort(([a], [b]) => a.localeCompare(b, "vi"))
  }, [entries])

  if (entries.length === 0) return <p className="m-auto p-8 text-center text-sm text-muted-foreground">Không có lịch phù hợp.</p>

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
      <div className="mx-auto max-w-4xl space-y-6">
        {groups.map(([semester, groupEntries]) => (
          <section key={semester}>
            <h2 className="mb-2 text-sm font-bold text-foreground">{semester}</h2>
            <div className="space-y-2">
              {groupEntries.map((entry) => (
                <button key={entry.id} type="button" onClick={() => onSelect(entry)} className={`flex w-full gap-3 rounded-xl p-3 text-left text-foreground transition hover:shadow-md ${COLOR_CLASSES[entry.color]}`}>
                  <span aria-hidden="true" className={`w-1 shrink-0 self-stretch rounded-full ${COLOR_BAR_CLASSES[entry.color]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-start justify-between gap-2">
                      <span className="font-semibold">{entry.title}</span>
                      <span className="rounded-full border border-current/20 px-2 py-0.5 text-[10px]">{CATEGORY_LABELS[entry.category]}</span>
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-xs">
                      <CalendarRange className="h-3.5 w-3.5" />
                      {entry.recurrence === "weekly"
                        ? `Hàng tuần • ${entry.weekdays.map((day) => WEEKDAY_LONG_LABELS[day]).join(", ")}`
                        : `Một lần • ${entry.start_date ? formatDate(entry.start_date) : "Chưa có ngày"}`}
                      {` • ${entry.start_time}–${entry.end_time}`}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
                      {entry.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{entry.location}</span>}
                      {entry.instructor && <span className="flex items-center gap-1"><UserRound className="h-3.5 w-3.5" />{entry.instructor}</span>}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
