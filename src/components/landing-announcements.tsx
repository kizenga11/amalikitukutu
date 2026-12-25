"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { categoryLabel, type Announcement } from "@/lib/announcements";

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function excerpt(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trimEnd()}…`;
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
        const href = `/announcements/${item.id}`;
        return (
          <article key={item.id} className={`card announcement ann-public-card${item.pinned ? " ann-public-card--pinned" : ""}`}>
            <Link href={href} className="ann-public-media" aria-label={`Soma tangazo: ${item.title}`}>
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- public uploaded image
                <img src={item.imageUrl} alt={item.title} />
              ) : (
                <div className="ann-public-media-fallback" aria-hidden="true">
                  <span>📢</span>
                </div>
              )}
            </Link>
            <div className="ann-public-badges">
              <span className="date-badge">{formatDate(item.eventDate ?? item.createdAt)}</span>
              <span className="ann-public-category">{categoryLabel(item.category)}</span>
              {item.pinned && <span className="ann-public-pin">★ Imewekwa juu</span>}
            </div>
            <h3>
              <Link href={href} className="ann-public-title-link">{item.title}</Link>
            </h3>
            {item.body && <p className="ann-public-body">{excerpt(item.body)}</p>}
            <Link href={href} className="btn btn-sm ann-public-read">
              Soma tangazo
            </Link>
            <div className="ann-public-meta">{item.createdByName}</div>
          </article>
        );
      })}
    </div>
  );
}
