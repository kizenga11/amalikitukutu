// Idempotent setup for school announcements (landing page + staff upload).
// Run: node scripts/setup-announcements.mjs
// Uses SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF from .env.local via the
// Supabase Management API (does not run supabase/migrations).

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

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
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  category text not null default 'General',
  event_date date,
  link_url text,
  image_path text,
  attachment_path text,
  attachment_name text,
  pinned boolean not null default false,
  is_published boolean not null default true,
  created_by uuid,
  created_by_name text not null default 'Uongozi wa Shule',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcements_title_len check (char_length(btrim(title)) between 1 and 160),
  constraint announcements_body_len check (char_length(btrim(body)) <= 3000),
  constraint announcements_category_len check (char_length(category) <= 40)
);

create index if not exists announcements_public_idx
  on public.announcements (is_published, pinned desc, created_at desc);

alter table public.announcements enable row level security;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: SQL }),
});
const text = await res.text();
if (!res.ok) {
  console.error(`Imeshindikana kutengeneza jedwali (${res.status}): ${text.slice(0, 500)}`);
  process.exit(1);
}
console.log("Jedwali public.announcements liko tayari (RLS imewashwa).");

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { error: bucketError } = await admin.storage.createBucket("announcement-media", {
  public: true,
  fileSizeLimit: 10 * 1024 * 1024,
  allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"],
});
if (bucketError && !/already exists|duplicate/i.test(bucketError.message)) {
  console.error("Imeshindikana kutengeneza bucket:", bucketError.message);
  process.exit(1);
}
console.log('Bucket ya umma "announcement-media" iko tayari.');
