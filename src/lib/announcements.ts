export const ANNOUNCEMENT_BUCKET = "announcement-media";

export const ANNOUNCEMENT_CATEGORIES = [
  { value: "General", label: "Tangazo la Shule / General" },
  { value: "Academic", label: "Masomo / Academic" },
  { value: "Exams", label: "Mitihani / Exams" },
  { value: "Event", label: "Tukio / Event" },
  { value: "Notice", label: "Taarifa / Notice" },
] as const;

export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number]["value"];

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  category: string;
  event_date: string | null;
  link_url: string | null;
  image_path: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  pinned: boolean;
  is_published: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  eventDate: string | null;
  linkUrl: string | null;
  imageUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  pinned: boolean;
  isPublished: boolean;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

export function announcementMediaUrl(path: string | null | undefined): string | null {
  if (!path || !/^(images|files)\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif|pdf)$/i.test(path)) {
    return null;
  }
  return supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/${ANNOUNCEMENT_BUCKET}/${path}` : null;
}

export function cleanAnnouncementText(value: unknown, max: number, multiline = false): string {
  if (typeof value !== "string") return "";
  const normalized = multiline
    ? value.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    : value.replace(/\s+/g, " ").trim();
  return normalized.slice(0, max + 1);
}

export function normalizeCategory(value: unknown): AnnouncementCategory {
  const valid = ANNOUNCEMENT_CATEGORIES.map((c) => c.value) as readonly string[];
  return typeof value === "string" && valid.includes(value)
    ? (value as AnnouncementCategory)
    : "General";
}

export function categoryLabel(value: string): string {
  return ANNOUNCEMENT_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function normalizeLinkUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url || url.length > 500) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

export function canManageAnnouncements(role: string): boolean {
  return role === "Headmaster" || role === "Academic" || role === "Teacher";
}

export function toAnnouncement(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    title: row.title,
    body: row.body ?? "",
    category: row.category,
    eventDate: row.event_date,
    linkUrl: row.link_url,
    imageUrl: announcementMediaUrl(row.image_path),
    attachmentUrl: announcementMediaUrl(row.attachment_path),
    attachmentName: row.attachment_name,
    pinned: Boolean(row.pinned),
    isPublished: Boolean(row.is_published),
    createdByName: row.created_by_name?.trim() || "Uongozi wa Shule",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
