# Daily Learning Feature - Vercel Deployment

Since you have **Vercel** and **Supabase** connected, deploy to Vercel instead of running locally.

## Step 1: Ensure Supabase is Configured
The app already has RLS policies enabled for `daily_learning_records` table. Make sure your Supabase project has:
- Authentication enabled (email sign-in)
- The teacher user created manually (as per `001_init.sql`)
- `daily_learning_records` table accessible to authenticated users

## Step 2: Add Environment Variables in Vercel
Go to your Vercel dashboard > Project Settings > Environment Variables and add:

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<your-project>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `<your-anon-key>` |
| `SUPABASE_SERVICE_ROLE_KEY` | `<your-service-role-key>` (server-only, never prefix with NEXT_PUBLIC_) |

## Step 3: Deploy to Vercel
```bash
# From the project root
cd /sessions/pensive-inspiring-lovelacedeec2b/mnt/try\ chin\ in\ free

# Deploy via Vercel CLI
vercel --prod
```

Or connect your GitHub repository to Vercel:
1. Push code to GitHub
2. Import the repository in Vercel dashboard
3. Set environment variables in Vercel settings
4. Deploy

## Step 4: Access the feature
After deployment, your Daily Learning Entry will be available at:
```
https://<your-vercel-url>.vercel.app/daily-learning
```

## Why This Works
- **Next.js on Vercel** - Automatic deploys from GitHub
- **Supabase** - Database, authentication, and RLS policies already configured
- **The code** - `app/(app)/daily-learning/page.jsx` is fully client-compatible with Vercel
- **No local server needed** - Vercel handles hosting, Supabase handles data

## Deployment Checklist
- [ ] Push code to GitHub (or ensure current state is deployed)
- [ ] Set Supabase env vars in Vercel
- [ ] Deploy via Vercel
- [ ] Test `https://your-url.vercel.app/daily-learning`
- [ ] Add a class, student, enter learning plan, save, refresh → record persists

The implementation is Vercel-ready. All that's needed is the deploy!