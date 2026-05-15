# Hytrix CRM

Real-time Lead Management CRM — built with React + Vite, backed by Supabase Auth, data stored in `localStorage`.

## Deploy to Vercel (3 steps)

### Option A — Vercel CLI
```bash
npm install -g vercel
cd hytrix-crm
vercel
```

### Option B — GitHub + Vercel Dashboard
1. Push this folder to a GitHub repo
2. Go to [vercel.com](https://vercel.com) → **New Project** → import your repo
3. Vercel auto-detects Vite — just click **Deploy**

No environment variables needed. Everything works out of the box.

## Local Development
```bash
npm install
npm run dev        # http://localhost:5173
```

## Build
```bash
npm run build      # outputs to /dist
```

## Tech Stack
- **React 18** + **Vite 5**
- **Supabase Auth** (OTP email verification + password login)
- **localStorage** for lead & user data persistence
- Pure inline CSS (no Tailwind / CSS modules)

## Notes
- Each user's leads are stored in their own `localStorage` key
- The Supabase project URL & anon key are already embedded in `src/App.jsx`
- To use a different Supabase project, update `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `src/App.jsx`
