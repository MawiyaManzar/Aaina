
import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { Mood, StressSource, RiskTier, UserState, UserBio, SmallPromise, ResponseStyle, RESPONSE_STYLE_OPTIONS } from './types';
import { CRISIS_KEYWORDS } from './constants';
import { getAainaResponse, getJoke } from './services/gemini';
import DynamicOrb from './components/DynamicOrb';
import Chat from './components/Chat';
import aainaImage from './image.png';
import { useAuth } from "./contexts/AuthContext";
import { api } from './services/apiClient';
import { getDashboard, getUserProfile, updateUserProfile } from "./services/userApi";
import { postFirstCheckin, updateUserState, UserStateUpdatePayload } from "./services/onboardingApi";
import { 
  Heart, 
  Activity, 
  MessageCircle, 
  Users, 
  BookOpen, 
  PenTool, 
  ChevronRight, 
  LayoutDashboard, 
  BrainCircuit, 
  Star,
  User,
  Laugh,
  X,
  Sparkles,
  MessageSquareQuote
} from 'lucide-react';

// Lazy-loaded tabs/tools to reduce initial bundle size (especially recharts-heavy Dashboard).
const Dashboard = React.lazy(() => import('./components/Dashboard'));
const KnowledgeCenter = React.lazy(() => import('./components/KnowledgeCenter'));
const PeerClusters = React.lazy(() => import('./components/PeerClusters'));
const SmallPromises = React.lazy(() => import('./components/SmallPromises'));
const Pomodoro = React.lazy(() => import('./components/Pomodoro'));
const SoundTherapy = React.lazy(() => import('./components/SoundTherapy'));
const DailyReminder = React.lazy(() => import('./components/DailyReminder'));
const Tutorial = React.lazy(() => import('./components/Tutorial'));
const AuthScreen = React.lazy(() => import('./components/AuthScreen'));

const LazyFallback: React.FC = () => (
  <div className="glass p-6 md:p-8 rounded-[24px] md:rounded-[32px] border border-slate-50 text-slate-500 text-xs md:text-sm font-medium">
    Loading…
  </div>
);

const DEFAULT_PROMISES: SmallPromise[] = [
  { id: '1', text: "Drink a glass of water", completed: false },
  { id: '2', text: "Walk for 5 minutes", completed: false },
  { id: '3', text: "Enjoy a cup of coffee", completed: false },
];

// Small Promises storage helpers
const getPromisesStorageKey = (userId?: string | null, isGuest?: boolean): string => {
  if (isGuest || !userId) {
    return 'aaina_small_promises_guest_v1';
  }
  return `aaina_small_promises_user_${userId}`;
};

const loadStoredPromises = (userId?: string | null, isGuest?: boolean): SmallPromise[] | null => {
  try {
    const key = getPromisesStorageKey(userId, isGuest);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    // Basic shape check
    return parsed
      .filter(p => p && typeof p.id === 'string' && typeof p.text === 'string')
      .map(p => ({
        id: p.id,
        text: p.text,
        completed: !!p.completed,
      })) as SmallPromise[];
  } catch {
    return null;
  }
};

const savePromises = (promises: SmallPromise[], userId?: string | null, isGuest?: boolean) => {
  try {
    const key = getPromisesStorageKey(userId, isGuest);
    localStorage.setItem(key, JSON.stringify(promises));
  } catch {
    // Ignore storage errors
  }
};

const App: React.FC = () => {
  const [step, setStep] = useState<'entry' | 'onboarding' | 'triage' | 'feeling' | 'naming' | 'tutorial' | 'auth' | 'main'>('entry');
  const { user, loading, logout } = useAuth();
  const [isGuest, setIsGuest] = useState(false);
  const [hasLoadedName, setHasLoadedName] = useState(false);
  const [userState, setUserState] = useState<UserState>({
    mood: Mood.CALM,
    source: StressSource.OTHERS,
    tier: RiskTier.GREEN,
    steps: 4210,
    sleepHours: 6,
    pomoSessions: 0,
    soundSessions: 0,
    reminderSaved: false,
    xp: 0,
    level: 1,
    empathyPoints: 0,
    bio: {
      name: '',
      major: '',
      hobbies: '',
      values: '',
      dailyReminder: '',
      futureVision: ''
    },
    promises: DEFAULT_PROMISES
  });
  const [activeTab, setActiveTab] = useState<'chat' | 'dashboard' | 'social' | 'tools' | 'knowledge'>('chat');
  const [joke, setJoke] = useState<string | null>(null);
  const [isJokeLoading, setIsJokeLoading] = useState(false);
  const [detailedFeelingText, setDetailedFeelingText] = useState('');
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>('balanced');

  // Hydrate small promises from localStorage once auth/guest state is known
  useEffect(() => {
    // Wait until we know whether user is guest or authenticated
    if (loading) return;
    const stored = loadStoredPromises(user?.id ?? null, isGuest);
    if (stored && stored.length > 0) {
      setUserState(prev => ({
        ...prev,
        promises: stored,
      }));
    }
  }, [loading, user, isGuest]);

  // Load guest mode flag on mount
  useEffect(() => {
    const guestFlag = localStorage.getItem('is_guest');
    if (guestFlag === 'true') {
      setIsGuest(true);
    }
  }, []);

  // Load name from localStorage for guests
  useEffect(() => {
    if (isGuest || !user) {
      const guestName = localStorage.getItem('aaina_guest_name');
      if (guestName) {
        setUserState(prev => ({
          ...prev,
          bio: { ...prev.bio, name: guestName }
        }));
        setHasLoadedName(true);
      } else {
        setHasLoadedName(true); // Mark as loaded even if no name
      }
    }
  }, [isGuest, user]);

  // Load name + response_style from Supabase for authenticated users
  useEffect(() => {
    if (user && !isGuest && !hasLoadedName) {
      const loadUserProfile = async () => {
        try {
          const profile = await getUserProfile();
          if (profile?.name) {
            setUserState(prev => ({
              ...prev,
              bio: { ...prev.bio, name: profile.name! }
            }));
          }
          if (profile?.response_style === 'listen' || profile?.response_style === 'balanced' || profile?.response_style === 'direct') {
            setResponseStyle(profile.response_style);
          }
          setHasLoadedName(true);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setHasLoadedName(true); // Mark as loaded even on error
        }
      };
      loadUserProfile();
    }
  }, [user, isGuest, hasLoadedName]);

  // Sync triage data to backend after authentication
  const syncTriageDataToBackend = useCallback(async () => {
    if (!user || isGuest) return; // Only sync if authenticated (not guest)
    
    try {
      // Update user profile with name if available (do this first)
      if (userState.bio.name) {
        await api.put('/api/users/me/profile', {
          name: userState.bio.name,
        });
      }
      
      // Send triage data as first check-in (only if we have triage data)
      if (userState.mood && userState.source) {
        // Map frontend enums to backend string values
        const moodValue =
          userState.mood === Mood.SAD ? "Heavy" :
          userState.mood === Mood.ANXIOUS ? "Pulse" :
          "Grounded";

        const tierValue =
          userState.tier === RiskTier.RED ? "Red" :
          userState.tier === RiskTier.YELLOW ? "Yellow" :
          "Green";

        const sourceValue =
          userState.source === StressSource.FAMILY ? "Family" :
          userState.source === StressSource.RELATIONSHIP ? "Relationship" :
          userState.source === StressSource.ACADEMICS ? "Career/Academics" :
          "Others";

        await postFirstCheckin({
          mood: moodValue,
          risk_tier: tierValue,
          stress_source: sourceValue,
        });

        // Build safe payload for user state update
        const statePayload: UserStateUpdatePayload = {
          mood: moodValue,
          risk_tier: tierValue,
        };

        if (sourceValue !== "Others") {
          statePayload.stress_source = sourceValue;
        } else if (userState.otherText && userState.otherText.trim()) {
          statePayload.stress_source = sourceValue;
          statePayload.other_text = userState.otherText.trim();
        }

        await updateUserState(statePayload);
      }
    } catch (err) {
      console.error('Failed to sync triage data to backend:', err);
      // Don't block user from proceeding if sync fails
    }
  }, [user, isGuest, userState]);

  // Hydrate dashboard/userState from backend
  const hydrateFromDashboard = useCallback(async () => {
    if (!user || isGuest) return;
    try {
      const dashboard = await getDashboard();
      const s = dashboard.state;
      const p = dashboard.profile;

      setUserState(prev => ({
        ...prev,
        mood:
          s.mood === "Heavy" ? Mood.SAD :
          s.mood === "Pulse" ? Mood.ANXIOUS :
          Mood.CALM,
        source:
          s.source === "Family" ? StressSource.FAMILY :
          s.source === "Relationship" ? StressSource.RELATIONSHIP :
          s.source === "Career/Academics" ? StressSource.ACADEMICS :
          StressSource.OTHERS,
        otherText: s.other_text || "",
        tier:
          s.tier === "Red" ? RiskTier.RED :
          s.tier === "Yellow" ? RiskTier.YELLOW :
          RiskTier.GREEN,
        steps: s.steps,
        sleepHours: s.sleep_hours,
        pomoSessions: s.pomo_sessions,
        soundSessions: s.sound_sessions,
        reminderSaved: s.reminder_saved,
        xp: s.xp,
        level: s.level,
        empathyPoints: s.empathy_points,
        bio: {
          ...prev.bio,
          name: p.name || prev.bio.name,
          major: p.major || prev.bio.major,
          hobbies: p.hobbies || prev.bio.hobbies,
          values: p.values || prev.bio.values,
          profilePicture: p.profile_picture || prev.bio.profilePicture,
        },
      }));
      // Also sync response_style from profile
      if (p.response_style === 'listen' || p.response_style === 'balanced' || p.response_style === 'direct') {
        setResponseStyle(p.response_style);
      }
    } catch (err) {
      console.error("Failed to load dashboard:", err);
    }
  }, [user, isGuest]);

  const addXP = (amount: number) => {
    setUserState(prev => {
      const newXP = prev.xp + amount;
      const newLevel = Math.floor(newXP / 200) + 1;
      return { ...prev, xp: newXP, level: newLevel };
    });
  };

  const addEmpathyPoints = (amount: number) => {
    setUserState(prev => ({
      ...prev,
      empathyPoints: prev.empathyPoints + amount,
      xp: prev.xp + (amount * 2) // Bonus XP for empathy
    }));
  };

  const updateBio = (field: keyof UserBio, value: string) => {
    const isNewValue = !userState.bio[field] && value.trim() !== '';

    setUserState(prev => ({
      ...prev,
      bio: { ...prev.bio, [field]: value },
      reminderSaved: field === 'dailyReminder' ? true : prev.reminderSaved
    }));

    if (isNewValue) addXP(20);

    // Persist to backend for authenticated users
    if (user && !isGuest) {
      let backendField: string | null = null;
      if (field === "name") backendField = "name";
      if (field === "major") backendField = "major";
      if (field === "hobbies") backendField = "hobbies";
      if (field === "values") backendField = "values";

      if (backendField) {
        updateUserProfile({ [backendField]: value } as any).catch(err => {
          console.error("Failed to update profile field", backendField, err);
        });
      }
    }
  };

  const handleResponseStyleChange = (style: ResponseStyle) => {
    setResponseStyle(style);
    if (user && !isGuest) {
      updateUserProfile({ response_style: style }).catch(err =>
        console.error('Failed to save response_style:', err)
      );
    }
  };

  const persistPromises = (promises: SmallPromise[]) => {
    savePromises(promises, user?.id ?? null, isGuest);
  };

  const togglePromise = (id: string) => {
    setUserState(prev => {
      const newPromises = prev.promises.map(p => 
        p.id === id ? { ...p, completed: !p.completed } : p
      );
      const newlyCompleted = newPromises.find(p => p.id === id)?.completed;
      if (newlyCompleted) setTimeout(() => addXP(10), 100);
      persistPromises(newPromises);
      return { ...prev, promises: newPromises };
    });
  };

  const addPromise = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setUserState(prev => {
      if (prev.promises.length >= 5) {
        return prev;
      }
      const newPromise: SmallPromise = {
        id: Date.now().toString(),
        text: trimmed,
        completed: false,
      };
      const newPromises = [...prev.promises, newPromise];
      persistPromises(newPromises);
      return { ...prev, promises: newPromises };
    });
  };

  const editPromise = (id: string, newText: string) => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    setUserState(prev => {
      const newPromises = prev.promises.map(p =>
        p.id === id ? { ...p, text: trimmed } : p
      );
      persistPromises(newPromises);
      return { ...prev, promises: newPromises };
    });
  };

  const deletePromise = (id: string) => {
    setUserState(prev => {
      const newPromises = prev.promises.filter(p => p.id !== id);
      persistPromises(newPromises);
      return { ...prev, promises: newPromises };
    });
  };

  const handleOrbContinue = () => setStep('triage');

  const handleTriageContinue = (source: StressSource, text?: string) => {
    let tier = RiskTier.GREEN;
    if (userState.mood === Mood.ANXIOUS || userState.mood === Mood.SAD) tier = RiskTier.YELLOW;
    if (text && CRISIS_KEYWORDS.some(kw => text.toLowerCase().includes(kw))) tier = RiskTier.RED;
    
    setUserState(prev => ({ ...prev, source, otherText: text, tier }));
    
    if (source === StressSource.OTHERS) {
      setStep('feeling');
    } else {
      setStep('feeling');
    }
  };

  const handleFeelingContinue = () => {
    if (detailedFeelingText.trim()) {
      setUserState(prev => ({ ...prev, otherText: detailedFeelingText }));
      addXP(10);
    }
    setStep('tutorial');
  };

  const handleTutorialComplete = () => {
    setStep('auth');
    addXP(25);
  };

  const handleAuthComplete = useCallback(async () => {
    // After successful login/signup, sync triage data to backend
    await syncTriageDataToBackend();
    // Ensure we are no longer in guest mode after real auth
    setIsGuest(false);
    localStorage.removeItem('is_guest');

    // Try to get name from Supabase DB. This handles:
    // 1. Returning email/password users (name already in DB)
    // 2. Google OAuth users (name was saved from Google metadata)
    // 3. Local state may be empty on first load, so we check DB as the source of truth.
    let resolvedName = userState.bio.name.trim();
    if (!resolvedName && user) {
      try {
        const profile = await getUserProfile();
        if (profile?.name) {
          resolvedName = profile.name;
          setUserState(prev => ({ ...prev, bio: { ...prev.bio, name: profile.name! } }));
        }
      } catch {
        // Ignore — user can still enter name manually on naming screen
      }
    }

    if (!resolvedName) {
      setStep('naming');
    } else {
      setStep('main');
      hydrateFromDashboard();
    }
  }, [syncTriageDataToBackend, userState.bio.name, user, hydrateFromDashboard]);

  const handleGuestContinue = () => {
    setIsGuest(true);
    // Store guest flag in localStorage for persistence
    localStorage.setItem('is_guest', 'true');
    
    // Check if we need to ask for name
    if (!userState.bio.name.trim()) {
      setStep('naming');
    } else {
      setStep('main');
    }
  };

  const handleNamingComplete = async () => {
    if (!userState.bio.name.trim()) return;
    
    // Save name to localStorage for guests
    if (isGuest) {
      localStorage.setItem('aaina_guest_name', userState.bio.name);
    } else if (user) {
      // For authenticated users, sync name to Supabase immediately
      try {
        await updateUserProfile({ name: userState.bio.name });
      } catch (err) {
        console.error('Failed to save name to backend:', err);
        // Continue anyway
      }
    }
    
    setStep('main');
    addXP(15);
    // After naming, if authenticated, load dashboard data
    if (user && !isGuest) {
      hydrateFromDashboard();
    }
  };

  const handleUpgradeFromGuest = () => {
    // Move from guest mode back to auth screen
    setStep('auth');
  };

  const handleLogout = async () => {
    await logout(); // Sign out via Supabase Auth
    setIsGuest(false); // Clear guest mode
    localStorage.removeItem('is_guest'); // Clear guest flag
    setStep('auth'); // Navigate back to auth screen
  };

  // Daily check-in handler (for Dashboard widget)
  const handleDailyCheckIn = useCallback(async (mood: Mood, source?: StressSource) => {
    // Update local state immediately
    const newTier = (mood === Mood.ANXIOUS || mood === Mood.SAD) ? RiskTier.YELLOW : RiskTier.GREEN;
    setUserState(prev => ({
      ...prev,
      mood,
      source: source || prev.source,
      tier: newTier,
    }));
    addXP(10); // Reward for check-in

    // Sync to backend if authenticated
    if (user && !isGuest) {
      const moodValue = mood === Mood.SAD ? "Heavy" : mood === Mood.ANXIOUS ? "Pulse" : "Grounded";
      const tierValue = newTier === RiskTier.YELLOW ? "Yellow" : "Green";
      const sourceValue = source
        ? (source === StressSource.FAMILY ? "Family" :
           source === StressSource.RELATIONSHIP ? "Relationship" :
           source === StressSource.ACADEMICS ? "Career/Academics" : "Others")
        : undefined;

      const statePayload: UserStateUpdatePayload = {
        mood: moodValue,
        risk_tier: tierValue,
      };

      if (sourceValue && sourceValue !== "Others") {
        statePayload.stress_source = sourceValue;
      } else if (sourceValue === "Others" && userState.otherText && userState.otherText.trim()) {
        statePayload.stress_source = sourceValue;
        statePayload.other_text = userState.otherText.trim();
      }

      await updateUserState(statePayload);
    }
  }, [user, isGuest]);

  // Determine initial step after loading completes
  useEffect(() => {
    if (loading) return; // Wait for auth check to complete
    
    // If we're on entry step, determine where to go
    if (step === 'entry') {
      if (user && userState.bio.name) {
        // Authenticated user with name: go to main
        setStep('main');
      } else if (user && !userState.bio.name && hasLoadedName) {
        // Authenticated but no name: go to auth (will ask for name after)
        setStep('auth');
      } else if (isGuest && userState.bio.name) {
        // Guest with name: go to main
        setStep('main');
      } else {
        // New user or guest without name: show entry decision screen
        // (entry screen will be rendered below)
      }
    }
    
    // If user is already authenticated and we're on auth step, complete auth flow
    if (user && step === 'auth') {
      handleAuthComplete();
    }
  }, [loading, user, step, userState.bio.name, isGuest, hasLoadedName, handleAuthComplete]);

  // When entering main as an authenticated non-guest user, ensure dashboard is hydrated
  useEffect(() => {
    if (user && !isGuest && step === 'main') {
      hydrateFromDashboard();
    }
  }, [user, isGuest, step, hydrateFromDashboard]);

  const handleMakeMeLaugh = async () => {
    if (isJokeLoading) return;
    setIsJokeLoading(true);
    try {
      // Detect user's language preference from their bio/name or default to English
      // Simple detection: if name contains Hindi characters or common Hinglish patterns
      const userLanguage = /[\u0900-\u097F]/.test(userState.bio.name || '') ? 'hinglish' : 'english';
      
      const joke = await getJoke(userLanguage);
      // Clean up the joke - remove any extra text, greetings, etc.
      let processedJoke = joke.trim();
      
      // Remove common prefixes/suffixes that might come from chat interface
      processedJoke = processedJoke.replace(/^(hi|hey|hello|namaste|kaise ho|how are you)[\s,.:!]*/i, '');
      processedJoke = processedJoke.replace(/[\s,.:!]*(thanks|thank you|hope|😊|😅|haha)[\s,.:!]*$/i, '');
      processedJoke = processedJoke.trim();
      
      // Ensure joke ends with punctuation
      if (processedJoke && !processedJoke.match(/[.!?]$/)) {
        processedJoke += '.';
      }
      
      setJoke(processedJoke);
      addXP(5);
    } catch (err) {
      console.error(err);
      setJoke("Why did the pillow go to the doctor? It was feeling a bit down.");
    } finally {
      setIsJokeLoading(false);
    }
  };

  const getStressorQuestion = () => {
    switch (userState.source) {
      case StressSource.ACADEMICS:
        return "I know university life can be a marathon. What specifically about your studies is draining your energy right now?";
      case StressSource.RELATIONSHIP:
        return "Navigating connections with others isn't always easy. Is there something specific in your interactions that's weighing on your heart?";
      case StressSource.FAMILY:
        return "Our roots go deep, and sometimes that brings complexity. What's happening in your family space that you'd like to vent about?";
      default:
        return "Tell me more about what you're experiencing...";
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500 text-sm">Checking your session...</p>
      </div>
    );
  }

  // Entry decision screen - allows skipping triage
  if (step === 'entry' && !user && !isGuest) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-md w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl text-center">
          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-800">Welcome to <span className="text-teal-600">Aaina</span></h1>
            <p className="text-slate-500 text-sm md:text-base">Your grounding space for wellness and growth</p>
          </div>
          
          <div className="space-y-3">
            <button
              onClick={() => setStep('onboarding')}
              className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95"
            >
              Start Your Journey
            </button>
            
            <button
              onClick={() => setStep('auth')}
              className="w-full py-4 md:py-5 bg-white text-slate-700 border-2 border-slate-200 rounded-full font-bold hover:border-teal-300 hover:bg-teal-50 transition-all active:scale-95"
            >
              Skip to Login / Sign Up
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Entry screen for authenticated users with name - go to dashboard or optional new check-in
  if (step === 'entry' && user && userState.bio.name) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-md w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl text-center">
          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-800">Welcome back, <span className="text-teal-600">{userState.bio.name}</span>!</h1>
            <p className="text-slate-500 text-sm md:text-base">How would you like to continue?</p>
          </div>
          
          <div className="space-y-3">
            <button
              onClick={() => setStep('main')}
              className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95"
            >
              Go to Dashboard
            </button>
            
            <button
              onClick={() => setStep('onboarding')}
              className="w-full py-4 md:py-5 bg-white text-slate-700 border-2 border-slate-200 rounded-full font-bold hover:border-teal-300 hover:bg-teal-50 transition-all active:scale-95"
            >
              Start a New Check-in
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'onboarding') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 text-slate-800">
        <div className="max-w-md w-full text-center space-y-8 md:space-y-12">
          <div className="space-y-4">
            <h1 className="text-3xl md:text-4xl font-light tracking-tight">Meet <span className="font-bold text-teal-600">Aaina</span></h1>
            <p className="text-slate-500 font-light text-base md:text-lg">Your grounding space. How are you carrying yourself right now?</p>
          </div>
          <DynamicOrb mood={userState.mood} setMood={(m) => setUserState({ ...userState, mood: m })} />
          <button onClick={handleOrbContinue} className="group flex items-center gap-2 mx-auto px-8 md:px-10 py-4 md:py-5 bg-white text-slate-700 rounded-full shadow-lg hover:shadow-xl hover:scale-105 transition-all font-bold text-sm md:text-base">
            I'm ready to talk <ChevronRight className="group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </div>
    );
  }

  if (step === 'triage') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-lg w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl">
          <div className="space-y-2">
            <h2 className="text-xl md:text-2xl font-bold text-slate-800">What's weighing on you?</h2>
            <p className="text-slate-500 text-xs md:text-sm font-medium">Knowing where the pressure comes from helps me find the right words.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
            {[StressSource.ACADEMICS, StressSource.RELATIONSHIP, StressSource.FAMILY, StressSource.OTHERS].map((s) => (
              <button key={s} onClick={() => s !== StressSource.OTHERS ? handleTriageContinue(s) : setUserState({...userState, source: StressSource.OTHERS})} className={`p-4 md:p-6 rounded-[24px] md:rounded-[32px] border text-left transition-all duration-300 ${userState.source === s ? 'bg-teal-500 text-white border-teal-600 shadow-xl shadow-teal-100 scale-[1.02]' : 'bg-white text-slate-600 border-slate-100 hover:border-teal-200'}`}>
                <div className="font-bold text-xs md:text-sm tracking-wide">{s}</div>
              </button>
            ))}
          </div>
          {userState.source === StressSource.OTHERS && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <textarea className="w-full p-4 md:p-5 rounded-[24px] md:rounded-[32px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-400 min-h-[100px] md:min-h-[120px] text-sm leading-relaxed text-slate-900" placeholder="Briefly share what's happening..." onChange={(e) => setUserState({...userState, otherText: e.target.value})} />
              <button onClick={() => handleTriageContinue(StressSource.OTHERS, userState.otherText)} className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95">Find Clarity</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (step === 'feeling') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-lg w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 md:w-16 md:h-16 bg-teal-100 text-teal-600 rounded-2xl md:rounded-3xl flex items-center justify-center mx-auto mb-4">
              <MessageSquareQuote size={24} md:size={32} />
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-slate-800">Unpacking the weight</h2>
            <p className="text-slate-500 text-xs md:text-sm font-medium">{getStressorQuestion()}</p>
          </div>
          <div className="space-y-4">
            <textarea 
              className="w-full p-4 md:p-5 rounded-[24px] md:rounded-[32px] border border-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 min-h-[120px] md:min-h-[160px] text-sm leading-relaxed bg-slate-900 text-white placeholder:text-slate-400 shadow-inner" 
              placeholder="It's okay to let it out here. This stays between us. (Optional)" 
              value={detailedFeelingText}
              onChange={(e) => setDetailedFeelingText(e.target.value)} 
            />
            <div className="flex gap-3">
              <button 
                onClick={handleFeelingContinue}
                className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95"
              >
                {detailedFeelingText.trim() ? "I'm ready" : "Skip this part"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'naming') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-md w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 md:w-16 md:h-16 bg-teal-100 text-teal-600 rounded-2xl md:rounded-3xl flex items-center justify-center mx-auto mb-4">
              <User size={24} md:size={32} />
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-slate-800">Almost there...</h2>
            <p className="text-slate-500 text-xs md:text-sm">Before we begin, what can I call you?</p>
          </div>
          <div className="space-y-4 md:space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Your Name</label>
              <input 
                type="text" 
                value={userState.bio.name}
                onChange={(e) => updateBio('name', e.target.value)}
                placeholder="How should I address you?"
                className="w-full p-4 md:p-5 rounded-[16px] md:rounded-[24px] border border-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm bg-slate-900 text-white placeholder:text-slate-400 shadow-inner"
              />
            </div>
            <button 
              onClick={handleNamingComplete}
              disabled={!userState.bio.name.trim()}
              className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 disabled:opacity-50 transition-all"
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'tutorial') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <Tutorial onComplete={handleTutorialComplete} />
      </Suspense>
    );
  }

  if (step === 'auth') {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AuthScreen 
          onAuthComplete={handleAuthComplete}
          onGuestContinue={handleGuestContinue}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#fcfdfe] pb-32 lg:pb-0 lg:pl-64">
      {/* Joke Notification */}
      {joke && (
        <div className="fixed top-4 md:top-6 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-lg animate-in slide-in-from-top duration-500">
          <div className="glass p-5 md:p-6 rounded-[24px] md:rounded-[32px] border-emerald-100 bg-white shadow-2xl flex flex-col gap-3 relative">
            <button onClick={() => setJoke(null)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2 text-emerald-500 mb-1">
              <Laugh size={18} />
              <span className="text-[10px] font-bold uppercase tracking-widest">Joke</span>
            </div>
            <p className="text-slate-700 font-medium leading-relaxed text-xs md:text-sm">{joke}</p>
            <button 
              onClick={() => setJoke(null)}
              className="mt-1 py-1.5 px-5 bg-emerald-50 text-emerald-600 rounded-full text-[11px] font-bold hover:bg-emerald-100 transition-colors self-end"
            >
              Haha, thanks!
            </button>
          </div>
        </div>
      )}

      <nav className="hidden lg:flex fixed left-0 top-0 bottom-0 w-64 glass border-r flex-col p-6 z-50">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 rounded-2xl overflow-hidden shadow-lg shadow-teal-100 flex items-center justify-center">
            <img src={aainaImage} alt="Aaina" className="w-full h-full object-cover" />
          </div>
          <span className="text-xl font-bold text-slate-800">Aaina</span>
        </div>
        <div className="mb-8 p-4 bg-gradient-to-br from-indigo-500 to-teal-600 rounded-3xl text-white shadow-xl shadow-indigo-100 flex flex-col items-center text-center">
          <Sparkles size={24} className="mb-2 fill-white" />
          <span className="text-[10px] font-bold uppercase tracking-widest opacity-80 leading-tight">Your Future Successful Self</span>
          <div className="text-lg font-black mt-1">Growth Phase {userState.level}</div>
          <div className="w-full h-1.5 bg-white/20 rounded-full mt-3 overflow-hidden">
            <div className="bg-white h-full rounded-full transition-all duration-500" style={{ width: `${(userState.xp % 200) / 200 * 100}%` }} />
          </div>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto no-scrollbar">
          <NavBtn active={activeTab === 'chat'} onClick={() => setActiveTab('chat')} icon={<MessageCircle size={18}/>} label="Empathy Chat" />
          <NavBtn active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard size={18}/>} label="Insights" />
          <NavBtn active={activeTab === 'knowledge'} onClick={() => setActiveTab('knowledge')} icon={<BrainCircuit size={18}/>} label="Personalize" />
          <NavBtn active={activeTab === 'social'} onClick={() => setActiveTab('social')} icon={<Users size={18}/>} label="Peer Clusters" />
          <NavBtn active={activeTab === 'tools'} onClick={() => setActiveTab('tools')} icon={<BookOpen size={18}/>} label="Wellness Tools" />
        </div>
      </nav>

      <main className="p-4 md:p-6 max-w-5xl mx-auto min-h-screen">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 md:mb-8">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-800">Aaina</h1>
            <p className="text-slate-500 text-xs md:text-sm font-medium">Your future self, today.</p>
          </div>
          <div className="flex items-center gap-2 md:gap-3 w-full sm:w-auto">
            <button 
              onClick={handleMakeMeLaugh}
              disabled={isJokeLoading}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-full font-bold text-[10px] md:text-xs transition-all shadow-sm active:scale-95 ${
                isJokeLoading 
                ? 'bg-amber-50 text-amber-400 cursor-wait' 
                : 'bg-amber-100 text-amber-600 hover:bg-amber-200 hover:shadow-md'
              }`}
            >
              <Laugh size={14} className={isJokeLoading ? 'animate-bounce' : ''} />
              {isJokeLoading ? 'Thinking...' : 'Make me laugh!'}
            </button>

            <button 
              onClick={() => setActiveTab('knowledge')}
              className="flex items-center gap-2 md:gap-3 px-3 md:px-5 py-1.5 md:py-2.5 bg-white border border-slate-100 rounded-full shadow-sm hover:shadow-md transition-all group"
            >
              <div className="text-right hidden sm:block">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Profile</p>
                <p className="text-xs md:text-sm font-bold text-slate-700">{userState.bio.name || 'Friend'}</p>
                {user && <p className="text-[10px] text-slate-400 truncate max-w-[120px]">{user.email}</p>}
                {isGuest && <p className="text-[10px] text-slate-400">Guest Mode</p>}
              </div>
              <div className="w-8 h-8 md:w-10 md:h-10 rounded-full overflow-hidden flex items-center justify-center shadow-lg shadow-teal-100 group-hover:scale-105 transition-transform">
                {userState.bio.profilePicture ? (
                  <img
                    src={userState.bio.profilePicture}
                    alt={userState.bio.name || 'Profile'}
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                ) : (
                  <div className="w-full h-full bg-teal-500 flex items-center justify-center text-white font-bold text-sm md:text-base">
                    {userState.bio.name ? userState.bio.name.charAt(0).toUpperCase() : <User size={16} />}
                  </div>
                )}
              </div>
            </button>

            {user && (
              <button
                onClick={handleLogout}
                className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Logout
              </button>
            )}
          </div>
        </header>

        <div className="pb-12 lg:pb-0">
          {activeTab === 'chat' && (
            <Chat
              tier={userState.tier}
              mood={userState.mood}
              source={userState.source}
              bio={userState.bio}
              onXPGain={addXP}
              onNavigateToTools={() => setActiveTab('tools')}
              isGuest={isGuest}
              isAuthenticated={!!user}
              userId={user?.id ?? null}
              onUpgradeFromGuest={handleUpgradeFromGuest}
              responseStyle={responseStyle}
              onResponseStyleChange={handleResponseStyleChange}
            />
          )}

          <Suspense fallback={<LazyFallback />}>
            {activeTab === 'dashboard' && (
              <Dashboard 
                data={userState} 
                onDailyCheckIn={handleDailyCheckIn}
                isGuest={isGuest}
                userId={user?.id ?? null}
              />
            )}

            {activeTab === 'knowledge' && (
              <div className="space-y-6">
                {/* ── Response Style Preference ─────────────────────────── */}
                <div className="glass p-5 md:p-6 rounded-[24px] md:rounded-[32px] border border-slate-100">
                  <div className="mb-4">
                    <h3 className="font-bold text-slate-800 text-sm md:text-base">How should Aaina respond?</h3>
                    <p className="text-[11px] md:text-xs text-slate-400 mt-0.5">
                      Choose a conversation style that feels right for you. You can also change this anytime from the chat screen.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {RESPONSE_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => handleResponseStyleChange(opt.value)}
                        className={`flex flex-col items-start gap-1.5 p-4 rounded-2xl border-2 text-left transition-all ${
                          responseStyle === opt.value
                            ? 'border-teal-400 bg-teal-50 shadow-sm shadow-teal-100'
                            : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-2xl">{opt.emoji}</span>
                        <p className={`text-xs font-bold ${responseStyle === opt.value ? 'text-teal-700' : 'text-slate-700'}`}>
                          {opt.label}
                        </p>
                        <p className="text-[10px] text-slate-400 leading-snug">{opt.description}</p>
                        {responseStyle === opt.value && (
                          <span className="text-[9px] font-bold text-teal-600 bg-teal-100 px-2 py-0.5 rounded-full mt-0.5">
                            Active
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  {isGuest && (
                    <p className="text-[10px] text-slate-400 mt-3">
                      ℹ️ As a guest, this preference is saved for this session only.
                    </p>
                  )}
                </div>

                <KnowledgeCenter bio={userState.bio} onUpdate={updateBio} />
              </div>
            )}

            {activeTab === 'social' && (
              <PeerClusters
                source={userState.source}
                empathyPoints={userState.empathyPoints}
                onEmpathyGain={addEmpathyPoints}
                isAuthenticated={!!user}
                isGuest={isGuest}
                userId={user?.id ?? null}
                onUpgradeFromGuest={handleUpgradeFromGuest}
              />
            )}

            {activeTab === 'tools' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8">
                <div className="space-y-4 md:space-y-8">
                  <SmallPromises
                    promises={userState.promises}
                    onToggle={togglePromise}
                    onAdd={addPromise}
                    onEdit={editPromise}
                    onDelete={deletePromise}
                    maxPromises={5}
                  />
                  <Pomodoro onComplete={() => {
                    setUserState(prev => ({...prev, pomoSessions: prev.pomoSessions + 1}));
                    addXP(50);
                  }} />
                </div>
                <div className="space-y-4 md:space-y-8">
                  <SoundTherapy onSoundStart={() => {
                    setUserState(prev => ({...prev, soundSessions: prev.soundSessions + 1}));
                    addXP(5);
                  }} />
                  <DailyReminder initialText={userState.bio.dailyReminder || ""} onSaveText={(txt) => updateBio('dailyReminder', txt)} />
                </div>
              </div>
            )}
          </Suspense>
        </div>
      </main>

      <nav className="lg:hidden fixed bottom-6 left-4 right-4 h-20 glass rounded-full shadow-2xl flex items-center justify-around px-2 z-[90] border border-white/50">
        <MobileNavBtn active={activeTab === 'chat'} onClick={() => setActiveTab('chat')} icon={<MessageCircle size={20}/>} label="Chat" />
        <MobileNavBtn active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard size={20}/>} label="Stats" />
        <MobileNavBtn active={activeTab === 'knowledge'} onClick={() => setActiveTab('knowledge')} icon={<BrainCircuit size={20}/>} label="Self" />
        <MobileNavBtn active={activeTab === 'social'} onClick={() => setActiveTab('social')} icon={<Users size={20}/>} label="Peer" />
        <MobileNavBtn active={activeTab === 'tools'} onClick={() => setActiveTab('tools')} icon={<BookOpen size={20}/>} label="Tools" />
      </nav>
    </div>
  );
};

const NavBtn: React.FC<{active: boolean, onClick: () => void, icon: any, label: string}> = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-3 px-5 py-3 rounded-2xl transition-all duration-300 ${active ? 'bg-teal-500 text-white shadow-xl shadow-teal-100 scale-[1.02]' : 'text-slate-500 hover:bg-slate-100'}`}>
    {icon} <span className="font-bold text-sm">{label}</span>
  </button>
);

const MobileNavBtn: React.FC<{active: boolean, onClick: () => void, icon: any, label: string}> = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`flex flex-col items-center gap-1 p-2 rounded-2xl transition-all duration-300 min-w-[50px] ${active ? 'text-teal-600 bg-teal-50/50' : 'text-slate-400 hover:text-slate-600'}`}>
    {icon}
    <span className="text-[9px] font-bold uppercase tracking-tighter">{label}</span>
  </button>
);

export default App;
