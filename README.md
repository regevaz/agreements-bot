# Agreements Bot 🤝

**Stop re-arguing decisions. Let Slack remember for you.**

A Slack bot that detects when your team makes a decision, remembers it verbatim, and resurfaces it when someone tries to re-open the debate.

[![Product Hunt](https://img.shields.io/badge/Product%20Hunt-Launch-orange)](https://www.producthunt.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## 🚀 Deployment Options

### Self-Hosted (Available Now)
Deploy your own instance in ~10 minutes. You control your data.

**One-click deploys:**

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/agreements-bot)

Or deploy manually to Railway, Render, Fly.io, or your own server.

### Hosted Version (Coming Soon) ☁️
One-click "Add to Slack" — no deployment needed. Join the waitlist: [agreements-bot.com](https://agreements-bot.com) *(coming soon)*

---

## ✨ Features

- **🔍 Smart Detection** — Recognizes when someone says "Let's agree to...", "We decided...", "Going forward..."
- **💾 Verbatim Storage** — Stores the exact message, no AI summarization or paraphrasing
- **🧠 Auto-Resurface** — When someone asks "Should we reconsider X?", the bot reminds them of the original decision
- **⏰ Decay Checks** — DMs agreement authors after 30 days to confirm decisions are still valid
- **🚫 Anti-Spam** — Rate limits prevent notification fatigue (max 2 prompts/channel/day)

## 🎬 How It Works

1. **Someone makes a decision in a thread:**
   > "Let's agree to always write tests before merging PRs"

2. **Bot detects it and asks:**
   > 👀 This sounds like something the team just agreed on.
   > Want me to remember it so we don't re-argue later?
   > `[✅ Remember]` `[🙈 Ignore]`

3. **Weeks later, someone questions it:**
   > "Should we reconsider the testing requirement?"

4. **Bot resurfaces the original decision:**
   > 🧠 We already agreed on this earlier:
   > > "Let's agree to always write tests before merging PRs"
   > 
   > Is this still true?
   > `[👍 Still true]` `[🔄 Needs update]`

---

## 🛠 Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Node.js + TypeScript |
| Framework | Express |
| Database | PostgreSQL + Prisma |
| Slack | Events API + Interactivity |
| Scheduler | node-cron |

---

## 📦 Self-Hosted Setup

### 1. Prerequisites

- Node.js >= 18
- PostgreSQL database
- ngrok (for local development)

### 2. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Click **Create New App** → **From scratch**
3. Name it "Agreements Bot" and select your workspace

#### Configure OAuth & Permissions

Go to **OAuth & Permissions** and add these **Bot Token Scopes**:
- `chat:write` - Post messages
- `channels:history` - Read public channel messages
- `groups:history` - Read private channel messages
- `im:history` - Read DM messages (for decay checks)
- `im:write` - Send DMs (for decay checks)
- `users:read` - Get user info

#### Enable Event Subscriptions

Go to **Event Subscriptions**:
1. Toggle **Enable Events** to On
2. Set **Request URL** to `https://your-ngrok-url.ngrok.io/slack/events`
3. Under **Subscribe to bot events**, add:
   - `message.channels`
   - `message.groups`
   - `message.im`

#### Enable Interactivity

Go to **Interactivity & Shortcuts**:
1. Toggle **Interactivity** to On
2. Set **Request URL** to `https://your-ngrok-url.ngrok.io/slack/interactivity`

#### Install the App

1. Go to **Install App**
2. Click **Install to Workspace**
3. Copy the **Bot User OAuth Token** (starts with `xoxb-`)

#### Get Signing Secret

1. Go to **Basic Information**
2. Under **App Credentials**, copy the **Signing Secret**

### 3. Clone and Configure

```bash
# Clone the repository
cd agreements-bot

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
```

Edit `.env` with your values:
```
SLACK_BOT_TOKEN=xoxb-your-bot-token
SLACK_SIGNING_SECRET=your-signing-secret
DATABASE_URL=postgresql://user:password@localhost:5432/agreements_bot
PORT=3000
BASE_URL=https://your-ngrok-url.ngrok.io
```

### 4. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate
```

### 5. Start ngrok

In a separate terminal:
```bash
ngrok http 3000
```

Copy the HTTPS URL (e.g., `https://abc123.ngrok.io`) and:
1. Update `BASE_URL` in `.env`
2. Update the Slack app's Event Subscriptions Request URL
3. Update the Slack app's Interactivity Request URL

### 6. Run the Bot

```bash
# Development mode (with hot reload)
npm run dev

# Production mode
npm run build
npm start
```

---

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `SLACK_BOT_TOKEN` | Bot User OAuth Token (xoxb-...) | Yes |
| `SLACK_SIGNING_SECRET` | Slack app signing secret | Yes |
| `SLACK_APP_ID` | Slack app ID | No |
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `PORT` | Server port (default: 3000) | No |
| `BASE_URL` | Public URL for Slack callbacks | Yes |

---

## Testing Each Phase

### Phase 0: Basic Server

1. Start the server: `npm run dev`
2. Test health endpoint:
   ```bash
   curl http://localhost:3000/health
   ```
   Expected response: `{"status":"ok","timestamp":"..."}`

### Phase 1: Slack Endpoints + Signature Verification

1. Start ngrok: `ngrok http 3000`
2. Copy the HTTPS URL and update your Slack app's Event Subscriptions Request URL to `https://your-url.ngrok.io/slack/events`
3. Slack will send a challenge request - if it shows "Verified ✓" your signature verification works
4. Update Interactivity Request URL to `https://your-url.ngrok.io/slack/interactivity`
5. Post a message in a channel where the bot is invited
6. Check server logs - you should see: `[events] Message received in C...: "your message..."`

### Phase 2: Database Setup

1. Ensure PostgreSQL is running
2. Create a database: `createdb agreements_bot`
3. Set `DATABASE_URL` in your `.env` file
4. Run migrations:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
5. Verify tables exist:
   ```bash
   psql agreements_bot -c "\dt"
   ```
   You should see: `agreements`, `thread_states`, `channel_rate_limits`, `resurface_cooldowns`

### Phase 3: Agreement Detection

1. Start the server: `npm run dev`
2. In Slack, start a thread in a channel where the bot is invited
3. Post a message with a commitment pattern, e.g.:
   - "Let's go with the blue design for the homepage"
   - "We'll ship this feature next week"
   - "Agreed, we should use PostgreSQL"
4. The bot should reply with:
   > 👀 This sounds like something the team just agreed on.
   > Want me to remember it so we don't re-argue later?
   > [✅ Remember] [🙈 Ignore]
5. Test suppression - these should NOT trigger detection:
   - "Maybe we should use PostgreSQL" (contains "maybe")
   - "Just an idea: let's try React" (contains "idea")
   - "Short msg" (less than 20 chars)
6. Test rate limits:
   - Same thread: Post another agreement message - should NOT prompt again
   - Third channel prompt today: Should be suppressed (max 2/day/channel)

### Phase 4: Remember/Ignore Flows

1. Trigger a detection prompt (see Phase 3)
2. Click **✅ Remember** - the bot should update the message to:
   > Got it. I'll remember this agreement 👌
   > > "{the original message text}"
3. Verify in database:
   ```bash
   psql agreements_bot -c "SELECT * FROM agreements ORDER BY created_at DESC LIMIT 1;"
   ```
4. Test **🙈 Ignore** button - should update message to:
   > No problem, I'll ignore this one.

### Phase 5: Re-arguing Resurfacing

1. First, create a remembered agreement about "PostgreSQL database" (see Phase 3-4)
2. Later (or in a different thread), post a message with re-open cues and matching keywords:
   - "Should we reconsider using PostgreSQL for the database?"
   - "Do we still want to use PostgreSQL?"
   - "What if we switched the database?"
3. The bot should reply with:
   > 🧠 We already agreed on this earlier:
   > > "{the original agreement text}"
   > Is this still true?
   > [👍 Still true] [🔄 Needs update]
4. Test cooldown: Post another similar message - should NOT resurface again within 24h
5. Test keyword overlap: Posting "Should we use MySQL?" should NOT trigger if your agreement was about PostgreSQL (different keywords)

### Phase 6: Reaction Handling + Update Flow

1. Trigger a resurfacing (see Phase 5)
2. Click **👍 Still true** - the message should update to:
   > 🧠 We already agreed on this earlier:
   > > "{agreement text}"
   >
   > ✅ Confirmed still true.
3. Trigger another resurfacing (in different channel or wait 24h)
4. Click **🔄 Needs update** - a modal should open with:
   - Current agreement text displayed
   - Text input for "What's changed?"
5. Enter new text and click **Update** - the message should update to:
   > Updated 👍
   > > "{new agreement text}"
6. Verify in database that the agreement text and keywords are updated

### Phase 7: Daily Decay DM Cron

The decay check runs automatically at 10:00 AM daily. For testing:

1. Create an agreement and manually set it to be older than 30 days:
   ```bash
   psql agreements_bot -c "UPDATE agreements SET created_at = NOW() - INTERVAL '31 days' WHERE id = 'your-agreement-id';"
   ```
2. Trigger the decay check manually:
   ```bash
   curl -X POST http://localhost:3000/jobs/decay-check
   ```
3. The bot should DM the agreement author with:
   > Quick check — is this still true?
   > > "{agreement text}"
   > [👍 Yes] [🔄 Update] [🗑 No longer relevant]
4. Test button responses:
   - **👍 Yes**: Message updates to confirm, agreement stays active
   - **🔄 Update**: Opens modal to update the agreement text
   - **🗑 No longer relevant**: Agreement is marked inactive

---

## TODOs (Out of Scope for v0)

- Multi-workspace OAuth flow
- Web dashboard/UI
- Settings page
- Embeddings/LLM-based detection
- Task management features
- Analytics beyond structured logs

### Phase 8: Logging + Metrics

All events are logged as JSON lines. Check your logs for events like:
```json
{"event":"detection_prompted","timestamp":"...","workspace_id":"...","channel_id":"...","thread_ts":"...","message_ts":"..."}
{"event":"agreement_remembered","timestamp":"...","workspace_id":"...","channel_id":"...","agreement_id":"..."}
{"event":"agreement_resurfaced","timestamp":"...","workspace_id":"...","channel_id":"...","agreement_id":"..."}
{"event":"resurfacing_reacted","timestamp":"...","workspace_id":"...","agreement_id":"...","reaction":"still_true"}
```

---

## Computing the Success Metric

**Re-arguing Interruption Rate** = (# resurfacing messages that get 👍 or 🔄 within 24h) / (# resurfacing messages sent)

### From Logs (grep + jq)

If your logs are in `app.log`:

```bash
# Count resurfacing events
RESURFACED=$(grep '"event":"agreement_resurfaced"' app.log | wc -l)

# Count reactions to resurfacing (👍 or 🔄 within 24h)
# Note: This simple count doesn't enforce 24h window
REACTED=$(grep '"event":"resurfacing_reacted"' app.log | wc -l)

# Calculate rate
echo "Re-arguing Interruption Rate: $REACTED / $RESURFACED"
```

### From Database (SQL)

For more accurate measurement with 24h window:

```sql
-- Create a view for the metric (optional)
WITH resurfacing_events AS (
  SELECT 
    rc.agreement_id,
    rc.resurfaced_at,
    rc.channel_id
  FROM resurface_cooldowns rc
),
reactions AS (
  -- This would require storing reaction events in DB
  -- For now, estimate from agreement.last_resurfaced_at updates
  SELECT 
    a.id as agreement_id,
    a.last_resurfaced_at
  FROM agreements a
  WHERE a.last_resurfaced_at IS NOT NULL
)
SELECT 
  COUNT(DISTINCT re.agreement_id) as total_resurfaced,
  COUNT(DISTINCT CASE 
    WHEN r.last_resurfaced_at IS NOT NULL 
    THEN re.agreement_id 
  END) as reacted,
  ROUND(
    COUNT(DISTINCT CASE WHEN r.last_resurfaced_at IS NOT NULL THEN re.agreement_id END)::decimal /
    NULLIF(COUNT(DISTINCT re.agreement_id), 0) * 100, 2
  ) as interruption_rate_percent
FROM resurfacing_events re
LEFT JOIN reactions r ON re.agreement_id = r.agreement_id;
```

### Simple Count Query

```sql
-- Quick stats
SELECT 
  (SELECT COUNT(*) FROM agreements) as total_agreements,
  (SELECT COUNT(*) FROM agreements WHERE active = true) as active_agreements,
  (SELECT COUNT(*) FROM resurface_cooldowns) as total_resurfacings,
  (SELECT COUNT(*) FROM agreements WHERE last_resurfaced_at IS NOT NULL) as agreements_with_reactions;
```

---

## TODOs (Out of Scope for v0)

- Multi-workspace OAuth flow
- Web dashboard/UI
- Settings page
- Embeddings/LLM-based detection
- Task management features
- Analytics beyond structured logs
- Store reaction events in DB for more accurate metric computation
