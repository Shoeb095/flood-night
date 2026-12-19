import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Popup, useMap } from 'react-leaflet';
import {
  AlertTriangle,
  ArrowRight,
  Crosshair,
  FileText,
  Globe,
  Hand,
  HelpCircle,
  Layers,
  ListFilter,
  Lock,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquareWarning,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import { type ResolvedTheme, useTheme } from '../context/ThemeContext';
import type {
  ClusterStatus,
  IncidentCluster,
  IntakeDraft,
  UnverifiedReport,
  UrgencyLevel,
} from '../types/flood';
import { BASEMAP_LABELS, CivicTileLayer, type TileProviderKind } from './CivicTileLayer';
import { CommandStatusBar } from './CommandStatusBar';
import { IncidentIntelligencePanel } from './IncidentIntelligencePanel';
import { OperationalChartsPanel } from './OperationalChartsPanel';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

interface FloodMapViewProps {
  onGoToDispatch: (clusterId: string) => void;
  onGoToIntake: (draft?: IntakeDraft) => void;
}

const LIGHT_PIN_COLORS: Record<
  UrgencyLevel,
  { fill: string; border: string; text: string; halo: string }
> = {
  Critical: { fill: '#F8ECE8', border: '#B85D43', text: '#9A3F29', halo: '#B85D43' },
  High: { fill: '#FEF5E4', border: '#C18A32', text: '#8F6114', halo: '#C18A32' },
  Moderate: { fill: '#EBF0F4', border: '#5B7A8C', text: '#3B5A6E', halo: '#5B7A8C' },
  Low: { fill: '#E8F1EC', border: '#4A6B5D', text: '#2F5A45', halo: '#4A6B5D' },
};

const DARK_PIN_COLORS: Record<
  UrgencyLevel,
  { fill: string; border: string; text: string; halo: string }
> = {
  Critical: { fill: '#2E201C', border: '#D17B62', text: '#F0F1EC', halo: '#D17B62' },
  High: { fill: '#2B2417', border: '#D6A146', text: '#F0F1EC', halo: '#D6A146' },
  Moderate: { fill: '#1E2930', border: '#91AFC0', text: '#F0F1EC', halo: '#91AFC0' },
  Low: { fill: '#1F2D26', border: '#88A995', text: '#F0F1EC', halo: '#88A995' },
};

function createClusterPinIcon(
  cluster: IncidentCluster,
  isSelected: boolean,
  theme: ResolvedTheme
): L.DivIcon {
  const isDark = theme === 'dark';
  const palette = (isDark ? DARK_PIN_COLORS : LIGHT_PIN_COLORS)[cluster.urgency];
  const isDispatched = cluster.status === 'Approved / Dispatched';
  const hasContradiction =
    cluster.contradictions.length > 0 || cluster.status === 'Contradiction Flagged';

  const selectedOuter = isDark ? '#F0F1EC' : '#1E2321';
  const selectedBg = isDark ? '#F0F1EC' : '#1E2321';
  const selectedText = isDark ? '#171B19' : '#FFFFFF';
  const badgeSurface = isDark ? '#171B19' : '#FFFFFF';

  const containerStyle = isSelected
    ? `box-shadow: 0 0 0 2px ${selectedOuter}, 0 0 0 6px ${
        isDark ? 'rgba(136, 169, 149, 0.34)' : 'rgba(74, 107, 93, 0.28)'
      }, 0 4px 12px rgba(0,0,0,0.3); transform: scale(1.1);`
    : `box-shadow: 0 2px 6px rgba(0,0,0,0.22);`;

  const countBadge =
    cluster.reports.length > 1
      ? `<span style="
          position:absolute;
          top:-6px;
          right:-7px;
          min-width:16px;
          height:16px;
          padding:0 4px;
          border-radius:4px;
          background:${isDark ? '#F0F1EC' : '#1E2321'};
          color:${isDark ? '#171B19' : '#FFFFFF'};
          font-family:'JetBrains Mono', monospace;
          font-size:9px;
          font-weight:600;
          display:flex;
          align-items:center;
          justify-content:center;
          border:1.5px solid ${badgeSurface};
        ">${cluster.reports.length}</span>`
      : '';

  const statusMarker = hasContradiction
    ? `<span style="
        position:absolute;
        bottom:-4px;
        left:-4px;
        width:12px;
        height:12px;
        border-radius:999px;
        background:${isDark ? '#D17B62' : '#B85D43'};
        color:#FFFFFF;
        font-family:'JetBrains Mono', monospace;
        font-size:8px;
        font-weight:700;
        display:flex;
        align-items:center;
        justify-content:center;
        border:1.5px solid ${badgeSurface};
      " title="Contradiction flagged">!</span>`
    : isDispatched
      ? `<span style="
          position:absolute;
          bottom:-3px;
          left:-4px;
          width:11px;
          height:11px;
          border-radius:999px;
          background:${isDark ? '#91AFC0' : '#5B7A8C'};
          border:1.5px solid ${badgeSurface};
        " title="Approved / Dispatched"></span>`
      : '';

  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
      <div style="
        position:relative;
        min-width:40px;
        height:28px;
        padding:0 8px;
        border-radius:6px;
        background:${isSelected ? selectedBg : palette.fill};
        border:2px solid ${palette.border};
        color:${isSelected ? selectedText : palette.text};
        font-family:'JetBrains Mono', monospace;
        font-size:11px;
        font-weight:600;
        display:flex;
        align-items:center;
        justify-content:center;
        transition:transform 150ms ease;
        ${containerStyle}
      ">
        ${cluster.reliabilityScore}
        ${countBadge}
        ${statusMarker}
      </div>
      <div style="
        width:2px;
        height:7px;
        background:${isSelected ? selectedOuter : palette.border};
      "></div>
    </div>
  `;

  return L.divIcon({
    className: 'flood-pin-icon',
    html,
    iconSize: [50, 39],
    iconAnchor: [25, 37],
    popupAnchor: [0, -35],
  });
}

const MapBehaviorController: React.FC<{
  clusters: IncidentCluster[];
  selected: IncidentCluster | null;
  layoutKey: string;
  gestureInteractive: boolean;
  isSmallViewport: boolean;
  skipFlyToRef: React.MutableRefObject<boolean>;
  onMapReady: (map: L.Map) => void;
}> = ({
  clusters,
  selected,
  layoutKey,
  gestureInteractive,
  isSmallViewport,
  skipFlyToRef,
  onMapReady,
}) => {
  const map = useMap();
  const initialFitDoneRef = useRef(false);
  const lastClusterCountRef = useRef(clusters.length);
  const prevSelectedIdRef = useRef<string | null>(selected?.id ?? null);

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  useEffect(() => {
    if (gestureInteractive) {
      map.dragging.enable();
      map.touchZoom.enable();
      map.scrollWheelZoom.enable();
    } else {
      map.dragging.disable();
      map.touchZoom.disable();
      map.scrollWheelZoom.disable();
    }
  }, [gestureInteractive, map]);

  useEffect(() => {
    const container = map.getContainer();
    const invalidate = () => map.invalidateSize({ animate: false });
    const timer = window.setTimeout(invalidate, 90);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        invalidate();
      });
      observer.observe(container);
    }

    window.addEventListener('resize', invalidate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', invalidate);
      observer?.disconnect();
    };
  }, [layoutKey, map]);

  useEffect(() => {
    if (clusters.length === 0) return;

    if (!initialFitDoneRef.current || clusters.length !== lastClusterCountRef.current) {
      const bounds = L.latLngBounds(
        clusters.map((c) => [c.coords.lat, c.coords.lng] as [number, number])
      );
      map.fitBounds(bounds, {
        paddingTopLeft: isSmallViewport ? [18, 92] : [44, 44],
        paddingBottomRight: isSmallViewport ? [18, 28] : [44, 44],
        maxZoom: 13,
      });
      initialFitDoneRef.current = true;
      lastClusterCountRef.current = clusters.length;
    }
  }, [clusters, isSmallViewport, map]);

  useEffect(() => {
    if (!selected) return;
    if (
      prevSelectedIdRef.current !== null &&
      prevSelectedIdRef.current !== selected.id &&
      initialFitDoneRef.current
    ) {
      if (skipFlyToRef.current) {
        skipFlyToRef.current = false;
      } else {
        map.flyTo([selected.coords.lat, selected.coords.lng], Math.max(map.getZoom(), 13), {
          duration: 0.4,
        });
      }
    }
    prevSelectedIdRef.current = selected.id;
  }, [selected, map, skipFlyToRef]);

  return null;
};

type ListTab = 'clusters' | 'unverified';
type StatusFilter = 'ALL' | ClusterStatus;
type MobileSection = 'map' | 'list' | 'intel';

export const FloodMapView: React.FC<FloodMapViewProps> = ({
  onGoToDispatch,
  onGoToIntake,
}) => {
  const {
    sortedClusters,
    unverifiedReports,
    intakeSubmissions,
    selectedClusterId,
    setSelectedClusterId,
  } = useFlood();

  const newClusterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sub of intakeSubmissions) {
      if (sub.targetClusterId) {
        ids.add(sub.targetClusterId);
      }
    }
    return ids;
  }, [intakeSubmissions]);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [activeTab, setActiveTab] = useState<ListTab>('clusters');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyLevel | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [preferredProvider, setPreferredProvider] = useState<TileProviderKind>('civic');
  const [activeProvider, setActiveProvider] = useState<TileProviderKind>('civic');
  const [showImpactZones, setShowImpactZones] = useState<boolean>(true);
  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(true);
  const [mobileSection, setMobileSection] = useState<MobileSection>('map');
  const [isSmallViewport, setIsSmallViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [mobilePanUnlocked, setMobilePanUnlocked] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(true);

  const mapInstanceRef = useRef<L.Map | null>(null);
  const analyticsRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const skipFlyToRef = useRef<boolean>(false);

  useEffect(() => {
    const checkViewport = () => {
      setIsSmallViewport(window.innerWidth < 1024);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  useEffect(() => {
    if (mobileSection === 'map' && mapInstanceRef.current) {
      const timer = window.setTimeout(() => {
        mapInstanceRef.current?.invalidateSize({ animate: false });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [mobileSection]);

  const filteredClusters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedClusters.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (urgencyFilter !== 'ALL' && c.urgency !== urgencyFilter) return false;
      if (q) {
        const hay = `${c.id} ${c.title} ${c.neighborhood} ${c.landmark} ${c.incidentType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedClusters, statusFilter, urgencyFilter, searchQuery]);

  const selectedCluster = useMemo(
    () => sortedClusters.find((c) => c.id === selectedClusterId) ?? sortedClusters[0] ?? null,
    [sortedClusters, selectedClusterId]
  );

  const clusterIcons = useMemo(() => {
    const map: Record<string, L.DivIcon> = {};
    for (const cluster of sortedClusters) {
      map[cluster.id] = createClusterPinIcon(
        cluster,
        cluster.id === selectedCluster?.id,
        resolvedTheme
      );
    }
    return map;
  }, [sortedClusters, selectedCluster?.id, resolvedTheme]);

  useEffect(() => {
    if (!selectedClusterId || activeTab !== 'clusters') return;
    const el = rowRefs.current[selectedClusterId];
    if (el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedClusterId, activeTab]);

  const handleSelectCluster = (clusterId: string, openMobileIntel = false) => {
    setSelectedClusterId(clusterId);
    setRightOpen(true);
    if (openMobileIntel) {
      setMobileSection('intel');
    }
  };

  const handleFitAll = () => {
    if (mapInstanceRef.current && sortedClusters.length > 0) {
      const bounds = L.latLngBounds(
        sortedClusters.map((c) => [c.coords.lat, c.coords.lng] as [number, number])
      );
      mapInstanceRef.current.fitBounds(bounds, {
        paddingTopLeft: isSmallViewport ? [18, 92] : [44, 44],
        paddingBottomRight: isSmallViewport ? [18, 28] : [44, 44],
        maxZoom: 13,
      });
    }
  };

  const handleFocusSelected = () => {
    if (mapInstanceRef.current && selectedCluster) {
      mapInstanceRef.current.flyTo(
        [selectedCluster.coords.lat, selectedCluster.coords.lng],
        14,
        { duration: 0.4 }
      );
    }
  };

  const handleFocusContradiction = () => {
    setActiveTab('clusters');
    setUrgencyFilter('ALL');
    setStatusFilter('Contradiction Flagged');
    const flagged = sortedClusters.find(
      (c) => c.contradictions.length > 0 || c.status === 'Contradiction Flagged'
    );
    if (flagged) {
      handleSelectCluster(flagged.id, isSmallViewport);
    } else if (isSmallViewport) {
      setMobileSection('list');
    }
  };

  const handleToggleAnalytics = () => {
    setShowAnalytics((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          analyticsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return next;
    });
  };

  const handleInvestigateUnverified = (item: UnverifiedReport) => {
    onGoToIntake({
      unverifiedId: item.id,
      channel: item.channel,
      reporterLabel: item.reporterLabel,
      locationHint: '',
      text: item.text,
    });
  };

  const gestureInteractive = !isSmallViewport || mobilePanUnlocked;
  const zoneColors = isDark ? DARK_PIN_COLORS : LIGHT_PIN_COLORS;

  return (
    <div>
      {/* TOP: Compact Command Header & Operational Status Indicators */}
      <CommandStatusBar
        activeUrgencyFilter={urgencyFilter}
        onSelectUrgencyFilter={(lvl) => {
          setActiveTab('clusters');
          setUrgencyFilter(lvl);
          if (isSmallViewport) setMobileSection('list');
        }}
        onOpenVerificationQueue={() => {
          setLeftOpen(true);
          setActiveTab('unverified');
          if (isSmallViewport) setMobileSection('list');
        }}
        onFocusContradiction={handleFocusContradiction}
        onGoToDispatch={() => onGoToDispatch(selectedCluster?.id ?? '')}
        showAnalytics={showAnalytics}
        onToggleAnalytics={handleToggleAnalytics}
      />

      {/* MOBILE / TABLET (< lg) MAP / LIST / INTEL VIEW SWITCHER */}
      <div className="lg:hidden mb-2.5 flex items-center gap-1 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] p-1 rounded-md">
        <button
          type="button"
          onClick={() => setMobileSection('map')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
            mobileSection === 'map'
              ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
              : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
          <span>Map</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSection('list')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
            mobileSection === 'list'
              ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
              : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
          }`}
        >
          <ListFilter className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
          <span>Queue ({sortedClusters.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSection('intel')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-[11.5px] font-medium transition-colors cursor-pointer min-w-0 ${
            mobileSection === 'intel'
              ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
              : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
          <span className="truncate font-mono-tech">
            {selectedCluster ? selectedCluster.id : 'Intel'}
          </span>
        </button>
      </div>

      {/* THREE-REGION COMMAND WORKSPACE: LEFT Queue | CENTRE Leaflet Map | RIGHT Intel Drawer */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:h-[calc(100dvh-195px)] lg:min-h-[540px] lg:max-h-[760px]">
        {/* REGION 1 (LEFT): Compact Incident Priority Queue */}
        {(leftOpen || mobileSection === 'list') && (
          <aside
            aria-label="Incident Priority Queue"
            className={`${mobileSection === 'list' ? 'flex' : 'hidden'} ${
              leftOpen ? 'lg:flex' : 'lg:hidden'
            } w-full lg:w-[240px] xl:w-[255px] 2xl:w-[275px] shrink-0 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden flex-col max-h-[520px] lg:max-h-none`}
          >
            {/* Queue Header & Tabs */}
            <div className="px-3 pt-2.5 pb-2 border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/70 dark:bg-[#1B211E] shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('clusters')}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      activeTab === 'clusters'
                        ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
                        : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                    }`}
                  >
                    Priority Queue ({sortedClusters.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('unverified')}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      activeTab === 'unverified'
                        ? 'bg-[#FEF5E4] text-[#8F6114] dark:bg-[#2B2417] dark:text-[#E6B96C] font-semibold'
                        : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                    }`}
                  >
                    Verify ({unverifiedReports.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setLeftOpen(false)}
                  title="Collapse priority queue"
                  className="hidden lg:inline-flex p-1 rounded text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] hover:bg-[#E6E2DA]/50 dark:hover:bg-[#343D37]/60 cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" strokeWidth={1.65} />
                </button>
              </div>

              {activeTab === 'clusters' && (
                <>
                  {/* Compact Search */}
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-[#848B87] dark:text-[#7C8780] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.65}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter ID, ward, landmark..."
                      aria-label="Filter incidents"
                      className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] pl-8 pr-7 py-1 text-[11.5px] text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear filter"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#848B87] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>

                  {/* Compact Status Filter Strip */}
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        { id: 'ALL', label: 'All' },
                        { id: 'High Reliability', label: 'High Rel' },
                        { id: 'Contradiction Flagged', label: 'Conflict' },
                        { id: 'Needs Verification', label: 'Verify' },
                        { id: 'Approved / Dispatched', label: 'Dispatched' },
                      ] as const
                    ).map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setStatusFilter(filter.id)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                          statusFilter === filter.id
                            ? 'bg-[#1E2321] text-[#FFFFFF] border-[#1E2321] dark:bg-[#F0F1EC] dark:text-[#171B19] dark:border-[#F0F1EC]'
                            : 'bg-[#FFFFFF] dark:bg-[#171B19] text-[#5C6460] dark:text-[#A6B0A9] border-[#E6E2DA] dark:border-[#343D37] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                        }`}
                      >
                        {filter.label}
                      </button>
                    ))}
                    {urgencyFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setUrgencyFilter('ALL')}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-[#4A6B5D]/40 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA] cursor-pointer"
                      >
                        {urgencyFilter} ×
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Scrollable Queue Body */}
            <div className="flex-1 overflow-y-auto civic-scroll divide-y divide-[#E6E2DA] dark:divide-[#343D37]">
              {activeTab === 'clusters' ? (
                filteredClusters.length === 0 ? (
                  <div className="p-6 text-center">
                    <p className="text-xs font-medium text-[#1E2321] dark:text-[#F0F1EC]">
                      No incidents match filters
                    </p>
                    <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1">
                      Clear active filters to view all priority incidents.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setUrgencyFilter('ALL');
                        setSearchQuery('');
                      }}
                      className="mt-2.5 px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filteredClusters.map((cluster, idx) => {
                    const isSelected = cluster.id === selectedCluster?.id;
                    const isNewCluster =
                      !cluster.isSeeded ||
                      cluster.reports.some((r) => !r.isSeeded) ||
                      newClusterIds.has(cluster.id);
                    const hasContradiction =
                      cluster.contradictions.length > 0 ||
                      cluster.status === 'Contradiction Flagged';

                    return (
                      <button
                        key={cluster.id}
                        ref={(el) => {
                          rowRefs.current[cluster.id] = el;
                        }}
                        type="button"
                        onClick={() => handleSelectCluster(cluster.id, isSmallViewport)}
                        className={`w-full text-left px-3 py-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] cursor-pointer border-l-[3px] ${
                          isSelected
                            ? 'bg-[#FAF8F4] dark:bg-[#1B211E] border-l-[#4A6B5D] dark:border-l-[#88A995]'
                            : 'bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FAF8F4]/70 dark:hover:bg-[#28302B] border-l-transparent'
                        }`}
                      >
                        {/* Row 1: Rank + ID + Severity + New Badge + Reliability */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono-tech text-[10px] font-semibold text-[#848B87] dark:text-[#7C8780]">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                              {cluster.id}
                            </span>
                            <SeverityBadge urgency={cluster.urgency} size="xs" />
                            {isNewCluster && (
                              <span
                                data-testid={`cluster-new-badge-${cluster.id}`}
                                className="px-1.5 py-[1px] rounded bg-[#4A6B5D] dark:bg-[#88A995] text-[#FFFFFF] dark:text-[#141916] font-mono-tech text-[9.5px] font-bold tracking-wide shrink-0"
                              >
                                New
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              title="Reliability Score"
                              className={`font-mono-tech text-[11px] font-semibold ${
                                cluster.reliabilityScore >= 75
                                  ? 'text-[#2F5A45] dark:text-[#88A995]'
                                  : cluster.reliabilityScore >= 55
                                    ? 'text-[#8F6114] dark:text-[#E6B96C]'
                                    : 'text-[#B85D43] dark:text-[#D17B62]'
                              }`}
                            >
                              {cluster.reliabilityScore}
                            </span>
                          </div>
                        </div>

                        {/* Row 2: Title + Neighborhood */}
                        <h3 className="mt-1 text-[12.5px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] leading-snug line-clamp-2">
                          {cluster.title}
                        </h3>
                        <p className="mt-0.5 text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
                          {cluster.neighborhood} — {cluster.landmark}
                        </p>

                        {/* Row 3: Status + Micro Counts */}
                        <div className="mt-2 flex items-center justify-between gap-1.5">
                          <StatusBadge status={cluster.status} size="xs" />
                          <div className="flex items-center gap-2 text-[10.5px] font-mono-tech text-[#5C6460] dark:text-[#A6B0A9] shrink-0">
                            <span className="inline-flex items-center gap-0.5" title="Merged reports">
                              <Layers className="w-2.5 h-2.5" strokeWidth={1.65} />
                              {cluster.reports.length}
                            </span>
                            <span
                              className="inline-flex items-center gap-0.5 text-[#1E2321] dark:text-[#F0F1EC]"
                              title="People at risk"
                            >
                              <Users
                                className="w-2.5 h-2.5 text-[#5B7A8C] dark:text-[#91AFC0]"
                                strokeWidth={1.65}
                              />
                              {cluster.peopleAtRisk}
                            </span>
                            {hasContradiction && (
                              <AlertTriangle
                                className="w-3 h-3 text-[#B85D43] dark:text-[#D17B62]"
                                strokeWidth={1.8}
                                aria-label="Contradiction flagged"
                              />
                            )}
                            {cluster.missingInfo.length > 0 && !hasContradiction && (
                              <HelpCircle
                                className="w-3 h-3 text-[#C18A32] dark:text-[#D6A146]"
                                strokeWidth={1.8}
                                aria-label="Missing information"
                              />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )
              ) : unverifiedReports.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-xs font-medium text-[#1E2321] dark:text-[#F0F1EC]">
                    Verification lane clear
                  </p>
                  <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1">
                    All incoming calls have verifiable Hyderabad coordinates.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E6E2DA] dark:divide-[#343D37]">
                  <div className="px-3 py-2 bg-[#FEF5E4]/60 dark:bg-[#2B2417] text-[10.5px] text-[#8F6114] dark:text-[#E6B96C]">
                    Location-less reports held out of map pins to avoid coordinate hallucination.
                  </div>
                  {unverifiedReports.map((item) => (
                    <div key={item.id} className="p-3 bg-[#FFFFFF] dark:bg-[#222925] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                            {item.id}
                          </span>
                          <SeverityBadge urgency={item.urgency} size="xs" />
                          {item.channel === 'Citizen Web Portal' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[10px] text-[#1E2321] dark:text-[#F0F1EC]">
                              <Globe className="w-2.5 h-2.5 text-[#4A6B5D] dark:text-[#88A995]" strokeWidth={1.65} />
                              Portal
                            </span>
                          )}
                        </div>
                        <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                        {item.text}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {item.missingInfo.map((m, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] text-[10px] text-[#8F6114] dark:text-[#E6B96C]"
                          >
                            <MessageSquareWarning className="w-2.5 h-2.5" strokeWidth={1.65} />
                            {m}
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInvestigateUnverified(item)}
                        className="w-full mt-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] hover:bg-[#dcebe2] dark:hover:bg-[#27382F] text-[#2F5A45] dark:text-[#9CC0AA] text-[10.5px] font-medium transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" strokeWidth={1.65} />
                        <span>Enrich &amp; Re-Triage in Intake</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* REGION 2 (CENTRE): Large Interactive Leaflet Geospatial Map */}
        <div
          className={`${
            mobileSection === 'map' ? 'flex flex-col' : 'hidden'
          } lg:flex lg:flex-col w-full lg:w-auto lg:flex-1 min-w-0 shrink-0 lg:shrink gap-2 lg:gap-0`}
        >
          <div
            className={`relative w-full h-[400px] sm:h-[460px] md:h-[500px] lg:h-full bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden ${
              !gestureInteractive ? 'leaflet-scroll-safe' : ''
            }`}
          >
            <MapContainer
              center={[17.412, 78.558]}
              zoom={12}
              zoomControl={false}
              fadeAnimation={false}
              scrollWheelZoom={!isSmallViewport}
              dragging={!isSmallViewport}
              touchZoom={!isSmallViewport}
              attributionControl={true}
              className="w-full h-full z-10"
            >
              <CivicTileLayer
                preferredProvider={preferredProvider}
                onProviderChange={setActiveProvider}
              />
              <MapBehaviorController
                clusters={sortedClusters}
                selected={selectedCluster}
                layoutKey={`${leftOpen}-${rightOpen}-${mobileSection}`}
                gestureInteractive={gestureInteractive}
                isSmallViewport={isSmallViewport}
                skipFlyToRef={skipFlyToRef}
                onMapReady={(m) => {
                  mapInstanceRef.current = m;
                }}
              />

              {/* Spatial Severity & Exposure Impact Zones */}
              {showImpactZones &&
                sortedClusters.map((cluster) => {
                  const palette = zoneColors[cluster.urgency];
                  const isSelected = cluster.id === selectedCluster?.id;
                  const radiusMeters = 240 + Math.min(25, cluster.peopleAtRisk) * 26;
                  return (
                    <Circle
                      key={`zone-${cluster.id}-${resolvedTheme}`}
                      center={[cluster.coords.lat, cluster.coords.lng]}
                      radius={isSelected ? radiusMeters * 1.25 : radiusMeters}
                      pathOptions={{
                        color: isSelected ? (isDark ? '#F0F1EC' : '#1E2321') : palette.halo,
                        weight: isSelected ? 1.5 : 1,
                        dashArray: isSelected ? '4 4' : undefined,
                        fillColor: palette.halo,
                        fillOpacity: isSelected ? (isDark ? 0.24 : 0.16) : isDark ? 0.14 : 0.08,
                      }}
                      eventHandlers={{
                        click: () => handleSelectCluster(cluster.id, false),
                      }}
                    />
                  );
                })}

              {/* Severity-Coded Incident Cluster Markers */}
              {sortedClusters.map((cluster) => {
                const isSelected = cluster.id === selectedCluster?.id;
                return (
                  <Marker
                    key={cluster.id}
                    position={[cluster.coords.lat, cluster.coords.lng]}
                    icon={clusterIcons[cluster.id]}
                    zIndexOffset={isSelected ? 500 : 100}
                    eventHandlers={{
                      click: () => {
                        skipFlyToRef.current = true;
                        handleSelectCluster(cluster.id, false);
                      },
                    }}
                  >
                    <Popup
                      autoPanPaddingTopLeft={[12, 92]}
                      autoPanPaddingBottomRight={[12, 96]}
                    >
                      <div className="min-w-[215px]">
                        <div className="flex items-center justify-between gap-2 mb-1 pr-5">
                          <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                            {cluster.id}
                          </span>
                          <SeverityBadge urgency={cluster.urgency} size="xs" />
                        </div>
                        <p className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC] leading-snug mb-1">
                          {cluster.title}
                        </p>
                        <div className="flex items-center gap-2 text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] mb-2">
                          <span>{cluster.peopleAtRisk} at risk</span>
                          <span>•</span>
                          <span>{cluster.reports.length} reports</span>
                          <span>•</span>
                          <span className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                            {cluster.reliabilityScore}/100
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <StatusBadge status={cluster.status} size="xs" />
                          <div className="flex items-center gap-1">
                            {isSmallViewport && (
                              <button
                                type="button"
                                onClick={() => setMobileSection('intel')}
                                className="px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] text-[10.5px] font-medium cursor-pointer"
                              >
                                Intel
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onGoToDispatch(cluster.id)}
                              className="px-2 py-1 rounded bg-[#4A6B5D] hover:bg-[#3B564A] text-[#FFFFFF] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[10.5px] font-medium cursor-pointer"
                            >
                              Dispatch →
                            </button>
                          </div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>

            {/* Top-Left Map Bar */}
            <div className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-64px)]">
              {!leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  title="Expand Priority Queue"
                  className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] shadow-[0_1px_2px_rgba(0,0,0,0.1)] cursor-pointer"
                >
                  <PanelLeftOpen
                    className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                    strokeWidth={1.65}
                  />
                  <span>Queue</span>
                </button>
              )}

              <div className="inline-flex rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-0.5 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
                {(['civic', 'street', 'topo'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setPreferredProvider(kind)}
                    className={`px-1.5 sm:px-2 py-1 rounded text-[10px] sm:text-[10.5px] font-medium transition-colors cursor-pointer ${
                      activeProvider === kind
                        ? 'bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916]'
                        : 'text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                    }`}
                  >
                    {BASEMAP_LABELS[kind]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowImpactZones((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] sm:text-[10.5px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-colors cursor-pointer ${
                  showImpactZones
                    ? 'bg-[#FFFFFF] dark:bg-[#222925] border-[#4A6B5D]/40 dark:border-[#88A995]/50 text-[#2F5A45] dark:text-[#9CC0AA]'
                    : 'bg-[#FFFFFF] dark:bg-[#222925] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    showImpactZones
                      ? 'bg-[#4A6B5D] dark:bg-[#88A995]'
                      : 'bg-[#D3CEC3] dark:bg-[#46534A]'
                  }`}
                />
                <span>Zones</span>
              </button>

              {/* Mobile Scroll-Safe Map Gesture Lock Toggle */}
              <button
                type="button"
                onClick={() => setMobilePanUnlocked((v) => !v)}
                title={
                  mobilePanUnlocked
                    ? 'Lock map pan so page scrolling stays unobstructed'
                    : 'Unlock touch panning on map'
                }
                className={`lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.1)] cursor-pointer ${
                  mobilePanUnlocked
                    ? 'bg-[#4A6B5D] border-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:border-[#88A995] dark:text-[#141916]'
                    : 'bg-[#FFFFFF] dark:bg-[#222925] border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC]'
                }`}
              >
                {mobilePanUnlocked ? (
                  <>
                    <Hand className="w-3 h-3 shrink-0" strokeWidth={1.65} />
                    <span>Pan Active</span>
                  </>
                ) : (
                  <>
                    <Lock
                      className="w-3 h-3 text-[#4A6B5D] dark:text-[#88A995] shrink-0"
                      strokeWidth={1.65}
                    />
                    <span>Pan Locked</span>
                  </>
                )}
              </button>
            </div>

            {/* Top-Right Navigation & Panel Restore Controls */}
            <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-end gap-1.5">
              {!rightOpen && (
                <button
                  type="button"
                  onClick={() => setRightOpen(true)}
                  title="Expand Intelligence Panel"
                  className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] shadow-[0_1px_2px_rgba(0,0,0,0.1)] cursor-pointer"
                >
                  <PanelRightOpen
                    className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                    strokeWidth={1.65}
                  />
                  <span>Intelligence</span>
                </button>
              )}

              <div className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded shadow-[0_1px_2px_rgba(0,0,0,0.1)] overflow-hidden flex flex-col">
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => mapInstanceRef.current?.zoomIn()}
                  className="p-1.5 text-[#1E2321] dark:text-[#F0F1EC] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] border-b border-[#E6E2DA] dark:border-[#343D37] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => mapInstanceRef.current?.zoomOut()}
                  className="p-1.5 text-[#1E2321] dark:text-[#F0F1EC] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] border-b border-[#E6E2DA] dark:border-[#343D37] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="Focus selected incident"
                  title="Focus selected incident"
                  onClick={handleFocusSelected}
                  className="p-1.5 text-[#4A6B5D] dark:text-[#88A995] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] border-b border-[#E6E2DA] dark:border-[#343D37] transition-colors cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="Fit all incident clusters"
                  title="Fit all incident clusters"
                  onClick={handleFitAll}
                  className="p-1.5 text-[#1E2321] dark:text-[#F0F1EC] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Bottom-Left Compact GIS Legend */}
            <div className="hidden sm:block absolute bottom-2.5 left-2.5 z-20 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded px-3 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.12)] max-w-[275px]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                  <MapPin
                    className="w-3 h-3 text-[#4A6B5D] dark:text-[#88A995]"
                    strokeWidth={1.75}
                  />
                  Severity &amp; Reliability
                </span>
                <span className="font-mono-tech text-[9.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                  {BASEMAP_LABELS[activeProvider]}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F8ECE8] dark:bg-[#2E201C] border border-[#B85D43] dark:border-[#D17B62]" />
                  Critical
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#FEF5E4] dark:bg-[#2B2417] border border-[#C18A32] dark:border-[#D6A146]" />
                  High
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#EBF0F4] dark:bg-[#1E2930] border border-[#5B7A8C] dark:border-[#91AFC0]" />
                  Moderate
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E8F1EC] dark:bg-[#1F2D26] border border-[#4A6B5D] dark:border-[#88A995]" />
                  Low
                </span>
              </div>
              <div className="mt-1.5 pt-1 border-t border-[#E6E2DA] dark:border-[#343D37] flex flex-wrap items-center gap-2 text-[9.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-[#1E2321] dark:bg-[#F0F1EC]" /> Selected
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#B85D43] dark:bg-[#D17B62]" /> Conflict
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#5B7A8C] dark:bg-[#91AFC0]" /> Dispatched
                </span>
              </div>
            </div>
          </div>

          {/* Mobile/Tablet Selected Incident Quick Summary Bar below Map */}
          {selectedCluster && (
            <div className="lg:hidden bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                    {selectedCluster.id}
                  </span>
                  <SeverityBadge urgency={selectedCluster.urgency} size="xs" />
                  <StatusBadge status={selectedCluster.status} size="xs" />
                </div>
                <p className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC] truncate">
                  {selectedCluster.title}
                </p>
                <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] font-mono-tech">
                  P:{selectedCluster.priorityScore} • Rel:{selectedCluster.reliabilityScore}/100 •{' '}
                  {selectedCluster.peopleAtRisk} at risk
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSection('intel')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] text-[11px] font-medium cursor-pointer"
                >
                  <span>Full Intel</span>
                  <ArrowRight className="w-3 h-3" strokeWidth={1.65} />
                </button>
                <button
                  type="button"
                  onClick={() => onGoToDispatch(selectedCluster.id)}
                  className="px-2.5 py-1.5 rounded bg-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:text-[#141916] text-[11px] font-medium cursor-pointer"
                >
                  Dispatch
                </button>
              </div>
            </div>
          )}
        </div>

        {/* REGION 3 (RIGHT): Context-Sensitive Incident Intelligence Drawer */}
        {(rightOpen || mobileSection === 'intel') && (
          <aside
            aria-label="Context-Sensitive Incident Intelligence"
            className={`${mobileSection === 'intel' ? 'block' : 'hidden'} ${
              rightOpen ? 'lg:block' : 'lg:hidden'
            } w-full lg:w-[275px] xl:w-[288px] 2xl:w-[315px] shrink-0 border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden`}
          >
            <IncidentIntelligencePanel
              cluster={selectedCluster}
              onGoToDispatch={onGoToDispatch}
              onCollapseDesktop={() => setRightOpen(false)}
            />
          </aside>
        )}
      </div>

      {/* 6 DATA-CONNECTED OPERATIONAL VISUALIZATIONS */}
      {showAnalytics && (
        <div ref={analyticsRef}>
          <OperationalChartsPanel
            selectedCluster={selectedCluster}
            onSelectCluster={(id) => handleSelectCluster(id, false)}
          />
        </div>
      )}
    </div>
  );
};
