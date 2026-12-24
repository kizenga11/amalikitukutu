// Shared types and constants for the /salamu greeting guestbook.

export const GREETING_SLUG = "christmas-2026";

export const COMMENT_EMOJIS = [
  "🎄",
  "❤️",
  "🎉",
  "✨",
  "🙌",
  "😊",
  "👏",
  "🌟",
  "🎁",
  "🕊️",
  "👍",
  "😂",
] as const;

export const REACTION_EMOJIS = [
  "❤️",
  "🎄",
  "🎉",
  "👏",
  "✨",
  "🙌",
] as const;

export interface CommentReaction {
  emoji: string;
  count: number;
  mine: boolean;
}

export interface GreetingComment {
  id: string;
  parent_id: string | null;
  author_name: string;
  message: string;
  emoji: string;
  created_at: string;
  reactions: CommentReaction[];
  replies?: GreetingComment[];
}
