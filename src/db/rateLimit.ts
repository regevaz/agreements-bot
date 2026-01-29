import { prisma } from './client';

/**
 * Get today's date bucket (YYYY-MM-DD)
 */
function getTodayBucket(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Check if we've already prompted in this thread
 */
export async function hasPromptedInThread(
  channelId: string,
  threadTs: string
): Promise<boolean> {
  const state = await prisma.threadState.findUnique({
    where: { channelId_threadTs: { channelId, threadTs } },
  });
  return state?.prompted ?? false;
}

/**
 * Mark that we've prompted in this thread
 */
export async function markThreadPrompted(
  workspaceId: string,
  channelId: string,
  threadTs: string
): Promise<void> {
  await prisma.threadState.upsert({
    where: { channelId_threadTs: { channelId, threadTs } },
    update: { prompted: true },
    create: {
      workspaceId,
      channelId,
      threadTs,
      prompted: true,
    },
  });
}

/**
 * Check if channel has reached daily prompt limit (max 2 per day)
 */
export async function hasReachedChannelLimit(channelId: string): Promise<boolean> {
  const dateBucket = getTodayBucket();
  const limit = await prisma.channelRateLimit.findUnique({
    where: { channelId_dateBucket: { channelId, dateBucket } },
  });
  return (limit?.promptCount ?? 0) >= 2;
}

/**
 * Increment channel's daily prompt count
 */
export async function incrementChannelPromptCount(
  workspaceId: string,
  channelId: string
): Promise<void> {
  const dateBucket = getTodayBucket();
  await prisma.channelRateLimit.upsert({
    where: { channelId_dateBucket: { channelId, dateBucket } },
    update: { promptCount: { increment: 1 } },
    create: {
      workspaceId,
      channelId,
      dateBucket,
      promptCount: 1,
    },
  });
}

/**
 * Check if agreement is on cooldown (resurfaced within last 24h)
 */
export async function isOnResurfaceCooldown(agreementId: string): Promise<boolean> {
  const twentyFourHoursAgo = new Date();
  twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

  const recent = await prisma.resurfaceCooldown.findFirst({
    where: {
      agreementId,
      resurfacedAt: { gte: twentyFourHoursAgo },
    },
  });
  return recent !== null;
}

/**
 * Record that an agreement was resurfaced
 */
export async function recordResurface(
  agreementId: string,
  channelId: string
): Promise<void> {
  await prisma.resurfaceCooldown.create({
    data: {
      agreementId,
      channelId,
    },
  });
}
