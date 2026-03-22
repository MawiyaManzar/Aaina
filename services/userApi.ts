import { supabase } from "@/lib/supabaseClient";

export interface UserProfile {
    id: string;
    user_id: string;
    name?: string | null;
    major?: string | null;
    hobbies?: string | null;
    values?: string | null;
    bio?: string | null;
    profile_picture?: string | null;
    age_range?: string | null;
    life_stage?: string | null;
    struggles?: string | null;
    privacy_level?: string | null;
    response_style?: 'listen' | 'balanced' | 'direct' | null;
    created_at: string;
    updated_at: string;
}

export interface UserStateResponse {
    mood: string;
    source: string;
    other_text?: string | null;
    tier: string;
    steps: number;
    sleep_hours: number;
    pomo_sessions: number;
    sound_sessions: number;
    reminder_saved: boolean;
    xp: number;
    level: number;
    empathy_points: number;
}

export interface DashboardResponse {
    state: UserStateResponse;
    profile: UserProfile;
    hearts_balance: number;
    xp_to_next_level: number;
    progress_percentages: any | null;
    weekly_summary: any | null;
}

// Default state for brand-new users (e.g. Google OAuth users who skipped onboarding)
const DEFAULT_STATE: UserStateResponse = {
    mood: "Grounded",
    source: "",
    other_text: null,
    tier: "Green",
    steps: 0,
    sleep_hours: 0,
    pomo_sessions: 0,
    sound_sessions: 0,
    reminder_saved: false,
    xp: 0,
    level: 1,
    empathy_points: 0,
};

export async function getUserProfile(): Promise<UserProfile | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Not Logged in");

    // maybeSingle() returns null (not an error) when no row is found.
    // single() throws PGRST116 on 0 rows — which breaks new Google users.
    const { data, error } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    if (error) throw error;
    return data as UserProfile | null;
}

export async function getDashboard(): Promise<DashboardResponse> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Not logged in");

    // Run all queries in parallel (faster)
    const [profileRes, stateRes, heartsRes] = await Promise.all([
        supabase.from("user_profiles").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("user_states").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("hearts_transactions").select("amount").eq("user_id", user.id),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (stateRes.error) throw stateRes.error;

    const heartsBalance = (heartsRes.data ?? []).reduce(
        (sum: number, row: { amount: number }) => sum + row.amount,
        0
    );

    // Fall back to defaults if rows don't exist yet (e.g. new Google OAuth users)
    const state = (stateRes.data ?? DEFAULT_STATE) as UserStateResponse;
    const xpToNextLevel = (state.level * 100) - state.xp;

    const defaultProfile: UserProfile = {
        id: "",
        user_id: user.id,
        name: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };

    return {
        state,
        profile: (profileRes.data ?? defaultProfile) as UserProfile,
        hearts_balance: heartsBalance,
        xp_to_next_level: xpToNextLevel,
        progress_percentages: null,
        weekly_summary: null,
    };
}

export async function updateUserProfile(update: Partial<UserProfile>): Promise<UserProfile> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Not logged in");

    // user_id now has a UNIQUE constraint so onConflict upsert works cleanly.
    const { data, error } = await supabase
        .from("user_profiles")
        .upsert({ user_id: user.id, ...update }, { onConflict: "user_id" })
        .select()
        .single();

    if (error) throw error;
    return data as UserProfile;
}
