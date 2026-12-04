import type {
  ResearchIdeaStatus,
  ResearchIndexing,
  ResearchNoteStatus,
  ResearchReadingStatus,
  ResearchVenueType,
} from "@/services/api"

export const READING_STATUS_LABELS: Record<ResearchReadingStatus, string> = {
  TO_READ: "Chưa đọc",
  PASS_1: "Đọc lượt 1",
  PASS_2: "Đọc lượt 2",
  PASS_3: "Đọc lượt 3",
  DONE: "Đã đọc xong",
}

export const READING_PHASE_LABELS: Record<string, string> = {
  WEEK_1: "Tuần 1",
  WEEK_2_3: "Tuần 2–3",
  LATER: "Để sau",
  REFERENCE_ONLY: "Chỉ trích dẫn",
}

export const NOTE_STATUS_LABELS: Record<ResearchNoteStatus, string> = {
  AI_DRAFT: "AI nháp",
  VERIFIED: "Đã xác nhận",
  MANUAL: "Ghi tay",
}

export const VENUE_TYPE_LABELS: Record<ResearchVenueType, string> = {
  CONFERENCE: "Hội nghị",
  JOURNAL: "Tạp chí",
  PREPRINT: "Preprint",
  OTHER: "Khác",
}

export const INDEXING_LABELS: Record<ResearchIndexing, string> = {
  SCOPUS: "Scopus",
  WOS: "Web of Science",
  NONE: "Không có",
  UNKNOWN: "Chưa rõ",
}

export const IDEA_STATUS_LABELS: Record<ResearchIdeaStatus, string> = {
  NEW: "Mới",
  EXPLORING: "Đang tìm hiểu",
  CHOSEN: "Đã chọn",
  DROPPED: "Đã bỏ",
}

export const NOTE_FIELDS = [
  ["problem", "Vấn đề"],
  ["method", "Phương pháp"],
  ["dataset", "Dữ liệu"],
  ["results", "Kết quả"],
  ["limitations", "Hạn chế"],
  ["future_work", "Hướng phát triển"],
  ["my_ideas", "Ý tưởng của tôi"],
  ["notes", "Ghi chú khác"],
] as const

export type ResearchNoteField = (typeof NOTE_FIELDS)[number][0]
