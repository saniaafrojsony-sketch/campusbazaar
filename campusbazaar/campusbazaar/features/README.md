# My 4 features (backend)

Everything for my part lives in this `features/` folder, so it does not mix with
my teammates' code.

```
campusbazaar/
├── server.js                      <- ONLY 2 lines added at the bottom (the mount)
├── prisma/
│   ├── schema.prisma              <- new models APPENDED at the very end
│   └── migrations/20261216100000_add_course_group_stall_pickup_features/
└── features/
    ├── index.js                   <- connects the 4 features to the server
    ├── shared/helpers.js          <- login checks, 6-digit codes, notifications
    ├── course-items/              <- FEATURE 1
    │   ├── routes.js                 (the URLs)
    │   ├── priceDropJob.js           (weekly drops + seller notifications)
    │   └── priceLogic.js             (the maths)
    ├── group-orders/              <- FEATURE 2
    │   ├── routes.js
    │   └── discount.js               (tier / discount maths)
    ├── stall-preorders/           <- FEATURE 3
    │   └── routes.js
    ├── pickup-orders/             <- FEATURE 4
    │   ├── routes.js
    │   └── pickupLogic.js            ("today" and "consume within")
    └── tests/logic.test.js        <- run: node features/tests/logic.test.js
```

**How to read a feature:** open its `routes.js`. Each URL has a comment above it
saying what it does. The maths is in the small `...Logic.js` / `discount.js`
file next to it, with no database, so it is easy to follow.

## Set up (after pulling)

Run these in the `campusbazaar` folder:

```
npm install
npx prisma migrate dev     # creates my new tables (one new migration)
npx prisma generate
npm run dev
```

Optional in `.env`: `PRICE_DROP_CHECK_MINUTES=30` (how often the background price
drop runs; `0` turns it off). The default is 30.

## Login roles used

The project has `STUDENT`, `SELLER` and `ADMIN`. There is no separate "club
representative" role, so a **stall's representative is the user whose id is the
stall's `repId`** (set when the stall is created with `POST /api/fairs/stalls`).

---

## Feature 1: Course-linked items and books  `/api/course-items`

Posting a listing already works (`POST /api/seller/books`: title, photo, course
code, condition, original/asking price, suggested price from the admin's
condition factors). This adds what was missing:

| URL | Who | What it does |
|---|---|---|
| `GET /suggested-price?originalPrice=1000&condition=GOOD` | anyone | Shows original x condition factor (e.g. 1000 x 0.6 = 600) before posting |
| `GET /course/CSE471?condition=GOOD` | anyone | All open listings of a course, cheapest first |
| `GET /:id` | anyone | One listing + its full price history |
| `GET /my/price-notifications` | logged in | The price-change messages sent to me |
| `POST /run-price-drops` | admin | Runs the weekly drop right now |

**Weekly drops:** before, a price only dropped if someone opened the books page.
Now a background job (every 30 min) drops every due listing by the admin's
percentage, never below the seller's floor, and saves each step in the price
history. **Every change sends the seller a notice**, once only (even for drops
made by the old `server.js` code).

## Feature 2: Group and bulk orders  `/api/group-orders`

1. Student (organizer) sends a request: `POST /`
   ```json
   { "foodListingId": 3, "quantity": 25, "groupName": "CSE Club",
     "groupType": "CLUB", "memberEmails": ["a@x.com", "b@x.com"], "note": "Iftar" }
   ```
   Needs at least the admin's minimum (default **20** meals). The discount tier is
   worked out and **saved with the order**, so later admin changes never alter it.
2. Seller answers: `PATCH /:id/accept` (reserves the stock, creates the code) or
   `PATCH /:id/decline` with `{ "reason": "..." }`.
3. **Every member** sees the confirmed order and the **one** handover code:
   `GET /my`. The seller never sees the code (they type what the group shows).

| URL | Who |
|---|---|
| `GET /settings` | anyone: minimum meals + tiers |
| `PUT /admin/settings` | admin: `{ "minMeals": 20, "tiers": [{ "minQuantity": 20, "discountPercent": 5 }, { "minQuantity": 50, "discountPercent": 10 }] }` |
| `GET /preview?foodListingId=3&quantity=25` | anyone: price + discount before ordering |
| `POST /` | student: place request |
| `GET /my` | member: my group orders (+ code once confirmed) |
| `GET /seller?status=PENDING` | seller: bulk requests |
| `PATCH /:id/accept`, `PATCH /:id/decline` | seller |
| `PATCH /:id/cancel` | organizer (before pickup starts; stock goes back) |
| `POST /:id/members`, `DELETE /:id/members/:userId` | organizer |
| `GET /:id` | member / seller / admin |

Default tiers (until the admin saves): 20+ = 5%, 50+ = 10%, 100+ = 15%.

## Feature 3: Stall menu and pre-order  `/api/stall-preorders`

| URL | Who | What |
|---|---|---|
| `GET /stalls` | anyone | Active stalls |
| `GET /stalls/:stallId/menu` | anyone | Menu with quantity left and `soldOut` |
| `POST /stalls/:stallId/items` | rep | `{ "name": "Cupcake", "price": 30, "quantityAvailable": 50 }` |
| `PATCH /items/:itemId` | rep | change name, price or quantity |
| `DELETE /items/:itemId` | rep | take off the menu (hidden, not erased) |
| `POST /` | student | `{ "stallId": 1, "items": [{ "itemId": 9, "quantity": 2 }] }` -> pickup code |
| `GET /my` | student | my pre-orders + codes |
| `PATCH /:id/cancel` | student | cancel, stock goes back |
| `GET /stalls/:stallId/preorders` | rep | who reserved what |
| `POST /stalls/:stallId/verify` | rep | `{ "code": "123456" }` -> COLLECTED |

Quantities drop **instantly and safely**: if two students want the last item, only
one gets it, and a reservation with several items is all-or-nothing.
When a code is verified, the sale is also added to the stall's sales, so the live
leaderboard counts it. To turn that off, set `RECORD_SALE_ON_COLLECT = false` at
the top of `stall-preorders/routes.js`.

## Feature 4: Pickup verification and order management  `/api/pickup`

Works for normal food orders **and** group orders.

| URL | Who | What |
|---|---|---|
| `GET /today` | seller | Today's orders, earliest pickup first. Options: `?date=2026-12-16`, `?status=WAITING`, `?tzOffsetMinutes=360` |
| `POST /verify` | seller | `{ "code": "123456" }` -> order becomes COMPLETED |
| `POST /no-show` | seller | `{ "orderType": "FOOD", "orderId": 12 }` (or `"GROUP"`) |
| `GET /foods/:id/notice` | anyone | the "consume within" notice |
| `GET /my-food-orders` | student | my orders + notice (+ latest safe time after collection) |

* **No-Show** is allowed only after the pickup window ends. The **stock is NOT
  returned.** It counts as a missed pickup; at the admin's limit (default 3) the
  student is blocked for the admin's number of days (default 7) and gets a notice.
  For a group order the missed pickup counts against the organizer.
* "Today" uses Bangladesh time (UTC+6) unless `tzOffsetMinutes` is sent.
* The notice reads e.g. *"Consume within 4 hours of pickup to stay safe."*

## Things to know

* **Notifications** are saved in the existing `NotificationLog` table, exactly like
  the dispute feature does. When the email feature is finished, it can send them.
* My new tables use plain id columns instead of Prisma "relations" to `User`,
  `FoodListing` and `FairStall`. That way **no existing model had to change**.
* If `schema.prisma` or `server.js` conflict on GitHub, keep **both** sides: my
  models are one block at the end of the schema, and my `server.js` change is the
  two lines `require("./features")(app);` (+ a comment).

## Testing

```
node features/tests/logic.test.js
```
Checks the price, discount, "today" and notice maths (18 checks).
