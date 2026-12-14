# FountHW — Web

Web version of FountHW, a classroom homework manager built with React + Vite + Firebase.

## What it includes

- Student, teacher, parent and admin flows
- Class PIN join, homework, announcements, grades, groups
- Password reset and parent PIN linking
- Responsive "Ink & Paper" light/dark UI
- GitHub Pages deployment workflow

## Run locally

```bash
npm install
npm run dev
```

Create a local `.env` (do not commit it):

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_ADMIN_EMAIL=you@example.com
```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Production build (`dist/`) |
| `npm run preview` | Preview production build |
| `npm run test:app` | App-state tests |
| `npm run test:rules` | Firestore rules tests (needs Firebase CLI) |

## Release / deploy

The GitHub Actions workflow builds the site, deploys to GitHub Pages on `main`, and uploads `founthw-web.zip` as a release asset when you push a `v*` tag.

Required repository secrets: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_ADMIN_EMAIL`.
