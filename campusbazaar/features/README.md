# My features (added on top of the group project)

Everything I wrote lives in this `features/` folder. Your groupmates' code was **not changed**.

## What I touched outside this folder (only 4 things)

| File | What changed |
|---|---|
| `server.js` | **One block added** (3 lines) right after `app.use(express.static(...))`: `require("./features")(app);` |
| `prisma/schema.prisma` | New models **appended at the bottom**. Nothing above was edited. |
| `prisma/migrations/20261216100000_add_my_features/` | New folder: SQL that creates my tables. |
| `.env.example` | Extra lines appended (email, optional domain, price-drop timer). |
| `public/verify-email.html` | New page for typing the 5-digit code. |

## How it is connected (the question "where is it imported?")

`server.js` runs this line once:

```js
require("./features")(app);
```

`require("./features")` loads `features/index.js`. That file exports a function (`mountMyFeatures`). Calling it with `app` attaches all my routes to the same Express app, exactly like their `app.use("/api/fairs", ...)` lines.

The line is **above** their routes on purpose: Express runs routes in order, so my `/api/register` and my `/api/login` check run first. If you move it to the bottom, the 5-digit verification stops working.

## Folder map (3 layers in every feature)

```
features/
  index.js                 <- mounts everything
  shared/                  <- small helpers (email, notify, login checks, codes)
  auth-verification/       <- register + 5-digit code
  notifications/           <- in-app notifications API
  book-price-drops/        <- Feature 1 (gaps only)
  group-orders/            <- Feature 2
  stall-preorder/          <- Feature 3
  pickup-orders/           <- Feature 4 (gaps only)
```

Each feature: `*.routes.js` (URLs) -> `*.controller.js` (reads the request, sends the answer) -> `*.service.js` (the rules) -> `*.repository.js` (the only file that talks to the database).

## What already existed vs. what I added

| Your feature | Already built by groupmates | Added by me |
|---|---|---|
| 1. Course-linked books | Listing, suggested price from admin factors, weekly drop, floor, price history | Hourly timer so prices drop even if nobody opens the listing; **seller notified for each change** (in-app + email) |
| 2. Group & bulk orders | nothing | Everything: groups, minimum meals, admin discount tiers, seller accept/decline, one shared code |
| 3. Stall menu & pre-order | Stall creation, sales, leaderboard | Menu, quantities, pre-order, pickup code, rep verification (writes `StallSale` so their leaderboard counts it) |
| 4. Pickup verification | Single-order verify, no-show, consume-within notice | Time-sorted **today's orders** (single + bulk), verify/no-show for **bulk** orders |
| Registration check | Registration without verification | 5-digit email code (15 min, 5 tries, resend with 60 s wait) |

## The pages (frontend)

All pages are in `public/my-features/`. They reuse your groupmates' `styles.css`, top bar, panels, cards and badges, so they look the same. Their own files in `public/` were not touched. Open **`/my-features`** for a hub with a card for every page.

| URL | Who | What it does |
|---|---|---|
| `/my-features` | everyone | Hub linking all pages |
| `/groups` | student / club leader | Create group, add members, place bulk order, see order + shared code |
| `/seller/bulk-orders` | seller | Accept or decline group orders |
| `/admin/bulk-rules` | admin | Minimum meals and discount tiers |
| `/stalls` | student | Pick a club stall, reserve items, see pickup code, cancel |
| `/stall/manage` | club rep (or admin) | Menu, quantities, open/close pre-orders, verify pickup code |
| `/seller/today` | seller | Today's orders sorted by time, verify code, no-show, consume-within notice |
| `/notifications` | everyone | Inbox (price drops, bulk order updates); admin button "Run price drops now" |
| `/verify-email.html` | new users | Enter the 5-digit code |

Each page has 3 files: `x.html` (layout), `common.js` (shared helpers), and one `x.js` with that page's code. The URLs above (like `/groups`) are connected to the html files in `features/index.js`.

Feature 1 (books) already has pages from your groupmates (`/seller/books`, `/books`). Price-drop notices show on `/notifications`.

## Demo script (about 5 minutes)

1. Admin (`admin@campusbazaar.test` / `admin123`): `/admin/bulk-rules` -> minimum 20, tiers 20 = 5%, 50 = 10%.
2. Seller: `/seller/dashboard` -> post a food listing with a pickup window in the future.
3. Student A: `/groups` -> create group, add student B by email, place a bulk order of 20+.
4. Seller: `/seller/bulk-orders` -> Accept. Students A and B now see the same handover code.
5. Seller: `/seller/today` -> type the code -> Completed.
6. Club rep: register a stall at `/fairs/leaderboard`, then `/stall/manage` -> add items.
7. Student: `/stalls` -> reserve -> pickup code. Rep: verify the code on `/stall/manage`.
8. Admin: `/notifications` -> "Run price drops now" (needs a book older than a week; see below).

## Run it

```bash
cd campusbazaar
npm install
# .env needs DATABASE_URL and SESSION_SECRET (see .env.example)
npx prisma migrate deploy      # creates my tables
npx prisma generate
npm run db:seed
npm run dev
```

With `EMAIL_PROVIDER="console"` the 5-digit code is printed in the terminal.

## Registration flow

1. Register on `login.html` as before. Their page shows a message (we cannot log in yet): "Account created! We emailed a 5-digit code...".
2. Open `/verify-email.html?email=you@x.com`, type the code.
3. Log in. Admin and older accounts have no verification row, so they are treated as verified.

*(Optional, for your groupmate: in `public/login.js` after a failed register you could redirect to `/verify-email.html`. I did not touch it.)*

## Endpoints (all JSON, `/api/...`)

Feature 1: `POST /admin/run-price-drops` (admin, run now) | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`

Feature 2:
- Admin: `GET /bulk-rules`, `PUT /admin/bulk-rules` `{minMeals, tiers:[{minQuantity, discountPercent}]}`
- Groups: `POST /groups` `{name, type: HALL|CLUB|STUDY_GROUP}`, `GET /groups`, `GET /groups/:id`, `POST /groups/:id/members` `{email}`, `DELETE /groups/:id/members/:userId`
- Orders: `POST /groups/:id/bulk-orders` `{foodListingId, quantity}`, `GET /groups/:id/bulk-orders`, `GET /my-bulk-orders`, `PATCH /bulk-orders/:id/cancel`
- Seller: `GET /seller/bulk-orders?status=PENDING`, `PATCH /seller/bulk-orders/:id/accept`, `PATCH /seller/bulk-orders/:id/decline` `{reason}`

Feature 3:
- Student: `GET /stalls`, `GET /stalls/:stallId/menu`, `POST /stalls/:stallId/pre-orders` `{items:[{menuItemId, quantity}]}`, `GET /my-pre-orders`, `PATCH /pre-orders/:id/cancel`
- Rep/admin: `GET /my-stalls`, `GET|POST /stalls/:stallId/menu(/manage)`, `PATCH|DELETE /stalls/:stallId/menu/:itemId`, `PUT /stalls/:stallId/preorder-settings` `{isOpen, closesAt}`, `GET /stalls/:stallId/pre-orders`, `POST /stalls/:stallId/pre-orders/verify` `{code}`

Feature 4: `GET /seller/todays-orders` | `PATCH /seller/bulk-orders/:id/verify` `{code}` | `PATCH /seller/bulk-orders/:id/no-show` (single orders keep using `/seller/orders/:id/verify` and `/no-show`)

## Showing the price drop in a demo

A new book listing drops after 7 days. For a quick demo, edit one listing's `nextPriceDropAt` to a past date in Prisma Studio (`npm run db:studio`, table `BookListing`), then press "Run price drops now" on `/notifications`. The seller gets a notification for each change.

## Good to know

- "Approved club" = a `FairStall` with status `ACTIVE`. The rep is the stall's `repId`.
- A bulk order takes stock **when the seller accepts** (not when placed), so the seller's capacity decides.
- A no-show never returns stock. The group leader gets the missed pickup.
- My tables store plain ids and have no database links to your groupmates' tables, so their models stay untouched. My code checks that users and stalls exist.
