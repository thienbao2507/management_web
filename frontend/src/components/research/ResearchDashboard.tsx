import type { ResearchIdea, ResearchIdeaStatus, ResearchNoteStatus, ResearchPaper, ResearchReadingStatus } from "@/services/api"
import { IDEA_STATUS_LABELS, NOTE_STATUS_LABELS, READING_STATUS_LABELS } from "./researchLabels"

function StatGroup({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  return <section><h2 className="mb-3 text-sm font-bold">{title}</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((item) => <div key={item.label} className="rounded-lg border border-border bg-card p-4 shadow-sm"><p className="text-2xl font-bold text-primary">{item.value}</p><p className="mt-1 text-xs text-muted-foreground">{item.label}</p></div>)}</div></section>
}

export function ResearchDashboard({ papers, ideas }: { papers: ResearchPaper[]; ideas: ResearchIdea[] }) {
  const reading = (Object.keys(READING_STATUS_LABELS) as ResearchReadingStatus[]).map((key) => ({ label: READING_STATUS_LABELS[key], value: papers.filter((paper) => paper.reading_status === key).length }))
  const notes = (Object.keys(NOTE_STATUS_LABELS) as ResearchNoteStatus[]).map((key) => ({ label: NOTE_STATUS_LABELS[key], value: papers.filter((paper) => paper.note_status === key).length }))
  const ideaStats = (Object.keys(IDEA_STATUS_LABELS) as ResearchIdeaStatus[]).map((key) => ({ label: IDEA_STATUS_LABELS[key], value: ideas.filter((idea) => idea.status === key).length }))
  return <div className="space-y-7"><div className="rounded-lg border border-primary/20 bg-primary/5 p-5"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Tổng quan</p><p className="mt-1 text-3xl font-bold">{papers.length} paper</p><p className="text-sm text-muted-foreground">{ideas.length} ý tưởng nghiên cứu</p></div><StatGroup title="Tiến độ đọc" items={reading} /><StatGroup title="Trạng thái ghi chú" items={notes} /><StatGroup title="Ý tưởng" items={ideaStats} /></div>
}
