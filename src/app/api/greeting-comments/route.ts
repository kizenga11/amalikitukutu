import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  COMMENT_EMOJIS,
  GREETING_SLUG,
  type CommentReaction,
  type GreetingComment,
} from "@/lib/greeting-comments";
import { isGreetingSeasonActive } from "@/lib/greeting-season";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing Supabase environment variables");
}

const admin: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface CommentRow {
  id: string;
  parent_id: string | null;
  author_name: string;
  message: string;
  emoji: string;
  created_at: string;
}

interface ReactionRow {
  comment_id: string;
  emoji: string;
  client_id: string;
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max + 1);
}

function validEmoji(value: unknown): value is string {
  return typeof value === "string" && (COMMENT_EMOJIS as readonly string[]).includes(value);
}

function validClientId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(value);
}

export async function GET(request: NextRequest) {
  const clientId = request.nextUrl.searchParams.get("clientId") ?? "";
  const safeClientId = validClientId(clientId) ? clientId : "";

  const [{ data: commentRows, error: commentError }, { data: reactionRows, error: reactionError }] =
    await Promise.all([
      admin
        .from("greeting_comments")
        .select("id, parent_id, author_name, message, emoji, created_at")
        .eq("slug", GREETING_SLUG)
        .order("created_at", { ascending: false })
        .limit(300),
      admin
        .from("greeting_comment_reactions")
        .select("comment_id, emoji, client_id")
        .limit(3000),
    ]);

  if (commentError || reactionError) {
    return NextResponse.json({ error: "Imeshindikana kupakia maoni." }, { status: 500 });
  }

  const reactionMap = new Map<string, Map<string, { count: number; mine: boolean }>>();
  for (const row of (reactionRows ?? []) as ReactionRow[]) {
    let byEmoji = reactionMap.get(row.comment_id);
    if (!byEmoji) {
      byEmoji = new Map();
      reactionMap.set(row.comment_id, byEmoji);
    }
    const entry = byEmoji.get(row.emoji) ?? { count: 0, mine: false };
    entry.count += 1;
    if (safeClientId && row.client_id === safeClientId) entry.mine = true;
    byEmoji.set(row.emoji, entry);
  }

  const comments: GreetingComment[] = ((commentRows ?? []) as CommentRow[]).map((row) => {
    const reactions: CommentReaction[] = Array.from(reactionMap.get(row.id) ?? [], ([emoji, value]) => ({
      emoji,
      ...value,
    })).sort((a, b) => b.count - a.count);
    return { ...row, reactions };
  });

  return NextResponse.json({ comments }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!isGreetingSeasonActive()) {
    return NextResponse.json(
      { error: "Salamu za Krismasi na Mwaka Mpya zinapatikana kuanzia tarehe 15 Desemba hadi 9 Januari." },
      { status: 403 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ombi halali linahitajika." }, { status: 400 });
  }

  // Comments are anonymous: no name is collected or displayed.
  const authorName = "Mwanajamii";
  const message = cleanText(body.message, 600);
  const emoji = validEmoji(body.emoji) ? body.emoji : "🎄";
  const clientId = body.clientId;
  const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;

  if (!validClientId(clientId)) {
    return NextResponse.json({ error: "Kitambulisho cha kifaa hakijapatikana." }, { status: 400 });
  }
  if (message.length < 1 || message.length > 600) {
    return NextResponse.json({ error: "Andika ujumbe mfupi (hadi herufi 600)." }, { status: 400 });
  }

  if (parentId) {
    const { data: parent, error: parentError } = await admin
      .from("greeting_comments")
      .select("id, parent_id")
      .eq("id", parentId)
      .eq("slug", GREETING_SLUG)
      .maybeSingle();
    if (parentError) {
      return NextResponse.json({ error: "Imeshindikana kuhakiki jibu." }, { status: 500 });
    }
    if (!parent || parent.parent_id !== null) {
      return NextResponse.json({ error: "Jibu halali halijapatikana." }, { status: 400 });
    }
  }

  const { data, error } = await admin
    .from("greeting_comments")
    .insert({
      slug: GREETING_SLUG,
      parent_id: parentId,
      author_name: authorName,
      message,
      emoji,
      client_id: clientId,
    })
    .select("id, parent_id, author_name, message, emoji, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Imeshindikana kutuma maoni. Jaribu tena." }, { status: 500 });
  }

  return NextResponse.json(
    { comment: { ...(data as CommentRow), reactions: [] } satisfies GreetingComment },
    { status: 201 },
  );
}
