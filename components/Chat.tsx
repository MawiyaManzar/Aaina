
import React, { useState, useRef, useEffect } from 'react';
import { Send, AlertCircle, LifeBuoy, MessageCircle, Target, Mic, MicOff } from 'lucide-react';
import { ChatMessage, RiskTier, Mood, StressSource, UserBio, ResponseStyle, RESPONSE_STYLE_OPTIONS } from '../types';
import {
  getMostRecentConversation,
  getConversationMessages,
  sendChatMessage,
  ChatMode,
} from "../services/chatApi";
import aainaImage from '../image.png';

// localStorage key for guest response style preference
const GUEST_STYLE_KEY = 'aaina_response_style';

interface ChatProps {
  tier: RiskTier;
  mood: Mood;
  source: StressSource;
  bio: UserBio;
  onXPGain: (amount: number) => void;
  onNavigateToTools?: () => void;
  isGuest: boolean;
  isAuthenticated: boolean;
  userId?: string | null;
  onUpgradeFromGuest?: () => void;
  initialMode?: ChatMode;
  // Response style: passed from profile for auth users; guests use localStorage
  responseStyle?: ResponseStyle;
  onResponseStyleChange?: (style: ResponseStyle) => void;
}

// Utility function to parse markdown-style bold formatting
const parseBoldText = (text: string): React.ReactNode => {
  const parts: React.ReactNode[] = [];
  const regex = /\*([^*]+)\*/g;
  let lastIndex = 0;
  let match;
  let key = 0;
  let hasMatches = false;

  while ((match = regex.exec(text)) !== null) {
    hasMatches = true;
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    // Add bold text
    parts.push(<strong key={key++}>{match[1]}</strong>);
    lastIndex = regex.lastIndex;
  }
  
  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }
  
  // If no matches found, return original text
  if (!hasMatches) {
    return text;
  }
  
  return parts;
};

const Chat: React.FC<ChatProps> = ({
  tier,
  mood,
  source,
  bio,
  onXPGain,
  onNavigateToTools,
  isGuest,
  isAuthenticated,
  userId,
  onUpgradeFromGuest,
  initialMode = "talk",
  responseStyle: propResponseStyle,
  onResponseStyleChange,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [pendingToolsRedirect, setPendingToolsRedirect] = useState(false);
  const [chatMode, setChatMode] = useState<ChatMode>(initialMode);
  const [modeLocked, setModeLocked] = useState(false); // Lock mode after conversation starts
  const [isRecording, setIsRecording] = useState(false);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [showStylePicker, setShowStylePicker] = useState(false);

  // Response style: auth users use prop (sourced from profile), guests use localStorage
  const getInitialStyle = (): ResponseStyle => {
    if (isGuest || !isAuthenticated) {
      const saved = localStorage.getItem(GUEST_STYLE_KEY);
      if (saved === 'listen' || saved === 'balanced' || saved === 'direct') return saved;
      return 'balanced';
    }
    return propResponseStyle || 'balanced';
  };
  const [localStyle, setLocalStyle] = useState<ResponseStyle>(getInitialStyle);

  // Sync prop → local state when profile loads (authenticated users)
  useEffect(() => {
    if (!isGuest && isAuthenticated && propResponseStyle) {
      setLocalStyle(propResponseStyle);
    }
  }, [propResponseStyle, isGuest, isAuthenticated]);

  const handleStyleChange = (style: ResponseStyle) => {
    setLocalStyle(style);
    setShowStylePicker(false);
    if (isGuest || !isAuthenticated) {
      localStorage.setItem(GUEST_STYLE_KEY, style);
    } else if (onResponseStyleChange) {
      onResponseStyleChange(style);
    }
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const toolsRedirectTimeoutRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const resolveStorageKey = () => {
    if (isGuest || !isAuthenticated) {
      return "aaina_guest_chat_v1";
    }
    if (userId != null) {
      return `aaina_chat_user_${userId}`;
    }
    return null;
  };

  // ── Load chat history on mount ───────────────────────────────────────────────
  // Guest: restore from localStorage. Authenticated: fetch from Supabase.
  useEffect(() => {
    let cancelled = false;

    const initChat = async () => {
      if (!isAuthenticated || isGuest) {
        // ── Guest / unauthenticated path ──────────────────────────────────────
        setConversationId(null);
        const key = resolveStorageKey();
        if (key) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw) as ChatMessage[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                setMessages(parsed);
                return;
              }
            }
          } catch (e) {
            console.error("Failed to load cached chat messages", e);
          }
        }
        // No cache → show greeting
        const greeting =
          chatMode === "plan"
            ? "Hi! Let's make a tiny plan together. What would you like to tackle today?"
            : "Hi, kaise ho aap?";
        setMessages([{ role: "model", content: greeting }]);
        return;
      }

      // ── Authenticated path: load history from Supabase ────────────────────
      try {
        const conv = await getMostRecentConversation();
        if (cancelled) return;

        if (conv) {
          setConversationId(conv.id);
          if (conv.mode) setChatMode(conv.mode as ChatMode);

          const msgs = await getConversationMessages(conv.id);
          if (cancelled) return;

          if (msgs.length > 0) {
            setMessages(
              msgs.map((m) => ({
                role: m.role as "user" | "model",
                content: m.content,
              }))
            );
            setModeLocked(true);
            return;
          }
        }

        // No existing conversation or empty history → show greeting
        const greeting =
          chatMode === "plan"
            ? "Hi! Let's make a tiny plan together. What would you like to tackle today?"
            : "Hi, kaise ho aap?";
        setMessages([{ role: "model", content: greeting }]);
      } catch (err) {
        console.error("Failed to load chat history from Supabase:", err);
        if (cancelled) return;
        setMessages([
          {
            role: "model",
            content: "Hi, kaise ho aap? I'm here for you.",
          },
        ]);
      }
    };

    initChat();

    return () => {
      cancelled = true;
      if (toolsRedirectTimeoutRef.current !== null) {
        clearTimeout(toolsRedirectTimeoutRef.current);
        toolsRedirectTimeoutRef.current = null;
      }
    };
  }, [isAuthenticated, isGuest, userId]);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [messages]);

  // Persist messages to localStorage
  useEffect(() => {
    const key = resolveStorageKey();
    if (!key) return;
    try {
      const toStore = JSON.stringify(messages.slice(-100)); // cap to last 100 messages
      localStorage.setItem(key, toStore);
    } catch (e) {
      console.error("Failed to save chat messages", e);
    }
  }, [messages, isGuest, isAuthenticated, userId]);

  const processModelReplyAndMaybeRedirect = (replyContent: string, newMsgs: ChatMessage[]) => {
    // Edge Function now handles completeness via finishReason detection.
    // All truncated responses are replaced server-side with a safe fallback
    // before reaching here, so no client-side sentence patching is needed.
    const processedReply = replyContent.trim();

    // Check if response suggests navigating to tools
        const toolsKeywords = [
          "wellness tools",
          "tools",
          "pomodoro",
          "sound therapy",
          "small promises",
          "promises",
        ];
        const lowerReply = processedReply.toLowerCase();
        if (
          toolsKeywords.some((keyword) => lowerReply.includes(keyword)) &&
          onNavigateToTools
        ) {
          setPendingToolsRedirect(true);
          if (toolsRedirectTimeoutRef.current !== null) {
            clearTimeout(toolsRedirectTimeoutRef.current);
          }
          toolsRedirectTimeoutRef.current = window.setTimeout(() => {
            if (onNavigateToTools) {
              onNavigateToTools();
            }
            setPendingToolsRedirect(false);
            toolsRedirectTimeoutRef.current = null;
          }, 3000);
        }

    return processedReply;
  };

  const startRecording = async () => {
    if (!isAuthenticated || isGuest) {
      setRecordingError("Voice chat is available when you're signed in.");
      return;
    }

    if (isRecording || isLoading) return;

    try {
      setRecordingError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setRecordingError("Your browser does not support microphone access.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];

        if (chunks.length === 0) {
          return;
        }

        const blob = new Blob(chunks, { type: "audio/webm" });
        const file = new File([blob], `voice-message-${Date.now()}.webm`, {
          type: blob.type || "audio/webm",
        });

        // Stop all tracks
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }

        await handleVoiceSend(file);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Failed to start recording:", err);
      setRecordingError("Could not access microphone. Please check permissions and try again.");
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
    }
  };

  const stopRecording = () => {
    if (!isRecording) return;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    setIsRecording(false);
  };

  // Voice feature is not actively used — shows a friendly message for now
  // Will be wired to an Edge Function when voice is re-enabled
  const handleVoiceSend = async (_audioFile: File) => {
    setMessages([
      ...messages,
      {
        role: "model",
        content:
          "Voice chat is coming soon! For now, please type your message. 😊",
      },
    ]);
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    // Lock mode after first user message
    if (!modeLocked) {
      setModeLocked(true);
    }

    const userMsg: ChatMessage = { role: "user", content: input };
    const newMsgs = [...messages, userMsg];
    setMessages(newMsgs);
    setInput("");
    setIsLoading(true);
    
    // Gain XP for sharing thoughts
    onXPGain(5);

    try {
      // ── Always use Edge Function (handles both auth and guest paths) ────────
      const result = await sendChatMessage({
        content: input,
        tier,
        mood,
        source,
        mode: chatMode,
        bio,
        conversation_id: conversationId,
        // Pass client-side history for guest context (authenticated uses DB history)
        history:
          !isAuthenticated || isGuest
            ? messages.map((m) => ({ role: m.role, content: m.content }))
            : undefined,
        response_style: localStyle,
      });

      // Update conversationId if Edge Function created a new conversation
      if (result.conversation_id && !conversationId) {
        setConversationId(result.conversation_id);
      }

      const processedReply = processModelReplyAndMaybeRedirect(
        result.ai_response,
        newMsgs
      );
      setMessages([...newMsgs, { role: "model", content: processedReply }]);
    } catch (error: any) {
      console.error("Chat Error:", error);
      
      // Detect user's language from last message for error message
      const lastUserMsg =
        newMsgs.filter((m) => m.role === "user").slice(-1)[0]?.content || "";
      const userIsHinglish =
        /[\u0900-\u097F]/.test(lastUserMsg) ||
        /\b(kaise|ho|aap|tum|main|hai|hain|nahi|koi|sab|theek|bilkul|aur|lekin|ya|phir|chahiye|chahte|karte|kar|sakte|rahe|rahi|yahan|aaram|se|baat|sun|samajh|sakti)\b/i.test(
          lastUserMsg
        );
      
      // Provide user-friendly error message based on error type and user's language
      let errorMessage = userIsHinglish 
        ? "Sorry, connection issue ho raha hai. Lekin main yahan hoon, aaram se baat karte hain."
        : "Sorry, having a connection issue. But I'm here, let's talk.";
      
      const status = error?.response?.status;
      const message: string = error?.message || "";

      if (status === 401) {
        errorMessage = userIsHinglish
          ? "Aapka session expire ho gaya hai. Kripya dobara login karein."
          : "Your session has expired. Please log in again.";
      } else if (
        message.includes("API_KEY") ||
        message.toLowerCase().includes("api key")
      ) {
        errorMessage = userIsHinglish
          ? "API key setup nahi hua hai. Please check your .env file and restart the server."
          : "API key isn't set up. Please check your .env file and restart the server.";
      } else if (
        message.toLowerCase().includes("quota") ||
        message.toLowerCase().includes("rate limit")
      ) {
        errorMessage =
          "API limit ho gaya hai. Thoda wait karo, phir try karo.";
      } else if (
        message.toLowerCase().includes("network") ||
        message.toLowerCase().includes("fetch")
      ) {
        errorMessage = "Internet connection check karo. Phir se try karo.";
      }
      
      setMessages([...newMsgs, { role: "model", content: errorMessage }]);
    } finally {
      setIsLoading(false);
    }
  };

  const openCrisisResources = () => {
    window.open('https://www.crisistextline.org/', '_blank');
  };

  return (
    <div className="flex flex-col h-[60vh] md:h-[550px] w-full max-w-2xl mx-auto glass rounded-[32px] overflow-hidden shadow-2xl relative">
      {/* Header */}
      <div className="p-4 border-b flex items-center justify-between bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 md:w-12 md:h-12 rounded-full overflow-hidden flex items-center justify-center ring-2 ring-teal-100">
            <img src={aainaImage} alt="Aaina" className="w-full h-full object-cover" />
          </div>
          <div className="flex flex-col">
            <h2 className="font-semibold text-slate-700 text-sm md:text-base">
              {chatMode === "plan" ? "Let's make a tiny plan" : "Talk – I'm here to listen"}
            </h2>
            {/* Mode selector - only show when not locked */}
            {!modeLocked && (
              <div className="flex items-center gap-1 mt-0.5">
                <button
                  onClick={() => setChatMode("talk")}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                    chatMode === "talk"
                      ? "bg-teal-100 text-teal-700 border border-teal-300"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  }`}
                >
                  <MessageCircle size={10} />
                  Talk
                </button>
                <button
                  onClick={() => setChatMode("plan")}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                    chatMode === "plan"
                      ? "bg-amber-100 text-amber-700 border border-amber-300"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  }`}
                >
                  <Target size={10} />
                  Plan
                </button>
              </div>
            )}
            {/* Mode indicator when locked */}
            {modeLocked && (
              <span className={`text-[10px] font-medium ${
                chatMode === "plan" ? "text-amber-600" : "text-teal-600"
              }`}>
                {chatMode === "plan" ? "📋 Plan mode" : "💬 Talk mode"}
              </span>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Response Style quick picker */}
          <div className="relative">
            <button
              onClick={() => setShowStylePicker((v) => !v)}
              title="Change response style"
              className="flex items-center gap-1 px-2 py-1 rounded-full border border-slate-200 bg-white text-[10px] text-slate-500 hover:bg-slate-50 transition-all"
            >
              <span>{RESPONSE_STYLE_OPTIONS.find((o) => o.value === localStyle)?.emoji ?? '⚖️'}</span>
              <span className="hidden sm:inline font-medium">
                {RESPONSE_STYLE_OPTIONS.find((o) => o.value === localStyle)?.label ?? 'Guide Me'}
              </span>
            </button>
            {showStylePicker && (
              <div className="absolute right-0 top-8 z-50 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl p-2 flex flex-col gap-1">
                <p className="text-[9px] text-slate-400 uppercase tracking-wide px-2 pt-1 pb-0.5 font-semibold">
                  How should Aaina respond?
                </p>
                {RESPONSE_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleStyleChange(opt.value)}
                    className={`flex items-start gap-2 px-3 py-2 rounded-xl text-left transition-all ${
                      localStyle === opt.value
                        ? 'bg-teal-50 border border-teal-200'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <span className="text-base mt-0.5">{opt.emoji}</span>
                    <div>
                      <p className={`text-[11px] font-semibold ${localStyle === opt.value ? 'text-teal-700' : 'text-slate-700'}`}>
                        {opt.label}
                      </p>
                      <p className="text-[10px] text-slate-400 leading-tight">{opt.description}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button 
            onClick={openCrisisResources}
            className={`flex items-center gap-1.5 text-[10px] font-bold px-3 py-1.5 rounded-full border transition-all shadow-sm ${
              tier === RiskTier.RED 
              ? 'bg-red-600 text-white border-red-700 hover:bg-red-700 scale-105' 
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tier === RiskTier.RED ? <AlertCircle size={14} /> : <LifeBuoy size={14} />}
            <span className="hidden xs:inline">{tier === RiskTier.RED ? 'GET URGENT HELP' : 'Resources'}</span>
            <span className="xs:hidden">{tier === RiskTier.RED ? 'SOS' : 'Help'}</span>
          </button>
        </div>
      </div>

      {/* Guest mode banner */}
      {isGuest && onUpgradeFromGuest && (
        <div className="px-4 py-2 bg-sky-50 border-b border-sky-100 text-sky-800 text-[11px] flex items-center justify-between gap-2">
          <span>
            You&apos;re in <span className="font-semibold">guest mode</span>. Your chat isn&apos;t saved.{" "}
            <span className="hidden sm:inline">Sign in to save your journey and sync across devices.</span>
          </span>
          <button
            onClick={onUpgradeFromGuest}
            className="px-2 py-1 rounded-full bg-sky-600 text-white font-semibold text-[11px] hover:bg-sky-700"
          >
            Sign in / Create account
          </button>
        </div>
      )}

      {/* Pending tools redirect notice */}
      {pendingToolsRedirect && (
        <div className="px-4 pt-2 bg-amber-50 border-b border-amber-100 text-amber-800 text-[11px] flex items-center justify-between gap-2">
          <span>
            Aaina thinks some <span className="font-semibold">Wellness Tools</span> might help. Routing you there in <span className="font-semibold">3 seconds</span>...
          </span>
          <button
            onClick={() => {
              if (toolsRedirectTimeoutRef.current !== null) {
                clearTimeout(toolsRedirectTimeoutRef.current);
                toolsRedirectTimeoutRef.current = null;
              }
              setPendingToolsRedirect(false);
            }}
            className="px-2 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold"
          >
            Stay here
          </button>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/30">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[90%] md:max-w-[85%] px-4 py-3 rounded-[20px] ${
              m.role === 'user' 
                ? 'bg-teal-500 text-white rounded-br-none shadow-md' 
                : 'bg-white border text-slate-700 rounded-bl-none shadow-sm'
            }`}>
              <p className="text-xs md:text-sm leading-relaxed whitespace-pre-wrap">
                {parseBoldText(m.content)}
              </p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border px-4 py-3 rounded-[20px] rounded-bl-none shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">typing</span>
                <div className="flex gap-1">
                  <div className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 bg-white border-t flex flex-col gap-1 sticky bottom-0">
        {recordingError && (
          <p className="text-[10px] text-rose-500 px-1">{recordingError}</p>
        )}
        <div className="flex gap-2 items-center">
        <button
          type="button"
          onClick={() => {
            // Clear chat messages and reset to initial greeting based on mode
            // Also unlock mode so user can switch
            setModeLocked(false);
            
            const talkGreeting = "Hii, How can I help you? Are you concerned about anything?";
            const planGreeting = "Hi! Let's make a tiny plan together. What would you like to tackle today?";
            const greeting = chatMode === "plan" ? planGreeting : talkGreeting;
            
            if (isAuthenticated && !isGuest && conversationId) {
              // Authenticated: clear local view; server history in DB still exists
              setMessages([
                {
                  role: "model",
                  content:
                    "We can start fresh from here. " +
                    (chatMode === "plan"
                      ? "What would you like to plan?"
                      : "What would you like to talk about?"),
                },
              ]);
            } else {
              setMessages([{ role: "model", content: greeting }]);
            }
          }}
          className="px-3 py-2 rounded-full border border-slate-200 text-[11px] text-slate-500 hover:bg-slate-50 shrink-0"
        >
          Clear chat
        </button>

        <button
          type="button"
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isLoading}
          className={`px-3 py-2 rounded-full border text-[11px] font-medium flex items-center gap-1 shrink-0 transition-all ${
            isRecording
              ? "bg-rose-100 border-rose-300 text-rose-700"
              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          {isRecording ? <MicOff size={14} /> : <Mic size={14} />}
          <span>{isRecording ? "Stop" : "Voice"}</span>
        </button>

        <input 
          type="text" 
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Share your thoughts..."
          className="flex-1 bg-slate-50 px-5 py-2.5 rounded-full border border-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-400 transition-all text-xs md:text-sm text-slate-900 placeholder:text-slate-400"
        />
        <button 
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
          className="p-3 bg-teal-500 text-white rounded-full hover:bg-teal-600 disabled:opacity-30 transition-all shadow-md active:scale-90 shrink-0"
        >
          <Send size={18} />
        </button>
        </div>
      </div>
    </div>
  );
};

export default Chat;
