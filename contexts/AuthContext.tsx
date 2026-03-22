import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import type { User } from "@supabase/supabase-js";

// Supabase User.id is a UUID string (not a number)
type AuthUser = { id: string; email: string };

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
};

// Exported so hooks/useAuth.ts can consume it without importing useAuth here
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Map a Supabase User object to our slim AuthUser shape */
const toAuthUser = (u: User): AuthUser => ({
  id: u.id,
  email: u.email ?? "",
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 1. Restore session from persisted storage (cookies / localStorage)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ? toAuthUser(session.user) : null);
      setLoading(false);
    });

    // 2. Subscribe to all future auth state changes (login, logout, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ? toAuthUser(session.user) : null);

      // For Google OAuth sign-ins: upsert user_profiles and user_states so
      // that the first sign-in creates the rows and repeat sign-ins are safe.
      // ignoreDuplicates: true → on repeat logins, existing data is left
      // untouched (user's custom name/picture edits are preserved).
      if (event === "SIGNED_IN" && session?.user) {
        const u = session.user;
        const provider = u.app_metadata?.provider;
        if (provider === "google") {
          const meta = u.user_metadata ?? {};
          const name: string | null = meta.full_name || meta.name || null;
          const picture: string | null = meta.avatar_url || meta.picture || null;

          // Upsert user_profiles with Google name + picture
          supabase
            .from("user_profiles")
            .upsert(
              {
                user_id: u.id,
                ...(name && { name }),
                ...(picture && { profile_picture: picture }),
              },
              { onConflict: "user_id", ignoreDuplicates: true }
            )
            .then(({ error }) => {
              if (error) console.error("Failed to upsert Google profile:", error);
            });

          // Upsert user_states with sensible defaults.
          // Google users skip onboarding so user_states would never exist.
          // Only send the 4 columns that are guaranteed to exist in the table.
          // All other columns (steps, xp, level, etc.) use their DB defaults.
          supabase
            .from("user_states")
            .upsert(
              { user_id: u.id, mood: "Grounded", tier: "Green", source: null },
              { onConflict: "user_id", ignoreDuplicates: true }
            )
            .then(({ error }) => {
              if (error) console.error("Failed to upsert Google user_states:", error);
            });
        }
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error; // AuthScreen catches this; error.message is human-readable
  };

  const register = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;

    // Create the initial user_profiles row immediately after signup.
    // Without this, the onboarding flow's PATCH calls fail with PGRST116
    // because there is no row to update yet.
    if (data.user) {
      await supabase
        .from("user_profiles")
        .upsert({ user_id: data.user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    }

    // Note: Supabase sends a confirmation email by default.
    // If you want instant access without email confirmation, disable it in:
    // Supabase Dashboard → Authentication → Providers → Email → Confirm email: OFF
  };

  /** Opens a Google OAuth popup/redirect. After Google auth, the browser
   *  is redirected back to the app and onAuthStateChange fires automatically. */
  const loginWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
    // Browser redirects to Google — no further code runs in this function.
  };

  const logout = async () => {
    await supabase.auth.signOut();
    // onAuthStateChange will clear user state automatically
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// useAuth is exported from a separate file (hooks/useAuth.ts) to satisfy
// Vite Fast Refresh — a file must export only components OR only non-components.
// Re-exported here for backwards compatibility so existing imports don't break.
export { useAuth } from "../hooks/useAuth";
