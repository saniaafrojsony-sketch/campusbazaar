# Parked UI

These are Faria's original frontend files for two features. They are kept here
on purpose but are **not served** by the app yet.

We are merging only the backend for now and will redesign the UI later.

## Live backend

- Live stall sales and leaderboard: `/api/fairs`
- Reports, disputes and auto-blocking: `/api/disputes`

## To enable the old UI

1. Move the HTML and JS files back into `../public/`.
2. Uncomment the two `app.get` page routes in `../server.js`.

The files use the shared `/styles.css` and the existing API endpoints.
