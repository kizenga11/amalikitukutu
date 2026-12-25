import { NextRequest, NextResponse } from "next/server";
import { toAnnouncement, type AnnouncementRow } from "@/lib/announcements";
import {
  announcementAdmin,
  parseAnnouncementInput,
  removeAnnouncementMedia,
  requireAnnouncementManager,
  toRowValues,
} from "@/lib/announcements-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT_COLUMNS =
  "id, title, body, category, event_date, link_url, image_path, attachment_path, attachment_name, pinned, is_published, created_by, created_by_name, created_at, updated_at";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Tangazo halali halijapatikana." }, { status: 400 });

  const { data, error } = await announcementAdmin
    .from("announcements")
    .select(SELECT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Imeshindikana kusoma tangazo." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Tangazo halijapatikana." }, { status: 404 });

  const row = data as unknown as AnnouncementRow;
  // Public can only read published announcements.
  if (!row.is_published) {
    return NextResponse.json({ error: "Tangazo halijapatikana." }, { status: 404 });
  }
  return NextResponse.json({ announcement: toAnnouncement(row) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await requireAnnouncementManager(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Tangazo halali halijapatikana." }, { status: 400 });

  const { data: existing, error: fetchError } = await announcementAdmin
    .from("announcements")
    .select(SELECT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (fetchError) return NextResponse.json({ error: "Imeshindikana kusoma tangazo." }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Tangazo halijapatikana." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }

  const parsed = parseAnnouncementInput(body, false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { data, error } = await announcementAdmin
    .from("announcements")
    .update(toRowValues(parsed.input))
    .eq("id", id)
    .select(SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Imeshindikana kuhifadhi mabadiliko." }, { status: 500 });
  }

  const old = existing as unknown as AnnouncementRow;
  const updated = data as unknown as AnnouncementRow;
  const staleMedia: (string | null)[] = [];
  if (parsed.input.imagePath !== undefined && old.image_path !== updated.image_path) {
    staleMedia.push(old.image_path);
  }
  if (parsed.input.attachmentPath !== undefined && old.attachment_path !== updated.attachment_path) {
    staleMedia.push(old.attachment_path);
  }
  if (staleMedia.length > 0) await removeAnnouncementMedia(staleMedia);

  return NextResponse.json({ announcement: toAnnouncement(updated) });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await requireAnnouncementManager(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Tangazo halali halijapatikana." }, { status: 400 });

  const { data: existing, error: fetchError } = await announcementAdmin
    .from("announcements")
    .select("image_path, attachment_path")
    .eq("id", id)
    .maybeSingle();
  if (fetchError) return NextResponse.json({ error: "Imeshindikana kusoma tangazo." }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Tangazo halijapatikana." }, { status: 404 });

  const { error } = await announcementAdmin.from("announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Imeshindikana kufuta tangazo." }, { status: 500 });

  await removeAnnouncementMedia([existing.image_path as string | null, existing.attachment_path as string | null]);
  return NextResponse.json({ ok: true });
}
