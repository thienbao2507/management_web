import React, { useState } from "react"
import {
  LayoutDashboard,
  Map,
  Kanban,
  LibraryBig,
  AlertCircle,
  Package,
  Users,
  Settings,
  ChevronLeft,
  FolderGit2,
  Plus,
  Check,
  ChevronDown,
  Building2,
  Archive,
  ChevronsUpDown,
  Shield,
  PenTool,
  FlaskConical,
  CalendarDays,
} from "lucide-react"
import { UserAvatar } from "@/components/ui/UserAvatar"
import { useUsers } from "@/context/UserContext"
import { ACCENT_COLORS, useTheme } from "@/context/ThemeContext"
import { useBackground } from "@/context/BackgroundContext"
import { FeedbackDialog } from "@/components/feedback/FeedbackDialog"
import { FeedbackSubmittedDialog } from "@/components/feedback/FeedbackSubmittedDialog"
import { MyFeedbackDialog } from "@/components/feedback/MyFeedbackDialog"
import { cn } from "@/lib/utils"
import { type ApiProject, type ApiWorkspace } from "@/services/api"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu"

export type SecondaryNavKey =
  | "dashboard"
  | "roadmap"
  | "active_sprint"
  | "resources"
  | "whiteboard"
  | "issues"
  | "releases"
  | "team"
  | "settings"
  | "admin"
  | "research"
  | "timetable"

// Tạm ẩn các view chưa hoàn thiện; chỉ hiện các tính năng đang dùng thật.
export const VISIBLE_NAV_KEYS: SecondaryNavKey[] = ["active_sprint", "resources", "whiteboard", "timetable", "research"]

interface SecondarySidebarProps {
  currentWorkspace: ApiWorkspace | null
  workspaceLoading: boolean
  workspaceError: string | null
  legacyMode: boolean
  projects: ApiProject[]
  selectedProject: ApiProject | null
  onSelectProject: (proj: ApiProject) => void
  onCreateProjectClick: () => void
  onCreateWorkspaceClick: () => void
  onSelectUnassigned: () => void
  activeItem: SecondaryNavKey
  onSelectItem: (item: SecondaryNavKey) => void
  isCollapsed: boolean
  onToggleCollapse: () => void
  tasksCount?: number
  membersCount?: number | null
  className?: string
}

export const SecondarySidebar: React.FC<SecondarySidebarProps> = ({
  currentWorkspace,
  workspaceLoading,
  workspaceError,
  legacyMode,
  projects,
  selectedProject,
  onSelectProject,
  onCreateProjectClick,
  onCreateWorkspaceClick,
  onSelectUnassigned,
  activeItem,
  onSelectItem,
  isCollapsed,
  onToggleCollapse,
  tasksCount = 0,
  membersCount,
  className,
}) => {
  const { currentUser, openIdentity, logout } = useUsers()
  const { accent, setAccent } = useTheme()
  const { setDialogOpen } = useBackground()
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedbackSubmittedOpen, setFeedbackSubmittedOpen] = useState(false)
  const [myFeedbackOpen, setMyFeedbackOpen] = useState(false)

  const menuItems = [
    { key: "dashboard" as SecondaryNavKey, label: "Tổng quan", icon: LayoutDashboard },
    { key: "roadmap" as SecondaryNavKey, label: "Lộ trình", icon: Map },
    {
      key: "active_sprint" as SecondaryNavKey,
      label: "Sprint hiện tại",
      icon: Kanban,
      badge: "Đang chạy",
    },
    { key: "issues" as SecondaryNavKey, label: "Công việc", icon: AlertCircle, count: String(tasksCount) },
    { key: "resources" as SecondaryNavKey, label: "Resources", icon: LibraryBig },
    { key: "whiteboard" as SecondaryNavKey, label: "Whiteboard", icon: PenTool },
    { key: "timetable" as SecondaryNavKey, label: "Thời khóa biểu", icon: CalendarDays },
    { key: "research" as SecondaryNavKey, label: "Research", icon: FlaskConical },
    { key: "releases" as SecondaryNavKey, label: "Phát hành", icon: Package },
    { key: "team" as SecondaryNavKey, label: "Thành viên", icon: Users, count: membersCount == null ? "—" : String(membersCount) },
    { key: "settings" as SecondaryNavKey, label: "Cài đặt", icon: Settings },
  ].filter((item) => VISIBLE_NAV_KEYS.includes(item.key) && (item.key !== "research" || currentUser?.role === "admin"))

  return (
    <aside
      className={cn(
        "relative flex flex-col h-full bg-sidebar-secondary text-sidebar-secondary-foreground border-r border-sidebar-border transition-all duration-200 select-none",
        isCollapsed ? "w-0 overflow-hidden border-none" : "w-56 shrink-0",
        className
      )}
    >
      {/* Actual Workspace context and Project selector */}
      <div className="border-b border-border/70 p-2.5">
        <div className="mb-2 flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {legacyMode ? <Archive className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">Workspace</p>
            <p className="truncate text-xs font-semibold" title={workspaceError || undefined}>
              {legacyMode ? "Được chia sẻ với tôi" : workspaceLoading ? "Đang tải..." : currentWorkspace?.name || (workspaceError ? "Không khả dụng" : "Chưa có Workspace")}
            </p>
          </div>
          <button type="button" onClick={onToggleCollapse} title="Thu gọn thanh bên" className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-2 flex gap-1.5">
          {!currentWorkspace && !workspaceLoading && !workspaceError && !legacyMode && (
            <button type="button" onClick={onCreateWorkspaceClick} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-primary/30 px-2 py-1 text-[10px] font-semibold text-primary hover:bg-primary/10">
              <Plus className="h-3 w-3" /> Tạo Workspace
            </button>
          )}
          <button type="button" onClick={onSelectUnassigned} aria-pressed={legacyMode} className={cn("flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold", legacyMode ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted") }>
            <Archive className="h-3 w-3" /> {legacyMode ? "Về Workspace" : "Được chia sẻ"}
          </button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Chọn dự án: ${selectedProject?.name || "chưa chọn"}`}
              className="flex w-full items-center gap-2 min-w-0 text-left rounded-lg border border-border/70 p-1.5 hover:bg-muted/70 transition-colors group"
            >
              <div title={selectedProject?.key} className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/15 px-0.5 text-primary font-bold text-[10px]">
                {selectedProject?.key ? <span className="truncate">{selectedProject.key}</span> : <FolderGit2 className="h-4 w-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-foreground truncate">
                    {selectedProject ? selectedProject.name : "Chọn dự án"}
                  </h2>
                  <ChevronDown className="h-3 w-3 text-muted-foreground ml-1" />
                </div>
                <p className="text-[10px] text-muted-foreground truncate font-mono">
                  {selectedProject ? `Mã: ${selectedProject.key}` : legacyMode ? "Dự án được chia sẻ với bạn" : "Dự án trong Workspace"}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>{legacyMode ? "Dự án được chia sẻ" : "Dự án trong Workspace"}</span>
              <span className="text-[10px] text-muted-foreground">Tổng {projects.length}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {projects.map((proj) => (
              <DropdownMenuItem
                key={proj.id}
                onClick={() => onSelectProject(proj)}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono text-[10px] font-bold text-primary">
                    {proj.key}
                  </span>
                  <span className="truncate text-xs">{proj.name}</span>
                </div>
                {selectedProject?.id === proj.id && (
                  <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                )}
              </DropdownMenuItem>
            ))}
            {projects.length === 0 && (
              <div className="p-2 text-center text-xs text-muted-foreground">
                Không có dự án nào.
              </div>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onCreateProjectClick}
              disabled={!currentWorkspace || legacyMode}
              className="text-primary font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tạo dự án mới</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
          Chế độ xem dự án
        </div>

        <nav className="space-y-0.5">
          {menuItems.map((item) => {
            const Icon = item.icon
            const isActive = activeItem === item.key

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectItem(item.key)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium transition-all group",
                  isActive
                    ? "bg-primary/10 text-primary font-semibold dark:bg-primary/20"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isActive
                        ? "text-primary"
                        : "text-muted-foreground group-hover:text-foreground"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge && (
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.2 text-[9px] font-semibold text-primary">
                    {item.badge}
                  </span>
                )}

                {item.count && (
                  <span className="text-[10px] text-muted-foreground">
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* User profile menu */}
      <div className="p-3 border-t border-border/70">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Menu hồ sơ người dùng"
              className="flex w-full items-center gap-2 rounded-lg border border-border/80 bg-surface/50 p-2 text-left transition-colors hover:bg-muted focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <UserAvatar user={currentUser} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold text-foreground">{currentUser?.display_name || "Chưa đăng nhập"}</span>
                <span className="block truncate text-[10px] text-muted-foreground">{currentUser?.email || currentUser?.job_title || "Hồ sơ đã xác thực"}</span>
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="truncate">{currentUser?.display_name || "Chưa đăng nhập"}</span>
                  {currentUser?.role === "admin" && <span className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold text-primary">Quản trị</span>}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {currentUser?.job_title || "Hồ sơ đã xác thực"}
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {currentUser && <DropdownMenuItem onSelect={() => openIdentity("edit")}>Sửa hồ sơ</DropdownMenuItem>}
            {currentUser?.role === "admin" && <DropdownMenuItem className="gap-2" onSelect={() => onSelectItem("admin")}><Shield className="h-3.5 w-3.5" />Quản lý người dùng</DropdownMenuItem>}
            {currentUser && <DropdownMenuItem onSelect={() => setFeedbackOpen(true)}>Gửi góp ý</DropdownMenuItem>}
            {currentUser && <DropdownMenuItem onSelect={() => setMyFeedbackOpen(true)}>Góp ý của tôi</DropdownMenuItem>}
            {currentUser && <DropdownMenuItem onSelect={() => void logout()}>Đăng xuất</DropdownMenuItem>}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-2">
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: ACCENT_COLORS.find((color) => color.key === accent)?.swatch }} />
                Giao diện
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-40">
                {ACCENT_COLORS.map(({ key, label, swatch }) => (
                  <DropdownMenuItem
                    key={key}
                    onSelect={(event) => { event.preventDefault(); setAccent(key) }}
                    aria-checked={accent === key}
                    role="menuitemradio"
                    className="gap-2"
                  >
                    <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: swatch }} />
                    <span className="flex-1">{label}</span>
                    {accent === key && <Check aria-hidden="true" className="h-3.5 w-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setDialogOpen(true)}>
                  Hình nền…
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <FeedbackDialog
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        onSubmitted={() => setFeedbackSubmittedOpen(true)}
      />
      <FeedbackSubmittedDialog open={feedbackSubmittedOpen} onOpenChange={setFeedbackSubmittedOpen} />
      <MyFeedbackDialog
        open={myFeedbackOpen}
        onOpenChange={setMyFeedbackOpen}
        onCreateNew={() => {
          setMyFeedbackOpen(false)
          setFeedbackOpen(true)
        }}
      />
    </aside>
  )
}
