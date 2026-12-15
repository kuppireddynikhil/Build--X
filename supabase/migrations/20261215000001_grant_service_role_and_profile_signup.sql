-- =============================================================================
-- Build-X Phase 2: Grant service_role privileges & student profile signup insert
-- Safe, additive, idempotent migration (run in Supabase Dashboard SQL Editor)
-- =============================================================================

-- 1. Grant full privileges in schema `public` to `service_role`
-- When tables were created via SQL Editor, `service_role` was omitted from Section 11 grants,
-- causing server-side `createAdminSupabaseClient()` calls to hit `42501 permission denied`.
GRANT USAGE ON SCHEMA public TO service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON ROUTINES TO service_role;

-- 2. Allow authenticated students to insert their own initial student profile row
-- (Scoped strictly by RLS so a user can only create their own row with role = 'student')
GRANT INSERT ON public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_insert_own_student ON public.profiles;
CREATE POLICY profiles_insert_own_student
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND role = 'student'
  );

-- 3. Reload PostgREST schema cache so privilege/policy changes apply immediately
NOTIFY pgrst, 'reload schema';
