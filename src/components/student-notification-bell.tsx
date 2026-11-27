"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { Spinner } from "@/components/loading";
import { fetchStudentNotifications } from "@/lib/student-portal-api";
import {
  STUDENT_NOTIFICATION_KIND_LABELS,
  STUDENT_NOTIFICATIONS_REFRESH_EVENT,
  type StudentNotification,
  type StudentNotificationKind,
  type StudentNotificationTarget,
  type StudentNotificationsResponse,
} from "@/lib/student-notifications-types";
import "./notifications.css";

const POLL_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEEN_PREFIX = "amali.student.notifications.seen.";

type Filter = "all" | "assignments" | "notes";

export interface StudentNotificationBellHandle {
  open: () => void;
  close: () => void;
}

interface StudentNotificationBellProps {
  studentId: string;
  onNavigate: (target: StudentNotificationTarget, notification?: StudentNotification) => void;
  onOpenChange?: (open: boolean) => void;
}

function readSeen(studentId: string): string | null {
  try {
    return window.localStorage.getItem(`${SEEN_PREFIX}${studentId}`);
  } catch {
    return null;
  }
}

function writeSeen(studentId: string, value: string): void {
  try {
    window.localStorage.setItem(`${SEEN_PREFIX}${studentId}`, value);
  } catch {
    // Private browsing: the badge simply resets.
  }
}

function timeOf(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function ago(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many} ${count === 1 ? "iliyopita" : "zilizopita"}`;
}

function relativeTime(value: string, nowIso: string): string {
  const diff = Math.max(0, timeOf(nowIso) - timeOf(value));
  if (diff < 60_000) return "sasa hivi";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return ago(minutes, "dakika", "dakika");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ago(hours, "saa", "saa");
  return ago(Math.floor(hours / 24), "siku", "siku");
}

function absoluteTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function KindIcon({ kind }: { kind: StudentNotificationKind }) {
  const paths: Record<StudentNotificationKind, React.ReactNode> = {
    assignment_published: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="m9 15 2 2 4-4" />
      </>
    ),
    assignment_rolled_back: (
      <>
        <path d="M3 8h11a5 5 0 0 1 0 10H8" />
        <path d="m7 4-4 4 4 4" />
      </>
    ),
    assignment_rework: (
      <>
        <path d="M12 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11l5 5v3" />
        <path d="M17 17l3 3 3-3" />
        <path d="M20 20v-6" />
      </>
    ),
    note_published: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z" />
        <path d="M8 7h7M8 11h7M8 15h4" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[kind]}
    </svg>
  );
}

function NotificationRow({
  notification,
  nowIso,
  highlighted,
  onOpen,
}: {
  notification: StudentNotification;
  nowIso: string;
  highlighted: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" className="notif-item notif-item--clickable" onClick={onOpen}>
        <span className={`notif-icon notif-icon--${notification.severity}`} aria-hidden="true">
          <KindIcon kind={notification.kind} />
        </span>
        <span className="notif-item-main">
          <span className="notif-item-top">
            <span className="notif-item-title">{notification.title}</span>
            <span className="notif-item-time">
              {relativeTime(notification.timestamp, nowIso)}
            </span>
          </span>
          <span className="notif-item-message">{notification.message}</span>
          <span className="notif-item-meta">
            {STUDENT_NOTIFICATION_KIND_LABELS[notification.kind]}
            {" · "}
            {absoluteTime(notification.timestamp)}
          </span>
        </span>
        {highlighted && <span className="notif-unread-dot" aria-label="Haijasomwa" />}
      </button>
    </li>
  );
}

const StudentNotificationBell = forwardRef<
  StudentNotificationBellHandle,
  StudentNotificationBellProps
>(function StudentNotificationBell({ studentId, onNavigate, onOpenChange }, ref) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<StudentNotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [highlightIds, setHighlightIds] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchStudentNotifications());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Arifa hazikuweza kusomwa.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSeenAt(readSeen(studentId));
      void load();
    }, 0);
    const poll = setInterval(() => void load(), POLL_MS);
    const onFocus = () => void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onNoteOpened = () => void load();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(STUDENT_NOTIFICATIONS_REFRESH_EVENT, onNoteOpened);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(STUDENT_NOTIFICATIONS_REFRESH_EVENT, onNoteOpened);
    };
  }, [load, studentId]);

  const cutoff = useMemo(() => {
    if (seenAt) return seenAt;
    if (!data) return null;
    return new Date(timeOf(data.generatedAt) - DAY_MS).toISOString();
  }, [seenAt, data]);

  const unreadIds = useMemo(() => {
    if (!data || !cutoff) return [];
    return data.notifications
      .filter((item) => timeOf(item.timestamp) > timeOf(cutoff))
      .map((item) => item.id);
  }, [data, cutoff]);

  const unreadCount = unreadIds.length;
  const unreadNotes = data?.summary.unreadNotes ?? 0;

  const filtered = useMemo(() => {
    if (!data) return [];
    if (filter === "assignments") {
      return data.notifications.filter((item) => item.target === "assignments");
    }
    if (filter === "notes") {
      return data.notifications.filter((item) => item.target === "notes");
    }
    return data.notifications;
  }, [data, filter]);

  function markAllRead() {
    if (!data) return;
    setHighlightIds(new Set(unreadIds));
    setSeenAt(data.generatedAt);
    writeSeen(studentId, data.generatedAt);
  }

  const openPanel = useCallback(() => {
    if (data) {
      setHighlightIds(new Set(unreadIds));
      setSeenAt(data.generatedAt);
      writeSeen(studentId, data.generatedAt);
    }
    setOpen(true);
    onOpenChange?.(true);
  }, [data, unreadIds, studentId, onOpenChange]);

  const closePanel = useCallback(() => {
    setOpen(false);
    setHighlightIds(new Set());
    onOpenChange?.(false);
  }, [onOpenChange]);

  const togglePanel = useCallback(() => {
    if (open) closePanel();
    else openPanel();
  }, [open, closePanel, openPanel]);

  // The student portal's mobile bottom nav drives this same bell instead of
  // mounting a second notification component.
  useImperativeHandle(
    ref,
    () => ({ open: openPanel, close: closePanel }),
    [openPanel, closePanel],
  );

  function openNotification(notification: StudentNotification) {
    closePanel();
    onNavigate(notification.target, notification);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  const summary = data?.summary;
  const nowIso = data?.generatedAt ?? new Date(0).toISOString();

  return (
    <div className="notif-wrap" data-notification-root="">
      <button
        type="button"
        className={`icon-btn notif-trigger${open ? " notif-trigger--open" : ""}`}
        aria-label={unreadCount > 0 ? `Arifa, ${unreadCount} hazijasomwa` : "Arifa"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={togglePanel}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="icon"
          aria-hidden="true"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="notif-backdrop" onClick={closePanel} role="presentation" />
          <div className="notif-panel" role="dialog" aria-modal="false" aria-label="Arifa">
            <div className="notif-head">
              <div>
                <h3 className="notif-title">Arifa</h3>
                <p className="notif-sub">
                  {summary
                    ? `${summary.newAssignments} kazi mpya · ${summary.newNotes} notes mpya · ${summary.rolledBack + summary.rework} zilizorudishwa`
                    : "Inapakia arifa…"}
                </p>
              </div>
              {loading && <Spinner size={16} />}
            </div>

            <div className="notif-chips">
              <span className="notif-chip notif-chip--warn">
                {summary?.unreadNotes ?? 0} notes hazijafunguliwa
              </span>
              <span className="notif-chip">{summary?.newAssignments ?? 0} kazi mpya</span>
              <span className="notif-chip">{summary?.rolledBack ?? 0} zilirudishwa</span>
              <span className="notif-chip">{summary?.rework ?? 0} zilirudishwa kwako</span>
            </div>

            {unreadNotes > 0 && (
              <button
                type="button"
                className="sp-notif-notes"
                onClick={() => {
                  closePanel();
                  onNavigate("notes");
                }}
              >
                <span className="sp-notif-notes-icon" aria-hidden="true">📚</span>
                <span>
                  <strong>
                    Una notes {unreadNotes} {unreadNotes === 1 ? "ambayo" : "ambazo"} hujafungua
                  </strong>
                  <small>Bonyeza hapa kuzifungua</small>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            )}

            <div className="notif-tabs" role="tablist" aria-label="Vichujio vya arifa">
              {(
                [
                  ["all", "Zote"],
                  ["assignments", "Kazi"],
                  ["notes", "Notes"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  className={`notif-tab${filter === value ? " notif-tab--active" : ""}`}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="notif-list-wrap">
              {error && <div className="notif-error">{error}</div>}
              {loading && !data ? (
                <div className="notif-loading">
                  <Spinner size={20} />
                </div>
              ) : !data ? null : filtered.length === 0 ? (
                <div className="notif-empty">
                  <span className="notif-empty-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                  </span>
                  <p>Hakuna arifa hapa kwa sasa.</p>
                </div>
              ) : (
                <ul className="notif-list">
                  {filtered.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      nowIso={nowIso}
                      highlighted={highlightIds.has(notification.id)}
                      onOpen={() => openNotification(notification)}
                    />
                  ))}
                </ul>
              )}
            </div>

            <div className="notif-foot">
              <span className="notif-foot-note">
                {!data
                  ? "Arifa hazikupatikana"
                  : unreadCount > 0
                    ? `${unreadCount} hazijasomwa`
                    : "Umesoma zote"}
              </span>
              <div className="notif-foot-actions">
                <button
                  type="button"
                  className="notif-link"
                  onClick={() => void load()}
                  disabled={loading}
                >
                  Onyesha upya
                </button>
                <button
                  type="button"
                  className="notif-link notif-link--primary"
                  onClick={markAllRead}
                  disabled={!unreadCount}
                >
                  Weka zote kama zimesomwa
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
});

export default StudentNotificationBell;
