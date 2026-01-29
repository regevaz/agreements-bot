/**
 * Structured logging for agreements-bot
 * All log events are JSON lines for easy parsing
 *
 * Events:
 * - detection_prompted: Bot prompted user about potential agreement
 * - agreement_remembered: User clicked "Remember" button
 * - agreement_ignored: User clicked "Ignore" button
 * - agreement_resurfaced: Bot resurfaced an existing agreement
 * - resurfacing_reacted: User reacted to resurfacing (👍 or 🔄)
 * - agreement_updated: Agreement text was updated
 * - agreement_retired: Agreement was marked inactive
 * - decay_dm_sent: Decay check DM was sent to user
 * - decay_checked: User responded to decay DM
 */

interface BaseLogEvent {
  event: string;
  timestamp: string;
  workspace_id: string;
}

interface DetectionPromptedEvent extends BaseLogEvent {
  event: 'detection_prompted';
  channel_id: string;
  thread_ts: string;
  message_ts: string;
}

interface AgreementRememberedEvent extends BaseLogEvent {
  event: 'agreement_remembered';
  channel_id: string;
  thread_ts: string;
  message_ts: string;
  agreement_id: string;
}

interface AgreementIgnoredEvent extends BaseLogEvent {
  event: 'agreement_ignored';
  channel_id: string;
  thread_ts?: string;
}

interface AgreementResurfacedEvent extends BaseLogEvent {
  event: 'agreement_resurfaced';
  channel_id: string;
  thread_ts: string;
  agreement_id: string;
}

interface ResurfacingReactedEvent extends BaseLogEvent {
  event: 'resurfacing_reacted';
  channel_id: string;
  agreement_id: string;
  reaction: 'still_true' | 'needs_update';
}

interface AgreementUpdatedEvent extends BaseLogEvent {
  event: 'agreement_updated';
  agreement_id: string;
}

interface AgreementRetiredEvent extends BaseLogEvent {
  event: 'agreement_retired';
  agreement_id: string;
  source: 'decay_dm' | 'manual';
}

interface DecayDmSentEvent extends BaseLogEvent {
  event: 'decay_dm_sent';
  agreement_id: string;
  user_id: string;
}

interface DecayCheckedEvent extends BaseLogEvent {
  event: 'decay_checked';
  agreement_id: string;
  result: 'still_true' | 'updated' | 'retired';
}

type LogEvent =
  | DetectionPromptedEvent
  | AgreementRememberedEvent
  | AgreementIgnoredEvent
  | AgreementResurfacedEvent
  | ResurfacingReactedEvent
  | AgreementUpdatedEvent
  | AgreementRetiredEvent
  | DecayDmSentEvent
  | DecayCheckedEvent;

/**
 * Log a structured event
 */
export function logEvent(event: LogEvent): void {
  console.log(JSON.stringify(event));
}
