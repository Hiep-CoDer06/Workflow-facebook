# Deploy WangHie to Vercel

## 1. Pre-deployment requirements

- Use a managed PostgreSQL database. Vercel function storage is temporary and cannot safely store accounts, drafts or scheduled posts.
- Run the database migration successfully before enabling Production automation.
- Use Node.js 20.x in Vercel Project Settings.
- Never commit `.env.local`, `data.db`, Facebook tokens, OAuth secrets or database URLs.

Run the local safety check before pushing:

```powershell
npm run deploy:check
npm run verify
npm run build
```

## 2. Vercel Environment Variables

Add these in **Vercel → Project → Settings → Environment Variables** for the Production environment:

| Variable | Purpose |
| --- | --- |
| `DATABASE_PROVIDER=postgres` | Forces the durable PostgreSQL adapter. |
| `DATABASE_URL` | Managed PostgreSQL connection string. |
| `AUTH_SECRET` | At least 32 random characters; signs HTTP-only sessions. |
| `CONNECTION_ENCRYPTION_KEY` | At least 32 distinct random characters; encrypts saved connections. |
| `CRON_SECRET` | At least 24 random characters; authenticates scheduler requests. |
| `NEXT_PUBLIC_BASE_URL` | Final HTTPS Vercel domain, for example `https://your-app.vercel.app`. |
| `FB_APP_ID`, `FB_APP_SECRET` | Meta app credentials. |
| `FB_REDIRECT_URI` | `https://YOUR_DOMAIN/api/facebook/oauth/callback`. |
| `GOOGLE_REDIRECT_URI` | `https://YOUR_DOMAIN/api/google/oauth/callback`. |

Add Google credentials for Sheets/Drive Auto Campaign, and OpenAI or Gemini credentials for AI functions. Set `WORKSPACE_OWNER_EMAIL` to the email that should have platform-admin access.

After Vercel gives you the real domain, update `NEXT_PUBLIC_BASE_URL`, both redirect URIs, and the matching authorized redirect URIs in Meta and Google Cloud Console. Redeploy after changing environment variables.

## 3. Cron on the Vercel Hobby plan

`vercel.json` deliberately contains one native Vercel cron at `0 0 * * *`, which is valid for Hobby deployments. To process scheduled work near real time, create these external jobs in cron-job.org after the production domain is live:

1. Every minute: `GET https://YOUR_DOMAIN/api/cron/publish`
2. Every five minutes: `GET https://YOUR_DOMAIN/api/cron/automation`

For both jobs configure this HTTP header (do not put the secret in the URL):

```text
Authorization: Bearer YOUR_CRON_SECRET
```

The endpoints validate this header, atomically claim jobs, retry failures and deduplicate completed publishes.

## 4. PostgreSQL migration

The migration tooling is in `scripts/postgres-schema.sql` and `scripts/migrate-sqlite-to-postgres.mjs`. Back up the local SQLite database first, then run:

```powershell
$env:DATABASE_URL = "postgresql://..."
npm run db:migrate
```

The migration uses a PostgreSQL transaction, preserves IDs and workspace ownership, resets sequences and prints row counts. It does not replace target data unless the explicit disposable-target guard is supplied. Never use `--replace` against production.

## 5. Production smoke test

1. Register or sign in with the owner account and open `/api/health`.
2. Connect Facebook in the production domain and confirm the selected Page.
3. Run a single `approve_first` Auto Campaign row before enabling full automation.
4. Create one future scheduled post and call the publish cron using the protected header.
5. Confirm the post status, audit record and notification before importing real campaigns.
