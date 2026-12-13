-- Add gallery images array column to public.projects so each project can store
-- 1 cover photo plus 2-3 additional showcase images (stored in Cloudflare R2).
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;
