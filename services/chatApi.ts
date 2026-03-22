import { supabase } from "../lib/supabaseClient";

export type ChatMode = "talk" | "plan";

export interface ChatConversation {
  id: string;           // UUID (was number in old FastAPI backend)
  user_id: string;
  tier: string;
  mood: string;
  source: string;
  mode: ChatMode;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageDTO {
  id: string;           // UUID
  conversation_id: string;
  role: "user" | "model";
  content: string;
  created_at: string;
}

// ── Get the most recent conversation for the logged-in user ──────────────────
// Used on Chat init to reload existing history from Supabase.
export async function getMostRecentConversation(): Promise<ChatConversation | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("conversations")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle(); // returns null (not an error) when no rows found

  if (error) throw error;
  return data as ChatConversation | null;
}

// ── Get all messages for a given conversation ─────────────────────────────────
// Used on Chat init to restore message history.
export async function getConversationMessages(
  conversationId: string
): Promise<ChatMessageDTO[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return (data ?? []) as ChatMessageDTO[];
}

// ── Send a message via the chat-message Edge Function ─────────────────────────
// This is the ONLY way messages are sent — both for authenticated users AND guests.
// The Edge Function handles:
//   • Calling Gemini AI (API key is secret, never in the browser)
//   • Creating/finding the conversation row in DB (authenticated only)
//   • Crisis keyword detection → crisis_events table (authenticated only)
//   • Saving user + AI messages to DB (authenticated only)
//   • Guest mode: uses history[] passed from client for in-session context
export async function sendChatMessage(params: {
  content: string;
  tier: string;
  mood: string;
  source: string;
  mode?: string;
  bio: object;
  conversation_id?: string | null;
  history?: Array<{ role: string; content: string }>; // guest context
  response_style?: 'listen' | 'balanced' | 'direct'; // user's preferred response style
}): Promise<{ ai_response: string; conversation_id: string | null }> {
  const { data, error } = await supabase.functions.invoke("chat-message", {
    body: params,
  });

  if (error) throw error;
  return data as { ai_response: string; conversation_id: string | null };
}
