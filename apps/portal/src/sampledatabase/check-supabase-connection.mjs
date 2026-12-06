/**
 * Verifies that .env.local Supabase credentials connect to your Supabase project
 * and that the required student portal tables exist.
 *
 * Usage (from BUILDX root):
 *   pnpm --filter @buildx/portal exec node src/sampledatabase/check-supabase-connection.mjs
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filePath) {
  const raw = readFileSync(filePath, "utf8");
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    env[key] = val;
  }
  return env;
}

const repoRoot = resolve(import.meta.dirname, "../../../..");
const envPath = resolve(repoRoot, ".env.local");
const env = loadEnvFile(envPath);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = env.SUPABASE_SECRET_KEY;

if (!url || url.includes("YOUR-PROJECT-REF")) {
  console.error("❌ Set NEXT_PUBLIC_SUPABASE_URL in BUILDX/.env.local first.");
  process.exit(1);
}
if (!anonKey || anonKey.startsWith("YOUR_")) {
  console.error("❌ Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in BUILDX/.env.local first.");
  process.exit(1);
}
if (!serviceKey || serviceKey.startsWith("YOUR_")) {
  console.error("❌ Set SUPABASE_SECRET_KEY in BUILDX/.env.local first.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const tables = [
  "departments",
  "skills",
  "tags",
  "tech_stacks",
  "profiles",
  "projects",
  "project_members",
  "project_comments",
  "connections",
  "events",
  "certificates",
  "support_tickets",
  "notifications",
];

console.log(`Checking Supabase connection at ${url}...\n`);

let failed = false;
for (const table of tables) {
  const { count, error } = await admin.from(table).select("*", { count: "exact", head: true });
  if (error) {
    console.error(`❌ ${table}: ${error.message}`);
    failed = true;
  } else {
    console.log(`✓ ${table}: reachable (${count ?? 0} rows)`);
  }
}

if (failed) {
  console.error("\nSome tables failed. Make sure 01_student_portal_schema.sql has been executed.");
  process.exit(1);
}

console.log("\n✅ Supabase connection and student portal schema verified.");
