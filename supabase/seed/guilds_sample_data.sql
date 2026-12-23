-- =============================================================================
-- Build-X: Existing User Mobile Number Backfill (Guilds Seed)
-- =============================================================================
-- Guild domains now showcase Admin-verified complete projects from Explore
-- Projects directly, without seeded Admin-Verified Collaboration Projects.
-- Safe & repeatable: ensures existing users in `public.profiles` have a valid
-- mobile number so profile & team contact numbers always display cleanly.
-- =============================================================================

BEGIN;

WITH numbered_missing AS (
  SELECT
    id,
    row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.profiles
  WHERE phone IS NULL OR trim(phone) = ''
)
UPDATE public.profiles p
SET
  phone = '+91 98' || lpad((10000000 + numbered_missing.rn)::text, 8, '0'),
  updated_at = now()
FROM numbered_missing
WHERE p.id = numbered_missing.id;

UPDATE auth.users u
SET raw_user_meta_data = jsonb_set(
  COALESCE(u.raw_user_meta_data, '{}'::jsonb),
  '{phone}',
  to_jsonb(p.phone),
  true
)
FROM public.profiles p
WHERE u.id = p.id
  AND p.phone IS NOT NULL
  AND trim(p.phone) <> ''
  AND COALESCE(u.raw_user_meta_data->>'phone', '') = '';

COMMIT;
