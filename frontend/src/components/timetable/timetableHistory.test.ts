import { describe, expect, it } from "vitest"
import { TimetableHistory, type TimetableHistoryCommand } from "./timetableHistory"

const command = (label: string, events: string[], fail?: "undo" | "redo"): TimetableHistoryCommand => ({
  label,
  undo: async () => { events.push(`undo ${label}`); if (fail === "undo") throw new Error("undo failed") },
  redo: async () => { events.push(`redo ${label}`); if (fail === "redo") throw new Error("redo failed") },
})

describe("TimetableHistory", () => {
  it("undoes and redoes in stack order", async () => {
    const events: string[] = []
    const history = new TimetableHistory()
    history.record(command("a", events))
    history.record(command("b", events))
    await history.undo()
    await history.undo()
    await history.redo()
    expect(events).toEqual(["undo b", "undo a", "redo a"])
  })

  it("clears redo when a new command is recorded", async () => {
    const history = new TimetableHistory()
    history.record(command("a", []))
    await history.undo()
    history.record(command("b", []))
    expect(history.canRedo).toBe(false)
  })

  it("keeps a failed command on its original stack", async () => {
    const history = new TimetableHistory()
    history.record(command("a", [], "undo"))
    await expect(history.undo()).rejects.toThrow("undo failed")
    expect(history.canUndo).toBe(true)
    expect(history.canRedo).toBe(false)
  })

  it("keeps only the latest fifty commands", async () => {
    const events: string[] = []
    const history = new TimetableHistory()
    for (let index = 0; index < 51; index += 1) history.record(command(String(index), events))
    for (let index = 0; index < 51; index += 1) await history.undo()
    expect(events).toHaveLength(50)
    expect(events.at(-1)).toBe("undo 1")
  })

  it("remaps every alias when redo creates a new id", () => {
    const history = new TimetableHistory()
    history.replaceId("created-a", "created-b")
    history.replaceId("created-a", "created-c")
    expect(history.resolveId("created-a")).toBe("created-c")
    expect(history.resolveId("created-b")).toBe("created-c")
  })

  it("ignores another action while one is running", async () => {
    let finish!: () => void
    const waiting = new Promise<void>((resolve) => { finish = resolve })
    const history = new TimetableHistory()
    history.record({ label: "a", undo: () => waiting, redo: async () => {} })
    const first = history.undo()
    await expect(history.undo()).resolves.toBe(false)
    finish()
    await expect(first).resolves.toBe(true)
  })
})
