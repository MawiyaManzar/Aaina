import { api } from "./apiClient";

// Types matching backend WeeklyInsightsResponse schema
export interface MoodTrend {
  date: string; // ISO date string
  mood: string | null; // "Heavy", "Pulse", "Grounded"
  tier: string | null; // "Green", "Yellow", "Red"
  source: string | null; // Stress source if available
}

export interface TriggerPattern {
  trigger: string; // e.g., "Career/Academics", "Family", "Relationship"
  frequency: number; // Number of times this trigger appeared
  severity: string; // "low", "medium", "high"
  description: string; // Human-readable description
}

export interface ProgressIndicator {
  category: string; // e.g., "journaling", "chat_sessions", "hearts_earned"
  metric: string; // e.g., "5 journal entries", "3 chat sessions"
  improvement: string; // Description of improvement
  comparison: string | null; // Comparison to previous week
}

export interface Recommendation {
  type: string; // e.g., "self_care", "community", "reflection", "support"
  title: string;
  description: string;
  action: string | null; // Suggested action
}

export interface WeeklyInsightsResponse {
  week_starting: string; // ISO date string
  week_ending: string; // ISO date string
  mood_trends: MoodTrend[];
  trigger_patterns: TriggerPattern[];
  positive_progress: ProgressIndicator[];
  recommendations: Recommendation[];
  encouragement_message: string;
  total_journal_entries: number;
  total_chat_sessions: number;
  hearts_earned: number;
  most_common_mood: string | null;
  most_common_tier: string | null;
}

/**
 * Get weekly wellbeing insights for the current user.
 * @param weekStart Optional start date of the week (YYYY-MM-DD format). Defaults to most recent Monday.
 * @returns Weekly insights data
 */
export async function getWeeklyInsights(
  weekStart?: string
): Promise<WeeklyInsightsResponse> {
  const params = weekStart ? { week_start: weekStart } : {};
  const response = await api.get<WeeklyInsightsResponse>("/api/insights/weekly", {
    params,
  });
  return response.data;
}
