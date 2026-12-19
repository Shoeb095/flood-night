import React, { useState } from 'react';
import { FloodProvider, useFlood } from '../context/FloodContext';
import type { IntakeDraft, OfficerSessionInfo } from '../types/flood';
import { DispatchApprovalView } from './DispatchApprovalView';
import { FloodMapView } from './FloodMapView';
import { Footer } from './Footer';
import { Navbar, type AppView } from './Navbar';
import { ReportIntakeView } from './ReportIntakeView';

interface OfficerShellProps {
  session: OfficerSessionInfo;
  onLogout: () => Promise<void>;
  onSessionExpired: () => void;
  onNavigatePublic: (path: string) => void;
}

const OfficerInnerWorkspace: React.FC<{
  actorName: string;
  onLogout: () => Promise<void>;
  onOpenPublicReport: () => void;
}> = ({ actorName, onLogout, onOpenPublicReport }) => {
  const {
    clusters,
    unverifiedReports,
    setSelectedClusterId,
    apiEngineState,
    activeGeminiModel,
    refreshApiHealth,
  } = useFlood();
  const [activeView, setActiveView] = useState<AppView>('map');
  const [dispatchHighlightId, setDispatchHighlightId] = useState<string | null>(null);
  const [intakeDraft, setIntakeDraft] = useState<IntakeDraft | null>(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  const pendingDispatchCount = clusters.filter(
    (c) =>
      c.status !== 'Approved / Dispatched' &&
      !c.isClosed &&
      !c.isFalseReport
  ).length;

  const handleGoToDispatch = (clusterId: string) => {
    setDispatchHighlightId(clusterId || null);
    setActiveView('dispatch');
  };

  const handleGoToIntake = (draft?: IntakeDraft) => {
    setIntakeDraft(draft ?? null);
    setSelectedSubmissionId(null);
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
        actorName={actorName}
        onLogout={onLogout}
        onOpenPublicReport={onOpenPublicReport}
        engineState={apiEngineState}
        configuredModel={activeGeminiModel}
        onRetryHealth={() => void refreshApiHealth()}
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
            selectedSubmissionId={selectedSubmissionId}
            onSelectSubmissionId={setSelectedSubmissionId}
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

export const OfficerCommandShell: React.FC<OfficerShellProps> = ({
  session,
  onLogout,
  onSessionExpired,
  onNavigatePublic,
}) => {
  return (
    <FloodProvider
      actorName={session.actor || 'Duty Officer'}
      onUnauthorized={onSessionExpired}
    >
      <OfficerInnerWorkspace
        actorName={session.actor || 'Duty Officer'}
        onLogout={onLogout}
        onOpenPublicReport={() => onNavigatePublic('/report')}
      />
    </FloodProvider>
  );
};

export default OfficerCommandShell;
