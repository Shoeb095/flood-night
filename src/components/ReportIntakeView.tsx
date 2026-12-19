import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker } from 'react-leaflet';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  GitMerge,
  HelpCircle,
  ImagePlus,
  MapPin,
  MapPinOff,
  MessageCircle,
  Phone,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFlood } from '../context/FloodContext';
import type {
  ClusterSummaryForAI,
  GeminiTriageResponse,
  IntakeDraft,
  ReportChannel,
} from '../types/flood';
import { CivicTileLayer } from './CivicTileLayer';
import type { ApiEngineState } from './Navbar';
import { ReliabilityGauge } from './ReliabilityGauge';
import { SeverityBadge } from './SeverityBadge';

interface ReportIntakeViewProps {
  onOpenClusterOnMap: (clusterId: string | null) => void;
  onGoToDispatch?: (clusterId: string) => void;
  initialDraft?: IntakeDraft | null;
  onClearDraft?: () => void;
}

const CHANNELS: Array<{ id: ReportChannel; icon: React.ReactNode }> = [
  { id: 'WhatsApp', icon: <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Phone Call', icon: <Phone className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Social Media', icon: <Radio className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Helpline', icon: <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.65} /> },
];

interface QuickFillPreset {
  id: string;
  label: string;
  tag: string;
  channel: ReportChannel;
  reporterLabel: string;
  locationHint: string;
  text: string;
}

const QUICK_FILL_PRESETS: QuickFillPreset[] = [
  {
    id: 'duplicate',
    label: 'Duplicate Corroboration — Uppal Bridge',
    tag: 'Merge Test',
    channel: 'WhatsApp',
    reporterLabel: 'Commuter WhatsApp Tip',
    locationHint: 'Uppal Ring Road Bridge, Metro Pillar C142',
    text: 'Uppal bridge west ramp near metro pillar C142 flooded waist-high. 5 more people stranded on divider wall waiting for boat rescue.',
  },
  {
    id: 'contradiction',
    label: 'Contradictory Report — Road Clear vs. Flooded',
    tag: 'Conflict Test',
    channel: 'Social Media',
    reporterLabel: '@hyd_night_drive',
    locationHint: 'Uppal bridge west approach toward Ramanthapur',
    text: 'Just drove across Uppal bridge west approach toward Ramanthapur—road is clear and passable, traffic moving smoothly, no flooding seen.',
  },
  {
    id: 'unlocated',
    label: 'Location-less Distress Call — No Coordinates',
    tag: 'Pin Guard Test',
    channel: 'Phone Call',
    reporterLabel: 'Dropped Call #8821',
    locationHint: '',
    text: 'Water rising inside bedroom near big banyan tree behind blue gate! 3 elderly residents cannot walk, phone battery 2%, please help fast!',
  },
  {
    id: 'new-cluster',
    label: 'New Incident — Malkajgiri Railway Underbridge',
    tag: 'New Cluster Test',
    channel: 'Helpline',
    reporterLabel: 'GHMC Helpline #1148',
    locationHint: 'Malkajgiri Railway Underbridge',
    text: 'Malkajgiri railway underbridge submerged up to 5 feet after drain backflow. School van with 7 passengers stranded near Safilguda ramp.',
  },
];

function createPreviewPin(score: number): L.DivIcon {
  return L.divIcon({
    className: 'flood-pin-icon',
    html: `<div style="
      width:34px;height:26px;border-radius:6px;
      background:#1E2321;border:2px solid #4A6B5D;color:#FFFFFF;
      font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:600;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 6px rgba(30,35,33,0.22);
    ">${score}</div>`,
    iconSize: [34, 26],
    iconAnchor: [17, 13],
  });
}

export const ReportIntakeView: React.FC<ReportIntakeViewProps> = ({
  onOpenClusterOnMap,
  onGoToDispatch,
  initialDraft,
  onClearDraft,
}) => {
  const { clusters, unverifiedReports, applyTriageResult } = useFlood();

  const [channel, setChannel] = useState<ReportChannel>('WhatsApp');
  const [reporterLabel, setReporterLabel] = useState<string>('');
  const [locationHint, setLocationHint] = useState<string>('');
  const [text, setText] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [investigatingUnverifiedId, setInvestigatingUnverifiedId] = useState<string | undefined>(
    undefined
  );
  const [evidenceImage, setEvidenceImage] = useState<string | undefined>(undefined);
  const [evidenceCaption, setEvidenceCaption] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineState, setEngineState] = useState<ApiEngineState>('checking');
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const [lastResult, setLastResult] = useState<{
    response: GeminiTriageResponse;
    targetId: string | null;
    unverifiedId: string | null;
    submittedText: string;
    submittedChannel: ReportChannel;
    latencyMs: number;
    matchedPriorClaim: string | null;
  } | null>(null);

  const checkHealth = () => {
    setEngineState('checking');
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: { geminiConfigured?: boolean }) => {
        setEngineState(data.geminiConfigured ? 'gemini' : 'fallback');
      })
      .catch(() => {
        setEngineState('offline');
      });
  };

  useEffect(() => {
    checkHealth();
  }, []);

  useEffect(() => {
    if (initialDraft) {
      setChannel(initialDraft.channel);
      setReporterLabel(initialDraft.reporterLabel);
      setLocationHint(initialDraft.locationHint);
      setText(initialDraft.text);
      setInvestigatingUnverifiedId(initialDraft.unverifiedId);
      setActivePresetId(null);
      setErrorMsg(null);
    }
  }, [initialDraft]);

  const handleQuickFill = (preset: QuickFillPreset) => {
    setChannel(preset.channel);
    setReporterLabel(preset.reporterLabel);
    setLocationHint(preset.locationHint);
    setText(preset.text);
    setActivePresetId(preset.id);
    setInvestigatingUnverifiedId(undefined);
    onClearDraft?.();
    setErrorMsg(null);
  };

  const handleClearForm = () => {
    setReporterLabel('');
    setLocationHint('');
    setText('');
    setEvidenceImage(undefined);
    setEvidenceCaption('');
    setActivePresetId(null);
    setInvestigatingUnverifiedId(undefined);
    onClearDraft?.();
    setErrorMsg(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 1_500_000) {
      setErrorMsg('Evidence image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceImage(reader.result);
        setEvidenceCaption(file.name);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setErrorMsg('Enter an incoming citizen report or load a scenario to analyze.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    const startedAt = performance.now();

    const existingClusters: ClusterSummaryForAI[] = clusters.map((c) => ({
      id: c.id,
      title: c.title,
      neighborhood: c.neighborhood,
      landmark: c.landmark,
      incidentType: c.incidentType,
      coords: c.coords,
      reliabilityScore: c.reliabilityScore,
      peopleAtRisk: c.peopleAtRisk,
      recentTexts: c.reports.slice(0, 3).map((r) => r.text),
    }));

    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          text: trimmed,
          reporterLabel: reporterLabel.trim() || undefined,
          locationHint: locationHint.trim() || undefined,
          hasEvidenceImage: Boolean(evidenceImage),
          existingClusters,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errBody.error ||
            `Triage API returned status ${res.status}. Ensure the Express API server (:3001) is running.`
        );
      }

      const triageData = (await res.json()) as GeminiTriageResponse;
      const elapsedMs = Math.round(performance.now() - startedAt);

      const priorCluster = triageData.targetClusterId
        ? clusters.find((c) => c.id === triageData.targetClusterId)
        : undefined;
      const matchedPriorClaim = priorCluster?.reports[0]?.text ?? null;

      const applied = applyTriageResult(channel, trimmed, reporterLabel, triageData, {
        evidenceImage,
        evidenceCaption: evidenceCaption || undefined,
        resolvedUnverifiedId: investigatingUnverifiedId,
      });

      setEngineState(triageData.source === 'gemini-2.5-flash' ? 'gemini' : 'fallback');
      setInvestigatingUnverifiedId(undefined);
      onClearDraft?.();

      setLastResult({
        response: triageData,
        targetId: applied.createdOrUpdatedClusterId,
        unverifiedId: applied.unverifiedId,
        submittedText: trimmed,
        submittedChannel: channel,
        latencyMs: elapsedMs,
        matchedPriorClaim,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach /api/triage. Verify the backend API server is running.';
      setErrorMsg(msg);
      setEngineState('offline');
    } finally {
      setIsLoading(false);
    }
  };

  const breakdownChartData = useMemo(() => {
    if (!lastResult) return [];
    const b = lastResult.response.reliabilityBreakdown;
    return [
      { factor: 'Corroboration', score: b.corroboration, max: 35, fill: '#4A6B5D' },
      { factor: 'Specificity', score: b.specificity, max: 30, fill: '#5B7A8C' },
      {
        factor: 'Consistency',
        score: b.consistency,
        max: 20,
        fill: b.consistency <= 8 ? '#B85D43' : '#4A6B5D',
      },
      { factor: 'Recency', score: b.recency, max: 15, fill: '#2F5A45' },
    ];
  }, [lastResult]);

  const actionSummary = (action: GeminiTriageResponse['action']) => {
    switch (action) {
      case 'MERGED_INTO_CLUSTER':
        return {
          title: 'Duplicate Matched — Merged into Active Cluster',
          pill: 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45]',
        };
      case 'CREATED_NEW_CLUSTER':
        return {
          title: 'Distinct Location Verified — Created New Cluster',
          pill: 'bg-[#EBF0F4] border-[#5B7A8C]/35 text-[#3B5A6E]',
        };
      case 'ROUTED_TO_NEEDS_VERIFICATION':
        return {
          title: 'Insufficient Location Anchor — Held for Verification',
          pill: 'bg-[#FEF5E4] border-[#C18A32]/40 text-[#8F6114]',
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Investigation Workspace Bar */}
      <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-[15px] font-semibold text-[#1E2321]">
              Incoming Report Intake &amp; AI Triage Investigation
            </h1>
            <span className="hidden md:inline-block font-mono-tech text-[10.5px] px-2 py-0.5 rounded bg-[#FAF8F4] border border-[#E6E2DA] text-[#5C6460]">
              POST /api/triage
            </span>
          </div>
          <p className="text-xs text-[#5C6460] mt-0.5">
            Structured field extraction, cluster deduplication, contradiction detection, and non-hallucination location safety guard.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono-tech ${
              engineState === 'gemini'
                ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45]'
                : engineState === 'fallback'
                  ? 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114]'
                  : engineState === 'offline'
                    ? 'bg-[#F8ECE8] border-[#B85D43]/35 text-[#9A3F29]'
                    : 'bg-[#FAF8F4] border-[#E6E2DA] text-[#5C6460]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.65} />
            <span>
              {engineState === 'gemini'
                ? 'Gemini 2.5 Flash • Live'
                : engineState === 'fallback'
                  ? 'Deterministic Fallback Ready'
                  : engineState === 'offline'
                    ? 'Triage API Offline'
                    : 'Checking Engine...'}
            </span>
          </div>
          {engineState === 'offline' && (
            <button
              type="button"
              onClick={checkHealth}
              title="Retry API health check"
              className="p-1.5 rounded border border-[#E6E2DA] bg-[#FAF8F4] hover:bg-[#FFFFFF] text-[#5C6460] hover:text-[#1E2321] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          )}
        </div>
      </div>

      {/* Two-Column Investigation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Source, Natural-Language Input, Location, Evidence & Scenarios */}
        <section
          aria-label="Report Submission Workbench"
          className="lg:col-span-5 bg-[#FFFFFF] border border-[#E6E2DA] rounded-md p-4 space-y-4"
        >
          {investigatingUnverifiedId && (
            <div className="rounded border border-[#C18A32]/40 bg-[#FEF5E4] px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-[#8F6114]">
              <span>
                Investigating <span className="font-mono-tech font-semibold">{investigatingUnverifiedId}</span> — add callback location hint to resolve.
              </span>
              <button
                type="button"
                onClick={handleClearForm}
                className="underline font-medium shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Quick-Fill Scenarios */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10.5px] uppercase tracking-wider font-semibold text-[#5C6460]">
                Quick-Fill Investigation Scenarios
              </span>
              <span className="text-[10.5px] text-[#848B87]">4 test paths</span>
            </div>
            <div className="space-y-1.5">
              {QUICK_FILL_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleQuickFill(preset)}
                    className={`w-full text-left px-3 py-2 rounded border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[#4A6B5D] bg-[#E8F1EC]/55 text-[#1E2321]'
                        : 'border-[#E6E2DA] bg-[#FAF8F4] hover:border-[#4A6B5D]/40 text-[#1E2321]'
                    }`}
                  >
                    <span className="font-medium leading-snug">{preset.label}</span>
                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6E2DA] text-[#5C6460] shrink-0">
                      {preset.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-[#E6E2DA]">
            {/* Report Source Channel */}
            <div>
              <label className="block text-[11px] font-semibold text-[#1E2321] mb-1.5">
                Report Source Channel
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CHANNELS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setChannel(ch.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11.5px] font-medium transition-colors cursor-pointer ${
                      channel === ch.id
                        ? 'bg-[#4A6B5D] border-[#4A6B5D] text-[#FFFFFF]'
                        : 'bg-[#FFFFFF] border-[#E6E2DA] text-[#5C6460] hover:bg-[#FAF8F4] hover:text-[#1E2321]'
                    }`}
                  >
                    {ch.icon}
                    <span>{ch.id}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Natural Language Input */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="report-text"
                  className="text-[11px] font-semibold text-[#1E2321]"
                >
                  Natural-Language Incoming Report
                </label>
                <span className="font-mono-tech text-[10px] text-[#848B87]">
                  {text.length} chars
                </span>
              </div>
              <textarea
                id="report-text"
                rows={4}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isLoading) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Paste raw WhatsApp distress message, emergency helpline transcript, or social media post..."
                className="w-full rounded border border-[#E6E2DA] bg-[#FFFFFF] px-3 py-2 text-xs text-[#1E2321] leading-relaxed placeholder:text-[#848B87] focus:outline-none focus:border-[#4A6B5D] focus:ring-1 focus:ring-[#4A6B5D]"
              />
            </div>

            {/* Location Hint & Source Handle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="location-hint"
                  className="block text-[11px] font-semibold text-[#1E2321] mb-1"
                >
                  Location / Ward Hint <span className="font-normal text-[#848B87]">(optional)</span>
                </label>
                <input
                  id="location-hint"
                  type="text"
                  value={locationHint}
                  onChange={(e) => setLocationHint(e.target.value)}
                  placeholder="e.g., Tarnaka Lane 4"
                  className="w-full rounded border border-[#E6E2DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2321] placeholder:text-[#848B87] focus:outline-none focus:border-[#4A6B5D]"
                />
              </div>

              <div>
                <label
                  htmlFor="reporter-label"
                  className="block text-[11px] font-semibold text-[#1E2321] mb-1"
                >
                  Caller / Handle <span className="font-normal text-[#848B87]">(optional)</span>
                </label>
                <input
                  id="reporter-label"
                  type="text"
                  value={reporterLabel}
                  onChange={(e) => setReporterLabel(e.target.value)}
                  placeholder="e.g., Dial 100, @hyd_watch"
                  className="w-full rounded border border-[#E6E2DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1E2321] placeholder:text-[#848B87] focus:outline-none focus:border-[#4A6B5D]"
                />
              </div>
            </div>

            {/* Optional Field Evidence Attachment */}
            <div>
              <span className="block text-[11px] font-semibold text-[#1E2321] mb-1">
                Field Photo Evidence <span className="font-normal text-[#848B87]">(optional)</span>
              </span>
              {evidenceImage ? (
                <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] p-2 flex items-center gap-2.5">
                  <img
                    src={evidenceImage}
                    alt="Attached evidence preview"
                    className="w-12 h-12 object-cover rounded border border-[#E6E2DA] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium text-[#1E2321] truncate">
                      {evidenceCaption || 'Evidence attached'}
                    </p>
                    <p className="text-[10.5px] text-[#5C6460]">
                      Included in specificity scoring
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEvidenceImage(undefined);
                      setEvidenceCaption('');
                    }}
                    aria-label="Remove evidence image"
                    className="p-1 rounded text-[#5C6460] hover:text-[#B85D43] hover:bg-[#F8ECE8] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-between gap-2 rounded border border-dashed border-[#D3CEC3] bg-[#FAF8F4] hover:border-[#4A6B5D] px-3 py-2 cursor-pointer transition-colors">
                  <span className="inline-flex items-center gap-2 text-[11.5px] text-[#5C6460]">
                    <ImagePlus className="w-3.5 h-3.5 text-[#4A6B5D]" strokeWidth={1.65} />
                    <span>Attach flood image (&lt; 1.5 MB)</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#4A6B5D]">Select file</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded border border-[#B85D43]/40 bg-[#F8ECE8] px-3 py-2 flex items-start gap-2 text-[11.5px] text-[#9A3F29]"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <div>
                  <p className="font-medium">{errorMsg}</p>
                  {engineState === 'offline' && (
                    <p className="text-[10.5px] mt-0.5 opacity-90">
                      Start the local API server (`npm run dev`) so `/api/triage` can return real structured results.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="sticky bottom-0 z-20 bg-[#FFFFFF] border-t border-[#E6E2DA] -mx-4 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:px-0 lg:py-0 lg:pt-1 lg:border-t-0 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClearForm}
                className="px-2.5 py-1.5 rounded border border-[#E6E2DA] bg-[#FAF8F4] hover:bg-[#FFFFFF] text-[11.5px] font-medium text-[#5C6460] hover:text-[#1E2321] cursor-pointer"
              >
                Clear
              </button>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#4A6B5D] hover:bg-[#3B564A] disabled:opacity-60 disabled:cursor-not-allowed text-[#FFFFFF] text-xs font-medium transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.65} />
                <span>{isLoading ? 'Running Triage...' : 'Analyze & Route Report'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* RIGHT COLUMN: Visual AI Analysis Flow & Structured Results */}
        <section
          aria-label="Structured AI Triage Investigation Results"
          className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6E2DA] rounded-md p-4 min-h-[580px] flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E2DA]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#4A6B5D]" strokeWidth={1.65} />
              <h2 className="font-display text-sm font-semibold text-[#1E2321]">
                Structured Triage Analysis Pipeline
              </h2>
            </div>

            {lastResult && (
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-tech text-[10.5px] px-2 py-0.5 rounded border ${
                    lastResult.response.source === 'gemini-2.5-flash'
                      ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45]'
                      : 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114]'
                  }`}
                >
                  {lastResult.response.source === 'gemini-2.5-flash'
                    ? 'gemini-2.5-flash'
                    : 'deterministic-fallback'}
                </span>
                <span className="font-mono-tech text-[10.5px] text-[#5C6460]">
                  {lastResult.latencyMs} ms
                </span>
                <button
                  type="button"
                  onClick={() => setShowRawJson((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E6E2DA] bg-[#FAF8F4] text-[10.5px] font-medium text-[#5C6460] hover:text-[#1E2321] cursor-pointer"
                >
                  <Code2 className="w-3 h-3" strokeWidth={1.65} />
                  <span>{showRawJson ? 'Hide JSON' : 'Raw JSON'}</span>
                </button>
              </div>
            )}
          </div>

          {isLoading ? (
            /* Polished Loading Skeleton mirroring the 4-stage flow */
            <div className="pt-4 space-y-4 animate-pulse" aria-busy="true">
              <div className="h-14 rounded border border-[#E6E2DA] bg-[#FAF8F4]" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-16 rounded border border-[#E6E2DA] bg-[#FAF8F4]"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="h-44 rounded border border-[#E6E2DA] bg-[#FAF8F4]" />
                <div className="h-44 rounded border border-[#E6E2DA] bg-[#FAF8F4]" />
              </div>
              <div className="h-24 rounded border border-[#E6E2DA] bg-[#FAF8F4]" />
            </div>
          ) : !lastResult ? (
            /* Empty / Standby State: Investigation Flow Guide + Pending Verification Queue */
            <div className="flex-1 pt-4 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <p className="text-xs text-[#5C6460]">
                  Submit a report on the left to inspect real structured JSON extraction across the 4-stage civic verification flow:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      step: '01',
                      title: 'Incident & Vulnerability Extraction',
                      desc: 'Classifies incident type, urgency, people at risk, and elderly/medical vulnerability.',
                    },
                    {
                      step: '02',
                      title: 'Geospatial Anchor Guard',
                      desc: 'Maps verifiable landmarks only. Vague locations are held out of map pins.',
                    },
                    {
                      step: '03',
                      title: 'Duplicate & Contradiction Check',
                      desc: 'Merges multi-channel duplicates or flags conflicting road-passability claims.',
                    },
                    {
                      step: '04',
                      title: '4-Axis Reliability Scoring',
                      desc: 'Computes Corroboration, Specificity, Consistency, and Recency (0–100).',
                    },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className="rounded border border-[#E6E2DA] bg-[#FAF8F4]/70 p-3"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E6E2DA] text-[#4A6B5D]">
                          STEP {s.step}
                        </span>
                        <span className="text-xs font-semibold text-[#1E2321]">{s.title}</span>
                      </div>
                      <p className="text-[11px] text-[#5C6460] leading-relaxed">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Unverified Queue Preview for Immediate Investigation */}
              <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4]/50 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-[#1E2321]">
                    Currently Held in Verification Queue ({unverifiedReports.length})
                  </span>
                  <span className="text-[10.5px] text-[#5C6460]">
                    Click to enrich &amp; re-triage
                  </span>
                </div>
                {unverifiedReports.length === 0 ? (
                  <p className="text-[11px] text-[#5C6460]">
                    Verification queue is clear.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {unverifiedReports.map((item) => (
                      <div
                        key={item.id}
                        className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321]">
                              {item.id}
                            </span>
                            <SeverityBadge urgency={item.urgency} size="xs" />
                            <span className="text-[10.5px] text-[#8F6114]">
                              Missing: {item.missingInfo[0]}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5C6460] truncate">{item.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setChannel(item.channel);
                            setReporterLabel(item.reporterLabel);
                            setLocationHint('');
                            setText(item.text);
                            setInvestigatingUnverifiedId(item.id);
                          }}
                          className="px-2.5 py-1 rounded border border-[#4A6B5D]/35 bg-[#E8F1EC] hover:bg-[#dcebe2] text-[#2F5A45] text-[11px] font-medium shrink-0 cursor-pointer"
                        >
                          Load into Workbench
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Actual Structured AI Output Pipeline */
            <div className="pt-4 space-y-4 flex-1">
              {lastResult.response.fallbackReason && (
                <div className="rounded border border-[#C18A32]/40 bg-[#FEF5E4] px-3 py-2 text-[11px] text-[#8F6114] flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{lastResult.response.fallbackReason}</span>
                </div>
              )}

              {/* Routing Decision Header */}
              <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11.5px] font-medium ${
                      actionSummary(lastResult.response.action).pill
                    }`}
                  >
                    <GitMerge className="w-3.5 h-3.5" strokeWidth={1.65} />
                    {actionSummary(lastResult.response.action).title}
                  </span>
                </div>
                <span className="font-mono-tech text-xs font-semibold text-[#1E2321]">
                  {lastResult.targetId
                    ? `Cluster ${lastResult.targetId}`
                    : `Queue ${lastResult.unverifiedId}`}
                </span>
              </div>

              {/* STAGE 1: Classification, Urgency, People at Risk, Extracted Location */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FAF8F4] border border-[#E6E2DA] text-[#4A6B5D]">
                    01
                  </span>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
                    Incident Classification &amp; Extracted Attributes
                  </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] mb-1">
                      Classification
                    </span>
                    <span className="font-semibold text-[#1E2321]">
                      {lastResult.response.extracted.incidentType}
                    </span>
                  </div>

                  <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] mb-1">
                      Urgency
                    </span>
                    <SeverityBadge urgency={lastResult.response.extracted.urgency} />
                  </div>

                  <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] mb-1">
                      People at Risk
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tech font-semibold text-[#1E2321]">
                      <Users className="w-3.5 h-3.5 text-[#5B7A8C]" strokeWidth={1.65} />
                      {lastResult.response.extracted.peopleAtRisk}
                      {lastResult.response.extracted.vulnerableCount > 0 && (
                        <span className="font-sans text-[10.5px] font-medium text-[#8F6114]">
                          ({lastResult.response.extracted.vulnerableCount} vuln.)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] mb-1">
                      Extracted Location
                    </span>
                    <span className="font-medium text-[#1E2321] line-clamp-2">
                      {lastResult.response.extracted.neighborhood
                        ? `${lastResult.response.extracted.neighborhood} — ${
                            lastResult.response.extracted.landmark || 'Ward level'
                          }`
                        : 'Unverified / No Anchor'}
                    </span>
                  </div>
                </div>
              </div>

              {/* STAGE 2 & 3: Geospatial Verification + Duplicate / Contradiction Diff */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Stage 2: Extracted Location Map Preview */}
                <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] overflow-hidden flex flex-col">
                  <div className="px-3 py-2 border-b border-[#E6E2DA] bg-[#FFFFFF] flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#1E2321] inline-flex items-center gap-1.5">
                      {lastResult.response.extracted.approxCoords ? (
                        <MapPin className="w-3.5 h-3.5 text-[#4A6B5D]" strokeWidth={1.65} />
                      ) : (
                        <MapPinOff className="w-3.5 h-3.5 text-[#8F6114]" strokeWidth={1.65} />
                      )}
                      02. Geospatial Anchor
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#5C6460]">
                      {lastResult.response.extracted.approxCoords
                        ? `${lastResult.response.extracted.approxCoords.lat.toFixed(4)}, ${lastResult.response.extracted.approxCoords.lng.toFixed(4)}`
                        : 'Pin Held Out'}
                    </span>
                  </div>

                  {lastResult.response.extracted.approxCoords ? (
                    <div className="h-[155px] w-full relative">
                      <MapContainer
                        key={`${lastResult.response.extracted.approxCoords.lat}-${lastResult.response.extracted.approxCoords.lng}`}
                        center={[
                          lastResult.response.extracted.approxCoords.lat,
                          lastResult.response.extracted.approxCoords.lng,
                        ]}
                        zoom={14}
                        zoomControl={false}
                        dragging={false}
                        scrollWheelZoom={false}
                        attributionControl={true}
                        className="w-full h-full z-10"
                      >
                        <CivicTileLayer />
                        <Marker
                          position={[
                            lastResult.response.extracted.approxCoords.lat,
                            lastResult.response.extracted.approxCoords.lng,
                          ]}
                          icon={createPreviewPin(lastResult.response.reliabilityScore)}
                        />
                      </MapContainer>
                    </div>
                  ) : (
                    <div className="flex-1 p-4 flex flex-col items-center justify-center text-center min-h-[155px]">
                      <MapPinOff className="w-5 h-5 text-[#8F6114] mb-1.5" strokeWidth={1.65} />
                      <p className="text-xs font-semibold text-[#8F6114]">
                        Geospatial Guard Triggered
                      </p>
                      <p className="text-[11px] text-[#5C6460] mt-1">
                        No verifiable Hyderabad neighborhood or landmark extracted. Held in Verification Queue rather than guessing coordinates.
                      </p>
                    </div>
                  )}
                </div>

                {/* Stage 3: Duplicate Matching, Contradictions & Missing Info */}
                <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-3 flex flex-col justify-between gap-2.5">
                  <div>
                    <span className="block text-[11px] font-semibold text-[#1E2321] mb-2">
                      03. Duplicate &amp; Contradiction Check
                    </span>

                    {lastResult.response.contradictionDetected ? (
                      <div className="rounded border border-[#B85D43]/40 bg-[#F8ECE8] p-2.5 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A3F29]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>Contradiction Flagged</span>
                        </div>
                        <p className="text-[11px] text-[#9A3F29] leading-relaxed">
                          {lastResult.response.contradictionSummary}
                        </p>
                        {lastResult.matchedPriorClaim && (
                          <div className="grid grid-cols-1 gap-1 pt-1">
                            <div className="rounded bg-[#FFFFFF] border border-[#B85D43]/25 px-2 py-1 text-[10.5px]">
                              <span className="font-semibold text-[#5C6460]">Prior Claim: </span>
                              <span className="text-[#1E2321]">{lastResult.matchedPriorClaim}</span>
                            </div>
                            <div className="rounded bg-[#FFFFFF] border border-[#B85D43]/25 px-2 py-1 text-[10.5px]">
                              <span className="font-semibold text-[#9A3F29]">Incoming Claim: </span>
                              <span className="text-[#1E2321]">{lastResult.submittedText}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded border border-[#4A6B5D]/25 bg-[#E8F1EC]/60 p-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5A45]">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>
                            {lastResult.response.action === 'MERGED_INTO_CLUSTER'
                              ? `Corroborated Match (${lastResult.targetId})`
                              : lastResult.response.action === 'CREATED_NEW_CLUSTER'
                                ? `Distinct Incident (${lastResult.targetId})`
                                : 'No Conflicting Claims'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5C6460] mt-1">
                          {lastResult.response.suggestedClusterTitle}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Missing Info Sub-section */}
                  <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] p-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321] mb-1">
                      <HelpCircle className="w-3.5 h-3.5 text-[#C18A32]" strokeWidth={1.65} />
                      <span>Missing Information</span>
                    </div>
                    {lastResult.response.extracted.missingInfo.length === 0 ? (
                      <p className="text-[11px] text-[#2F5A45]">
                        All critical triage fields present.
                      </p>
                    ) : (
                      <ul className="space-y-0.5 text-[11px] text-[#8F6114]">
                        {lastResult.response.extracted.missingInfo.map((info, i) => (
                          <li key={i}>• {info}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* STAGE 4: Reliability Breakdown & Plain-English Reasoning */}
              <div className="rounded border border-[#E6E2DA] bg-[#FFFFFF] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#1E2321]">
                    04. Reliability Score Breakdown &amp; Reasoning
                  </span>
                  <div className="flex items-center gap-1.5 font-mono-tech text-xs">
                    <span className="font-semibold text-[#1E2321]">
                      {lastResult.response.reliabilityScore}/100
                    </span>
                    {lastResult.response.reliabilityDelta !== 0 && (
                      <span
                        className={
                          lastResult.response.reliabilityDelta > 0
                            ? 'text-[#2F5A45] font-semibold'
                            : 'text-[#B85D43] font-semibold'
                        }
                      >
                        ({lastResult.response.reliabilityDelta > 0 ? '+' : ''}
                        {lastResult.response.reliabilityDelta})
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <ReliabilityGauge
                    score={lastResult.response.reliabilityScore}
                    breakdown={lastResult.response.reliabilityBreakdown}
                    compact
                  />
                  <div className="h-[110px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={breakdownChartData}
                        layout="vertical"
                        margin={{ top: 2, right: 10, left: 2, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" horizontal={false} />
                        <XAxis
                          type="number"
                          domain={[0, 35]}
                          tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                          axisLine={{ stroke: '#E6E2DA' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="factor"
                          width={76}
                          tick={{ fontSize: 10, fill: '#1E2321' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val: unknown, _n: unknown, entry: { payload?: { max?: number } }) => [
                            `${val} / ${entry?.payload?.max ?? 35}`,
                            'Score',
                          ]}
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #E6E2DA',
                            borderRadius: '6px',
                            fontSize: '11px',
                          }}
                        />
                        <Bar dataKey="score" radius={[0, 3, 3, 0]}>
                          {breakdownChartData.map((item) => (
                            <Cell key={item.factor} fill={item.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded border border-[#E6E2DA] bg-[#FAF8F4] p-2.5 text-[11.5px] text-[#5C6460] space-y-1">
                  <p>
                    <span className="font-semibold text-[#1E2321]">AI Reasoning: </span>
                    {lastResult.response.reasoning}
                  </p>
                  <p>
                    <span className="font-semibold text-[#1E2321]">Priority Note: </span>
                    {lastResult.response.whyFirst}
                  </p>
                </div>
              </div>

              {showRawJson && (
                <pre className="rounded border border-[#E6E2DA] bg-[#FAF8F4] p-3 text-[11px] font-mono-tech text-[#1E2321] overflow-x-auto max-h-48">
                  {JSON.stringify(lastResult.response, null, 2)}
                </pre>
              )}

              {/* Footer Cross-Navigation */}
              <div className="pt-2 border-t border-[#E6E2DA] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#5C6460]">
                  State synced to Command Centre &amp; Dispatch Queue.
                </span>
                <div className="flex items-center gap-2">
                  {lastResult.targetId && onGoToDispatch && (
                    <button
                      type="button"
                      onClick={() => onGoToDispatch(lastResult.targetId!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#E6E2DA] bg-[#FFFFFF] hover:bg-[#FAF8F4] text-[#1E2321] text-xs font-medium cursor-pointer"
                    >
                      <span>Open in Dispatch</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenClusterOnMap(lastResult.targetId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] text-xs font-medium transition-colors cursor-pointer"
                  >
                    <span>Inspect on Command Centre</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.65} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
