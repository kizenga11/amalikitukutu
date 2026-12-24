import { NextRequest, NextResponse } from "next/server";
import { toAnnouncement, type AnnouncementRow } from "@/lib/announcements";
import {
  announcementAdmin,
  parseAnnouncementInput,
  requireAnnouncementManager,
  toRowValues,
} from "@/lib/announcements-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT_COLUMNS =
  "id, title, body, category, event_date, link_url, image_path, attachment_path, attachment_name, pinned, is_published, created_by, created_by_name, created_at, updated_at";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const manage = request.nextUrl.searchParams.get("manage") === "1";
  if (manage) {
    const auth = await requireAnnouncementManager(request);
    if (!auth.ok) return auth.response;
  }

  let query = announcementAdmin
    .from("announcements")
    .select(SELECT_COLUMNS)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(60);
  if (!manage) query = query.eq("is_published", true);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Imeshindikana kupakia matangazo." }, { status: 500 });
  }
  const announcements = ((data ?? []) as unknown as AnnouncementRow[]).map(toAnnouncement);
  return NextResponse.json({ announcements }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAnnouncementManager(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }

  const parsed = parseAnnouncementInput({ ...body, isPublished: body.isPublished ?? true }, true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { data, error } = await announcementAdmin
    .from("announcements")
    .insert({
      ...toRowValues(parsed.input),
      created_by: auth.auth.staff?.id ?? null,
      created_by_name: auth.authorName,
    })
    .select(SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Imeshindikana kuhifadhi tangazo. Jaribu tena." }, { status: 500 });
  }
  return NextResponse.json({ announcement: toAnnouncement(data as unknown as AnnouncementRow) }, { status: 201 });
}
