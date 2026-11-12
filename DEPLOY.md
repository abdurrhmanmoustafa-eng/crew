# Running Crew in the cloud

Crew runs as one Docker container (server + web app + Chromium for the Bots' browsers) behind
Caddy, which handles HTTPS automatically. One server is enough for a beta and early customers.

In the cloud, Crew pays for AI with your own keys, and each user's plan has a monthly AI
allowance. Customers never see or enter API keys.

## What you need

- A server: Ubuntu 24.04, **4 GB RAM** (8 GB if many Bots will browse at once), 2+ CPUs.
  Hetzner (CPX21 / CX32) or DigitalOcean (4 GB droplet) work well. Roughly $10–25/month.
- A domain or subdomain, e.g. `app.yourcrew.com` (~$10–15/year).
- Your keys: Anthropic (required), and optionally Gemini, xAI and Composio.

## 1. Point the domain at the server

At your domain registrar, add an **A record**: `app` → your server's IP address.

## 2. Install Docker on the server

```bash
ssh root@YOUR_SERVER_IP
curl -fsSL https://get.docker.com | sh
```

## 3. Get the code onto the server

The repository is private, so give the server read access with a deploy key:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/crew_deploy -N ""
cat ~/.ssh/crew_deploy.pub
```

Add that public key in GitHub → the repository → Settings → Deploy keys (read-only). Then:

```bash
GIT_SSH_COMMAND="ssh -i ~/.ssh/crew_deploy" git clone git@github.com:abdurrhmanmoustafa-eng/crew.git
cd crew/deploy
```

## 4. Configure

```bash
cp .env.example .env
nano .env
```

Fill in `CREW_DOMAIN`, `ANTHROPIC_API_KEY`, `ADMIN_EMAILS` (your email) and, for a private beta,
`SIGNUP_CODE`. Plan allowances are in `CREW_PLAN_LIMITS` (USD of AI cost per month).

## 5. Start it

```bash
docker compose up -d --build
docker compose logs -f crew
```

Open `https://app.yourcrew.com`, create your account (with the invite code if you set one), and
you're live. The first build takes a few minutes.

## Plans

New users start on `CREW_DEFAULT_PLAN`. Until payments are added, an admin (an email in
`ADMIN_EMAILS`) can change someone's plan while signed in:

```bash
curl -X POST https://app.yourcrew.com/api/admin/plan \
  -H 'Content-Type: application/json' -b 'crew_session=YOUR_SESSION' \
  -d '{"email":"customer@example.com","plan":"pro"}'
```

Each user sees their plan and this month's usage under Settings → Account.

## Updating

```bash
cd crew && GIT_SSH_COMMAND="ssh -i ~/.ssh/crew_deploy" git pull
cd deploy && docker compose up -d --build
```

## Backups

Crew saves a copy of its database every day inside the data volume (`/data/backups`, last 14
days). Also copy them **off the server** so a lost disk doesn't lose everything, for example to
your computer:

```bash
scp -r root@YOUR_SERVER_IP:/var/lib/docker/volumes/deploy_crew-data/_data/backups ./crew-backups
```

(Or sync them to Cloudflare R2 / S3 with `rclone` on a daily cron.)

## Notes

- **Bots' browsers** run headless Chromium inside the container. `CREW_MAX_BROWSERS` caps how many
  are open at once; each uses ~150–300 MB.
- **Shell** is turned off in the cloud, so Bots can't run commands on your server.
- **Keys screen** is hidden in the cloud; keys come from `.env`.
- **Sign-in** is email + password (scrypt-hashed, rate-limited). Google sign-in also appears when
  `COMPOSIO_API_KEY` is set.
