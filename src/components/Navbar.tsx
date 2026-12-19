import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  ExternalLink,
  LogOut,
  Map,
  MessageSquarePlus,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { type ThemePreference, useTheme } from '../context/ThemeContext';
import { FloodNightLogo } from './FloodNightLogo';

export type AppView = 'map' | 'intake' | 'dispatch';

export type ApiEngineState = 'checking' | 'gemini' | 'fallback' | 'offline';

interface NavbarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  activeIncidentCount: number;
  unverifiedCount: number;
  pendingDispatchCount: number;
  actorName?: string | null;
  onLogout?: () => void;
  onOpenPublicReport?: () => void;
  engineState?: ApiEngineState;
  configuredModel?: string;
  onRetryHealth?: () => void;
}

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" strokeWidth={1.65} /> },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onSelectView,
  activeIncidentCount,
  unverifiedCount,
  pendingDispatchCount,
  actorName,
  onLogout,
  onOpenPublicReport,
  engineState: externalEngineState,
  configuredModel: externalConfiguredModel,
  onRetryHealth,
}) => {
  const { themePreference, setThemePreference } = useTheme();
  const [internalEngineState, setInternalEngineState] = useState<ApiEngineState>('checking');
  const [internalModel, setInternalModel] = useState<string>('gemini-3.5-flash-lite');
  const engineState = externalEngineState ?? internalEngineState;
  const configuredModel = externalConfiguredModel ?? internalModel;

  useEffect(() => {
    if (externalEngineState) return;
    let cancelled = false;
    fetch('/api/health', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((data: { ok?: boolean; geminiConfigured?: boolean; model?: string }) => {
        if (cancelled) return;
        setInternalEngineState(data.geminiConfigured ? 'gemini' : 'fallback');
        if (data.model) {
          setInternalModel(data.model);
        }
      })
      .catch(() => {
        if (!cancelled) setInternalEngineState('offline');
      });
    return () => {
      cancelled = true;
    };
  }, [externalEngineState]);

  const navItems: Array<{
    id: AppView;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: 'neutral' | 'warning' | 'primary';
  }> = [
    {
      id: 'map',
      label: 'Live Flood Map',
      mobileLabel: 'Flood Map',
      icon: <Map className="w-3.5 h-3.5" strokeWidth={1.65} />,
      badge: activeIncidentCount,
      badgeTone: 'neutral',
    },
    {
      id: 'intake',
      label: 'Report Intake',
      mobileLabel: 'Intake',
      icon: <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.65} />,
      badge: unverifiedCount > 0 ? unverifiedCount : undefined,
      badgeTone: 'warning',
    },
    {
      id: 'dispatch',
      label: 'Dispatch Approval',
      mobileLabel: 'Dispatch',
      icon: <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.65} />,
      badge: pendingDispatchCount > 0 ? pendingDispatchCount : undefined,
      badgeTone: 'primary',
    },
  ];

  const engineMeta =
    engineState === 'gemini'
      ? {
          dot: 'bg-[#4A6B5D] dark:bg-[#88A995]',
          label: `Gemini (${configuredModel})`,
          shortLabel: 'Gemini AI',
          pill: 'bg-[#E8F1EC] border-[#4A6B5D]/25 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/35 dark:text-[#9CC0AA]',
        }
      : engineState === 'fallback'
        ? {
            dot: 'bg-[#C18A32] dark:bg-[#D6A146]',
            label: 'Deterministic Engine',
            shortLabel: 'Fallback AI',
            pill: 'bg-[#FEF5E4] border-[#C18A32]/30 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/40 dark:text-[#E6B96C]',
          }
        : engineState === 'offline'
          ? {
              dot: 'bg-[#B85D43] dark:bg-[#D17B62]',
              label: 'Triage API Offline',
              shortLabel: 'API Offline',
              pill: 'bg-[#F8ECE8] border-[#B85D43]/30 text-[#9A3F29] dark:bg-[#2E201C] dark:border-[#D17B62]/40 dark:text-[#E59B85]',
            }
          : {
              dot: 'bg-[#848B87]',
              label: 'Checking AI...',
              shortLabel: 'Checking...',
              pill: 'bg-[#FAF8F4] border-[#E6E2DA] text-[#5C6460] dark:bg-[#1B211E] dark:border-[#343D37] dark:text-[#A6B0A9]',
            };

  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF] dark:bg-[#222925] border-b border-[#E6E2DA] dark:border-[#343D37] safe-top">
      <div className="max-w-[1680px] mx-auto px-2.5 sm:px-5 py-2 sm:py-0 sm:h-[52px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-3">
        {/* Left: Distinctive Logo + Officer Descriptor */}
        <div className="flex items-center gap-2 shrink-0">
          <FloodNightLogo size={28} className="shrink-0" />
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-[13.5px] sm:text-[15px] tracking-tight text-[#1E2321] dark:text-[#F0F1EC]">
              Flood Night
            </span>
            <span className="hidden 2xl:inline-block h-3.5 w-px bg-[#E6E2DA] dark:bg-[#343D37]" />
            <span className="hidden 2xl:inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[#5C6460] dark:text-[#A6B0A9] tracking-tight">
              OFFICER COMMAND
            </span>
          </div>
        </div>

        {/* Mobile Right Controls: Compact Theme Toggle + Engine Badge + Logout */}
        <div className="sm:hidden flex items-center gap-1 shrink-0">
          <div
            role="group"
            aria-label="Color theme"
            className="inline-flex items-center rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-0.5"
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemePreference(opt.id)}
                  aria-label={`Theme: ${opt.label}`}
                  aria-pressed={active}
                  title={`Theme: ${opt.label}`}
                  className={`p-1 rounded cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] ${
                    active
                      ? 'bg-[#FFFFFF] dark:bg-[#222925] text-[#4A6B5D] dark:text-[#88A995] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                  }`}
                >
                  {opt.icon}
                </button>
              );
            })}
          </div>

          <div
            title={engineMeta.label}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-mono-tech ${engineMeta.pill}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${engineMeta.dot}`} aria-hidden="true" />
            <span>{engineMeta.shortLabel}</span>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Sign out officer session"
              aria-label="Sign out officer session"
              className="p-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Center: Primary 3-Page Officer Navigation */}
        <nav
          aria-label="Primary Workspaces"
          className="order-3 sm:order-2 w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] p-0.5 rounded-md"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded text-[11px] sm:text-[12.5px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] cursor-pointer whitespace-nowrap min-w-0 ${
                  isActive
                    ? 'bg-[#FFFFFF] dark:bg-[#222925] text-[#1E2321] dark:text-[#F0F1EC] border border-[#E6E2DA] dark:border-[#343D37] shadow-[0_1px_2px_rgba(30,35,33,0.06)]'
                    : 'text-[#5C6460] dark:text-[#A6B0A9] border border-transparent hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                }`}
              >
                <span
                  className={`shrink-0 ${
                    isActive
                      ? 'text-[#4A6B5D] dark:text-[#88A995]'
                      : 'text-[#848B87] dark:text-[#7C8780]'
                  }`}
                >
                  {item.icon}
                </span>
                <span className="hidden md:inline truncate">{item.label}</span>
                <span className="md:hidden truncate">{item.mobileLabel}</span>
                {item.badge !== undefined && (
                  <span
                    className={`hidden min-[410px]:inline font-mono-tech text-[10px] px-1.5 py-[1px] rounded shrink-0 font-semibold ${
                      isActive
                        ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
                        : item.badgeTone === 'warning'
                          ? 'bg-[#FEF5E4] text-[#8F6114] border border-[#C18A32]/30 dark:bg-[#2B2417] dark:text-[#E6B96C] dark:border-[#D6A146]/40'
                          : 'bg-[#ECE9E1] text-[#1E2321] border border-[#D8D3C8] dark:bg-[#28312C] dark:text-[#F0F1EC] dark:border-[#343D37]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Public Portal Shortcut + Theme Toggle + Officer Identity + Engine Pill */}
        <div className="order-2 sm:order-3 hidden sm:flex items-center gap-1.5 shrink-0">
          {onOpenPublicReport && (
            <a
              href="/report"
              target="_blank"
              rel="noopener noreferrer"
              title="Open public citizen /report portal"
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:border-[#4A6B5D] text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]"
            >
              <span>/report</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <div
            role="group"
            aria-label="Color theme"
            className="inline-flex items-center rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-0.5"
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemePreference(opt.id)}
                  aria-label={`Theme: ${opt.label}`}
                  aria-pressed={active}
                  title={`Theme: ${opt.label}`}
                  className={`inline-flex items-center gap-1 px-1.5 xl:px-2 py-1 rounded text-[11px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] ${
                    active
                      ? 'bg-[#FFFFFF] dark:bg-[#222925] text-[#1E2321] dark:text-[#F0F1EC] border border-[#E6E2DA] dark:border-[#343D37] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'border border-transparent text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                  }`}
                >
                  <span className={active ? 'text-[#4A6B5D] dark:text-[#88A995]' : ''}>
                    {opt.icon}
                  </span>
                  <span className="hidden xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {actorName && (
            <div
              title={`Signed in as ${actorName}`}
              className="hidden xl:inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#1B211E] text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] max-w-[165px]"
            >
              <ShieldCheck
                className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995] shrink-0"
                strokeWidth={1.65}
              />
              <span className="truncate">{actorName}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRetryHealth}
            title={`${engineMeta.label}${onRetryHealth ? ' (click to refresh status)' : ''}`}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-mono-tech shrink-0 cursor-pointer ${engineMeta.pill}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${engineMeta.dot}`} aria-hidden="true" />
            <span className="hidden 2xl:inline">{engineMeta.label}</span>
            <span className="2xl:hidden">{engineMeta.shortLabel}</span>
          </button>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Sign out officer session"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:border-[#B85D43]/40 text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#9A3F29] dark:hover:text-[#E59B85] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
