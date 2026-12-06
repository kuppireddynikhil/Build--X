-- =============================================================================
-- Build-X Student Portal — Complete Supabase Schema
-- Covers every table, enum, view, RPC, trigger, and RLS policy used by
-- apps/portal/src/app/(app)/*
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists authz;
grant usage on schema authz to anon, authenticated, service_role, supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum (
    'super_admin', 'admin', 'principal', 'hod', 'faculty_mentor', 'reviewer', 'club_lead', 'student', 'partner'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_status as enum (
    'draft', 'submitted', 'under_review', 'revision_required', 'approved', 'published', 'featured', 'rejected', 'archived'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_kind as enum ('solo', 'team');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_role as enum ('lead', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.invite_status as enum ('pending', 'accepted', 'declined', 'expired', 'revoked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.event_type as enum ('hackathon', 'workshop', 'talk', 'demo_day', 'meetup', 'competition', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.registration_status as enum ('registered', 'waitlisted', 'cancelled', 'attended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.content_status as enum ('draft', 'in_review', 'scheduled', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.ticket_status as enum ('open', 'pending', 'resolved', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.ticket_priority as enum ('low', 'normal', 'high', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.outbox_status as enum ('pending', 'processing', 'sent', 'failed', 'dead');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.certificate_status as enum ('valid', 'revoked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.profile_visibility as enum ('public', 'campus', 'private');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.account_status as enum ('pending', 'active', 'suspended');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Shared updated_at Trigger Function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Academic Structure, Identity & RBAC
-- ---------------------------------------------------------------------------
create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null unique,
  city text,
  website text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  name text not null,
  code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, code)
);
create index if not exists departments_institution_idx on public.departments (institution_id);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, label)
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email)),
  full_name text,
  handle text unique check (handle ~ '^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$'),
  avatar_url text,
  bio text check (char_length(bio) <= 500),
  institution_id uuid references public.institutions (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  graduation_year int check (graduation_year between 2000 and 2100),
  roll_number text,
  github_url text,
  linkedin_url text,
  portfolio_url text,
  visibility public.profile_visibility not null default 'campus',
  open_to_collab boolean not null default false,
  status public.account_status not null default 'active',
  is_external boolean not null default false,
  consent_at timestamptz,
  onboarded_at timestamptz,
  last_portal_visit_at timestamptz,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists profiles_department_idx on public.profiles (department_id);
create index if not exists profiles_institution_idx on public.profiles (institution_id);
create index if not exists profiles_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);

create table if not exists public.profile_skills (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_id, skill_id)
);
create index if not exists profile_skills_skill_idx on public.profile_skills (skill_id);

create table if not exists public.allowed_email_domains (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique check (domain = lower(domain)),
  institution_id uuid references public.institutions (id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.external_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  role public.app_role not null default 'partner',
  invited_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  key public.app_role not null unique,
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+:[a-z_]+$'),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role public.app_role not null references public.roles (key) on delete cascade,
  permission text not null references public.permissions (key) on delete cascade,
  created_at timestamptz not null default now(),
  unique (role, permission)
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null references public.roles (key),
  department_id uuid references public.departments (id) on delete cascade,
  institution_id uuid references public.institutions (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role, department_id)
);
create index if not exists user_roles_user_idx on public.user_roles (user_id);

-- ---------------------------------------------------------------------------
-- 4. Teams, Projects, Reviews & Discussion
-- ---------------------------------------------------------------------------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  department_id uuid references public.departments (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists teams_created_by_idx on public.teams (created_by);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'member',
  role_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, profile_id)
);
create index if not exists team_members_profile_idx on public.team_members (profile_id);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  kind text not null default 'domain' check (kind in ('domain', 'category', 'award')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tech_stacks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (char_length(title) between 3 and 100),
  tagline text not null check (char_length(tagline) <= 160),
  problem text,
  solution text,
  impact text,
  kind public.project_kind not null default 'solo',
  status public.project_status not null default 'draft',
  owner_id uuid not null references public.profiles (id) on delete restrict,
  team_id uuid references public.teams (id) on delete set null,
  department_id uuid not null references public.departments (id) on delete restrict,
  academic_year_id uuid references public.academic_years (id) on delete set null,
  assigned_reviewer_id uuid references public.profiles (id) on delete set null,
  repo_url text,
  repo_url_normalized text,
  demo_url text,
  video_url text,
  cover_url text,
  upvote_count int not null default 0,
  seo_title text,
  seo_description text,
  version int not null default 1,
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  featured_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(tagline, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(problem, '') || ' ' || coalesce(solution, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists projects_owner_idx on public.projects (owner_id);
create index if not exists projects_team_idx on public.projects (team_id);
create index if not exists projects_status_published_idx on public.projects (status, published_at desc);
create index if not exists projects_search_idx on public.projects using gin (search);
create unique index if not exists projects_repo_unique on public.projects (repo_url_normalized)
  where repo_url_normalized is not null and deleted_at is null;

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  email text not null check (email = lower(email)),
  invitee_name text,
  role_label text,
  department_id uuid references public.departments (id) on delete set null,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  status public.invite_status not null default 'pending',
  invited_by uuid not null references public.profiles (id) on delete cascade,
  responded_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists team_invites_one_pending
  on public.team_invites (team_id, email) where status = 'pending';
create index if not exists team_invites_email_idx on public.team_invites (email);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'member',
  role_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, profile_id)
);
create index if not exists project_members_profile_idx on public.project_members (profile_id);

create table if not exists public.project_media (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  storage_key text,
  url text not null,
  alt text,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_media_pos_idx on public.project_media (project_id, position);

create table if not exists public.project_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  label text not null,
  url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_tags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (project_id, tag_id)
);

create table if not exists public.project_tech_stacks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  tech_stack_id uuid not null references public.tech_stacks (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (project_id, tech_stack_id)
);

create table if not exists public.project_status_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  from_status public.project_status,
  to_status public.project_status not null,
  actor_id uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists project_status_history_idx on public.project_status_history (project_id, created_at);

create table if not exists public.review_rubrics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  version int not null default 1,
  is_active boolean not null default true,
  criteria jsonb not null check (jsonb_typeof(criteria) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete restrict,
  rubric_id uuid not null references public.review_rubrics (id) on delete restrict,
  decision text not null check (decision in ('approve', 'request_revision', 'reject')),
  feedback text,
  required_changes jsonb not null default '[]'::jsonb,
  total_score numeric(5, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.review_scores (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.project_reviews (id) on delete cascade,
  criterion_key text not null,
  score int not null check (score between 0 and 10),
  created_at timestamptz not null default now(),
  unique (review_id, criterion_key)
);

create table if not exists public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.project_comments (id) on delete cascade,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists project_comments_parent_idx
  on public.project_comments (project_id, parent_id, created_at);

create table if not exists public.project_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.project_comments (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, profile_id)
);

create table if not exists public.project_upvotes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (project_id, profile_id)
);

-- ---------------------------------------------------------------------------
-- 5. Networking, Events, Certificates & Help
-- ---------------------------------------------------------------------------
create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'follow' check (kind in ('follow', 'connect')),
  status text not null default 'accepted' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (follower_id, following_id, kind),
  check (follower_id <> following_id)
);
create index if not exists connections_following_idx on public.connections (following_id);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  type public.event_type not null default 'other',
  summary text,
  description_html text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue text,
  is_online boolean not null default false,
  capacity int check (capacity > 0),
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  registration_url text,
  cover_url text,
  status public.content_status not null default 'draft',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (ends_at >= starts_at)
);
create index if not exists events_status_starts_idx on public.events (status, starts_at);

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  status public.registration_status not null default 'registered',
  ticket_code text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, profile_id)
);

create table if not exists public.event_checkins (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique references public.event_registrations (id) on delete cascade,
  checked_in_by uuid references public.profiles (id) on delete set null,
  checked_in_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer_html text not null,
  category text not null default 'general',
  position int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  background_url text,
  width int not null default 842,
  height int not null default 595,
  fields jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  template_id uuid not null references public.certificate_templates (id) on delete restrict,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  recipient_name text not null,
  title text not null,
  event_id uuid references public.events (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  hash text not null,
  pdf_key text,
  status public.certificate_status not null default 'valid',
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz not null default now(),
  emailed_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text,
  revoked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists certificates_recipient_idx on public.certificates (recipient_id);

create table if not exists public.certificate_verifications (
  id uuid primary key default gen_random_uuid(),
  certificate_id uuid not null references public.certificates (id) on delete cascade,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Notifications, Outbox, Guidance/Support Tickets, Media & Audit
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  href text,
  data jsonb not null default '{}'::jsonb,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create unique index if not exists notifications_user_type_dedupe_uidx
  on public.notifications (user_id, type, dedupe_key) where dedupe_key is not null;

create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_type text not null,
  in_app boolean not null default true,
  email boolean not null default true,
  digest boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, event_type)
);

create table if not exists public.outbox (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (topic in ('email', 'webhook', 'digest')),
  payload jsonb not null,
  idempotency_key text not null unique,
  status public.outbox_status not null default 'pending',
  attempts int not null default 0,
  max_attempts int not null default 8,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  locked_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  subject text not null,
  kind text not null default 'support' check (kind in ('support', 'guidance')),
  department_id uuid references public.departments (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  abstract text,
  contact_phone text,
  repo_url text,
  status public.ticket_status not null default 'open',
  priority public.ticket_priority not null default 'normal',
  source text not null default 'portal' check (source in ('portal', 'email', 'web')),
  requester_id uuid references public.profiles (id) on delete set null,
  requester_email text not null,
  assignee_id uuid references public.profiles (id) on delete set null,
  thread_id uuid,
  sla_due_at timestamptz not null default now() + interval '48 hours',
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_requester_kind_idx
  on public.support_tickets (requester_id, kind, created_at desc);

create table if not exists public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('public', 'private')),
  key text not null unique,
  content_type text not null,
  size int not null,
  width int,
  height int,
  uploaded_by uuid references public.profiles (id) on delete set null,
  ref_table text,
  ref_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_email text,
  impersonator_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 7. Views, Authorization Helpers & State-Machine RPCs
-- ---------------------------------------------------------------------------
create or replace view public.public_profiles
with (security_invoker = false) as
  select
    id, handle, full_name, avatar_url, bio, department_id,
    graduation_year, github_url, linkedin_url, open_to_collab, portfolio_url
  from public.profiles
  where visibility = 'public' and deleted_at is null and status = 'active' and handle is not null;
grant select on public.public_profiles to anon, authenticated;

create or replace function authz.has_permission(p_permission text, p_department_id uuid default null)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role = ur.role
    where ur.user_id = auth.uid()
      and rp.permission = p_permission
      and (ur.department_id is null or p_department_id is null or ur.department_id = p_department_id)
  );
$$;

create or replace function authz.my_email()
returns text
language sql stable
set search_path = ''
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function authz.is_project_member(p_project_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_members pm where pm.project_id = p_project_id and pm.profile_id = auth.uid()
  );
$$;

create or replace function authz.can_view_project(p_project_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id
      and p.deleted_at is null
      and (
        p.status in ('published', 'featured')
        or authz.is_project_member(p.id)
        or authz.has_permission('projects:read', p.department_id)
      )
  );
$$;

create or replace function authz.is_team_member(p_team_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.profile_id = auth.uid());
$$;

grant execute on all functions in schema authz to anon, authenticated, service_role;

create or replace function public.get_my_access()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'role', ur.role,
        'department_id', ur.department_id,
        'institution_id', ur.institution_id,
        'permissions', coalesce((select jsonb_agg(rp.permission) from public.role_permissions rp where rp.role = ur.role), '[]'::jsonb)
      ))
      from public.user_roles ur where ur.user_id = auth.uid()
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(distinct rp.permission)
      from public.user_roles ur join public.role_permissions rp on rp.role = ur.role
      where ur.user_id = auth.uid()
    ), '[]'::jsonb)
  );
$$;
grant execute on function public.get_my_access() to authenticated;

create or replace function public.enqueue_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text default null,
  p_href text default null,
  p_data jsonb default '{}'::jsonb,
  p_email_template text default null,
  p_email_props jsonb default '{}'::jsonb,
  p_dedupe_key text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_pref public.notification_preferences;
  v_in_app boolean := true;
  v_email boolean := true;
  v_profile public.profiles;
  v_key text := coalesce(p_dedupe_key, gen_random_uuid()::text);
begin
  select * into v_profile from public.profiles where id = p_user_id and deleted_at is null;
  if not found then return; end if;

  select * into v_pref from public.notification_preferences where user_id = p_user_id and event_type = p_type;
  if found then
    v_in_app := v_pref.in_app;
    v_email := v_pref.email;
  end if;

  if v_in_app then
    insert into public.notifications (user_id, type, title, body, href, data, dedupe_key)
    values (p_user_id, p_type, p_title, p_body, p_href, p_data, p_dedupe_key)
    on conflict (user_id, type, dedupe_key) where dedupe_key is not null do nothing;
  end if;

  if p_email_template is not null and v_email then
    insert into public.outbox (topic, payload, idempotency_key)
    values (
      'email',
      jsonb_build_object(
        'template', p_email_template,
        'to', v_profile.email,
        'toName', v_profile.full_name,
        'recipientProfileId', p_user_id,
        'identity', 'noreply',
        'props', p_email_props || jsonb_build_object('firstName', split_part(coalesce(v_profile.full_name, ''), ' ', 1)),
        'eventType', p_type,
        'title', p_title,
        'href', p_href
      ),
      p_type || ':' || p_user_id || ':' || v_key
    )
    on conflict (idempotency_key) do nothing;
  end if;
end;
$$;

create or replace function public.transition_project_status(
  p_project_id uuid,
  p_to public.project_status,
  p_note text default null
)
returns public.projects
language plpgsql security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_from public.project_status;
  v_allowed public.project_status[];
  v_is_member boolean;
begin
  select * into v_project from public.projects where id = p_project_id and deleted_at is null for update;
  if not found then raise exception 'Project not found' using errcode = 'P0002'; end if;
  v_from := v_project.status;
  v_is_member := authz.is_project_member(p_project_id);

  v_allowed := case v_from
    when 'draft' then array['submitted', 'archived']
    when 'submitted' then array['under_review', 'draft']
    when 'under_review' then array['approved', 'revision_required', 'rejected']
    when 'revision_required' then array['submitted', 'archived']
    when 'approved' then array['published', 'archived']
    when 'published' then array['featured', 'archived']
    when 'featured' then array['published', 'archived']
    when 'rejected' then array['archived']
    else array[]::text[]
  end::public.project_status[];

  if not (p_to = any (v_allowed)) then
    raise exception 'Invalid transition % -> %', v_from, p_to using errcode = '22023';
  end if;

  if auth.role() <> 'service_role' then
    if p_to in ('submitted', 'draft') or (p_to = 'archived' and v_from in ('draft', 'revision_required')) then
      if not v_is_member then raise exception 'Only project members can do this' using errcode = '42501'; end if;
    elsif p_to in ('under_review', 'revision_required') then
      if not authz.has_permission('projects:review', v_project.department_id) then raise exception 'Missing permission' using errcode = '42501'; end if;
    elsif p_to in ('approved', 'rejected') then
      if not authz.has_permission('projects:approve', v_project.department_id) then raise exception 'Missing permission' using errcode = '42501'; end if;
    elsif p_to in ('published', 'featured') or p_to = 'archived' then
      if not authz.has_permission('projects:publish', v_project.department_id) then raise exception 'Missing permission' using errcode = '42501'; end if;
    end if;
  end if;

  perform set_config('buildx.status_transition', 'on', true);
  update public.projects
     set status = p_to,
         submitted_at = case when p_to = 'submitted' then now() else submitted_at end,
         approved_at = case when p_to = 'approved' then now() else approved_at end,
         published_at = case when p_to = 'published' and published_at is null then now() else published_at end,
         featured_at = case when p_to = 'featured' then now() when p_to = 'published' then null else featured_at end,
         version = case when p_to = 'submitted' and v_from = 'revision_required' then version + 1 else version end
   where id = p_project_id
   returning * into v_project;
  perform set_config('buildx.status_transition', 'off', true);

  insert into public.project_status_history (project_id, from_status, to_status, actor_id, note)
  values (p_project_id, v_from, p_to, auth.uid(), p_note);

  return v_project;
end;
$$;
grant execute on function public.transition_project_status(uuid, public.project_status, text) to authenticated, service_role;

create or replace function public.respond_team_invite(p_token text, p_accept boolean)
returns public.team_invites
language plpgsql security definer
set search_path = ''
as $$
declare
  v_invite public.team_invites;
begin
  select * into v_invite from public.team_invites where token = p_token for update;
  if not found or v_invite.status <> 'pending' then
    raise exception 'Invite not found or already used' using errcode = 'P0002';
  end if;
  if v_invite.expires_at < now() then
    update public.team_invites set status = 'expired' where id = v_invite.id;
    raise exception 'Invite has expired' using errcode = '22023';
  end if;
  if v_invite.email <> authz.my_email() then
    raise exception 'This invite was sent to a different email address' using errcode = '42501';
  end if;

  update public.team_invites
     set status = case when p_accept then 'accepted'::public.invite_status else 'declined'::public.invite_status end,
         responded_at = now()
   where id = v_invite.id
   returning * into v_invite;

  if p_accept then
    insert into public.team_members (team_id, profile_id, role, role_label)
    values (v_invite.team_id, auth.uid(), 'member', nullif(trim(coalesce(v_invite.role_label, '')), ''))
    on conflict (team_id, profile_id) do update
      set role_label = coalesce(excluded.role_label, public.team_members.role_label);

    if v_invite.project_id is not null then
      insert into public.project_members (project_id, profile_id, role, role_label)
      values (v_invite.project_id, auth.uid(), 'member', nullif(trim(coalesce(v_invite.role_label, '')), ''))
      on conflict (project_id, profile_id) do update
        set role_label = coalesce(excluded.role_label, public.project_members.role_label);
    end if;
  end if;
  return v_invite;
end;
$$;
grant execute on function public.respond_team_invite(text, boolean) to authenticated;

create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not authz.has_permission('students:write') then
    new.email := old.email;
    new.status := old.status;
    new.is_external := old.is_external;
    new.institution_id := old.institution_id;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_columns on public.profiles;
create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

create or replace function public.guard_project_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('buildx.status_transition', true), '') <> 'on'
     and auth.role() <> 'service_role' then
    raise exception 'Project status can only change via transition_project_status()' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_project_status on public.projects;
create trigger guard_project_status
  before update of status on public.projects
  for each row execute function public.guard_project_status();

create or replace function public.sync_upvote_count()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.projects
     set upvote_count = (select count(*) from public.project_upvotes u where u.project_id = coalesce(new.project_id, old.project_id))
   where id = coalesce(new.project_id, old.project_id);
  return null;
end;
$$;
drop trigger if exists sync_upvote_count on public.project_upvotes;
create trigger sync_upvote_count
  after insert or delete on public.project_upvotes
  for each row execute function public.sync_upvote_count();

create or replace function public.on_project_status_changed()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_member record;
  v_template text;
  v_title text;
  v_dedupe text;
begin
  select * into v_project from public.projects where id = new.project_id;
  v_template := case new.to_status
    when 'submitted' then 'project-submitted'
    when 'under_review' then 'project-under-review'
    when 'revision_required' then 'revision-requested'
    when 'approved' then 'project-approved'
    when 'published' then 'project-published'
    when 'featured' then 'project-published'
    when 'rejected' then 'project-rejected'
    else null
  end;
  v_title := format('"%s" is now %s', v_project.title, replace(new.to_status::text, '_', ' '));
  v_dedupe := case when new.to_status = 'published' then 'published:' || v_project.id::text else new.id::text end;

  for v_member in select pm.profile_id from public.project_members pm where pm.project_id = new.project_id loop
    perform public.enqueue_notification(
      v_member.profile_id,
      'project.status_changed',
      v_title,
      new.note,
      '/projects/' || v_project.id,
      jsonb_build_object('projectId', v_project.id, 'from', new.from_status, 'to', new.to_status),
      v_template,
      jsonb_build_object('projectTitle', v_project.title, 'projectSlug', v_project.slug, 'projectId', v_project.id, 'note', new.note),
      v_dedupe
    );
  end loop;
  return new;
end;
$$;
drop trigger if exists on_project_status_changed on public.project_status_history;
create trigger on_project_status_changed
  after insert on public.project_status_history
  for each row execute function public.on_project_status_changed();

create or replace function public.on_team_invite_created()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_team public.teams;
  v_inviter public.profiles;
  v_invitee uuid;
  v_project_title text;
begin
  select * into v_team from public.teams where id = new.team_id;
  select * into v_inviter from public.profiles where id = new.invited_by;
  select title into v_project_title from public.projects where id = new.project_id;
  select id into v_invitee from public.profiles where email = new.email;

  if v_invitee is not null then
    insert into public.notifications (user_id, type, title, body, href, data, dedupe_key)
    values (
      v_invitee, 'team.invite_sent',
      format('%s invited you to join %s', coalesce(v_inviter.full_name, 'A teammate'), v_team.name),
      v_project_title, '/invites/' || new.token, jsonb_build_object('teamId', new.team_id),
      'team.invite_sent:' || new.id
    )
    on conflict (user_id, type, dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists on_team_invite_created on public.team_invites;
create trigger on_team_invite_created
  after insert on public.team_invites
  for each row execute function public.on_team_invite_created();

create or replace function public.verify_certificate(p_code text, p_ip_hash text default null, p_user_agent text default null)
returns table (
  code text,
  recipient_name text,
  title text,
  issued_at timestamptz,
  status public.certificate_status,
  revoked_at timestamptz,
  event_title text,
  project_title text,
  hash text
)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select c.id into v_id from public.certificates c where c.code = upper(p_code);
  if v_id is null then return; end if;
  insert into public.certificate_verifications (certificate_id, ip_hash, user_agent)
  values (v_id, p_ip_hash, left(p_user_agent, 300));
  return query
  select c.code, c.recipient_name, c.title, c.issued_at, c.status, c.revoked_at, e.title, p.title, c.hash
  from public.certificates c
  left join public.events e on e.id = c.event_id
  left join public.projects p on p.id = c.project_id
  where c.id = v_id;
end;
$$;
grant execute on function public.verify_certificate(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Row Level Security Policies (Student Portal)
-- ---------------------------------------------------------------------------
alter table public.institutions enable row level security;
alter table public.departments enable row level security;
alter table public.academic_years enable row level security;
alter table public.skills enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_skills enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.tags enable row level security;
alter table public.tech_stacks enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_media enable row level security;
alter table public.project_links enable row level security;
alter table public.project_tags enable row level security;
alter table public.project_tech_stacks enable row level security;
alter table public.project_status_history enable row level security;
alter table public.project_reviews enable row level security;
alter table public.project_comments enable row level security;
alter table public.project_comment_likes enable row level security;
alter table public.project_upvotes enable row level security;
alter table public.connections enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.faqs enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.support_tickets enable row level security;
alter table public.ticket_messages enable row level security;

drop policy if exists "read institutions" on public.institutions;
create policy "read institutions" on public.institutions for select to anon, authenticated using (true);
drop policy if exists "read reference tables" on public.departments;
create policy "read reference tables" on public.departments for select to anon, authenticated using (true);
drop policy if exists "read academic_years" on public.academic_years;
create policy "read academic_years" on public.academic_years for select to anon, authenticated using (true);
drop policy if exists "read skills" on public.skills;
create policy "read skills" on public.skills for select to anon, authenticated using (true);
drop policy if exists "read tags" on public.tags;
create policy "read tags" on public.tags for select to anon, authenticated using (true);
drop policy if exists "read tech_stacks" on public.tech_stacks;
create policy "read tech_stacks" on public.tech_stacks for select to anon, authenticated using (true);
drop policy if exists "read faqs" on public.faqs;
create policy "read faqs" on public.faqs for select to anon, authenticated using (is_published);

drop policy if exists "read own or campus profiles" on public.profiles;
create policy "read own or campus profiles" on public.profiles
  for select to authenticated
  using (id = auth.uid() or (visibility in ('public', 'campus') and deleted_at is null and status = 'active'));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "manage own profile skills" on public.profile_skills;
create policy "manage own profile skills" on public.profile_skills
  for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());
drop policy if exists "read profile skills" on public.profile_skills;
create policy "read profile skills" on public.profile_skills
  for select to anon, authenticated using (true);

drop policy if exists "read teams" on public.teams;
create policy "read teams" on public.teams
  for select to authenticated using (authz.is_team_member(id) or created_by = auth.uid());
drop policy if exists "anon reads teams with published projects" on public.teams;
create policy "anon reads teams with published projects" on public.teams
  for select to anon using (exists (select 1 from public.projects p where p.team_id = teams.id and p.status in ('published', 'featured')));
drop policy if exists "create team" on public.teams;
create policy "create team" on public.teams
  for insert to authenticated with check (created_by = auth.uid());
drop policy if exists "lead updates team" on public.teams;
create policy "lead updates team" on public.teams
  for update to authenticated using (exists (select 1 from public.team_members tm where tm.team_id = teams.id and tm.profile_id = auth.uid() and tm.role = 'lead'));

drop policy if exists "read team members" on public.team_members;
create policy "read team members" on public.team_members
  for select to authenticated using (authz.is_team_member(team_id));
drop policy if exists "creator adds self as lead" on public.team_members;
create policy "creator adds self as lead" on public.team_members
  for insert to authenticated with check (profile_id = auth.uid() and exists (select 1 from public.teams t where t.id = team_id and t.created_by = auth.uid()));
drop policy if exists "member leaves team" on public.team_members;
create policy "member leaves team" on public.team_members
  for delete to authenticated using (profile_id = auth.uid());

drop policy if exists "read invites" on public.team_invites;
create policy "read invites" on public.team_invites
  for select to authenticated using (email = authz.my_email() or invited_by = auth.uid() or authz.is_team_member(team_id));
drop policy if exists "members invite" on public.team_invites;
create policy "members invite" on public.team_invites
  for insert to authenticated with check (invited_by = auth.uid() and authz.is_team_member(team_id));
drop policy if exists "inviter revokes" on public.team_invites;
create policy "inviter revokes" on public.team_invites
  for update to authenticated using (invited_by = auth.uid()) with check (invited_by = auth.uid());

drop policy if exists "read projects" on public.projects;
create policy "read projects" on public.projects
  for select to authenticated
  using ((status in ('published', 'featured') and deleted_at is null) or owner_id = auth.uid() or authz.is_project_member(id));
drop policy if exists "create draft projects" on public.projects;
create policy "create draft projects" on public.projects
  for insert to authenticated with check (owner_id = auth.uid() and status = 'draft');
drop policy if exists "edit own drafts" on public.projects;
create policy "edit own drafts" on public.projects
  for update to authenticated
  using (authz.is_project_member(id) and status in ('draft', 'revision_required'))
  with check (authz.is_project_member(id));

drop policy if exists "read project_members via project" on public.project_members;
create policy "read project_members via project" on public.project_members
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "owner adds members" on public.project_members;
create policy "owner adds members" on public.project_members
  for insert to authenticated with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()));
drop policy if exists "owner removes members" on public.project_members;
create policy "owner removes members" on public.project_members
  for delete to authenticated using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid()) or profile_id = auth.uid());

drop policy if exists "read project_media via project" on public.project_media;
create policy "read project_media via project" on public.project_media
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "members manage project_media" on public.project_media;
create policy "members manage project_media" on public.project_media
  for all to authenticated using (authz.is_project_member(project_id)) with check (authz.is_project_member(project_id));

drop policy if exists "read project_links via project" on public.project_links;
create policy "read project_links via project" on public.project_links
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "members manage project_links" on public.project_links;
create policy "members manage project_links" on public.project_links
  for all to authenticated using (authz.is_project_member(project_id)) with check (authz.is_project_member(project_id));

drop policy if exists "read project_tags via project" on public.project_tags;
create policy "read project_tags via project" on public.project_tags
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "members manage project_tags" on public.project_tags;
create policy "members manage project_tags" on public.project_tags
  for all to authenticated using (authz.is_project_member(project_id)) with check (authz.is_project_member(project_id));

drop policy if exists "read project_tech_stacks via project" on public.project_tech_stacks;
create policy "read project_tech_stacks via project" on public.project_tech_stacks
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "members manage project_tech_stacks" on public.project_tech_stacks;
create policy "members manage project_tech_stacks" on public.project_tech_stacks
  for all to authenticated using (authz.is_project_member(project_id)) with check (authz.is_project_member(project_id));

drop policy if exists "read project_upvotes via project" on public.project_upvotes;
create policy "read project_upvotes via project" on public.project_upvotes
  for select to anon, authenticated using (authz.can_view_project(project_id));
drop policy if exists "upvote as self" on public.project_upvotes;
create policy "upvote as self" on public.project_upvotes
  for insert to authenticated with check (profile_id = auth.uid());
drop policy if exists "remove own upvote" on public.project_upvotes;
create policy "remove own upvote" on public.project_upvotes
  for delete to authenticated using (profile_id = auth.uid());

drop policy if exists "read history" on public.project_status_history;
create policy "read history" on public.project_status_history
  for select to authenticated using (authz.is_project_member(project_id));
drop policy if exists "read reviews" on public.project_reviews;
create policy "read reviews" on public.project_reviews
  for select to authenticated using (authz.is_project_member(project_id));

drop policy if exists "read comments on visible projects" on public.project_comments;
create policy "read comments on visible projects" on public.project_comments
  for select to authenticated using (deleted_at is null and not is_internal and authz.can_view_project(project_id));
drop policy if exists "write comments on visible projects" on public.project_comments;
create policy "write comments on visible projects" on public.project_comments
  for insert to authenticated with check (author_id = auth.uid() and not is_internal and authz.can_view_project(project_id));
drop policy if exists "delete own comments" on public.project_comments;
create policy "delete own comments" on public.project_comments
  for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists "manage own comment likes" on public.project_comment_likes;
create policy "manage own comment likes" on public.project_comment_likes
  for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());
drop policy if exists "read comment likes" on public.project_comment_likes;
create policy "read comment likes" on public.project_comment_likes
  for select to authenticated using (true);

drop policy if exists "campus reads connections" on public.connections;
create policy "campus reads connections" on public.connections for select to authenticated using (true);
drop policy if exists "manage own follows" on public.connections;
create policy "manage own follows" on public.connections
  for all to authenticated using (follower_id = auth.uid()) with check (follower_id = auth.uid());

drop policy if exists "read published events" on public.events;
create policy "read published events" on public.events
  for select to authenticated using (status = 'published' and deleted_at is null);
drop policy if exists "manage own event registrations" on public.event_registrations;
create policy "manage own event registrations" on public.event_registrations
  for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());

drop policy if exists "read own certificates" on public.certificates;
create policy "read own certificates" on public.certificates
  for select to authenticated using (recipient_id = auth.uid());

drop policy if exists "manage own notifications" on public.notifications;
create policy "manage own notifications" on public.notifications
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "manage own notification prefs" on public.notification_preferences;
create policy "manage own notification prefs" on public.notification_preferences
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "read own tickets" on public.support_tickets;
create policy "read own tickets" on public.support_tickets
  for select to authenticated using (requester_id = auth.uid());
drop policy if exists "create own tickets" on public.support_tickets;
create policy "create own tickets" on public.support_tickets
  for insert to authenticated with check (requester_id = auth.uid());
drop policy if exists "read own ticket messages" on public.ticket_messages;
create policy "read own ticket messages" on public.ticket_messages
  for select to authenticated using (
    not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = auth.uid())
  );
drop policy if exists "reply to own tickets" on public.ticket_messages;
create policy "reply to own tickets" on public.ticket_messages
  for insert to authenticated with check (
    author_id = auth.uid() and not is_internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = auth.uid())
  );
