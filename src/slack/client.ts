import { WebClient } from '@slack/web-api';

const token = process.env.SLACK_BOT_TOKEN || '';

export const slackClient = new WebClient(token);

/**
 * Post a message to a channel/thread
 */
export async function postMessage(params: {
  channel: string;
  text: string;
  thread_ts?: string;
  blocks?: unknown[];
}): Promise<{ ts?: string; ok: boolean }> {
  const result = await slackClient.chat.postMessage({
    channel: params.channel,
    text: params.text,
    thread_ts: params.thread_ts,
    blocks: params.blocks as any,
  });
  return { ts: result.ts, ok: result.ok ?? false };
}

/**
 * Update an existing message
 */
export async function updateMessage(params: {
  channel: string;
  ts: string;
  text: string;
  blocks?: unknown[];
}): Promise<{ ok: boolean }> {
  const result = await slackClient.chat.update({
    channel: params.channel,
    ts: params.ts,
    text: params.text,
    blocks: params.blocks as any,
  });
  return { ok: result.ok ?? false };
}

/**
 * Send a DM to a user
 */
export async function sendDM(params: {
  userId: string;
  text: string;
  blocks?: unknown[];
}): Promise<{ ts?: string; channel?: string; ok: boolean }> {
  // Open DM channel first
  const openResult = await slackClient.conversations.open({
    users: params.userId,
  });

  if (!openResult.ok || !openResult.channel?.id) {
    return { ok: false };
  }

  const result = await slackClient.chat.postMessage({
    channel: openResult.channel.id,
    text: params.text,
    blocks: params.blocks as any,
  });

  return { ts: result.ts, channel: openResult.channel.id, ok: result.ok ?? false };
}

/**
 * Open a modal dialog
 */
export async function openModal(params: {
  triggerId: string;
  view: unknown;
}): Promise<{ ok: boolean }> {
  const result = await slackClient.views.open({
    trigger_id: params.triggerId,
    view: params.view as any,
  });
  return { ok: result.ok ?? false };
}

/**
 * Update a modal view
 */
export async function updateModal(params: {
  viewId: string;
  view: unknown;
}): Promise<{ ok: boolean }> {
  const result = await slackClient.views.update({
    view_id: params.viewId,
    view: params.view as any,
  });
  return { ok: result.ok ?? false };
}
