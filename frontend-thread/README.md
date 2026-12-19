# Bloomwell Home Care Uganda - Thread frontend

This is the public website (bhcug.com). It replaced `frontend/` as the live site and runs beside it in the repo until `frontend/` can be removed (see the docs link below). Both frontends use the same backend API. The existing frontend, backend, admin, nurse app, database and agreement workflows are not replaced by this project.

The consolidated T1-T14 source implementation is present. The browser/build release gates have not been signed off in this environment because npm dependency installation could not complete; see [`../docs/FRONTEND_THREAD.md`](../docs/FRONTEND_THREAD.md) for current status and known gaps.

## Requirements and local setup

Use Node.js `22.22.2` or newer and npm. The minimum is pinned in `package.json` and CI.

```sh
cp .env.example .env.local
npm ci
npm run dev
```

Thread runs at `http://localhost:5174`. The existing frontend runs at `http://localhost:5173`.

## Important deployment note

The normal Thread build is indexable by default. For a separate review/comparison deployment, set `VITE_NOINDEX=true` and use `vercel.review.json` to add `X-Robots-Tag: noindex, nofollow`. Do not use the review configuration for production. Follow [`../docs/FRONTEND_THREAD.md`](../docs/FRONTEND_THREAD.md) for setup, checks and what still depends on `frontend/`.
