import { LogOut, Search, UserRound } from 'lucide-react';
import type { UserSession } from '../types';

export type AppView =
  | 'home'
  | 'guide'
  | 'appointments'
  | 'dialysis'
  | 'login'
  | 'patient'
  | 'doctor';

interface TopNavProps {
  activeView: AppView;
  session: UserSession | null;
  canAccessDialysis: boolean;
  onChangeView: (view: AppView) => void;
  onSignOut: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

export function TopNav({
  activeView,
  session,
  canAccessDialysis,
  onChangeView,
  onSignOut,
  searchQuery,
  onSearchChange,
}: TopNavProps) {
  const isDoctorPortal = session?.role === 'doctor' && activeView === 'doctor';
  const isPatient = session?.role === 'patient';
  const isDoctor = session?.role === 'doctor';
  const showDialysisNav = Boolean(session && (isDoctor || canAccessDialysis));

  return (
    <header className="w-full px-4 sm:px-6 lg:px-10 pt-5 pb-3">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-6">
        {/* Brand Zone */}
        <button
          type="button"
          onClick={() => onChangeView('home')}
          className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E68] rounded-xl pr-2 cursor-pointer"
          aria-label="KidneySense Home"
        >
          <svg
            viewBox="0 0 32 32"
            className="w-8 h-8 shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <rect x="11" y="2" width="10" height="28" rx="4" fill="#3A7696" fillOpacity="0.9" />
            <rect x="2" y="11" width="28" height="10" rx="4" fill="#1E4E68" fillOpacity="0.92" />
            <path
              d="M16 9.5L17.9 14.1L22.5 16L17.9 17.9L16 22.5L14.1 17.9L9.5 16L14.1 14.1L16 9.5Z"
              fill="#FFFFFF"
            />
          </svg>
          <span className="text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            KidneySense
          </span>
        </button>

        {/* Center Navigation — Strictly isolated by authenticated role & dialysis eligibility */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1">
          {!session ? (
            <div className="flex items-center gap-7 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => onChangeView('home')}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'home' ? 'text-[#1E4E68] font-semibold' : 'hover:text-slate-900'
                }`}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onChangeView('guide')}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'guide' ? 'text-[#1E4E68] font-semibold' : 'hover:text-slate-900'
                }`}
              >
                How it works
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-200/65 border border-white/70">
              <button
                type="button"
                onClick={() => onChangeView('home')}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'home'
                    ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Home
              </button>

              {isPatient && (
                <button
                  type="button"
                  onClick={() => onChangeView('patient')}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'patient'
                      ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  Patient Portal
                </button>
              )}

              {isDoctor && (
                <button
                  type="button"
                  onClick={() => onChangeView('doctor')}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'doctor'
                      ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  Doctor Portal
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeView('appointments')}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'appointments'
                    ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Appointments
              </button>

              {showDialysisNav && (
                <button
                  type="button"
                  onClick={() => onChangeView('dialysis')}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'dialysis'
                      ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  Dialysis
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeView('guide')}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'guide'
                    ? 'bg-[#1E4E68] text-white shadow-[0_8px_18px_-8px_rgba(30,78,104,0.45)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                How it works
              </button>
            </div>
          )}
        </nav>

        {/* Right Zone — Search visible ONLY to doctors inside Doctor Portal */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isDoctorPortal && (
            <div className="relative hidden sm:block w-48 lg:w-56">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search patients..."
                aria-label="Search patients"
                className="w-full h-10 pl-4 pr-9 rounded-full bg-white text-sm text-slate-800 placeholder:text-slate-400 border border-slate-200/70 shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] focus:outline-none focus:ring-2 focus:ring-[#1E4E68]/25 focus:border-[#1E4E68] transition-all"
              />
              <Search
                className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          )}

          {session ? (
            <div className="flex items-center gap-2">
              <span className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200/70 text-xs font-medium text-slate-700 whitespace-nowrap">
                <span className="capitalize text-[#1E4E68] font-semibold">{session.role}</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="max-w-[120px] truncate">{session.name}</span>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-white hover:bg-[#F7EEED] hover:text-[#843631] hover:border-[#DFCAC7] text-slate-600 border border-slate-200/70 text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onChangeView('login')}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(30,78,104,0.48)] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserRound className="w-4 h-4" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation — Strictly role-isolated & dialysis-gated */}
      <div className="flex md:hidden items-center justify-center mt-3 overflow-x-auto">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-200/65 border border-white/70">
          <button
            type="button"
            onClick={() => onChangeView('home')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
              activeView === 'home' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
            }`}
          >
            Home
          </button>
          {isPatient && (
            <button
              type="button"
              onClick={() => onChangeView('patient')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === 'patient' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
              }`}
            >
              Portal
            </button>
          )}
          {isDoctor && (
            <button
              type="button"
              onClick={() => onChangeView('doctor')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === 'doctor' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
              }`}
            >
              Portal
            </button>
          )}
          {session && (
            <button
              type="button"
              onClick={() => onChangeView('appointments')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === 'appointments' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
              }`}
            >
              Visits
            </button>
          )}
          {showDialysisNav && (
            <button
              type="button"
              onClick={() => onChangeView('dialysis')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeView === 'dialysis' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
              }`}
            >
              Dialysis
            </button>
          )}
          <button
            type="button"
            onClick={() => onChangeView('guide')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer ${
              activeView === 'guide' ? 'bg-[#1E4E68] text-white' : 'text-slate-600'
            }`}
          >
            Guide
          </button>
        </div>
      </div>
    </header>
  );
}
