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
  HelpCircle,
  MapPin,
  MessageCircle,
  PanelRightClose,
  Phone,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import type { IncidentCluster, ReportChannel } from '../types/flood';
import { buildDispatchRecommendations } from '../utils/triageLogic';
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
  'Phone Call': <Phone className="w-3 h-3" strokeWidth={1.65} />,
  'Social Media': <Radio className="w-3 h-3" strokeWidth={1.65} />,
  Helpline: <ShieldCheck className="w-3 h-3" strokeWidth={1.65} />,
};

const EvidenceAttachment: React.FC<{ src: string; caption?: string }> = ({ src, caption }) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'missing'>('loading');

  useEffect(() => {
    setStatus('loading');
  }, [src]);

  if (status === 'missing') {
    return (
      <div className="mt-2 rounded border border-dashed border-[#E6E2DA] bg-[#FAF8F4] px-2.5 py-2 flex items-center gap-2 text-[11px] text-[#5C6460]">
        <Camera className="w-3.5 h-3.5 text-[#848B87] shrink-0" strokeWidth={1.65} />
        <span className="truncate">
          Field photo slot: {caption || 'awaiting media upload'}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded overflow-hidden border border-[#E6E2DA] bg-[#FAF8F4]">
      <img
        src={src}
        alt={caption || 'Field evidence'}
        className={`w-full h-28 object-cover ${status === 'loaded' ? 'block' : 'hidden'}`}
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('missing')}
      />
      {status === 'loading' && (
        <div className="h-12 flex items-center justify-center text-[11px] text-[#5C6460]">
          Loading attachment...
        </div>
      )}
      {status === 'loaded' && caption && (
        <p className="px-2.5 py-1 text-[11px] text-[#5C6460] border-t border-[#E6E2DA] bg-[#FFFFFF]">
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
  } = useFlood();

  const [copiedCoords, setCopiedCoords] = useState(false);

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
    <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#FFFFFF]">
      <div className="w-9 h-9 rounded-md border border-[#E6E2DA] bg-[#FAF8F4] flex items-center justify-center text-[#5C6460] mb-3">
        <MapPin className="w-4 h-4" strokeWidth={1.65} />
      </div>
      <p className="text-xs font-semibold text-[#1E2321]">No incident selected</p>
      <p className="text-[11px] text-[#5C6460] mt-1 max-w-[240px]">
        Select an incident row in the priority queue or click a severity marker on the map to inspect field intelligence.
      </p>
    </div>
  ) : (
    <div className="h-full flex flex-col bg-[#FFFFFF]">
      {/* Context Header */}
      <div className="px-4 py-3 border-b border-[#E6E2DA] bg-[#FAF8F4]/70 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-tech text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6E2DA] text-[#1E2321]">
              {cluster.id}
            </span>
            <SeverityBadge urgency={cluster.urgency} size="xs" />
            <StatusBadge status={cluster.status} size="xs" />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onCollapseDesktop && (
              <button
                type="button"
                onClick={onCollapseDesktop}
                title="Collapse intelligence panel"
                className="hidden lg:inline-flex p-1 rounded text-[#5C6460] hover:text-[#1E2321] hover:bg-[#E6E2DA]/50 transition-colors cursor-pointer"
              >
                <PanelRightClose className="w-3.5 h-3.5" strokeWidth={1.65} />
              </button>
            )}
            {isMobileSheetOpen && onCloseMobileSheet && (
              <button
                type="button"
                onClick={onCloseMobileSheet}
                aria-label="Close incident intelligence"
                className="lg:hidden p-1 rounded text-[#5C6460] hover:text-[#1E2321] hover:bg-[#E6E2DA]/50 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.65} />
              </button>
            )}
          </div>
        </div>

        <h2 className="mt-2 font-display text-[14px] font-semibold text-[#1E2321] leading-snug">
          {cluster.title}
        </h2>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#5C6460]">
          <span className="inline-flex items-center gap-1 font-medium text-[#1E2321]">
            <MapPin className="w-3 h-3 text-[#4A6B5D]" strokeWidth={1.65} />
            {cluster.neighborhood}
          </span>
          <button
            type="button"
            onClick={handleCopyCoords}
            title="Copy WGS84 coordinates"
            className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] text-[#5C6460] hover:text-[#1E2321] cursor-pointer"
          >
            <span>
              {cluster.coords.lat.toFixed(4)}, {cluster.coords.lng.toFixed(4)}
            </span>
            {copiedCoords ? (
              <Check className="w-2.5 h-2.5 text-[#4A6B5D]" strokeWidth={2} />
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
          <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460]">
              Priority
            </span>
            <span className="font-mono-tech text-[15px] font-semibold text-[#1E2321]">
              {cluster.priorityScore}
              <span className="text-[10px] font-normal text-[#848B87]">/100</span>
            </span>
          </div>
          <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460]">
              At Risk
            </span>
            <span className="font-mono-tech text-[15px] font-semibold text-[#1E2321]">
              {cluster.peopleAtRisk}
              {cluster.vulnerableCount > 0 && (
                <span className="text-[10px] font-sans font-medium text-[#8F6114] ml-1">
                  ({cluster.vulnerableCount}v)
                </span>
              )}
            </span>
          </div>
          <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] px-2.5 py-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460]">
              Reliability
            </span>
            <span
              className={`font-mono-tech text-[15px] font-semibold ${
                cluster.reliabilityScore >= 75
                  ? 'text-[#2F5A45]'
                  : cluster.reliabilityScore >= 55
                    ? 'text-[#8F6114]'
                    : 'text-[#B85D43]'
              }`}
            >
              {cluster.reliabilityScore}
              <span className="text-[10px] font-normal text-[#848B87]">/100</span>
            </span>
          </div>
        </div>

        {/* Contradiction Alert & Resolution Controls */}
        {cluster.contradictions.length > 0 && (
          <div className="rounded-md border border-[#B85D43]/40 bg-[#F8ECE8] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[#9A3F29]">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Contradiction Flagged</span>
              </div>
              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#FFFFFF]/80 border border-[#B85D43]/30">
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
                      <div className="rounded border border-[#B85D43]/30 bg-[#FFFFFF] p-2">
                        <div className="flex items-center justify-between text-[10px] mb-0.5">
                          <span className="font-mono-tech font-semibold text-[#9A3F29]">
                            {reportA.id} • {reportA.channel}
                          </span>
                          <span className="font-mono-tech text-[#5C6460]">
                            {reportA.timestamp}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#1E2321] leading-snug">
                          {reportA.text}
                        </p>
                      </div>
                      <div className="rounded border border-[#B85D43]/30 bg-[#FFFFFF] p-2">
                        <div className="flex items-center justify-between text-[10px] mb-0.5">
                          <span className="font-mono-tech font-semibold text-[#9A3F29]">
                            {reportB.id} • {reportB.channel}
                          </span>
                          <span className="font-mono-tech text-[#5C6460]">
                            {reportB.timestamp}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#1E2321] leading-snug">
                          {reportB.text}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <p className="text-[11px] text-[#9A3F29] leading-relaxed">{c.summary}</p>
                </div>
              );
            })}

            <div className="pt-1 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => resolveContradiction(cluster.id, 'confirm-flooded')}
                className="flex-1 px-2 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Confirm Flooded
              </button>
              <button
                type="button"
                onClick={() => resolveContradiction(cluster.id, 'confirm-clear')}
                className="px-2 py-1.5 rounded border border-[#E6E2DA] bg-[#FFFFFF] hover:bg-[#FAF8F4] text-[#1E2321] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Mark Passable
              </button>
            </div>
          </div>
        )}

        {/* AI Triage Rationale */}
        <div className="rounded-md border border-[#E6E2DA] bg-[#FAF8F4] p-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-semibold text-[#1E2321]">
              Triage Rationale
            </span>
            <span className="text-[10.5px] font-medium text-[#5C6460]">
              {cluster.incidentType}
            </span>
          </div>
          <p className="text-[11.5px] text-[#5C6460] leading-relaxed">{cluster.whyFirst}</p>
          <p className="mt-2 pt-2 border-t border-[#E6E2DA] text-[11px] text-[#5C6460] truncate">
            Landmark: <span className="text-[#1E2321] font-medium">{cluster.landmark}</span>
          </p>
        </div>

        {/* Reliability Breakdown */}
        <div className="rounded-md border border-[#E6E2DA] bg-[#FFFFFF] p-3">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-semibold text-[#1E2321]">
              Reliability Score Breakdown
            </span>
            <span className="font-mono-tech text-[10.5px] text-[#5C6460]">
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
          <div className="rounded-md border border-[#C18A32]/35 bg-[#FEF5E4]/65 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8F6114] mb-1.5">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
              <span>Missing Verification Fields</span>
            </div>
            <ul className="space-y-1 text-[11px] text-[#8F6114]">
              {cluster.missingInfo.map((info, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-[#C18A32] shrink-0" />
                  <span>{info}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Dispatch Status & Direct Action */}
        <div className="rounded-md border border-[#E6E2DA] bg-[#FFFFFF] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321]">
              <Anchor className="w-3.5 h-3.5 text-[#5B7A8C]" strokeWidth={1.65} />
              Dispatch Status
            </span>
            {cluster.assignedUnitLabel ? (
              <span className="px-2 py-0.5 rounded bg-[#EBF0F4] text-[#3B5A6E] text-[10.5px] font-medium">
                {cluster.assignedUnitLabel}
              </span>
            ) : recommendation ? (
              <span className="px-2 py-0.5 rounded bg-[#E8F1EC] text-[#2F5A45] text-[10.5px] font-medium">
                Wave #{recommendation.rank}: {recommendation.unitName}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-[#FEF5E4] text-[#8F6114] text-[10.5px] font-medium">
                Hold / Verify
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#5C6460] leading-relaxed">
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
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] text-[11px] font-medium transition-colors cursor-pointer"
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
                className="px-2.5 py-1.5 rounded border border-[#E6E2DA] bg-[#FAF8F4] hover:bg-[#FEF5E4] text-[#5C6460] hover:text-[#8F6114] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Verify
              </button>
            )}
          </div>
        </div>

        {/* Corroborated Incoming Reports */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#5C6460]">
              Corroborated Reports ({cluster.reports.length})
            </h3>
            <span className="text-[10.5px] text-[#848B87]">
              {cluster.reports.length > 1 ? 'Deduplicated' : 'Single source'}
            </span>
          </div>
          <div className="space-y-2">
            {cluster.reports.map((report, index) => (
              <div
                key={report.id}
                className="rounded border border-[#E6E2DA] bg-[#FAF8F4]/50 p-2.5"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6E2DA] text-[#1E2321]">
                      {CHANNEL_ICON[report.channel]}
                      {report.channel}
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#5C6460]">
                      {report.id}
                    </span>
                    {cluster.reports.length > 1 && index > 0 && (
                      <span className="text-[10px] font-medium px-1.5 py-[1px] rounded bg-[#EBF0F4] text-[#3B5A6E]">
                        Merged
                      </span>
                    )}
                    {!report.isSeeded && (
                      <span className="text-[10px] font-medium px-1.5 py-[1px] rounded bg-[#E8F1EC] text-[#2F5A45]">
                        Live
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tech text-[10px] text-[#5C6460]">
                    {report.timestamp}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#1E2321] leading-relaxed">{report.text}</p>
                <p className="mt-1 text-[10.5px] text-[#5C6460]">
                  Source: {report.reporterLabel}
                </p>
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
        <div className="rounded-md border border-[#E6E2DA] bg-[#FAF8F4] p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321]">
              <ClipboardList className="w-3.5 h-3.5 text-[#4A6B5D]" strokeWidth={1.65} />
              Decision Audit
            </span>
            <span className="font-mono-tech text-[10.5px] text-[#5C6460]">
              {clusterDecisionHistory.length}
            </span>
          </div>
          {clusterDecisionHistory.length === 0 ? (
            <p className="text-[11px] text-[#5C6460]">
              No officer actions recorded for {cluster.id} yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {clusterDecisionHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded border border-[#E6E2DA] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#1E2321]">
                      {entry.officerAction}
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#5C6460]">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#5C6460] mt-0.5">{entry.note}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Footer Sign-off Reminder */}
      <div className="px-4 py-2.5 border-t border-[#E6E2DA] bg-[#FAF8F4] flex items-center justify-between text-[11px] shrink-0">
        {cluster.assignedUnitLabel ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#3B5A6E]">
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            Unit Active: {cluster.assignedUnitLabel}
          </span>
        ) : (
          <span className="text-[#5C6460]">Human officer sign-off required</span>
        )}
        <span className="font-mono-tech text-[10px] text-[#848B87]">
          {cluster.isSeeded ? 'SEED' : 'LIVE'}
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: Docked 3rd workspace column | Mobile: Inline panel below map */}
      <div className="h-full">{panelInner}</div>

      {/* Mobile / Tablet: Optional Slide-over Sheet when triggered from map pin */}
      {isMobileSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incident Intelligence Sheet"
          className="lg:hidden fixed inset-0 z-50 flex justify-end bg-[#1E2321]/35"
        >
          <div className="w-full max-w-[420px] h-full bg-[#FFFFFF] border-l border-[#E6E2DA] shadow-xl">
            {panelInner}
          </div>
        </div>
      )}
    </>
  );
};
