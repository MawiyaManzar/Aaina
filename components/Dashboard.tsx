
import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line, CartesianGrid, Legend } from 'recharts';
import { Activity, Moon, BookOpen, Sparkles, Heart, ShieldCheck, CheckSquare, Music, Mic, Sun, CloudRain, Zap, Check, Calendar, TrendingUp, AlertCircle, Loader2 } from 'lucide-react';
import { UserState, Mood, StressSource } from '../types';
import { getWeeklyInsights, WeeklyInsightsResponse } from '../services/insightsApi';

interface DashboardProps {
  data: UserState;
  onDailyCheckIn?: (mood: Mood, source?: StressSource) => Promise<void>;
  isGuest?: boolean;
  userId?: string | null;
}

// Helper to get today's date as YYYY-MM-DD string
const getTodayDateString = (): string => {
  const today = new Date();
  return today.toISOString().split('T')[0]; // e.g., "2026-02-20"
};

// Helper to get storage key for check-in date
const getCheckInStorageKey = (userId?: string | null, isGuest?: boolean): string => {
  if (isGuest || !userId) {
    return 'aaina_checkin_date_guest';
  }
  return `aaina_checkin_date_${userId}`;
};

// Check if user has already checked in today
const hasCheckedInToday = (userId?: string | null, isGuest?: boolean): boolean => {
  try {
    const key = getCheckInStorageKey(userId, isGuest);
    const lastCheckIn = localStorage.getItem(key);
    if (!lastCheckIn) return false;
    return lastCheckIn === getTodayDateString();
  } catch {
    return false;
  }
};

// Save today's check-in date
const saveCheckInDate = (userId?: string | null, isGuest?: boolean): void => {
  try {
    const key = getCheckInStorageKey(userId, isGuest);
    localStorage.setItem(key, getTodayDateString());
  } catch {
    // Ignore storage errors
  }
};

const Dashboard: React.FC<DashboardProps> = ({ data, onDailyCheckIn, isGuest, userId }) => {
  const promisesKept = data.promises.filter(p => p.completed).length;
  
  // Daily check-in state
  const [checkInMood, setCheckInMood] = useState<Mood | null>(null);
  const [checkInSource, setCheckInSource] = useState<StressSource | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkInSuccess, setCheckInSuccess] = useState(false);
  const [alreadyCheckedIn, setAlreadyCheckedIn] = useState(false);

  // Weekly insights state
  const [insights, setInsights] = useState<WeeklyInsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  // Check on mount if user has already checked in today
  useEffect(() => {
    setAlreadyCheckedIn(hasCheckedInToday(userId, isGuest));
  }, [userId, isGuest]);

  // Fetch weekly insights for authenticated users
  useEffect(() => {
    if (isGuest || !userId) {
      return; // Skip for guest users
    }

    const fetchInsights = async () => {
      setInsightsLoading(true);
      setInsightsError(null);
      try {
        const data = await getWeeklyInsights();
        setInsights(data);
      } catch (err: any) {
        console.error('Failed to fetch weekly insights:', err);
        setInsightsError(err?.response?.data?.detail || 'Failed to load insights. Please try again later.');
      } finally {
        setInsightsLoading(false);
      }
    };

    fetchInsights();
  }, [userId, isGuest]);

  const handleCheckInSubmit = async () => {
    if (!checkInMood || !onDailyCheckIn) return;
    
    setIsSubmitting(true);
    try {
      await onDailyCheckIn(checkInMood, checkInSource || undefined);
      // Save check-in date to localStorage
      saveCheckInDate(userId, isGuest);
      setAlreadyCheckedIn(true);
      setCheckInSuccess(true);
      // Reset form after 3 seconds (but keep alreadyCheckedIn true)
      setTimeout(() => {
        setCheckInSuccess(false);
        setCheckInMood(null);
        setCheckInSource(null);
      }, 3000);
    } catch (err) {
      console.error('Check-in failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const moodOptions = [
    { mood: Mood.CALM, label: 'Grounded', icon: Sun, color: 'emerald', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-200', textColor: 'text-emerald-600' },
    { mood: Mood.ANXIOUS, label: 'Pulse', icon: Zap, color: 'amber', bgColor: 'bg-amber-50', borderColor: 'border-amber-200', textColor: 'text-amber-600' },
    { mood: Mood.SAD, label: 'Heavy', icon: CloudRain, color: 'slate', bgColor: 'bg-slate-100', borderColor: 'border-slate-300', textColor: 'text-slate-600' },
  ];

  const sourceOptions = [
    { source: StressSource.ACADEMICS, label: 'Career/Academics' },
    { source: StressSource.FAMILY, label: 'Family' },
    { source: StressSource.RELATIONSHIP, label: 'Relationship' },
    { source: StressSource.OTHERS, label: 'Other' },
  ];
  
  const wellnessData = [
    { name: 'Promises', value: promisesKept, goal: data.promises.length, color: '#10b981', icon: <CheckSquare size={16} /> },
    { name: 'Focus', value: data.pomoSessions, goal: 4, color: '#f59e0b', icon: <BookOpen size={16} /> },
    { name: 'Therapy', value: data.soundSessions, goal: 5, color: '#6366f1', icon: <Music size={16} /> },
  ];

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-700">
      {/* Welcome & Future Self Header */}
      <div className="glass p-6 md:p-8 rounded-[32px] md:rounded-[40px] shadow-xl border border-teal-50 relative overflow-hidden group">
        <div className="absolute -right-10 -top-10 text-teal-50 opacity-10 group-hover:scale-110 transition-transform duration-1000">
          <Sparkles size={160} md:size={200} />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-black text-teal-400 uppercase tracking-[0.2em]">Growth Status</span>
            <div className="h-px flex-1 bg-teal-50" />
          </div>
          <h2 className="text-xl md:text-3xl font-light text-slate-800 mb-2 leading-tight">
            Hello, <span className="font-bold text-teal-600">{data.bio.name || "Friend"}</span>. 
            <br className="hidden md:block" /> You're evolving into your <span className="italic font-normal">best version</span>.
          </h2>
          <p className="text-slate-500 text-xs md:text-sm font-medium">Growth Phase {data.level} • Future Successful Self in progress.</p>
        </div>
      </div>

      {/* Daily Check-in Widget */}
      {onDailyCheckIn && (
        <div className="glass p-6 md:p-8 rounded-[32px] md:rounded-[40px] shadow-xl border border-indigo-50 relative overflow-hidden">
          {/* Already checked in today */}
          {alreadyCheckedIn && !checkInSuccess ? (
            <div className="flex items-center justify-between py-2 animate-in fade-in duration-300">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
                  <Check className="text-emerald-600" size={24} />
                </div>
                <div>
                  <p className="font-bold text-emerald-700">You've checked in today</p>
                  <p className="text-sm text-slate-500">Come back tomorrow for your next check-in!</p>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-slate-400">
                <Calendar size={16} />
                <span className="text-xs font-medium">{getTodayDateString()}</span>
              </div>
            </div>
          ) : checkInSuccess ? (
            <div className="flex items-center justify-center gap-3 py-4 animate-in fade-in duration-300">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
                <Check className="text-emerald-600" size={24} />
              </div>
              <div>
                <p className="font-bold text-emerald-700">Check-in recorded!</p>
                <p className="text-sm text-slate-500">Thanks for sharing how you feel today.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-4">
                <span className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.2em]">Daily Check-in</span>
                <div className="h-px flex-1 bg-indigo-50" />
                {isGuest && <span className="text-[9px] text-slate-400">(local only)</span>}
              </div>
              
              <h3 className="text-lg md:text-xl font-medium text-slate-700 mb-4">
                How are you feeling right now?
              </h3>
              
              {/* Mood Selection */}
              <div className="flex flex-wrap gap-3 mb-4">
                {moodOptions.map(({ mood, label, icon: Icon, bgColor, borderColor, textColor }) => (
                  <button
                    key={mood}
                    onClick={() => setCheckInMood(mood)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-2xl border-2 transition-all duration-200 ${
                      checkInMood === mood
                        ? `${bgColor} ${borderColor} ${textColor} scale-105 shadow-md`
                        : 'bg-white border-slate-100 text-slate-500 hover:border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon size={18} />
                    <span className="font-medium text-sm">{label}</span>
                  </button>
                ))}
              </div>

              {/* Stress Source (show only if mood is not calm) */}
              {checkInMood && checkInMood !== Mood.CALM && (
                <div className="mb-4 animate-in fade-in slide-in-from-top-2 duration-300">
                  <p className="text-sm text-slate-500 mb-2">What's on your mind?</p>
                  <div className="flex flex-wrap gap-2">
                    {sourceOptions.map(({ source, label }) => (
                      <button
                        key={source}
                        onClick={() => setCheckInSource(checkInSource === source ? null : source)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                          checkInSource === source
                            ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                            : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Submit Button */}
              {checkInMood && (
                <button
                  onClick={handleCheckInSubmit}
                  disabled={isSubmitting}
                  className="mt-2 px-6 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl font-medium text-sm shadow-lg hover:shadow-xl hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed animate-in fade-in duration-200"
                >
                  {isSubmitting ? 'Saving...' : 'Log Check-in'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Wellness Tool Insights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6">
        {wellnessData.map((item) => (
          <div key={item.name} className="glass p-5 md:p-6 rounded-[24px] md:rounded-[32px] flex flex-col gap-2 border-slate-50 hover:border-teal-100 transition-all">
            <div className="flex items-center gap-2" style={{ color: item.color }}>
              {item.icon}
              <span className="text-[10px] font-bold uppercase tracking-wider">{item.name} Kept</span>
            </div>
            <div className="text-2xl md:text-3xl font-light">
              {item.value} <span className="text-xs md:text-sm text-slate-400 font-medium">/ {item.goal}</span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 md:h-2 rounded-full overflow-hidden mt-1 md:mt-2 p-[1px] md:p-[2px]">
              <div className="h-full rounded-full transition-all duration-1000" style={{ backgroundColor: item.color, width: `${Math.min((item.value / item.goal) * 100, 100)}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
        {/* Core Habits Chart */}
        <div className="glass p-6 md:p-8 rounded-[32px] md:rounded-[40px] shadow-xl border border-slate-50">
          <h3 className="text-slate-700 font-bold mb-6 flex items-center gap-2 text-sm md:text-base">
            <Activity size={18} className="text-indigo-500" /> Wellness Mastery
          </h3>
          <div className="h-[200px] md:h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wellnessData} layout="vertical" margin={{ left: 0, right: 30, top: 0, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" width={70} axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} />
                <Tooltip cursor={{ fill: 'transparent' }} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', fontSize: '12px' }} />
                <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={24}>
                  {wellnessData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Community & Reminders */}
        <div className="space-y-4 md:space-y-6">
          <div className="glass p-5 md:p-6 rounded-[24px] md:rounded-[32px] bg-emerald-50/50 border-emerald-100 flex items-center justify-between group">
            <div className="flex items-center gap-3 md:gap-4">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-white rounded-xl md:rounded-2xl flex items-center justify-center text-emerald-500 shadow-sm group-hover:scale-110 transition-transform">
                <ShieldCheck size={20} md:size={24} />
              </div>
              <div>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Self Trust Status</p>
                <p className="font-bold text-emerald-700 text-xs md:text-sm">{data.reminderSaved ? "Reminder Active" : "No Reminder Set"}</p>
              </div>
            </div>
            {data.reminderSaved && <CheckSquare className="text-emerald-500" size={18} />}
          </div>

          <div className="glass p-5 md:p-6 rounded-[24px] md:rounded-[32px] bg-rose-50/50 border-rose-100 flex items-center justify-between group">
            <div className="flex items-center gap-3 md:gap-4">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-white rounded-xl md:rounded-2xl flex items-center justify-center text-rose-500 shadow-sm group-hover:scale-110 transition-transform">
                <Heart size={20} md:size={24} fill="currentColor" />
              </div>
              <div>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Community Impact</p>
                <p className="font-bold text-rose-700 text-xs md:text-sm">{data.empathyPoints} Empathy Points</p>
              </div>
            </div>
            <div className="text-[9px] font-black text-rose-400 uppercase hidden xs:block">Guardian Spirit</div>
          </div>
          
          <div className="p-5 md:p-6 bg-slate-900 rounded-[24px] md:rounded-[32px] text-white flex flex-col justify-center">
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-1">Success Vision</p>
            <p className="text-xs font-medium opacity-80 leading-relaxed">
              "Your future successful self is the result of these tiny, consistent moments of grounding."
            </p>
          </div>
        </div>
      </div>

      {/* Weekly Insights Section */}
      <div className="glass p-6 md:p-8 rounded-[32px] md:rounded-[40px] shadow-xl border border-purple-50">
        <div className="flex items-center gap-2 mb-6">
          <span className="text-[10px] font-black text-purple-400 uppercase tracking-[0.2em]">Weekly Insights</span>
          <div className="h-px flex-1 bg-purple-50" />
        </div>

        {isGuest ? (
          <div className="text-center py-8">
            <AlertCircle className="mx-auto text-slate-400 mb-3" size={32} />
            <p className="text-slate-600 font-medium mb-1">Insights require authentication</p>
            <p className="text-sm text-slate-500">Sign in to see your weekly wellbeing insights and trends.</p>
          </div>
        ) : insightsLoading ? (
          <div className="text-center py-8">
            <Loader2 className="mx-auto text-purple-400 mb-3 animate-spin" size={32} />
            <p className="text-slate-600 font-medium">Loading your insights...</p>
          </div>
        ) : insightsError ? (
          <div className="text-center py-8">
            <AlertCircle className="mx-auto text-rose-400 mb-3" size={32} />
            <p className="text-slate-600 font-medium mb-1">Unable to load insights</p>
            <p className="text-sm text-slate-500">{insightsError}</p>
          </div>
        ) : insights ? (
          <div className="space-y-6">
            {/* Encouragement Message */}
            <div className="bg-gradient-to-r from-purple-50 to-indigo-50 p-5 rounded-2xl border border-purple-100">
              <p className="text-sm md:text-base text-slate-700 leading-relaxed">{insights.encouragement_message}</p>
            </div>

            {/* Summary Statistics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center p-4 bg-slate-50 rounded-xl">
                <p className="text-2xl font-bold text-slate-800">{insights.total_journal_entries}</p>
                <p className="text-xs text-slate-500 mt-1">Journal Entries</p>
              </div>
              <div className="text-center p-4 bg-slate-50 rounded-xl">
                <p className="text-2xl font-bold text-slate-800">{insights.total_chat_sessions}</p>
                <p className="text-xs text-slate-500 mt-1">Chat Sessions</p>
              </div>
              <div className="text-center p-4 bg-slate-50 rounded-xl">
                <p className="text-2xl font-bold text-slate-800">{insights.hearts_earned}</p>
                <p className="text-xs text-slate-500 mt-1">Hearts Earned</p>
              </div>
              <div className="text-center p-4 bg-slate-50 rounded-xl">
                <p className="text-lg font-bold text-slate-800">{insights.most_common_mood || 'N/A'}</p>
                <p className="text-xs text-slate-500 mt-1">Most Common Mood</p>
              </div>
            </div>

            {/* Mood Trends Chart */}
            {insights.mood_trends.length > 0 && (
              <div className="bg-white/50 p-5 rounded-2xl">
                <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                  <TrendingUp size={16} className="text-purple-500" />
                  Mood Trends
                </h4>
                <div className="h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={insights.mood_trends.map(trend => ({
                      date: new Date(trend.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                      mood: trend.mood === 'Grounded' ? 3 : trend.mood === 'Pulse' ? 2 : 1,
                      tier: trend.tier === 'Green' ? 3 : trend.tier === 'Yellow' ? 2 : 1,
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} />
                      <YAxis hide />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                        formatter={(value: number, name: string) => {
                          if (name === 'mood') {
                            return value === 3 ? 'Grounded' : value === 2 ? 'Pulse' : 'Heavy';
                          }
                          return value === 3 ? 'Green' : value === 2 ? 'Yellow' : 'Red';
                        }}
                      />
                      <Line type="monotone" dataKey="mood" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 4 }} name="Mood" />
                      <Line type="monotone" dataKey="tier" stroke="#ec4899" strokeWidth={2} dot={{ r: 4 }} name="Risk Tier" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Trigger Patterns */}
            {insights.trigger_patterns.length > 0 && (
              <div className="bg-white/50 p-5 rounded-2xl">
                <h4 className="text-sm font-bold text-slate-700 mb-4">Trigger Patterns</h4>
                <div className="space-y-3">
                  {insights.trigger_patterns.map((pattern, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl">
                      <div className={`w-2 h-2 rounded-full mt-2 ${
                        pattern.severity === 'high' ? 'bg-rose-500' : 
                        pattern.severity === 'medium' ? 'bg-amber-500' : 
                        'bg-emerald-500'
                      }`} />
                      <div className="flex-1">
                        <p className="font-medium text-slate-700 text-sm">{pattern.trigger}</p>
                        <p className="text-xs text-slate-500 mt-1">{pattern.description}</p>
                        <p className="text-xs text-slate-400 mt-1">Frequency: {pattern.frequency} times</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Progress Indicators */}
            {insights.positive_progress.length > 0 && (
              <div className="bg-white/50 p-5 rounded-2xl">
                <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
                  <TrendingUp size={16} className="text-emerald-500" />
                  Positive Progress
                </h4>
                <div className="space-y-3">
                  {insights.positive_progress.map((progress, idx) => (
                    <div key={idx} className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                      <p className="font-bold text-emerald-700 text-sm mb-1">{progress.metric}</p>
                      <p className="text-xs text-slate-600">{progress.improvement}</p>
                      {progress.comparison && (
                        <p className="text-xs text-slate-500 mt-1 italic">{progress.comparison}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recommendations */}
            {insights.recommendations.length > 0 && (
              <div className="bg-white/50 p-5 rounded-2xl">
                <h4 className="text-sm font-bold text-slate-700 mb-4">Personalized Recommendations</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {insights.recommendations.map((rec, idx) => (
                    <div key={idx} className="p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                      <p className="font-bold text-indigo-700 text-sm mb-1">{rec.title}</p>
                      <p className="text-xs text-slate-600 mb-2">{rec.description}</p>
                      {rec.action && (
                        <p className="text-xs text-indigo-600 font-medium">💡 {rec.action}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Week Range */}
            <div className="text-center text-xs text-slate-400 pt-2">
              Week of {new Date(insights.week_starting).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {new Date(insights.week_ending).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default Dashboard;
