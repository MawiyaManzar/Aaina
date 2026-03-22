import { supabase } from "@/lib/supabaseClient";
import { api } from "./apiClient";

// Payload for onboarding profile fields
export interface OnboardingProfilePayload {
  age_range?: string;
  life_stage?: string;
  struggles?: string[]; // will be JSON-stringified by backend
}

// Payload for onboarding privacy
export interface OnboardingPrivacyPayload {
  privacy_level?: string; // e.g. "full" | "partial" | "identified"
}

// Payload for first emotional check-in
export interface FirstCheckinPayload {
  mood: "Heavy" | "Pulse" | "Grounded";
  risk_tier: "Green" | "Yellow" | "Red";
  stress_source?: string;
}

// Payload for updating user state
// Mirrors backend UserStateUpdate (no xp/level here; those are managed server-side).
export interface UserStateUpdatePayload {
  mood?: string;
  stress_source?: string;       // Backend expects 'stress_source', not 'source'
  other_text?: string;          // Required when stress_source is 'Others'
  risk_tier?: string;           // Backend expects 'risk_tier', not 'tier'
  steps?: number;
  sleep_hours?: number;
  pomo_sessions?: number;
}

export async function putOnboardingProfile(payload: OnboardingProfilePayload): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");
  // struggles is stored as a JSON string in the DB
  const dbPayload:any ={...payload}
  if(payload.struggles){
    dbPayload.struggles = JSON.stringify(payload.struggles)
  }

  const { error } = await supabase
  .from("user_profiles")
  .upsert({ user_id: user.id, ...dbPayload });

  if (error) throw error;

}

export async function putOnboardingPrivacy(payload: OnboardingPrivacyPayload): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { error } = await supabase
    .from("user_profiles")
    .update({ privacy_level: payload.privacy_level })
    .eq("user_id", user.id);

  if (error) throw error;
}

export async function postFirstCheckin(payload: FirstCheckinPayload): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const response = await supabase
  .from("user_states")
  .upsert({
    user_id: user.id,
    mood: payload.mood,
    tier: payload.risk_tier,
    source: payload.stress_source ?? null,
  })

  if (response.error) {
    console.error("Failed to log checkin:", response.error);
    throw response.error;
}
}

export async function updateUserState(payload: UserStateUpdatePayload): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  // Map old field names → DB column names
  const dbPayload:any={}
  if(payload.mood!==undefined) dbPayload.mood = payload.mood
  if (payload.stress_source !== undefined) dbPayload.source = payload.stress_source;
  if (payload.other_text !== undefined)    dbPayload.other_text = payload.other_text;
  if (payload.risk_tier !== undefined)     dbPayload.tier = payload.risk_tier;
  if (payload.steps !== undefined)         dbPayload.steps = payload.steps;
  if (payload.sleep_hours !== undefined)   dbPayload.sleep_hours = payload.sleep_hours;
  if (payload.pomo_sessions !== undefined) dbPayload.pomo_sessions = payload.pomo_sessions;

  const { error } = await supabase
    .from("user_states")
    .update(dbPayload)
    .eq("user_id", user.id);

  if (error) throw error;
}