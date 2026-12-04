import { useState, type ChangeEvent } from "react"
import { AlertTriangle, FileUp, Loader2, Upload } from "lucide-react"
import {
  api,
  type ReadingPlanPreviewResult,
  type ReadingPlanPreviewRow,
  type ResearchDuplicateMode,
  type ResearchImportFormat,
  type ResearchImportResult,
  type ResearchPreviewResult,
} from "@/services/api"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import { PaperFormDrawer } from "./PaperFormDrawer"
import { READING_PHASE_LABELS } from "./researchLabels"

type Choice = { include: boolean; duplicate_mode: ResearchDuplicateMode; overwrite_verified_notes: boolean }
const MAX_FILE_SIZE = 2 * 1024 * 1024
const controlClass = "rounded-md border border-border bg-background px-2 py-2 text-xs outline-none focus:ring-1 focus:ring-primary"

function phaseLabel(value: string | null): string {
  return value ? READING_PHASE_LABELS[value] || value : "—"
}

function readingPlanChanges(row: ReadingPlanPreviewRow): string[] {
  if (!row.item) return []
  if (!row.current) {
    return [
      row.item.reading_order == null ? null : `#${row.item.reading_order}`,
      row.item.reading_phase ? phaseLabel(row.item.reading_phase) : null,
      `P${row.item.priority ?? 2}`,
      row.item.relevance == null ? null : `Liên quan ${row.item.relevance}`,
    ].filter((value): value is string => Boolean(value))
  }

  const changes: string[] = []
  if (row.item.priority != null && row.item.priority !== row.current.priority) changes.push(`P${row.current.priority} → P${row.item.priority}`)
  if (row.item.relevance != null && row.item.relevance !== row.current.relevance) changes.push(`Liên quan ${row.current.relevance ?? "—"} → ${row.item.relevance}`)
  if (row.item.reading_order !== row.current.reading_order) changes.push(`Thứ tự ${row.current.reading_order ?? "—"} → ${row.item.reading_order ?? "—"}`)
  if (row.item.reading_phase !== row.current.reading_phase) changes.push(`${phaseLabel(row.current.reading_phase)} → ${phaseLabel(row.item.reading_phase)}`)
  return changes
}

export function ImportPanel({ onChanged }: { onChanged: () => void }) {
  const [tab, setTab] = useState<"paste" | "file" | "manual" | "reading_plan">("paste")
  const [format, setFormat] = useState<ResearchImportFormat>("auto")
  const [content, setContent] = useState("")
  const [fileName, setFileName] = useState("")
  const [preview, setPreview] = useState<ResearchPreviewResult | null>(null)
  const [choices, setChoices] = useState<Record<number, Choice>>({})
  const [result, setResult] = useState<ResearchImportResult | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [planContent, setPlanContent] = useState("")
  const [planFileName, setPlanFileName] = useState("")
  const [planPreview, setPlanPreview] = useState<ReadingPlanPreviewResult | null>(null)
  const [planChoices, setPlanChoices] = useState<Record<number, boolean>>({})
  const [planResult, setPlanResult] = useState<ResearchImportResult | null>(null)

  const resetPreview = () => { setPreview(null); setChoices({}); setResult(null) }
  const resetPlanPreview = () => { setPlanPreview(null); setPlanChoices({}); setPlanResult(null) }
  const choose = (index: number, patch: Partial<Choice>) => setChoices((current) => ({ ...current, [index]: { ...current[index], ...patch } }))

  const loadFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setError(null)
    if (file.size > MAX_FILE_SIZE) {
      setError("File vượt quá giới hạn 2 MB.")
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setContent(String(reader.result || ""))
      setFileName(file.name)
      setFormat(file.name.toLowerCase().endsWith(".bib") ? "bibtex" : "auto")
      resetPreview()
    }
    reader.onerror = () => setError("Không thể đọc file đã chọn.")
    reader.readAsText(file)
  }

  const loadPlanFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setError(null)
    if (file.size > MAX_FILE_SIZE) { setError("File vượt quá giới hạn 2 MB."); return }
    const reader = new FileReader()
    reader.onload = () => {
      setPlanContent(String(reader.result || ""))
      setPlanFileName(file.name)
      resetPlanPreview()
    }
    reader.onerror = () => setError("Không thể đọc file đã chọn.")
    reader.readAsText(file)
  }

  const runPreview = async () => {
    if (!content.trim()) { setError("Hãy nhập hoặc chọn dữ liệu trước khi xem trước."); return }
    setPending(true)
    setError(null)
    setResult(null)
    try {
      const next = await api.previewResearchImport(format, content)
      setPreview(next)
      setChoices(Object.fromEntries(next.rows.map((row) => [row.index, {
        include: Boolean(row.paper) && row.errors.length === 0 && row.duplicate?.kind !== "batch",
        duplicate_mode: "fill_empty",
        overwrite_verified_notes: false,
      }])))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể tạo bản xem trước")
    } finally {
      setPending(false)
    }
  }

  const commit = async () => {
    if (!preview) return
    setPending(true)
    setError(null)
    try {
      const committed = await api.commitResearchImport({
        format,
        content,
        rows: preview.rows.map((row) => ({ index: row.index, ...choices[row.index] })),
      })
      setResult(committed)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể xác nhận import")
    } finally {
      setPending(false)
    }
  }

  const runPlanPreview = async () => {
    if (!planContent.trim()) { setError("Hãy nhập hoặc chọn kế hoạch đọc trước khi xem trước."); return }
    setPending(true)
    setError(null)
    setPlanResult(null)
    try {
      const next = await api.previewReadingPlan(planContent)
      setPlanPreview(next)
      setPlanChoices(Object.fromEntries(next.rows.map((row) => [row.index, row.action !== "error"])))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể tạo bản xem trước kế hoạch đọc")
    } finally {
      setPending(false)
    }
  }

  const commitPlan = async () => {
    if (!planPreview) return
    setPending(true)
    setError(null)
    try {
      const committed = await api.commitReadingPlan(planContent, planPreview.rows.map((row) => ({ index: row.index, include: Boolean(planChoices[row.index]) })))
      setPlanResult(committed)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể áp dụng kế hoạch đọc")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-1 border-b border-border">
        {(["paste", "file", "manual"] as const).map((value) => <button key={value} type="button" onClick={() => setTab(value)} className={`border-b-2 px-4 py-2 text-sm font-semibold ${tab === value ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{value === "paste" ? "Dán JSON" : value === "file" ? "Upload file" : "Nhập tay"}</button>)}
        <button type="button" onClick={() => setTab("reading_plan")} className={`border-b-2 px-4 py-2 text-sm font-semibold ${tab === "reading_plan" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>Kế hoạch đọc</button>
      </div>
      {tab === "manual" ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center"><p className="mb-3 text-sm text-muted-foreground">Dùng cùng form với phần chi tiết paper.</p><Button onClick={() => setManualOpen(true)}>Mở form nhập tay</Button></div>
      ) : tab === "reading_plan" ? (
        <div className="space-y-3">
          <textarea rows={10} value={planContent} onChange={(event) => { setPlanContent(event.target.value); resetPlanPreview() }} placeholder="Dán JSON kế hoạch đọc schemaVersion 1.0-reading-plan..." className={`${controlClass} w-full font-mono`} />
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${controlClass} inline-flex cursor-pointer items-center gap-2 hover:bg-muted/30`}><FileUp className="h-4 w-4" />Chọn file .json{planFileName ? ` • ${planFileName}` : ""}<input type="file" accept=".json,application/json" onChange={loadPlanFile} className="sr-only" /></label>
            <Button onClick={() => void runPlanPreview()} disabled={pending || !planContent.trim()}><Upload className="mr-1 h-4 w-4" />Xem trước</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {tab === "paste" ? <textarea rows={10} value={content} onChange={(event) => { setContent(event.target.value); resetPreview() }} placeholder="Dán JSON do Gemini tạo hoặc dữ liệu BibTeX/CSL JSON..." className={`${controlClass} w-full font-mono`} /> : <label className="flex cursor-pointer flex-col items-center gap-3 rounded-lg border border-dashed border-border p-8 text-center hover:bg-muted/30"><FileUp className="h-8 w-8 text-primary" /><span className="text-sm font-semibold">Chọn file .json hoặc .bib</span><span className="text-xs text-muted-foreground">Tối đa 2 MB{fileName ? ` • ${fileName}` : ""}</span><input type="file" accept=".json,.bib,application/json,text/plain" onChange={loadFile} className="sr-only" /></label>}
          <div className="flex flex-wrap items-center gap-2"><label className="text-xs font-semibold">Định dạng</label><select value={format} onChange={(event) => { setFormat(event.target.value as ResearchImportFormat); resetPreview() }} className={controlClass}><option value="auto">Tự nhận diện</option><option value="json">JSON app</option><option value="bibtex">BibTeX</option><option value="csl">CSL JSON</option></select><Button onClick={() => void runPreview()} disabled={pending || !content.trim()}><Upload className="mr-1 h-4 w-4" />Xem trước</Button></div>
        </div>
      )}
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">{error}</p>}
      {tab !== "reading_plan" && preview && (
        <div className="space-y-3">
          <p className="text-sm font-semibold">{preview.valid}/{preview.total} dòng hợp lệ</p>
          <div className="overflow-auto rounded-md border border-border"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-muted"><tr><th className="p-2">Nhập</th><th className="p-2">Paper</th><th className="p-2">Trạng thái</th><th className="p-2">Lỗi / cảnh báo</th><th className="p-2">Xử lý trùng</th></tr></thead><tbody>{preview.rows.map((row) => {
            const choice = choices[row.index]
            const canOverwriteNotes = row.duplicate && (row.duplicate.note_status === "VERIFIED" || row.duplicate.note_status === "MANUAL") && choice?.duplicate_mode === "overwrite"
            return <tr key={row.index} className="border-t border-border align-top"><td className="p-2"><input type="checkbox" aria-label={`Nhập dòng ${row.index + 1}`} checked={choice?.include || false} disabled={!row.paper || row.errors.length > 0} onChange={(event) => choose(row.index, { include: event.target.checked })} /></td><td className="max-w-xs p-2"><span className="font-semibold">#{row.index + 1} {row.paper?.title || "Dòng không hợp lệ"}</span></td><td className="p-2"><div className="flex flex-wrap gap-1">{row.note_status === "AI_DRAFT" && <Badge variant="high">AI nháp</Badge>}{row.duplicate && <Badge variant="destructive">Trùng</Badge>}{row.paper?.uncertain_fields?.length ? <Badge variant="outline" className="border-amber-400">Có trường không chắc chắn</Badge> : null}</div></td><td className="max-w-sm p-2">{row.errors.map((item, index) => <p key={`e-${index}`} className="text-red-600">{item.field}: {item.message}</p>)}{row.warnings.map((warning, index) => <p key={`w-${index}`} className="flex gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{warning}</p>)}</td><td className="p-2">{row.duplicate ? <div className="space-y-2"><select value={choice?.duplicate_mode || "fill_empty"} onChange={(event) => choose(row.index, { duplicate_mode: event.target.value as ResearchDuplicateMode, overwrite_verified_notes: false })} className={controlClass}><option value="skip">Bỏ qua</option><option value="fill_empty">Chỉ điền trường trống</option><option value="overwrite">Ghi đè</option></select>{canOverwriteNotes && <label className="flex max-w-56 items-start gap-2"><input type="checkbox" checked={choice.overwrite_verified_notes} onChange={(event) => choose(row.index, { overwrite_verified_notes: event.target.checked })} />Ghi đè cả ghi chú đã xác nhận</label>}</div> : "—"}</td></tr>
          })}</tbody></table></div>
          <Button onClick={() => void commit()} disabled={pending || !Object.values(choices).some((choice) => choice.include)}>{pending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Xác nhận import</Button>
        </div>
      )}
      {tab !== "reading_plan" && result && <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-200"><strong>Đã xử lý:</strong> tạo {result.created}, cập nhật {result.updated}, bỏ qua {result.skipped}.{result.errors.length > 0 && <ul className="mt-2 list-disc pl-5">{result.errors.map((item) => <li key={`${item.index}-${item.message}`}>Dòng {item.index + 1}: {item.message}</li>)}</ul>}</div>}
      {tab === "reading_plan" && planPreview && (
        <div className="space-y-3">
          <p className="text-sm font-semibold">{planPreview.valid}/{planPreview.total} dòng hợp lệ</p>
          <div className="overflow-auto rounded-md border border-border"><table className="w-full min-w-[900px] text-left text-xs"><thead className="bg-muted"><tr><th className="p-2">Áp dụng</th><th className="p-2">#</th><th className="p-2">Paper</th><th className="p-2">Hành động</th><th className="p-2">Thay đổi</th><th className="p-2">Lỗi / cảnh báo</th></tr></thead><tbody>{planPreview.rows.map((row) => {
            const changes = readingPlanChanges(row)
            const matchLabel = row.match?.kind === "doi" ? "DOI" : row.match?.kind === "arxiv" ? "arXiv" : "tên"
            return <tr key={row.index} className="border-t border-border align-top"><td className="p-2"><input type="checkbox" aria-label={`Áp dụng dòng ${row.index + 1}`} checked={Boolean(planChoices[row.index])} disabled={row.action === "error"} onChange={(event) => setPlanChoices((current) => ({ ...current, [row.index]: event.target.checked }))} /></td><td className="p-2">{row.item?.reading_order ?? "—"}</td><td className="max-w-xs p-2 font-semibold">{row.item?.title || `Dòng ${row.index + 1}`}</td><td className="p-2">{row.action === "update" ? <Badge variant="high">Cập nhật · khớp {matchLabel}</Badge> : row.action === "create" ? <Badge variant="success">Tạo mới</Badge> : <Badge variant="destructive">Lỗi</Badge>}</td><td className="max-w-xs p-2">{changes.length > 0 ? changes.map((change) => <p key={change}>{change}</p>) : "—"}</td><td className="max-w-sm p-2">{row.errors.map((item, index) => <p key={`e-${index}`} className="text-red-600">{item.field}: {item.message}</p>)}{row.warnings.map((warning, index) => <p key={`w-${index}`} className="flex gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{warning}</p>)}</td></tr>
          })}</tbody></table></div>
          <Button onClick={() => void commitPlan()} disabled={pending || !Object.values(planChoices).some(Boolean)}>{pending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Áp dụng</Button>
        </div>
      )}
      {tab === "reading_plan" && planResult && <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-200"><strong>Đã áp dụng:</strong> cập nhật {planResult.updated}, tạo mới {planResult.created}, bỏ qua {planResult.skipped}, lỗi {planResult.errors.length}.{planResult.errors.length > 0 && <ul className="mt-2 list-disc pl-5">{planResult.errors.map((item) => <li key={`${item.index}-${item.message}`}>Dòng {item.index + 1}: {item.message}</li>)}</ul>}</div>}
      <PaperFormDrawer open={manualOpen} onClose={() => setManualOpen(false)} onSaved={() => onChanged()} />
    </section>
  )
}
