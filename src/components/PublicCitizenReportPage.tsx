import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Globe,
  ImagePlus,
  Info,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Phone,
  Send,
  Sun,
  X,
} from 'lucide-react';
import { type ThemePreference, useTheme } from '../context/ThemeContext';
import {
  CITIZEN_TRANSLATIONS,
  type CitizenLanguage,
} from '../i18n/citizenTranslations';
import type {
  Coordinates,
  PublicCitizenReceipt,
} from '../types/flood';
import { saveCitizenReportLocallyFallback } from '../utils/localCitizenFallback';
import { FloodNightLogo } from './FloodNightLogo';

interface PublicCitizenReportPageProps {
  onOpenOfficerPortal?: () => void;
}

type SelectedPortalChannel = 'portal' | 'whatsapp' | 'telegram';

const LANG_STORAGE_KEY = 'flood_night_citizen_lang';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function readInitialLanguage(): CitizenLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'te' || saved === 'hi') return saved;
  } catch {
    // Ignore storage access failure
  }
  return 'en';
}

function parseOptionalInt(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.min(500, Math.round(parsed));
}

async function compressPhotoForLowBandwidth(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to load selected photo.'));
    reader.readAsDataURL(file);
  });

  if (file.size <= 250 * 1024) {
    return rawUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.76));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

const WhatsAppBrandMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#25D366" />
    <path
      d="M17.2 14.3c-.3-.1-1.6-.8-1.9-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1.1-.1.2-.3.2-.6.1-.3-.1-1.2-.4-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.1.2-.3.3-.4.1-.2 0-.3 0-.5-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.3 0 1.4 1 2.7 1.1 2.9.1.2 1.9 3 4.7 4.2.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.6-.7 1.9-1.3.2-.6.2-1.2.1-1.3-.1-.2-.3-.2-.5-.3z"
      fill="#FFFFFF"
    />
  </svg>
);

const TelegramBrandMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#229ED9" />
    <path
      d="M16.9 7.6c.2-.1.5.1.4.4l-1.9 8.9c-.1.4-.5.5-.8.3l-2.6-1.9-1.3 1.2c-.1.1-.3.2-.4.2l.2-2.7 4.9-4.4c.2-.2 0-.3-.3-.1l-6.1 3.8-2.6-.8c-.5-.1-.5-.5.1-.7l10.4-4z"
      fill="#FFFFFF"
    />
  </svg>
);

function formatCitizenRoutingOutcome(receipt: PublicCitizenReceipt): {
  headline: string;
  badge: string;
  tone: 'sage' | 'blue' | 'amber';
} {
  if (receipt.targetClusterId) {
    if (receipt.routingAction === 'CREATED_NEW_CLUSTER') {
      return {
        headline: `Created cluster ${receipt.targetClusterId}`,
        badge: receipt.targetClusterId,
        tone: 'blue',
      };
    }
    return {
      headline: `Merged into ${receipt.targetClusterId}`,
      badge: receipt.targetClusterId,
      tone: 'sage',
    };
  }
  return {
    headline: receipt.unverifiedId
      ? `Added to Needs Verification (${receipt.unverifiedId})`
      : 'Added to Needs Verification',
    badge: receipt.unverifiedId ?? 'NEEDS VERIFICATION',
    tone: 'amber',
  };
}

export const PublicCitizenReportPage: React.FC<PublicCitizenReportPageProps> = ({
  onOpenOfficerPortal,
}) => {
  const { themePreference, setThemePreference } = useTheme();
  const [lang, setLang] = useState<CitizenLanguage>(() => readInitialLanguage());
  const [selectedChannel, setSelectedChannel] = useState<SelectedPortalChannel>('portal');

  const [description, setDescription] = useState('');
  const [locationText, setLocationText] = useState('');
  const [gpsCoords, setGpsCoords] = useState<Coordinates | undefined>(undefined);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsDeniedMsg, setGpsDeniedMsg] = useState<string | null>(null);

  const [showOptional, setShowOptional] = useState(false);
  const [peopleCount, setPeopleCount] = useState('');
  const [vulnerableCount, setVulnerableCount] = useState('');
  const [phoneContact, setPhoneContact] = useState('');
  const [evidenceImage, setEvidenceImage] = useState<string | undefined>(undefined);
  const [evidenceCaption, setEvidenceCaption] = useState('');

  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [receipt, setReceipt] = useState<PublicCitizenReceipt | null>(null);
  const [savedLocallyFallback, setSavedLocallyFallback] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const t = CITIZEN_TRANSLATIONS[lang];

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
    document.title = 'Flood Night — Report a Flood Emergency';
  }, [lang]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const handleToggleVoiceInput = () => {
    setVoiceError(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(t.speakError);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.continuous = false;

      rec.onresult = (event) => {
        let spoken = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i]?.isFinal) {
            spoken += `${event.results[i][0]?.transcript ?? ''} `;
          }
        }
        const cleaned = spoken.trim();
        if (cleaned) {
          setDescription((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
          setValidationError(null);
        }
      };

      rec.onerror = () => {
        setIsListening(false);
        setVoiceError(t.speakError);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceError(t.speakError);
    }
  };

  const handleShareLocation = () => {
    setGpsDeniedMsg(null);
    if (!navigator.geolocation) {
      setGpsDeniedMsg(t.locationDeniedNote);
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGpsBusy(false);
      },
      () => {
        setGpsBusy(false);
        setGpsDeniedMsg(t.locationDeniedNote);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setValidationError(t.validationImageType);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setValidationError(t.validationImageSize);
      return;
    }
    try {
      setValidationError(null);
      const compressed = await compressPhotoForLowBandwidth(file);
      setEvidenceImage(compressed);
      setEvidenceCaption(file.name);
    } catch {
      setValidationError(t.validationImageType);
    }
  };

  const handleSwitchBackToWebPortal = () => {
    setSelectedChannel('portal');
    window.setTimeout(() => {
      descriptionInputRef.current?.focus();
    }, 50);
  };

  const handleReset = () => {
    setReceipt(null);
    setSavedLocallyFallback(false);
    setSelectedChannel('portal');
    setDescription('');
    setLocationText('');
    setGpsCoords(undefined);
    setGpsDeniedMsg(null);
    setPeopleCount('');
    setVulnerableCount('');
    setPhoneContact('');
    setEvidenceImage(undefined);
    setEvidenceCaption('');
    setValidationError(null);
    setSubmitError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    if (selectedChannel !== 'portal') {
      setSelectedChannel('portal');
    }

    const cleanedDescription = description.trim();
    if (cleanedDescription.length < 5) {
      setValidationError(t.validationWhatRequired);
      return;
    }

    setSubmitting(true);
    setSavedLocallyFallback(false);

    const localSubmissionInput = {
      text: cleanedDescription,
      locationHint: locationText.trim() || undefined,
      submittedCoords: gpsCoords,
      peopleAffected: parseOptionalInt(peopleCount),
      specialAssistanceCount: parseOptionalInt(vulnerableCount),
      contactInfo: phoneContact.trim() || undefined,
      evidenceImage,
      evidenceCaption: evidenceCaption || undefined,
    };

    try {
      const response = await fetch('/api/citizen-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'Citizen Web Portal',
          ...localSubmissionInput,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        receipt?: PublicCitizenReceipt;
        persistence?: { sharedAcrossDevices?: boolean };
      };

      if (!response.ok || !data.receipt?.reportId) {
        throw new Error(data.error || t.submitNetworkError);
      }

      // If server is using volatile memory (e.g. Vercel without Supabase), mirror locally so /officer sees it immediately
      if (!data.persistence?.sharedAcrossDevices) {
        const mirrored = saveCitizenReportLocallyFallback(localSubmissionInput, data.receipt);
        setReceipt({
          ...mirrored.receipt,
          ...data.receipt,
          routingAction: data.receipt.routingAction ?? mirrored.receipt.routingAction,
          targetClusterId: data.receipt.targetClusterId ?? mirrored.receipt.targetClusterId,
          unverifiedId: data.receipt.unverifiedId ?? mirrored.receipt.unverifiedId,
        });
      } else {
        setReceipt(data.receipt);
      }
    } catch {
      const fallback = saveCitizenReportLocallyFallback(localSubmissionInput);
      setSubmitError(null);
      setSavedLocallyFallback(true);
      setReceipt(fallback.receipt);
    } finally {
      setSubmitting(false);
    }
  };

  const themeOptions: Array<{ id: ThemePreference; label: string; icon: React.ReactNode }> = [
    { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
    { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
    { id: 'system', label: 'Auto', icon: <Monitor className="w-4 h-4" /> },
  ];

  return (
    <div
      lang={t.htmlLang}
      className="min-h-[100dvh] flex flex-col bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] safe-top safe-bottom"
    >
      {/* Minimal Accessible Header — Logo, Language Selector, Theme Toggle Only */}
      <header className="sticky top-0 z-20 border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925]">
        <div className="max-w-[760px] mx-auto px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FloodNightLogo size={28} className="shrink-0" />
            <div>
              <span className="font-display font-bold text-[15px] tracking-tight text-[#1E2321] dark:text-[#F0F1EC] block leading-none">
                Flood Night
              </span>
              <span className="text-[11px] font-medium text-[#4A6B5D] dark:text-[#88A995] block mt-0.5">
                {t.portalBadge}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Three Languages: English / తెలుగు / हिन्दी */}
            <div
              role="group"
              aria-label="Choose language"
              className="inline-flex items-center rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-0.5"
            >
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'te', label: 'తెలుగు' },
                  { id: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((opt) => {
                const active = lang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLang(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-2.5 py-1 rounded text-[13px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] ${
                      active
                        ? 'bg-[#4A6B5D] text-white dark:bg-[#88A995] dark:text-[#141916]'
                        : 'text-[#1E2321] dark:text-[#F0F1EC] hover:bg-[#FFFFFF] dark:hover:bg-[#222925]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-0.5"
            >
              {themeOptions.map((opt) => {
                const active = themePreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemePreference(opt.id)}
                    aria-label={`Theme: ${opt.label}`}
                    aria-pressed={active}
                    title={`Theme: ${opt.label}`}
                    className={`min-h-[38px] inline-flex items-center gap-1 px-2 py-1 rounded text-[12px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] ${
                      active
                        ? 'bg-[#FFFFFF] dark:bg-[#222925] text-[#4A6B5D] dark:text-[#88A995] border border-[#E6E2DA] dark:border-[#343D37]'
                        : 'text-[#5C6460] dark:text-[#A6B0A9] border border-transparent'
                    }`}
                  >
                    {opt.icon}
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[760px] w-full mx-auto px-3.5 sm:px-5 py-4 sm:py-6 space-y-4">
        {/* Immediately Readable Hero Heading & Instruction */}
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-[#4A6B5D]/30 dark:border-[#88A995]/35 bg-[#E8F1EC] dark:bg-[#1F2D26] font-semibold text-[#2F5A45] dark:text-[#9CC0AA]">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              {t.noLoginNote}
            </span>
            <a
              href="tel:112"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-[#B85D43]/40 dark:border-[#D17B62]/45 bg-[#F8ECE8] dark:bg-[#2E201C] font-semibold text-[#9A3F29] dark:text-[#E59B85]"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              112 Emergency
            </a>
          </div>

          <h1 className="font-display text-[24px] sm:text-[30px] font-bold leading-tight tracking-tight text-[#1E2321] dark:text-[#F0F1EC]">
            {t.heading}
          </h1>
          <p className="text-[16px] sm:text-[17px] text-[#5C6460] dark:text-[#A6B0A9] leading-snug">
            {t.supportingText}
          </p>
        </section>

        {receipt ? (
          /* CLEAN, CALM CONFIRMATION — NO TECHNICAL DETAILS OR FAKE PROMISES */
          <section
            aria-live="polite"
            className="rounded-lg border-2 border-[#4A6B5D] dark:border-[#88A995] bg-[#FFFFFF] dark:bg-[#222925] p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 text-[#4A6B5D] dark:text-[#88A995] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="font-display text-[22px] sm:text-[24px] font-bold text-[#1E2321] dark:text-[#F0F1EC]">
                  {t.confirmHeading}
                </h2>
                <p className="text-[16px] text-[#1E2321] dark:text-[#F0F1EC]">
                  {t.confirmRefPrefix}{' '}
                  <strong
                    data-testid="citizen-reference-id"
                    className="font-mono-tech text-[20px] px-2.5 py-0.5 rounded bg-[#E8F1EC] dark:bg-[#1F2D26] border border-[#4A6B5D]/35 dark:border-[#88A995]/35 text-[#2F5A45] dark:text-[#9CC0AA]"
                  >
                    {receipt.reportId}
                  </strong>
                </p>
              </div>
            </div>

            {/* Assigned Cluster / Needs Verification Confirmation Banner */}
            {(() => {
              const routing = formatCitizenRoutingOutcome(receipt);
              const toneClass =
                routing.tone === 'sage'
                  ? 'border-[#4A6B5D]/40 dark:border-[#88A995]/45 bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#9CC0AA]'
                  : routing.tone === 'blue'
                    ? 'border-[#5B7A8C]/40 dark:border-[#91AFC0]/45 bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2]'
                    : 'border-[#C18A32]/45 dark:border-[#D6A146]/45 bg-[#FEF5E4] dark:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C]';
              return (
                <div
                  role="status"
                  data-testid="citizen-routing-banner"
                  className={`rounded-md border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${toneClass}`}
                >
                  <div className="flex items-center gap-2 text-[15px] font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{routing.headline}</span>
                  </div>
                  <span className="font-mono-tech text-[12px] font-bold px-2 py-0.5 rounded bg-[#FFFFFF]/80 dark:bg-[#171B19]/80 border border-current/25">
                    {routing.badge}
                  </span>
                </div>
              );
            })()}

            <div className="rounded-md border border-[#C18A32]/40 dark:border-[#D6A146]/45 bg-[#FEF5E4] dark:bg-[#2B2417] p-4 text-[15px] leading-relaxed font-medium text-[#8F6114] dark:text-[#E6B96C]">
              {t.confirmVerificationNotice}
            </div>

            {savedLocallyFallback && (
              <div className="rounded-md border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] p-3.5 text-[14px] leading-relaxed font-medium text-[#2F5A45] dark:text-[#9CC0AA]">
                Saved safely in local command storage and queued into the Officer Intake &amp; Live Map dashboard.
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[15px]">
              <div className="p-3.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]">
                <dt className="text-[12px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                  {t.confirmSubmittedLabel}
                </dt>
                <dd className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC] mt-1">
                  {receipt.submittedAt}
                </dd>
              </div>
              <div className="p-3.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]">
                <dt className="text-[12px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                  {t.confirmLocationLabel}
                </dt>
                <dd className="font-semibold text-[#1E2321] dark:text-[#F0F1EC] mt-1">
                  {receipt.locationLabel}
                </dd>
              </div>
            </dl>

            <p className="text-[14px] text-[#5C6460] dark:text-[#A6B0A9]">
              {t.confirmNextStepsNote}
            </p>

            <button
              type="button"
              onClick={handleReset}
              className="w-full sm:w-auto min-h-[50px] px-6 py-3 rounded-md border-2 border-[#4A6B5D] dark:border-[#88A995] bg-[#FAF8F4] dark:bg-[#171B19] text-[#2F5A45] dark:text-[#9CC0AA] text-[16px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D]"
            >
              {t.submitAnotherBtn}
            </button>
          </section>
        ) : (
          <div className="space-y-3.5">
            {/* Three Reporting Channel Options: Citizen Web Portal (Active), WhatsApp (Coming soon), Telegram (Coming soon) */}
            <section aria-label={t.channelGroupLabel} className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-[1.45fr_1fr_1fr] gap-2">
                {/* 1. Citizen Web Portal — Operational */}
                <button
                  type="button"
                  onClick={() => setSelectedChannel('portal')}
                  aria-pressed={selectedChannel === 'portal'}
                  className={`min-h-[52px] px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] ${
                    selectedChannel === 'portal'
                      ? 'border-2 border-[#4A6B5D] dark:border-[#88A995] bg-[#FFFFFF] dark:bg-[#222925]'
                      : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#1B211E]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Globe className="w-5 h-5 text-[#4A6B5D] dark:text-[#88A995] shrink-0" />
                    <span className="text-[14px] font-bold text-[#1E2321] dark:text-[#F0F1EC] truncate">
                      {t.channelPortalTitle}
                    </span>
                  </span>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#E8F1EC] dark:bg-[#1F2D26] border border-[#4A6B5D]/30 dark:border-[#88A995]/35 text-[11px] font-semibold text-[#2F5A45] dark:text-[#9CC0AA]">
                    {t.channelPortalBadge}
                  </span>
                </button>

                {/* 2. WhatsApp — Coming soon */}
                <button
                  type="button"
                  onClick={() => setSelectedChannel('whatsapp')}
                  aria-pressed={selectedChannel === 'whatsapp'}
                  className={`min-h-[52px] px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] ${
                    selectedChannel === 'whatsapp'
                      ? 'border-2 border-[#C18A32] dark:border-[#D6A146] bg-[#FEF5E4]/60 dark:bg-[#2B2417]'
                      : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#1B211E] opacity-85 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <WhatsAppBrandMark />
                    <span className="text-[14px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] truncate">
                      {t.channelWhatsAppTitle}
                    </span>
                  </span>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9]">
                    {t.channelComingSoonBadge}
                  </span>
                </button>

                {/* 3. Telegram — Coming soon */}
                <button
                  type="button"
                  onClick={() => setSelectedChannel('telegram')}
                  aria-pressed={selectedChannel === 'telegram'}
                  className={`min-h-[52px] px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] ${
                    selectedChannel === 'telegram'
                      ? 'border-2 border-[#C18A32] dark:border-[#D6A146] bg-[#FEF5E4]/60 dark:bg-[#2B2417]'
                      : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#1B211E] opacity-85 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <TelegramBrandMark />
                    <span className="text-[14px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] truncate">
                      {t.channelTelegramTitle}
                    </span>
                  </span>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9]">
                    {t.channelComingSoonBadge}
                  </span>
                </button>
              </div>

              {/* Honest Notice when citizen taps WhatsApp or Telegram */}
              {selectedChannel !== 'portal' && (
                <div
                  role="status"
                  className="rounded-md border-2 border-[#C18A32]/50 dark:border-[#D6A146]/50 bg-[#FEF5E4] dark:bg-[#2B2417] p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Info className="w-5 h-5 text-[#8F6114] dark:text-[#E6B96C] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h2 className="text-[15px] font-bold text-[#8F6114] dark:text-[#E6B96C]">
                        {selectedChannel === 'whatsapp'
                          ? t.whatsappUnavailableTitle
                          : t.telegramUnavailableTitle}
                      </h2>
                      <p className="text-[14px] leading-relaxed text-[#1E2321] dark:text-[#F0F1EC]">
                        {selectedChannel === 'whatsapp'
                          ? t.whatsappUnavailableBody
                          : t.telegramUnavailableBody}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchBackToWebPortal}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769884] text-white dark:text-[#141916] text-[14px] font-semibold cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                    {t.useWebPortalCta}
                  </button>
                </div>
              )}
            </section>

            {/* Primary Dominant Reporting Form — Always usable immediately */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-lg border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-4 sm:p-6 space-y-5"
            >
              {validationError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-4 rounded-md border border-[#C18A32]/50 bg-[#FEF5E4] dark:bg-[#2B2417] text-[15px] font-medium text-[#8F6114] dark:text-[#E6B96C]"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-4 rounded-md border border-[#B85D43]/50 bg-[#F8ECE8] dark:bg-[#2E201C] text-[15px] font-medium text-[#9A3F29] dark:text-[#E59B85]"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* FIELD 1: WHAT IS HAPPENING? */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="what-happening"
                    className="block text-[17px] font-bold tracking-tight text-[#1E2321] dark:text-[#F0F1EC]"
                  >
                    1. {t.whatTitle} <span className="text-[#B85D43] dark:text-[#D17B62]">*</span>
                  </label>

                  {speechSupported && (
                    <button
                      type="button"
                      onClick={handleToggleVoiceInput}
                      aria-pressed={isListening}
                      className={`min-h-[42px] inline-flex items-center gap-2 px-3 py-1.5 rounded border text-[14px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] ${
                        isListening
                          ? 'border-[#B85D43] bg-[#F8ECE8] dark:bg-[#2E201C] text-[#9A3F29] dark:text-[#E59B85]'
                          : 'border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC]'
                      }`}
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-4 h-4" />
                          {t.speakBtnStop}
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4 text-[#4A6B5D] dark:text-[#88A995]" />
                          {t.speakBtnStart}
                        </>
                      )}
                    </button>
                  )}
                </div>

                <p className="text-[14px] text-[#5C6460] dark:text-[#A6B0A9]">{t.whatHelper}</p>

                {isListening && (
                  <p className="text-[14px] font-medium text-[#2F5A45] dark:text-[#9CC0AA]">
                    {t.speakListening}
                  </p>
                )}
                {voiceError && (
                  <p className="text-[14px] text-[#9A3F29] dark:text-[#E59B85]">{voiceError}</p>
                )}

                <textarea
                  ref={descriptionInputRef}
                  id="what-happening"
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={t.whatPlaceholder}
                  className="w-full rounded-md border-2 border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3.5 py-3 text-[16px] leading-relaxed text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />
              </div>

              {/* FIELD 2: WHERE DO YOU NEED HELP? */}
              <div className="space-y-2.5">
                <label
                  htmlFor="where-help"
                  className="block text-[17px] font-bold tracking-tight text-[#1E2321] dark:text-[#F0F1EC]"
                >
                  2. {t.whereTitle}
                </label>
                <p className="text-[14px] text-[#5C6460] dark:text-[#A6B0A9]">{t.whereHelper}</p>

                <input
                  id="where-help"
                  type="text"
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder={t.wherePlaceholder}
                  className="w-full min-h-[50px] rounded-md border-2 border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3.5 py-2.5 text-[16px] text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                />

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleShareLocation}
                    disabled={gpsBusy}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#5B7A8C] dark:border-[#91AFC0] bg-[#EBF0F4] dark:bg-[#1E2930] text-[#1E2321] dark:text-[#F0F1EC] text-[15px] font-semibold cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7A8C]"
                  >
                    {gpsBusy ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {t.shareLocationBusy}
                      </>
                    ) : (
                      <>
                        <Crosshair className="w-5 h-5 text-[#3B5A6E] dark:text-[#A5C2D2]" />
                        {t.shareLocationBtn}
                      </>
                    )}
                  </button>

                  {gpsCoords && (
                    <div className="inline-flex items-center justify-between gap-2 px-3 py-2 rounded border border-[#4A6B5D]/35 bg-[#E8F1EC] dark:bg-[#1F2D26] text-[14px] text-[#2F5A45] dark:text-[#9CC0AA]">
                      <span className="font-mono-tech font-medium">
                        {t.locationShared}: {gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGpsCoords(undefined)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2 font-semibold underline cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        {t.locationRemove}
                      </button>
                    </div>
                  )}
                </div>

                {gpsDeniedMsg && (
                  <p className="text-[14px] text-[#8F6114] dark:text-[#E6B96C] font-medium">
                    {gpsDeniedMsg}
                  </p>
                )}

                {!locationText.trim() && !gpsCoords && (
                  <p className="text-[13px] text-[#5C6460] dark:text-[#A6B0A9]">
                    {t.locationMissingNote}
                  </p>
                )}
              </div>

              {/* EXPANDABLE OPTIONAL DETAILS */}
              <div className="border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden">
                <button
                  type="button"
                  aria-expanded={showOptional}
                  onClick={() => setShowOptional((prev) => !prev)}
                  className="w-full min-h-[50px] px-4 py-3 bg-[#FAF8F4] dark:bg-[#171B19] flex items-center justify-between gap-3 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D]"
                >
                  <div>
                    <span className="block text-[15px] font-bold text-[#1E2321] dark:text-[#F0F1EC]">
                      {t.optionalToggle}
                    </span>
                    <span className="block text-[13px] text-[#5C6460] dark:text-[#A6B0A9]">
                      {t.optionalHint}
                    </span>
                  </div>
                  {showOptional ? (
                    <ChevronUp className="w-5 h-5 shrink-0 text-[#5C6460] dark:text-[#A6B0A9]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 shrink-0 text-[#5C6460] dark:text-[#A6B0A9]" />
                  )}
                </button>

                {showOptional && (
                  <div className="p-4 space-y-4 border-t border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="opt-people"
                          className="block text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1.5"
                        >
                          {t.peopleLabel}
                        </label>
                        <input
                          id="opt-people"
                          type="number"
                          min={0}
                          max={500}
                          inputMode="numeric"
                          value={peopleCount}
                          onChange={(e) => setPeopleCount(e.target.value)}
                          placeholder={t.peoplePlaceholder}
                          className="w-full min-h-[48px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="opt-vulnerable"
                          className="block text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1.5"
                        >
                          {t.vulnerableLabel}
                        </label>
                        <input
                          id="opt-vulnerable"
                          type="number"
                          min={0}
                          max={500}
                          inputMode="numeric"
                          value={vulnerableCount}
                          onChange={(e) => setVulnerableCount(e.target.value)}
                          placeholder={t.vulnerablePlaceholder}
                          className="w-full min-h-[48px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1.5">
                        {t.photoLabel}
                      </span>
                      <input
                        ref={fileInputRef}
                        id="opt-photo"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                      {evidenceImage ? (
                        <div className="flex items-center justify-between gap-3 p-3 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={evidenceImage}
                              alt="Uploaded flooding evidence"
                              className="w-14 h-14 object-cover rounded border border-[#E6E2DA] shrink-0"
                            />
                            <span className="text-[14px] text-[#1E2321] dark:text-[#F0F1EC] truncate">
                              {evidenceCaption || 'Photo attached'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEvidenceImage(undefined);
                              setEvidenceCaption('');
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="min-h-[44px] px-3 rounded border border-[#B85D43]/40 text-[#9A3F29] dark:text-[#E59B85] text-[14px] font-semibold cursor-pointer"
                          >
                            {t.photoRemove}
                          </button>
                        </div>
                      ) : (
                        <label
                          htmlFor="opt-photo"
                          className="min-h-[50px] inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded border-2 border-dashed border-[#D3CEC3] dark:border-[#46534A] bg-[#FAF8F4] dark:bg-[#171B19] text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] cursor-pointer"
                        >
                          <ImagePlus className="w-5 h-5 text-[#4A6B5D] dark:text-[#88A995]" />
                          {t.photoButton}
                        </label>
                      )}
                      <p className="mt-1 text-[13px] text-[#5C6460] dark:text-[#A6B0A9]">
                        {t.photoPrivacyNote}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="opt-phone"
                        className="block text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] mb-1.5"
                      >
                        {t.phoneLabel}
                      </label>
                      <input
                        id="opt-phone"
                        type="tel"
                        inputMode="tel"
                        value={phoneContact}
                        onChange={(e) => setPhoneContact(e.target.value)}
                        placeholder={t.phonePlaceholder}
                        className="w-full min-h-[48px] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[16px] text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D]"
                      />
                      <p className="mt-1 inline-flex items-center gap-1 text-[13px] text-[#5C6460] dark:text-[#A6B0A9]">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        {t.phonePrivacyNote}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* DOMINANT PRIMARY SUBMIT BUTTON */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[56px] inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-md bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769884] text-white dark:text-[#141916] text-[17px] font-bold disabled:opacity-60 cursor-pointer transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4A6B5D]/40"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{t.submitBusy}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    <span>{t.submitBtn}</span>
                  </>
                )}
              </button>

              <p className="text-[13px] text-[#9A3F29] dark:text-[#E59B85] font-medium text-center">
                {t.helplineNotice}
              </p>
            </form>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] py-4 px-4">
        <div className="max-w-[760px] mx-auto text-[12.5px] text-[#5C6460] dark:text-[#A6B0A9] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>{t.reassuranceFooter}</span>
          {onOpenOfficerPortal && (
            <a
              href="/officer"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onOpenOfficerPortal();
              }}
              className="text-[12px] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] underline shrink-0"
            >
              Officer Portal
            </a>
          )}
        </div>
      </footer>
    </div>
  );
};
