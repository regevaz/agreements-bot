import { prisma } from './client';

export interface CreateAgreementParams {
  workspaceId: string;
  channelId: string;
  threadTs: string;
  messageTs: string;
  authorUserId: string;
  messageText: string;
  keywords: string[];
}

/**
 * Create a new agreement
 */
export async function createAgreement(params: CreateAgreementParams) {
  return prisma.agreement.create({
    data: {
      workspaceId: params.workspaceId,
      channelId: params.channelId,
      threadTs: params.threadTs,
      messageTs: params.messageTs,
      authorUserId: params.authorUserId,
      messageText: params.messageText,
      keywords: params.keywords,
      active: true,
    },
  });
}

/**
 * Get an agreement by ID
 */
export async function getAgreement(id: string) {
  return prisma.agreement.findUnique({ where: { id } });
}

/**
 * Get active agreements for a channel (last 30 days, max 200)
 */
export async function getActiveAgreementsForChannel(channelId: string) {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  return prisma.agreement.findMany({
    where: {
      channelId,
      active: true,
      createdAt: { gte: thirtyDaysAgo },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
}

/**
 * Update agreement text (for updates)
 */
export async function updateAgreementText(id: string, newText: string, newKeywords: string[]) {
  return prisma.agreement.update({
    where: { id },
    data: {
      messageText: newText,
      keywords: newKeywords,
    },
  });
}

/**
 * Mark agreement as inactive (retired)
 */
export async function retireAgreement(id: string) {
  return prisma.agreement.update({
    where: { id },
    data: { active: false },
  });
}

/**
 * Update last resurfaced timestamp
 */
export async function markAgreementResurfaced(id: string) {
  return prisma.agreement.update({
    where: { id },
    data: { lastResurfacedAt: new Date() },
  });
}

/**
 * Mark decay DM as sent
 */
export async function markDecayDmSent(id: string) {
  return prisma.agreement.update({
    where: { id },
    data: { decayDmSentAt: new Date() },
  });
}

/**
 * Get agreements due for decay check
 * - Older than 30 days
 * - Never resurfaced
 * - Decay DM not sent yet
 */
export async function getAgreementsForDecayCheck() {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  return prisma.agreement.findMany({
    where: {
      active: true,
      createdAt: { lt: thirtyDaysAgo },
      lastResurfacedAt: null,
      decayDmSentAt: null,
    },
  });
}
