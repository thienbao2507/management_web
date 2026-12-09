export interface ApiSubtask {
  id: string
  task_id: string
  title: string
  is_completed: boolean
  position: number
  created_at: string
}

export interface ApiTask {
  id: string
  project_id: string
  sprint_id?: string | null
  assignee_id?: string | null
  assignee?: ApiUser | null
  task_key: string
  title: string
  description?: string | null
  category: string
  status: "backlog" | "todo" | "in_progress" | "done"
  priority: "low" | "medium" | "high" | "urgent"
  position: number
  assignee_name?: string | null
  assignee_avatar?: string | null
  assignee_initials?: string | null
  assignee_email?: string | null
  due_date?: string | null
  start_date?: string | null
  weight: number
  is_blocked: boolean
  blocker_reason?: string | null
  thumbnail?: string | null
  created_at: string
  updated_at: string
  subtasks: ApiSubtask[]
}

export type AvatarKey = "owl" | "fish" | "cat" | "panda" | "hedgehog" | "robot"
export interface ApiUser {
  id: string
  display_name: string
  email: string | null
  job_title: string | null
  default_avatar_key: AvatarKey
  custom_avatar_url: string | null
  role: "admin" | "user"
  is_active: boolean
  created_at: string
  updated_at: string
}
export interface ApiAdminUser extends ApiUser {
  last_login_at: string | null
}
export interface UserPayload { display_name: string; email?: string | null; job_title?: string | null; custom_avatar_url?: string | null }
export interface ApiMember { project_id: string; user_id: string; created_at: string; user: ApiUser }
export interface ApiSprint { id: string; project_id: string; name: string; status: string; goal: string | null; start_date: string | null; end_date: string | null; created_at: string }
export interface UserListResponse { items: ApiAdminUser[]; total: number; page: number; page_size: number }
export interface AuthSessionResponse { user: ApiUser; csrf_header: string; authenticated?: boolean }
export interface RegisterResponse { status: "pending_verification" | "completed"; message: string; email_delivery?: "sent" | "failed" | "not_configured" }
export interface AuthStatus { ready: boolean; registration_available: boolean; message: string | null }

export interface ApiWorkspace {
  id: string
  owner_user_id: string
  name: string
  description: string | null
  workspace_type: "personal"
  created_at: string
  updated_at: string
}

export interface WorkspacePayload {
  name: string
  description?: string | null
}

export interface UserBackground {
  image: string
  dim: number
  updated_at: string
}

export type FeedbackCategory = "bug" | "feature" | "other"
export type FeedbackStatus = "new" | "in_progress" | "done" | "rejected"

export interface FeedbackPayload {
  category: FeedbackCategory
  content: string
  images: string[]
}

export interface ApiFeedback {
  id: string
  category: FeedbackCategory
  created_at: string
}

export interface AdminFeedbackUser {
  id: string
  display_name: string
  email: string
}

export interface AdminFeedbackSummary {
  id: string
  category: FeedbackCategory
  content: string
  status: FeedbackStatus
  admin_note: string | null
  image_count: number
  created_at: string
  updated_at: string
  user: AdminFeedbackUser | null
}

export interface AdminFeedbackDetail extends AdminFeedbackSummary {
  images: string[]
}

export interface FeedbackStatusCounts {
  new: number
  in_progress: number
  done: number
  rejected: number
}

export interface AdminFeedbackListResponse {
  items: AdminFeedbackSummary[]
  total: number
  page: number
  page_size: number
  counts: FeedbackStatusCounts
}

export interface MyFeedback {
  id: string
  category: FeedbackCategory
  content: string
  status: FeedbackStatus
  created_at: string
  updated_at: string
}

export interface MyFeedbackListResponse {
  items: MyFeedback[]
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

export class WhiteboardConflictError extends ApiError {
  constructor(message = "Whiteboard đã bị người khác thay đổi") {
    super(message, 409)
    this.name = "WhiteboardConflictError"
  }
}

export interface ApiProject {
  id: string
  workspace_id?: string | null
  key: string
  name: string
  description?: string | null
  status: string
  priority: string
  start_date?: string | null
  due_date?: string | null
  is_archived: boolean
  created_at: string
  updated_at: string
  tasks_count?: number
}

export interface ApiWhiteboardSummary {
  id: string
  project_id: string
  title: string
  version: number
  created_at: string
  updated_at: string
  updated_by_name: string | null
}

export interface ApiWhiteboardDetail extends ApiWhiteboardSummary {
  scene: Record<string, unknown>
}

export interface ApiWhiteboardSceneResult {
  id: string
  version: number
  updated_at: string
}

export const RESOURCE_TYPES = [
  "Website",
  "Google Docs",
  "Google Sheets",
  "Google Forms",
  "Google Drive",
  "Canva",
  "Word",
  "GitHub",
  "Other",
] as const

export type ResourceType = (typeof RESOURCE_TYPES)[number]

export interface ResourceAuthor {
  id: string
  display_name: string
  default_avatar_key: string | null
  custom_avatar_url: string | null
}

export interface ApiResource {
  id: string
  project_id: string
  project_name: string
  title: string
  url: string
  resource_type: ResourceType
  description?: string | null
  keywords: string[]
  is_pinned: boolean
  is_public: boolean
  created_by: ResourceAuthor | null
  can_manage: boolean
  can_toggle_public: boolean
  created_at: string
  updated_at: string
}

export interface ResourceListResponse {
  items: ApiResource[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface ResourcePayload {
  project_id: string
  title: string
  url: string
  resource_type: ResourceType
  description?: string | null
  keywords: string[]
}

export interface ResourceListParams {
  q?: string
  project_id?: string
  workspace_id?: string
  unassigned?: boolean
  shared?: boolean
  resource_type?: ResourceType
  created_from?: string
  created_to?: string
  page?: number
  page_size?: number
}

export type ResearchVenueType = "CONFERENCE" | "JOURNAL" | "PREPRINT" | "OTHER"
export type ResearchIndexing = "SCOPUS" | "WOS" | "NONE" | "UNKNOWN"
export type ResearchReadingStatus = "TO_READ" | "PASS_1" | "PASS_2" | "PASS_3" | "DONE"
export type ResearchTargetPass = Exclude<ResearchReadingStatus, "TO_READ">
export type ResearchNoteStatus = "AI_DRAFT" | "VERIFIED" | "MANUAL"
export type ResearchIdeaStatus = "NEW" | "EXPLORING" | "CHOSEN" | "DROPPED"
export type ResearchImportFormat = "auto" | "json" | "bibtex" | "csl"
export type ResearchDuplicateMode = "skip" | "fill_empty" | "overwrite"

export interface ResearchPaper {
  id: string
  title: string
  authors: string[]
  year: number | null
  venue: string | null
  venue_type: ResearchVenueType | null
  abstract: string | null
  indexing: ResearchIndexing
  quartile: "Q1" | "Q2" | "Q3" | "Q4" | null
  doi: string | null
  url: string | null
  arxiv_id: string | null
  pdf_url: string | null
  code_url: string | null
  tags: string[]
  reading_status: ResearchReadingStatus
  reading_order: number | null
  reading_phase: string | null
  target_pass: ResearchTargetPass | null
  estimated_minutes: number | null
  read_for: string | null
  reading_reason: string | null
  depends_on: string[]
  priority: 1 | 2 | 3
  relevance: number | null
  problem: string | null
  method: string | null
  dataset: string | null
  results: string | null
  limitations: string | null
  future_work: string | null
  my_ideas: string | null
  notes: string | null
  note_status: ResearchNoteStatus
  uncertain_fields: string[]
  source: "AI_JSON" | "ZOTERO" | "MANUAL"
  zotero_key: string | null
  created_at: string
  updated_at: string
}

export type ResearchPaperInput = Omit<ResearchPaper, "id" | "note_status" | "uncertain_fields" | "source" | "created_at" | "updated_at">
type ResearchImportPaper = Omit<ResearchPaperInput, "reading_order" | "reading_phase" | "target_pass" | "estimated_minutes" | "read_for" | "reading_reason" | "depends_on">

export interface ResearchPaperFilters {
  q?: string
  tag?: string
  reading_status?: ResearchReadingStatus | ""
  note_status?: ResearchNoteStatus | ""
  venue_type?: ResearchVenueType | ""
  indexing?: ResearchIndexing | ""
  reading_phase?: string
  year?: number | ""
  sort?: "reading_order" | "year" | "priority" | "relevance" | "updated_at"
  order?: "asc" | "desc"
}

export interface ResearchPreviewRow {
  index: number
  paper: (ResearchImportPaper & { uncertain_fields?: string[] }) | null
  errors: { field: string; message: string }[]
  warnings: string[]
  note_status: ResearchNoteStatus
  duplicate: {
    kind: "doi" | "title" | "batch"
    paper_id: string | null
    title: string
    note_status: ResearchNoteStatus | null
  } | null
}

export interface ResearchPreviewResult {
  rows: ResearchPreviewRow[]
  total: number
  valid: number
}

export interface ResearchImportResult {
  created: number
  updated: number
  skipped: number
  errors: { index: number; message: string }[]
}

export interface ReadingPlanItem {
  title: string
  doi: string | null
  arxiv_id: string | null
  url: string | null
  reading_order: number | null
  reading_phase: string | null
  target_pass: ResearchTargetPass | null
  estimated_minutes: number | null
  read_for: string | null
  reading_reason: string | null
  depends_on: string[]
  priority: 1 | 2 | 3 | null
  relevance: number | null
}

export interface ReadingPlanPreviewRow {
  index: number
  item: ReadingPlanItem | null
  action: "update" | "create" | "error"
  match: { paper_id: string; title: string; kind: "doi" | "arxiv" | "title" } | null
  current: {
    priority: number
    relevance: number | null
    reading_order: number | null
    reading_phase: string | null
  } | null
  errors: { field: string; message: string }[]
  warnings: string[]
}

export interface ReadingPlanPreviewResult {
  rows: ReadingPlanPreviewRow[]
  total: number
  valid: number
}

export interface ResearchIdea {
  id: string
  title: string
  description: string | null
  status: ResearchIdeaStatus
  paper_ids: string[]
  source_field: "limitations" | "future_work" | null
  created_at: string
  updated_at: string
}

export interface ResearchIdeaPayload {
  title: string
  description: string | null
  status: ResearchIdeaStatus
  paper_ids: string[]
  source_field: "limitations" | "future_work" | null
}

export type TimetableCategory = "class" | "lab" | "meeting" | "self_study" | "other"
export type TimetableRecurrence = "weekly" | "once"
export type TimetableColor = "blue" | "green" | "amber" | "red" | "violet" | "pink" | "teal" | "slate"
export type TimetableExceptionKind = "cancelled" | "modified"

export interface TimetableException {
  occurrence_date: string
  kind: TimetableExceptionKind
  start_time: string | null
  end_time: string | null
  location: string | null
  note: string | null
}

export interface TimetableEntry {
  id: string
  title: string
  category: TimetableCategory
  recurrence: TimetableRecurrence
  weekdays: number[]
  start_date: string | null
  end_date: string | null
  start_time: string
  end_time: string
  location: string | null
  online_url: string | null
  instructor: string | null
  semester: string | null
  notes: string | null
  color: TimetableColor
  project_id: string | null
  project_name: string | null
  exceptions: TimetableException[]
  created_at: string
  updated_at: string
}

export interface TimetableEntryPayload {
  title: string
  category: TimetableCategory
  recurrence: TimetableRecurrence
  weekdays: number[]
  start_date: string | null
  end_date: string | null
  start_time: string
  end_time: string
  location: string | null
  online_url: string | null
  instructor: string | null
  semester: string | null
  notes: string | null
  color: TimetableColor
  project_id: string | null
}

export interface TimetableExceptionPayload {
  kind: TimetableExceptionKind
  start_time?: string | null
  end_time?: string | null
  location?: string | null
  note?: string | null
}

export interface TimetableOccurrence {
  entry_id: string
  date: string
  start_time: string
  end_time: string
  location: string | null
  status: "normal" | "cancelled" | "modified"
  exception_note: string | null
  conflict_entry_ids: string[]
}

export interface TimetableConflict {
  entry_id: string
  title: string
  date: string | null
  weekday: number | null
  start_time: string
  end_time: string
}

const API_BASE = "/api/v1"

function cookieValue(name: string): string | null {
  const prefix = `${encodeURIComponent(name)}=`
  const entry = document.cookie.split("; ").find((value) => value.startsWith(prefix))
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null
}

async function request<T>(url: string, options?: RequestInit, responseType: "json" | "text" = "json"): Promise<T> {
  const method = (options?.method || "GET").toUpperCase()
  const csrfToken = !["GET", "HEAD", "OPTIONS"].includes(method) ? cookieValue("mw_csrf") : null
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Management-Web-Request": "1",
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(options?.headers || {}),
    },
  })

  if (!res.ok) {
    if (res.status === 401 && url !== "/auth/me" && url !== "/auth/login") {
      window.dispatchEvent(new Event("management-web:unauthorized"))
    }
    if (res.status === 502) {
      throw new Error(
        "Không kết nối được máy chủ. Vui lòng thử lại sau."
      )
    }
    let errorDetail = "Đã xảy ra lỗi không mong muốn"
    try {
      const errorJson = await res.json()
      if (typeof errorJson.detail === "string") {
        errorDetail = errorJson.detail
      } else if (Array.isArray(errorJson.detail)) {
        errorDetail = errorJson.detail
          .map((item: { msg?: string }) => item.msg || "Giá trị không hợp lệ")
          .join("; ")
      }
    } catch {
      errorDetail = res.statusText || `Lỗi HTTP ${res.status}`
    }
    throw new ApiError(errorDetail, res.status)
  }

  if (res.status === 204) return undefined as T
  return (responseType === "text" ? res.text() : res.json()) as Promise<T>
}

export const api = {
  getAuthStatus(signal?: AbortSignal): Promise<AuthStatus> { return request("/auth/status", { signal }) },
  getMe(signal?: AbortSignal): Promise<AuthSessionResponse> { return request("/auth/me", { signal }) },
  getMyBackground(signal?: AbortSignal): Promise<{ background: UserBackground | null }> {
    return request("/me/background", { signal })
  },
  saveMyBackground(payload: { image: string; dim: number }): Promise<UserBackground> {
    return request("/me/background", { method: "PUT", body: JSON.stringify(payload) })
  },
  updateMyBackgroundDim(dim: number): Promise<UserBackground> {
    return request("/me/background", { method: "PATCH", body: JSON.stringify({ dim }) })
  },
  deleteMyBackground(): Promise<void> {
    return request("/me/background", { method: "DELETE" })
  },
  uploadMyAvatar(image: string): Promise<{ custom_avatar_url: string }> {
    return request("/users/me/avatar", { method: "PUT", body: JSON.stringify({ image }) })
  },
  deleteMyAvatar(): Promise<void> {
    return request("/users/me/avatar", { method: "DELETE" })
  },
  register(payload: { display_name: string; email: string; password: string }): Promise<RegisterResponse> {
    return request("/auth/register", { method: "POST", body: JSON.stringify(payload) })
  },
  verifyEmail(token: string): Promise<{ message: string }> {
    return request("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) })
  },
  resendVerification(email: string): Promise<{ message: string }> {
    return request("/auth/resend-verification", { method: "POST", body: JSON.stringify({ email }) })
  },
  login(email: string, password: string): Promise<AuthSessionResponse> {
    return request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) })
  },
  logout(): Promise<{ message: string }> { return request("/auth/logout", { method: "POST", body: "{}" }) },
  getUser(id: string, signal?: AbortSignal): Promise<ApiUser> { return request(`/users/${encodeURIComponent(id)}`, { signal }) },
  updateUser(id: string, payload: Omit<Partial<UserPayload>, "email">): Promise<ApiUser> { return request(`/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) }) },
  listAdminUsers(params: { page?: number; page_size?: number; q?: string }): Promise<UserListResponse> {
    const query = new URLSearchParams()
    if (params.page !== undefined) query.set("page", String(params.page))
    if (params.page_size !== undefined) query.set("page_size", String(params.page_size))
    if (params.q) query.set("q", params.q)
    return request(`/admin/users?${query.toString()}`)
  },
  updateAdminUser(id: string, payload: { role?: "admin" | "user"; is_active?: boolean }): Promise<ApiUser> {
    return request(`/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) })
  },
  listAdminFeedback(
    params: { status?: FeedbackStatus; category?: FeedbackCategory; q?: string; page?: number; page_size?: number } = {},
    signal?: AbortSignal,
  ): Promise<AdminFeedbackListResponse> {
    const query = new URLSearchParams()
    if (params.status) query.set("status", params.status)
    if (params.category) query.set("category", params.category)
    if (params.q) query.set("q", params.q)
    if (params.page !== undefined) query.set("page", String(params.page))
    if (params.page_size !== undefined) query.set("page_size", String(params.page_size))
    const queryString = query.toString()
    const suffix = queryString ? `?${queryString}` : ""
    return request(`/admin/feedback${suffix}`, { signal })
  },
  getAdminFeedback(id: string, signal?: AbortSignal): Promise<AdminFeedbackDetail> {
    return request(`/admin/feedback/${encodeURIComponent(id)}`, { signal })
  },
  updateAdminFeedback(
    id: string,
    payload: { status?: FeedbackStatus; admin_note?: string | null },
  ): Promise<AdminFeedbackDetail> {
    return request(`/admin/feedback/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) })
  },
  getMembers(projectId: string, signal?: AbortSignal): Promise<ApiMember[]> { return request(`/projects/${encodeURIComponent(projectId)}/members`, { signal }) },
  addMember(projectId: string, email: string): Promise<ApiMember> { return request(`/projects/${encodeURIComponent(projectId)}/members`, { method: "POST", body: JSON.stringify({ email }) }) },
  removeMember(projectId: string, userId: string): Promise<{ message: string }> { return request(`/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" }) },
  getSprints(projectId: string, signal?: AbortSignal): Promise<ApiSprint[]> { return request(`/projects/${encodeURIComponent(projectId)}/sprints`, { signal }) },
  getWorkspaces(signal?: AbortSignal): Promise<ApiWorkspace[]> {
    return request("/workspaces", { signal })
  },
  createWorkspace(payload: WorkspacePayload): Promise<ApiWorkspace> {
    return request("/workspaces", { method: "POST", body: JSON.stringify(payload) })
  },
  createFeedback(payload: FeedbackPayload): Promise<ApiFeedback> {
    return request("/feedback", { method: "POST", body: JSON.stringify(payload) })
  },
  listMyFeedback(signal?: AbortSignal): Promise<MyFeedbackListResponse> {
    return request("/feedback/mine", { signal })
  },
  listFeedbackThankYou(signal?: AbortSignal): Promise<MyFeedbackListResponse> {
    return request("/feedback/thank-you", { signal })
  },
  ackFeedbackThankYou(id: string): Promise<void> {
    return request(`/feedback/${encodeURIComponent(id)}/thank-you/ack`, { method: "POST", body: "{}" })
  },
  // Projects
  async getProjects(
    includeArchived = false,
    signal?: AbortSignal,
    scope?: { workspace_id?: string; unassigned?: boolean; shared?: boolean }
  ): Promise<ApiProject[]> {
    const query = new URLSearchParams({ include_archived: String(includeArchived) })
    if (scope?.workspace_id) query.set("workspace_id", scope.workspace_id)
    if (scope?.unassigned) query.set("unassigned", "true")
    if (scope?.shared) query.set("shared", "true")
    return request<ApiProject[]>(`/projects?${query.toString()}`, { signal })
  },

  async createProject(payload: {
    name: string
    key?: string
    description?: string
    priority?: string
    workspace_id?: string
  }): Promise<ApiProject> {
    return request<ApiProject>("/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  async updateProject(
    id: string,
    payload: Partial<ApiProject>
  ): Promise<ApiProject> {
    return request<ApiProject>(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async archiveProject(id: string): Promise<{ message: string; id: string }> {
    return request<{ message: string; id: string }>(`/projects/${id}`, {
      method: "DELETE",
    })
  },

  // Tasks
  async getTasks(projectId: string, search?: string, signal?: AbortSignal, sprintId?: string, unsprinted = false): Promise<ApiTask[]> {
    const url = `/tasks?project_id=${encodeURIComponent(projectId)}${
      search ? `&search=${encodeURIComponent(search)}` : ""
    }`
    return request<ApiTask[]>(url + (sprintId ? `&sprint_id=${encodeURIComponent(sprintId)}` : "") + (unsprinted ? "&unsprinted=true" : ""), { signal })
  },

  async createTask(payload: {
    project_id: string
    sprint_id?: string | null
    assignee_id?: string | null
    title: string
    description?: string
    category?: string
    status?: string
    priority?: string
    due_date?: string
    assignee_name?: string
    assignee_avatar?: string
    assignee_initials?: string
    subtask_titles?: string[]
  }): Promise<ApiTask> {
    return request<ApiTask>("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  async updateTask(
    id: string,
    payload: Partial<{
      title: string
      assignee_id: string | null
      sprint_id: string | null
      description: string
      category: string
      status: string
      priority: string
      position: number
      due_date: string
      is_blocked: boolean
      blocker_reason: string
      assignee_name: string
      assignee_avatar: string
      assignee_initials: string
    }>
  ): Promise<ApiTask> {
    return request<ApiTask>(`/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async deleteTask(id: string): Promise<{ message: string; id: string }> {
    return request<{ message: string; id: string }>(`/tasks/${id}`, {
      method: "DELETE",
    })
  },

  async reorderTask(
    id: string,
    status: string,
    position: number,
    sprintId?: string,
    unsprinted = false
  ): Promise<ApiTask> {
    return request<ApiTask>(`/tasks/${id}/reorder`, {
      method: "PATCH",
      body: JSON.stringify({ status, position, sprint_id: sprintId, unsprinted }),
    })
  },

  // Subtasks
  async addSubtask(taskId: string, title: string): Promise<ApiSubtask> {
    return request<ApiSubtask>(`/tasks/${taskId}/subtasks`, {
      method: "POST",
      body: JSON.stringify({ title, is_completed: false }),
    })
  },

  async toggleSubtask(
    taskId: string,
    subtaskId: string,
    isCompleted: boolean
  ): Promise<ApiSubtask> {
    return request<ApiSubtask>(`/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_completed: isCompleted }),
    })
  },

  async deleteSubtask(
    taskId: string,
    subtaskId: string
  ): Promise<{ message: string; id: string }> {
    return request<{ message: string; id: string }>(
      `/tasks/${taskId}/subtasks/${subtaskId}`,
      {
        method: "DELETE",
      }
    )
  },

  // Project resources
  async getResources(
    params: ResourceListParams,
    signal?: AbortSignal
  ): Promise<ResourceListResponse> {
    const query = new URLSearchParams()
    if (params.q) query.set("q", params.q)
    if (params.project_id) query.set("project_id", params.project_id)
    if (params.workspace_id) query.set("workspace_id", params.workspace_id)
    if (params.unassigned) query.set("unassigned", "true")
    if (params.shared) query.set("shared", "true")
    if (params.resource_type) query.set("resource_type", params.resource_type)
    if (params.created_from) query.set("created_from", params.created_from)
    if (params.created_to) query.set("created_to", params.created_to)
    query.set("page", String(params.page || 1))
    query.set("page_size", String(params.page_size || 20))
    return request<ResourceListResponse>(`/resources?${query.toString()}`, { signal })
  },

  async getResource(id: string): Promise<ApiResource> {
    return request<ApiResource>(`/resources/${encodeURIComponent(id)}`)
  },

  async createResource(payload: ResourcePayload): Promise<ApiResource> {
    return request<ApiResource>("/resources", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  async updateResource(
    id: string,
    payload: Partial<ResourcePayload>
  ): Promise<ApiResource> {
    return request<ApiResource>(`/resources/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async pinResource(id: string): Promise<ApiResource> {
    return request<ApiResource>(`/resources/${encodeURIComponent(id)}/pin`, {
      method: "PUT",
    })
  },

  async unpinResource(id: string): Promise<ApiResource> {
    return request<ApiResource>(`/resources/${encodeURIComponent(id)}/pin`, {
      method: "DELETE",
    })
  },

  async setResourcePublic(id: string, isPublic: boolean): Promise<ApiResource> {
    return request<ApiResource>(`/resources/${encodeURIComponent(id)}/public`, {
      method: "PUT",
      body: JSON.stringify({ is_public: isPublic }),
    })
  },

  async deleteResource(id: string): Promise<{ message: string; id: string }> {
    return request<{ message: string; id: string }>(
      `/resources/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    )
  },

  // Timetable
  async getTimetableEntries(
    params: { q?: string; semester?: string; category?: TimetableCategory | "" } = {},
    signal?: AbortSignal
  ): Promise<TimetableEntry[]> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value)
    }
    const suffix = query.size ? `?${query.toString()}` : ""
    return request<TimetableEntry[]>(`/timetable/entries${suffix}`, { signal })
  },

  async createTimetableEntry(payload: TimetableEntryPayload): Promise<TimetableEntry> {
    return request<TimetableEntry>("/timetable/entries", { method: "POST", body: JSON.stringify(payload) })
  },

  async getTimetableEntry(id: string): Promise<TimetableEntry> {
    return request<TimetableEntry>(`/timetable/entries/${encodeURIComponent(id)}`)
  },

  async updateTimetableEntry(id: string, payload: Partial<TimetableEntryPayload>): Promise<TimetableEntry> {
    return request<TimetableEntry>(`/timetable/entries/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async deleteTimetableEntry(id: string): Promise<void> {
    return request<void>(`/timetable/entries/${encodeURIComponent(id)}`, { method: "DELETE" })
  },

  async setTimetableException(id: string, date: string, payload: TimetableExceptionPayload): Promise<TimetableEntry> {
    return request<TimetableEntry>(`/timetable/entries/${encodeURIComponent(id)}/exceptions/${encodeURIComponent(date)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    })
  },

  async deleteTimetableException(id: string, date: string): Promise<TimetableEntry> {
    return request<TimetableEntry>(`/timetable/entries/${encodeURIComponent(id)}/exceptions/${encodeURIComponent(date)}`, {
      method: "DELETE",
    })
  },

  async getTimetableOccurrences(start: string, end: string, signal?: AbortSignal): Promise<TimetableOccurrence[]> {
    const query = new URLSearchParams({ start, end })
    return request<TimetableOccurrence[]>(`/timetable/occurrences?${query.toString()}`, { signal })
  },

  async checkTimetableConflicts(
    payload: TimetableEntryPayload & { exclude_entry_id?: string }
  ): Promise<{ conflicts: TimetableConflict[] }> {
    return request<{ conflicts: TimetableConflict[] }>("/timetable/conflicts/check", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  // Research Hub
  async getResearchPapers(params: ResearchPaperFilters = {}, signal?: AbortSignal): Promise<ResearchPaper[]> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value !== "" && value != null) query.set(key, String(value))
    }
    const suffix = query.size ? `?${query.toString()}` : ""
    return request<ResearchPaper[]>(`/research/papers${suffix}`, { signal })
  },

  async createResearchPaper(payload: ResearchPaperInput): Promise<ResearchPaper> {
    return request<ResearchPaper>("/research/papers", { method: "POST", body: JSON.stringify(payload) })
  },

  async getResearchPaper(id: string): Promise<ResearchPaper> {
    return request<ResearchPaper>(`/research/papers/${encodeURIComponent(id)}`)
  },

  async updateResearchPaper(id: string, payload: Partial<ResearchPaperInput>): Promise<ResearchPaper> {
    return request<ResearchPaper>(`/research/papers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async deleteResearchPaper(id: string): Promise<void> {
    return request<void>(`/research/papers/${encodeURIComponent(id)}`, { method: "DELETE" })
  },

  async verifyResearchPaper(id: string): Promise<ResearchPaper> {
    return request<ResearchPaper>(`/research/papers/${encodeURIComponent(id)}/verify`, { method: "POST" })
  },

  async previewResearchImport(format: ResearchImportFormat, content: string): Promise<ResearchPreviewResult> {
    return request<ResearchPreviewResult>("/research/import/preview", {
      method: "POST",
      body: JSON.stringify({ format, content }),
    })
  },

  async commitResearchImport(payload: {
    format: ResearchImportFormat
    content: string
    rows: { index: number; include: boolean; duplicate_mode: ResearchDuplicateMode; overwrite_verified_notes: boolean }[]
  }): Promise<ResearchImportResult> {
    return request<ResearchImportResult>("/research/import/commit", { method: "POST", body: JSON.stringify(payload) })
  },

  async previewReadingPlan(content: string): Promise<ReadingPlanPreviewResult> {
    return request<ReadingPlanPreviewResult>("/research/reading-plan/preview", {
      method: "POST",
      body: JSON.stringify({ content }),
    })
  },

  async commitReadingPlan(content: string, rows: { index: number; include: boolean }[]): Promise<ResearchImportResult> {
    return request<ResearchImportResult>("/research/reading-plan/commit", {
      method: "POST",
      body: JSON.stringify({ content, rows }),
    })
  },

  async exportResearchPapers(paperIds: string[], format: "bibtex" | "json"): Promise<string> {
    return request<string>("/research/export", {
      method: "POST",
      body: JSON.stringify({ paper_ids: paperIds, format }),
    }, "text")
  },

  async getResearchIdeas(signal?: AbortSignal): Promise<ResearchIdea[]> {
    return request<ResearchIdea[]>("/research/ideas", { signal })
  },

  async createResearchIdea(payload: ResearchIdeaPayload): Promise<ResearchIdea> {
    return request<ResearchIdea>("/research/ideas", { method: "POST", body: JSON.stringify(payload) })
  },

  async updateResearchIdea(id: string, payload: Partial<ResearchIdeaPayload>): Promise<ResearchIdea> {
    return request<ResearchIdea>(`/research/ideas/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    })
  },

  async deleteResearchIdea(id: string): Promise<void> {
    return request<void>(`/research/ideas/${encodeURIComponent(id)}`, { method: "DELETE" })
  },

  // Whiteboards
  async listWhiteboards(projectId: string, signal?: AbortSignal): Promise<{ items: ApiWhiteboardSummary[] }> {
    return request<{ items: ApiWhiteboardSummary[] }>(
      `/whiteboards?project_id=${encodeURIComponent(projectId)}`,
      { signal }
    )
  },

  async createWhiteboard(projectId: string, title: string): Promise<ApiWhiteboardDetail> {
    return request<ApiWhiteboardDetail>("/whiteboards", {
      method: "POST",
      body: JSON.stringify({ project_id: projectId, title }),
    })
  },

  async getWhiteboard(id: string, signal?: AbortSignal): Promise<ApiWhiteboardDetail> {
    return request<ApiWhiteboardDetail>(`/whiteboards/${encodeURIComponent(id)}`, { signal })
  },

  async renameWhiteboard(id: string, title: string): Promise<ApiWhiteboardSummary> {
    return request<ApiWhiteboardSummary>(`/whiteboards/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    })
  },

  async saveWhiteboardScene(
    id: string,
    scene: Record<string, unknown>,
    baseVersion: number
  ): Promise<ApiWhiteboardSceneResult> {
    try {
      return await request<ApiWhiteboardSceneResult>(
        `/whiteboards/${encodeURIComponent(id)}/scene`,
        {
          method: "PUT",
          body: JSON.stringify({ scene, base_version: baseVersion }),
        }
      )
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        throw new WhiteboardConflictError(error.message)
      }
      throw error
    }
  },

  async deleteWhiteboard(id: string): Promise<void> {
    return request<void>(`/whiteboards/${encodeURIComponent(id)}`, { method: "DELETE" })
  },
}
