import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker } from 'react-leaflet';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  GitMerge,
  Globe,
  HelpCircle,
  ImagePlus,
  Inbox,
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
import { type ResolvedTheme, useTheme } from '../context/ThemeContext';
import type {
  ClusterSummaryForAI,
  Coordinates,
  GeminiTriageResponse,
  IntakeDraft,
  IntakeSubmissionRecord,
  ReportChannel,
} from '../types/flood';
import { CivicTileLayer } from './CivicTileLayer';
import { ReliabilityGauge } from './ReliabilityGauge';
import { SeverityBadge } from './SeverityBadge';

interface ReportIntakeViewProps {
  onOpenClusterOnMap: (clusterId: string | null) => void;
  onGoToDispatch?: (clusterId: string) => void;
  initialDraft?: IntakeDraft | null;
  onClearDraft?: () => void;
  selectedSubmissionId?: string | null;
  onSelectSubmissionId?: (id: string | null) => void;
}

const CHANNELS: Array<{ id: ReportChannel; icon: React.ReactNode }> = [
  { id: 'WhatsApp', icon: <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Phone Call', icon: <Phone className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Social Media', icon: <Radio className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Helpline', icon: <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.65} /> },
  { id: 'Citizen Web Portal', icon: <Globe className="w-3.5 h-3.5" strokeWidth={1.65} /> },
];

interface QuickFillPreset {
  id: string;
  label: string;
  tag: string;
  channel: ReportChannel;
  reporterLabel: string;
  locationHint: string;
  lat: string;
  lng: string;
  text: string;
}

const QUICK_FILL_PRESETS: QuickFillPreset[] = [
  {
    id: 'citizen-portal',
    label: 'Citizen Web Portal — GPS Pin & Flooded Colony',
    tag: 'Web Portal',
    channel: 'Citizen Web Portal',
    reporterLabel: '',
    locationHint: 'Kothapet Musi Low-Lying Bank',
    lat: '17.3713',
    lng: '78.5432',
    text: 'Citizen portal report: Stormwater backing up into Kothapet ground-floor apartments near Musi bank. Water above knee height, 6 residents including 2 elderly waiting for evacuation.',
  },
  {
    id: 'duplicate',
    label: 'Duplicate Corroboration — Uppal Bridge',
    tag: 'Merge Test',
    channel: 'WhatsApp',
    reporterLabel: 'Commuter WhatsApp Tip',
    locationHint: 'Uppal Ring Road Bridge, Metro Pillar C142',
    lat: '',
    lng: '',
    text: 'Uppal bridge west ramp near metro pillar C142 flooded waist-high. 5 more people stranded on divider wall waiting for boat rescue.',
  },
  {
    id: 'contradiction',
    label: 'Contradictory Report — Road Clear vs. Flooded',
    tag: 'Conflict Test',
    channel: 'Social Media',
    reporterLabel: '@hyd_night_drive',
    locationHint: 'Uppal bridge west approach toward Ramanthapur',
    lat: '',
    lng: '',
    text: 'Just drove across Uppal bridge west approach toward Ramanthapur—road is clear and passable, traffic moving smoothly, no flooding seen.',
  },
  {
    id: 'unlocated',
    label: 'Location-less Distress Call — No Coordinates',
    tag: 'Pin Guard Test',
    channel: 'Phone Call',
    reporterLabel: 'Dropped Call #8821',
    locationHint: '',
    lat: '',
    lng: '',
    text: 'Water rising inside bedroom near big banyan tree behind blue gate! 3 elderly residents cannot walk, phone battery 2%, please help fast!',
  },
  {
    id: 'new-cluster',
    label: 'New Incident — Malkajgiri Railway Underbridge',
    tag: 'New Cluster Test',
    channel: 'Helpline',
    reporterLabel: 'GHMC Helpline #1148',
    locationHint: 'Malkajgiri Railway Underbridge',
    lat: '',
    lng: '',
    text: 'Malkajgiri railway underbridge submerged up to 5 feet after drain backflow. School van with 7 passengers stranded near Safilguda ramp.',
  },
];

function createPreviewPin(score: number, theme: ResolvedTheme): L.DivIcon {
  const isDark = theme === 'dark';
  return L.divIcon({
    className: 'flood-pin-icon',
    html: `<div style="
      width:34px;height:26px;border-radius:6px;
      background:${isDark ? '#F0F1EC' : '#1E2321'};
      border:2px solid ${isDark ? '#88A995' : '#4A6B5D'};
      color:${isDark ? '#171B19' : '#FFFFFF'};
      font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:600;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 6px rgba(0,0,0,0.25);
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
  selectedSubmissionId,
  onSelectSubmissionId,
}) => {
  const {
    clusters,
    unverifiedReports,
    intakeSubmissions,
    persistenceInfo,
    apiEngineState: engineState,
    activeGeminiModel: configuredModel,
    refreshApiHealth,
    reportEngineState,
    applyTriageResult,
  } = useFlood();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [channel, setChannel] = useState<ReportChannel>('WhatsApp');
  const [reporterLabel, setReporterLabel] = useState<string>('');
  const [locationHint, setLocationHint] = useState<string>('');
  const [latInput, setLatInput] = useState<string>('');
  const [lngInput, setLngInput] = useState<string>('');
  const [text, setText] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [investigatingUnverifiedId, setInvestigatingUnverifiedId] = useState<string | undefined>(
    undefined
  );
  const [evidenceImage, setEvidenceImage] = useState<string | undefined>(undefined);
  const [evidenceCaption, setEvidenceCaption] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [successBadge, setSuccessBadge] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const [internalSelectedSubmissionId, setInternalSelectedSubmissionId] = useState<string | null>(
    selectedSubmissionId ?? null
  );
  const [latencyBySubmissionId, setLatencyBySubmissionId] = useState<Record<string, number>>({});

  useEffect(() => {
    if (selectedSubmissionId !== undefined) {
      setInternalSelectedSubmissionId(selectedSubmissionId);
    }
  }, [selectedSubmissionId]);

  const activeSubmission: IntakeSubmissionRecord | null = useMemo(() => {
    if (intakeSubmissions.length === 0) return null;
    if (internalSelectedSubmissionId) {
      const matched = intakeSubmissions.find((s) => s.id === internalSelectedSubmissionId);
      if (matched) return matched;
    }
    return intakeSubmissions[0];
  }, [intakeSubmissions, internalSelectedSubmissionId]);

  const lastResult = useMemo(() => {
    if (!activeSubmission) return null;
    const priorCluster = activeSubmission.targetClusterId
      ? clusters.find((c) => c.id === activeSubmission.targetClusterId)
      : undefined;
    const matchedPriorClaim =
      priorCluster?.reports.find((r) => r.id !== activeSubmission.reportId)?.text ?? null;
    return {
      submission: activeSubmission,
      response: activeSubmission.triage,
      targetId: activeSubmission.targetClusterId,
      unverifiedId: activeSubmission.unverifiedId,
      submittedText: activeSubmission.originalText,
      submittedChannel: activeSubmission.channel,
      latencyMs: latencyBySubmissionId[activeSubmission.id],
      matchedPriorClaim,
    };
  }, [activeSubmission, clusters, latencyBySubmissionId]);

  const checkHealth = () => {
    void refreshApiHealth();
  };

  useEffect(() => {
    if (initialDraft) {
      setChannel(initialDraft.channel);
      setReporterLabel(initialDraft.reporterLabel);
      setLocationHint(initialDraft.locationHint);
      setText(initialDraft.text);
      setLatInput('');
      setLngInput('');
      setInvestigatingUnverifiedId(initialDraft.unverifiedId);
      setActivePresetId(null);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [initialDraft]);

  const handleQuickFill = (preset: QuickFillPreset) => {
    setChannel(preset.channel);
    setReporterLabel(preset.reporterLabel);
    setLocationHint(preset.locationHint);
    setLatInput(preset.lat);
    setLngInput(preset.lng);
    setText(preset.text);
    setActivePresetId(preset.id);
    setInvestigatingUnverifiedId(undefined);
    onClearDraft?.();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSuccessBadge(null);
  };

  const handleClearForm = () => {
    setReporterLabel('');
    setLocationHint('');
    setLatInput('');
    setLngInput('');
    setText('');
    setEvidenceImage(undefined);
    setEvidenceCaption('');
    setActivePresetId(null);
    setInvestigatingUnverifiedId(undefined);
    onClearDraft?.();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSuccessBadge(null);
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

  const parseOptionalCoords = (): { coords?: Coordinates; error?: string } => {
    const latTrim = latInput.trim();
    const lngTrim = lngInput.trim();
    if (!latTrim && !lngTrim) return {};
    if (!latTrim || !lngTrim) {
      return {
        error: 'Enter both Latitude and Longitude, or leave both coordinate fields blank.',
      };
    }
    const lat = Number(latTrim);
    const lng = Number(lngTrim);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { error: 'Coordinates must be valid decimal numbers (e.g., 17.4126, 78.5410).' };
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {
        error: 'Latitude must be between -90 and 90; Longitude must be between -180 and 180.',
      };
    }
    return { coords: { lat, lng } };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setSuccessBadge(null);

    const trimmed = text.trim();
    if (!trimmed) {
      setErrorMsg('Enter an incoming flood description or load a scenario to analyze.');
      return;
    }

    const { coords: submittedCoords, error: coordError } = parseOptionalCoords();
    if (coordError) {
      setErrorMsg(coordError);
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
      let tokenHeader: Record<string, string> = {};
      try {
        const tok = sessionStorage.getItem('flood_night_officer_token');
        if (tok) tokenHeader = { Authorization: `Bearer ${tok}` };
      } catch {
        // Ignore storage error
      }
      const res = await fetch('/api/triage', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...tokenHeader },
        body: JSON.stringify({
          channel,
          text: trimmed,
          reporterLabel: reporterLabel.trim() || undefined,
          locationHint: locationHint.trim() || undefined,
          submittedCoords,
          hasEvidenceImage: Boolean(evidenceImage),
          existingClusters,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 500) {
          void refreshApiHealth();
        }
        throw new Error(
          errBody.error ||
            `Triage API returned status ${res.status}. Ensure the Express API server (:3001) is running.`
        );
      }

      const triageData = (await res.json()) as GeminiTriageResponse;
      const elapsedMs = Math.round(performance.now() - startedAt);

      const applied = applyTriageResult(channel, trimmed, reporterLabel, triageData, {
        locationHint: locationHint.trim() || undefined,
        evidenceImage,
        evidenceCaption: evidenceCaption || undefined,
        resolvedUnverifiedId: investigatingUnverifiedId,
        submittedCoords,
      });

      reportEngineState(
        triageData.source !== 'deterministic-fallback' ? 'gemini' : 'fallback',
        triageData.source
      );
      setInvestigatingUnverifiedId(undefined);
      onClearDraft?.();

      const routingLabel =
        triageData.action === 'MERGED_INTO_CLUSTER' && applied.createdOrUpdatedClusterId
          ? `Merged into ${applied.createdOrUpdatedClusterId}`
          : triageData.action === 'CREATED_NEW_CLUSTER' && applied.createdOrUpdatedClusterId
            ? `Created cluster ${applied.createdOrUpdatedClusterId}`
            : `Added to Needs Verification${applied.unverifiedId ? ` (${applied.unverifiedId})` : ''}`;
      const badgeLabel = applied.createdOrUpdatedClusterId
        ? applied.createdOrUpdatedClusterId
        : applied.unverifiedId ?? 'NEEDS VERIFICATION';
      setSuccessBadge(badgeLabel);
      setSuccessMsg(`${routingLabel} — Saved ${channel} report (${applied.submission.reportId}).`);

      setInternalSelectedSubmissionId(applied.submission.id);
      onSelectSubmissionId?.(applied.submission.id);
      setLatencyBySubmissionId((prev) => ({
        ...prev,
        [applied.submission.id]: elapsedMs,
      }));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach /api/triage. Verify the backend API server is running.';
      setErrorMsg(msg);
      if (err instanceof TypeError) {
        reportEngineState('offline');
      } else {
        void refreshApiHealth();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const breakdownChartData = useMemo(() => {
    if (!lastResult) return [];
    const b = lastResult.response.reliabilityBreakdown;
    const pColor = isDark ? '#88A995' : '#4A6B5D';
    const sColor = isDark ? '#91AFC0' : '#5B7A8C';
    const cColor = isDark ? '#D17B62' : '#B85D43';
    return [
      { factor: 'Corroboration', score: b.corroboration, max: 35, fill: pColor },
      { factor: 'Specificity', score: b.specificity, max: 30, fill: sColor },
      {
        factor: 'Consistency',
        score: b.consistency,
        max: 20,
        fill: b.consistency <= 8 ? cColor : pColor,
      },
      { factor: 'Recency', score: b.recency, max: 15, fill: isDark ? '#6D8F7B' : '#2F5A45' },
    ];
  }, [lastResult, isDark]);

  const previewPinIcon = useMemo(() => {
    if (!lastResult) return null;
    return createPreviewPin(lastResult.response.reliabilityScore, resolvedTheme);
  }, [lastResult, resolvedTheme]);

  const actionSummary = (action: GeminiTriageResponse['action']) => {
    switch (action) {
      case 'MERGED_INTO_CLUSTER':
        return {
          title: 'Duplicate Matched — Merged into Active Cluster',
          pill: 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/40 dark:text-[#9CC0AA]',
        };
      case 'CREATED_NEW_CLUSTER':
        return {
          title: 'Distinct Location Verified — Created New Cluster',
          pill: 'bg-[#EBF0F4] border-[#5B7A8C]/35 text-[#3B5A6E] dark:bg-[#1E2930] dark:border-[#91AFC0]/40 dark:text-[#A5C2D2]',
        };
      case 'ROUTED_TO_NEEDS_VERIFICATION':
        return {
          title: 'Insufficient Location Anchor — Held for Verification',
          pill: 'bg-[#FEF5E4] border-[#C18A32]/40 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/45 dark:text-[#E6B96C]',
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Investigation Workspace Bar */}
      <div className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              Incoming Report Intake &amp; AI Triage Investigation
            </h1>
            <span className="hidden md:inline-block font-mono-tech text-[10.5px] px-2 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9]">
              POST /api/triage
            </span>
          </div>
          <p className="text-xs text-[#5C6460] dark:text-[#A6B0A9] mt-0.5">
            Structured field extraction across citizen channels including Citizen Web Portal, cluster deduplication, contradiction detection, and non-hallucination location safety guard.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono-tech ${
              engineState === 'gemini'
                ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/35 dark:text-[#9CC0AA]'
                : engineState === 'fallback'
                  ? 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/40 dark:text-[#E6B96C]'
                  : engineState === 'offline'
                    ? 'bg-[#F8ECE8] border-[#B85D43]/35 text-[#9A3F29] dark:bg-[#2E201C] dark:border-[#D17B62]/40 dark:text-[#E59B85]'
                    : 'bg-[#FAF8F4] border-[#E6E2DA] text-[#5C6460] dark:bg-[#171B19] dark:border-[#343D37] dark:text-[#A6B0A9]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.65} />
            <span>
              {engineState === 'gemini'
                ? `Gemini (${configuredModel})`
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
              className="p-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:bg-[#FFFFFF] dark:hover:bg-[#28302B] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          )}
        </div>
      </div>

      {successMsg && !errorMsg && (
        <div
          role="status"
          data-testid="intake-routing-banner"
          className="rounded-md border border-[#4A6B5D]/40 dark:border-[#88A995]/45 bg-[#E8F1EC] dark:bg-[#1F2D26] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#2F5A45] dark:text-[#9CC0AA]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.85} />
            <span className="font-semibold">{successMsg}</span>
          </div>
          {successBadge && (
            <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#FFFFFF]/80 dark:bg-[#171B19]/80 border border-[#4A6B5D]/30 dark:border-[#88A995]/35">
              {successBadge}
            </span>
          )}
        </div>
      )}

      {/* Incoming Citizen & Multi-Channel Submissions Queue */}
      {intakeSubmissions.length > 0 && (
        <section
          aria-label="Incoming Live Submissions"
          className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-3 sm:p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-[#4A6B5D] dark:text-[#88A995]" strokeWidth={1.65} />
              <h2 className="font-display text-[13.5px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                Incoming Citizen &amp; Field Submissions
              </h2>
              <span className="font-mono-tech text-[10.5px] px-1.5 py-0.5 rounded bg-[#E8F1EC] dark:bg-[#1F2D26] border border-[#4A6B5D]/25 dark:border-[#88A995]/30 text-[#2F5A45] dark:text-[#9CC0AA] font-semibold">
                {intakeSubmissions.length}
              </span>
            </div>
            <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
              Select any submission to inspect full Gemini triage &amp; reliability analysis
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {intakeSubmissions.slice(0, 6).map((sub) => {
              const isSelected = activeSubmission?.id === sub.id;
              const isPortal = sub.channel === 'Citizen Web Portal';
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setInternalSelectedSubmissionId(sub.id);
                    onSelectSubmissionId?.(sub.id);
                  }}
                  className={`text-left p-2.5 rounded border transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'border-[#4A6B5D] dark:border-[#88A995] bg-[#E8F1EC]/50 dark:bg-[#1F2D26]/80'
                      : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:border-[#4A6B5D]/45 dark:hover:border-[#88A995]/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isPortal && (
                        <Globe
                          className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995] shrink-0"
                          strokeWidth={1.75}
                        />
                      )}
                      <span className="font-mono-tech text-[11px] font-bold text-[#1E2321] dark:text-[#F0F1EC]">
                        {sub.reportId}
                      </span>
                      <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC] truncate">
                        {sub.channel}
                      </span>
                    </div>
                    <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9] shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {sub.submittedAt}
                    </span>
                  </div>

                  <p className="text-[11.5px] text-[#1E2321] dark:text-[#F0F1EC] line-clamp-2">
                    “{sub.originalText}”
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                    <span className="text-[#5C6460] dark:text-[#A6B0A9] truncate max-w-[58%]">
                      {sub.landmarkInput ||
                        sub.triage.extracted.landmark ||
                        sub.triage.extracted.neighborhood ||
                        'Location unverified'}
                    </span>
                    <span
                      className={`font-medium px-1.5 py-0.5 rounded border ${
                        sub.verificationStatus === 'Corroborated' ||
                        sub.verificationStatus === 'Field verified'
                          ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/35 dark:text-[#9CC0AA]'
                          : sub.verificationStatus === 'Needs verification' ||
                              sub.verificationStatus === 'New report'
                            ? 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/40 dark:text-[#E6B96C]'
                            : sub.verificationStatus === 'Contradictory information' ||
                                sub.verificationStatus === 'Marked false after review'
                              ? 'bg-[#F8ECE8] border-[#B85D43]/35 text-[#9A3F29] dark:bg-[#2E201C] dark:border-[#D17B62]/40 dark:text-[#E59B85]'
                              : 'bg-[#EBF0F4] border-[#5B7A8C]/35 text-[#3B5A6E] dark:bg-[#1E2930] dark:border-[#91AFC0]/40 dark:text-[#A5C2D2]'
                      }`}
                    >
                      {sub.verificationStatus}
                      {sub.targetClusterId ? ` (${sub.targetClusterId})` : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Two-Column Investigation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Source, Natural-Language Input, Location/Coords, Evidence & Scenarios */}
        <section
          aria-label="Report Submission Workbench"
          className="lg:col-span-5 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4 space-y-4"
        >
          {investigatingUnverifiedId && (
            <div className="rounded border border-[#C18A32]/40 dark:border-[#D6A146]/45 bg-[#FEF5E4] dark:bg-[#2B2417] px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-[#8F6114] dark:text-[#E6B96C]">
              <span>
                Investigating{' '}
                <span className="font-mono-tech font-semibold">{investigatingUnverifiedId}</span> —
                add callback location hint or coordinates to resolve.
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
              <span className="text-[10.5px] uppercase tracking-wider font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
                Quick-Fill Investigation Scenarios
              </span>
              <span className="text-[10.5px] text-[#848B87] dark:text-[#7C8780]">
                {QUICK_FILL_PRESETS.length} test paths
              </span>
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
                        ? 'border-[#4A6B5D] dark:border-[#88A995] bg-[#E8F1EC]/55 dark:bg-[#1F2D26] text-[#1E2321] dark:text-[#F0F1EC]'
                        : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:border-[#4A6B5D]/40 dark:hover:border-[#88A995]/50 text-[#1E2321] dark:text-[#F0F1EC]'
                    }`}
                  >
                    <span className="font-medium leading-snug">{preset.label}</span>
                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] shrink-0">
                      {preset.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-3.5 pt-2 border-t border-[#E6E2DA] dark:border-[#343D37]"
          >
            {/* Report Source Channel */}
            <div>
              <label className="block text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1.5">
                Report Source Channel
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {CHANNELS.map((ch) => {
                  const isPortal = ch.id === 'Citizen Web Portal';
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChannel(ch.id)}
                      className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                        isPortal ? 'col-span-2 sm:col-span-2' : ''
                      } ${
                        channel === ch.id
                          ? 'bg-[#4A6B5D] border-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:border-[#88A995] dark:text-[#141916]'
                          : 'bg-[#FFFFFF] dark:bg-[#171B19] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                      }`}
                    >
                      {ch.icon}
                      <span className="truncate">{ch.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Natural Language Input */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="report-text"
                  className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]"
                >
                  {channel === 'Citizen Web Portal'
                    ? 'Flood Description (Citizen Report)'
                    : 'Natural-Language Incoming Report'}
                </label>
                <span className="font-mono-tech text-[10px] text-[#848B87] dark:text-[#7C8780]">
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
                  if (successMsg) setSuccessMsg(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isLoading) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={
                  channel === 'Citizen Web Portal'
                    ? 'Describe water depth, trapped residents, hazards, or access conditions...'
                    : 'Paste raw WhatsApp distress message, emergency helpline transcript, or social media post...'
                }
                className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-3 py-2 text-xs text-[#1E2321] dark:text-[#F0F1EC] leading-relaxed placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995] focus:ring-1 focus:ring-[#4A6B5D] dark:focus:ring-[#88A995]"
              />
            </div>

            {/* Landmark & Optional Contact Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="location-hint"
                  className="block text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1"
                >
                  Landmark / Ward{' '}
                  <span className="font-normal text-[#848B87] dark:text-[#7C8780]">(optional)</span>
                </label>
                <input
                  id="location-hint"
                  type="text"
                  value={locationHint}
                  onChange={(e) => {
                    setLocationHint(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g., Tarnaka Lane 4"
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />
              </div>

              <div>
                <label
                  htmlFor="reporter-label"
                  className="block text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1"
                >
                  {channel === 'Citizen Web Portal' ? 'Contact Info' : 'Caller / Handle'}{' '}
                  <span className="font-normal text-[#848B87] dark:text-[#7C8780]">(optional)</span>
                </label>
                <input
                  id="reporter-label"
                  type="text"
                  value={reporterLabel}
                  onChange={(e) => setReporterLabel(e.target.value)}
                  placeholder={
                    channel === 'Citizen Web Portal'
                      ? 'Optional phone, email, or name'
                      : 'e.g., Dial 100, @hyd_watch'
                  }
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />
              </div>
            </div>

            {/* Optional Coordinates (Latitude / Longitude) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                  Coordinates (Lat / Lng){' '}
                  <span className="font-normal text-[#848B87] dark:text-[#7C8780]">(optional)</span>
                </span>
                {(latInput || lngInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLatInput('');
                      setLngInput('');
                      setErrorMsg(null);
                    }}
                    className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                  >
                    Clear coords
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  id="coord-lat"
                  type="text"
                  inputMode="decimal"
                  aria-label="Latitude (optional)"
                  value={latInput}
                  onChange={(e) => {
                    setLatInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Lat (e.g. 17.4126)"
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs font-mono-tech text-[#1E2321] dark:text-[#F0F1EC] placeholder:font-sans placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />
                <input
                  id="coord-lng"
                  type="text"
                  inputMode="decimal"
                  aria-label="Longitude (optional)"
                  value={lngInput}
                  onChange={(e) => {
                    setLngInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Lng (e.g. 78.5410)"
                  className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs font-mono-tech text-[#1E2321] dark:text-[#F0F1EC] placeholder:font-sans placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />
              </div>
            </div>

            {/* Optional Field Evidence Attachment */}
            <div>
              <span className="block text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1">
                Field Photo Evidence{' '}
                <span className="font-normal text-[#848B87] dark:text-[#7C8780]">(optional)</span>
              </span>
              {evidenceImage ? (
                <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-2 flex items-center gap-2.5">
                  <img
                    src={evidenceImage}
                    alt="Attached evidence preview"
                    className="w-12 h-12 object-cover rounded border border-[#E6E2DA] dark:border-[#343D37] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                      {evidenceCaption || 'Evidence attached'}
                    </p>
                    <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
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
                    className="p-1 rounded text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#B85D43] dark:hover:text-[#D17B62] hover:bg-[#F8ECE8] dark:hover:bg-[#2E201C] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-between gap-2 rounded border border-dashed border-[#D3CEC3] dark:border-[#46534A] bg-[#FAF8F4] dark:bg-[#171B19] hover:border-[#4A6B5D] dark:hover:border-[#88A995] px-3 py-2 cursor-pointer transition-colors">
                  <span className="inline-flex items-center gap-2 text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                    <ImagePlus
                      className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                      strokeWidth={1.65}
                    />
                    <span>Attach flood image (&lt; 1.5 MB)</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#4A6B5D] dark:text-[#88A995]">
                    Select file
                  </span>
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
                className="rounded border border-[#B85D43]/40 dark:border-[#D17B62]/45 bg-[#F8ECE8] dark:bg-[#2E201C] px-3 py-2 flex items-start gap-2 text-[11.5px] text-[#9A3F29] dark:text-[#E59B85]"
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

            {successMsg && !errorMsg && (
              <div
                role="status"
                className="rounded border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-[#2F5A45] dark:text-[#9CC0AA]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="font-medium truncate">{successMsg}</span>
                </div>
                {successBadge && (
                  <span className="font-mono-tech text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-[#FFFFFF]/80 dark:bg-[#171B19]/80 border border-[#4A6B5D]/30 dark:border-[#88A995]/35 shrink-0">
                    {successBadge}
                  </span>
                )}
              </div>
            )}

            <div className="sticky bottom-0 z-20 bg-[#FFFFFF] dark:bg-[#222925] border-t border-[#E6E2DA] dark:border-[#343D37] -mx-4 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:px-0 lg:py-0 lg:pt-1 lg:border-t-0 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClearForm}
                className="px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:bg-[#FFFFFF] dark:hover:bg-[#28302B] text-[11.5px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
              >
                Clear
              </button>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] disabled:opacity-60 disabled:cursor-not-allowed text-[#FFFFFF] text-xs font-medium transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.65} />
                <span>{isLoading ? 'Running Triage...' : 'Analyze & Route Report'}</span>
              </button>
            </div>
          </form>

          {lastResult && unverifiedReports.length > 0 && (
            <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/70 dark:bg-[#171B19] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                  Verification Queue ({unverifiedReports.length})
                </span>
                <span className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                  Missing / unconfirmed location
                </span>
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {unverifiedReports.map((item) => (
                  <div
                    key={item.id}
                    className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono-tech text-[10.5px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                          {item.id}
                        </span>
                        <SeverityBadge urgency={item.urgency} size="xs" />
                        <span className="text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                          {item.channel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] truncate mt-0.5">
                        {item.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setChannel(item.channel);
                        setReporterLabel(item.reporterLabel);
                        setLocationHint('');
                        setLatInput('');
                        setLngInput('');
                        setText(item.text);
                        setInvestigatingUnverifiedId(item.id);
                      }}
                      className="px-2 py-1 rounded border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA] text-[10.5px] font-medium shrink-0 cursor-pointer"
                    >
                      Enrich
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Visual AI Analysis Flow & Structured Results */}
        <section
          aria-label="Structured AI Triage Investigation Results"
          className="lg:col-span-7 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4 min-h-[580px] flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E2DA] dark:border-[#343D37]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#4A6B5D] dark:text-[#88A995]" strokeWidth={1.65} />
              <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                Structured Triage Analysis Pipeline
              </h2>
            </div>

            {lastResult && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] px-2 py-0.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC]">
                  {lastResult.submittedChannel === 'Citizen Web Portal' && (
                    <Globe className="w-3 h-3 text-[#4A6B5D] dark:text-[#88A995]" />
                  )}
                  {lastResult.submittedChannel}
                </span>
                <span
                  className={`font-mono-tech text-[10.5px] px-2 py-0.5 rounded border ${
                    lastResult.response.source !== 'deterministic-fallback'
                      ? 'bg-[#E8F1EC] border-[#4A6B5D]/30 text-[#2F5A45] dark:bg-[#1F2D26] dark:border-[#88A995]/35 dark:text-[#9CC0AA]'
                      : 'bg-[#FEF5E4] border-[#C18A32]/35 text-[#8F6114] dark:bg-[#2B2417] dark:border-[#D6A146]/40 dark:text-[#E6B96C]'
                  }`}
                >
                  {lastResult.response.source}
                </span>
                {lastResult.latencyMs !== undefined && (
                  <span className="font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                    {lastResult.latencyMs} ms
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowRawJson((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[10.5px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                >
                  <Code2 className="w-3 h-3" strokeWidth={1.65} />
                  <span>{showRawJson ? 'Hide JSON' : 'Raw JSON'}</span>
                </button>
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="pt-4 space-y-4 animate-pulse" aria-busy="true">
              <div className="h-14 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-16 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="h-44 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]" />
                <div className="h-44 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]" />
              </div>
              <div className="h-24 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]" />
            </div>
          ) : !lastResult ? (
            <div className="flex-1 pt-4 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <p className="text-xs text-[#5C6460] dark:text-[#A6B0A9]">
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
                      desc: 'Maps verifiable landmarks or submitted GPS coordinates. Vague locations are held out of map pins.',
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
                      className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/70 dark:bg-[#171B19] p-3"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#4A6B5D] dark:text-[#88A995]">
                          STEP {s.step}
                        </span>
                        <span className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                          {s.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
                        {s.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/50 dark:bg-[#171B19] p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                    Currently Held in Verification Queue ({unverifiedReports.length})
                  </span>
                  <span className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                    Click to enrich &amp; re-triage
                  </span>
                </div>
                {unverifiedReports.length === 0 ? (
                  <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                    Verification queue is clear.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {unverifiedReports.map((item) => (
                      <div
                        key={item.id}
                        className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                              {item.id}
                            </span>
                            <SeverityBadge urgency={item.urgency} size="xs" />
                            <span className="text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                              {item.channel}
                            </span>
                            <span className="text-[10.5px] text-[#8F6114] dark:text-[#E6B96C]">
                              Missing: {item.missingInfo[0]}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
                            {item.text}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setChannel(item.channel);
                            setReporterLabel(item.reporterLabel);
                            setLocationHint('');
                            setLatInput('');
                            setLngInput('');
                            setText(item.text);
                            setInvestigatingUnverifiedId(item.id);
                          }}
                          className="px-2.5 py-1 rounded border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] hover:bg-[#dcebe2] dark:hover:bg-[#27382F] text-[#2F5A45] dark:text-[#9CC0AA] text-[11px] font-medium shrink-0 cursor-pointer"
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
                <div className="rounded border border-[#C18A32]/40 dark:border-[#D6A146]/45 bg-[#FEF5E4] dark:bg-[#2B2417] px-3 py-2 text-[11px] text-[#8F6114] dark:text-[#E6B96C] flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{lastResult.response.fallbackReason}</span>
                </div>
              )}

              {/* Routing Decision Header */}
              <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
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
                <span className="font-mono-tech text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                  {lastResult.targetId
                    ? `Cluster ${lastResult.targetId}`
                    : `Queue ${lastResult.unverifiedId}`}
                </span>
              </div>

              {/* Preserved Original Citizen / Intake Submission Context */}
              <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC] inline-flex items-center gap-1">
                      {lastResult.submission.channel === 'Citizen Web Portal' && (
                        <Globe className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]" />
                      )}
                      1. Original Claim · {lastResult.submission.channel}
                    </span>
                    <span className="font-mono-tech px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC]">
                      ID: {lastResult.submission.reportId}
                    </span>
                    <span className="font-mono-tech text-[#5C6460] dark:text-[#A6B0A9]">
                      {lastResult.submission.submittedAt}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-mono-tech text-[10px] px-1.5 py-0.5 rounded border ${
                        lastResult.submission.aiStatus === 'completed'
                          ? 'border-[#4A6B5D]/30 bg-[#E8F1EC] text-[#2F5A45] dark:bg-[#1F2D26] dark:text-[#9CC0AA]'
                          : lastResult.submission.aiStatus === 'failed'
                            ? 'border-[#B85D43]/40 bg-[#F8ECE8] text-[#9A3F29] dark:bg-[#2E201C] dark:text-[#E59B85]'
                            : 'border-[#C18A32]/35 bg-[#FEF5E4] text-[#8F6114] dark:bg-[#2B2417] dark:text-[#E6B96C]'
                      }`}
                    >
                      AI: {lastResult.submission.aiStatus}
                    </span>
                    <span className="font-medium text-[#2F5A45] dark:text-[#9CC0AA]">
                      Status: {lastResult.submission.verificationStatus}
                    </span>
                  </div>
                </div>

                <p className="text-[12.5px] text-[#1E2321] dark:text-[#F0F1EC] leading-relaxed">
                  “{lastResult.submission.originalText}”
                </p>

                <div className="flex flex-wrap gap-3 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                  <span>
                    <strong className="text-[#1E2321] dark:text-[#F0F1EC]">Submitted Landmark:</strong>{' '}
                    {lastResult.submission.landmarkInput || 'Not specified by reporter'}
                  </span>
                  {lastResult.submission.submittedCoords && (
                    <span className="font-mono-tech">
                      <strong className="font-sans text-[#1E2321] dark:text-[#F0F1EC]">GPS:</strong>{' '}
                      {lastResult.submission.submittedCoords.lat.toFixed(4)},{' '}
                      {lastResult.submission.submittedCoords.lng.toFixed(4)}
                    </span>
                  )}
                  {lastResult.submission.contactInfo && (
                    <span>
                      <strong className="text-[#1E2321] dark:text-[#F0F1EC]">Callback (Officer-Only):</strong>{' '}
                      {lastResult.submission.contactInfo}
                    </span>
                  )}
                </div>

                {lastResult.submission.trustSignals && (
                  <div className="pt-2 border-t border-[#E6E2DA] dark:border-[#343D37] space-y-1 text-[11px]">
                    <div className="flex flex-wrap gap-2 text-[#5C6460] dark:text-[#A6B0A9]">
                      <span>
                        <strong className="text-[#1E2321] dark:text-[#F0F1EC]">
                          Location Consistency:
                        </strong>{' '}
                        {lastResult.submission.trustSignals.locationConsistency}
                      </span>
                      <span>·</span>
                      <span>
                        <strong className="text-[#1E2321] dark:text-[#F0F1EC]">
                          Word Similarity:
                        </strong>{' '}
                        {lastResult.submission.trustSignals.similarityScore}%
                      </span>
                    </div>
                    {lastResult.submission.trustSignals.coordinatedWarning && (
                      <p className="text-[#8F6114] dark:text-[#E6B96C] font-medium">
                        {lastResult.submission.trustSignals.coordinatedWarning}
                      </p>
                    )}
                    {lastResult.submission.trustSignals.repeatedImageMatchIds.length > 0 && (
                      <p className="text-[#9A3F29] dark:text-[#E59B85] font-medium">
                        {lastResult.submission.trustSignals.evidenceCheckNote}
                      </p>
                    )}
                  </div>
                )}

                {lastResult.submission.evidenceImage && (
                  <div className="flex items-center gap-2 pt-1">
                    <img
                      src={lastResult.submission.evidenceImage}
                      alt="Submitted flood evidence"
                      className="w-12 h-12 rounded object-cover border border-[#E6E2DA] dark:border-[#343D37]"
                    />
                    <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                      {lastResult.submission.evidenceCaption || 'Attached photo evidence'}
                    </span>
                  </div>
                )}
              </div>

              {/* STAGE 1: Classification, Urgency, People at Risk, Extracted Location */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] text-[#4A6B5D] dark:text-[#88A995]">
                    01
                  </span>
                  <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
                    Incident Classification &amp; Extracted Attributes
                  </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9] mb-1">
                      Classification
                    </span>
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {lastResult.response.extracted.incidentType}
                    </span>
                  </div>

                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9] mb-1">
                      Urgency
                    </span>
                    <SeverityBadge urgency={lastResult.response.extracted.urgency} />
                  </div>

                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9] mb-1">
                      People at Risk
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      <Users
                        className="w-3.5 h-3.5 text-[#5B7A8C] dark:text-[#91AFC0]"
                        strokeWidth={1.65}
                      />
                      {lastResult.response.extracted.peopleAtRisk}
                      {lastResult.response.extracted.vulnerableCount > 0 && (
                        <span className="font-sans text-[10.5px] font-medium text-[#8F6114] dark:text-[#E6B96C]">
                          ({lastResult.response.extracted.vulnerableCount} vuln.)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-2.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9] mb-1">
                      Extracted Location
                    </span>
                    <span className="font-medium text-[#1E2321] dark:text-[#F0F1EC] line-clamp-2">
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
                <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] overflow-hidden flex flex-col">
                  <div className="px-3 py-2 border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC] inline-flex items-center gap-1.5">
                      {lastResult.response.extracted.approxCoords ? (
                        <MapPin
                          className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                          strokeWidth={1.65}
                        />
                      ) : (
                        <MapPinOff
                          className="w-3.5 h-3.5 text-[#8F6114] dark:text-[#E6B96C]"
                          strokeWidth={1.65}
                        />
                      )}
                      02. Geospatial Anchor
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                      {lastResult.response.extracted.approxCoords
                        ? `${lastResult.response.extracted.approxCoords.lat.toFixed(4)}, ${lastResult.response.extracted.approxCoords.lng.toFixed(4)}`
                        : 'Pin Held Out'}
                    </span>
                  </div>

                  {lastResult.response.extracted.approxCoords && previewPinIcon ? (
                    <div className="h-[155px] w-full relative">
                      <MapContainer
                        key={`${lastResult.response.extracted.approxCoords.lat}-${lastResult.response.extracted.approxCoords.lng}-${resolvedTheme}`}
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
                          icon={previewPinIcon}
                        />
                      </MapContainer>
                    </div>
                  ) : (
                    <div className="flex-1 p-4 flex flex-col items-center justify-center text-center min-h-[155px]">
                      <MapPinOff
                        className="w-5 h-5 text-[#8F6114] dark:text-[#E6B96C] mb-1.5"
                        strokeWidth={1.65}
                      />
                      <p className="text-xs font-semibold text-[#8F6114] dark:text-[#E6B96C]">
                        Geospatial Guard Triggered
                      </p>
                      <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1">
                        No verifiable Hyderabad neighborhood, landmark, or coordinates provided. Held in Verification Queue rather than guessing coordinates.
                      </p>
                    </div>
                  )}
                </div>

                {/* Stage 3: Duplicate Matching, Contradictions & Missing Info */}
                <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-3 flex flex-col justify-between gap-2.5">
                  <div>
                    <span className="block text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-2">
                      03. Duplicate &amp; Contradiction Check
                    </span>

                    {lastResult.response.contradictionDetected ? (
                      <div className="rounded border border-[#B85D43]/40 dark:border-[#D17B62]/45 bg-[#F8ECE8] dark:bg-[#2E201C] p-2.5 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A3F29] dark:text-[#E59B85]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>Contradiction Flagged</span>
                        </div>
                        <p className="text-[11px] text-[#9A3F29] dark:text-[#E59B85] leading-relaxed">
                          {lastResult.response.contradictionSummary}
                        </p>
                        {lastResult.matchedPriorClaim && (
                          <div className="grid grid-cols-1 gap-1 pt-1">
                            <div className="rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#B85D43]/25 dark:border-[#D17B62]/35 px-2 py-1 text-[10.5px]">
                              <span className="font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
                                Prior Claim:{' '}
                              </span>
                              <span className="text-[#1E2321] dark:text-[#F0F1EC]">
                                {lastResult.matchedPriorClaim}
                              </span>
                            </div>
                            <div className="rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#B85D43]/25 dark:border-[#D17B62]/35 px-2 py-1 text-[10.5px]">
                              <span className="font-semibold text-[#9A3F29] dark:text-[#E59B85]">
                                Incoming Claim:{' '}
                              </span>
                              <span className="text-[#1E2321] dark:text-[#F0F1EC]">
                                {lastResult.submittedText}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded border border-[#4A6B5D]/25 dark:border-[#88A995]/35 bg-[#E8F1EC]/60 dark:bg-[#1F2D26] p-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5A45] dark:text-[#9CC0AA]">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>
                            {lastResult.response.action === 'MERGED_INTO_CLUSTER'
                              ? `Duplicate Matched & Merged (${lastResult.targetId})`
                              : lastResult.response.action === 'CREATED_NEW_CLUSTER'
                                ? `Distinct Incident (${lastResult.targetId})`
                                : 'No Conflicting Claims'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1">
                          {lastResult.response.action === 'MERGED_INTO_CLUSTER' &&
                          lastResult.submission.matchedClusterTitle
                            ? `Suggested & linked merge with ${lastResult.targetId} (${lastResult.submission.matchedClusterTitle}).`
                            : lastResult.response.suggestedClusterTitle}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Missing Info Sub-section */}
                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1">
                      <HelpCircle
                        className="w-3.5 h-3.5 text-[#C18A32] dark:text-[#D6A146]"
                        strokeWidth={1.65}
                      />
                      <span>Missing Information</span>
                    </div>
                    {lastResult.response.extracted.missingInfo.length === 0 ? (
                      <p className="text-[11px] text-[#2F5A45] dark:text-[#9CC0AA]">
                        All critical triage fields present.
                      </p>
                    ) : (
                      <ul className="space-y-0.5 text-[11px] text-[#8F6114] dark:text-[#E6B96C]">
                        {lastResult.response.extracted.missingInfo.map((info, i) => (
                          <li key={i}>• {info}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* STAGE 4: Reliability Breakdown & Plain-English Reasoning */}
              <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#1B211E] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                    04. Reliability Score Breakdown &amp; Reasoning
                  </span>
                  <div className="flex items-center gap-1.5 font-mono-tech text-xs">
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {lastResult.response.reliabilityScore}/100
                    </span>
                    {lastResult.response.reliabilityDelta !== 0 && (
                      <span
                        className={
                          lastResult.response.reliabilityDelta > 0
                            ? 'text-[#2F5A45] dark:text-[#88A995] font-semibold'
                            : 'text-[#B85D43] dark:text-[#D17B62] font-semibold'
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
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={isDark ? '#343D37' : '#E6E2DA'}
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          domain={[0, 35]}
                          tick={{
                            fontSize: 10,
                            fill: isDark ? '#A6B0A9' : '#5C6460',
                            fontFamily: 'JetBrains Mono',
                          }}
                          axisLine={{ stroke: isDark ? '#343D37' : '#E6E2DA' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="factor"
                          width={76}
                          tick={{ fontSize: 10, fill: isDark ? '#F0F1EC' : '#1E2321' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val: unknown, _n: unknown, entry: { payload?: { max?: number } }) => [
                            `${val} / ${entry?.payload?.max ?? 35}`,
                            'Score',
                          ]}
                          contentStyle={{
                            backgroundColor: isDark ? '#222925' : '#FFFFFF',
                            border: `1px solid ${isDark ? '#343D37' : '#E6E2DA'}`,
                            borderRadius: '6px',
                            fontSize: '11px',
                            color: isDark ? '#F0F1EC' : '#1E2321',
                          }}
                          itemStyle={{ color: isDark ? '#F0F1EC' : '#1E2321' }}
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

                <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-2.5 text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9] space-y-1">
                  <p>
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      AI Reasoning:{' '}
                    </span>
                    {lastResult.response.reasoning}
                  </p>
                  <p>
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      Priority Note:{' '}
                    </span>
                    {lastResult.response.whyFirst}
                  </p>
                </div>
              </div>

              {showRawJson && (
                <pre className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-3 text-[11px] font-mono-tech text-[#1E2321] dark:text-[#F0F1EC] overflow-x-auto max-h-48">
                  {JSON.stringify(lastResult.response, null, 2)}
                </pre>
              )}

              {/* Footer Cross-Navigation */}
              <div className="pt-2 border-t border-[#E6E2DA] dark:border-[#343D37] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                  {persistenceInfo.label} · Synced to Command Centre &amp; Dispatch Queue.
                </span>
                <div className="flex items-center gap-2">
                  {lastResult.targetId && onGoToDispatch && (
                    <button
                      type="button"
                      onClick={() => onGoToDispatch(lastResult.targetId!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] text-[#1E2321] dark:text-[#F0F1EC] text-xs font-medium cursor-pointer"
                    >
                      <span>Open in Dispatch</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenClusterOnMap(lastResult.targetId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-xs font-medium transition-colors cursor-pointer"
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
