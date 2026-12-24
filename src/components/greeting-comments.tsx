"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  COMMENT_EMOJIS,
  REACTION_EMOJIS,
  type CommentReaction,
  type GreetingComment,
} from "@/lib/greeting-comments";

const CLIENT_ID_KEY = "ak_greeting_client_id";
const AUTHOR_NAME_KEY = "ak_greeting_author_name";

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }
  return `ak${Date.now().toString(36)}${Math.random().toString(36).slice(2, 16)}`;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 60_000) return "sasa hivi";
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `dakika ${mins} zilizopita`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `saa ${hours} zilizopita`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "jana";
  if (days < 7) return `siku ${days} zilizopita`;
  return new Date(iso).toLocaleDateString("sw-TZ", { day: "numeric", month: "short", year: "numeric" });
}

const AVATAR_COLORS = ["#1b4332", "#2d6a4f", "#8b5e34", "#9a6700", "#3f6212", "#1d4ed8", "#7c3aed"];

function avatarColor(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function CommentItem({
  comment,
  clientId,
  savedName,
  isReply = false,
  onReact,
  onReply,
}: {
  comment: GreetingComment;
  clientId: string;
  savedName: string;
  isReply?: boolean;
  onReact: (commentId: string, emoji: string) => Promise<void>;
  onReply: (parentId: string, name: string, message: string, emoji: string) => Promise<boolean>;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyName, setReplyName] = useState(savedName);
  const [replyText, setReplyText] = useState("");
  const [replyEmoji, setReplyEmoji] = useState<string>("🎄");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [busyEmoji, setBusyEmoji] = useState("");
  const [showAllReplies, setShowAllReplies] = useState(false);

  const replies = comment.replies ?? [];
  const visibleReplies = showAllReplies ? replies : replies.slice(0, 2);
  const totalLikes = comment.reactions.reduce((sum, r) => sum + r.count, 0);

  async function handleReact(emoji: string) {
    if (busyEmoji) return;
    setBusyEmoji(emoji);
    try {
      await onReact(comment.id, emoji);
    } finally {
      setBusyEmoji("");
    }
  }

  async function handleReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (replyBusy) return;
    setReplyError("");
    const name = (replyName || savedName).trim();
    const text = replyText.trim();
    if (name.length < 2) {
      setReplyError("Andika jina lako (herufi 2 au zaidi).");
      return;
    }
    if (!text) {
      setReplyError("Andika jibu kwanza.");
      return;
    }
    setReplyBusy(true);
    const ok = await onReply(comment.id, name, text, replyEmoji);
    setReplyBusy(false);
    if (ok) {
      setReplyText("");
      setReplyOpen(false);
      setShowAllReplies(true);
    } else {
      setReplyError("Jibu halikutumwa. Jaribu tena.");
    }
  }

  return (
    <article className={`gc-item${isReply ? " gc-item--reply" : ""}`}>
      <div className="gc-avatar" style={{ backgroundColor: avatarColor(comment.author_name) }} aria-hidden="true">
        {initials(comment.author_name) || "A"}
      </div>

      <div className="gc-item-body">
        <div className="gc-bubble">
          <div className="gc-meta">
            <span className="gc-author">{comment.author_name}</span>
            <span className="gc-time" title={new Date(comment.created_at).toLocaleString("sw-TZ")}>
              {relativeTime(comment.created_at)}
            </span>
            <span className="gc-emoji-badge" aria-hidden="true">{comment.emoji}</span>
          </div>
          <p className="gc-message">{comment.message}</p>
        </div>

        <div className="gc-reactions-bar">
          {totalLikes > 0 ? (
            <div className="gc-reaction-summary" aria-label={`Hisia ${totalLikes}`}>
              {comment.reactions.slice(0, 3).map((r) => (
                <span key={r.emoji} className="gc-summary-chip" aria-hidden="true">{r.emoji}</span>
              ))}
              <span>{totalLikes}</span>
            </div>
          ) : null}
          <div className="gc-quick-reactions" role="group" aria-label="Onyesha hisia">
            {REACTION_EMOJIS.map((emoji) => {
              const found = comment.reactions.find((r) => r.emoji === emoji);
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`gc-react-btn${found?.mine ? " is-mine" : ""}`}
                  onClick={() => void handleReact(emoji)}
                  disabled={busyEmoji !== ""}
                  aria-label={`Hisia ${emoji}${found?.count ? `, ${found.count}` : ""}`}
                  aria-pressed={Boolean(found?.mine)}
                  title={emoji}
                >
                  <span aria-hidden="true">{emoji}</span>
                  {found?.count ? <span className="gc-react-count">{found.count}</span> : null}
                </button>
              );
            })}
          </div>
          {!isReply ? (
            <button
              type="button"
              className={`gc-reply-toggle${replyOpen ? " is-active" : ""}`}
              onClick={() => {
                setReplyOpen((v) => !v);
                setReplyError("");
              }}
            >
              Jibu{replies.length ? ` (${replies.length})` : ""}
            </button>
          ) : null}
        </div>

        {!isReply && visibleReplies.length ? (
          <div className="gc-replies">
            {visibleReplies.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                clientId={clientId}
                savedName={savedName}
                isReply
                onReact={onReact}
                onReply={onReply}
              />
            ))}
            {replies.length > 2 ? (
              <button type="button" className="gc-show-more" onClick={() => setShowAllReplies((v) => !v)}>
                {showAllReplies ? "Ficha majibu" : `Onyesha majibu mengine (${replies.length - 2})`}
              </button>
            ) : null}
          </div>
        ) : null}

        {!isReply && replyOpen ? (
          <form className="gc-reply-form" onSubmit={handleReplySubmit}>
            <input
              type="text"
              className="gc-input gc-reply-name"
              placeholder="Jina lako"
              value={replyName}
              maxLength={80}
              onChange={(e) => setReplyName(e.target.value)}
              aria-label="Jina lako kwa jibu"
            />
            <div className="gc-reply-row">
              <input
                type="text"
                className="gc-input"
                placeholder="Andika jibu la salamu..."
                value={replyText}
                maxLength={600}
                onChange={(e) => setReplyText(e.target.value)}
                aria-label="Jibu"
              />
              <button type="submit" className="gc-send" disabled={replyBusy}>
                {replyBusy ? "..." : "Tuma"}
              </button>
            </div>
            <div className="gc-reply-emoji" role="group" aria-label="Chagua emoji">
              {COMMENT_EMOJIS.slice(0, 8).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={`gc-emoji-chip${replyEmoji === emoji ? " is-selected" : ""}`}
                  onClick={() => setReplyEmoji(emoji)}
                  aria-label={`Emoji ${emoji}`}
                  aria-pressed={replyEmoji === emoji}
                >
                  {emoji}
                </button>
              ))}
            </div>
            {replyError ? <p className="gc-error" role="alert">{replyError}</p> : null}
          </form>
        ) : null}
      </div>
    </article>
  );
}

export default function GreetingComments() {
  const [clientId, setClientId] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [emoji, setEmoji] = useState<string>("🎄");
  const [comments, setComments] = useState<GreetingComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  const loadComments = useCallback(async (cid: string) => {
    setError("");
    try {
      const res = await fetch(`/api/greeting-comments?clientId=${encodeURIComponent(cid)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("load failed");
      const data = (await res.json()) as { comments: GreetingComment[] };
      setComments(data.comments ?? []);
    } catch {
      setError("Maoni hayakupakia. Bonyeza 'Jaribu tena'.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.resolve();
      let cid = "";
      let savedName = "";
      try {
        cid = window.localStorage.getItem(CLIENT_ID_KEY) ?? "";
        if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cid)) {
          cid = makeClientId();
          window.localStorage.setItem(CLIENT_ID_KEY, cid);
        }
        savedName = window.localStorage.getItem(AUTHOR_NAME_KEY) ?? "";
      } catch {
        cid = makeClientId();
      }
      if (!active) return;
      if (savedName) setName(savedName);
      setClientId(cid);
      await loadComments(cid);
    })();
    return () => {
      active = false;
    };
  }, [loadComments]);

  const { topLevel, byParent } = useMemo(() => {
    const byParent = new Map<string, GreetingComment[]>();
    const topLevel: GreetingComment[] = [];
    for (const c of comments) {
      if (c.parent_id) {
        const list = byParent.get(c.parent_id) ?? [];
        list.push(c);
        byParent.set(c.parent_id, list);
      } else {
        topLevel.push(c);
      }
    }
    for (const list of byParent.values()) {
      list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    }
    return { topLevel, byParent };
  }, [comments]);

  const totalCount = comments.length;

  function mergeComment(created: GreetingComment) {
    setComments((prev) => [created, ...prev]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !clientId) return;
    setFormError("");
    setSuccess("");
    const cleanName = name.trim();
    const cleanMessage = message.trim();
    if (cleanName.length < 2) {
      setFormError("Tafadhali andika jina lako (herufi 2 hadi 80).");
      return;
    }
    if (!cleanMessage) {
      setFormError("Andika salamu au maoni kwanza.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/greeting-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName: cleanName, message: cleanMessage, emoji, clientId }),
      });
      const data = (await res.json()) as { comment?: GreetingComment; error?: string };
      if (!res.ok || !data.comment) throw new Error(data.error ?? "Imeshindikana");
      mergeComment(data.comment);
      setMessage("");
      setSuccess("Salamu yako imetumwa! Asante 🎄");
      try {
        window.localStorage.setItem(AUTHOR_NAME_KEY, cleanName);
      } catch {
        // ignore storage restrictions
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Imeshindikana kutuma. Jaribu tena.");
    } finally {
      setBusy(false);
    }
  }

  const handleReact = useCallback(
    async (commentId: string, reactionEmoji: string) => {
      if (!clientId) return;
      const res = await fetch("/api/greeting-comments/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId, emoji: reactionEmoji, clientId }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { reactions: CommentReaction[] };
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, reactions: data.reactions ?? [] } : c)),
      );
    },
    [clientId],
  );

  const handleReply = useCallback(
    async (parentId: string, authorName: string, text: string, replyEmoji: string): Promise<boolean> => {
      if (!clientId) return false;
      try {
        const res = await fetch("/api/greeting-comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            authorName,
            message: text,
            emoji: replyEmoji,
            clientId,
            parentId,
          }),
        });
        const data = (await res.json()) as { comment?: GreetingComment; error?: string };
        if (!res.ok || !data.comment) return false;
        mergeComment(data.comment);
        try {
          window.localStorage.setItem(AUTHOR_NAME_KEY, authorName);
        } catch {
          // ignore storage restrictions
        }
        return true;
      } catch {
        return false;
      }
    },
    [clientId],
  );

  return (
    <section className="gc-section container" aria-label="Maoni na salamu za Krismasi">
      <div className="gc-heading">
        <div>
          <p className="salamu-kicker">Maoni na Salamu</p>
          <h2>Wacha salamu yako 🎄</h2>
          <p className="gc-subheading">
            Andika jina lako, chagua emoji, na upe salamu kwa Uongozi wa Shule ya Amali Kitukutu —
            pia unaweza kujibu maoni ya wengine.
          </p>
        </div>
        <span className="gc-count" aria-label={`Maoni ${totalCount}`}>
          {totalCount} {totalCount === 1 ? "maoni" : "maoni"}
        </span>
      </div>

      <form className="gc-composer" onSubmit={handleSubmit}>
        <div className="gc-composer-top">
          <div className="gc-input-name">
            <label htmlFor="gc-name">Jina lako</label>
            <input
              id="gc-name"
              type="text"
              className="gc-input"
              placeholder="Mfano: Mama wa Mwanafunzi / Jina Kamili"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="gc-emoji-picker" role="group" aria-label="Chagua emoji ya maoni">
            {COMMENT_EMOJIS.map((item) => (
              <button
                key={item}
                type="button"
                className={`gc-emoji-chip${emoji === item ? " is-selected" : ""}`}
                onClick={() => setEmoji(item)}
                aria-label={`Emoji ${item}`}
                aria-pressed={emoji === item}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="gc-composer-bottom">
          <textarea
            className="gc-input gc-textarea"
            placeholder="Andika salamu yako ya Krismasi na Mwaka Mpya..."
            value={message}
            maxLength={600}
            rows={3}
            onChange={(e) => setMessage(e.target.value)}
            aria-label="Maoni yako"
          />
          <div className="gc-composer-actions">
            <span className="gc-char-count">{message.length}/600</span>
            <button type="submit" className="gc-post" disabled={busy || !clientId}>
              {busy ? "Inatuma..." : "Tuma Maoni"}
            </button>
          </div>
        </div>
        {formError ? <p className="gc-error" role="alert">{formError}</p> : null}
        {success ? <p className="gc-success" role="status">{success}</p> : null}
      </form>

      {error ? (
        <div className="gc-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadComments(clientId)}>Jaribu tena</button>
        </div>
      ) : null}

      {loading ? (
        <div className="gc-loading" aria-live="polite">Inapakia maoni...</div>
      ) : topLevel.length === 0 ? (
        <div className="gc-empty">
          <span aria-hidden="true">🎄✨</span>
          <p>Bado hakuna maoni. Kuwa wa kwanza kutuma salamu!</p>
        </div>
      ) : (
        <div className="gc-list">
          {topLevel.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={{ ...comment, replies: byParent.get(comment.id) ?? [] }}
              clientId={clientId}
              savedName={name.trim()}
              onReact={handleReact}
              onReply={handleReply}
            />
          ))}
        </div>
      )}
    </section>
  );
}
