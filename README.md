# CampusBazaar

This repo has **two separate apps**. Use the real app in `campusbazaar/` for
actual features. The `client/` + `server/` pair is only a visual prototype.

## 1. Real app: `campusbazaar/` (the working server)

This is the app with real login, a database and working features. It runs on port **3000**.

Follow these steps in order:

1. Install **Node.js 20 or newer** from https://nodejs.org, then check it:

   ```bash
   node -v
   ```

2. Clone the repo and enter it:

   ```bash
   git clone https://github.com/saniaafrojsony-sketch/campusbazaar.git
   cd campusbazaar
   ```

3. Switch to the branch with all the current work:

   ```bash
   git checkout main
   git pull
   ```

4. Go into the real app folder:

   ```bash
   cd campusbazaar
   ```

5. Install the packages:

   ```bash
   npm install
   ```

6. Create a file named `.env` inside `campusbazaar/` and add these two lines:

   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"
   SESSION_SECRET="any-long-random-text"
   ```

   Replace `DATABASE_URL` with the Neon connection string shared in the group chat. Do not commit this file.

7. Prepare the database:

   ```bash
   npm run db:generate
   npx prisma migrate deploy
   ```

8. (Optional) Create the admin account:

   ```bash
   npm run db:seed
   ```

9. Start the server:

   ```bash
   npm run dev
   ```

   Wait until you see:

   ```text
   CampusBazaar running at http://localhost:3000
   ```

10. Open these pages in your browser:

    - Home: http://localhost:3000
    - Portal: http://localhost:3000/portal
    - Food search: http://localhost:3000/food
    - My orders (6-digit handover code): http://localhost:3000/my-orders
    - My profile (saved allergens): http://localhost:3000/profile
    - Books: http://localhost:3000/books
    - Seller food dashboard: http://localhost:3000/seller/dashboard
    - Seller book listings: http://localhost:3000/seller/books
 feature/admin-dashboard-ratul
    - Admin settings: http://localhost:3000/admin/settings
    - Admin dashboard: http://localhost:3000/admin/dashboard
    - Payment authorizer queue: http://localhost:3000/admin/payments
    - Payments & ledger: http://localhost:3000/payments
    - Wishlist & Need Board: http://localhost:3000/wishlist
    - Notifications: http://localhost:3000/notifications

    - Admin settings & seller trust monitor: http://localhost:3000/admin/settings
    - Fair setup & stall booking calendar: http://localhost:3000/fairs/bookings
 main
    - Club fair leaderboard: http://localhost:3000/fairs/leaderboard
    - Reports & disputes: http://localhost:3000/disputes
    - API health: http://localhost:3000/api/health

    Seller profiles open from any seller name on a food or book listing
    (`/sellers/:id`). After a food order is completed, rate the seller from
    **My orders**.

11. Log in as the admin (after step 8):

    ```text
    admin@campusbazaar.test / admin123
    ```

    To test as a student or seller, click **Register** on the login page. Food
    pre-ordering needs two accounts: register one **seller** to create a
    listing, and one **student** to order it.

To stop the server, press `Ctrl + C` in the terminal.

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
campusbazaar/   Real Express app with database, auth, food search and pre-orders, books, fairs, disputes
client/         React prototype frontend (visual only)
server/         Express mock API for the prototype
```
