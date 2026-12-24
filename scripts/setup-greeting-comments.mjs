// Idempotent setup for the /salamu comments feature.
// Run: node scripts/setup-greeting-comments.mjs
// Uses SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF from .env.local via the
// Supabase Management API (does not run supabase/migrations).

import { readFileSync } from "node:fs";

const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const i = line.indexOf("=");
  if (i > 0 && !line.trim().startsWith("#")) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}
const token = env.SUPABASE_ACCESS_TOKEN;
const ref = env.SUPABASE_PROJECT_REF;
if (!token || !ref) {
  console.error("SUPABASE_ACCESS_TOKEN au SUPABASE_PROJECT_REF haipo kwenye .env.local.");
  process.exit(1);
}

const SQL = `
create table if not exists public.greeting_comments (
  id uuid primary key default gen_random_uuid(),
  slug text not null default 'christmas-2026',
  parent_id uuid references public.greeting_comments(id) on delete cascade,
  author_name text not null,
  message text not null,
  emoji text not null default '🎄',
  client_id text not null,
  created_at timestamptz not null default now(),
  constraint greeting_comments_name_len check (char_length(btrim(author_name)) between 1 and 80),
  constraint greeting_comments_msg_len check (char_length(btrim(message)) between 1 and 600),
  constraint greeting_comments_emoji_len check (char_length(emoji) between 1 and 16)
);

create index if not exists greeting_comments_slug_created_idx
  on public.greeting_comments (slug, created_at desc);
create index if not exists greeting_comments_parent_idx
  on public.greeting_comments (parent_id);

create table if not exists public.greeting_comment_reactions (
  comment_id uuid not null references public.greeting_comments(id) on delete cascade,
  emoji text not null,
  client_id text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, emoji, client_id)
);

create index if not exists greeting_comment_reactions_comment_idx
  on public.greeting_comment_reactions (comment_id);

alter table public.greeting_comments enable row level security;
alter table public.greeting_comment_reactions enable row level security;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: SQL }),
});
const text = await res.text();
if (!res.ok) {
  console.error(`Imeshindikana (${res.status}): ${text.slice(0, 500)}`);
  process.exit(1);
}
console.log("Jedwali za comments na reactions ziko tayari (RLS imewashwa).");
