"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  COMMENT_EMOJIS,
  REACTION_EMOJIS,
  type CommentReaction,
  type GreetingComment,
} from "@/lib/greeting-comments";

const CLIENT_ID_KEY = "ak_greeting_client_id";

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

function CommentItem({
  comment,
  isReply = false,
  onReact,
  onReply,
}: {
  comment: GreetingComment;
  isReply?: boolean;
  onReact: (commentId: string, emoji: string) => Promise<void>;
  onReply: (parentId: string, message: string, emoji: string) => Promise<boolean>;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyEmoji, setReplyEmoji] = useState<string>("🎄");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [busyEmoji, setBusyEmoji] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showAllReplies, setShowAllReplies] = useState(false);

  const replies = comment.replies ?? [];
  const visibleReplies = showAllReplies ? replies : replies.slice(0, 2);
  const totalLikes = comment.reactions.reduce((sum, r) => sum + r.count, 0);
  const liked = comment.reactions.some((r) => r.emoji === "❤️" && r.mine);

  async function handleReact(emoji: string) {
    if (busyEmoji) return;
    setPickerOpen(false);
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
    const text = replyText.trim();
    if (!text) {
      setReplyError("Andika jibu kwanza.");
      return;
    }
    setReplyBusy(true);
    const ok = await onReply(comment.id, text, replyEmoji);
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
      <span className="gc-avatar gc-avatar--emoji" aria-hidden="true">{comment.emoji}</span>

      <div className="gc-item-body">
        <div className="gc-bubble">
          <p className="gc-message">{comment.message}</p>
          <span className="gc-time" title={new Date(comment.created_at).toLocaleString("sw-TZ")}>
            {relativeTime(comment.created_at)}
          </span>
        </div>

        <div className="gc-actions">
          {totalLikes > 0 ? (
            <span className="gc-reaction-summary" aria-label={`Hisia ${totalLikes}`}>
              {comment.reactions.slice(0, 3).map((r) => (
                <span key={r.emoji} aria-hidden="true">{r.emoji}</span>
              ))}
              <span className="gc-summary-count">{totalLikes}</span>
            </span>
          ) : null}

          <button
            type="button"
            className={`gc-action-btn${liked ? " is-mine" : ""}`}
            onClick={() => void handleReact("❤️")}
            disabled={busyEmoji !== ""}
            aria-label="Penda maoni haya"
            aria-pressed={liked}
            title="Penda"
          >
            <span aria-hidden="true">❤️</span>
          </button>

          <div className="gc-picker-wrap">
            <button
              type="button"
              className={`gc-action-btn${pickerOpen ? " is-open" : ""}`}
              onClick={() => setPickerOpen((v) => !v)}
              aria-label="Chagua hisia nyingine"
              aria-expanded={pickerOpen}
              title="Hisia zaidi"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 14.5s1.3 1.7 3.5 1.7 3.5-1.7 3.5-1.7" />
                <line x1="9" y1="9.5" x2="9.01" y2="9.5" />
                <line x1="15" y1="9.5" x2="15.01" y2="9.5" />
              </svg>
            </button>
            {pickerOpen ? (
              <div className="gc-picker" role="group" aria-label="Chagua emoji ya hisia">
                {REACTION_EMOJIS.map((emoji) => {
                  const found = comment.reactions.find((r) => r.emoji === emoji);
                  return (
                    <button
                      key={emoji}
                      type="button"
                      className={`gc-picker-emoji${found?.mine ? " is-mine" : ""}`}
                      onClick={() => void handleReact(emoji)}
                      aria-label={`Hisia ${emoji}`}
                      aria-pressed={Boolean(found?.mine)}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            ) : null}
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
              Jibu{replies.length ? ` · ${replies.length}` : ""}
            </button>
          ) : null}
        </div>

        {!isReply && visibleReplies.length ? (
          <div className="gc-replies">
            {visibleReplies.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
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
            <div className="gc-reply-input-row">
              <input
                type="text"
                className="gc-input"
                placeholder="Andika jibu..."
                value={replyText}
                maxLength={600}
                onChange={(e) => setReplyText(e.target.value)}
                aria-label="Jibu"
              />
              <button type="submit" className="gc-send" disabled={replyBusy}>
                {replyBusy ? "..." : "Tuma"}
              </button>
            </div>
            <div className="gc-emoji-strip gc-emoji-strip--small" role="group" aria-label="Chagua emoji ya jibu">
              {COMMENT_EMOJIS.slice(0, 8).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`gc-emoji-chip${replyEmoji === item ? " is-selected" : ""}`}
                  onClick={() => setReplyEmoji(item)}
                  aria-label={`Emoji ${item}`}
                  aria-pressed={replyEmoji === item}
                >
                  {item}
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
      try {
        cid = window.localStorage.getItem(CLIENT_ID_KEY) ?? "";
        if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cid)) {
          cid = makeClientId();
          window.localStorage.setItem(CLIENT_ID_KEY, cid);
        }
      } catch {
        cid = makeClientId();
      }
      if (!active) return;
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !clientId) return;
    setFormError("");
    setSuccess("");
    const cleanMessage = message.trim();
    if (!cleanMessage) {
      setFormError("Andika salamu au maoni kwanza.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/greeting-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: cleanMessage, emoji, clientId }),
      });
      const data = (await res.json()) as { comment?: GreetingComment; error?: string };
      if (!res.ok || !data.comment) throw new Error(data.error ?? "Imeshindikana");
      setComments((prev) => [data.comment!, ...prev]);
      setMessage("");
      setSuccess("Salamu yako imetumwa! 🎄");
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
    async (parentId: string, text: string, replyEmoji: string): Promise<boolean> => {
      if (!clientId) return false;
      try {
        const res = await fetch("/api/greeting-comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, emoji: replyEmoji, clientId, parentId }),
        });
        const data = (await res.json()) as { comment?: GreetingComment };
        if (!res.ok || !data.comment) return false;
        setComments((prev) => [data.comment!, ...prev]);
        return true;
      } catch {
        return false;
      }
    },
    [clientId],
  );

  return (
    <section className="gc-section container" aria-label="Maoni">
      <div className="gc-heading">
        <h2>Maoni</h2>
        <span className="gc-count">{comments.length}</span>
      </div>

      <form className="gc-composer" onSubmit={handleSubmit}>
        <div className="gc-composer-main">
          <span className="gc-avatar gc-avatar--emoji" aria-hidden="true">{emoji}</span>
          <textarea
            className="gc-input gc-textarea"
            placeholder="Andika salamu yako ya Krismasi na Mwaka Mpya..."
            value={message}
            maxLength={600}
            rows={2}
            onChange={(e) => setMessage(e.target.value)}
            aria-label="Maoni yako"
          />
        </div>
        <div className="gc-composer-bar">
          <div className="gc-emoji-strip" role="group" aria-label="Chagua emoji">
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
          <button type="submit" className="gc-post" disabled={busy || !clientId}>
            {busy ? "..." : "Tuma"}
          </button>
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
              onReact={handleReact}
              onReply={handleReply}
            />
          ))}
        </div>
      )}
    </section>
  );
}
