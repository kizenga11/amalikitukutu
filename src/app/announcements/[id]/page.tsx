import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { categoryLabel, toAnnouncement, type AnnouncementRow } from "@/lib/announcements";
import { announcementAdmin } from "@/lib/announcements-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT_COLUMNS =
  "id, title, body, category, event_date, link_url, image_path, attachment_path, attachment_name, pinned, is_published, created_by, created_by_name, created_at, updated_at";

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("sw-TZ", { day: "2-digit", month: "long", year: "numeric" });
}

async function loadAnnouncement(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await announcementAdmin
    .from("announcements")
    .select(SELECT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as AnnouncementRow;
  if (!row.is_published) return null;
  return toAnnouncement(row);
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> },
): Promise<Metadata> {
  const { id } = await params;
  const item = await loadAnnouncement(id);
  if (!item) return { title: "Tangazo | Amali Kitukutu" };
  return {
    title: `${item.title} | Amali Kitukutu`,
    description: item.body.replace(/\s+/g, " ").trim().slice(0, 160) || "Tangazo la shule ya Amali Kitukutu.",
    openGraph: {
      title: item.title,
      description: item.body.replace(/\s+/g, " ").trim().slice(0, 160) || "Tangazo la shule ya Amali Kitukutu.",
      images: item.imageUrl ? [{ url: item.imageUrl }] : undefined,
    },
  };
}

export default async function AnnouncementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await loadAnnouncement(id);
  if (!item) notFound();

  const isExternal = Boolean(item.linkUrl && /^https?:\/\//i.test(item.linkUrl));

  return (
    <main className="ann-page">
      <div className="ann-page-shell">
        <div className="ann-page-topbar">
          <Link href="/#announcements" className="ann-page-back">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            Rudi kwenye matangazo
          </Link>
          <Link href="/" className="ann-page-home">Mwanzo</Link>
        </div>

        <article className="ann-page-card">
          <div className="ann-page-meta">
            <span className="ann-public-category">{categoryLabel(item.category)}</span>
            <span className="ann-page-date">{formatDate(item.eventDate ?? item.createdAt)}</span>
            {item.pinned && <span className="ann-public-pin">★ Imewekwa juu</span>}
          </div>

          <h1 className="ann-page-title">{item.title}</h1>
          <p className="ann-page-by">Imewekwa na {item.createdByName}</p>

          {item.imageUrl && (
            <figure className="ann-page-figure">
              {/* eslint-disable-next-line @next/next/no-img-element -- public uploaded image */}
              <img src={item.imageUrl} alt={item.title} className="ann-page-image" />
            </figure>
          )}

          {item.body && <div className="ann-page-body">{item.body}</div>}

          {(item.attachmentUrl || item.linkUrl) && (
            <div className="ann-page-actions">
              {item.attachmentUrl && (
                <a
                  href={item.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ann-page-attachment"
                >
                  📎 {item.attachmentName ?? "Pakua faili lililoambatanishwa"}
                </a>
              )}
              {item.linkUrl && (
                <a
                  href={item.linkUrl}
                  className="btn btn-primary"
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                >
                  Fungua kiungo
                </a>
              )}
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
