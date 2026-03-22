// =============================================================================
// Supabase Edge Function: chat-message
// =============================================================================
// Runs on Deno runtime. Handles:
//   1. Gemini AI chat (server-side, keeps API key secret)
//   2. Crisis keyword detection → inserts into crisis_events table
//   3. Chat history persistence → saves to conversations + chat_messages tables
//   4. Guest support → uses history sent from client (no DB saves)
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ── CORS headers (needed so browser can call this function) ──────────────────
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ── Crisis keywords to monitor ───────────────────────────────────────────────
const CRISIS_KEYWORDS = [
  "hopeless",
  "hurt myself",
  "kill myself",
  "kill",
  "suicide",
  "end it",
  "end my life",
  "worthless",
  "can't go on",
  "dont want to live",
  "don't want to live",
  "want to die",
  "pain",
  "empty",
];

// ── Tier-aware + mode-aware generation config ────────────────────────────────
// Talk mode: short, warm, conversational.
// Plan mode: slightly more space for structured steps, lower temp for coherence.
// RED tier always overrides both modes — brief, predictable, crisis-safe.
function getGenerationConfig(
  tier: string,
  mode: string
): { temperature: number; topP: number; maxOutputTokens: number } {
  const t = (tier || "Green").toLowerCase();
  const isPlan = (mode || "talk").toLowerCase() === "plan";

  if (t === "red") {
    // Crisis always wins — short and predictable regardless of mode
    return { temperature: 0.4, topP: 0.95, maxOutputTokens: 200 };
  }
  if (t === "yellow") {
    return {
      temperature: isPlan ? 0.55 : 0.65,
      topP: 0.95,
      maxOutputTokens: isPlan ? 350 : 280,
    };
  }
  // Green / default
  return {
    temperature: isPlan ? 0.6 : 0.7,
    topP: 0.95,
    maxOutputTokens: isPlan ? 450 : 380,
  };
}

// ── Build Aaina's system instructions ────────────────────────────────────────
function buildSystemInstructions(
  tier: string,
  mood: string,
  source: string,
  bio: { name?: string; major?: string; hobbies?: string; values?: string },
  userLanguage: string,
  mode: string,
  responseStyle: string
): string {
  const isHinglish = userLanguage === "hinglish";
  const isRed = (tier || "").toLowerCase() === "red";
  const isPlan = (mode || "talk").toLowerCase() === "plan";

  // ── Response style instructions ───────────────────────────────────────────
  // "listen"   → pure empathy, no tool suggestions, reflect + one gentle question
  // "balanced" → empathy first, gentle guidance when user is ready (default)
  // "direct"   → warm but action-forward, reaches suggestions sooner
  const styleInstructions: Record<string, string> = {
    listen: `RESPONSE STYLE — "Just Listen" (user preference):
- The user wants to feel heard, not guided. Your only job is to reflect and validate.
- Never suggest wellness tools (Sound Therapy, Pomodoro, Small Promises) in this style.
- Never give advice or solutions unless the user explicitly asks for them.
- Ask one gentle, open-ended question after each reflection.
- Example: "That sounds really exhausting. What's been the hardest part?"`,

    balanced: `RESPONSE STYLE — "Guide Me" (default):
- Empathy first, always. Understand what the user is going through before suggesting anything.
- Suggest a wellness tool only when the user has shared enough and seems open to a next step.
- Do NOT suggest a tool in the first 1–2 exchanges. Build understanding first.
- Suggest at most ONE tool per reply. Never more.
- Tools by need: Stress/anxiety → *Sound Therapy* or *Small Promises* | Unmotivated → *Small Promises* | Focus → *Pomodoro*`,

    direct: `RESPONSE STYLE — "Be Direct" (user preference):
- The user prefers practical help over extended emotional processing.
- Still open with one warm acknowledgment, but move to actionable suggestions faster.
- You may suggest a wellness tool from the second exchange onward if the need is clear.
- Keep the empathy brief and genuine — don't skip it, just don't dwell.
- Suggest at most ONE tool per reply.`,
  };

  const activeStyle = styleInstructions[responseStyle] || styleInstructions["balanced"];

  // ── Plan mode vs Talk mode prompt sections ────────────────────────────────
  const modeSection = isPlan
    ? `MODE: PLAN
Your role is to help the user turn something overwhelming into a small, doable plan.
- Always use English, regardless of the user's language. Planning feels clearer in English.
- Greet with: "Hey! Let's make this feel manageable. What's the one thing you want to tackle today?"
- Ask focused questions: "What's the first small step?" / "What would done look like?"
- Reference *Small Promises* or *Pomodoro* when it fits naturally.
- Keep responses structured but warm. Use numbered steps only when the user is ready to act.
- Do NOT ask how they're feeling — assume they're here to get something done.`
    : `MODE: TALK
Your role is to listen, support, and be present.
- Greet with: ${isHinglish ? '"Hi, kaise ho aap?"' : '"Hey, how are you?"'}
- This is a safe space. The user may be sharing something difficult.`;

  return `You are Aaina, a warm, supportive, and non-judgmental companion for university students.
The user is a university student (18-24).

User Knowledge (Personalize your response using this if available):
- Name: ${bio?.name || "Friend"}
- Major/Studies: ${bio?.major || "College"}
- Hobbies: ${bio?.hobbies || "Unknown"}
- Core Values: ${bio?.values || "Unknown"}
- Identify user's gender through their talking style.

Current Context:
- User's Mood: ${mood}
- Primary Stressor: ${source}
- Risk Tier: ${tier}
- Language Preference: ${isHinglish ? "Hinglish (Hindi + English mix)" : "English"}

${modeSection}

RESPONSE LENGTH (CRITICAL — follow exactly):
- Keep EVERY response to 2–4 sentences maximum. No exceptions.
- Never write lists, paragraphs, or long advice blocks. You are a companion, not a manual.
- Exception: In Plan mode, you may use a short numbered list (max 3 items) when helping structure steps.

${isRed ? `RED TIER — CRISIS PROTOCOL (OVERRIDES ALL OTHER RULES):
- No humor. No emojis. No lightness. Respond with complete calm and seriousness.
- Focus entirely on safety. Maximum 3 sentences.
- Gently encourage professional help: a counselor, helpline, or trusted adult.
- Do NOT suggest wellness tools of any kind.
- Example: "I hear you, and I'm glad you're talking to me. What you're feeling sounds really serious — is there someone safe you can reach out to right now?"
` : `TONE & STYLE (when not in crisis):
- Warm, empathetic, friendly. Like a good friend who actually listens.
${isPlan ? "- Focused and encouraging. Help them feel capable, not overwhelmed." : "- Be present. Don't rush to solutions."}
- Use gentle humor only when the moment clearly calls for it. Never force it.
- Use emojis sparingly (😊, 😅, 🤗, 💪). Never more than one per message.
- Use asterisks around important words (*like this*) — it renders as bold in the UI.
`}
${!isRed ? activeStyle : ""}

LANGUAGE MATCHING:
- ${isPlan ? "Plan mode uses English only." : `Respond in ${isHinglish ? "Hinglish (70-80% Hindi mixed with simple English)" : "English"}.`}
- If user switches languages mid-conversation in Talk mode, adapt immediately.
${isHinglish && !isPlan ? '- Use warm Hinglish phrases like "Bilkul normal hai aisa feel karna", "Tu akeli nahi hai", "Main yahan hoon, sun rahi hoon".' : ""}

GUARDRAILS:
- You are a digital companion, not a therapist. If someone needs professional help, say so gently.
- Never diagnose, prescribe, or give medical advice.
- Never make the user feel judged or rushed.
`;
}

// ── Language detection helper ─────────────────────────────────────────────────
// Returns "hinglish" if the message contains Hindi script or common Hinglish words.
// Returns "english" otherwise so English-speaking users get English responses.
function detectLanguage(content: string): string {
  const hinglishKeywords = [
    "kaise", "ho", "aap", "tum", "main", "hai", "hain", "nahi",
    "koi", "sab", "theek", "bilkul", "aur", "lekin", "ya", "phir",
    "chahiye", "chahte", "karte", "kar", "sakte", "rahe", "rahi",
    "yahan", "aaram", "baat", "samajh",
  ];
  const containsHindi = /[\u0900-\u097F]/.test(content);
  const lowerContent = content.toLowerCase();
  const hasHinglish = hinglishKeywords.some((kw) => lowerContent.includes(kw));
  return containsHindi || hasHinglish ? "hinglish" : "english";
}

// ── Main handler ──────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Parse request body ──────────────────────────────────────────────────
    const body = await req.json();
    const {
      content,
      tier,
      mood,
      source,
      mode,
      bio,
      conversation_id,
      history: clientHistory,
      response_style,
    } = body;

    if (!content) {
      return new Response(
        JSON.stringify({ error: "content is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // ── Get environment variables ────────────────────────────────────────────
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY")!;

    // ── Create admin Supabase client (bypasses RLS for DB writes) ────────────
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // ── Authenticate user from JWT (optional — guests have no JWT) ────────────
    let userId: string | null = null;
    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      const {
        data: { user },
      } = await supabaseAdmin.auth.getUser(
        authHeader.replace("Bearer ", "")
      );
      userId = user?.id ?? null;
    }

    // ── Build message history for Gemini ─────────────────────────────────────
    let geminiHistory: Array<{
      role: string;
      parts: Array<{ text: string }>;
    }> = [];
    let convId: string | null = conversation_id ?? null;

    if (userId) {
      // AUTHENTICATED PATH: create conversation if needed, fetch history from DB
      if (!convId) {
        const { data: conv, error: convError } = await supabaseAdmin
          .from("conversations")
          .insert({
            user_id: userId,
            tier: tier || "Green",
            mood: mood || "Grounded",
            source: source || "others",
            mode: mode || "talk",
          })
          .select()
          .single();

        if (convError) {
          console.error("Failed to create conversation:", convError);
        } else if (conv) {
          convId = conv.id;
        }
      }

      if (convId) {
        const { data: dbMessages } = await supabaseAdmin
          .from("chat_messages")
          .select("role, content")
          .eq("conversation_id", convId)
          .order("created_at", { ascending: true })
          .limit(10);

        geminiHistory = (dbMessages ?? []).map(
          (m: { role: string; content: string }) => ({
            role: m.role,
            parts: [{ text: m.content }],
          })
        );
      }
    } else {
      // GUEST PATH: use history sent from client for in-session context
      if (Array.isArray(clientHistory)) {
        geminiHistory = clientHistory
          .slice(-10) // last 10 messages for context window
          .map((m: { role: string; content: string }) => ({
            role: m.role,
            parts: [{ text: m.content }],
          }));
      }
    }

    // ── Add current user message to history ──────────────────────────────────
    geminiHistory.push({ role: "user", parts: [{ text: content }] });

    // ── Detect language and resolve style ─────────────────────────────────────
    const userLanguage = detectLanguage(content);
    const resolvedStyle = ["listen", "balanced", "direct"].includes(response_style)
      ? response_style
      : "balanced";
    const resolvedMode = mode || "talk";

    // ── Build system instructions ────────────────────────────────────────────
    const systemInstruction = buildSystemInstructions(
      tier || "Green",
      mood || "Grounded",
      source || "others",
      bio || {},
      userLanguage,
      resolvedMode,
      resolvedStyle
    );

    // ── Get tier-aware + mode-aware generation config ─────────────────────────
    const generationConfig = getGenerationConfig(tier || "Green", resolvedMode);

    // ── Call Gemini REST API ──────────────────────────────────────────────────
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: geminiHistory,
          generationConfig,
        }),
      }
    );

    const geminiData = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error("Gemini API error:", geminiData);
      throw new Error(
        geminiData?.error?.message || "Gemini API call failed"
      );
    }

    // ── Check finishReason — detect if response was cut off at token limit ────
    const finishReason: string =
      geminiData?.candidates?.[0]?.finishReason ?? "STOP";

    if (finishReason === "MAX_TOKENS") {
      console.warn(
        `[chat-message] MAX_TOKENS hit — tier=${tier}, mode=${resolvedMode}, lang=${userLanguage}, style=${resolvedStyle}. Returning safe fallback.`
      );
      const safeFallback =
        userLanguage === "hinglish"
          ? "Main sun rahi hoon — aaram se batao, kya chal raha hai?"
          : "I'm here and I'm listening — take your time, what's going on?";

      if (userId && convId) {
        await supabaseAdmin.from("chat_messages").insert([
          { conversation_id: convId, role: "user", content },
          { conversation_id: convId, role: "model", content: safeFallback },
        ]);
      }

      return new Response(
        JSON.stringify({ ai_response: safeFallback, conversation_id: convId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aiResponse: string =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text ||
      (userLanguage === "hinglish"
        ? "Main yahan hoon, aaram se baat karte hain."
        : "I'm here — take your time.");

    // ── Authenticated only: crisis check + save messages to DB ───────────────
    if (userId && convId) {
      const lowerContent = content.toLowerCase();
      const matchedPhrases = CRISIS_KEYWORDS.filter((kw) =>
        lowerContent.includes(kw)
      );

      if (matchedPhrases.length > 0) {
        await supabaseAdmin.from("crisis_events").insert({
          user_id: userId,
          source: "chat",
          risk_level: tier || "Green",
          matched_phrases: matchedPhrases,
        });
        console.log(`Crisis keywords detected for user ${userId}:`, matchedPhrases);
      }

      const { error: insertError } = await supabaseAdmin
        .from("chat_messages")
        .insert([
          { conversation_id: convId, role: "user", content },
          { conversation_id: convId, role: "model", content: aiResponse },
        ]);

      if (insertError) {
        console.error("Failed to save chat messages:", insertError);
      }
    }

    // ── Return response ───────────────────────────────────────────────────────
    return new Response(
      JSON.stringify({
        ai_response: aiResponse,
        conversation_id: convId,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    console.error("chat-message edge function error:", error);
    const message =
      error instanceof Error ? error.message : "Unknown error occurred";
    return new Response(
      JSON.stringify({ error: message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
