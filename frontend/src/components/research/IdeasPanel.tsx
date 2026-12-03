import { useMemo, useState, type FormEvent } from "react"
import { Lightbulb, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import {
  api,
  type ResearchIdea,
  type ResearchIdeaPayload,
  type ResearchIdeaStatus,
  type ResearchPaper,
} from "@/services/api"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog"
import { MarkdownView } from "./MarkdownView"
import { IDEA_STATUS_LABELS } from "./researchLabels"

type Source = { paper: ResearchPaper; field: "limitations" | "future_work"; content: string }
const controlClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary"

export function IdeasPanel({ papers, ideas, onChanged }: { papers: ResearchPaper[]; ideas: ResearchIdea[]; onChanged: () => void }) {
  const [tag, setTag] = useState("")
  const [editing, setEditing] = useState<ResearchIdea | null>(null)
  const [draft, setDraft] = useState<ResearchIdeaPayload>({ title: "", description: "", status: "NEW", paper_ids: [], source_field: null })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState<ResearchIdea | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sources = useMemo(() => papers.flatMap((paper) => ([
    paper.limitations?.trim() ? { paper, field: "limitations" as const, content: paper.limitations } : null,
    paper.future_work?.trim() ? { paper, field: "future_work" as const, content: paper.future_work } : null,
  ].filter(Boolean) as Source[])).filter((source) => !tag || source.paper.tags.some((item) => item.toLowerCase().includes(tag.toLowerCase()))), [papers, tag])

  const openSource = (source: Source) => {
    setEditing(null)
    setDraft({ title: `Ý tưởng từ: ${source.paper.title}`, description: source.content, status: "NEW", paper_ids: [source.paper.id], source_field: source.field })
    setError(null)
    setDialogOpen(true)
  }
  const openEdit = (idea: ResearchIdea) => {
    setEditing(idea)
    setDraft({ title: idea.title, description: idea.description, status: idea.status, paper_ids: idea.paper_ids || [], source_field: idea.source_field })
    setError(null)
    setDialogOpen(true)
  }
  const save = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      if (editing) await api.updateResearchIdea(editing.id, draft)
      else await api.createResearchIdea(draft)
      setDialogOpen(false)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể lưu ý tưởng")
    } finally {
      setPending(false)
    }
  }
  const changeStatus = async (idea: ResearchIdea, status: ResearchIdeaStatus) => {
    setError(null)
    try {
      await api.updateResearchIdea(idea.id, { status })
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể đổi trạng thái")
    }
  }
  const remove = async () => {
    if (!deleting) return
    setPending(true)
    setError(null)
    try {
      await api.deleteResearchIdea(deleting.id)
      setDeleting(null)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể xoá ý tưởng")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-6">
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">{error}</p>}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">Nguồn ý tưởng</h2><p className="text-xs text-muted-foreground">Hạn chế và hướng phát triển từ các paper.</p></div><input aria-label="Lọc nguồn theo tag" value={tag} onChange={(event) => setTag(event.target.value)} placeholder="Lọc theo tag" className={`${controlClass} w-40`} /></div>
        {sources.length === 0 ? <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Chưa có limitations/futureWork phù hợp.</p> : <div className="grid gap-3 lg:grid-cols-2">{sources.map((source) => <article key={`${source.paper.id}-${source.field}`} className="rounded-lg border border-border bg-card p-4"><div className="mb-3 flex flex-wrap items-center gap-2"><Badge variant="outline">{source.field === "limitations" ? "Hạn chế" : "Hướng phát triển"}</Badge><span className="text-xs text-muted-foreground">{source.paper.year || "Chưa rõ năm"}</span>{source.paper.tags.map((item) => <Badge key={item} variant="secondary">{item}</Badge>)}</div><h3 className="mb-2 text-sm font-bold">{source.paper.title}</h3><MarkdownView className="max-h-44 overflow-auto">{source.content}</MarkdownView><Button size="sm" className="mt-3" onClick={() => openSource(source)}><Plus className="mr-1 h-3.5 w-3.5" />Tạo ý tưởng</Button></article>)}</div>}
      </div>
      <div className="space-y-3"><div className="flex items-center gap-2"><Lightbulb className="h-5 w-5 text-primary" /><h2 className="font-bold">Research Ideas</h2></div><div className="grid gap-3 xl:grid-cols-4">{(Object.keys(IDEA_STATUS_LABELS) as ResearchIdeaStatus[]).map((status) => <div key={status} className="rounded-lg border border-border bg-muted/20 p-3"><h3 className="mb-3 text-sm font-bold">{IDEA_STATUS_LABELS[status]} <span className="text-muted-foreground">({ideas.filter((idea) => idea.status === status).length})</span></h3><div className="space-y-2">{ideas.filter((idea) => idea.status === status).map((idea) => <article key={idea.id} className="rounded-md border border-border bg-card p-3"><p className="text-sm font-semibold">{idea.title}</p>{idea.description && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{idea.description}</p>}<select aria-label={`Trạng thái ${idea.title}`} value={idea.status} onChange={(event) => void changeStatus(idea, event.target.value as ResearchIdeaStatus)} className={`${controlClass} mt-3 text-xs`}>{Object.entries(IDEA_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><div className="mt-2 flex gap-1"><Button size="sm" variant="ghost" onClick={() => openEdit(idea)}><Pencil className="h-3.5 w-3.5" /><span className="sr-only">Sửa</span></Button><Button size="sm" variant="ghost" onClick={() => setDeleting(idea)}><Trash2 className="h-3.5 w-3.5 text-red-600" /><span className="sr-only">Xoá</span></Button></div></article>)}</div></div>)}</div></div>
      <Dialog open={dialogOpen} onOpenChange={(next) => !pending && setDialogOpen(next)}><DialogContent><DialogHeader><DialogTitle>{editing ? "Sửa ý tưởng" : "Tạo ý tưởng"}</DialogTitle><DialogDescription>Ý tưởng được lưu cùng paper nguồn nếu được tạo từ Mỏ đề tài.</DialogDescription></DialogHeader><form onSubmit={save} className="space-y-3"><label className="block space-y-1 text-xs font-semibold">Tiêu đề *<input required value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} className={controlClass} /></label><label className="block space-y-1 text-xs font-semibold">Mô tả<textarea rows={7} value={draft.description || ""} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className={controlClass} /></label><label className="block space-y-1 text-xs font-semibold">Trạng thái<select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as ResearchIdeaStatus }))} className={controlClass}>{Object.entries(IDEA_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{error && <p role="alert" className="text-xs text-red-600">{error}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={pending}>Huỷ</Button><Button type="submit" disabled={pending}>{pending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Lưu ý tưởng</Button></DialogFooter></form></DialogContent></Dialog>
      <Dialog open={Boolean(deleting)} onOpenChange={(next) => !pending && !next && setDeleting(null)}><DialogContent><DialogHeader><DialogTitle>Xoá “{deleting?.title}”?</DialogTitle><DialogDescription>Thao tác này không xoá paper liên kết.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleting(null)} disabled={pending}>Huỷ</Button><Button variant="destructive" onClick={() => void remove()} disabled={pending}>Xoá ý tưởng</Button></DialogFooter></DialogContent></Dialog>
    </section>
  )
}
