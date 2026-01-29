import cron from 'node-cron';
import { getAgreementsForDecayCheck, markDecayDmSent } from '../db';
import { sendDM } from '../slack/client';

// Decay DM message copy
const DECAY_DM_TEXT = (agreementText: string) =>
  `Quick check — is this still true?\n\n> "${agreementText}"`;

/**
 * Build decay DM blocks with buttons
 */
function buildDecayDmBlocks(agreementText: string, agreementId: string): unknown[] {
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: DECAY_DM_TEXT(agreementText),
      },
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: '👍 Yes', emoji: true },
          style: 'primary',
          action_id: 'decay_yes',
          value: agreementId,
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '🔄 Update', emoji: true },
          action_id: 'decay_update',
          value: agreementId,
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '🗑 No longer relevant', emoji: true },
          style: 'danger',
          action_id: 'decay_no_longer_relevant',
          value: agreementId,
        },
      ],
    },
  ];
}

/**
 * Run the decay check job
 */
export async function runDecayCheck(): Promise<void> {
  console.log('[decay] Running decay check...');

  try {
    const agreements = await getAgreementsForDecayCheck();

    console.log(`[decay] Found ${agreements.length} agreements to check`);

    for (const agreement of agreements) {
      try {
        // Send DM to the author
        const result = await sendDM({
          userId: agreement.authorUserId,
          text: DECAY_DM_TEXT(agreement.messageText),
          blocks: buildDecayDmBlocks(agreement.messageText, agreement.id),
        });

        if (result.ok) {
          // Mark DM as sent
          await markDecayDmSent(agreement.id);

          console.log(JSON.stringify({
            event: 'decay_dm_sent',
            timestamp: new Date().toISOString(),
            workspace_id: agreement.workspaceId,
            agreement_id: agreement.id,
            user_id: agreement.authorUserId,
          }));
        } else {
          console.error(`[decay] Failed to send DM to ${agreement.authorUserId}`);
        }
      } catch (error) {
        console.error(`[decay] Error sending DM for agreement ${agreement.id}:`, error);
      }
    }

    console.log('[decay] Decay check complete');
  } catch (error) {
    console.error('[decay] Error running decay check:', error);
  }
}

/**
 * Start the decay check cron job
 * Runs daily at 10:00 AM
 */
export function startDecayCheckCron(): void {
  // Run at 10:00 AM every day
  cron.schedule('0 10 * * *', async () => {
    await runDecayCheck();
  });

  console.log('[decay] Decay check cron scheduled for 10:00 AM daily');
}
