import React, { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, Video } from "lucide-react"
import type { TimetableEntry, TimetableEntryPayload, TimetableOccurrence } from "@/services/api"
import {
  COLOR_BAR_CLASSES,
  COLOR_CLASSES,
  COLOR_TIME_CLASSES,
  WEEKDAY_LABELS,
  WEEKDAY_LONG_LABELS,
  formatShortDate,
  getDisplayHourRange,
  layoutDayColumns,
  minutesToTime,
  nowMinutesInVN,
  timeToMinutes,
  todayInVN,
  weekdayOf,
} from "./timetableUtils"
import { calculateDragTimes, getTimetableDragMode, hasDragThreshold, type TimetableDragMode } from "./timetableDrag"

export interface TimetableMove {
  occurrence: TimetableOccurrence
  date: string
  start_time: string
  end_time: string
  mode: TimetableDragMode
}

interface WeekGridProps {
  dates: string[]
  entriesById: Record<string, TimetableEntry>
  occurrences: TimetableOccurrence[]
  onSelectOccurrence: (occurrence: TimetableOccurrence) => void
  onCreate: (defaults: Partial<TimetableEntryPayload>) => void
  onMove: (move: TimetableMove) => Promise<void>
  onInteractionChange: (active: boolean) => void
}

const HOUR_HEIGHT = 48

interface ActiveDrag {
  pointerId: number
  occurrence: TimetableOccurrence
  entry: TimetableEntry
  mode: TimetableDragMode
  startX: number
  startY: number
  targetDate: string
  startMinutes: number
  endMinutes: number
  nextStartMinutes: number
  nextEndMinutes: number
  dragging: boolean
}

interface TouchCell {
  pointerId: number
  startX: number
  startY: number
}

export const WeekGrid: React.FC<WeekGridProps> = ({ dates, entriesById, occurrences, onSelectOccurrence, onCreate, onMove, onInteractionChange }) => {
  const today = todayInVN()
  const isSingleDay = dates.length === 1
  const { startHour, endHour } = useMemo(() => getDisplayHourRange(occurrences), [occurrences])
  const totalMinutes = (endHour - startHour) * 60
  const gridHeight = (endHour - startHour) * HOUR_HEIGHT
  const [nowMinutes, setNowMinutes] = useState(nowMinutesInVN)
  const [dragPreview, setDragPreview] = useState<ActiveDrag | null>(null)
  const [saving, setSaving] = useState(false)
  const columnsRef = useRef<HTMLDivElement>(null)
  const activeDragRef = useRef<ActiveDrag | null>(null)
  const touchCellRef = useRef<TouchCell | null>(null)
  const suppressNextDoubleClick = useRef(false)

  useEffect(() => {
    const update = () => setNowMinutes(nowMinutesInVN())
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const byDate = useMemo(() => Object.fromEntries(dates.map((date) => [
    date,
    layoutDayColumns(occurrences.filter((occurrence) => occurrence.date === date)),
  ])), [dates, occurrences])

  const createAt = (clientY: number, target: HTMLDivElement, weekday: number) => {
    const rect = target.getBoundingClientRect()
    const clickedMinutes = startHour * 60 + ((clientY - rect.top) / rect.height) * totalMinutes
    const start = Math.max(0, Math.round(clickedMinutes / 30) * 30)
    onCreate({
      recurrence: "weekly",
      weekdays: [weekday],
      start_time: minutesToTime(start),
      end_time: minutesToTime(start + 90),
    })
  }

  const cancelDrag = () => {
    if (!activeDragRef.current && saving) return
    const wasDragging = activeDragRef.current?.dragging
    activeDragRef.current = null
    setDragPreview(null)
    if (wasDragging) onInteractionChange(false)
  }

  useEffect(() => {
    const cancelWithEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !activeDragRef.current) return
      cancelDrag()
    }
    window.addEventListener("keydown", cancelWithEscape)
    return () => window.removeEventListener("keydown", cancelWithEscape)
  })

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, occurrence: TimetableOccurrence, entry: TimetableEntry) => {
    if (saving || occurrence.status === "cancelled" || event.pointerType === "touch" || event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const startMinutes = timeToMinutes(occurrence.start_time)
    const endMinutes = timeToMinutes(occurrence.end_time)
    activeDragRef.current = {
      pointerId: event.pointerId,
      occurrence,
      entry,
      mode: getTimetableDragMode(event.clientY - rect.top, rect.height),
      startX: event.clientX,
      startY: event.clientY,
      targetDate: occurrence.date,
      startMinutes,
      endMinutes,
      nextStartMinutes: startMinutes,
      nextEndMinutes: endMinutes,
      dragging: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const updateDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = activeDragRef.current
    if (!current || current.pointerId !== event.pointerId) return
    const deltaX = event.clientX - current.startX
    const deltaY = event.clientY - current.startY
    if (!current.dragging && !hasDragThreshold(deltaX, deltaY)) return
    event.preventDefault()
    if (!current.dragging) {
      current.dragging = true
      onInteractionChange(true)
    }
    const bounds = columnsRef.current?.getBoundingClientRect()
    const columnIndex = bounds ? Math.max(0, Math.min(dates.length - 1, Math.floor(((event.clientX - bounds.left) / bounds.width) * dates.length))) : dates.indexOf(current.occurrence.date)
    const times = calculateDragTimes({
      mode: current.mode,
      startMinutes: current.startMinutes,
      endMinutes: current.endMinutes,
      deltaMinutes: deltaY * (60 / HOUR_HEIGHT),
      minMinutes: startHour * 60,
      maxMinutes: endHour * 60,
    })
    current.targetDate = current.mode === "move" ? dates[columnIndex] : current.occurrence.date
    current.nextStartMinutes = times.startMinutes
    current.nextEndMinutes = times.endMinutes
    setDragPreview({ ...current })
  }

  const finishDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = activeDragRef.current
    if (!current || current.pointerId !== event.pointerId) return
    activeDragRef.current = null
    if (!current.dragging) return
    suppressNextDoubleClick.current = true
    window.setTimeout(() => { suppressNextDoubleClick.current = false }, 400)
    const unchanged = current.targetDate === current.occurrence.date
      && current.nextStartMinutes === current.startMinutes
      && current.nextEndMinutes === current.endMinutes
    if (unchanged) {
      setDragPreview(null)
      onInteractionChange(false)
      return
    }
    setSaving(true)
    void onMove({
      occurrence: current.occurrence,
      date: current.targetDate,
      start_time: minutesToTime(current.nextStartMinutes),
      end_time: minutesToTime(current.nextEndMinutes),
      mode: current.mode,
    }).finally(() => {
      setSaving(false)
      setDragPreview(null)
      onInteractionChange(false)
    })
  }

  const nowVisible = dates.includes(today) && nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60
  const nowTop = (nowMinutes - startHour * 60) * (HOUR_HEIGHT / 60)

  return (
    <div className={`${isSingleDay ? "block" : "hidden md:block"} h-full min-w-0 p-3`}>
      <div className="flex h-full flex-col overflow-y-auto rounded-2xl border border-border bg-muted dark:bg-card">
        <div className={`sticky top-0 shrink-0 z-[5] grid ${isSingleDay ? "grid-cols-[3.5rem_minmax(0,1fr)]" : "grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"} border-b border-border bg-muted text-center dark:bg-card`}>
          <div />
          {dates.map((date) => (
            <div key={date} className={`flex flex-col items-center gap-1 py-2 ${date === today ? "bg-card dark:bg-muted" : ""}`}>
              <span className={`text-xs ${date === today ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{WEEKDAY_LONG_LABELS[weekdayOf(date)]}</span>
              <span className={`flex h-8 min-w-8 items-center justify-center rounded-full text-base font-semibold tabular-nums ${date === today ? "bg-foreground text-background" : "text-foreground"}`}>{Number(date.slice(8))}</span>
            </div>
          ))}
        </div>
        <div className="flex shrink-0 grow">
          <div className="relative mt-3 w-14 shrink-0" style={{ height: gridHeight }}>
            {Array.from({ length: endHour - startHour + 1 }, (_, index) => {
              const top = index * HOUR_HEIGHT
              if (nowVisible && Math.abs(top - nowTop) < 16) return null
              return (
                <span key={index} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-muted-foreground" style={{ top }}>
                  {String(startHour + index).padStart(2, "0")}:00
                </span>
              )
            })}
            {nowVisible && (
              <span className="absolute right-1 -translate-y-1/2 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ top: nowTop }}>{minutesToTime(nowMinutes)}</span>
            )}
          </div>
          <div ref={columnsRef} className={`grid min-w-0 flex-1 ${isSingleDay ? "grid-cols-1" : "grid-cols-7"}`}>
            {dates.map((date) => (
              <div key={date} className={`min-w-0 border-l border-border/60 pb-3 pt-3 ${date === today ? "bg-card dark:bg-muted" : ""}`}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Thêm lịch ${WEEKDAY_LABELS[weekdayOf(date)]} ${formatShortDate(date)}`}
                  className="relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  style={{ height: gridHeight, backgroundImage: "linear-gradient(to bottom, hsl(var(--border) / .6) 1px, transparent 1px)", backgroundSize: `100% ${HOUR_HEIGHT}px` }}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    if (event.target === event.currentTarget && !touchCellRef.current) createAt(event.clientY, event.currentTarget, weekdayOf(date))
                  }}
                  onPointerDown={(event) => {
                    if (event.pointerType === "touch" && event.target === event.currentTarget) {
                      touchCellRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY }
                    }
                  }}
                  onPointerUp={(event) => {
                    const touch = touchCellRef.current
                    if (event.pointerType !== "touch" || !touch || touch.pointerId !== event.pointerId) return
                    touchCellRef.current = null
                    if (!hasDragThreshold(event.clientX - touch.startX, event.clientY - touch.startY)) createAt(event.clientY, event.currentTarget, weekdayOf(date))
                  }}
                  onPointerCancel={() => { touchCellRef.current = null }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.target === event.currentTarget) onCreate({ recurrence: "weekly", weekdays: [weekdayOf(date)], start_time: "09:00", end_time: "10:30" })
                  }}
                >
                  {byDate[date].map((occurrence) => {
                    const entry = entriesById[occurrence.entry_id]
                    if (!entry) return null
                    const duration = timeToMinutes(occurrence.end_time) - timeToMinutes(occurrence.start_time)
                    const top = (timeToMinutes(occurrence.start_time) - startHour * 60) * (HOUR_HEIGHT / 60)
                    const height = Math.max(duration * (HOUR_HEIGHT / 60) - 2, 22)
                    const left = (occurrence.column / occurrence.columnCount) * 100
                    const width = 100 / occurrence.columnCount
                    const cancelled = occurrence.status === "cancelled"
                    const isDragged = dragPreview?.occurrence.entry_id === occurrence.entry_id && dragPreview.occurrence.date === occurrence.date
                    // Short cards only fit the time and one title line; compact ones only the title.
                    const compact = height < 42
                    const short = height < 62
                    const statusLabel = cancelled ? "Nghỉ" : occurrence.status === "modified" ? "Đổi lịch" : ""
                    const struck = cancelled ? "line-through" : ""
                    const details = [occurrence.location, entry.instructor].filter(Boolean).join(" · ")
                    // Side-by-side cards lose width, so drop the end time, then the details, and let the title wrap.
                    const shared = occurrence.columnCount > 1
                    const narrow = occurrence.columnCount > 2
                    const showDetails = !narrow && Boolean(details) && height >= (statusLabel ? 78 : 62)
                    const extraLines = Number(showDetails) + Number(Boolean(statusLabel)) + Number(narrow)
                    const titleLines = Math.max(1, Math.floor((height - (narrow ? 24 : 28) - extraLines * 16) / (narrow ? 15 : 18)))
                    return (
                      <button
                        key={`${occurrence.entry_id}-${occurrence.date}`}
                        type="button"
                        onClick={(event) => { event.stopPropagation() }}
                        onDoubleClick={(event) => {
                          event.stopPropagation()
                          if (!suppressNextDoubleClick.current) onSelectOccurrence(occurrence)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault()
                            onSelectOccurrence(occurrence)
                          }
                        }}
                        onContextMenu={(event) => { event.stopPropagation() }}
                        onPointerDown={(event) => {
                          event.stopPropagation()
                          startDrag(event, occurrence, entry)
                        }}
                        onPointerMove={updateDrag}
                        onPointerUp={(event) => {
                          event.stopPropagation()
                          if (event.pointerType === "touch") onSelectOccurrence(occurrence)
                          else finishDrag(event)
                        }}
                        onPointerCancel={(event) => {
                          event.stopPropagation()
                          cancelDrag()
                        }}
                        className={`absolute z-[1] flex select-none overflow-hidden rounded-lg text-left text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 hover:z-[2] hover:shadow-md ${cancelled || saving ? "" : dragPreview ? "cursor-grabbing" : "cursor-grab"} ${narrow ? "gap-1 p-1" : compact ? "gap-1.5 px-1 py-0.5" : short ? "gap-1.5 px-1.5 py-1" : "gap-1.5 p-1.5"} ${COLOR_CLASSES[entry.color]} ${cancelled ? "opacity-60" : isDragged ? "opacity-30" : ""}`}
                        style={{ top: top + 1, height, left: `calc(${left}% + 3px)`, width: `calc(${width}% - 6px)` }}
                        title={[`${entry.title} • ${occurrence.start_time}–${occurrence.end_time}`, statusLabel, occurrence.hasConflict && "Trùng giờ", details].filter(Boolean).join(" • ")}
                      >
                        <span aria-hidden="true" className={`w-[3px] shrink-0 self-stretch rounded-full ${COLOR_BAR_CLASSES[entry.color]}`} />
                        <span className="min-w-0 flex-1">
                          {!compact && (
                            <span className={`flex items-center gap-1 text-[11px] font-medium leading-4 tabular-nums ${COLOR_TIME_CLASSES[entry.color]}`}>
                              {entry.online_url && !shared && <Video className="h-3 w-3 shrink-0" aria-label="Có link online" />}
                              <span className={`truncate ${struck}`}>{shared ? occurrence.start_time : `${occurrence.start_time}–${occurrence.end_time}`}</span>
                              {short && !shared && statusLabel && <span className="shrink-0 font-semibold">· {statusLabel}</span>}
                              {occurrence.hasConflict && !narrow && <AlertTriangle className="ml-auto h-3 w-3 shrink-0 text-amber-600 dark:text-amber-300" aria-label="Trùng giờ" />}
                            </span>
                          )}
                          <span className="flex items-start gap-1">
                            <span
                              className={`min-w-0 font-semibold ${narrow ? "text-[11px] leading-[15px]" : "text-[13px] leading-[18px]"} ${compact ? "truncate" : "line-clamp-1 break-words"} ${struck}`}
                              style={compact ? undefined : { WebkitLineClamp: titleLines }}
                            >{entry.title}</span>
                            {compact && occurrence.hasConflict && <AlertTriangle className="ml-auto h-3 w-3 shrink-0 text-amber-600 dark:text-amber-300" aria-label="Trùng giờ" />}
                          </span>
                          {!short && statusLabel && <span className="block text-[11px] font-semibold leading-4">{statusLabel}</span>}
                          {showDetails && <span className="block truncate text-[11px] leading-4 text-foreground/70">{details}</span>}
                          {!short && narrow && occurrence.hasConflict && <AlertTriangle className="mt-0.5 h-3 w-3 text-amber-600 dark:text-amber-300" aria-label="Trùng giờ" />}
                        </span>
                        {!cancelled && !saving && <><span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 cursor-ns-resize" /><span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize" /></>}
                      </button>
                    )
                  })}
                  {dragPreview?.targetDate === date && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute z-[4] flex overflow-hidden rounded-lg p-1.5 text-left text-foreground opacity-90 shadow-lg ring-2 ring-ring ${COLOR_CLASSES[dragPreview.entry.color]}`}
                      style={{
                        top: (dragPreview.nextStartMinutes - startHour * 60) * (HOUR_HEIGHT / 60) + 1,
                        height: Math.max((dragPreview.nextEndMinutes - dragPreview.nextStartMinutes) * (HOUR_HEIGHT / 60) - 2, 22),
                        left: 3,
                        width: "calc(100% - 6px)",
                      }}
                    >
                      <span className={`mr-1.5 w-[3px] shrink-0 self-stretch rounded-full ${COLOR_BAR_CLASSES[dragPreview.entry.color]}`} />
                      <span className="min-w-0">
                        <span className={`block text-[11px] font-medium leading-4 tabular-nums ${COLOR_TIME_CLASSES[dragPreview.entry.color]}`}>{minutesToTime(dragPreview.nextStartMinutes)}–{minutesToTime(dragPreview.nextEndMinutes)}</span>
                        <span className="block truncate text-[13px] font-semibold leading-[18px]">{dragPreview.entry.title}</span>
                      </span>
                    </div>
                  )}
                  {date === today && nowVisible && (
                    <div className="pointer-events-none absolute inset-x-0 z-[3] border-t border-red-500" style={{ top: nowTop }}>
                      <span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
