import { Request, Response } from 'express';
import { isAgreementCandidate, hasReopenCues, extractKeywords, computeKeywordOverlap } from '../detect';
import {
  hasPromptedInThread,
  hasReachedChannelLimit,
  markThreadPrompted,
  incrementChannelPromptCount,
  getActiveAgreementsForChannel,
  isOnResurfaceCooldown,
  recordResurface,
  markAgreementResurfaced,
} from '../db';
import { postMessage } from './client';

// Slack event types we care about
interface SlackMessageEvent {
  type: 'message';
  subtype?: string;
  channel: string;
  channel_type?: string;
  user?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  bot_id?: string;
  edited?: { user: string; ts: string };
}

interface SlackEventPayload {
  type: string;
  token?: string;
  challenge?: string;
  team_id?: string;
  event?: SlackMessageEvent;
  event_id?: string;
  event_time?: number;
}

// Message copy for agreement detection prompt
const DETECTION_PROMPT_TEXT = `👀 This sounds like something the team just agreed on.
Want me to remember it so we don't re-argue later?`;

// Message copy for resurfacing
const RESURFACING_TEXT = (agreementText: string) =>
  `🧠 We already agreed on this earlier:\n> "${agreementText}"\nIs this still true?`;

/**
 * Handle incoming Slack events
 */
export async function handleSlackEvents(req: Request, res: Response): Promise<void> {
  const payload = req.body as SlackEventPayload;

  // Handle URL verification challenge
  if (payload.type === 'url_verification') {
    res.json({ challenge: payload.challenge });
    return;
  }

  // Acknowledge receipt immediately (Slack requires response within 3s)
  res.status(200).send();

  // Process event asynchronously
  if (payload.type === 'event_callback' && payload.event) {
    await processEvent(payload.event, payload.team_id || 'unknown');
  }
}

/**
 * Build detection prompt blocks with buttons
 */
function buildDetectionPromptBlocks(messageTs: string): unknown[] {
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: DETECTION_PROMPT_TEXT,
      },
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: '✅ Remember', emoji: true },
          style: 'primary',
          action_id: 'agreement_remember',
          value: messageTs,
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '🙈 Ignore', emoji: true },
          action_id: 'agreement_ignore',
          value: messageTs,
        },
      ],
    },
  ];
}

/**
 * Build resurfacing message blocks with buttons
 */
function buildResurfacingBlocks(agreementText: string, agreementId: string): unknown[] {
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: RESURFACING_TEXT(agreementText),
      },
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: '👍 Still true', emoji: true },
          style: 'primary',
          action_id: 'resurfacing_still_true',
          value: agreementId,
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '🔄 Needs update', emoji: true },
          action_id: 'resurfacing_needs_update',
          value: agreementId,
        },
      ],
    },
  ];
}

/**
 * Process a single event
 */
async function processEvent(
  event: SlackMessageEvent,
  teamId: string
): Promise<void> {
  // Only handle message events
  if (event.type !== 'message') {
    return;
  }

  // Skip bot messages
  if (event.bot_id) {
    return;
  }

  // Skip edited messages
  if (event.edited || event.subtype === 'message_changed') {
    return;
  }

  // Skip message subtypes (file_share, channel_join, etc.)
  if (event.subtype) {
    return;
  }

  // Skip messages without text
  if (!event.text || !event.user) {
    return;
  }

  // Skip DMs for agreement detection (only channels/groups)
  if (event.channel_type === 'im') {
    return;
  }

  // Determine if message is in a thread
  const isInThread = !!event.thread_ts;
  const threadTs = event.thread_ts || event.ts;

  // Check if this is an agreement candidate
  const { isCandidate } = isAgreementCandidate(
    event.text,
    isInThread,
    false, // already filtered bot messages
    false  // already filtered edited messages
  );

  if (isCandidate) {
    await handleAgreementDetection(event, teamId, threadTs);
  } else {
    // Check for re-arguing patterns
    await checkForReArguing(event, teamId);
  }
}

/**
 * Handle agreement detection flow
 */
async function handleAgreementDetection(
  event: SlackMessageEvent,
  teamId: string,
  threadTs: string
): Promise<void> {
  // Rate limit: Max 1 detection prompt per thread lifetime
  const alreadyPrompted = await hasPromptedInThread(event.channel, threadTs);
  if (alreadyPrompted) {
    console.log(`[events] Skipping detection - already prompted in thread ${threadTs}`);
    return;
  }

  // Rate limit: Max 2 detection prompts per channel per day
  const reachedChannelLimit = await hasReachedChannelLimit(event.channel);
  if (reachedChannelLimit) {
    console.log(`[events] Skipping detection - channel ${event.channel} reached daily limit`);
    return;
  }

  // All checks passed - send detection prompt
  console.log(`[events] Agreement candidate detected in ${event.channel}`);

  try {
    // Post detection prompt in the thread
    await postMessage({
      channel: event.channel,
      text: DETECTION_PROMPT_TEXT,
      thread_ts: threadTs,
      blocks: buildDetectionPromptBlocks(event.ts),
    });

    // Update rate limits
    await markThreadPrompted(teamId, event.channel, threadTs);
    await incrementChannelPromptCount(teamId, event.channel);

    // Log for metrics
    console.log(JSON.stringify({
      event: 'detection_prompted',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      channel_id: event.channel,
      thread_ts: threadTs,
      message_ts: event.ts,
    }));

  } catch (error) {
    console.error('[events] Failed to send detection prompt:', error);
  }
}

/**
 * Check if message is re-arguing and resurface relevant agreement
 */
async function checkForReArguing(
  event: SlackMessageEvent,
  teamId: string
): Promise<void> {
  // Must have re-open/question cues
  if (!hasReopenCues(event.text!)) {
    return;
  }

  // Get active agreements for this channel
  const agreements = await getActiveAgreementsForChannel(event.channel);
  if (agreements.length === 0) {
    return;
  }

  // Extract keywords from current message
  const messageKeywords = extractKeywords(event.text!);
  if (messageKeywords.length === 0) {
    return;
  }

  // Find matching agreement (keyword overlap >= 2)
  for (const agreement of agreements) {
    const overlap = computeKeywordOverlap(messageKeywords, agreement.keywords);

    if (overlap >= 2) {
      // Check cooldown (don't resurface same agreement within 24h)
      const onCooldown = await isOnResurfaceCooldown(agreement.id);
      if (onCooldown) {
        console.log(`[events] Agreement ${agreement.id} is on cooldown, skipping resurface`);
        continue;
      }

      // Found a match - resurface it
      await resurfaceAgreement(event, teamId, agreement);
      return; // Only resurface one agreement per message
    }
  }
}

/**
 * Post resurfacing message
 */
async function resurfaceAgreement(
  event: SlackMessageEvent,
  teamId: string,
  agreement: { id: string; messageText: string }
): Promise<void> {
  // Determine where to post: in thread if message is in thread, else start new thread
  const threadTs = event.thread_ts || event.ts;

  console.log(`[events] Resurfacing agreement ${agreement.id} in ${event.channel}`);

  try {
    await postMessage({
      channel: event.channel,
      text: RESURFACING_TEXT(agreement.messageText),
      thread_ts: threadTs,
      blocks: buildResurfacingBlocks(agreement.messageText, agreement.id),
    });

    // Record cooldown
    await recordResurface(agreement.id, event.channel);

    // Update last resurfaced timestamp
    await markAgreementResurfaced(agreement.id);

    // Log for metrics
    console.log(JSON.stringify({
      event: 'agreement_resurfaced',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      channel_id: event.channel,
      thread_ts: threadTs,
      agreement_id: agreement.id,
    }));

  } catch (error) {
    console.error('[events] Failed to resurface agreement:', error);
  }
}
