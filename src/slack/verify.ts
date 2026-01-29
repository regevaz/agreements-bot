import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

const SIGNING_SECRET = process.env.SLACK_SIGNING_SECRET || '';

/**
 * Middleware to verify Slack request signatures.
 * See: https://api.slack.com/authentication/verifying-requests-from-slack
 */
export function verifySlackSignature(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const timestamp = req.headers['x-slack-request-timestamp'] as string;
  const signature = req.headers['x-slack-signature'] as string;
  const body = (req as Request & { rawBody?: string }).rawBody;

  console.log('[verify] Incoming request:', {
    hasTimestamp: !!timestamp,
    hasSignature: !!signature,
    hasBody: !!body,
    bodyLength: body?.length,
    signingSecretLength: SIGNING_SECRET.length,
  });

  if (!timestamp || !signature || !body) {
    console.log('[verify] Missing headers/body:', { timestamp, signature, bodyLength: body?.length });
    res.status(400).json({ error: 'Missing required headers or body' });
    return;
  }

  // Protect against replay attacks (5 minutes)
  const currentTime = Math.floor(Date.now() / 1000);
  if (Math.abs(currentTime - parseInt(timestamp, 10)) > 300) {
    res.status(400).json({ error: 'Request timestamp too old' });
    return;
  }

  const sigBaseString = `v0:${timestamp}:${body}`;
  const hmac = crypto.createHmac('sha256', SIGNING_SECRET);
  hmac.update(sigBaseString);
  const computedSignature = `v0=${hmac.digest('hex')}`;

  const signaturesMatch = signature.length === computedSignature.length &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computedSignature));

  if (!signaturesMatch) {
    console.log('[verify] Signature mismatch:', {
      received: signature.substring(0, 20) + '...',
      computed: computedSignature.substring(0, 20) + '...',
    });
    res.status(400).json({ error: 'Invalid signature' });
    return;
  }

  console.log('[verify] Signature valid');
  next();
}

/**
 * Middleware to capture raw body for signature verification
 */
export function captureRawBody(
  req: Request,
  _res: Response,
  buf: Buffer
): void {
  (req as Request & { rawBody?: string }).rawBody = buf.toString();
}
