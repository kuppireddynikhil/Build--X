# Build-X Phase 2: Supabase Setup, Seeding & Backend Handoff Guide

## 1. Quick Start: Connect Your Supabase Database via `.env.local`

1. **Copy `.env.example` to `.env.local`** inside `Build--X/`:
   ```bash
   cp .env.example .env.local
   ```
2. **Fill in your Supabase credentials** (from Supabase Dashboard → Project Settings → API, or `supabase status` locally):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```
   > **Security:** `.env.local` is gitignored. Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code (`NEXT_PUBLIC_*`). It is used strictly server-side in `src/app/api/*`.

3. **Apply the complete database schema, RLS policies, private storage bucket, and 48-hour RPC**:
   - Open your Supabase **SQL Editor** (or run via `psql` / `supabase db reset`) and execute:
     - `supabase/migrations/20261211000001_help_support_phase2.sql`
     - `supabase/migrations/20261211000002_dynamic_portal_tables.sql`
     - `supabase/migrations/20261212000001_organization_event_ongoing.sql`
     - `supabase/migrations/20261218000001_organization_event_registrations.sql`

4. **Seed Supabase Auth users + Projects, Certificates, Events, Organizations, and Support Tickets**:
   Run the SQL seed files in `supabase/seed/` in your Supabase SQL Editor:
   - `supabase/seed/help-support-demo.sql`
   - `supabase/seed/phase2_full_demo_data.sql`
   - `supabase/seed/gdg_on_campus_seed.sql`
   - `supabase/seed/csm_2024_students_seed.sql` (optional: 329 CSM 2024 students)

5. **Run the app**:
   ```bash
   pnpm dev
   ```
   Visit `http://localhost:3001/login`.

---

## 2. Seeded Test Login Credentials

All test accounts use the password **`BuildX2026`** (seeded directly by `supabase/seed/help-support-demo.sql`). Each test user sees **only their own** profile, certificates, event registrations, projects (published + own drafts), notifications, and Help & Support tickets:

| User | Username | Email | Password | Dept & Year | Projects / Certs / Events | Help & Support State |
| --- | --- | --- | --- | --- | --- | --- |
| Student 1 | `demo_student_one` | `demo.student.one@svce.edu.in` | `BuildX2026` | CSE, 3rd Year (`DEMO001`) | *Smart Campus Assistant* (published), *AI Attendance System* (draft) · 1 cert (`BX-2026-DEMO1A`) · 2 events | 3 tickets (`BX-DEMO-001`–`003`), latest 12h ago → **~36h cooldown active** |
| Student 2 | `demo_student_two` | `demo.student.two@svce.edu.in` | `BuildX2026` | CSM, 2nd Year (`DEMO002`) | *Campus Shuttle & Bus Tracker* (featured), *MediScan Campus Triage* (under review) · 1 cert (`BX-2026-DEMO2A`) · 1 event | 2 tickets (`BX-DEMO-004`–`005`), latest 72h ago → **Eligible to raise ticket** |
| Student 3 | `demo_student_three` | `demo.student.three@svce.edu.in` | `BuildX2026` | ECE, 4th Year (`DEMO003`) | *IoT Energy Monitor* (published) · 1 cert (`BX-2026-DEMO3A`) · 1 event | 3 tickets (`BX-DEMO-006`–`008`), latest 6h ago → **~42h cooldown active** |
| Support Staff | `demo_support_admin` | `demo.support.admin@svce.edu.in` | `BuildX2026` | CSE | Support reviewer role (`support_staff`) | Responds to student tickets |

> **Single-User Help & Support View:** `/help` displays only the currently authenticated student's profile details, their own raised tickets, and their non-internal conversation messages.

### Organization event status

The additive `20261212000001_organization_event_ongoing.sql` migration expands the existing event status constraint to allow `ongoing`; it does not edit or replace previously applied migrations. Apply it after the existing schema migrations. Events appear in the matching Upcoming, Ongoing, or Completed column based on their `organization_events.status` value. The status is explicit (not inferred from event date/time), so update it as event schedules change. The demo SQL seed includes an ongoing event.

The additive `20261218000001_organization_event_registrations.sql` migration enables authenticated students to register for upcoming organization events. Apply it after the organization event schema migrations.

---

## 3. Running SQL Seed & Cooldown Tests Directly (Optional)

- **Idempotent SQL seed** (after auth users exist):
  ```bash
  psql "$LOCAL_DATABASE_URL" -f supabase/seed/help-support-demo.sql
  ```
- **pgTAP 48-hour cooldown & RLS privacy tests**:
  ```bash
  psql "$LOCAL_DATABASE_URL" -f supabase/tests/help_support_cooldown_test.sql
  ```
- **Safe local demo cleanup** (removes only `BX-DEMO-*` and `00000000-...` seed rows):
  ```sql
  DELETE FROM public.support_tickets WHERE reference_number LIKE 'BX-DEMO-%';
  DELETE FROM public.projects WHERE id IN (
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000203',
    '00000000-0000-4000-8000-000000000204'
  );
  ```

---

## 4. Authentication Policy & Remaining Backend Notes

- **Exact Email Domain Policy (`@svce.edu.in`):**
  - Enforced in `src/lib/auth-config.ts`, `src/app/api/auth/signup/route.ts`, `src/app/api/auth/callback/route.ts`, and by the PostgreSQL `CHECK (lower(split_part(email, '@', 2)) = 'svce.edu.in')` constraint on `public.profiles`.
  - Note: Legacy local fallback seed in `src/lib/seed-data.ts` (`INITIAL_VIEWER`) uses `nikhil@svce.ac.in`, which is intentionally rejected by the new `@svce.edu.in` auth validation.
- **Google OAuth:** Enable the Google provider in Supabase Auth Dashboard and add `<your-origin>/api/auth/callback` to Redirect URLs. The callback validates `@svce.edu.in` server-side before allowing portal access.
- **Password Recovery:** Configure SMTP in Supabase Auth Settings so `/forgot-password` delivers reset emails.
- **Private Screenshot Storage:** `20261211000001_help_support_phase2.sql` creates a private `support-attachments` bucket (`public = false`, 5 MB limit, PNG/JPEG/WebP only) with RLS policies and signed-URL rendering in `/api/portal/me`. If deploying to Cloudflare R2 in the monorepo, swap the storage upload/signed-URL calls in `src/app/api/support/tickets/route.ts` and `src/app/api/portal/me/route.ts`.
