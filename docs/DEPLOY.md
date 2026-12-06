# Deploy Goal Jar from GitHub

Three pieces, all built from this repo. Once deployed, nothing runs on your laptop.

| Piece | Where | Why there |
|---|---|---|
| `apps/worker` (the agent) | **Railway** | Long-running loop that holds keys and runs every few seconds; Vercel can't do that |
| `apps/web` (the app) | **Vercel** | Next.js |
| `apps/site` (landing page) | **Vercel** | Static HTML |

Deploy in this order: the web app needs the worker's URL, and the landing page needs the web app's URL.

## 1. Worker on Railway

1. railway.com → **New Project → Deploy from GitHub repo** → pick this repo.
2. Service → **Settings**:
   - **Config file path:** `apps/worker/railway.json` (it builds `apps/worker/Dockerfile` from the repo root).
   - **Networking → Generate Domain**, port `8787`. You get `https://<name>.up.railway.app`.
3. Service → **Variables**: copy every line from your local `.env` except `STORE_PATH`
   (the image sets `/data/store.json`). Set `PUBLIC_URL` to the web app's URL after step 2
   (it goes into each goal's ENS `url` record).
4. Service → **Volumes → New Volume**, mount path `/data`. This keeps goals and the encrypted
   jar keys across redeploys. Without it, every redeploy forgets the jars.
5. Check: `https://<name>.up.railway.app/health` → `{"ok":true,"chain":"hedera","names":"ens"}`.

> To keep your current demo jars, copy `apps/worker/data/store.json` into the volume once
> (Railway CLI: `railway ssh`, then paste it to `/data/store.json`), and keep `JAR_KEY_SECRET`
> identical; it decrypts the jar keys.

## 2. Web app on Vercel

1. vercel.com → **Add New → Project** → import this repo.
2. **Root Directory:** `apps/web`. Vercel reads `apps/web/vercel.json` for install and build.
3. **Environment Variables:** `NEXT_PUBLIC_WORKER_URL = https://<name>.up.railway.app`
   (no trailing slash). It's baked in at build time, so redeploy after changing it.
4. Deploy, open the URL, create a jar.

## 3. Landing page on Vercel

1. Edit `apps/site/index.html`, line 8: set `<meta name="goaljar-app" content="https://<web-app-url>">`, commit and push.
2. vercel.com → **Add New → Project** → same repo, **Root Directory:** `apps/site`. No env vars.

## After deploying

- Update the README's proof section with the live URLs.
- Pushing to `main` redeploys all three.
- Testnet costs come from `HEDERA_ACCOUNT_ID`: about 10 HBAR per new jar plus small fees. Top up at portal.hedera.com.
