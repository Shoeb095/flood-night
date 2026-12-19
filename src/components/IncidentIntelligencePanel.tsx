import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Globe,
  HelpCircle,
  MapPin,
  MessageCircle,
  PanelRightClose,
  Phone,
  Radio,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import type { IncidentCluster, ReportChannel } from '../types/flood';
import { buildDispatchRecommendations } from '../utils/triageLogic';
import { deriveClusterVerificationStatus } from '../utils/trustVerification';
import { ReliabilityGauge } from './ReliabilityGauge';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

interface IncidentIntelligencePanelProps {
  cluster: IncidentCluster | null;
  onGoToDispatch: (clusterId: string) => void;
  onCollapseDesktop?: () => void;
  isMobileSheetOpen?: boolean;
  onCloseMobileSheet?: () => void;
}

const CHANNEL_ICON: Record<ReportChannel, React.ReactNode> = {
  WhatsApp: <MessageCircle className="w-3 h-3" strokeWidth={1.65} />,
  Telegram: <Send className="w-3 h-3" strokeWidth={1.65} />,
  'Phone Call': <Phone className="w-3 h-3" strokeWidth={1.65} />,
  'Social Media': <Radio className="w-3 h-3" strokeWidth={1.65} />,
  Helpline: <ShieldCheck className="w-3 h-3" strokeWidth={1.65} />,
  'Citizen Web Portal': <Globe className="w-3 h-3" strokeWidth={1.65} />,
};

const EvidenceAttachment: React.FC<{ src: string; caption?: string }> = ({ src, caption }) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'missing'>('loading');

  useEffect(() => {
    setStatus('loading');
  }, [src]);

  if (status === 'missing') {
    return (
      <div className="mt-2 rounded border border-dashed border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2.5 py-2 flex items-center gap-2 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
        <Camera className="w-3.5 h-3.5 text-[#848B87] dark:text-[#7C8780] shrink-0" strokeWidth={1.65} />
        <span className="truncate">
          Field photo slot: {caption || 'awaiting media upload'}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded overflow-hidden border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]">
      <img
        src={src}
        alt={caption || 'Field evidence'}
        className={`w-full h-28 object-cover ${status === 'loaded' ? 'block' : 'hidden'}`}
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('missing')}
      />
      {status === 'loading' && (
        <div className="h-12 flex items-center justify-center text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
          Loading attachment...
        </div>
      )}
      {status === 'loaded' && caption && (
        <p className="px-2.5 py-1 text-[11px] text-[#5C6460] dark:text-[#A6B0A9] border-t border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925]">
          {caption}
        </p>
      )}
    </div>
  );
};

export const IncidentIntelligencePanel: React.FC<IncidentIntelligencePanelProps> = ({
  cluster,
  onGoToDispatch,
  onCollapseDesktop,
  isMobileSheetOpen = false,
  onCloseMobileSheet,
}) => {
  const {
    clusters,
    units,
    decisionLog,
    rejectedRecommendationClusterIds,
    resolveContradiction,
    requestVerification,
    markClusterCorroborated,
    requestMoreInfoForCluster,
    sendClusterForFieldVerification,
    mergeRelatedClusters,
    markClusterFalse,
    closeClusterAfterReview,
  } = useFlood();

  const [copiedCoords, setCopiedCoords] = useState(false);
  const [activeActionMode, setActiveActionMode] = useState<
    null | 'request-info' | 'mark-false' | 'merge'
  >(null);
  const [actionReason, setActionReason] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setActiveActionMode(null);
    setActionReason('');
    setMergeTargetId('');
    setActionError(null);
  }, [cluster?.id]);

  const recommendation = useMemo(() => {
    if (!cluster) return null;
    const recs = buildDispatchRecommendations(clusters, units, rejectedRecommendationClusterIds);
    return recs.find((r) => r.clusterId === cluster.id) ?? null;
  }, [cluster, clusters, units, rejectedRecommendationClusterIds]);

  const clusterDecisionHistory = useMemo(() => {
    if (!cluster) return [];
    return decisionLog.filter((d) => d.clusterId === cluster.id);
  }, [cluster, decisionLog]);

  const handleCopyCoords = () => {
    if (!cluster) return;
    const coordStr = `${cluster.coords.lat.toFixed(4)}, ${cluster.coords.lng.toFixed(4)}`;
    navigator.clipboard?.writeText(coordStr).catch(() => {});
    setCopiedCoords(true);
    window.setTimeout(() => setCopiedCoords(false), 1600);
  };

  const panelInner = !cluster ? (
    <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#FFFFFF] dark:bg-[#222925]">
      <div className="w-9 h-9 rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] flex items-center justify-center text-[#5C6460] dark:text-[#A6B0A9] mb-3">
        <MapPin className="w-4 h-4" strokeWidth={1.65} />
      </div>
      <p className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
        No incident selected
      </p>
      <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1 max-w-[240px]">
        Select an incident row in the priority queue or click a severity marker on the map to inspect field intelligence.
      </p>
    </div>
  ) : (
    <div className="h-full flex flex-col bg-[#FFFFFF] dark:bg-[#222925]">
      {/* Context Header */}
      <div className="px-4 py-3 border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/70 dark:bg-[#1B211E] shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-tech text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC]">
              {cluster.id}
            </span>
            {(!cluster.isSeeded || cluster.reports.some((r) => !r.isSeeded)) && (
              <span className="px-1.5 py-[1px] rounded bg-[#4A6B5D] dark:bg-[#88A995] text-[#FFFFFF] dark:text-[#141916] font-mono-tech text-[10px] font-bold tracking-wide">
                New
              </span>
            )}
            <SeverityBadge urgency={cluster.urgency} size="xs" />
            <StatusBadge status={cluster.status} size="xs" />
            <span
              title="Independent human verification status"
              className={`px-1.5 py-[1px] rounded border text-[10px] font-semibold ${
                deriveClusterVerificationStatus(cluster) === 'Corroborated' ||
                deriveClusterVerificationStatus(cluster) === 'Field verified'
                  ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/35 dark:text-[#9CC0AA]'
                  : deriveClusterVerificationStatus(cluster) === 'Marked false after review' ||
                      deriveClusterVerificationStatus(cluster) === 'Contradictory information'
                    ? 'bg-[#F8ECE8] border-[#B85D43]/35 text-[#9A3F29] dark:bg-[#2E201C] dark:border-[#D17B62]/40 dark:text-[#E59B85]'
                    : 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/40 dark:text-[#E6B96C]'
              }`}
            >
              {deriveClusterVerificationStatus(cluster)}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onCollapseDesktop && (
              <button
                type="button"
                onClick={onCollapseDesktop}
                title="Collapse intelligence panel"
                className="hidden lg:inline-flex p-1 rounded text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] hover:bg-[#E6E2DA]/50 dark:hover:bg-[#343D37]/60 transition-colors cursor-pointer"
              >
                <PanelRightClose className="w-3.5 h-3.5" strokeWidth={1.65} />
              </button>
            )}
            {isMobileSheetOpen && onCloseMobileSheet && (
              <button
                type="button"
                onClick={onCloseMobileSheet}
                aria-label="Close incident intelligence"
                className="lg:hidden p-1 rounded text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] hover:bg-[#E6E2DA]/50 dark:hover:bg-[#343D37]/60 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.65} />
              </button>
            )}
          </div>
        </div>

        <h2 className="mt-2 font-display text-[14px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
          {cluster.title}
        </h2>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
          <span className="inline-flex items-center gap-1 font-medium text-[#1E2321] dark:text-[#F0F1EC]">
            <MapPin className="w-3 h-3 text-[#4A6B5D] dark:text-[#88A995]" strokeWidth={1.65} />
            {cluster.neighborhood}
          </span>
          <button
            type="button"
            onClick={handleCopyCoords}
            title="Copy WGS84 coordinates"
            className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
          >
            <span>
              {cluster.coords.lat.toFixed(4)}, {cluster.coords.lng.toFixed(4)}
            </span>
            {copiedCoords ? (
              <Check className="w-2.5 h-2.5 text-[#4A6B5D] dark:text-[#88A995]" strokeWidth={2} />
            ) : (
              <Copy className="w-2.5 h-2.5" strokeWidth={1.65} />
            )}
          </button>
          <span className="inline-flex items-center gap-1 font-mono-tech text-[10.5px]">
            <Clock className="w-3 h-3" strokeWidth={1.65} />
            {cluster.updatedAt}
          </span>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto civic-scroll px-4 py-3.5 space-y-3.5">
        {/* Key Telemetry Row */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
              Priority
            </span>
            <span className="font-mono-tech text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              {cluster.priorityScore}
              <span className="text-[10px] font-normal text-[#848B87] dark:text-[#7C8780]">
                /100
              </span>
            </span>
          </div>
          <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
              At Risk
            </span>
            <span className="font-mono-tech text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              {cluster.peopleAtRisk}
              {cluster.vulnerableCount > 0 && (
                <span className="text-[10px] font-sans font-medium text-[#8F6114] dark:text-[#E6B96C] ml-1">
                  ({cluster.vulnerableCount}v)
                </span>
              )}
            </span>
          </div>
          <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
              Reliability
            </span>
            <span
              className={`font-mono-tech text-[15px] font-semibold ${
                cluster.reliabilityScore >= 75
                  ? 'text-[#2F5A45] dark:text-[#88A995]'
                  : cluster.reliabilityScore >= 55
                    ? 'text-[#8F6114] dark:text-[#E6B96C]'
                    : 'text-[#B85D43] dark:text-[#D17B62]'
              }`}
            >
              {cluster.reliabilityScore}
              <span className="text-[10px] font-normal text-[#848B87] dark:text-[#7C8780]">
                /100
              </span>
            </span>
          </div>
        </div>

        {/* Contradiction Alert & Resolution Controls */}
        {cluster.contradictions.length > 0 && (
          <div className="rounded-md border border-[#B85D43]/40 dark:border-[#D17B62]/45 bg-[#F8ECE8] dark:bg-[#2E201C] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[#9A3F29] dark:text-[#E59B85]">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Contradiction Flagged</span>
              </div>
              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#FFFFFF]/85 dark:bg-[#171B19] border border-[#B85D43]/30 dark:border-[#D17B62]/40">
                Consistency {cluster.reliabilityBreakdown.consistency}/20
              </span>
            </div>

            {cluster.contradictions.map((c) => {
              const reportA = cluster.reports.find((r) => r.id === c.reportAId);
              const reportB = cluster.reports.find((r) => r.id === c.reportBId);

              return (
                <div key={c.id} className="space-y-2">
                  {reportA && reportB && reportA.id !== reportB.id ? (
                    <div className="grid grid-cols-1 gap-1.5">
                      <div className="rounded border border-[#B85D43]/30 dark:border-[#D17B62]/40 bg-[#FFFFFF] dark:bg-[#222925] p-2">
                        <div className="flex items-center justify-between text-[10px] mb-0.5">
                          <span className="font-mono-tech font-semibold text-[#9A3F29] dark:text-[#E59B85]">
                            {reportA.id} • {reportA.channel}
                          </span>
                          <span className="font-mono-tech text-[#5C6460] dark:text-[#A6B0A9]">
                            {reportA.timestamp}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                          {reportA.text}
                        </p>
                      </div>
                      <div className="rounded border border-[#B85D43]/30 dark:border-[#D17B62]/40 bg-[#FFFFFF] dark:bg-[#222925] p-2">
                        <div className="flex items-center justify-between text-[10px] mb-0.5">
                          <span className="font-mono-tech font-semibold text-[#9A3F29] dark:text-[#E59B85]">
                            {reportB.id} • {reportB.channel}
                          </span>
                          <span className="font-mono-tech text-[#5C6460] dark:text-[#A6B0A9]">
                            {reportB.timestamp}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                          {reportB.text}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <p className="text-[11px] text-[#9A3F29] dark:text-[#E59B85] leading-relaxed">
                    {c.summary}
                  </p>
                </div>
              );
            })}

            <div className="pt-1 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => resolveContradiction(cluster.id, 'confirm-flooded')}
                className="flex-1 px-2 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Confirm Flooded
              </button>
              <button
                type="button"
                onClick={() => resolveContradiction(cluster.id, 'confirm-clear')}
                className="px-2 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] text-[#1E2321] dark:text-[#F0F1EC] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Mark Passable
              </button>
            </div>
          </div>
        )}

        {/* AI Triage Rationale (Explicitly separated from Verified Facts) */}
        <div className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              AI Assessment &amp; Triage Rationale
            </span>
            <span className="text-[10.5px] font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              {cluster.incidentType}
            </span>
          </div>
          <p className="text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
            {cluster.whyFirst}
          </p>
          <p className="mt-2 pt-2 border-t border-[#E6E2DA] dark:border-[#343D37] text-[11px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
            Claimed Landmark:{' '}
            <span className="text-[#1E2321] dark:text-[#F0F1EC] font-medium">
              {cluster.landmark}
            </span>
          </p>
        </div>

        {/* Independent Verification & Trust Signals */}
        <div className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              Trust, Verification &amp; Independence Checks
            </span>
            <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
              {cluster.trustSignals?.independentObservationCount ?? cluster.reports.length} indep. /{' '}
              {cluster.reports.length} raw
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#5C6460] dark:text-[#A6B0A9]">Location Consistency</span>
              <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                {cluster.trustSignals?.locationConsistency ?? 'Landmark Only'}
              </span>
            </div>
            {cluster.trustSignals?.locationConsistencyNote && (
              <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-snug">
                {cluster.trustSignals.locationConsistencyNote}
              </p>
            )}

            {cluster.trustSignals?.coordinatedWarning && (
              <div className="p-2 rounded border border-[#C18A32]/40 bg-[#FEF5E4] dark:bg-[#2B2417] text-[10.5px] text-[#8F6114] dark:text-[#E6B96C]">
                <strong>Similarity / Coordinated Check:</strong> {cluster.trustSignals.coordinatedWarning}
              </div>
            )}

            {cluster.trustSignals?.evidenceCheckNote && (
              <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-snug">
                <strong>Evidence Check:</strong> {cluster.trustSignals.evidenceCheckNote}
              </p>
            )}

            <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-snug">
              AI assessments are advisory and do not confirm flooding independently.
              {cluster.verifiedBy
                ? ` Verified status updated by ${cluster.verifiedBy} (${cluster.verifiedAt}): "${cluster.verificationNote ?? 'Officer reviewed'}".`
                : ''}
            </p>
          </div>

          {/* Officer Verification Actions */}
          <div className="pt-2 border-t border-[#E6E2DA] dark:border-[#343D37] space-y-2">
            <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
              Officer Verification Actions
            </span>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => markClusterCorroborated(cluster.id)}
                className="px-2 py-1 rounded border border-[#4A6B5D]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA] text-[10.5px] font-semibold cursor-pointer"
              >
                Mark Corroborated
              </button>
              <button
                type="button"
                onClick={() => sendClusterForFieldVerification(cluster.id)}
                className="px-2 py-1 rounded border border-[#5B7A8C]/40 bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[10.5px] font-semibold cursor-pointer"
              >
                Field Verify
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setActionReason('');
                  setActiveActionMode(activeActionMode === 'request-info' ? null : 'request-info');
                }}
                className="px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] text-[10.5px] font-medium cursor-pointer"
              >
                Request Info
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setActionReason('');
                  const other = clusters.find((c) => c.id !== cluster.id);
                  setMergeTargetId(other?.id ?? '');
                  setActiveActionMode(activeActionMode === 'merge' ? null : 'merge');
                }}
                className="px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] text-[10.5px] font-medium cursor-pointer"
              >
                Merge Reports
              </button>
              <button
                type="button"
                onClick={() => closeClusterAfterReview(cluster.id)}
                className="px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#5C6460] dark:text-[#A6B0A9] text-[10.5px] font-medium cursor-pointer"
              >
                Close Review
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setActionReason('');
                  setActiveActionMode(activeActionMode === 'mark-false' ? null : 'mark-false');
                }}
                className="px-2 py-1 rounded border border-[#B85D43]/40 bg-[#F8ECE8] dark:bg-[#2E201C] text-[#9A3F29] dark:text-[#E59B85] text-[10.5px] font-semibold cursor-pointer"
              >
                Mark False
              </button>
            </div>

            {activeActionMode === 'request-info' && (
              <div className="p-2.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] space-y-2">
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Specify missing street, depth, or callback check…"
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2 py-1.5 text-[11px] text-[#1E2321] dark:text-[#F0F1EC]"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveActionMode(null)}
                    className="px-2 py-1 text-[10.5px] text-[#5C6460] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requestMoreInfoForCluster(cluster.id, actionReason);
                      setActiveActionMode(null);
                      setActionReason('');
                    }}
                    className="px-2.5 py-1 rounded bg-[#4A6B5D] text-white text-[10.5px] font-medium cursor-pointer"
                  >
                    Log Info Request
                  </button>
                </div>
              </div>
            )}

            {activeActionMode === 'merge' && (
              <div className="p-2.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] space-y-2">
                <label className="block text-[10.5px] font-medium text-[#1E2321] dark:text-[#F0F1EC]">
                  Merge this incident ({cluster.id}) into target cluster:
                </label>
                <select
                  value={mergeTargetId}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2 py-1.5 text-[11px] text-[#1E2321] dark:text-[#F0F1EC]"
                >
                  {clusters
                    .filter((c) => c.id !== cluster.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id} — {c.title}
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Optional merge justification…"
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2 py-1.5 text-[11px] text-[#1E2321] dark:text-[#F0F1EC]"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveActionMode(null)}
                    className="px-2 py-1 text-[10.5px] text-[#5C6460] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!mergeTargetId}
                    onClick={() => {
                      if (mergeTargetId) {
                        mergeRelatedClusters(cluster.id, mergeTargetId, actionReason);
                        setActiveActionMode(null);
                        setActionReason('');
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-[#4A6B5D] text-white text-[10.5px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    Confirm Merge
                  </button>
                </div>
              </div>
            )}

            {activeActionMode === 'mark-false' && (
              <div className="p-2.5 rounded border border-[#B85D43]/40 bg-[#F8ECE8] dark:bg-[#2E201C] space-y-2">
                <p className="text-[10.5px] font-semibold text-[#9A3F29] dark:text-[#E59B85]">
                  Mandatory Reason Required (logged permanently for audit):
                </p>
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => {
                    setActionReason(e.target.value);
                    if (actionError) setActionError(null);
                  }}
                  placeholder="Explain why field verification disproved this report…"
                  className="w-full rounded border border-[#B85D43]/40 bg-[#FFFFFF] dark:bg-[#222925] px-2 py-1.5 text-[11px] text-[#1E2321] dark:text-[#F0F1EC]"
                />
                {actionError && (
                  <p className="text-[10.5px] text-[#9A3F29] dark:text-[#E59B85]">{actionError}</p>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveActionMode(null)}
                    className="px-2 py-1 text-[10.5px] text-[#5C6460] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = markClusterFalse(cluster.id, actionReason);
                      if (!ok) {
                        setActionError('Enter a specific reason (minimum 5 characters).');
                        return;
                      }
                      setActiveActionMode(null);
                      setActionReason('');
                    }}
                    className="px-2.5 py-1 rounded bg-[#B85D43] text-white text-[10.5px] font-semibold cursor-pointer"
                  >
                    Confirm Mark False
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Reliability Breakdown */}
        <div className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-3">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              Reliability Score Breakdown
            </span>
            <span className="font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
              4 weighted axes
            </span>
          </div>
          <ReliabilityGauge
            score={cluster.reliabilityScore}
            breakdown={cluster.reliabilityBreakdown}
            compact
          />
        </div>

        {/* Missing Verification Details */}
        {cluster.missingInfo.length > 0 && (
          <div className="rounded-md border border-[#C18A32]/35 dark:border-[#D6A146]/40 bg-[#FEF5E4]/65 dark:bg-[#2B2417] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8F6114] dark:text-[#E6B96C] mb-1.5">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
              <span>Missing Verification Fields</span>
            </div>
            <ul className="space-y-1 text-[11px] text-[#8F6114] dark:text-[#E6B96C]">
              {cluster.missingInfo.map((info, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-[#C18A32] dark:bg-[#D6A146] shrink-0" />
                  <span>{info}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Dispatch Status & Direct Action */}
        <div className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              <Anchor
                className="w-3.5 h-3.5 text-[#5B7A8C] dark:text-[#91AFC0]"
                strokeWidth={1.65}
              />
              Dispatch Status
            </span>
            {cluster.assignedUnitLabel ? (
              <span className="px-2 py-0.5 rounded bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[10.5px] font-medium">
                {cluster.assignedUnitLabel}
              </span>
            ) : recommendation ? (
              <span className="px-2 py-0.5 rounded bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA] text-[10.5px] font-medium">
                Wave #{recommendation.rank}: {recommendation.unitName}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-[#FEF5E4] dark:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C] text-[10.5px] font-medium">
                Hold / Verify
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
            {cluster.assignedUnitLabel
              ? `Approved by officer. ${cluster.assignedUnitLabel} assigned to ${cluster.neighborhood}.`
              : recommendation
                ? recommendation.neighborhoodSpreadNote
                : 'Held out of automated recommendations until verification or contradiction check completes.'}
          </p>
          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onGoToDispatch(cluster.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[11px] font-medium transition-colors cursor-pointer"
            >
              <span>Review in Dispatch</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
            {cluster.status !== 'Approved / Dispatched' && (
              <button
                type="button"
                onClick={() =>
                  requestVerification(
                    cluster.id,
                    `Field patrol requested to confirm water depth at ${cluster.landmark}.`
                  )
                }
                className="px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#222925] hover:bg-[#FEF5E4] dark:hover:bg-[#2B2417] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#8F6114] dark:hover:text-[#E6B96C] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Verify
              </button>
            )}
          </div>
        </div>

        {/* Corroborated Incoming Reports */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
              Corroborated Reports ({cluster.reports.length})
            </h3>
            <span className="text-[10.5px] text-[#848B87] dark:text-[#7C8780]">
              {cluster.reports.length > 1 ? 'Deduplicated' : 'Single source'}
            </span>
          </div>
          <div className="space-y-2">
            {cluster.reports.map((report, index) => (
              <div
                key={report.id}
                className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/60 dark:bg-[#171B19] p-2.5"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC]">
                      {CHANNEL_ICON[report.channel]}
                      {report.channel}
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                      {report.id}
                    </span>
                    {cluster.reports.length > 1 && index > 0 && (
                      <span className="text-[10px] font-medium px-1.5 py-[1px] rounded bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2]">
                        Merged
                      </span>
                    )}
                    {!report.isSeeded && (
                      <span className="text-[10px] font-medium px-1.5 py-[1px] rounded bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA]">
                        Live
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                    {report.timestamp}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#1E2321] dark:text-[#F0F1EC] leading-relaxed">
                  {report.text}
                </p>
                <p className="mt-1 text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                  Source: {report.reporterLabel}
                </p>
                {report.coordinatedWarning && (
                  <p className="mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#FEF5E4] dark:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C]">
                    Similarity flag: {report.coordinatedWarning}
                  </p>
                )}
                {report.evidenceImage && (
                  <EvidenceAttachment
                    src={report.evidenceImage}
                    caption={report.evidenceCaption}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Cluster Officer Audit History */}
        <div className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              <ClipboardList
                className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                strokeWidth={1.65}
              />
              Decision Audit
            </span>
            <span className="font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
              {clusterDecisionHistory.length}
            </span>
          </div>
          {clusterDecisionHistory.length === 0 ? (
            <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
              No officer actions recorded for {cluster.id} yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {clusterDecisionHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#1E2321] dark:text-[#F0F1EC]">
                      {entry.officerAction}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                      {entry.timestamp}
                    </span>
                  </div>
                  {entry.actor && (
                    <p className="text-[10px] font-mono-tech text-[#4A6B5D] dark:text-[#88A995] mt-0.5">
                      Officer: {entry.actor}
                    </p>
                  )}
                  <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] mt-0.5">
                    {entry.note}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Footer Sign-off Reminder */}
      <div className="px-4 py-2.5 border-t border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#1B211E] flex items-center justify-between text-[11px] shrink-0">
        {cluster.assignedUnitLabel ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#3B5A6E] dark:text-[#A5C2D2]">
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            Unit Active: {cluster.assignedUnitLabel}
          </span>
        ) : (
          <span className="text-[#5C6460] dark:text-[#A6B0A9]">
            Human officer sign-off required
          </span>
        )}
        <span className="font-mono-tech text-[10px] text-[#848B87] dark:text-[#7C8780]">
          {cluster.isSeeded ? 'SEED' : 'LIVE'}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <div className="h-full">{panelInner}</div>

      {isMobileSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incident Intelligence Sheet"
          className="lg:hidden fixed inset-0 z-50 flex justify-end bg-[#1E2321]/35 dark:bg-[#0D100E]/60"
        >
          <div className="w-full max-w-[420px] h-full bg-[#FFFFFF] dark:bg-[#222925] border-l border-[#E6E2DA] dark:border-[#343D37] shadow-xl">
            {panelInner}
          </div>
        </div>
      )}
    </>
  );
};
