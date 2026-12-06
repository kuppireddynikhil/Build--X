-- =============================================================================
-- 0011 · Student portal features:
--        profile portfolio_url + first-visit tracking, team member role labels,
--        threaded project comments + likes + RLS for published projects,
--        notification dedupe protection, event external registration_url,
--        guidance request metadata on support_tickets, project categories.
-- =============================================================================

-- ---------------------------------------------------------------- profiles --
alter table public.profiles
  add column if not exists portfolio_url text,
  add column if not exists last_portal_visit_at timestamptz;

create or replace view public.public_profiles
with (security_invoker = false) as
  select
    id,
    handle,
    full_name,
    avatar_url,
    bio,
    department_id,
    graduation_year,
    github_url,
    linkedin_url,
    open_to_collab,
    portfolio_url
  from public.profiles
  where visibility = 'public' and deleted_at is null and status = 'active' and handle is not null;

-- ------------------------------------------------------- teams & projects --
alter table public.team_members
  add column if not exists role_label text;

alter table public.project_members
  add column if not exists role_label text;

alter table public.team_invites
  add column if not exists invitee_name text,
  add column if not exists role_label text,
  add column if not exists department_id uuid references public.departments (id) on delete set null;

create or replace function public.respond_team_invite(p_token text, p_accept boolean)
returns public.team_invites
language plpgsql security definer
set search_path = ''
as $$
declare
  v_invite public.team_invites;
  v_responder public.profiles;
  v_project public.projects;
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

  select * into v_responder from public.profiles where id = auth.uid();
  if v_invite.project_id is not null then
    select * into v_project from public.projects where id = v_invite.project_id;
  end if;

  if v_invite.invited_by is not null and v_invite.invited_by <> auth.uid() then
    perform public.enqueue_notification(
      v_invite.invited_by,
      case when p_accept then 'team.invite_accepted' else 'team.invite_declined' end,
      format(
        '%s %s your team invite%s',
        coalesce(v_responder.full_name, v_invite.invitee_name, v_invite.email),
        case when p_accept then 'accepted' else 'declined' end,
        case when v_project.title is not null then ' for "' || v_project.title || '"' else '' end
      ),
      null,
      case when v_invite.project_id is not null then '/projects/' || v_invite.project_id else '/teams' end,
      jsonb_build_object('teamId', v_invite.team_id, 'projectId', v_invite.project_id, 'inviteId', v_invite.id),
      null,
      '{}'::jsonb,
      'invite_response:' || v_invite.id::text
    );
  end if;

  return v_invite;
end;
$$;

-- ---------------------------------------------------- project comments ----
alter table public.project_comments
  add column if not exists parent_id uuid references public.project_comments (id) on delete cascade;

create index if not exists project_comments_parent_idx
  on public.project_comments (project_id, parent_id, created_at);

create table if not exists public.project_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.project_comments (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, profile_id)
);
create index if not exists project_comment_likes_profile_idx
  on public.project_comment_likes (profile_id);

alter table public.project_comment_likes enable row level security;

drop policy if exists "read comments" on public.project_comments;
create policy "read comments" on public.project_comments
  for select to authenticated
  using (
    deleted_at is null
    and (
      authz.has_permission('projects:review')
      or (not is_internal and authz.can_view_project(project_id))
    )
  );

drop policy if exists "write comments" on public.project_comments;
create policy "write comments" on public.project_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (
      (not is_internal and authz.can_view_project(project_id))
      or authz.has_permission('projects:review')
    )
  );

create policy "delete own comments" on public.project_comments
  for update to authenticated
  using (author_id = auth.uid() or authz.has_permission('projects:review'))
  with check (author_id = auth.uid() or authz.has_permission('projects:review'));

create policy "read comment likes" on public.project_comment_likes
  for select to authenticated
  using (
    exists (
      select 1 from public.project_comments c
      where c.id = comment_id
        and c.deleted_at is null
        and (
          (not c.is_internal and authz.can_view_project(c.project_id))
          or authz.has_permission('projects:review')
        )
    )
  );

create policy "like comment" on public.project_comment_likes
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.project_comments c
      where c.id = comment_id
        and c.deleted_at is null
        and not c.is_internal
        and authz.can_view_project(c.project_id)
    )
  );

create policy "unlike comment" on public.project_comment_likes
  for delete to authenticated
  using (profile_id = auth.uid());

-- ------------------------------------------- notification idempotency ----
alter table public.notifications
  add column if not exists dedupe_key text;

create unique index if not exists notifications_user_type_dedupe_uidx
  on public.notifications (user_id, type, dedupe_key)
  where dedupe_key is not null;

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
  v_digest boolean := false;
  v_profile public.profiles;
  v_key text := coalesce(p_dedupe_key, gen_random_uuid()::text);
begin
  select * into v_profile from public.profiles where id = p_user_id and deleted_at is null;
  if not found then return; end if;

  select * into v_pref from public.notification_preferences where user_id = p_user_id and event_type = p_type;
  if found then
    v_in_app := v_pref.in_app;
    v_email := v_pref.email;
    v_digest := v_pref.digest;
  end if;

  if v_in_app then
    insert into public.notifications (user_id, type, title, body, href, data, dedupe_key)
    values (p_user_id, p_type, p_title, p_body, p_href, p_data, p_dedupe_key)
    on conflict (user_id, type, dedupe_key) where dedupe_key is not null do nothing;
  end if;

  -- Digest-only users get no per-event email: enqueue_daily_digests() summarises unread notifications.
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

create or replace function public.on_project_status_changed()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_member record;
  v_staff record;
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
  v_dedupe := case
    when new.to_status = 'published' then 'published:' || v_project.id::text
    else new.id::text
  end;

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

  if new.to_status = 'submitted' then
    for v_staff in
      select distinct ur.user_id
      from public.user_roles ur
      where ur.role in ('super_admin', 'admin')
         or (ur.role in ('hod', 'reviewer') and (ur.department_id is null or ur.department_id = v_project.department_id))
    loop
      perform public.enqueue_notification(
        v_staff.user_id,
        'admin.new_submission',
        format('New submission: %s', v_project.title),
        v_project.tagline,
        '/approvals/' || v_project.id,
        jsonb_build_object('projectId', v_project.id),
        'admin-new-submission',
        jsonb_build_object('projectTitle', v_project.title, 'projectId', v_project.id),
        new.id::text
      );
    end loop;
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------- events --
alter table public.events
  add column if not exists registration_url text;

-- ------------------------------------------------------- guidance tickets --
alter table public.support_tickets
  add column if not exists kind text not null default 'support' check (kind in ('support', 'guidance')),
  add column if not exists department_id uuid references public.departments (id) on delete set null,
  add column if not exists project_id uuid references public.projects (id) on delete set null,
  add column if not exists abstract text,
  add column if not exists contact_phone text,
  add column if not exists repo_url text;

create index if not exists support_tickets_requester_kind_idx
  on public.support_tickets (requester_id, kind, created_at desc);

-- ----------------------------------------------------- project categories --
insert into public.tags (name, slug, kind) values
  ('AI/ML', 'ai-ml', 'category'),
  ('IoT', 'iot', 'category'),
  ('Cybersecurity', 'cybersecurity', 'category'),
  ('Web Development', 'web-development', 'category'),
  ('Mobile Development', 'mobile-development', 'category'),
  ('Robotics', 'robotics', 'category'),
  ('Data Science', 'data-science', 'category'),
  ('Healthcare', 'healthcare-cat', 'category'),
  ('Sustainability', 'sustainability-cat', 'category'),
  ('Cloud & DevOps', 'cloud-devops', 'category'),
  ('Blockchain', 'blockchain', 'category'),
  ('EdTech', 'edtech', 'category')
on conflict (slug) do nothing;
