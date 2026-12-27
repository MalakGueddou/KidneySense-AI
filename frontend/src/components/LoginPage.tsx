import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Mail,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { UserRole, UserSession } from '../types';
import { createUserSession } from '../services/authApi';

export const BILATERAL_KIDNEYS_IMAGE_URL =
  '/src/assets/images/kidneys_pair_transparent.png';

interface LoginPageProps {
  preferredRole?: UserRole | null;
  onAuthenticated: (session: UserSession) => void;
  onBackHome: () => void;
}

export function LoginPage({
  preferredRole = null,
  onAuthenticated,
  onBackHome,
}: LoginPageProps) {
  const [step, setStep] = useState<'credentials' | 'role'>('credentials');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleCredentialsSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.trim().length < 4) {
      setError('Please enter your password (at least 4 characters).');
      return;
    }
    setError(null);
    // Move cleanly to explicit Patient vs Doctor role selection after login
    setStep('role');
  };

  const handleSelectRole = (role: UserRole) => {
    const session = createUserSession(name, email, role);
    onAuthenticated(session);
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 animate-nephro-in">
      <div className="nephro-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_28px_64px_-30px_rgba(15,23,42,0.16)] border-white">
        {/* Left Calm Visual Side with Paired 3D Kidneys */}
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
              src={BILATERAL_KIDNEYS_IMAGE_URL}
              alt="Symmetrical pair of photorealistic 3D human kidneys"
              referrerPolicy="no-referrer"
              className="w-60 sm:w-72 aspect-square object-contain"
            />
            <h2 className="text-xl font-bold text-slate-900 mt-4">
              Kidneys Decoded<span className="text-[#1E4E68]">.</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed mt-1.5 max-w-xs">
              One secure place — warm, clear explanations for patients and focused tracking tools
              for doctors.
            </p>
          </div>

          <div className="text-[11px] text-slate-400 text-center">
            Private, role-based workspace
          </div>
        </div>

        {/* Right Sign In & Role Selection Form */}
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center bg-white">
          {step === 'credentials' ? (
            <div className="max-w-md w-full mx-auto">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-[#1E4E68]">
                WELCOME TO KIDNEYSENSE
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 mt-2">
                Sign in to continue
              </h1>
              <p className="text-sm text-slate-500 mt-1.5">
                After signing in, you will choose whether to enter as a{' '}
                <strong className="text-slate-700">Patient</strong> or a{' '}
                <strong className="text-slate-700">Doctor</strong>.
              </p>

              <form onSubmit={handleCredentialsSubmit} className="mt-7 space-y-4">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 block mb-1.5">
                    Full name (optional)
                  </span>
                  <div className="relative">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sarah Jenkins or Dr. Elena Rostova"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 transition-all"
                    />
                    <UserRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 block mb-1.5">
                    Email address
                  </span>
                  <div className="relative">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 transition-all"
                    />
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 block mb-1.5">
                    Password
                  </span>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 transition-all"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </label>

                {error && (
                  <p className="text-xs font-medium text-[#843631] bg-[#F7EEED] border border-[#DFCAC7] rounded-xl px-3.5 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full h-12 rounded-full bg-[#1E4E68] hover:bg-[#163B50] active:scale-[0.99] text-white text-sm font-semibold shadow-[0_12px_24px_-12px_rgba(30,78,104,0.48)] transition-all inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  <span>Sign in</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-[11px] text-slate-400 text-center mt-5">
                You will select your role (Patient or Doctor) on the next step.
              </p>
            </div>
          ) : (
            <div className="max-w-lg w-full mx-auto animate-nephro-in">
              <button
                type="button"
                onClick={() => setStep('credentials')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change account</span>
              </button>

              <span className="text-[11px] font-semibold tracking-[0.12em] text-[#1E4E68] block">
                STEP 2 OF 2
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 mt-1.5">
                How are you joining today?
              </h1>
              <p className="text-sm text-slate-500 mt-1.5">
                Signed in as <strong className="text-slate-800">{email}</strong>. Choose your
                workspace below to continue.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-7">
                <button
                  type="button"
                  onClick={() => handleSelectRole('patient')}
                  className={`group text-left p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between min-h-[180px] ${
                    preferredRole === 'patient'
                      ? 'bg-[#EBF2F6] border-[#1E4E68]/50 shadow-[0_12px_24px_-16px_rgba(30,78,104,0.35)]'
                      : 'bg-slate-50/70 border-slate-200/80 hover:bg-[#EBF2F6]/70 hover:border-[#9BB7C7]'
                  }`}
                >
                  <span className="w-11 h-11 rounded-2xl bg-[#1E4E68] text-white flex items-center justify-center shadow-sm">
                    <UserRound className="w-5 h-5" />
                  </span>
                  <div className="mt-5">
                    <div className="text-base font-bold text-slate-900 flex items-center justify-between gap-2">
                      <span>I am a Patient</span>
                      <ArrowRight className="w-4 h-4 text-[#1E4E68] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed mt-1.5">
                      Enter your lab results and read calm, plain-language explanations made for
                      everyone.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectRole('doctor')}
                  className={`group text-left p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between min-h-[180px] ${
                    preferredRole === 'doctor'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-[0_12px_24px_-14px_rgba(15,23,42,0.55)]'
                      : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-900 hover:border-slate-900 hover:text-white'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm transition-colors ${
                      preferredRole === 'doctor'
                        ? 'bg-white text-slate-900'
                        : 'bg-slate-900 text-white group-hover:bg-white group-hover:text-slate-900'
                    }`}
                  >
                    <Stethoscope className="w-5 h-5" />
                  </span>
                  <div className="mt-5">
                    <div className="text-base font-bold flex items-center justify-between gap-2">
                      <span>I am a Doctor</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p
                      className={`text-xs leading-relaxed mt-1.5 transition-colors ${
                        preferredRole === 'doctor'
                          ? 'text-slate-300'
                          : 'text-slate-500 group-hover:text-slate-300'
                      }`}
                    >
                      Review monitored patients, track lab progression, and save clinical follow-up
                      notes.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
