import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { User, Mail, Lock, Sparkles } from 'lucide-react';

type AuthScreenProps = {
  onAuthComplete: () => void;
  onGuestContinue: () => void;
};

/** Google "G" logo as an inline SVG — no external dependency needed */
const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      fill="#4285F4"
    />
    <path
      d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      fill="#34A853"
    />
    <path
      d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      fill="#FBBC05"
    />
    <path
      d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      fill="#EA4335"
    />
  </svg>
);

const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthComplete, onGuestContinue }) => {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState<'choice' | 'login' | 'signup'>('choice');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await login(email, password);
      setEmail('');
      setPassword('');
      onAuthComplete();
    } catch (err: any) {
      const msg = err?.message || "Login failed. Please check your email and password.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    if (password !== confirmPassword) {
      setError("Passwords don't match");
      return;
    }
    
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setIsLoading(true);
    try {
      await register(email, password);
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      onAuthComplete();
    } catch (err: any) {
      const msg = err?.message || "Registration failed. Email may already be registered.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      await loginWithGoogle();
      // Browser redirects to Google — onAuthComplete is called automatically
      // via onAuthStateChange in AuthContext after redirect back.
    } catch (err: any) {
      const msg = err?.message || "Google sign-in failed. Please try again.";
      setError(msg);
      setIsGoogleLoading(false);
    }
  };

  const googleButton = (
    <button
      type="button"
      onClick={handleGoogleLogin}
      disabled={isGoogleLoading}
      className="w-full flex items-center justify-center gap-3 py-3.5 md:py-4 bg-white border-2 border-slate-200 rounded-full font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-wait shadow-sm"
    >
      {isGoogleLoading ? (
        <span className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
      ) : (
        <GoogleIcon />
      )}
      <span className="text-sm">{isGoogleLoading ? 'Redirecting…' : 'Continue with Google'}</span>
    </button>
  );

  const divider = (
    <div className="flex items-center gap-3 my-1">
      <div className="flex-1 h-px bg-slate-200" />
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">or</span>
      <div className="flex-1 h-px bg-slate-200" />
    </div>
  );

  if (mode === 'choice') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
        <div className="max-w-md w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 md:w-16 md:h-16 bg-teal-100 text-teal-600 rounded-2xl md:rounded-3xl flex items-center justify-center mx-auto mb-4">
              <Sparkles size={24} className="md:size={32}" />
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-slate-800">Welcome to Aaina</h2>
            <p className="text-slate-500 text-xs md:text-sm font-medium">
              Choose how you'd like to continue your journey
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="space-y-3">
            {/* Google — most prominent option */}
            {googleButton}

            {divider}

            <button
              onClick={() => setMode('signup')}
              className="w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95"
            >
              Create Account with Email
            </button>
            
            <button
              onClick={() => setMode('login')}
              className="w-full py-3.5 md:py-4 bg-white text-slate-700 border-2 border-slate-200 rounded-full font-bold hover:border-teal-300 hover:bg-teal-50 transition-all active:scale-95"
            >
              Log In with Email
            </button>

            <button
              onClick={onGuestContinue}
              className="w-full py-3 md:py-4 text-slate-500 text-sm font-medium hover:text-slate-700 transition-colors"
            >
              Continue as Guest
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-6 bg-slate-50">
      <div className="max-w-md w-full space-y-6 md:space-y-8 glass p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-2xl">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 md:w-16 md:h-16 bg-teal-100 text-teal-600 rounded-2xl md:rounded-3xl flex items-center justify-center mx-auto mb-4">
            {mode === 'login' ? <User size={24} /> : <Mail size={24} />}
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-800">
            {mode === 'login' ? 'Welcome Back' : 'Create Your Account'}
          </h2>
          <p className="text-slate-500 text-xs md:text-sm font-medium">
            {mode === 'login' 
              ? 'Log in to continue your journey with Aaina'
              : 'Start your personalized wellness journey'}
          </p>
        </div>

        {/* Google sign-in shortcut on email forms too */}
        <div className="space-y-3">
          {googleButton}
        </div>

        {divider}

        <form onSubmit={mode === 'login' ? handleLogin : handleSignup} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">
              Email
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@example.com"
                required
                className="w-full pl-11 pr-4 py-3 md:py-4 rounded-[16px] md:rounded-[24px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm bg-white text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">
              Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full pl-11 pr-4 py-3 md:py-4 rounded-[16px] md:rounded-[24px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm bg-white text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {mode === 'signup' && (
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full pl-11 pr-4 py-3 md:py-4 rounded-[16px] md:rounded-[24px] border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm bg-white text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-4 md:py-5 bg-teal-500 text-white rounded-full font-bold shadow-xl shadow-teal-200 hover:bg-teal-600 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-wait ${
                isLoading ? 'cursor-wait' : ''
              }`}
            >
              {isLoading ? 'Please wait...' : mode === 'login' ? 'Log In' : 'Create Account'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('choice');
                setError(null);
                setEmail('');
                setPassword('');
                setConfirmPassword('');
              }}
              className="text-slate-500 text-sm font-medium hover:text-slate-700 transition-colors"
            >
              ← Back to options
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AuthScreen;
