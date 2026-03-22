-- ============================================================
-- STEP 1 OF 2: Migrate user_id columns from INTEGER → UUID
-- ============================================================
-- WHY THIS IS NEEDED:
--   Your tables were built for a FastAPI backend where users had
--   integer IDs (1, 2, 3...). Supabase Auth uses UUIDs instead
--   (like "a3f2c1d4-..."). RLS policies use auth.uid() which
--   returns a UUID, so the user_id column must also be UUID.
--
-- WHAT THIS DOES:
--   Drops the old integer user_id column and adds a new UUID
--   one that links to Supabase's built-in auth.users table.
--   Since this is a fresh start, no real data is lost.
--
-- HOW TO RUN:
--   Supabase Dashboard → SQL Editor → New Query → paste → Run
--   Then run rls_policies.sql after this succeeds.
-- ============================================================


-- ─────────────────────────────────────────────────────────────
-- user_profiles
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_profiles DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE user_profiles ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_id ON user_profiles(user_id);

-- ─────────────────────────────────────────────────────────────
-- user_states
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_states DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE user_states ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_user_states_user_id ON user_states(user_id);

-- ─────────────────────────────────────────────────────────────
-- conversations
-- ─────────────────────────────────────────────────────────────
ALTER TABLE conversations DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE conversations ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);

-- ─────────────────────────────────────────────────────────────
-- journal_entries
-- ─────────────────────────────────────────────────────────────
ALTER TABLE journal_entries DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE journal_entries ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_journal_entries_user_id ON journal_entries(user_id);

-- ─────────────────────────────────────────────────────────────
-- weekly_wellbeing_insights
-- ─────────────────────────────────────────────────────────────
ALTER TABLE weekly_wellbeing_insights DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE weekly_wellbeing_insights ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_weekly_insights_user_id ON weekly_wellbeing_insights(user_id);

-- ─────────────────────────────────────────────────────────────
-- hearts_transactions
-- ─────────────────────────────────────────────────────────────
ALTER TABLE hearts_transactions DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE hearts_transactions ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_hearts_transactions_user_id ON hearts_transactions(user_id);

-- ─────────────────────────────────────────────────────────────
-- community_memberships
-- ─────────────────────────────────────────────────────────────
ALTER TABLE community_memberships DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE community_memberships ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_community_memberships_user_id ON community_memberships(user_id);

-- ─────────────────────────────────────────────────────────────
-- community_messages
-- ─────────────────────────────────────────────────────────────
ALTER TABLE community_messages DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE community_messages ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_community_messages_user_id ON community_messages(user_id);

-- ─────────────────────────────────────────────────────────────
-- micro_expressions
-- ─────────────────────────────────────────────────────────────
ALTER TABLE micro_expressions DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE micro_expressions ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_micro_expressions_user_id ON micro_expressions(user_id);

-- ─────────────────────────────────────────────────────────────
-- empathy_responses
-- ─────────────────────────────────────────────────────────────
ALTER TABLE empathy_responses DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE empathy_responses ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_empathy_responses_user_id ON empathy_responses(user_id);

-- ─────────────────────────────────────────────────────────────
-- crisis_events
-- ─────────────────────────────────────────────────────────────
ALTER TABLE crisis_events DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE crisis_events ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_crisis_events_user_id ON crisis_events(user_id);

-- ─────────────────────────────────────────────────────────────
-- user_cluster_memberships (legacy)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE user_cluster_memberships DROP COLUMN IF EXISTS user_id CASCADE;
ALTER TABLE user_cluster_memberships ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- ============================================================
-- DONE. Now run rls_policies.sql in a new query.
-- ============================================================
