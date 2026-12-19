import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { OfficerAuthGate } from './components/OfficerAuthGate';
import { PublicCitizenReportPage } from './components/PublicCitizenReportPage';
import { ThemeProvider } from './context/ThemeContext';

const OfficerCommandShell = React.lazy(() => import('./components/OfficerCommandShell'));

type AppRoute = 'citizen' | 'officer';

function resolveRouteFromLocation(): AppRoute {
  try {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    const viewParam = new URLSearchParams(window.location.search).get('view');
    if (
      pathname === '/officer' ||
      pathname.startsWith('/officer/') ||
      viewParam === 'officer'
    ) {
      return 'officer';
    }
  } catch {
    // Ignore URL errors
  }
  // Both `/` and `/report` immediately serve the simple Public Citizen Reporting Homepage
  return 'citizen';
}

const RouterShell: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>(() => resolveRouteFromLocation());

  const navigateTo = useCallback((path: string) => {
    try {
      window.history.pushState({}, '', path);
    } catch {
      // Fallback
    }
    setRoute(resolveRouteFromLocation());
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePop = () => setRoute(resolveRouteFromLocation());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    if (route === 'citizen' && new URLSearchParams(window.location.search).get('view') === 'citizen') {
      try {
        window.history.replaceState({}, '', '/report');
      } catch {
        // Ignore
      }
    }

    const origin = window.location.origin;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      const targetPath =
        route === 'officer' ? '/officer' : pathname === '/report' ? '/report' : '/';
      canonical.setAttribute('href', `${origin}${targetPath}`);
    }

    if (route === 'officer') {
      document.title = 'Officer Command Dashboard — Flood Night';
    } else {
      document.title = 'Flood Night — Report a Flood Emergency';
    }
  }, [route]);

  if (route === 'officer') {
    return (
      <OfficerAuthGate onNavigatePublic={navigateTo}>
        {({ session, onLogout, onSessionExpired }) => (
          <Suspense
            fallback={
              <div className="min-h-[100dvh] flex items-center justify-center bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC]">
                <div className="flex items-center gap-2.5 text-sm font-medium">
                  <Loader2 className="w-5 h-5 animate-spin text-[#4A6B5D] dark:text-[#88A995]" />
                  <span>Loading Officer Command Centre…</span>
                </div>
              </div>
            }
          >
            <OfficerCommandShell
              session={session}
              onLogout={onLogout}
              onSessionExpired={onSessionExpired}
              onNavigatePublic={navigateTo}
            />
          </Suspense>
        )}
      </OfficerAuthGate>
    );
  }

  return <PublicCitizenReportPage onOpenOfficerPortal={() => navigateTo('/officer')} />;
};

export function App() {
  return (
    <ThemeProvider>
      <RouterShell />
    </ThemeProvider>
  );
}

export default App;
