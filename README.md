# Sir Ghurlei Shesh! — Classroom Stealth 3D

A browser based classroom stealth game built with React, TypeScript, Three.js, and Vite. Complete six subjects by copying answers while avoiding the teacher, then escape the classroom.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:3000`).

## Production build

```bash
npm run build
npm run preview
```

Vite writes the deployable site to `dist/`.

## Deploy to Vercel

1. Import this GitHub repository in Vercel.
2. Keep the detected Vite settings, or set Build Command to `npm run build` and Output Directory to `dist`.
3. Deploy. Core gameplay works without configuration; leaderboard, feedback, daily metrics, and the admin console use optional server-only Supabase/Vercel environment variables.

The included `vercel.json` routes app paths back to `index.html` for client-side hosting.

## Play offline

The production build includes a service worker and web app manifest. Open the game once while connected and keep the page open until **Offline play is ready on this device** appears. After that, the game can be opened and played offline on supported desktop and mobile browsers. For a phone home-screen shortcut, use the browser's **Add to Home Screen** option. Offline saves remain on that device in its browser storage. The global leaderboard needs an internet connection.

## Search and social previews

The production build generates `robots.txt` and `sitemap.xml`, injects the production canonical URL, and includes Open Graph/Twitter metadata plus VideoGame structured data. Vercel's production domain is detected automatically. If you connect a custom domain, set `VITE_SITE_URL` to that HTTPS URL in Vercel's Production environment so canonical links and the sitemap use it.

## Notes

- Progress and settings are saved in the browser's local storage.
- The classroom scene and sound effects are generated in the browser; the project has no external asset folder.
- `npm test` runs the game-logic unit tests; `npm run lint` runs TypeScript checking.
# Private Admin Console

The game admin console is served at `/admin`. Before it can be used in production:

1. In the Supabase SQL editor, run `supabase/leaderboard.sql` (if not already applied), then run `supabase/admin_console.sql`.
2. In Vercel Project Settings → Environment Variables, add `ADMIN_PASSWORD` (unique, at least 16 characters) and `ADMIN_SESSION_SECRET` (cryptographically random, at least 32 characters). Keep both server-only; do not prefix them with `VITE_`.
3. Ensure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are present as server-only Vercel variables, then redeploy.
4. Open `https://sirghurleishesh.vercel.app/admin` and sign in with the configured password.
