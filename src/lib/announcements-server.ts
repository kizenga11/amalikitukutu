import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  ANNOUNCEMENT_BUCKET,
  announcementMediaUrl,
  canManageAnnouncements,
  cleanAnnouncementText,
  normalizeCategory,
  normalizeLinkUrl,
} from "@/lib/announcements";
import { authenticate } from "@/lib/stream-teacher-server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing Supabase environment variables");
}

export const announcementAdmin: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export type AnnouncementSaveInput = {
  title?: string;
  body?: string;
  category?: string;
  eventDate?: string | null;
  linkUrl?: string | null;
  imagePath?: string | null;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  pinned?: boolean;
  isPublished?: boolean;
};

function isImagePath(path: unknown): path is string {
  return typeof path === "string" && /^images\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/i.test(path);
}

function isAttachmentPath(path: unknown): path is string {
  return typeof path === "string" && /^files\/[a-f0-9-]{36}\.pdf$/i.test(path);
}

function parseEventDate(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  return value;
}

export function parseAnnouncementInput(
  body: Record<string, unknown>,
  requireTitle: boolean,
): { ok: true; input: AnnouncementSaveInput } | { ok: false; error: string } {
  const input: AnnouncementSaveInput = {};

  if ("title" in body || requireTitle) {
    const title = cleanAnnouncementText(body.title, 160);
    if (!title || title.length > 160) {
      return { ok: false, error: "Tafadhali andika kichwa cha tangazo (hadi herufi 160)." };
    }
    input.title = title;
  }
  if ("body" in body) {
    const text = cleanAnnouncementText(body.body, 3000, true);
    if (text.length > 3000) {
      return { ok: false, error: "Ujumbe wa tangazo haupaswi kuzidi herufi 3000." };
    }
    input.body = text;
  }
  if ("category" in body) input.category = normalizeCategory(body.category);

  const eventDate = parseEventDate(body.eventDate);
  if (eventDate === undefined && "eventDate" in body) {
    return { ok: false, error: "Tarehe ya tukio si sahihi." };
  }
  if (eventDate !== undefined) input.eventDate = eventDate;

  if ("linkUrl" in body) {
    const raw = typeof body.linkUrl === "string" ? body.linkUrl.trim() : "";
    const linkUrl = normalizeLinkUrl(raw);
    if (raw && !linkUrl) {
      return { ok: false, error: "Kiungo kilichowekwa si sahihi." };
    }
    input.linkUrl = linkUrl;
  }

  if ("imagePath" in body) {
    const raw = body.imagePath;
    if (raw === null || raw === "") {
      input.imagePath = null;
    } else if (isImagePath(raw)) {
      input.imagePath = raw;
    } else {
      return { ok: false, error: "Picha ya tangazo si sahihi." };
    }
  }

  if ("attachmentPath" in body) {
    const raw = body.attachmentPath;
    if (raw === null || raw === "") {
      input.attachmentPath = null;
      input.attachmentName = null;
    } else if (isAttachmentPath(raw)) {
      input.attachmentPath = raw;
      input.attachmentName = cleanAnnouncementText(body.attachmentName, 200) || "Tangazo.pdf";
    } else {
      return { ok: false, error: "Faili la tangazo si sahihi." };
    }
  }

  if ("pinned" in body) input.pinned = body.pinned === true;
  if ("isPublished" in body) input.isPublished = body.isPublished === true;

  return { ok: true, input };
}

export function toRowValues(input: AnnouncementSaveInput): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.title !== undefined) row.title = input.title;
  if (input.body !== undefined) row.body = input.body;
  if (input.category !== undefined) row.category = input.category;
  if (input.eventDate !== undefined) row.event_date = input.eventDate;
  if (input.linkUrl !== undefined) row.link_url = input.linkUrl;
  if (input.imagePath !== undefined) row.image_path = input.imagePath;
  if (input.attachmentPath !== undefined) row.attachment_path = input.attachmentPath;
  if (input.attachmentName !== undefined) row.attachment_name = input.attachmentName;
  if (input.pinned !== undefined) row.pinned = input.pinned;
  if (input.isPublished !== undefined) row.is_published = input.isPublished;
  row.updated_at = new Date().toISOString();
  return row;
}

export async function requireAnnouncementManager(request: NextRequest) {
  const auth = await authenticate(request);
  if (!auth.ok) return { ok: false as const, response: auth.response };
  if (!canManageAnnouncements(auth.role)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Matangazo yanaweza kusimamiwa na Mwalimu, Afisa Masomo au Mkuu wa Shule pekee." },
        { status: 403 },
      ),
    };
  }
  const authorName = auth.staff?.name?.trim() || "Uongozi wa Shule";
  return { ok: true as const, auth, authorName };
}

export async function removeAnnouncementMedia(paths: (string | null | undefined)[]) {
  const unique = Array.from(new Set(paths.filter((p): p is string => Boolean(announcementMediaUrl(p)))));
  if (unique.length === 0) return;
  await announcementAdmin.storage.from(ANNOUNCEMENT_BUCKET).remove(unique);
}
