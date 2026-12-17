import type {
  TimetableCategory,
  TimetableColor,
  TimetableOccurrence,
} from "@/services/api"

export const VN_TIME_ZONE = "Asia/Ho_Chi_Minh"
export const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
export const WEEKDAY_LONG_LABELS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"]

export const CATEGORY_LABELS: Record<TimetableCategory, string> = {
  class: "Lớp học",
  lab: "Thực hành",
  meeting: "Họp",
  self_study: "Tự học",
  other: "Khác",
}

export const COLOR_LABELS: Record<TimetableColor, string> = {
  blue: "Xanh dương",
  green: "Xanh lá",
  amber: "Hổ phách",
  red: "Đỏ",
  violet: "Tím",
  pink: "Hồng",
  teal: "Xanh ngọc",
  slate: "Xám",
}

// Soft card tint; text stays neutral so titles read the same on every colour.
export const COLOR_CLASSES: Record<TimetableColor, string> = {
  blue: "bg-blue-100 dark:bg-blue-950",
  green: "bg-green-100 dark:bg-green-950",
  amber: "bg-amber-100 dark:bg-amber-950",
  red: "bg-red-100 dark:bg-red-950",
  violet: "bg-violet-100 dark:bg-violet-950",
  pink: "bg-pink-100 dark:bg-pink-950",
  teal: "bg-teal-100 dark:bg-teal-950",
  slate: "bg-slate-200 dark:bg-slate-800",
}

export const COLOR_BAR_CLASSES: Record<TimetableColor, string> = {
  blue: "bg-blue-500",
  green: "bg-green-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
  pink: "bg-pink-500",
  teal: "bg-teal-500",
  slate: "bg-slate-500",
}

export const COLOR_TIME_CLASSES: Record<TimetableColor, string> = {
  blue: "text-blue-700 dark:text-blue-300",
  green: "text-green-800 dark:text-green-300",
  amber: "text-amber-800 dark:text-amber-300",
  red: "text-red-700 dark:text-red-300",
  violet: "text-violet-700 dark:text-violet-300",
  pink: "text-pink-700 dark:text-pink-300",
  teal: "text-teal-800 dark:text-teal-300",
  slate: "text-slate-700 dark:text-slate-300",
}

function dateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  return Object.fromEntries(parts.map((part) => [part.type, part.value]))
}

function dateKey(value: Date | string): string {
  if (typeof value === "string") return value.slice(0, 10)
  const parts = dateParts(value)
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function todayInVN(now = new Date()): string {
  return dateKey(now)
}

export function nowMinutesInVN(now = new Date()): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: VN_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now).map((part) => [part.type, part.value])
  )
  return Number(parts.hour) * 60 + Number(parts.minute)
}

export function addDays(date: Date | string, days: number): string {
  const parsed = new Date(`${dateKey(date)}T00:00:00Z`)
  parsed.setUTCDate(parsed.getUTCDate() + days)
  return parsed.toISOString().slice(0, 10)
}

export function addMonths(date: Date | string, months: number): string {
  const [year, month, day] = dateKey(date).split("-").map(Number)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target.toISOString().slice(0, 10)
}

export function getWeekStart(date: Date | string): string {
  const key = dateKey(date)
  const day = new Date(`${key}T00:00:00Z`).getUTCDay()
  return addDays(key, -((day + 6) % 7))
}

export function getWeekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
}

export function getMonthGridDates(date: Date | string): string[] {
  const firstDay = `${dateKey(date).slice(0, 7)}-01`
  const gridStart = getWeekStart(firstDay)
  return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index))
}

export function weekdayOf(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
}

function splitDate(date: string): [string, string, string] {
  const [year, month, day] = date.split("-")
  return [day, month, year]
}

export function formatDate(date: string): string {
  const [day, month, year] = splitDate(date)
  return `${day}/${month}/${year}`
}

export function formatShortDate(date: string): string {
  const [day, month] = splitDate(date)
  return `${day}/${month}`
}

export function formatWeekRange(weekStart: string): string {
  const weekEnd = addDays(weekStart, 6)
  const [startDay, startMonth, startYear] = splitDate(weekStart)
  const [endDay, endMonth, endYear] = splitDate(weekEnd)
  return startYear === endYear
    ? `${startDay}/${startMonth} – ${endDay}/${endMonth}/${endYear}`
    : `${startDay}/${startMonth}/${startYear} – ${endDay}/${endMonth}/${endYear}`
}

export function formatMonth(date: Date | string): string {
  const [, month, year] = splitDate(dateKey(date))
  return `Tháng ${Number(month)}/${year}`
}

export function formatDayLabel(date: string): string {
  return `${WEEKDAY_LONG_LABELS[weekdayOf(date)]}, ${formatDate(date)}`
}

export function timeToMinutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number)
  return hour * 60 + minute
}

export function minutesToTime(minutes: number): string {
  const safeMinutes = Math.max(0, Math.min(23 * 60 + 59, minutes))
  return `${String(Math.floor(safeMinutes / 60)).padStart(2, "0")}:${String(safeMinutes % 60).padStart(2, "0")}`
}

export type LaidOutOccurrence = TimetableOccurrence & {
  column: number
  columnCount: number
  hasConflict: boolean
}

export function layoutDayColumns(occurrences: TimetableOccurrence[]): LaidOutOccurrence[] {
  const result: Array<LaidOutOccurrence & { originalIndex: number }> = []
  const active = occurrences
    .map((occurrence, originalIndex) => ({ occurrence, originalIndex }))
    .filter(({ occurrence }) => occurrence.status !== "cancelled")
    .sort((a, b) => timeToMinutes(a.occurrence.start_time) - timeToMinutes(b.occurrence.start_time) || timeToMinutes(a.occurrence.end_time) - timeToMinutes(b.occurrence.end_time))

  for (const { occurrence, originalIndex } of occurrences.map((item, index) => ({ occurrence: item, originalIndex: index })).filter(({ occurrence: item }) => item.status === "cancelled")) {
    result.push({ ...occurrence, originalIndex, column: 0, columnCount: 1, hasConflict: false })
  }

  let index = 0
  while (index < active.length) {
    let end = index + 1
    let componentEnd = timeToMinutes(active[index].occurrence.end_time)
    while (end < active.length && timeToMinutes(active[end].occurrence.start_time) < componentEnd) {
      componentEnd = Math.max(componentEnd, timeToMinutes(active[end].occurrence.end_time))
      end += 1
    }

    const columnEnds: number[] = []
    const component = active.slice(index, end).map(({ occurrence, originalIndex }) => {
      const start = timeToMinutes(occurrence.start_time)
      let column = columnEnds.findIndex((columnEnd) => columnEnd <= start)
      if (column === -1) column = columnEnds.length
      columnEnds[column] = timeToMinutes(occurrence.end_time)
      return { occurrence, originalIndex, column }
    })
    const columnCount = columnEnds.length
    result.push(...component.map(({ occurrence, originalIndex, column }) => ({
      ...occurrence,
      originalIndex,
      column,
      columnCount,
      hasConflict: columnCount > 1 || occurrence.conflict_entry_ids.length > 0,
    })))
    index = end
  }

  return result.sort((a, b) => a.originalIndex - b.originalIndex).map(({ originalIndex: _, ...occurrence }) => occurrence)
}

export function getDisplayHourRange(occurrences: Pick<TimetableOccurrence, "start_time" | "end_time">[]): { startHour: number; endHour: number } {
  if (occurrences.length === 0) return { startHour: 7, endHour: 21 }
  const earliest = Math.min(...occurrences.map((item) => timeToMinutes(item.start_time)))
  const latest = Math.max(...occurrences.map((item) => timeToMinutes(item.end_time)))
  return {
    startHour: Math.min(7, Math.floor(earliest / 60)),
    endHour: Math.max(21, Math.ceil(latest / 60)),
  }
}
