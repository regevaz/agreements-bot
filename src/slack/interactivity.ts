import { Request, Response } from 'express';
import { slackClient } from './client';
import { updateMessage, openModal } from './client';
import { createAgreement, getAgreement, updateAgreementText, retireAgreement, markAgreementResurfaced } from '../db';
import { extractKeywords } from '../detect';

// Button action payload
interface SlackBlockAction {
  type: 'block_actions';
  user: { id: string; username: string };
  channel?: { id: string };
  message?: { ts: string; thread_ts?: string; text?: string };
  actions: Array<{
    action_id: string;
    block_id: string;
    value?: string;
  }>;
  trigger_id: string;
  response_url: string;
  team: { id: string };
}

// Modal submission payload
interface SlackViewSubmission {
  type: 'view_submission';
  user: { id: string; username: string };
  view: {
    id: string;
    callback_id: string;
    private_metadata?: string;
    state: {
      values: Record<string, Record<string, { value?: string }>>;
    };
  };
  team: { id: string };
}

type SlackInteractivityPayload = SlackBlockAction | SlackViewSubmission;

// Message copy
const CONFIRMATION_TEXT = "Got it. I'll remember this agreement 👌";
const IGNORED_TEXT = "No problem, I'll ignore this one.";

/**
 * Handle incoming Slack interactivity (buttons, modals)
 */
export async function handleSlackInteractivity(req: Request, res: Response): Promise<void> {
  // Parse the payload (Slack sends it as form data)
  const payloadString = req.body.payload;
  if (!payloadString) {
    res.status(400).json({ error: 'Missing payload' });
    return;
  }

  const payload: SlackInteractivityPayload = JSON.parse(payloadString);

  // Handle different interaction types
  if (payload.type === 'block_actions') {
    // Acknowledge immediately
    res.status(200).send();
    await handleBlockActions(payload);
  } else if (payload.type === 'view_submission') {
    // For view submissions, we may need to send a response
    await handleViewSubmission(payload, res);
  } else {
    res.status(200).send();
  }
}

/**
 * Handle button clicks
 */
async function handleBlockActions(payload: SlackBlockAction): Promise<void> {
  const action = payload.actions[0];
  if (!action) return;

  const actionId = action.action_id;
  const channelId = payload.channel?.id;
  const messageTs = payload.message?.ts;
  const threadTs = payload.message?.thread_ts;
  const teamId = payload.team.id;
  const userId = payload.user.id;

  console.log(`[interactivity] Action: ${actionId} by user ${userId}`);

  switch (actionId) {
    case 'agreement_remember':
      await handleRemember(payload, action.value);
      break;

    case 'agreement_ignore':
      await handleIgnore(payload);
      break;

    case 'resurfacing_still_true':
      await handleStillTrue(payload, action.value);
      break;

    case 'resurfacing_needs_update':
      await handleNeedsUpdate(payload, action.value);
      break;

    case 'decay_yes':
      await handleDecayYes(payload, action.value);
      break;

    case 'decay_update':
      await handleDecayUpdate(payload, action.value);
      break;

    case 'decay_no_longer_relevant':
      await handleDecayNoLongerRelevant(payload, action.value);
      break;

    default:
      console.log(`[interactivity] Unknown action: ${actionId}`);
  }
}

/**
 * Handle "Remember" button click
 */
async function handleRemember(payload: SlackBlockAction, originalMessageTs?: string): Promise<void> {
  const channelId = payload.channel?.id;
  const promptMessageTs = payload.message?.ts;
  const threadTs = payload.message?.thread_ts;
  const teamId = payload.team.id;
  const userId = payload.user.id;

  if (!channelId || !promptMessageTs || !threadTs || !originalMessageTs) {
    console.error('[interactivity] Missing required fields for remember');
    return;
  }

  try {
    // Fetch the original message to get its text
    const result = await slackClient.conversations.replies({
      channel: channelId,
      ts: threadTs,
      inclusive: true,
      limit: 100,
    });

    const originalMessage = result.messages?.find((m) => m.ts === originalMessageTs);
    if (!originalMessage || !originalMessage.text) {
      console.error('[interactivity] Could not find original message');
      return;
    }

    const messageText = originalMessage.text;
    const authorUserId = originalMessage.user || userId;

    // Extract keywords
    const keywords = extractKeywords(messageText);

    // Store the agreement
    const agreement = await createAgreement({
      workspaceId: teamId,
      channelId,
      threadTs,
      messageTs: originalMessageTs,
      authorUserId,
      messageText,
      keywords,
    });

    // Update the prompt message with confirmation
    const confirmationText = `${CONFIRMATION_TEXT}\n\n> "${messageText}"`;
    await updateMessage({
      channel: channelId,
      ts: promptMessageTs,
      text: confirmationText,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: confirmationText },
        },
      ],
    });

    // Log for metrics
    console.log(JSON.stringify({
      event: 'agreement_remembered',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      channel_id: channelId,
      thread_ts: threadTs,
      message_ts: originalMessageTs,
      agreement_id: agreement.id,
    }));

  } catch (error) {
    console.error('[interactivity] Error handling remember:', error);
  }
}

/**
 * Handle "Ignore" button click
 */
async function handleIgnore(payload: SlackBlockAction): Promise<void> {
  const channelId = payload.channel?.id;
  const promptMessageTs = payload.message?.ts;
  const threadTs = payload.message?.thread_ts;
  const teamId = payload.team.id;

  if (!channelId || !promptMessageTs) {
    console.error('[interactivity] Missing required fields for ignore');
    return;
  }

  try {
    // Update the prompt message
    await updateMessage({
      channel: channelId,
      ts: promptMessageTs,
      text: IGNORED_TEXT,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: IGNORED_TEXT },
        },
      ],
    });

    // Log for metrics
    console.log(JSON.stringify({
      event: 'agreement_ignored',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      channel_id: channelId,
      thread_ts: threadTs,
    }));

  } catch (error) {
    console.error('[interactivity] Error handling ignore:', error);
  }
}

/**
 * Handle "Still true" button on resurfacing
 */
async function handleStillTrue(payload: SlackBlockAction, agreementId?: string): Promise<void> {
  const channelId = payload.channel?.id;
  const messageTs = payload.message?.ts;
  const teamId = payload.team.id;

  if (!channelId || !messageTs || !agreementId) {
    console.error('[interactivity] Missing required fields for still_true');
    return;
  }

  try {
    // Update agreement's last resurfaced timestamp
    await markAgreementResurfaced(agreementId);

    // Update the message to remove buttons
    const agreement = await getAgreement(agreementId);
    const updatedText = `🧠 We already agreed on this earlier:\n> "${agreement?.messageText}"\n\n✅ Confirmed still true.`;

    await updateMessage({
      channel: channelId,
      ts: messageTs,
      text: updatedText,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: updatedText },
        },
      ],
    });

    // Log for metrics
    console.log(JSON.stringify({
      event: 'resurfacing_reacted',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      channel_id: channelId,
      agreement_id: agreementId,
      reaction: 'still_true',
    }));

  } catch (error) {
    console.error('[interactivity] Error handling still_true:', error);
  }
}

/**
 * Handle "Needs update" button - open modal for new text
 */
async function handleNeedsUpdate(payload: SlackBlockAction, agreementId?: string): Promise<void> {
  if (!agreementId) {
    console.error('[interactivity] Missing agreement ID for needs_update');
    return;
  }

  const agreement = await getAgreement(agreementId);
  if (!agreement) {
    console.error('[interactivity] Agreement not found');
    return;
  }

  try {
    await openModal({
      triggerId: payload.trigger_id,
      view: {
        type: 'modal',
        callback_id: 'update_agreement',
        private_metadata: JSON.stringify({
          agreementId,
          channelId: payload.channel?.id,
          messageTs: payload.message?.ts,
        }),
        title: { type: 'plain_text', text: 'Update Agreement' },
        submit: { type: 'plain_text', text: 'Update' },
        close: { type: 'plain_text', text: 'Cancel' },
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Current agreement:*\n> "${agreement.messageText}"`,
            },
          },
          {
            type: 'input',
            block_id: 'new_text_block',
            element: {
              type: 'plain_text_input',
              action_id: 'new_text_input',
              multiline: true,
              placeholder: { type: 'plain_text', text: "What's the new agreement?" },
            },
            label: { type: 'plain_text', text: "What's changed?" },
          },
        ],
      },
    });
  } catch (error) {
    console.error('[interactivity] Error opening update modal:', error);
  }
}

/**
 * Handle decay DM "Yes" button
 */
async function handleDecayYes(payload: SlackBlockAction, agreementId?: string): Promise<void> {
  const channelId = payload.channel?.id;
  const messageTs = payload.message?.ts;
  const teamId = payload.team.id;

  if (!channelId || !messageTs || !agreementId) {
    return;
  }

  try {
    const agreement = await getAgreement(agreementId);
    const updatedText = `Quick check — is this still true?\n> "${agreement?.messageText}"\n\n✅ Yes, still true.`;

    await updateMessage({
      channel: channelId,
      ts: messageTs,
      text: updatedText,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: updatedText },
        },
      ],
    });

    console.log(JSON.stringify({
      event: 'decay_checked',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      agreement_id: agreementId,
      result: 'still_true',
    }));
  } catch (error) {
    console.error('[interactivity] Error handling decay_yes:', error);
  }
}

/**
 * Handle decay DM "Update" button
 */
async function handleDecayUpdate(payload: SlackBlockAction, agreementId?: string): Promise<void> {
  await handleNeedsUpdate(payload, agreementId);
}

/**
 * Handle decay DM "No longer relevant" button
 */
async function handleDecayNoLongerRelevant(payload: SlackBlockAction, agreementId?: string): Promise<void> {
  const channelId = payload.channel?.id;
  const messageTs = payload.message?.ts;
  const teamId = payload.team.id;

  if (!channelId || !messageTs || !agreementId) {
    return;
  }

  try {
    await retireAgreement(agreementId);

    const updatedText = `This agreement has been retired. 🗑`;

    await updateMessage({
      channel: channelId,
      ts: messageTs,
      text: updatedText,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: updatedText },
        },
      ],
    });

    console.log(JSON.stringify({
      event: 'agreement_retired',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      agreement_id: agreementId,
      source: 'decay_dm',
    }));
  } catch (error) {
    console.error('[interactivity] Error handling decay_no_longer_relevant:', error);
  }
}

/**
 * Handle modal submissions
 */
async function handleViewSubmission(
  payload: SlackViewSubmission,
  res: Response
): Promise<void> {
  const callbackId = payload.view.callback_id;

  if (callbackId === 'update_agreement') {
    await handleUpdateAgreementSubmission(payload, res);
  } else {
    res.status(200).json({ response_action: 'clear' });
  }
}

/**
 * Handle update agreement modal submission
 */
async function handleUpdateAgreementSubmission(
  payload: SlackViewSubmission,
  res: Response
): Promise<void> {
  const metadata = JSON.parse(payload.view.private_metadata || '{}');
  const { agreementId, channelId, messageTs } = metadata;
  const teamId = payload.team.id;

  const newText = payload.view.state.values.new_text_block?.new_text_input?.value;

  if (!newText || !agreementId) {
    res.status(200).json({ response_action: 'clear' });
    return;
  }

  try {
    // Update the agreement
    const newKeywords = extractKeywords(newText);
    await updateAgreementText(agreementId, newText, newKeywords);

    // Close the modal first
    res.status(200).json({ response_action: 'clear' });

    // Update the original resurfacing message
    if (channelId && messageTs) {
      const updatedText = `Updated 👍\n\n> "${newText}"`;
      await updateMessage({
        channel: channelId,
        ts: messageTs,
        text: updatedText,
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: updatedText },
          },
        ],
      });
    }

    // Log for metrics
    console.log(JSON.stringify({
      event: 'agreement_updated',
      timestamp: new Date().toISOString(),
      workspace_id: teamId,
      agreement_id: agreementId,
    }));

  } catch (error) {
    console.error('[interactivity] Error updating agreement:', error);
    res.status(200).json({ response_action: 'clear' });
  }
}
