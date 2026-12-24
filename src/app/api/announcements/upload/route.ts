import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ANNOUNCEMENT_BUCKET, announcementMediaUrl } from "@/lib/announcements";
import { announcementAdmin, requireAnnouncementManager } from "@/lib/announcements-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAnnouncementManager(request);
  if (!auth.ok) return auth.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }

  const kind = form.get("kind") === "attachment" ? "attachment" : "image";
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Chagua faili la kupakia." }, { status: 400 });
  }

  const contentType = file.type.toLowerCase();
  if (kind === "image") {
    const ext = IMAGE_TYPES[contentType];
    if (!ext) {
      return NextResponse.json({ error: "Picha inahitaji kuwa JPG, PNG, WEBP au GIF." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Picha haipaswi kuzidi 5 MB." }, { status: 400 });
    }
    const path = `images/${randomUUID()}.${ext}`;
    const { error } = await announcementAdmin.storage
      .from(ANNOUNCEMENT_BUCKET)
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType, upsert: false });
    if (error) return NextResponse.json({ error: "Imeshindikana kupakia picha." }, { status: 500 });
    return NextResponse.json({ kind, path, url: announcementMediaUrl(path), name: file.name.slice(0, 200), contentType }, { status: 201 });
  }

  if (contentType !== "application/pdf") {
    return NextResponse.json({ error: "Kiambatisho kinahitaji kuwa faili ya PDF." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "PDF haipaswi kuzidi 10 MB." }, { status: 400 });
  }
  const path = `files/${randomUUID()}.pdf`;
  const { error } = await announcementAdmin.storage
    .from(ANNOUNCEMENT_BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType, upsert: false });
  if (error) return NextResponse.json({ error: "Imeshindikana kupakia PDF." }, { status: 500 });
  return NextResponse.json({ kind, path, url: announcementMediaUrl(path), name: file.name.slice(0, 200), contentType }, { status: 201 });
}
