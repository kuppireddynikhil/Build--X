-- RLS acceptance tests (pgTAP). Run with `pnpm db:test` after `pnpm db:reset`.
-- Pattern per actor: reset role → set JWT claims → set local role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- ---------------------------------------------------------------- student01
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:student01@svce.ac.in')::uuid, 'email', 'student01@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

-- project:1 is a solo DRAFT owned by student01 (see seed.sql)
select is((select count(*)::int from public.projects where id = md5('project:1')::uuid), 1, 'owner sees own draft');
select is((select count(*)::int from public.inbox_threads), 0, 'students cannot read the shared inbox');
select throws_ok(
  $$ update public.projects set status = 'approved' where id = md5('project:1')::uuid $$,
  '42501', null, 'direct status update is blocked');
-- project:3 is under_review; a student must not be able to approve it.
select throws_ok(
  $$ select public.transition_project_status(md5('project:3')::uuid, 'approved') $$,
  '42501', null, 'student cannot approve via RPC');

-- ---------------------------------------------------------------- student03
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:student03@svce.ac.in')::uuid, 'email', 'student03@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

select is((select count(*)::int from public.projects where id = md5('project:1')::uuid), 0, 'another student cannot see a draft');
select ok((select count(*) from public.projects where status in ('published', 'featured')) > 0, 'students see published projects');

-- --------------------------------------------------------------------- anon
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select is((select count(*)::int from public.projects where status not in ('published', 'featured')), 0, 'anon sees only published projects');
select is((select count(*)::int from public.profiles), 0, 'anon cannot read the profiles table');
select ok((select count(*) from public.public_profiles) > 0, 'anon can read the public_profiles view');

-- ------------------------------------------------------------------ HOD CSE
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:hod.cse@svce.ac.in')::uuid, 'email', 'hod.cse@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

select ok(
  (select count(*) from public.projects p join public.departments d on d.id = p.department_id
    where d.code = 'CSE' and p.status not in ('published', 'featured')) > 0,
  'HOD sees unpublished projects in own department');
select is(
  (select count(*)::int from public.projects p join public.departments d on d.id = p.department_id
    where d.code <> 'CSE' and p.status not in ('published', 'featured')),
  0, 'HOD cannot see unpublished projects outside own department');

-- -------------------------------------------------------------------- admin
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:admin@svce.ac.in')::uuid, 'email', 'admin@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

select ok((select count(*) from public.inbox_threads) > 0, 'admin reads the shared inbox');

-- ----------------------------------------- published comments & likes (student03)
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:student03@svce.ac.in')::uuid, 'email', 'student03@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

-- project:6 is published in seed.sql; student03 can comment and like
insert into public.project_comments (id, project_id, author_id, body, is_internal)
values (md5('comment:test1')::uuid, md5('project:6')::uuid, md5('user:student03@svce.ac.in')::uuid, 'Nice build!', false);

select is((select count(*)::int from public.project_comments where id = md5('comment:test1')::uuid), 1, 'authenticated student can read and insert comment on published project');

insert into public.project_comment_likes (comment_id, profile_id)
values (md5('comment:test1')::uuid, md5('user:student03@svce.ac.in')::uuid);

select is((select count(*)::int from public.project_comment_likes where comment_id = md5('comment:test1')::uuid), 1, 'authenticated student can like comment on published project');

-- student01 cannot soft-delete student03's comment
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:student01@svce.ac.in')::uuid, 'email', 'student01@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

update public.project_comments set deleted_at = now() where id = md5('comment:test1')::uuid;
select is((select count(*)::int from public.project_comments where id = md5('comment:test1')::uuid and deleted_at is null), 1, 'other student cannot delete someone else comment');

-- student05 owns a seeded support_ticket; student01 cannot read it
select is((select count(*)::int from public.support_tickets where requester_email = 'student05@svce.ac.in'), 0, 'student cannot read another student ticket');

-- ----------------------------------------- team invite acceptance (student25)
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:student25@svce.ac.in')::uuid, 'email', 'student25@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

select is((select count(*)::int from public.projects where id = md5('project:2')::uuid), 0, 'unaccepted invitee cannot see submitted team project');
select is((select (public.respond_team_invite('seed-invite-token-0000000000000001', true)).status), 'accepted'::public.invite_status, 'invitee can accept pending team invite');
select is((select count(*)::int from public.projects where id = md5('project:2')::uuid), 1, 'accepted teammate now sees shared team project');

-- ----------------------------------------- publication notification dedupe (admin)
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('user:admin@svce.ac.in')::uuid, 'email', 'admin@svce.ac.in', 'role', 'authenticated')::text, true);
set local role authenticated;

select public.transition_project_status(md5('project:5')::uuid, 'published');
select public.transition_project_status(md5('project:5')::uuid, 'featured');
select public.transition_project_status(md5('project:5')::uuid, 'published');
select is(
  (select count(*)::int from public.notifications
    where user_id = md5('user:student05@svce.ac.in')::uuid
      and type = 'project.status_changed'
      and dedupe_key = 'published:' || md5('project:5')::uuid::text),
  1,
  'repeated publication transition does not duplicate notifications'
);

reset role;
select * from finish();
rollback;
