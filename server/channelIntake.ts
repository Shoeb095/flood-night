/**
 * Flood Night — Unified Multi-Channel Reporting Adapter
 * -----------------------------------------------------
 * Bridges Citizen Web Portal submissions and future server-side webhooks
 * (WhatsApp Business Cloud API / Telegram Bot API) into ONE shared triage,
 * database persistence, clustering, and verification pipeline.
 *
 * IMPORTANT: WhatsApp and Telegram webhook integrations are intentionally NOT
 * connected in this version. Do not expose active bot endpoints or fake statuses
 * until verified credentials and webhook signatures are configured.
 */

import type { ReportChannel } from '../src/types/flood.js';
import {
  type CitizenSubmissionRequest,
  submitReportWithSharedPersistence,
} from './store.js';

export type PublicIntakeChannel = 'Citizen Web Portal' | 'WhatsApp' | 'Telegram';

export interface ChannelStatusDescriptor {
  channel: PublicIntakeChannel;
  operational: boolean;
  status: 'operational' | 'coming_soon';
  futureIntegrationType?: 'whatsapp_cloud_webhook' | 'telegram_bot_webhook';
}

export const PUBLIC_CHANNEL_STATUSES: ChannelStatusDescriptor[] = [
  {
    channel: 'Citizen Web Portal',
    operational: true,
    status: 'operational',
  },
  {
    channel: 'WhatsApp',
    operational: false,
    status: 'coming_soon',
    futureIntegrationType: 'whatsapp_cloud_webhook',
  },
  {
    channel: 'Telegram',
    operational: false,
    status: 'coming_soon',
    futureIntegrationType: 'telegram_bot_webhook',
  },
];

export interface NormalizedChannelInbound extends CitizenSubmissionRequest {
  channel: ReportChannel;
  externalMessageId?: string;
}

/**
 * Single shared ingestion bridge used by Citizen Web Portal today and by
 * future authenticated server-side WhatsApp / Telegram webhook adapters.
 */
export async function ingestNormalizedChannelReport(inbound: NormalizedChannelInbound) {
  return submitReportWithSharedPersistence({
    channel: inbound.channel,
    text: inbound.text,
    locationHint: inbound.locationHint,
    peopleAffected: inbound.peopleAffected,
    specialAssistanceCount: inbound.specialAssistanceCount,
    contactInfo: inbound.contactInfo,
    submittedCoords: inbound.submittedCoords,
    evidenceImage: inbound.evidenceImage,
    evidenceCaption: inbound.evidenceCaption,
    resolvedUnverifiedId: inbound.resolvedUnverifiedId,
    simulateAiFailure: inbound.simulateAiFailure,
  });
}

/**
 * Architectural contract placeholder for future WhatsApp Business Cloud API
 * server webhook (`X-Hub-Signature-256` verification + text/location/media extraction).
 */
export function buildFutureWhatsAppAdapterNote(): string {
  return 'WhatsApp Business Cloud API webhook is not connected yet; route future verified payloads through ingestNormalizedChannelReport({ channel: "WhatsApp", ... }).';
}

/**
 * Architectural contract placeholder for future Telegram Bot API server webhook
 * (`X-Telegram-Bot-Api-Secret-Token` verification + message/location/photo extraction).
 */
export function buildFutureTelegramAdapterNote(): string {
  return 'Telegram Bot API webhook is not connected yet; route future verified payloads through ingestNormalizedChannelReport({ channel: "Telegram", ... }).';
}
