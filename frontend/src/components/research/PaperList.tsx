import { useEffect, useState } from "react"
import { Download, Eye, Loader2, Plus, RefreshCw, Search, SlidersHorizontal } from "lucide-react"
import {
  api,
  type ResearchPaper,
  type ResearchPaperFilters,
} from "@/services/api"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import { PaperFormDrawer } from "./PaperFormDrawer"
import {
  INDEXING_LABELS,
  NOTE_STATUS_LABELS,
  READING_PHASE_LABELS,
  READING_STATUS_LABELS,
  VENUE_TYPE_LABELS,
} from "./researchLabels"

type ColumnKey = "order" | "phase" | "authors" | "year" | "venue" | "tags" | "reading" | "notes" | "priority" | "relevance"
const COLUMN_KEY = "research.paper-columns"
const defaultColumns: Record<ColumnKey, boolean> = { order: true, phase: true, authors: true, year: true, venue: true, tags: true, reading: true, notes: true, priority: true, relevance: true }
const columnLabels: Record<ColumnKey, string> = { order: "#", phase: "Giai đoạn", authors: "Tác giả", year: "Năm", venue: "Nơi công bố", tags: "Tags", reading: "Tiến độ", notes: "Ghi chú", priority: "Ưu tiên", relevance: "Liên quan" }
const controlClass = "h-9 rounded-md border border-border bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

// Link mở khi bấm tên paper: URL → DOI → arXiv → PDF.
function primaryPaperLink(paper: ResearchPaper): string | null {
  const doi = paper.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")
  return (
    safeHttpUrl(paper.url) ??
    (doi ? safeHttpUrl(`https://doi.org/${doi}`) : null) ??
    (paper.arxiv_id ? safeHttpUrl(`https://arxiv.org/abs/${paper.arxiv_id}`) : null) ??
    safeHttpUrl(paper.pdf_url)
  )
}

function PaperTitle({ paper, onOpen }: { paper: ResearchPaper; onOpen: () => void }) {
  const link = primaryPaperLink(paper)
  if (!link) {
    return <button type="button" onClick={onOpen} className="text-left hover:text-primary">{paper.title}</button>
  }
  return <a href={link} target="_blank" rel="noopener noreferrer" title={link} className="hover:text-primary hover:underline">{paper.title}</a>
}

function readColumns(): Record<ColumnKey, boolean> {
  try {
    return { ...defaultColumns, ...JSON.parse(localStorage.getItem(COLUMN_KEY) || "{}") }
  } catch {
    return defaultColumns
  }
}

export function PaperList({ onChanged }: { onChanged: () => void }) {
  const [papers, setPapers] = useState<ResearchPaper[]>([])
  const [filters, setFilters] = useState<ResearchPaperFilters>({ sort: "reading_order", order: "asc" })
  const [columns, setColumns] = useState(readColumns)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<ResearchPaper | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api.getResearchPapers(filters, controller.signal)
      .then((items) => { setPapers(items); setSelected(new Set()) })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Không thể tải papers") })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [filters, reload])

  const setFilter = <K extends keyof ResearchPaperFilters>(key: K, value: ResearchPaperFilters[K]) => setFilters((current) => ({ ...current, [key]: value }))
  const toggleColumn = (key: ColumnKey) => {
    const next = { ...columns, [key]: !columns[key] }
    setColumns(next)
    try { localStorage.setItem(COLUMN_KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
  }
  const toggleSelected = (id: string) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const saved = (paper: ResearchPaper | null) => { setEditing(paper); setReload((value) => value + 1); onChanged() }

  const exportSelected = async (format: "bibtex" | "json") => {
    if (!selected.size || selected.size > 200) {
      setError(selected.size > 200 ? "Mỗi lần chỉ được export tối đa 200 paper." : "Hãy chọn ít nhất một paper để export.")
      return
    }
    setExporting(true)
    setError(null)
    try {
      const content = await api.exportResearchPapers([...selected], format)
      const url = URL.createObjectURL(new Blob([content], { type: format === "json" ? "application/json" : "text/plain" }))
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `research-papers.${format === "json" ? "json" : "bib"}`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể export papers")
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><input aria-label="Tìm paper" value={filters.q || ""} onChange={(event) => setFilter("q", event.target.value)} placeholder="Tìm tiêu đề, tác giả, nơi đăng, ghi chú..." className={`${controlClass} w-full pl-8`} /></label>
        <Button onClick={() => { setEditing(null); setFormOpen(true) }} className="gap-1"><Plus className="h-4 w-4" />Thêm paper</Button>
        <Button variant="outline" onClick={() => setReload((value) => value + 1)} title="Tải lại"><RefreshCw className="h-4 w-4" /></Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Lọc tag" value={filters.tag || ""} onChange={(event) => setFilter("tag", event.target.value)} placeholder="Tag" className={`${controlClass} w-28`} />
        <select aria-label="Lọc giai đoạn" value={filters.reading_phase || ""} onChange={(event) => setFilter("reading_phase", event.target.value)} className={controlClass}><option value="">Tất cả</option>{Object.entries(READING_PHASE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="Lọc tiến độ đọc" value={filters.reading_status || ""} onChange={(event) => setFilter("reading_status", event.target.value as ResearchPaperFilters["reading_status"])} className={controlClass}><option value="">Mọi tiến độ</option>{Object.entries(READING_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="Lọc trạng thái ghi chú" value={filters.note_status || ""} onChange={(event) => setFilter("note_status", event.target.value as ResearchPaperFilters["note_status"])} className={controlClass}><option value="">Mọi ghi chú</option>{Object.entries(NOTE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="Lọc loại công bố" value={filters.venue_type || ""} onChange={(event) => setFilter("venue_type", event.target.value as ResearchPaperFilters["venue_type"])} className={controlClass}><option value="">Mọi loại</option>{Object.entries(VENUE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="Lọc chỉ mục" value={filters.indexing || ""} onChange={(event) => setFilter("indexing", event.target.value as ResearchPaperFilters["indexing"])} className={controlClass}><option value="">Mọi chỉ mục</option>{Object.entries(INDEXING_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <input aria-label="Lọc năm" type="number" min="0" max="9999" value={filters.year || ""} onChange={(event) => setFilter("year", event.target.value ? Number(event.target.value) : "")} placeholder="Năm" className={`${controlClass} w-24`} />
        <select aria-label="Sắp xếp" value={filters.sort} onChange={(event) => setFilter("sort", event.target.value as ResearchPaperFilters["sort"])} className={controlClass}><option value="reading_order">Thứ tự đọc</option><option value="updated_at">Mới cập nhật</option><option value="year">Năm</option><option value="priority">Ưu tiên</option><option value="relevance">Liên quan</option></select>
        <select aria-label="Thứ tự" value={filters.order} onChange={(event) => setFilter("order", event.target.value as "asc" | "desc")} className={controlClass}><option value="desc">Giảm dần</option><option value="asc">Tăng dần</option></select>
        <details className="relative"><summary className={`${controlClass} flex cursor-pointer list-none items-center gap-1`}><SlidersHorizontal className="h-3.5 w-3.5" />Cột</summary><div className="absolute right-0 z-20 mt-1 w-44 space-y-1 rounded-md border border-border bg-card p-2 shadow-lg">{Object.entries(columnLabels).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={columns[key as ColumnKey]} onChange={() => toggleColumn(key as ColumnKey)} />{label}</label>)}</div></details>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2 text-xs">
        <span>{selected.size} paper đã chọn</span>
        <Button size="sm" variant="outline" disabled={exporting || !selected.size} onClick={() => void exportSelected("bibtex")}><Download className="mr-1 h-3.5 w-3.5" />BibTeX</Button>
        <Button size="sm" variant="outline" disabled={exporting || !selected.size} onClick={() => void exportSelected("json")}><Download className="mr-1 h-3.5 w-3.5" />JSON</Button>
      </div>
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">{error}</p>}
      <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-card">
        {loading ? <div className="flex h-40 items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Đang tải papers...</div> : papers.length === 0 ? <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Chưa có paper phù hợp.</div> : (
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-muted"><tr><th className="p-2"><input aria-label="Chọn tất cả" type="checkbox" checked={papers.length > 0 && papers.every((paper) => selected.has(paper.id))} onChange={(event) => setSelected(event.target.checked ? new Set(papers.map((paper) => paper.id)) : new Set())} /></th>{columns.order && <th className="p-2">#</th>}<th className="p-2">Paper</th>{columns.phase && <th className="p-2">Giai đoạn</th>}{columns.authors && <th className="hidden p-2 lg:table-cell">Tác giả</th>}{columns.year && <th className="p-2">Năm</th>}{columns.venue && <th className="hidden p-2 md:table-cell">Nơi đăng</th>}{columns.tags && <th className="hidden p-2 xl:table-cell">Tags</th>}{columns.reading && <th className="p-2">Tiến độ</th>}{columns.notes && <th className="p-2">Ghi chú</th>}{columns.priority && <th className="p-2">Ưu tiên</th>}{columns.relevance && <th className="p-2">Liên quan</th>}<th className="p-2"><span className="sr-only">Mở</span></th></tr></thead>
            <tbody>{papers.map((paper) => <tr key={paper.id} className="border-t border-border hover:bg-muted/40"><td className="p-2"><input aria-label={`Chọn ${paper.title}`} type="checkbox" checked={selected.has(paper.id)} onChange={() => toggleSelected(paper.id)} /></td>{columns.order && <td className="p-2">{paper.reading_order ?? "—"}</td>}<td className="max-w-xs p-2 font-semibold"><PaperTitle paper={paper} onOpen={() => { setEditing(paper); setFormOpen(true) }} />{paper.uncertain_fields.length > 0 && <Badge variant="outline" className="ml-2 border-amber-400 text-amber-700">Không chắc chắn</Badge>}</td>{columns.phase && <td className="p-2">{paper.reading_phase ? READING_PHASE_LABELS[paper.reading_phase] || paper.reading_phase : "—"}</td>}{columns.authors && <td className="hidden max-w-48 truncate p-2 lg:table-cell" title={paper.authors.join(", ")}>{paper.authors.join(", ") || "—"}</td>}{columns.year && <td className="p-2">{paper.year || "—"}</td>}{columns.venue && <td className="hidden max-w-40 truncate p-2 md:table-cell">{paper.venue || "—"}</td>}{columns.tags && <td className="hidden max-w-48 p-2 xl:table-cell"><div className="flex flex-wrap gap-1">{paper.tags.slice(0, 3).map((tag) => <Badge key={tag} variant="secondary">{tag}</Badge>)}</div></td>}{columns.reading && <td className="p-2">{READING_STATUS_LABELS[paper.reading_status]}</td>}{columns.notes && <td className="p-2"><Badge variant={paper.note_status === "AI_DRAFT" ? "high" : paper.note_status === "VERIFIED" ? "success" : "outline"}>{NOTE_STATUS_LABELS[paper.note_status]}</Badge></td>}{columns.priority && <td className="p-2">P{paper.priority}</td>}{columns.relevance && <td className="p-2">{paper.relevance || "—"}</td>}<td className="p-2"><Button size="sm" variant="ghost" onClick={() => { setEditing(paper); setFormOpen(true) }} aria-label={`Mở ${paper.title}`}><Eye className="h-4 w-4" /></Button></td></tr>)}</tbody>
          </table>
        )}
      </div>
      <PaperFormDrawer open={formOpen} paper={editing} onClose={() => setFormOpen(false)} onSaved={saved} />
    </section>
  )
}
