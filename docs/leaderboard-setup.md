# Global leaderboard setup

The game includes a Vercel API endpoint and Supabase SQL schema for a public top-score board. Each run is submitted automatically after a subject is cleared or the run ends; all six subjects do not need to be cleared. Entries use a stable anonymous browser alias, run score, and furthest subject reached. No account or contact details are collected. The alias keeps that browser's best score.

## Turn it on

1. Create a Supabase project in your own account.
2. Open Supabase **SQL Editor** and run [`../supabase/leaderboard.sql`](../supabase/leaderboard.sql). If the leaderboard is already installed, run the updated file again once to allow partial-run scores.
3. In Vercel project settings, add these Production environment variables from the Supabase project's API settings:
   - `SUPABASE_URL` — the project URL.
   - `SUPABASE_SERVICE_ROLE_KEY` — the server-side service role key. Keep this key in Vercel's environment settings; never put it in the browser or commit it to GitHub.
4. Redeploy the Vercel project.

The public web app only talks to `/api/leaderboard`; the service-role key is read on the server. Until the project and variables are configured, the leaderboard shows an unavailable message and the rest of the game works normally.

Scores are accepted from the client after a run ends and basic range checks. “Subjects reached” records the furthest paper reached in that run, including the paper where the player was caught. This is suitable for a casual friends leaderboard, not a tamper-proof competition: a determined player can alter browser code and submit a made-up score. Strong verification would require sending replayable game actions and validating them server-side.

## Player feedback

The same SQL file also creates a private `player_feedback` table for the optional in-game feedback form. If the leaderboard schema was already installed before this table was added, run the updated `supabase/leaderboard.sql` once in Supabase SQL Editor. Feedback stores only the selected category, message (5–500 characters), and submission time. The game does not request a name or contact details. The form is disabled gracefully until the same Vercel Supabase environment variables are available.
