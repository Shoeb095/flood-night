import React, { useEffect, useState } from 'react';
import { ClipboardCheck, Map, MessageSquarePlus, ShieldCheck } from 'lucide-react';
import { FloodNightLogo } from './FloodNightLogo';

export type AppView = 'map' | 'intake' | 'dispatch';

export type ApiEngineState = 'checking' | 'gemini' | 'fallback' | 'offline';

interface NavbarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  activeIncidentCount: number;
  unverifiedCount: number;
  pendingDispatchCount: number;
  engineState?: ApiEngineState;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onSelectView,
  activeIncidentCount,
  unverifiedCount,
  pendingDispatchCount,
  engineState: externalEngineState,
}) => {
  const [internalEngineState, setInternalEngineState] = useState<ApiEngineState>('checking');
  const engineState = externalEngineState ?? internalEngineState;

  useEffect(() => {
    if (externalEngineState) return;
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((data: { ok?: boolean; geminiConfigured?: boolean }) => {
        if (cancelled) return;
        setInternalEngineState(data.geminiConfigured ? 'gemini' : 'fallback');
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
      label: 'Command Centre',
      mobileLabel: 'Command',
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
      label: 'Dispatch Intelligence',
      mobileLabel: 'Dispatch',
      icon: <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.65} />,
      badge: pendingDispatchCount > 0 ? pendingDispatchCount : undefined,
      badgeTone: 'primary',
    },
  ];

  const engineMeta =
    engineState === 'gemini'
      ? {
          dot: 'bg-[#4A6B5D]',
          label: 'Gemini 2.5 Flash',
          shortLabel: 'Gemini AI',
          pill: 'bg-[#E8F1EC] border-[#4A6B5D]/25 text-[#2F5A45]',
        }
      : engineState === 'fallback'
        ? {
            dot: 'bg-[#C18A32]',
            label: 'Deterministic Engine',
            shortLabel: 'Fallback AI',
            pill: 'bg-[#FEF5E4] border-[#C18A32]/30 text-[#8F6114]',
          }
        : engineState === 'offline'
          ? {
              dot: 'bg-[#B85D43]',
              label: 'Triage API Offline',
              shortLabel: 'API Offline',
              pill: 'bg-[#F8ECE8] border-[#B85D43]/30 text-[#9A3F29]',
            }
          : {
              dot: 'bg-[#848B87]',
              label: 'Checking AI...',
              shortLabel: 'Checking...',
              pill: 'bg-[#FAF8F4] border-[#E6E2DA] text-[#5C6460]',
            };

  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E6E2DA] safe-top">
      <div className="max-w-[1680px] mx-auto px-2.5 sm:px-5 py-2 sm:py-0 sm:h-[52px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-3">
        {/* Left: Distinctive Logo + Civic Sector Descriptor */}
        <div className="flex items-center gap-2 shrink-0">
          <FloodNightLogo size={28} className="shrink-0" />
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-[14px] sm:text-[15px] tracking-tight text-[#1E2321]">
              Flood Night
            </span>
            <span className="hidden xl:inline-block h-3.5 w-px bg-[#E6E2DA]" aria-hidden="true" />
            <span className="hidden xl:inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[#5C6460] tracking-tight">
              HYD-EAST // SECTOR 04
            </span>
          </div>
        </div>

        {/* Mobile Right Engine Badge (hidden on sm+ where full right block shows) */}
        <div
          className={`sm:hidden inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono-tech ${engineMeta.pill}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${engineMeta.dot}`} aria-hidden="true" />
          <span>{engineMeta.shortLabel}</span>
        </div>

        {/* Center: Primary 3-Page Navigation (full-width row on mobile so nothing overflows) */}
        <nav
          aria-label="Primary Workspaces"
          className="order-3 sm:order-2 w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 bg-[#FAF8F4] border border-[#E6E2DA] p-0.5 rounded-md"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3 py-1.5 rounded text-[10.5px] sm:text-[12.5px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] cursor-pointer whitespace-nowrap min-w-0 ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#1E2321] border border-[#E6E2DA] shadow-[0_1px_2px_rgba(30,35,33,0.05)]'
                    : 'text-[#5C6460] border border-transparent hover:text-[#1E2321]'
                }`}
              >
                <span className={`shrink-0 ${isActive ? 'text-[#4A6B5D]' : 'text-[#848B87]'}`}>
                  {item.icon}
                </span>
                <span className="hidden lg:inline truncate">{item.label}</span>
                <span className="lg:hidden truncate">{item.mobileLabel}</span>
                {item.badge !== undefined && (
                  <span
                    className={`font-mono-tech text-[10px] px-1.5 py-[1px] rounded shrink-0 font-semibold ${
                      isActive
                        ? 'bg-[#4A6B5D] text-[#FFFFFF]'
                        : item.badgeTone === 'warning'
                          ? 'bg-[#FEF5E4] text-[#8F6114] border border-[#C18A32]/30'
                          : 'bg-[#ECE9E1] text-[#1E2321] border border-[#D8D3C8]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Operational Safeguard & Live Engine Indicator (sm+/lg+) */}
        <div className="order-2 sm:order-3 hidden sm:flex items-center gap-2 shrink-0">
          <div
            title="Every rescue dispatch requires explicit human officer confirmation"
            className="hidden lg:inline-flex items-center gap-1.5 px-2 py-1 rounded border border-[#E6E2DA] bg-[#FAF8F4] text-[11px] font-medium text-[#5C6460]"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#4A6B5D]" strokeWidth={1.65} />
            <span>Officer Approval Gate</span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-mono-tech ${engineMeta.pill}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${engineMeta.dot}`} aria-hidden="true" />
            <span className="hidden lg:inline">{engineMeta.label}</span>
            <span className="lg:hidden">{engineMeta.shortLabel}</span>
          </div>
        </div>
      </div>
    </header>
  );
};
