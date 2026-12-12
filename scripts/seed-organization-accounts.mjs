import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function uniqueUsername(email, usedUsernames) {
  const base =
    email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24) || "organization_member";
  let username = base;
  let suffix = 2;
  while (usedUsernames.has(username)) {
    username = `${base.slice(0, 24 - String(suffix).length)}${suffix}`;
    suffix += 1;
  }
  usedUsernames.add(username);
  return username;
}

const rootDir = process.cwd();
loadEnvFile(path.join(rootDir, ".env.local"));
loadEnvFile(path.join(rootDir, ".env"));

if (process.env.ALLOW_SYNTHETIC_ORGANIZATION_USERS !== "true") {
  throw new Error(
    "Stopped before connecting. Confirm the organization roster is fictional, then set ALLOW_SYNTHETIC_ORGANIZATION_USERS=true to continue.",
  );
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const credentialFile = path.join(rootDir, ".organization-demo-credentials.csv");

async function listAuthUsersByEmail() {
  const usersByEmail = new Map();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list existing Auth users: ${error.message}`);
    for (const user of data.users) {
      if (user.email) usersByEmail.set(user.email.toLowerCase(), user);
    }
    if (data.users.length < 1000) return usersByEmail;
  }
}

async function main() {
  const { data: organizations, error: organizationsError } = await admin
    .from("organizations")
    .select("name, organization_members(name, email, role, role_title)")
    .eq("status", "approved");
  if (organizationsError) throw organizationsError;

  const rosterByEmail = new Map();
  for (const organization of organizations ?? []) {
    for (const member of organization.organization_members ?? []) {
      const email = member.email?.trim().toLowerCase();
      if (!email || !email.endsWith("@svce.edu.in")) continue;
      const rosterEntry = rosterByEmail.get(email) ?? {
        email,
        name: member.name.trim(),
        organizationNames: new Set(),
        roleTitles: new Set(),
      };
      rosterEntry.organizationNames.add(organization.name);
      rosterEntry.roleTitles.add(member.role_title || member.role || "Member");
      rosterByEmail.set(email, rosterEntry);
    }
  }

  if (rosterByEmail.size === 0) {
    throw new Error("No approved organization members with @svce.edu.in emails were found.");
  }

  const [{ data: profiles, error: profilesError }, authUsers] = await Promise.all([
    admin.from("profiles").select("email, username"),
    listAuthUsersByEmail(),
  ]);
  if (profilesError) throw profilesError;

  const profileEmails = new Set((profiles ?? []).map((profile) => profile.email.toLowerCase()));
  const usedUsernames = new Set((profiles ?? []).map((profile) => profile.username.toLowerCase()));
  const outputExists = fs.existsSync(credentialFile);
  if (!outputExists) {
    fs.writeFileSync(
      credentialFile,
      "name,email,username,password,organizations,organization_roles\r\n",
      { encoding: "utf8", mode: 0o600 },
    );
  }

  let createdCount = 0;
  let existingCount = 0;
  for (const member of rosterByEmail.values()) {
    if (profileEmails.has(member.email) || authUsers.has(member.email)) {
      existingCount += 1;
      continue;
    }

    const username = uniqueUsername(member.email, usedUsernames);
    const password = randomBytes(24).toString("base64url");
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email: member.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: member.name, username },
    });
    if (authError || !authData.user) {
      throw new Error(
        `Could not create ${member.email}: ${authError?.message ?? "No Auth user was returned."}`,
      );
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: authData.user.id,
      full_name: member.name,
      username,
      email: member.email,
      role: "student",
    });
    if (profileError) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(authData.user.id);
      if (cleanupError) {
        throw new Error(
          `Profile creation failed for ${member.email} (${profileError.message}); Auth cleanup also failed (${cleanupError.message}).`,
        );
      }
      throw new Error(`Profile creation failed for ${member.email}: ${profileError.message}`);
    }

    const values = [
      member.name,
      member.email,
      username,
      password,
      [...member.organizationNames].join("; "),
      [...member.roleTitles].join("; "),
    ];
    fs.appendFileSync(credentialFile, `${values.map(csvCell).join(",")}\r\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    profileEmails.add(member.email);
    authUsers.set(member.email, authData.user);
    createdCount += 1;
  }

  console.log(`Created ${createdCount} account(s); left ${existingCount} existing account(s) unchanged.`);
  console.log(`New credentials are saved locally in ${credentialFile}.`);
  console.log("New profiles have the student role; set branch/year in profile records when known.");
}

await main();
