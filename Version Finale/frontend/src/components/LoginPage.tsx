
import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Lock,
  Mail,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { UserRole, UserSession } from '../types';
import {
  loginWithBackend,
  registerWithBackend,
} from '../services/authApi';
import kidneysImage from '../assets/images/kidneys_pair_transparent.png';

interface LoginPageProps {
  preferredRole: UserRole | null;
  onAuthenticated: (session: UserSession) => void;
  onBackHome: () => void;
}

export function LoginPage({
  preferredRole,
  onAuthenticated,
  onBackHome,
}: LoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [regRole, setRegRole] = useState<'patient' | 'doctor'>(
    preferredRole === 'doctor' ? 'doctor' : 'patient'
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [doctorCode, setDoctorCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }

      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      if (regRole === 'doctor' && !doctorCode.trim()) {
        setError(
          'Doctor Authorization ID is required for physician registration.'
        );
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (mode === 'signin') {
        const session = await loginWithBackend(trimmedEmail, password);
        onAuthenticated(session);
      } else {
        const session = await registerWithBackend(
          fullName.trim(),
          trimmedEmail,
          password,
          regRole,
          regRole === 'doctor' ? doctorCode.trim() : undefined
        );

        onAuthenticated(session);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please verify your credentials or Doctor ID.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 transition-all';

  const switchMode = (nextMode: 'signin' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 animate-nephro-in">
      <div className="nephro-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_28px_64px_-30px_rgba(15,23,42,0.16)] border-white">

        {/* LEFT SIDE — ORIGINAL VISUAL DESIGN */}
        <div className="lg:col-span-5 ks-hero-canvas p-8 sm:p-10 flex flex-col justify-between relative min-h-[300px]">

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors w-fit cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-col items-center text-center my-6">
            <img
              src={kidneysImage}
              alt="Symmetrical pair of 3D human kidneys"
              className="w-60 sm:w-72 aspect-square object-contain"
            />

            <h2 className="text-xl font-bold text-slate-900 mt-4">
              Kidneys Decoded<span className="text-[#1E4E68]">.</span>
            </h2>

            <p className="text-xs text-slate-500 leading-relaxed mt-1.5 max-w-xs">
              One secure place — warm, clear explanations for patients and
              focused tracking tools for doctors.
            </p>
          </div>

          <div className="text-[11px] text-slate-400 text-center">
            Private, role-based workspace
          </div>
        </div>

        {/* RIGHT SIDE — BACKEND CONNECTED AUTHENTICATION */}
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center bg-white">
          <div className="max-w-md w-full mx-auto">

            {/* HEADER */}
            <span className="text-[11px] font-semibold tracking-[0.12em] text-[#1E4E68]">
              WELCOME TO KIDNEYSENSE
            </span>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 mt-2">
              {mode === 'signin'
                ? 'Sign in to continue'
                : 'Create your account'}
            </h1>

            <p className="text-sm text-slate-500 mt-1.5">
              {mode === 'signin'
                ? 'Access your secure KidneySense workspace.'
                : 'Register as a patient or an authorized doctor.'}
            </p>

            {/* SIGN IN / REGISTER SWITCH */}
            <div className="grid grid-cols-2 p-1 mt-7 mb-6 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-[#1E4E68] shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>

              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#1E4E68] shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Create Account
              </button>
            </div>

            {/* AUTHENTICATION FORM */}
            <form onSubmit={handleSubmit} className="space-y-4">

              {/* ACCOUNT TYPE — REGISTRATION ONLY */}
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Account Type
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRegRole('patient')}
                      className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                        regRole === 'patient'
                          ? 'bg-[#EBF2F6] border-[#1E4E68] text-[#1E4E68]'
                          : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <UserRound className="w-4 h-4" />
                      Patient
                    </button>

                    <button
                      type="button"
                      onClick={() => setRegRole('doctor')}
                      className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                        regRole === 'doctor'
                          ? 'bg-[#EBF2F6] border-[#1E4E68] text-[#1E4E68]'
                          : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <Stethoscope className="w-4 h-4" />
                      Doctor
                    </button>
                  </div>
                </div>
              )}

              {/* FULL NAME — REGISTRATION ONLY */}
              {mode === 'register' && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 block mb-1.5">
                    Full Name
                  </span>

                  <div className="relative">
                    <UserRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        regRole === 'doctor'
                          ? 'Dr. Name Surname'
                          : 'e.g. Sarah Jenkins'
                      }
                      autoComplete="name"
                      className={inputClass}
                    />
                  </div>
                </label>
              )}

              {/* DOCTOR AUTHORIZATION CODE */}
              {mode === 'register' && regRole === 'doctor' && (
                <div className="p-4 rounded-xl bg-[#FAF4E8] border border-[#E9DEC6] space-y-2">
                  <label className="block text-xs font-semibold text-[#7A5420]">
                    Doctor Authorization ID
                  </label>

                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#B07D34] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                    <input
                      type="text"
                      required
                      value={doctorCode}
                      onChange={(e) => setDoctorCode(e.target.value)}
                      placeholder="Enter clinic-provided ID"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#E1D3B9] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#B07D34] transition-all"
                    />
                  </div>

                  <p className="text-[11px] text-[#8C642A] leading-relaxed">
                    Physician accounts require a valid authorization ID
                    provided by the clinic administrator.
                  </p>
                </div>
              )}

              {/* EMAIL */}
              <label className="block">
                <span className="text-xs font-medium text-slate-600 block mb-1.5">
                  Email Address
                </span>

                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className={inputClass}
                  />
                </div>
              </label>

              {/* PASSWORD */}
              <label className="block">
                <span className="text-xs font-medium text-slate-600 block mb-1.5">
                  Password
                </span>

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'register'
                        ? 'At least 8 characters'
                        : 'Enter your password'
                    }
                    autoComplete={
                      mode === 'register'
                        ? 'new-password'
                        : 'current-password'
                    }
                    className={inputClass}
                  />
                </div>
              </label>

              {/* CONFIRM PASSWORD — REGISTRATION ONLY */}
              {mode === 'register' && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 block mb-1.5">
                    Confirm Password
                  </span>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm your password"
                      autoComplete="new-password"
                      className={inputClass}
                    />
                  </div>
                </label>
              )}

              {/* ERROR MESSAGE */}
              {error && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7EEED] border border-[#DFCAC7] text-[#843631] text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{error}</p>
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-full bg-[#1E4E68] hover:bg-[#163B50] active:scale-[0.99] text-white text-sm font-semibold shadow-[0_12px_24px_-12px_rgba(30,78,104,0.48)] transition-all inline-flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Please wait...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'signin' ? 'Sign In' : 'Create Account'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* FOOTER */}
            <div className="text-center mt-6 pt-5 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                {mode === 'signin' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-[#1E4E68] hover:underline cursor-pointer"
                    >
                      Create Account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-semibold text-[#1E4E68] hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </p>

              <p className="text-[11px] text-slate-400 mt-4 leading-relaxed">
                KidneySense-AI provides clinical decision-support and
                screening, not an autonomous medical diagnosis.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default LoginPage;
