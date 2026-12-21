-- Add split name columns (first_name, last_name) and ensure phone column on public.profiles

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS phone text;

-- Backfill first_name and last_name from full_name where missing
UPDATE public.profiles
SET
  first_name = COALESCE(
    NULLIF(trim(first_name), ''),
    split_part(trim(full_name), ' ', 1)
  ),
  last_name = COALESCE(
    NULLIF(trim(last_name), ''),
    NULLIF(trim(regexp_replace(trim(full_name), '^\S+\s*', '')), '')
  )
WHERE (first_name IS NULL OR last_name IS NULL)
  AND full_name IS NOT NULL
  AND trim(full_name) <> '';

NOTIFY pgrst, 'reload schema';
