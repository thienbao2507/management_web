import { describe, expect, it } from "vitest"
import { calculateDragTimes, getTimetableDragMode } from "./timetableDrag"

const drag = (overrides: Partial<Parameters<typeof calculateDragTimes>[0]> = {}) => calculateDragTimes({
  mode: "move",
  startMinutes: 8 * 60,
  endMinutes: 9 * 60 + 40,
  deltaMinutes: 0,
  minMinutes: 7 * 60,
  maxMinutes: 21 * 60,
  ...overrides,
})

describe("calculateDragTimes", () => {
  it("moves on the absolute five-minute grid and preserves duration", () => {
    expect(drag({ deltaMinutes: 13 })).toEqual({ startMinutes: 8 * 60 + 15, endMinutes: 9 * 60 + 55 })
  })

  it("keeps an unsnapped event unchanged when dropped at its origin", () => {
    expect(drag({ startMinutes: 8 * 60 + 3, endMinutes: 9 * 60 + 43 })).toEqual({ startMinutes: 8 * 60 + 3, endMinutes: 9 * 60 + 43 })
  })

  it("clamps a move to both displayed edges", () => {
    expect(drag({ deltaMinutes: -300 })).toEqual({ startMinutes: 7 * 60, endMinutes: 8 * 60 + 40 })
    expect(drag({ deltaMinutes: 900 })).toEqual({ startMinutes: 19 * 60 + 20, endMinutes: 21 * 60 })
  })

  it("resizes the top and keeps at least fifteen minutes", () => {
    expect(drag({ mode: "resize-start", deltaMinutes: 44 })).toEqual({ startMinutes: 8 * 60 + 45, endMinutes: 9 * 60 + 40 })
    expect(drag({ mode: "resize-start", deltaMinutes: 200 })).toEqual({ startMinutes: 9 * 60 + 25, endMinutes: 9 * 60 + 40 })
  })

  it("resizes the bottom and keeps at least fifteen minutes", () => {
    expect(drag({ mode: "resize-end", deltaMinutes: -44 })).toEqual({ startMinutes: 8 * 60, endMinutes: 8 * 60 + 55 })
    expect(drag({ mode: "resize-end", deltaMinutes: -200 })).toEqual({ startMinutes: 8 * 60, endMinutes: 8 * 60 + 15 })
  })

  it("never produces 24:00", () => {
    expect(drag({ mode: "resize-end", deltaMinutes: 1000, maxMinutes: 24 * 60 })).toEqual({ startMinutes: 8 * 60, endMinutes: 23 * 60 + 55 })
  })
})

describe("getTimetableDragMode", () => {
  it("keeps a move area between the resize edges", () => {
    expect(getTimetableDragMode(2, 22)).toBe("resize-start")
    expect(getTimetableDragMode(11, 22)).toBe("move")
    expect(getTimetableDragMode(20, 22)).toBe("resize-end")
  })
})
