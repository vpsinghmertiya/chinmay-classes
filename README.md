# CHINMAY CLASSES — Teacher Learning Manager

## Setup
1. Create a free project at supabase.com.
2. SQL Editor → paste and run `supabase/migrations/001_init.sql`.
3. Authentication → Providers → Email: turn OFF "Allow new users to sign up".
4. Authentication → Users → "Add user" → create your teacher email + password (tick auto-confirm).
5. Project Settings → API: copy the Project URL and anon key.
6. Locally: `cp .env.example .env.local`, fill in URL and anon key, then `npm install` and `npm run dev`.
7. Open http://localhost:3000, sign in.

## Deploy (Vercel)
Push to GitHub → import in Vercel → add the same environment variables → Deploy.

## Environment variables
- NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: safe for browser (protected by RLS).
- SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY: server-only, needed from Phase 3/4. Never prefix with NEXT_PUBLIC_.
