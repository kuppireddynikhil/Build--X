-- Add invite status & update/delete policies for guild_collab_invites so Teams page can display
-- Sent or Received invitations cleanly and allow project leads to accept/decline Guild collaboration requests.

ALTER TABLE public.guild_collab_invites
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP POLICY IF EXISTS "guild_collab_invites_update_post_author" ON public.guild_collab_invites;
CREATE POLICY "guild_collab_invites_update_post_author"
  ON public.guild_collab_invites
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.guild_posts gp
      WHERE gp.id = guild_collab_invites.guild_post_id
        AND gp.author_id = auth.uid()
    )
    OR applicant_id = auth.uid()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.guild_posts gp
      WHERE gp.id = guild_collab_invites.guild_post_id
        AND gp.author_id = auth.uid()
    )
    OR applicant_id = auth.uid()
  );

DROP POLICY IF EXISTS "guild_collab_invites_delete_own" ON public.guild_collab_invites;
CREATE POLICY "guild_collab_invites_delete_own"
  ON public.guild_collab_invites
  FOR DELETE
  TO authenticated
  USING (applicant_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guild_collab_invites TO authenticated;

NOTIFY pgrst, 'reload schema';
