import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { OfficerSessionInfo } from '../types/flood';
import { FloodNightLogo } from './FloodNightLogo';

interface OfficerAuthGateProps {
  onNavigatePublic: (path: string) => void;
  children: (props: {
    session: OfficerSessionInfo;
    onLogout: () => Promise<void>;
    onSessionExpired: () => void;
  }) => React.ReactNode;
}

const TOKEN_STORAGE_KEY = 'flood_night_officer_token';

function readStoredTokenHeader(): Record<string, string> {
  try {
    const t = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (t) return { Authorization: `Bearer ${t}` };
  } catch {
    // Ignore
  }
  return {};
}

export const OfficerAuthGate: React.FC<OfficerAuthGateProps> = ({
  onNavigatePublic,
  children,
}) => {
  const [session, setSession] = useState<OfficerSessionInfo | null>(null);
  const [checking, setChecking] = useState(true);

  const [actor, setActor] = useState('Sector 04 Duty Officer');
  const [badgeId, setBadgeId] = useState('');
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/officer/session', {
        credentials: 'same-origin',
        headers: { ...readStoredTokenHeader() },
      });
      if (res.ok) {
        const data = (await res.json()) as OfficerSessionInfo;
        setSession(data);
      } else {
        setSession({
          authenticated: false,
          actor: null,
          badgeId: null,
          customPasscodeConfigured: false,
        });
      }
    } catch {
      setSession({
        authenticated: false,
        actor: null,
        badgeId: null,
        customPasscodeConfigured: false,
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanedActor = actor.trim();
    if (cleanedActor.length < 2) {
      setErrorMsg('Enter your Officer Name or Duty Desk role to attribute audit actions.');
      return;
    }
    if (!passcode.trim()) {
      setErrorMsg('Enter the server Officer Access Code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/officer/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor: cleanedActor,
          badgeId: badgeId.trim() || undefined,
          passcode,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        authenticated?: boolean;
        actor?: string;
        badgeId?: string | null;
        customPasscodeConfigured?: boolean;
        token?: string;
      };

      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || 'Authentication failed.');
      }

      if (data.token) {
        try {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        } catch {
          // Ignore storage restrictions
        }
      }

      setPasscode('');
      setSession({
        authenticated: true,
        actor: data.actor ?? cleanedActor,
        badgeId: data.badgeId ?? null,
        customPasscodeConfigured: Boolean(data.customPasscodeConfigured),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify officer credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore
    }
    try {
      await fetch('/api/officer/session', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
    } catch {
      // Ignore network errors on logout
    }
    setSession((prev) => ({
      authenticated: false,
      actor: null,
      badgeId: null,
      customPasscodeConfigured: prev?.customPasscodeConfigured ?? false,
    }));
  };

  const handleSessionExpired = () => {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSession((prev) => ({
      authenticated: false,
      actor: null,
      badgeId: null,
      customPasscodeConfigured: prev?.customPasscodeConfigured ?? false,
    }));
    setErrorMsg('Officer session expired or unauthorized. Please sign in again.');
  };

  if (checking) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] p-4">
        <div className="flex items-center gap-2.5 text-[14px] font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-[#4A6B5D] dark:text-[#88A995]" />
          <span>Verifying officer command session…</span>
        </div>
      </div>
    );
  }

  if (session?.authenticated && session.actor) {
    return <>{children({ session, onLogout: handleLogout, onSessionExpired: handleSessionExpired })}</>;
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] p-4 safe-top safe-bottom">
      <div className="max-w-[460px] w-full mx-auto pt-8 sm:pt-14 space-y-5">
        <div className="flex items-center justify-between">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePublic('/');
            }}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]"
          >
            <ArrowLeft className="w-4 h-4" />
            Citizen Reporting Portal
          </a>
        </div>

        <section className="rounded-lg border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <FloodNightLogo size={34} />
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-tech uppercase tracking-wider text-[#9A3F29] dark:text-[#E59B85] font-semibold">
                <Lock className="w-3 h-3" />
                Restricted Officer Access
              </span>
              <h1 className="font-display text-[20px] font-bold text-[#1E2321] dark:text-[#F0F1EC]">
                Flood Night Command Dashboard
              </h1>
            </div>
          </div>

          <p className="text-[13px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
            Sign in to view citizen contact callbacks, inspect Gemini verification signals, resolve
            contradictions, and authorise rescue dispatches. Every action is recorded under your
            duty officer identity.
          </p>

          {session && !session.customPasscodeConfigured && (
            <div className="p-3 rounded border border-[#C18A32]/40 dark:border-[#D6A146]/45 bg-[#FEF5E4] dark:bg-[#2B2417] text-[12px] text-[#8F6114] dark:text-[#E6B96C]">
              <strong>Configuration note:</strong> Server environment variable{' '}
              <code className="font-mono-tech">OFFICER_ACCESS_CODE</code> is not set; using default
              evaluator code from repository setup docs until configured in Vercel/env.
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded border border-[#B85D43]/40 bg-[#F8ECE8] dark:bg-[#2E201C] text-[12.5px] text-[#9A3F29] dark:text-[#E59B85]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="officer-actor"
                className="block text-[13px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1"
              >
                Duty Officer Name / Desk ID *
              </label>
              <input
                id="officer-actor"
                type="text"
                required
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                placeholder="e.g., Insp. K. Rao — Sector 04"
                className="w-full min-h-[44px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] sm:text-[14px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
              />
            </div>

            <div>
              <label
                htmlFor="officer-badge"
                className="block text-[13px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1"
              >
                Shift / Badge Reference (optional)
              </label>
              <input
                id="officer-badge"
                type="text"
                value={badgeId}
                onChange={(e) => setBadgeId(e.target.value)}
                placeholder="e.g., GHMC-EOC-04"
                className="w-full min-h-[44px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] sm:text-[14px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
              />
            </div>

            <div>
              <label
                htmlFor="officer-passcode"
                className="block text-[13px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1"
              >
                Officer Access Code *
              </label>
              <input
                id="officer-passcode"
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter server OFFICER_ACCESS_CODE"
                className="w-full min-h-[44px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] sm:text-[14px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769884] text-white dark:text-[#141916] text-[14px] font-semibold disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying Access…
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Unlock Officer Command Centre
                </>
              )}
            </button>
          </form>
        </section>
      </div>

      <footer className="max-w-[460px] w-full mx-auto pt-6 pb-2 text-center text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9]">
        Unauthenticated requests to <code className="font-mono-tech">/api/state</code> and officer
        endpoints are blocked server-side (`401 Unauthorized`).
      </footer>
    </div>
  );
};
