"use client";

import { useEffect, useState, type ReactNode } from "react";
import { categoryLabel, type Announcement } from "@/lib/announcements";

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function LandingAnnouncements({ fallback }: { fallback: ReactNode }) {
  const [items, setItems] = useState<Announcement[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/announcements", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { announcements: [] }))
      .then((data: { announcements?: Announcement[] }) => setItems(data.announcements ?? []))
      .catch(() => setItems([]));
    return () => controller.abort();
  }, []);

  if (!items || items.length === 0) return <>{fallback}</>;

  return (
    <div className="ann-public-grid">
      {items.map((item) => {
        const isExternal = Boolean(item.linkUrl && /^https?:\/\//i.test(item.linkUrl));
        return (
          <article key={item.id} className={`card announcement ann-public-card${item.pinned ? " ann-public-card--pinned" : ""}`}>
            {item.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- public uploaded image
              <img src={item.imageUrl} alt={item.title} />
            )}
            <div className="ann-public-badges">
              <span className="date-badge">{formatDate(item.eventDate ?? item.createdAt)}</span>
              <span className="ann-public-category">{categoryLabel(item.category)}</span>
              {item.pinned && <span className="ann-public-pin">★ Imewekwa juu</span>}
            </div>
            <h3>{item.title}</h3>
            {item.body && <p className="ann-public-body">{item.body}</p>}
            {item.attachmentUrl && (
              <a
                href={item.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ann-public-attachment"
              >
                📎 {item.attachmentName ?? "Pakua faili"}
              </a>
            )}
            {item.linkUrl && (
              <a
                href={item.linkUrl}
                className="btn btn-sm"
                target={isExternal ? "_blank" : undefined}
                rel={isExternal ? "noopener noreferrer" : undefined}
              >
                Angalia Zaidi
              </a>
            )}
            <div className="ann-public-meta">{item.createdByName}</div>
          </article>
        );
      })}
    </div>
  );
}
