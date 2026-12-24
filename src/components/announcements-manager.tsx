"use client";

import "./announcements-manager.css";

import { useCallback, useEffect, useState } from "react";
import { ANNOUNCEMENT_CATEGORIES, categoryLabel, type Announcement } from "@/lib/announcements";
import { authedFetch } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

type FormState = {
  title: string;
  body: string;
  category: string;
  eventDate: string;
  linkUrl: string;
  imagePath: string | null;
  imageUrl: string | null;
  attachmentPath: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  pinned: boolean;
  isPublished: boolean;
};

const EMPTY_FORM: FormState = {
  title: "",
  body: "",
  category: "General",
  eventDate: "",
  linkUrl: "",
  imagePath: null,
  imageUrl: null,
  attachmentPath: null,
  attachmentUrl: null,
  attachmentName: null,
  pinned: false,
  isPublished: true,
};

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function toForm(announcement: Announcement | null): FormState {
  if (!announcement) return { ...EMPTY_FORM };
  return {
    title: announcement.title,
    body: announcement.body,
    category: announcement.category,
    eventDate: announcement.eventDate ?? "",
    linkUrl: announcement.linkUrl ?? "",
    imagePath: announcement.imageUrl ? (announcement.imageUrl.split("/").pop() ?? null) : null,
    imageUrl: announcement.imageUrl,
    attachmentPath: announcement.attachmentUrl ? (announcement.attachmentUrl.split("/").pop() ?? null) : null,
    attachmentUrl: announcement.attachmentUrl,
    attachmentName: announcement.attachmentName,
    pinned: announcement.pinned,
    isPublished: announcement.isPublished,
  };
}

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

async function assertOk(res: Response, fallback: string): Promise<void> {
  if (!res.ok) throw new Error(await readApiError(res, fallback));
}

export default function AnnouncementsManager() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"image" | "attachment" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await authedFetch("/api/announcements?manage=1");
      const data = (await res.json()) as { announcements?: Announcement[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Imeshindikana kupakia matangazo.");
      setAnnouncements(data.announcements ?? []);
      setError("");
    } catch (err) {
      setError(errorMessage(err, "Imeshindikana kupakia matangazo."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    authedFetch("/api/announcements?manage=1")
      .then(async (res) => {
        const data = (await res.json()) as { announcements?: Announcement[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Imeshindikana kupakia matangazo.");
        return data.announcements ?? [];
      })
      .then((list) => {
        if (!active) return;
        setAnnouncements(list);
        setError("");
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, "Imeshindikana kupakia matangazo."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function uploadFile(kind: "image" | "attachment", file: File | undefined) {
    if (!file) return;
    setUploading(kind);
    setError("");
    setNotice("");
    try {
      const data = new FormData();
      data.append("kind", kind);
      data.append("file", file);
      const res = await authedFetch("/api/announcements/upload", { method: "POST", body: data });
      const body = (await res.json().catch(() => ({}))) as {
        path?: string;
        url?: string | null;
        name?: string;
        error?: string;
      };
      if (!res.ok || !body.path) throw new Error(body.error ?? "Imeshindikana kupakia faili.");
      if (kind === "image") {
        setForm((current) => ({ ...current, imagePath: body.path!, imageUrl: body.url ?? null }));
      } else {
        setForm((current) => ({
          ...current,
          attachmentPath: body.path!,
          attachmentUrl: body.url ?? null,
          attachmentName: body.name ?? "Tangazo.pdf",
        }));
      }
    } catch (err) {
      setError(errorMessage(err, "Imeshindikana kupakia faili."));
    } finally {
      setUploading(null);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        title: form.title,
        body: form.body,
        category: form.category,
        eventDate: form.eventDate || null,
        linkUrl: form.linkUrl,
        imagePath: form.imagePath,
        attachmentPath: form.attachmentPath,
        attachmentName: form.attachmentName,
        pinned: form.pinned,
        isPublished: form.isPublished,
      };
      const res = await authedFetch(
        editingId ? `/api/announcements/${editingId}` : "/api/announcements",
        { method: editingId ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      await assertOk(res, "Imeshindikana kuhifadhi tangazo.");
      setNotice(editingId ? "Mabadiliko ya tangazo yamehifadhiwa." : "Tangazo limechapishwa kwenye ukurasa wa mwanzo.");
      setEditingId(null);
      setForm({ ...EMPTY_FORM });
      await load();
    } catch (err) {
      setError(errorMessage(err, "Imeshindikana kuhifadhi tangazo."));
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(item: Announcement) {
    setError("");
    setNotice("");
    try {
      const res = await authedFetch(`/api/announcements/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublished: !item.isPublished }),
      });
      await assertOk(res, "Imeshindikana kubadilisha hali ya tangazo.");
      setNotice(item.isPublished ? "Tangazo limefichwa." : "Tangazo limechapishwa.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "Imeshindikana kubadilisha hali ya tangazo."));
    }
  }

  async function remove(item: Announcement) {
    if (!window.confirm(`Futa tangazo "${item.title}"?`)) return;
    setError("");
    setNotice("");
    try {
      const res = await authedFetch(`/api/announcements/${item.id}`, { method: "DELETE" });
      await assertOk(res, "Imeshindikana kufuta tangazo.");
      if (editingId === item.id) {
        setEditingId(null);
        setForm({ ...EMPTY_FORM });
      }
      setNotice("Tangazo limefutwa.");
      await load();
    } catch (err) {
      setError(errorMessage(err, "Imeshindikana kufuta tangazo."));
    }
  }

  return (
    <div className="ann-manage">
      <div className="ann-manage-head">
        <div>
          <h1>Matangazo / Announcements</h1>
          <p>Pakia matangazo yanayoonekana kwenye ukurasa wa mwanzo (landing page) bila kufunga shule.</p>
        </div>
        <button
          type="button"
          className="ann-btn ann-btn--ghost"
          onClick={() => {
            setEditingId(null);
            setForm({ ...EMPTY_FORM });
            setError("");
            setNotice("");
          }}
        >
          + Tangazo Jipya
        </button>
      </div>

      {error && <div className="ann-alert ann-alert--error">{error}</div>}
      {notice && <div className="ann-alert ann-alert--ok">{notice}</div>}

      <div className="ann-manage-grid">
        <form className="ann-form panel" onSubmit={save}>
          <div className="ann-form-head">
            <h2>{editingId ? "Hariri tangazo" : "Tangazo jipya"}</h2>
            {editingId && (
              <button type="button" className="ann-link-btn" onClick={() => { setEditingId(null); setForm({ ...EMPTY_FORM }); }}>
                Ghairi
              </button>
            )}
          </div>

          <label className="ann-field">
            <span>Kichwa / Title *</span>
            <input
              type="text"
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              placeholder="Mfano: Uzinduzi wa muhula wa pili"
            />
          </label>

          <div className="ann-field-row">
            <label className="ann-field">
              <span>Aina / Category</span>
              <select value={form.category} onChange={(e) => update("category", e.target.value)}>
                {ANNOUNCEMENT_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>{category.label}</option>
                ))}
              </select>
            </label>
            <label className="ann-field">
              <span>Tarehe ya tukio (si lazima)</span>
              <input type="date" value={form.eventDate} onChange={(e) => update("eventDate", e.target.value)} />
            </label>
          </div>

          <label className="ann-field">
            <span>Ujumbe / Message</span>
            <textarea
              rows={6}
              maxLength={3000}
              value={form.body}
              onChange={(e) => update("body", e.target.value)}
              placeholder="Andika taarifa kamili kwa wanafunzi, wazazi na walimu..."
            />
          </label>

          <label className="ann-field">
            <span>Kiungo (si lazima)</span>
            <input
              type="text"
              value={form.linkUrl}
              onChange={(e) => update("linkUrl", e.target.value)}
              placeholder="https://... au /results"
            />
          </label>

          <div className="ann-uploads">
            <div className="ann-upload">
              <span className="ann-upload-label">Picha (JPG, PNG, WEBP, GIF · max 5 MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={uploading !== null}
                onChange={(e) => void uploadFile("image", e.target.files?.[0])}
              />
              {uploading === "image" && <small>Inapakia picha...</small>}
              {form.imageUrl && (
                <div className="ann-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded preview */}
                  <img src={form.imageUrl} alt="Picha ya tangazo" />
                  <button type="button" className="ann-link-btn" onClick={() => {
                    update("imagePath", null);
                    update("imageUrl", null);
                  }}>
                    Ondoa picha
                  </button>
                </div>
              )}
            </div>

            <div className="ann-upload">
              <span className="ann-upload-label">Kiambatisho PDF (max 10 MB)</span>
              <input
                type="file"
                accept="application/pdf"
                disabled={uploading !== null}
                onChange={(e) => void uploadFile("attachment", e.target.files?.[0])}
              />
              {uploading === "attachment" && <small>Inapakia PDF...</small>}
              {form.attachmentName && (
                <div className="ann-file-chip">
                  <span>{form.attachmentName}</span>
                  <button
                    type="button"
                    className="ann-link-btn"
                    onClick={() => {
                      update("attachmentPath", null);
                      update("attachmentUrl", null);
                      update("attachmentName", null);
                    }}
                  >
                    Ondoa
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="ann-checks">
            <label>
              <input type="checkbox" checked={form.pinned} onChange={(e) => update("pinned", e.target.checked)} />
              <span>Weka juu / Pin</span>
            </label>
            <label>
              <input type="checkbox" checked={form.isPublished} onChange={(e) => update("isPublished", e.target.checked)} />
              <span>Chapisha kwenye landing page</span>
            </label>
          </div>

          <button className="ann-btn ann-btn--primary" type="submit" disabled={saving || uploading !== null}>
            {saving ? "Inahifadhi..." : editingId ? "Hifadhi mabadiliko" : "Chapisha tangazo"}
          </button>
        </form>

        <div className="ann-list">
          <h2 className="ann-list-title">Matangazo yote ({announcements.length})</h2>
          {loading ? (
            <div className="ann-empty">Inapakia matangazo...</div>
          ) : announcements.length === 0 ? (
            <div className="ann-empty">Bado hakuna tangazo. Jaza fomu upande wa kushoto kuchapisha la kwanza.</div>
          ) : (
            announcements.map((item) => (
              <article key={item.id} className={`ann-item${item.pinned ? " ann-item--pinned" : ""}`}>
                <div className="ann-item-top">
                  <div className="ann-badges">
                    <span className="ann-badge">{categoryLabel(item.category)}</span>
                    {item.pinned && <span className="ann-badge ann-badge--pin">Imewekwa juu</span>}
                    <span className={`ann-badge ${item.isPublished ? "ann-badge--live" : "ann-badge--draft"}`}>
                      {item.isPublished ? "Imechapishwa" : "Rasimu"}
                    </span>
                  </div>
                  <small>{formatDate(item.createdAt)}</small>
                </div>
                <h3>{item.title}</h3>
                {item.eventDate && <p className="ann-event-date">Tarehe ya tukio: {formatDate(item.eventDate)}</p>}
                {item.body && <p className="ann-body">{item.body}</p>}
                {item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- public uploaded image
                  <img className="ann-item-img" src={item.imageUrl} alt={item.title} />
                )}
                {item.attachmentUrl && (
                  <a className="ann-attachment" href={item.attachmentUrl} target="_blank" rel="noopener noreferrer">
                    📎 {item.attachmentName ?? "Pakua PDF"}
                  </a>
                )}
                <div className="ann-item-meta">Iliwekwa na: {item.createdByName}</div>
                <div className="ann-item-actions">
                  <button type="button" className="ann-btn ann-btn--small" onClick={() => {
                    setEditingId(item.id);
                    setForm(toForm(item));
                    setError("");
                    setNotice("");
                  }}>Hariri</button>
                  <button type="button" className="ann-btn ann-btn--small ann-btn--ghost" onClick={() => void togglePublished(item)}>
                    {item.isPublished ? "Ficha" : "Chapisha"}
                  </button>
                  <button type="button" className="ann-btn ann-btn--small ann-btn--danger" onClick={() => void remove(item)}>
                    Futa
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
