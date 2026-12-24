// Run: node scripts/connect-supabase.mjs
//
// Uses SUPABASE_ACCESS_TOKEN (Personal Access Token) from .env.local to:
//   1. Find the Supabase project (SUPABASE_PROJECT_REF, argv, or interactive pick)
//   2. Fetch the project's publishable/anon and secret/service_role API keys
//   3. Write NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and
//      SUPABASE_SERVICE_ROLE_KEY into .env.local (other vars are preserved)
//   4. Verify the database connection without running any migrations
//
// Required token permissions (Supabase Dashboard -> Access Tokens):
//   - Projects: Read
//   - API Keys: Read
//   - API Key Secrets: Read   (needed to reveal key values)
//   - Database: Read          (optional, for the direct SQL check)

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const ENV_FILE = ".env.local";
const MANAGEMENT_API = "https://api.supabase.com/v1";

function loadEnv() {
  const env = {};
  if (!existsSync(ENV_FILE)) return env;
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i <= 0) continue;
    env[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

function getEnvValue(fileEnv, key) {
  return process.env[key] || fileEnv[key] || "";
}

function masked(value) {
  if (!value) return "(missing)";
  return value.length <= 12 ? `${value.slice(0, 4)}…` : `${value.slice(0, 12)}…`;
}

async function mgmt(token, path, { method = "GET", body } = {}) {
  const res = await fetch(`${MANAGEMENT_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail =
      typeof data === "object" && data
        ? data.message || data.error || data.error_description || JSON.stringify(data)
        : String(data || res.statusText);
    const err = new Error(`Supabase Management API ${res.status}: ${detail}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function chooseProject(token, fileEnv) {
  const explicitRef = process.argv[2] || getEnvValue(fileEnv, "SUPABASE_PROJECT_REF");
  if (explicitRef) {
    const project = await mgmt(token, `/projects/${encodeURIComponent(explicitRef)}`);
    return project;
  }

  const projects = await mgmt(token, "/projects");
  if (!Array.isArray(projects) || projects.length === 0) {
    throw new Error("Hakuna project za Supabase zinazoonekana na token hii.");
  }
  if (projects.length === 1) return projects[0];

  if (!stdin.isTTY) {
    console.error("Kuna project nyingi. Weka SUPABASE_PROJECT_REF kwenye .env.local au pitisha ref kama hoja:");
    console.error("  node scripts/connect-supabase.mjs <project-ref>");
    for (const p of projects) {
      console.error(`  - ${p.ref}  ${p.name} (${p.region})`);
    }
    process.exit(1);
  }

  console.log("Chagua project ya Supabase:");
  projects.forEach((p, index) => {
    console.log(`  ${index + 1}. ${p.name}  [${p.ref}]  (${p.region})`);
  });
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await rl.question("Namba au project ref: ")).trim();
    const picked = projects.find((p) => p.ref === answer) || projects[Number(answer) - 1];
    if (!picked) throw new Error("Chaguo halali haikupatikana.");
    return picked;
  } finally {
    rl.close();
  }
}

function pickKeys(list) {
  const usable = Array.isArray(list) ? list.filter((k) => typeof k.api_key === "string" && k.api_key.length > 0) : [];
  const find = (predicates) => {
    for (const predicate of predicates) {
      const match = usable.find(predicate);
      if (match) return match.api_key;
    }
    return "";
  };

  const anon = find([
    (k) => k.type === "publishable",
    (k) => k.name === "publishable" || k.name === "anon",
    (k) => k.type === "legacy" && k.name === "anon",
    (k) => k.api_key.startsWith("sb_publishable_"),
  ]);
  const service = find([
    (k) => k.type === "secret" && (!k.secret_jwt_template || k.secret_jwt_template.role === "service_role"),
    (k) => k.type === "secret",
    (k) => k.name === "service_role" || k.name === "secret",
    (k) => k.type === "legacy" && k.name === "service_role",
  ]);
  return { anon, service };
}

async function fetchKeys(token, ref) {
  let list;
  try {
    list = await mgmt(token, `/projects/${encodeURIComponent(ref)}/api-keys?reveal=true`);
  } catch (err) {
    if (err.status === 404) {
      list = await mgmt(token, `/projects/${encodeURIComponent(ref)}/api-keys/legacy?reveal=true`);
    } else if (err.status === 403) {
      throw new Error(
        "Token haina ruhusa ya kusoma API key secrets. Kwenye Supabase Dashboard -> Access Tokens, weka 'API Keys: Read' na 'API Key Secrets: Read' (au tumia Legacy full-access token).",
      );
    } else {
      throw err;
    }
  }
  const keys = pickKeys(list);
  if (!keys.anon || !keys.service) {
    throw new Error(
      "API keys hazijapatikana kikamilifu (anon/publishable au service_role/secret imekosekana). " +
        "Hakikisha token ina 'API Key Secrets: Read' na kwamba project ina keys zilizowashwa.",
    );
  }
  return keys;
}

function upsertEnv(content, values) {
  const lines = content.length ? content.split(/\r?\n/) : [];
  const seen = new Set();
  const updated = lines.map((line) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (!match || !Object.prototype.hasOwnProperty.call(values, match[1])) return line;
    seen.add(match[1]);
    return `${match[1]}=${values[match[1]]}`;
  });
  for (const [key, value] of Object.entries(values)) {
    if (!seen.has(key)) updated.push(`${key}=${value}`);
  }
  return `${updated.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

async function verifyConnection(token, ref, url, serviceKey) {
  // 1. Direct SQL check via Management API (works without DATABASE_URL)
  let sqlChecked = false;
  for (const endpoint of ["/database/query/read-only", "/database/query"]) {
    try {
      const rows = await mgmt(token, `/projects/${encodeURIComponent(ref)}${endpoint}`, {
        method: "POST",
        body: {
          query:
            "select current_database() as db, current_user as db_user, " +
            "(select count(*)::int from pg_tables where schemaname = 'public') as public_tables",
        },
      });
      if (Array.isArray(rows) && rows[0]) {
        console.log(`  ✓ SQL: database="${rows[0].db}", role="${rows[0].db_user}", public tables=${rows[0].public_tables}`);
        sqlChecked = true;
        break;
      }
    } catch (err) {
      if (err.status === 403 || err.status === 404) continue;
      console.log(`  ! SQL check: ${err.message}`);
      break;
    }
  }
  if (!sqlChecked) {
    console.log("  - SQL check imerukwa (token haina Database read permission; muunganisho wa API unachunguzwa hapa chini)");
  }

  // 2. PostgREST / Data API check using the service role / secret key.
  // New-style projects (sb_publishable_ / sb_secret_) require the secret key in
  // the `apikey` header for the root endpoint, so use it in both headers.
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const rest = await fetch(`${url}/rest/v1/`, { headers });
  if (!rest.ok) {
    const text = await rest.text();
    throw new Error(`Data API (PostgREST) haijibu vizuri: HTTP ${rest.status} ${text.slice(0, 200)}`);
  }
  console.log("  ✓ Data API (PostgREST) inafikika na service role key");

  // Probe a core table to see whether the schema is present
  const probe = await fetch(`${url}/rest/v1/school_classes?select=id&limit=0`, { headers });
  if (probe.ok) {
    console.log("  ✓ Jedwali za shule (mfano: school_classes) zipo kwenye DB");
  } else {
    console.log("  ! Jedwali za shule bado hazipo (migrations hazijaendeshwa); muunganisho wenyewe uko sawa.");
  }
}

async function main() {
  const fileEnv = loadEnv();
  const token = getEnvValue(fileEnv, "SUPABASE_ACCESS_TOKEN");
  if (!token) {
    console.error("SUPABASE_ACCESS_TOKEN haipo kwenye .env.local.");
    console.error("Weka Personal Access Token kutoka Supabase Dashboard -> Account -> Access Tokens, kisha endesha tena.");
    process.exit(1);
  }

  console.log("Inatafuta project ya Supabase…");
  const project = await chooseProject(token, fileEnv);
  const ref = project.ref;
  const url = `https://${ref}.supabase.co`;
  console.log(`Project: ${project.name} [${ref}]`);
  console.log(`URL: ${url}`);

  console.log("Inapata API keys…");
  const keys = await fetchKeys(token, ref);
  console.log(`  anon/publishable: ${masked(keys.anon)}`);
  console.log(`  service/secret:   ${masked(keys.service)}`);

  const raw = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const next = upsertEnv(raw, {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon,
    SUPABASE_SERVICE_ROLE_KEY: keys.service,
    SUPABASE_PROJECT_REF: ref,
  });
  writeFileSync(ENV_FILE, next, "utf8");
  console.log(`Imesasisha ${ENV_FILE} (token yako imehifadhiwa, hakuna funguo zilizochapishwa kikamilifu).`);

  console.log("Inathibitisha muunganisho wa database…");
  await verifyConnection(token, ref, url, keys.service);
  console.log("Uunganisho ukamilika. Endesha `npm run dev` kuanza app.");
}

main().catch((err) => {
  console.error("Imeshindikana kuunganisha:", err.message);
  process.exit(1);
});
