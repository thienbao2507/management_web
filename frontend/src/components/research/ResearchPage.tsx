import { useCallback, useEffect, useState } from "react"
import { FlaskConical, Loader2, RefreshCw } from "lucide-react"
import { api, type ResearchIdea, type ResearchPaper } from "@/services/api"
import { Button } from "@/components/ui/Button"
import { IdeasPanel } from "./IdeasPanel"
import { ImportPanel } from "./ImportPanel"
import { PaperList } from "./PaperList"
import { ResearchDashboard } from "./ResearchDashboard"

type ResearchTab = "papers" | "import" | "ideas" | "dashboard"
const TAB_KEY = "research.active-tab"
const tabs: { key: ResearchTab; label: string }[] = [
  { key: "papers", label: "Paper" },
  { key: "import", label: "Import" },
  { key: "ideas", label: "Mỏ đề tài" },
  { key: "dashboard", label: "Dashboard" },
]

function readTab(): ResearchTab {
  try {
    const stored = localStorage.getItem(TAB_KEY)
    return tabs.some((tab) => tab.key === stored) ? stored as ResearchTab : "papers"
  } catch {
    return "papers"
  }
}

export function ResearchPage() {
  const [tab, setTab] = useState<ResearchTab>(readTab)
  const [papers, setPapers] = useState<ResearchPaper[]>([])
  const [ideas, setIdeas] = useState<ResearchIdea[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    Promise.all([api.getResearchPapers({}, controller.signal), api.getResearchIdeas(controller.signal)])
      .then(([paperItems, ideaItems]) => { setPapers(paperItems); setIdeas(ideaItems) })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Không thể tải Research Hub") })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [revision])

  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  const selectTab = (next: ResearchTab) => {
    setTab(next)
    try { localStorage.setItem(TAB_KEY, next) } catch { /* storage unavailable */ }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background/80">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><FlaskConical className="h-5 w-5" /></span><div><h1 className="font-bold">Research Hub</h1><p className="text-xs text-muted-foreground">Quản lý paper, ghi chú và ý tưởng nghiên cứu.</p></div></div><Button size="sm" variant="outline" onClick={refresh} disabled={loading}><RefreshCw className={`mr-1 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Làm mới</Button></header>
      <nav aria-label="Research Hub" className="flex overflow-x-auto border-b border-border px-4 sm:px-6">{tabs.map((item) => <button key={item.key} type="button" onClick={() => selectTab(item.key)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold ${tab === item.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{item.label}</button>)}</nav>
      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        {error && <p role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">{error}</p>}
        {loading && (tab === "ideas" || tab === "dashboard") ? <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Đang tải dữ liệu...</div> : tab === "papers" ? <PaperList onChanged={refresh} /> : tab === "import" ? <ImportPanel onChanged={refresh} /> : tab === "ideas" ? <IdeasPanel papers={papers} ideas={ideas} onChanged={refresh} /> : <ResearchDashboard papers={papers} ideas={ideas} />}
      </div>
    </div>
  )
}
