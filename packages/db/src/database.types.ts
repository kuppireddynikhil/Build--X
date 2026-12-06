/**
 * Database types.
 *
 * ⚠️ This file is a hand-maintained bootstrap that mirrors supabase/migrations for the tables
 * the boilerplate touches. Regenerate the complete, authoritative version with:
 *
 *     pnpm db:start && pnpm db:types
 *
 * which overwrites this file with `supabase gen types typescript --local`.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Ts = string;
type Uuid = string;

/** Row → { Row, Insert, Update } in the same shape `supabase gen types` emits. */
type Table<Row extends Record<string, unknown>, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type AppRole = "super_admin" | "admin" | "principal" | "hod" | "faculty_mentor" | "reviewer" | "club_lead" | "student" | "partner";
export type ProjectStatus = "draft" | "submitted" | "under_review" | "revision_required" | "approved" | "published" | "featured" | "rejected" | "archived";
export type ProjectKind = "solo" | "team";
export type MemberRole = "lead" | "member";
export type InviteStatus = "pending" | "accepted" | "declined" | "expired" | "revoked";
export type EventType = "hackathon" | "workshop" | "talk" | "demo_day" | "meetup" | "competition" | "other";
export type RegistrationStatus = "registered" | "waitlisted" | "cancelled" | "attended";
export type ContentStatus = "draft" | "in_review" | "scheduled" | "published" | "archived";
export type TicketStatus = "open" | "pending" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export type EmailStatus = "queued" | "sending" | "sent" | "delivered" | "opened" | "clicked" | "bounced" | "complained" | "failed" | "suppressed";
export type EmailDirection = "inbound" | "outbound";
export type ThreadStatus = "open" | "pending" | "closed";
export type OutboxStatus = "pending" | "processing" | "sent" | "failed" | "dead";
export type CertificateStatus = "valid" | "revoked";
export type ProfileVisibility = "public" | "campus" | "private";
export type AccountStatus = "pending" | "active" | "suspended";
export type DealStatus = "open" | "won" | "lost";

type ProfileRow = {
  id: Uuid; email: string; full_name: string | null; handle: string | null; avatar_url: string | null; bio: string | null;
  institution_id: Uuid | null; department_id: Uuid | null; graduation_year: number | null; roll_number: string | null;
  github_url: string | null; linkedin_url: string | null; portfolio_url: string | null; visibility: ProfileVisibility; open_to_collab: boolean;
  status: AccountStatus; is_external: boolean; consent_at: Ts | null; onboarded_at: Ts | null; last_portal_visit_at: Ts | null;
  deletion_requested_at: Ts | null; created_at: Ts; updated_at: Ts; deleted_at: Ts | null;
};

type ProjectRow = {
  id: Uuid; slug: string; title: string; tagline: string; problem: string | null; solution: string | null; impact: string | null;
  kind: ProjectKind; status: ProjectStatus; owner_id: Uuid; team_id: Uuid | null; department_id: Uuid; academic_year_id: Uuid | null;
  assigned_reviewer_id: Uuid | null; repo_url: string | null; repo_url_normalized: string | null; demo_url: string | null;
  video_url: string | null; cover_url: string | null; upvote_count: number; seo_title: string | null; seo_description: string | null;
  version: number; submitted_at: Ts | null; approved_at: Ts | null; published_at: Ts | null; featured_at: Ts | null;
  search: unknown; created_at: Ts; updated_at: Ts; deleted_at: Ts | null;
};

type CertificateRow = {
  id: Uuid; code: string; template_id: Uuid; recipient_id: Uuid; recipient_name: string; title: string; event_id: Uuid | null;
  project_id: Uuid | null; hash: string; pdf_key: string | null; status: CertificateStatus; issued_by: Uuid | null; issued_at: Ts;
  emailed_at: Ts | null; revoked_at: Ts | null; revoked_reason: string | null; revoked_by: Uuid | null; created_at: Ts; updated_at: Ts;
};

type OutboxRow = {
  id: Uuid; topic: "email" | "webhook" | "digest"; payload: Json; idempotency_key: string; status: OutboxStatus; attempts: number;
  max_attempts: number; next_attempt_at: Ts; last_error: string | null; locked_at: Ts | null; processed_at: Ts | null;
  created_at: Ts; updated_at: Ts;
};

export type Database = {
  public: {
    Tables: {
      institutions: Table<{ id: Uuid; name: string; short_name: string; city: string | null; website: string | null; created_at: Ts; updated_at: Ts }, "name" | "short_name">;
      departments: Table<{ id: Uuid; institution_id: Uuid; name: string; code: string; is_active: boolean; created_at: Ts; updated_at: Ts }, "institution_id" | "name" | "code">;
      academic_years: Table<{ id: Uuid; institution_id: Uuid; label: string; starts_on: string; ends_on: string; is_current: boolean; created_at: Ts; updated_at: Ts }, "institution_id" | "label" | "starts_on" | "ends_on">;
      skills: Table<{ id: Uuid; name: string; slug: string; created_at: Ts; updated_at: Ts }, "name" | "slug">;
      profile_skills: Table<{ id: Uuid; profile_id: Uuid; skill_id: Uuid; created_at: Ts }, "profile_id" | "skill_id">;
      profiles: Table<ProfileRow, "id" | "email">;
      allowed_email_domains: Table<{ id: Uuid; domain: string; institution_id: Uuid | null; is_active: boolean; created_at: Ts; updated_at: Ts }, "domain">;
      external_invites: Table<{ id: Uuid; email: string; role: AppRole; invited_by: Uuid | null; accepted_at: Ts | null; expires_at: Ts; created_at: Ts; updated_at: Ts }, "email">;
      user_roles: Table<{ id: Uuid; user_id: Uuid; role: AppRole; department_id: Uuid | null; institution_id: Uuid | null; granted_by: Uuid | null; created_at: Ts; updated_at: Ts }, "user_id" | "role">;
      teams: Table<{ id: Uuid; name: string; slug: string; description: string | null; department_id: Uuid | null; created_by: Uuid; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "name" | "slug" | "created_by">;
      team_members: Table<{ id: Uuid; team_id: Uuid; profile_id: Uuid; role: MemberRole; role_label: string | null; created_at: Ts; updated_at: Ts }, "team_id" | "profile_id">;
      team_invites: Table<{ id: Uuid; team_id: Uuid; project_id: Uuid | null; email: string; invitee_name: string | null; role_label: string | null; department_id: Uuid | null; token: string; status: InviteStatus; invited_by: Uuid; responded_at: Ts | null; expires_at: Ts; created_at: Ts; updated_at: Ts }, "team_id" | "email" | "invited_by">;
      tags: Table<{ id: Uuid; name: string; slug: string; kind: "domain" | "category" | "award"; created_at: Ts; updated_at: Ts }, "name" | "slug">;
      tech_stacks: Table<{ id: Uuid; name: string; slug: string; created_at: Ts; updated_at: Ts }, "name" | "slug">;
      projects: Table<ProjectRow, "slug" | "title" | "tagline" | "owner_id" | "department_id">;
      project_members: Table<{ id: Uuid; project_id: Uuid; profile_id: Uuid; role: MemberRole; role_label: string | null; created_at: Ts; updated_at: Ts }, "project_id" | "profile_id">;
      project_media: Table<{ id: Uuid; project_id: Uuid; kind: "image" | "video"; storage_key: string | null; url: string; alt: string | null; position: number; created_at: Ts; updated_at: Ts }, "project_id" | "kind" | "url">;
      project_links: Table<{ id: Uuid; project_id: Uuid; label: string; url: string; created_at: Ts; updated_at: Ts }, "project_id" | "label" | "url">;
      project_tags: Table<{ id: Uuid; project_id: Uuid; tag_id: Uuid; created_at: Ts }, "project_id" | "tag_id">;
      project_tech_stacks: Table<{ id: Uuid; project_id: Uuid; tech_stack_id: Uuid; created_at: Ts }, "project_id" | "tech_stack_id">;
      project_status_history: Table<{ id: Uuid; project_id: Uuid; from_status: ProjectStatus | null; to_status: ProjectStatus; actor_id: Uuid | null; note: string | null; created_at: Ts }, "project_id" | "to_status">;
      review_rubrics: Table<{ id: Uuid; name: string; version: number; is_active: boolean; criteria: Json; created_at: Ts; updated_at: Ts }, "name" | "criteria">;
      project_reviews: Table<{ id: Uuid; project_id: Uuid; reviewer_id: Uuid; rubric_id: Uuid; decision: "approve" | "request_revision" | "reject"; feedback: string | null; required_changes: Json; total_score: number | null; created_at: Ts; updated_at: Ts }, "project_id" | "reviewer_id" | "rubric_id" | "decision">;
      review_scores: Table<{ id: Uuid; review_id: Uuid; criterion_key: string; score: number; created_at: Ts }, "review_id" | "criterion_key" | "score">;
      project_comments: Table<{ id: Uuid; project_id: Uuid; author_id: Uuid; parent_id: Uuid | null; body: string; is_internal: boolean; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "project_id" | "author_id" | "body">;
      project_comment_likes: Table<{ id: Uuid; comment_id: Uuid; profile_id: Uuid; created_at: Ts }, "comment_id" | "profile_id">;
      project_upvotes: Table<{ id: Uuid; project_id: Uuid; profile_id: Uuid; created_at: Ts }, "project_id" | "profile_id">;
      connections: Table<{ id: Uuid; follower_id: Uuid; following_id: Uuid; kind: "follow" | "connect"; status: "pending" | "accepted" | "declined"; created_at: Ts; updated_at: Ts }, "follower_id" | "following_id">;
      endorsements: Table<{ id: Uuid; profile_id: Uuid; skill_id: Uuid; endorser_id: Uuid; created_at: Ts }, "profile_id" | "skill_id" | "endorser_id">;
      collab_posts: Table<{ id: Uuid; author_id: Uuid; title: string; body: string; skills: string[]; status: "open" | "closed"; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "author_id" | "title" | "body">;
      events: Table<{ id: Uuid; slug: string; title: string; type: EventType; summary: string | null; description_html: string | null; starts_at: Ts; ends_at: Ts; venue: string | null; is_online: boolean; capacity: number | null; registration_opens_at: Ts | null; registration_closes_at: Ts | null; registration_url: string | null; cover_url: string | null; status: ContentStatus; created_by: Uuid | null; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "slug" | "title" | "starts_at" | "ends_at">;
      event_registrations: Table<{ id: Uuid; event_id: Uuid; profile_id: Uuid; status: RegistrationStatus; ticket_code: string; created_at: Ts; updated_at: Ts }, "event_id" | "profile_id">;
      event_checkins: Table<{ id: Uuid; registration_id: Uuid; checked_in_by: Uuid | null; checked_in_at: Ts; created_at: Ts }, "registration_id">;
      announcements: Table<{ id: Uuid; title: string; body_html: string; audience: Json; status: ContentStatus; publish_at: Ts | null; created_by: Uuid | null; created_at: Ts; updated_at: Ts }, "title" | "body_html">;
      posts: Table<{ id: Uuid; slug: string; title: string; excerpt: string | null; body_html: string; cover_url: string | null; author_id: Uuid | null; status: ContentStatus; published_at: Ts | null; created_at: Ts; updated_at: Ts }, "slug" | "title">;
      faqs: Table<{ id: Uuid; question: string; answer_html: string; category: string; position: number; is_published: boolean; created_at: Ts; updated_at: Ts }, "question" | "answer_html">;
      partners: Table<{ id: Uuid; name: string; logo_url: string | null; website: string | null; tier: "platinum" | "gold" | "silver" | "community"; position: number; is_active: boolean; created_at: Ts; updated_at: Ts }, "name">;
      certificate_templates: Table<{ id: Uuid; name: string; background_url: string | null; width: number; height: number; fields: Json; is_active: boolean; created_at: Ts; updated_at: Ts }, "name">;
      certificates: Table<CertificateRow, "code" | "template_id" | "recipient_id" | "recipient_name" | "title" | "hash">;
      certificate_verifications: Table<{ id: Uuid; certificate_id: Uuid; ip_hash: string | null; user_agent: string | null; created_at: Ts }, "certificate_id">;
      badges: Table<{ id: Uuid; slug: string; name: string; description: string | null; icon_url: string | null; criteria: Json; created_at: Ts; updated_at: Ts }, "slug" | "name">;
      user_badges: Table<{ id: Uuid; profile_id: Uuid; badge_id: Uuid; awarded_by: Uuid | null; awarded_at: Ts; created_at: Ts }, "profile_id" | "badge_id">;
      email_identities: Table<{ id: Uuid; display_name: string; local_part: string; domain: string; reply_to: string | null; signature_html: string | null; allowed_roles: AppRole[]; is_default: boolean; is_active: boolean; created_at: Ts; updated_at: Ts }, "display_name" | "local_part" | "domain">;
      email_templates: Table<{ id: Uuid; key: string; name: string; kind: "code" | "editable"; subject: string; body_html: string | null; variables: Json; current_version: number; is_marketing: boolean; created_by: Uuid | null; created_at: Ts; updated_at: Ts }, "key" | "name" | "subject">;
      email_messages: Table<{ id: Uuid; idempotency_key: string; identity_id: Uuid | null; to_email: string; to_name: string | null; cc: string[]; subject: string; template_key: string | null; status: EmailStatus; provider: string; provider_message_id: string | null; error: string | null; broadcast_id: Uuid | null; recipient_profile_id: Uuid | null; contact_id: Uuid | null; thread_id: Uuid | null; sent_at: Ts | null; created_at: Ts; updated_at: Ts }, "idempotency_key" | "to_email" | "subject">;
      email_events: Table<{ id: Uuid; webhook_id: string; message_id: Uuid | null; provider_message_id: string | null; type: string; payload: Json; occurred_at: Ts; created_at: Ts }, "webhook_id" | "type" | "payload" | "occurred_at">;
      email_suppressions: Table<{ id: Uuid; email: string; reason: "hard_bounce" | "complaint" | "unsubscribe" | "manual"; source: string | null; created_at: Ts; updated_at: Ts }, "email" | "reason">;
      inbox_labels: Table<{ id: Uuid; name: string; color: string; created_at: Ts; updated_at: Ts }, "name">;
      inbox_threads: Table<{ id: Uuid; subject: string; mailbox: string; status: ThreadStatus; assigned_to: Uuid | null; participant_emails: string[]; label_ids: Uuid[]; profile_id: Uuid | null; contact_id: Uuid | null; ticket_id: Uuid | null; is_spam: boolean; last_message_at: Ts; archived_at: Ts | null; created_at: Ts; updated_at: Ts }, "subject" | "mailbox">;
      inbox_messages: Table<{ id: Uuid; thread_id: Uuid; direction: EmailDirection; message_id: string; in_reply_to: string | null; references: string[]; from_email: string; from_name: string | null; to_emails: string[]; cc_emails: string[]; subject: string; text_body: string | null; html_body: string | null; raw_key: string | null; identity_id: Uuid | null; sent_by: Uuid | null; provider_message_id: string | null; is_internal_note: boolean; received_at: Ts; created_at: Ts }, "thread_id" | "direction" | "message_id" | "from_email" | "subject">;
      inbox_attachments: Table<{ id: Uuid; message_id: Uuid; filename: string; content_type: string; size: number; storage_key: string; created_at: Ts }, "message_id" | "filename" | "content_type" | "size" | "storage_key">;
      crm_contacts: Table<{ id: Uuid; organization_id: Uuid | null; full_name: string; email: string | null; phone: string | null; kind: string; job_title: string | null; tags: string[]; owner_id: Uuid | null; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "full_name">;
      notifications: Table<{ id: Uuid; user_id: Uuid; type: string; title: string; body: string | null; href: string | null; data: Json; dedupe_key: string | null; read_at: Ts | null; created_at: Ts }, "user_id" | "type" | "title">;
      notification_preferences: Table<{ id: Uuid; user_id: Uuid; event_type: string; in_app: boolean; email: boolean; digest: boolean; created_at: Ts; updated_at: Ts }, "user_id" | "event_type">;
      outbox: Table<OutboxRow, "topic" | "payload" | "idempotency_key">;
      support_tickets: Table<{ id: Uuid; number: number; subject: string; kind: "support" | "guidance"; department_id: Uuid | null; project_id: Uuid | null; abstract: string | null; contact_phone: string | null; repo_url: string | null; status: TicketStatus; priority: TicketPriority; source: "portal" | "email" | "web"; requester_id: Uuid | null; requester_email: string; assignee_id: Uuid | null; thread_id: Uuid | null; sla_due_at: Ts; resolved_at: Ts | null; created_at: Ts; updated_at: Ts }, "subject" | "requester_email">;
      ticket_messages: Table<{ id: Uuid; ticket_id: Uuid; author_id: Uuid | null; body: string; is_internal: boolean; created_at: Ts }, "ticket_id" | "body">;
      media_assets: Table<{ id: Uuid; bucket: "public" | "private"; key: string; content_type: string; size: number; width: number | null; height: number | null; uploaded_by: Uuid | null; ref_table: string | null; ref_id: Uuid | null; created_at: Ts; updated_at: Ts; deleted_at: Ts | null }, "bucket" | "key" | "content_type" | "size">;
      audit_logs: Table<{ id: Uuid; actor_id: Uuid | null; actor_email: string | null; impersonator_id: Uuid | null; action: string; entity_type: string; entity_id: string | null; before: Json | null; after: Json | null; ip: string | null; user_agent: string | null; created_at: Ts }, "action" | "entity_type">;
      feature_flags: Table<{ id: Uuid; key: string; description: string | null; enabled: boolean; environments: string[]; roles: AppRole[]; created_at: Ts; updated_at: Ts }, "key">;
      platform_settings: Table<{ id: Uuid; key: string; value: Json; is_public: boolean; updated_by: Uuid | null; created_at: Ts; updated_at: Ts }, "key" | "value">;
      job_runs: Table<{ id: Uuid; job: string; status: "running" | "succeeded" | "failed"; started_at: Ts; finished_at: Ts | null; error: string | null; meta: Json; created_at: Ts }, "job">;
    };
    Views: {
      public_profiles: {
        Row: Pick<ProfileRow, "id" | "handle" | "full_name" | "avatar_url" | "bio" | "department_id" | "graduation_year" | "github_url" | "linkedin_url" | "open_to_collab" | "portfolio_url">;
        Relationships: [];
      };
    };
    Functions: {
      transition_project_status: { Args: { p_project_id: Uuid; p_to: ProjectStatus; p_note?: string | null }; Returns: ProjectRow };
      respond_team_invite: { Args: { p_token: string; p_accept: boolean }; Returns: Database["public"]["Tables"]["team_invites"]["Row"] };
      get_my_access: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      public_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      verify_certificate: {
        Args: { p_code: string; p_ip_hash?: string | null; p_user_agent?: string | null };
        Returns: { code: string; recipient_name: string; title: string; issued_at: Ts; status: CertificateStatus; revoked_at: Ts | null; event_title: string | null; project_title: string | null; hash: string }[];
      };
      enqueue_notification: {
        Args: { p_user_id: Uuid; p_type: string; p_title: string; p_body?: string | null; p_href?: string | null; p_data?: Json; p_email_template?: string | null; p_email_props?: Json; p_dedupe_key?: string | null };
        Returns: undefined;
      };
      claim_outbox: { Args: { p_topic: string; p_limit?: number }; Returns: OutboxRow[] };
      complete_outbox: { Args: { p_id: Uuid; p_ok: boolean; p_error?: string | null }; Returns: undefined };
      reclaim_outbox: { Args: Record<PropertyKey, never>; Returns: number };
      queue_send: { Args: { p_queue: string; p_message: Json; p_delay?: number }; Returns: number };
      queue_read: { Args: { p_queue: string; p_vt?: number; p_qty?: number }; Returns: { msg_id: number; read_ct: number; enqueued_at: Ts; message: Json }[] };
      queue_archive: { Args: { p_queue: string; p_msg_id: number }; Returns: boolean };
      queue_metrics: { Args: Record<PropertyKey, never>; Returns: { queue_name: string; queue_length: number; oldest_msg_age_sec: number }[] };
    };
    Enums: {
      app_role: AppRole;
      project_status: ProjectStatus;
      project_kind: ProjectKind;
      member_role: MemberRole;
      invite_status: InviteStatus;
      event_type: EventType;
      registration_status: RegistrationStatus;
      content_status: ContentStatus;
      ticket_status: TicketStatus;
      ticket_priority: TicketPriority;
      email_status: EmailStatus;
      email_direction: EmailDirection;
      thread_status: ThreadStatus;
      outbox_status: OutboxStatus;
      certificate_status: CertificateStatus;
      profile_visibility: ProfileVisibility;
      account_status: AccountStatus;
      deal_status: DealStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
