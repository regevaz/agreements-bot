import 'dotenv/config';
import express from 'express';
import {
  verifySlackSignature,
  captureRawBody,
  handleSlackEvents,
  handleSlackInteractivity,
} from './slack';
import { startDecayCheckCron, runDecayCheck } from './jobs/decayCheck';

const app = express();
const PORT = process.env.PORT || 3000;

// Parse JSON with raw body capture for signature verification
app.use(express.json({ verify: captureRawBody }));
app.use(express.urlencoded({ extended: true, verify: captureRawBody }));

// Health check endpoint (no auth required)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Manual trigger for decay check (for testing)
app.post('/jobs/decay-check', async (_req, res) => {
  console.log('[server] Manual decay check triggered');
  await runDecayCheck();
  res.json({ status: 'ok', message: 'Decay check completed' });
});

// Slack Events API endpoint
app.post('/slack/events', verifySlackSignature, handleSlackEvents);

// Slack Interactivity endpoint (buttons, modals)
app.post('/slack/interactivity', verifySlackSignature, handleSlackInteractivity);

// Start the server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Slack events: POST /slack/events`);
  console.log(`Slack interactivity: POST /slack/interactivity`);
  console.log(`Manual decay check: POST /jobs/decay-check`);

  // Start the daily cron job
  startDecayCheckCron();
});
