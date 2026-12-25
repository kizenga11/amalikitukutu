import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { GREETING_SLUG, REACTION_EMOJIS } from "@/lib/greeting-comments";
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

  const commentId = typeof body.commentId === "string" ? body.commentId : "";
  const emoji = typeof body.emoji === "string" ? body.emoji : "";
  const clientId = typeof body.clientId === "string" ? body.clientId : "";

  if (!/^[0-9a-f-]{36}$/i.test(commentId)) {
    return NextResponse.json({ error: "Maoni halali hayajapatikana." }, { status: 400 });
  }
  if (!(REACTION_EMOJIS as readonly string[]).includes(emoji)) {
    return NextResponse.json({ error: "Emoji halali inahitajika." }, { status: 400 });
  }
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(clientId)) {
    return NextResponse.json({ error: "Kitambulisho cha kifaa hakijapatikana." }, { status: 400 });
  }

  const { data: comment, error: findError } = await admin
    .from("greeting_comments")
    .select("id")
    .eq("id", commentId)
    .eq("slug", GREETING_SLUG)
    .maybeSingle();

  if (findError) {
    return NextResponse.json({ error: "Imeshindikana kuhakiki maoni." }, { status: 500 });
  }
  if (!comment) {
    return NextResponse.json({ error: "Maoni hayajapatikana." }, { status: 404 });
  }

  const { data: existing, error: checkError } = await admin
    .from("greeting_comment_reactions")
    .select("comment_id")
    .eq("comment_id", commentId)
    .eq("emoji", emoji)
    .eq("client_id", clientId)
    .maybeSingle();

  if (checkError) {
    return NextResponse.json({ error: "Imeshindikana kusasisha hisia." }, { status: 500 });
  }

  let added = false;
  if (existing) {
    const { error } = await admin
      .from("greeting_comment_reactions")
      .delete()
      .eq("comment_id", commentId)
      .eq("emoji", emoji)
      .eq("client_id", clientId);
    if (error) return NextResponse.json({ error: "Imeshindikana kuondoa hisia." }, { status: 500 });
  } else {
    const { error } = await admin.from("greeting_comment_reactions").insert({
      comment_id: commentId,
      emoji,
      client_id: clientId,
    });
    if (error) return NextResponse.json({ error: "Imeshindikana kuongeza hisia." }, { status: 500 });
    added = true;
  }

  const { data: rows, error: listError } = await admin
    .from("greeting_comment_reactions")
    .select("emoji, client_id")
    .eq("comment_id", commentId);

  if (listError) {
    return NextResponse.json({ error: "Imeshindikana kupakia hisia." }, { status: 500 });
  }

  const counts = new Map<string, { count: number; mine: boolean }>();
  for (const row of (rows ?? []) as { emoji: string; client_id: string }[]) {
    const entry = counts.get(row.emoji) ?? { count: 0, mine: false };
    entry.count += 1;
    if (row.client_id === clientId) entry.mine = true;
    counts.set(row.emoji, entry);
  }

  return NextResponse.json({
    added,
    reactions: Array.from(counts, ([emoji, value]) => ({ emoji, ...value })).sort(
      (a, b) => b.count - a.count,
    ),
  });
}
