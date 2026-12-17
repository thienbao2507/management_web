import { describe, expect, it } from "vitest"
import type { TimetableOccurrence } from "@/services/api"
import { addMonths, formatDayLabel, formatMonth, formatWeekRange, getDisplayHourRange, getMonthGridDates, getWeekStart, layoutDayColumns } from "./timetableUtils"

function occurrence(start_time: string, end_time: string, entry_id: string): TimetableOccurrence {
  return {
    entry_id,
    date: "2026-12-08",
    start_time,
    end_time,
    location: null,
    status: "normal",
    exception_note: null,
    conflict_entry_ids: [],
  }
}

describe("timetable date helpers", () => {
  it("finds Monday for a Sunday", () => {
    expect(getWeekStart("2026-12-13")).toBe("2026-12-07")
  })

  it("keeps Monday as the week start", () => {
    expect(getWeekStart("2026-12-07")).toBe("2026-12-07")
  })

  it("formats the requested week range", () => {
    expect(formatWeekRange("2026-12-08")).toBe("08/12 – 14/12/2026")
  })

  it("adds months across years and clamps to the last day", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28")
    expect(addMonths("2026-12-31", 1)).toBe("2027-01-31")
  })

  it("builds 42 dates from Monday when the month starts on Sunday", () => {
    const dates = getMonthGridDates("2026-11-17")
    expect(dates).toHaveLength(42)
    expect(dates[0]).toBe("2026-10-26")
    expect(dates[41]).toBe("2026-12-06")
  })

  it("formats month and full day labels", () => {
    expect(formatMonth("2026-12-17")).toBe("Tháng 12/2026")
    expect(formatDayLabel("2026-12-17")).toBe("Thứ 5, 17/12/2026")
  })
})

describe("layoutDayColumns", () => {
  it("keeps non-overlapping occurrences in one column", () => {
    const result = layoutDayColumns([occurrence("08:00", "09:00", "a"), occurrence("10:00", "11:00", "b")])
    expect(result.map((item) => [item.column, item.columnCount, item.hasConflict])).toEqual([[0, 1, false], [0, 1, false]])
  })

  it("splits two overlapping occurrences", () => {
    const result = layoutDayColumns([occurrence("08:00", "10:00", "a"), occurrence("09:00", "11:00", "b")])
    expect(result.map((item) => [item.column, item.columnCount, item.hasConflict])).toEqual([[0, 2, true], [1, 2, true]])
  })

  it("uses two columns for a chain of three overlaps", () => {
    const result = layoutDayColumns([
      occurrence("09:00", "10:00", "a"),
      occurrence("09:30", "10:30", "b"),
      occurrence("10:00", "11:00", "c"),
    ])
    expect(result.map((item) => [item.column, item.columnCount])).toEqual([[0, 2], [1, 2], [0, 2]])
  })

  it("does not treat touching edges as an overlap", () => {
    const result = layoutDayColumns([occurrence("09:00", "10:00", "a"), occurrence("10:00", "11:00", "b")])
    expect(result.every((item) => item.columnCount === 1 && !item.hasConflict)).toBe(true)
  })
})

describe("getDisplayHourRange", () => {
  it("defaults to 07:00–21:00", () => {
    expect(getDisplayHourRange([])).toEqual({ startHour: 7, endHour: 21 })
  })

  it("expands and rounds for early and late occurrences", () => {
    expect(getDisplayHourRange([occurrence("06:30", "21:30", "a")])).toEqual({ startHour: 6, endHour: 22 })
  })
})
