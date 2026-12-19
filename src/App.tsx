import React, { useState } from 'react';
import { DispatchApprovalView } from './components/DispatchApprovalView';
import { FloodMapView } from './components/FloodMapView';
import { Footer } from './components/Footer';
import { Navbar, type AppView } from './components/Navbar';
import { ReportIntakeView } from './components/ReportIntakeView';
import { FloodProvider, useFlood } from './context/FloodContext';
import { ThemeProvider } from './context/ThemeContext';
import type { IntakeDraft } from './types/flood';

const FloodNightShell: React.FC = () => {
  const { clusters, unverifiedReports, setSelectedClusterId } = useFlood();
  const [activeView, setActiveView] = useState<AppView>('map');
  const [dispatchHighlightId, setDispatchHighlightId] = useState<string | null>(null);
  const [intakeDraft, setIntakeDraft] = useState<IntakeDraft | null>(null);

  const pendingDispatchCount = clusters.filter(
    (c) => c.status !== 'Approved / Dispatched'
  ).length;

  const handleGoToDispatch = (clusterId: string) => {
    setDispatchHighlightId(clusterId || null);
    setActiveView('dispatch');
  };

  const handleGoToIntake = (draft?: IntakeDraft) => {
    setIntakeDraft(draft ?? null);
    setActiveView('intake');
  };

  const handleOpenClusterOnMap = (clusterId: string | null) => {
    if (clusterId) {
      setSelectedClusterId(clusterId);
    }
    setActiveView('map');
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] safe-bottom">
      <Navbar
        activeView={activeView}
        onSelectView={setActiveView}
        activeIncidentCount={clusters.length}
        unverifiedCount={unverifiedReports.length}
        pendingDispatchCount={pendingDispatchCount}
      />

      <main className="flex-1 max-w-[1680px] w-full mx-auto px-3 sm:px-5 pt-3 sm:pt-3.5">
        {activeView === 'map' && (
          <FloodMapView
            onGoToDispatch={handleGoToDispatch}
            onGoToIntake={handleGoToIntake}
          />
        )}
        {activeView === 'intake' && (
          <ReportIntakeView
            onOpenClusterOnMap={handleOpenClusterOnMap}
            onGoToDispatch={handleGoToDispatch}
            initialDraft={intakeDraft}
            onClearDraft={() => setIntakeDraft(null)}
          />
        )}
        {activeView === 'dispatch' && (
          <DispatchApprovalView
            highlightedClusterId={dispatchHighlightId}
            onOpenClusterOnMap={handleOpenClusterOnMap}
          />
        )}
      </main>

      <Footer />
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <FloodProvider>
        <FloodNightShell />
      </FloodProvider>
    </ThemeProvider>
  );
}

export default App;
