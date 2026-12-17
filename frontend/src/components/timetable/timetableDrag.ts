export type TimetableDragMode = "move" | "resize-start" | "resize-end"

export interface TimetableDragTimes {
  startMinutes: number
  endMinutes: number
}

interface CalculateDragTimesOptions extends TimetableDragTimes {
  mode: TimetableDragMode
  deltaMinutes: number
  minMinutes: number
  maxMinutes: number
}

const SNAP_MINUTES = 5
const MIN_DURATION = 15

const snap = (minutes: number) => Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES
const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value))
const snappedMinimum = (minutes: number) => Math.ceil(minutes / SNAP_MINUTES) * SNAP_MINUTES
const snappedMaximum = (minutes: number) => Math.floor(minutes / SNAP_MINUTES) * SNAP_MINUTES

export function hasDragThreshold(deltaX: number, deltaY: number): boolean {
  return Math.hypot(deltaX, deltaY) > 5
}

export function getTimetableDragMode(offsetY: number, height: number): TimetableDragMode {
  const edge = Math.min(6, Math.max(0, (height - 6) / 2))
  if (offsetY <= edge) return "resize-start"
  if (offsetY >= height - edge) return "resize-end"
  return "move"
}

export function calculateDragTimes({
  mode,
  startMinutes,
  endMinutes,
  deltaMinutes,
  minMinutes,
  maxMinutes,
}: CalculateDragTimesOptions): TimetableDragTimes {
  if (deltaMinutes === 0) return { startMinutes, endMinutes }
  const minimum = snappedMinimum(minMinutes)
  const maximum = snappedMaximum(Math.min(maxMinutes, 23 * 60 + 59))

  if (mode === "move") {
    const duration = endMinutes - startMinutes
    const nextStart = clamp(snap(startMinutes + deltaMinutes), minimum, snappedMaximum(maximum - duration))
    return { startMinutes: nextStart, endMinutes: nextStart + duration }
  }

  if (mode === "resize-start") {
    return {
      startMinutes: clamp(snap(startMinutes + deltaMinutes), minimum, snappedMaximum(endMinutes - MIN_DURATION)),
      endMinutes,
    }
  }

  return {
    startMinutes,
    endMinutes: clamp(snap(endMinutes + deltaMinutes), snappedMinimum(startMinutes + MIN_DURATION), maximum),
  }
}
