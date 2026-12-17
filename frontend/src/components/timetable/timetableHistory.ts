export interface TimetableHistoryContext {
  resolveId: (id: string) => string
  replaceId: (oldId: string, newId: string) => void
}

export interface TimetableHistoryCommand {
  label: string
  undo: (context: TimetableHistoryContext) => Promise<void>
  redo: (context: TimetableHistoryContext) => Promise<void>
}

export class TimetableHistory {
  private undoStack: TimetableHistoryCommand[] = []
  private redoStack: TimetableHistoryCommand[] = []
  private idMap = new Map<string, string>()
  private running = false

  constructor(private readonly limit = 50) {}

  get canUndo(): boolean { return this.undoStack.length > 0 }
  get canRedo(): boolean { return this.redoStack.length > 0 }
  get isRunning(): boolean { return this.running }
  get undoLabel(): string | null { return this.undoStack.at(-1)?.label ?? null }
  get redoLabel(): string | null { return this.redoStack.at(-1)?.label ?? null }

  record(command: TimetableHistoryCommand): void {
    this.undoStack.push(command)
    if (this.undoStack.length > this.limit) this.undoStack.shift()
    this.redoStack = []
  }

  clear(): void {
    this.undoStack = []
    this.redoStack = []
    this.idMap.clear()
  }

  resolveId(id: string): string {
    const visited = new Set<string>()
    let current = id
    while (this.idMap.has(current) && !visited.has(current)) {
      visited.add(current)
      current = this.idMap.get(current)!
    }
    return current
  }

  replaceId(oldId: string, newId: string): void {
    const currentId = this.resolveId(oldId)
    for (const key of this.idMap.keys()) {
      if (this.resolveId(key) === currentId) this.idMap.set(key, newId)
    }
    this.idMap.set(oldId, newId)
    this.idMap.set(currentId, newId)
  }

  async undo(): Promise<boolean> {
    if (this.running || !this.canUndo) return false
    const command = this.undoStack[this.undoStack.length - 1]
    this.running = true
    try {
      await command.undo(this.context())
      this.undoStack.pop()
      this.redoStack.push(command)
      return true
    } finally {
      this.running = false
    }
  }

  async redo(): Promise<boolean> {
    if (this.running || !this.canRedo) return false
    const command = this.redoStack[this.redoStack.length - 1]
    this.running = true
    try {
      await command.redo(this.context())
      this.redoStack.pop()
      this.undoStack.push(command)
      return true
    } finally {
      this.running = false
    }
  }

  private context(): TimetableHistoryContext {
    return {
      resolveId: (id) => this.resolveId(id),
      replaceId: (oldId, newId) => this.replaceId(oldId, newId),
    }
  }
}
