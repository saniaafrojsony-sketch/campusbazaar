# CampusBazaar

This repo has **two separate apps**. Use the real app in `campusbazaar/` for
actual features. The `client/` + `server/` pair is only a visual prototype.

## 1. Real app: `campusbazaar/` (use this one)

Express + Prisma + PostgreSQL + plain HTML/CSS/JS. Port **3000**.

```bash
cd campusbazaar
npm install
# create campusbazaar/.env from campusbazaar/.env.example and set:
#   DATABASE_URL="postgresql://..."
#   SESSION_SECRET="any long random text"
npm run db:migrate
npm run db:seed        # optional, creates the admin account
npm run dev
```

| Page | URL |
| --- | --- |
| Home | http://localhost:3000 |
| Portal | http://localhost:3000/portal |
| Books | http://localhost:3000/books |
| Seller food dashboard | http://localhost:3000/seller/dashboard |
| Seller book listings | http://localhost:3000/seller/books |
| Admin settings | http://localhost:3000/admin/settings |
| Club fair leaderboard | http://localhost:3000/fairs/leaderboard |
| Reports & disputes | http://localhost:3000/disputes |
| API health | http://localhost:3000/api/health |

Seeded admin account:

```text
admin@campusbazaar.test / admin123
```

Run the feature checker while the app is running:

```bash
cd campusbazaar
npm run check:faria
```

`campusbazaar/.env` and `node_modules/` are gitignored, so a fresh clone must
create the `.env` file and run `npm install` before it can start.

## 2. UI prototype: `client/` + `server/` (visual shell only)

React + Vite + Tailwind frontend with a small Express mock API. It has no
database and no real accounts; the feature cards only preview future modules.

```bash
npm run setup
npm run dev
```

| Page | URL |
| --- | --- |
| Prototype frontend | http://localhost:5173 |
| Prototype portal | http://localhost:5173/portal |
| Mock API health | http://localhost:5000/api/health |

The Vite dev server proxies `/api` requests to `http://localhost:5000`.

## Structure

```text
campusbazaar/   Real Express app with database, auth, food, books, fairs, disputes
client/         React prototype frontend (visual only)
server/         Express mock API for the prototype
```
