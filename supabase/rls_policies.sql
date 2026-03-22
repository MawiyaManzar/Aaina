-- ============================================================
-- AAINA APP — Row Level Security (RLS) Policies
-- ============================================================
-- ⚠️  IMPORTANT — RUN ORDER:
--   You MUST run migrate_to_uuid.sql FIRST in a separate query.
--   That script converts all user_id columns from INTEGER → UUID.
--   If you skip that step, you will get the error:
--     "operator does not exist: uuid = integer"
--   because auth.uid() returns a UUID, not an integer.
--
-- HOW TO RUN:
--   1. Open your Supabase project dashboard
--   2. Go to: SQL Editor → New Query
--   3. Run migrate_to_uuid.sql first (separate query)
--   4. Then paste THIS file in a new query and click "Run"
--   Each policy is dropped before being created, so it is safe
--   to re-run this file multiple times without errors.
--
-- WHAT IS RLS?
--   Without RLS, any logged-in user could theoretically read
--   ALL rows from ALL tables. RLS adds a WHERE clause to every
--   query automatically. For example, if user A tries to read
--   user B's profile, Supabase silently filters it out and
--   returns nothing — no error, just empty.
--
-- HOW auth.uid() WORKS:
--   When a user is logged in, Supabase knows their UUID from
--   their session token. auth.uid() returns that UUID.
--   So "auth.uid() = user_id" means "this row belongs to ME".
-- ============================================================


-- ─────────────────────────────────────────────────────────────
-- 1. user_profiles
--    Rule: You can only see and edit YOUR profile row.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_profiles: select own" ON user_profiles;
CREATE POLICY "user_profiles: select own"
  ON user_profiles FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_profiles: insert own" ON user_profiles;
CREATE POLICY "user_profiles: insert own"
  ON user_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_profiles: update own" ON user_profiles;
CREATE POLICY "user_profiles: update own"
  ON user_profiles FOR UPDATE
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 2. user_states
--    Rule: You can only see and edit YOUR wellness state.
--    Note: XP and level are managed server-side by the
--    award-activity Edge Function. The frontend only updates
--    non-XP fields (mood, sleep, steps). We trust the app code
--    here — RLS enforces ownership, not which columns change.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_states: select own" ON user_states;
CREATE POLICY "user_states: select own"
  ON user_states FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_states: insert own" ON user_states;
CREATE POLICY "user_states: insert own"
  ON user_states FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_states: update own" ON user_states;
CREATE POLICY "user_states: update own"
  ON user_states FOR UPDATE
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 3. conversations
--    Rule: You can only read YOUR chat session containers.
--    INSERT is done by the chat-message Edge Function using
--    the service role key, which bypasses RLS entirely.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversations: select own" ON conversations;
CREATE POLICY "conversations: select own"
  ON conversations FOR SELECT
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 4. chat_messages
--    Rule: You can only read messages that belong to YOUR
--    conversations. We check via a subquery to conversations.
--    INSERT is done by the chat-message Edge Function.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_messages: select own" ON chat_messages;
CREATE POLICY "chat_messages: select own"
  ON chat_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM conversations
      WHERE conversations.id = chat_messages.conversation_id
        AND conversations.user_id = auth.uid()
    )
  );


-- ─────────────────────────────────────────────────────────────
-- 5. journal_entries
--    Rule: You can only read/write YOUR journal entries.
--    Full CRUD — user owns these completely.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "journal_entries: select own" ON journal_entries;
CREATE POLICY "journal_entries: select own"
  ON journal_entries FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "journal_entries: insert own" ON journal_entries;
CREATE POLICY "journal_entries: insert own"
  ON journal_entries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "journal_entries: update own" ON journal_entries;
CREATE POLICY "journal_entries: update own"
  ON journal_entries FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "journal_entries: delete own" ON journal_entries;
CREATE POLICY "journal_entries: delete own"
  ON journal_entries FOR DELETE
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 6. weekly_wellbeing_insights
--    Rule: You can only read YOUR insights.
--    INSERT/UPDATE is done by the generate-weekly-insights
--    Edge Function (service role). No user can fake insights.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE weekly_wellbeing_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "weekly_wellbeing_insights: select own" ON weekly_wellbeing_insights;
CREATE POLICY "weekly_wellbeing_insights: select own"
  ON weekly_wellbeing_insights FOR SELECT
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 7. hearts_transactions
--    Rule: You can READ your own transaction history.
--    INSERT is BLOCKED from the browser entirely.
--    Only the award-activity Edge Function (service role)
--    can insert — this prevents users from giving themselves
--    unlimited hearts by calling the API directly.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE hearts_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hearts_transactions: select own" ON hearts_transactions;
CREATE POLICY "hearts_transactions: select own"
  ON hearts_transactions FOR SELECT
  USING (auth.uid() = user_id);

-- No INSERT policy here = nobody from the browser can insert.
-- The Edge Function uses the service role key which bypasses RLS.


-- ─────────────────────────────────────────────────────────────
-- 8. problem_communities
--    Rule: Any logged-in user can read all communities.
--    Nobody can create/delete communities from the browser
--    (admin only, done via Supabase dashboard or service role).
-- ─────────────────────────────────────────────────────────────
ALTER TABLE problem_communities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "problem_communities: select all" ON problem_communities;
CREATE POLICY "problem_communities: select all"
  ON problem_communities FOR SELECT
  USING (auth.uid() IS NOT NULL);


-- ─────────────────────────────────────────────────────────────
-- 9. community_memberships
--    Rule: Any logged-in user can see all memberships
--    (needed to check if someone is in a community).
--    But you can only join/leave as YOURSELF.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE community_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_memberships: select all" ON community_memberships;
CREATE POLICY "community_memberships: select all"
  ON community_memberships FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "community_memberships: insert own" ON community_memberships;
CREATE POLICY "community_memberships: insert own"
  ON community_memberships FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "community_memberships: delete own" ON community_memberships;
CREATE POLICY "community_memberships: delete own"
  ON community_memberships FOR DELETE
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 10. community_messages
--     Rule: Only community MEMBERS can see and post messages.
--     We check the community_memberships table to confirm
--     the current user has joined that community.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE community_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_messages: select members only" ON community_messages;
CREATE POLICY "community_messages: select members only"
  ON community_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM community_memberships
      WHERE community_memberships.community_id = community_messages.community_id
        AND community_memberships.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "community_messages: insert members only" ON community_messages;
CREATE POLICY "community_messages: insert members only"
  ON community_messages FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM community_memberships
      WHERE community_memberships.community_id = community_messages.community_id
        AND community_memberships.user_id = auth.uid()
    )
  );


-- ─────────────────────────────────────────────────────────────
-- 11. micro_expressions
--     Rule: Any logged-in user can read all micro expressions.
--     You can only post/delete YOUR own.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE micro_expressions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "micro_expressions: select all" ON micro_expressions;
CREATE POLICY "micro_expressions: select all"
  ON micro_expressions FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "micro_expressions: insert own" ON micro_expressions;
CREATE POLICY "micro_expressions: insert own"
  ON micro_expressions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "micro_expressions: delete own" ON micro_expressions;
CREATE POLICY "micro_expressions: delete own"
  ON micro_expressions FOR DELETE
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 12. empathy_responses
--     Rule: Any logged-in user can read all responses.
--     You can only post YOUR own replies.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE empathy_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "empathy_responses: select all" ON empathy_responses;
CREATE POLICY "empathy_responses: select all"
  ON empathy_responses FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "empathy_responses: insert own" ON empathy_responses;
CREATE POLICY "empathy_responses: insert own"
  ON empathy_responses FOR INSERT
  WITH CHECK (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 13. crisis_events
--     Rule: You can only read YOUR own crisis history.
--     INSERT is done by the chat-message Edge Function only.
--     A user must never be able to insert a fake crisis event.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE crisis_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crisis_events: select own" ON crisis_events;
CREATE POLICY "crisis_events: select own"
  ON crisis_events FOR SELECT
  USING (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────
-- 14. peer_clusters (legacy — kept for backward compat)
--     Rule: Any logged-in user can read these.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE peer_clusters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "peer_clusters: select all" ON peer_clusters;
CREATE POLICY "peer_clusters: select all"
  ON peer_clusters FOR SELECT
  USING (auth.uid() IS NOT NULL);


-- ─────────────────────────────────────────────────────────────
-- 15. user_cluster_memberships (legacy)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_cluster_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_cluster_memberships: select all" ON user_cluster_memberships;
CREATE POLICY "user_cluster_memberships: select all"
  ON user_cluster_memberships FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "user_cluster_memberships: insert own" ON user_cluster_memberships;
CREATE POLICY "user_cluster_memberships: insert own"
  ON user_cluster_memberships FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_cluster_memberships: delete own" ON user_cluster_memberships;
CREATE POLICY "user_cluster_memberships: delete own"
  ON user_cluster_memberships FOR DELETE
  USING (auth.uid() = user_id);


-- ============================================================
-- DONE! All 15 tables now have Row Level Security enabled.
-- ============================================================
