import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Trash2 } from "lucide-react"
import { api, type ResearchPaper, type ResearchPaperInput } from "@/services/api"
import { Button } from "@/components/ui/Button"
import { Drawer, DrawerContent } from "@/components/ui/Drawer"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog"
import { MarkdownView } from "./MarkdownView"
import {
  INDEXING_LABELS,
  NOTE_FIELDS,
  READING_PHASE_LABELS,
  READING_STATUS_LABELS,
  VENUE_TYPE_LABELS,
  type ResearchNoteField,
} from "./researchLabels"

type PaperDraft = Omit<ResearchPaperInput, "authors" | "tags" | "year" | "relevance" | "reading_order" | "estimated_minutes" | "depends_on"> & {
  authors: string
  tags: string
  year: string
  relevance: string
  reading_order: string
  estimated_minutes: string
  depends_on: string
}

const emptyDraft: PaperDraft = {
  title: "", authors: "", year: "", venue: "", venue_type: null, abstract: "", indexing: "UNKNOWN",
  quartile: null, doi: "", url: "", arxiv_id: "", pdf_url: "", code_url: "", tags: "",
  reading_status: "TO_READ", priority: 2, relevance: "", problem: "", method: "", dataset: "",
  results: "", limitations: "", future_work: "", my_ideas: "", notes: "", zotero_key: "",
  reading_order: "", reading_phase: null, target_pass: null, estimated_minutes: "", read_for: "",
  reading_reason: "", depends_on: "",
}

function toDraft(paper?: ResearchPaper | null): PaperDraft {
  if (!paper) return { ...emptyDraft }
  return {
    title: paper.title,
    authors: paper.authors.join(", "),
    year: paper.year == null ? "" : String(paper.year),
    venue: paper.venue || "",
    venue_type: paper.venue_type,
    abstract: paper.abstract || "",
    indexing: paper.indexing,
    quartile: paper.quartile,
    doi: paper.doi || "",
    url: paper.url || "",
    arxiv_id: paper.arxiv_id || "",
    pdf_url: paper.pdf_url || "",
    code_url: paper.code_url || "",
    tags: paper.tags.join(", "),
    reading_status: paper.reading_status,
    reading_order: paper.reading_order == null ? "" : String(paper.reading_order),
    reading_phase: paper.reading_phase,
    target_pass: paper.target_pass,
    estimated_minutes: paper.estimated_minutes == null ? "" : String(paper.estimated_minutes),
    read_for: paper.read_for || "",
    reading_reason: paper.reading_reason || "",
    depends_on: paper.depends_on.join("\n"),
    priority: paper.priority,
    relevance: paper.relevance == null ? "" : String(paper.relevance),
    problem: paper.problem || "",
    method: paper.method || "",
    dataset: paper.dataset || "",
    results: paper.results || "",
    limitations: paper.limitations || "",
    future_work: paper.future_work || "",
    my_ideas: paper.my_ideas || "",
    notes: paper.notes || "",
    zotero_key: paper.zotero_key || "",
  }
}

function splitList(value: string): string[] {
  return value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean)
}

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

function Field({ label, uncertain, children }: { label: string; uncertain?: boolean; children: ReactNode }) {
  return (
    <label className={`space-y-1 rounded-md ${uncertain ? "border border-amber-400 bg-amber-50 p-2 dark:bg-amber-950/20" : ""}`}>
      <span className="flex items-center gap-2 text-xs font-semibold">
        {label}
        {uncertain && <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">Không chắc chắn</span>}
      </span>
      {children}
    </label>
  )
}

const controlClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary"

export function PaperFormDrawer({
  open,
  paper,
  onClose,
  onSaved,
}: {
  open: boolean
  paper?: ResearchPaper | null
  onClose: () => void
  onSaved: (paper: ResearchPaper | null) => void
}) {
  const [draft, setDraft] = useState<PaperDraft>(emptyDraft)
  const [noteMode, setNoteMode] = useState<Record<ResearchNoteField, "edit" | "view">>(() => Object.fromEntries(NOTE_FIELDS.map(([key]) => [key, "edit"])) as Record<ResearchNoteField, "edit" | "view">)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setDraft(toDraft(paper))
    setNoteMode(Object.fromEntries(NOTE_FIELDS.map(([key]) => [key, paper ? "view" : "edit"])) as Record<ResearchNoteField, "edit" | "view">)
    setError(null)
    setConfirmDelete(false)
  }, [open, paper])

  const set = <K extends keyof PaperDraft>(key: K, value: PaperDraft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const uncertain = (field: string) => paper?.uncertain_fields.includes(field)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    const payload: ResearchPaperInput = {
      ...draft,
      title: draft.title.trim(),
      authors: splitList(draft.authors),
      tags: splitList(draft.tags),
      year: draft.year ? Number(draft.year) : null,
      relevance: draft.relevance ? Number(draft.relevance) : null,
      reading_order: draft.reading_order ? Number(draft.reading_order) : null,
      estimated_minutes: draft.estimated_minutes ? Number(draft.estimated_minutes) : null,
      depends_on: draft.depends_on.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    }
    try {
      const saved = paper ? await api.updateResearchPaper(paper.id, payload) : await api.createResearchPaper(payload)
      onSaved(saved)
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể lưu paper")
    } finally {
      setPending(false)
    }
  }

  const verify = async () => {
    if (!paper) return
    setPending(true)
    setError(null)
    try {
      onSaved(await api.verifyResearchPaper(paper.id))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể xác nhận ghi chú")
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    if (!paper) return
    setPending(true)
    setError(null)
    try {
      await api.deleteResearchPaper(paper.id)
      setConfirmDelete(false)
      onSaved(null)
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể xoá paper")
      setConfirmDelete(false)
    } finally {
      setPending(false)
    }
  }

  const links = paper ? [
    ["DOI", paper.doi ? safeHttpUrl(`https://doi.org/${paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")}`) : null],
    ["URL", safeHttpUrl(paper.url)],
    ["arXiv", paper.arxiv_id ? safeHttpUrl(`https://arxiv.org/abs/${paper.arxiv_id}`) : null],
    ["PDF", safeHttpUrl(paper.pdf_url)],
    ["Code", safeHttpUrl(paper.code_url)],
  ].filter(([, href]) => href) as [string, string][] : []

  return (
    <>
      <Drawer open={open} onOpenChange={(next) => !next && !pending && onClose()}>
        <DrawerContent className="overflow-y-auto sm:max-w-2xl">
          <DialogTitle>{paper ? "Chi tiết paper" : "Thêm paper"}</DialogTitle>
          <DialogDescription>{paper ? "Xem và cập nhật metadata, tiến độ đọc và ghi chú." : "Nhập paper thủ công."}</DialogDescription>
          {paper?.note_status === "AI_DRAFT" && (
            <div className="mt-4 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/20 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4" /> Ghi chú do AI tạo — cần kiểm tra
            </div>
          )}
          {links.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{links.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-primary hover:bg-muted">{label}<ExternalLink className="h-3 w-3" /></a>)}</div>}
          <form onSubmit={submit} className="mt-5 space-y-5">
            <Field label="Tiêu đề *" uncertain={uncertain("title")}><input required value={draft.title} onChange={(event) => set("title", event.target.value)} className={controlClass} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tác giả (cách nhau bằng dấu phẩy)" uncertain={uncertain("authors")}><input value={draft.authors} onChange={(event) => set("authors", event.target.value)} className={controlClass} /></Field>
              <Field label="Tags (cách nhau bằng dấu phẩy)" uncertain={uncertain("tags")}><input value={draft.tags} onChange={(event) => set("tags", event.target.value)} className={controlClass} /></Field>
              <Field label="Năm" uncertain={uncertain("year")}><input type="number" min="0" max="9999" value={draft.year} onChange={(event) => set("year", event.target.value)} className={controlClass} /></Field>
              <Field label="Nơi công bố" uncertain={uncertain("venue")}><input value={draft.venue || ""} onChange={(event) => set("venue", event.target.value)} className={controlClass} /></Field>
              <Field label="Loại công bố" uncertain={uncertain("venue_type")}><select value={draft.venue_type || ""} onChange={(event) => set("venue_type", (event.target.value || null) as PaperDraft["venue_type"])} className={controlClass}><option value="">Chưa chọn</option>{Object.entries(VENUE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Chỉ mục" uncertain={uncertain("indexing")}><select value={draft.indexing} onChange={(event) => set("indexing", event.target.value as PaperDraft["indexing"])} className={controlClass}>{Object.entries(INDEXING_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Quartile" uncertain={uncertain("quartile")}><select value={draft.quartile || ""} onChange={(event) => set("quartile", (event.target.value || null) as PaperDraft["quartile"])} className={controlClass}><option value="">Chưa chọn</option>{["Q1", "Q2", "Q3", "Q4"].map((value) => <option key={value}>{value}</option>)}</select></Field>
              <Field label="Tiến độ đọc"><select value={draft.reading_status} onChange={(event) => set("reading_status", event.target.value as PaperDraft["reading_status"])} className={controlClass}>{Object.entries(READING_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Ưu tiên (1–3)"><input type="number" min="1" max="3" value={draft.priority} onChange={(event) => set("priority", Number(event.target.value) as 1 | 2 | 3)} className={controlClass} /></Field>
              <Field label="Mức liên quan (1–5)"><input type="number" min="1" max="5" value={draft.relevance} onChange={(event) => set("relevance", event.target.value)} className={controlClass} /></Field>
              <Field label="DOI" uncertain={uncertain("doi")}><input value={draft.doi || ""} onChange={(event) => set("doi", event.target.value)} className={controlClass} /></Field>
              <Field label="Citation key"><input value={draft.zotero_key || ""} onChange={(event) => set("zotero_key", event.target.value)} className={controlClass} /></Field>
              {[(["url", "URL"]), (["arxiv_id", "arXiv ID"]), (["pdf_url", "PDF URL"]), (["code_url", "Code URL"])] .map(([key, label]) => <Field key={key} label={label} uncertain={uncertain(key)}><input value={(draft[key as keyof PaperDraft] as string | null) || ""} onChange={(event) => set(key as keyof PaperDraft, event.target.value as never)} className={controlClass} /></Field>)}
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <h3 className="text-sm font-bold">Kế hoạch đọc</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Thứ tự"><input type="number" min="1" max="10000" value={draft.reading_order} onChange={(event) => set("reading_order", event.target.value)} className={controlClass} /></Field>
                <Field label="Giai đoạn"><select value={draft.reading_phase || ""} onChange={(event) => set("reading_phase", event.target.value || null)} className={controlClass}><option value="">—</option>{draft.reading_phase && !READING_PHASE_LABELS[draft.reading_phase] && <option value={draft.reading_phase}>{draft.reading_phase}</option>}{Object.entries(READING_PHASE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
                <Field label="Mục tiêu"><select value={draft.target_pass || ""} onChange={(event) => set("target_pass", (event.target.value || null) as PaperDraft["target_pass"])} className={controlClass}><option value="">—</option>{(["PASS_1", "PASS_2", "PASS_3", "DONE"] as const).map((value) => <option key={value} value={value}>{READING_STATUS_LABELS[value]}</option>)}</select></Field>
                <Field label="Thời gian (phút)"><input type="number" min="1" max="1440" value={draft.estimated_minutes} onChange={(event) => set("estimated_minutes", event.target.value)} className={controlClass} /></Field>
                <Field label="Đọc để"><input value={draft.read_for || ""} onChange={(event) => set("read_for", event.target.value)} className={controlClass} /></Field>
              </div>
              <Field label="Lý do"><textarea rows={3} value={draft.reading_reason || ""} onChange={(event) => set("reading_reason", event.target.value)} className={controlClass} /></Field>
              <Field label="Đọc sau các bài (mỗi dòng một tiêu đề)"><textarea rows={4} value={draft.depends_on} onChange={(event) => set("depends_on", event.target.value)} className={controlClass} /></Field>
            </div>
            <Field label="Tóm tắt" uncertain={uncertain("abstract")}><textarea rows={5} value={draft.abstract || ""} onChange={(event) => set("abstract", event.target.value)} className={controlClass} /></Field>
            <div className="space-y-4 border-t border-border pt-4">
              <h3 className="text-sm font-bold">Ghi chú Markdown</h3>
              {NOTE_FIELDS.map(([key, label]) => (
                <Field key={key} label={label} uncertain={uncertain(key)}>
                  <div className="mb-1 flex gap-1">
                    <button type="button" onClick={() => setNoteMode((current) => ({ ...current, [key]: "edit" }))} className={`rounded px-2 py-1 text-[11px] ${noteMode[key] === "edit" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Sửa</button>
                    <button type="button" onClick={() => setNoteMode((current) => ({ ...current, [key]: "view" }))} className={`rounded px-2 py-1 text-[11px] ${noteMode[key] === "view" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Xem</button>
                  </div>
                  {noteMode[key] === "edit" ? <textarea rows={5} value={draft[key] || ""} onChange={(event) => set(key, event.target.value)} className={controlClass} /> : <div className="min-h-24 rounded-md border border-border bg-muted/30 p-3"><MarkdownView>{draft[key]}</MarkdownView></div>}
                </Field>
              ))}
            </div>
            {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
              <div className="flex gap-2">
                {paper && <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)} disabled={pending}><Trash2 className="mr-1 h-4 w-4" />Xoá</Button>}
                {paper && paper.note_status !== "VERIFIED" && <Button type="button" variant="outline" onClick={() => void verify()} disabled={pending}><CheckCircle2 className="mr-1 h-4 w-4" />Xác nhận đã đọc & sửa</Button>}
              </div>
              <div className="flex gap-2"><Button type="button" variant="outline" onClick={onClose} disabled={pending}>Huỷ</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Lưu</Button></div>
            </div>
          </form>
        </DrawerContent>
      </Drawer>
      <Dialog open={confirmDelete} onOpenChange={(next) => !pending && setConfirmDelete(next)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Xoá “{paper?.title}”?</DialogTitle><DialogDescription>Paper và các liên kết ý tưởng liên quan sẽ bị xoá vĩnh viễn.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={pending}>Huỷ</Button><Button variant="destructive" onClick={() => void remove()} disabled={pending}>Xoá paper</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
