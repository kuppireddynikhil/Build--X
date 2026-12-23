-- =============================================================================
-- Build-X: Remove Legacy Admin-Verified Collaboration Projects Sample Data
-- =============================================================================
-- Guild domains now showcase only Admin-verified complete projects (same as
-- Explore Projects). This cleanup removes the earlier seeded collaboration
-- posts and their legacy guild collaboration invites/sample teams.
-- =============================================================================

BEGIN;

-- Remove legacy guild collaboration invites tied to the sample posts
DELETE FROM public.guild_collab_invites gci
USING public.guild_posts gp
WHERE gci.guild_post_id = gp.id
  AND gp.project_title IN (
    'CampusHelp Web Portal + AI RAG',
    'Multimodal Sign Language Tutor',
    'LoRaWAN Hostel Water Tank Telemetry',
    'Campus Infirmary Triage & ECG Screening',
    'Campus Phishing & URL Sandbox Analyzer',
    'Solar Microgrid Load Balancer',
    'Autonomous Library Book Return Rover',
    'SVCE Shuttle Live ETA App',
    'Verifiable Club Hackathon Certificates',
    'Interactive Digital Logic Gate AR Lab'
  );

-- Remove the seeded sample collaboration posts themselves
DELETE FROM public.guild_posts
WHERE project_title IN (
  'CampusHelp Web Portal + AI RAG',
  'Multimodal Sign Language Tutor',
  'LoRaWAN Hostel Water Tank Telemetry',
  'Campus Infirmary Triage & ECG Screening',
  'Campus Phishing & URL Sandbox Analyzer',
  'Solar Microgrid Load Balancer',
  'Autonomous Library Book Return Rover',
  'SVCE Shuttle Live ETA App',
  'Verifiable Club Hackathon Certificates',
  'Interactive Digital Logic Gate AR Lab'
);

-- Remove sample auto-seeded guild teams tied to those sample posts
DELETE FROM public.teams
WHERE slug LIKE 'guild-team-%';

COMMIT;
