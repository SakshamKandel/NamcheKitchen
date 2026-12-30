# Namche Kitchen

Next.js 16 / React 19 / Node.js restaurant website. With `BOOKING_MYSQL_URL` set, Hostinger MySQL stores reservations, closures, the menu, categories, images, saved reviews, notices, staff accounts, sessions and rate limits. Guest and staff assistants read this same data. Model API credentials stay in the server environment.

## Run

```sh
npm install
npm run dev
```

The development site opens at http://localhost:3000. Production: `npm run build` then `npm start`.

## Public site during a database outage

Use `npm run build` as the Hostinger build command. Both the build and dev scripts run `scripts/prepare-public.mjs` first. This creates optimized photos in `public/photos` and a server-side backup menu from the restaurant's source files in `Menus/`. Keep those files current when the printed menu changes. Bundled image IDs are served directly by the web host. Other photos are fetched from the configured database and cached in server memory for up to one day (16 MiB per process).

If a menu query fails, guests see the saved menu with a warning. It can differ from staff edits. Live data returns automatically after recovery, with a 30-second retry interval for quota errors. The saved menu cannot accept changes. To test without database access, start a production build on port 3541 with all three PostgreSQL URLs set to an unreachable local address, leave MySQL unset and run `node tests/public-outage.mjs`.

## Booking storage and historical import

Set the server-only variable `BOOKING_MYSQL_URL` to a dedicated empty MySQL/MariaDB database on the web host. Use a URL-encoded password. PostgreSQL credentials are unnecessary for independent MySQL operation. The database user needs table creation and read/write privileges. Once enabled, all reservation paths use MySQL. Do not remove the setting after cutover since installations without it use the original PostgreSQL tables and would miss newer reservations.

On first use, the app creates the tables. The first menu request imports the bundled menu and photos once. The menu_import record prevents reseeding after edits or deletions. Notices start empty. The staff dashboard displays all statuses including cancellations.

The old reservation import is disabled by default. A separate installation can opt in using `IMPORT_NEON_HISTORY=true` and the original PostgreSQL connection. Check for overlapping email recoveries and closed dates before enabling it. When enabled, the first booking or availability request attempts a read-only snapshot of every legacy reservation and closed date. The import preserves UUIDs, Ottawa dates/times, seat assignments, statuses, notes and UTC timestamps. The transaction verifies imported IDs and dates before recording completion in `booking_import`. It sends no emails. During Neon quota suspension the form accepts pending requests for staff review. Opening the reservations page retries the import at most once a minute per worker. Other import errors block booking until resolved. MySQL errors never redirect writes to Neon.

In hPanel, open the website's **Databases** page and choose **phpMyAdmin** for the booking database. The **reservations** table includes the latest requests. Check `SELECT imported_at, reservation_count, closure_count FROM booking_import WHERE id=1` to verify the historical import. A null timestamp means no full legacy import has finished. It is expected in independent MySQL mode. Review pending requests against the restored schedule before confirming. The owner can access Reservations and Security during a Neon outage.

For an isolated migration test, set `TEST_LOCAL_PG` and `TEST_LOCAL_MYSQL` to disposable loopback servers with database creation privileges and run `node tests/booking-mysql.mjs`. It creates and removes its own randomly named test databases.

## Legacy PostgreSQL installations without MySQL

Linked project: `falling-tooth-21755546`, branch `production`. `neon.ts` contains the requested empty `defineConfig({})` policy. `neon deploy` applies Neon backend configuration; it does not host the Next.js website. The current website must run on a Node.js-compatible web host to have a public URL.

Server-only connection strings are in ignored `.env.local`. Set DATABASE_URL and DATABASE_URL_POOLED on the eventual web host; also set DATABASE_URL_UNPOOLED when the Neon branch pooler is disabled. The app prefers the direct URL when it is present. Never expose these as NEXT_PUBLIC variables. The application requires TLS to Postgres.

Database tables are isolated in the `namche` schema. `npm run db:seed` creates schema and imports the final attached food/beverage menus and supplied photos. `node --env-file=.env.local scripts/reviews.mjs` imports the five supplied reviews. Both imports preserve existing rows and do not overwrite staff edits. Original source files remain in the workspace. No other storage provider is used.

For an existing installation, run `npm run db:migrate` before deploying changes. This applies the idempotent SQL files in `scripts/migrations/` using `DATABASE_URL_UNPOOLED` (or a direct `DATABASE_URL`). It adds category management, reservation availability and cancellation notes, public closure reasons, and homepage notices without reseeding content or publishing any notices.

## Staff

Open `/admin`. With `BOOKING_MYSQL_URL`, the owner signs in as `admin` using the separately provisioned `staff_accounts` row with ID `owner`. The old Neon owner password and sessions cannot be used. Provision any other staff accounts in MySQL separately. Change the password in the Security tab. Passwords use salted scrypt; session tokens are random, hashed in the database, and stored in HTTP-only SameSite=Strict cookies (Secure in production). Sessions expire after eight hours. Password changes invalidate all sessions.

Staff can add/edit menu entries, change prices/descriptions/categories, upload or reuse photos, hide unavailable items, choose homepage features, and review/update reservation requests. To permanently delete an existing item, open its editor, click **Remove item**, then **Remove permanently**. **Keep item** cancels removal. Shared photos remain available for other dishes.

Use **Menu categories** to add empty food or drinks categories, rename categories and their assigned items, or remove a category. Removing a populated category requires choosing another category for its items; hidden items are moved too. Categories added here remain available in the item editor even when empty, until removed.

The homepage displays the first four featured available food items in display order. Uploads are limited to 5 MB JPG/PNG/WebP and re-encoded as WebP before storage in the active database. The image editor offers landscape, square, wide, portrait, and original crop shapes, 90-degree rotation, zoom buttons and slider, and **Keep full photo**. **Reset view** restores centered framing at 100% while keeping the selected shape and rotation; **Escape** closes the crop editor without closing the item editor.

To stop new reservations for a full day, open **Reservations → Reservation availability**, select a date, add a **Public closure reason**, optionally add an internal staff note, and click **Close this date**. Guests see the public reason beside unavailable dates and when a booking is rejected. Existing internal notes remain private. Reasons can be edited on an already closed date. Both signed-in admins and owners have access through the existing staff login. Use **Reopen date** to accept requests again. The public form and guest assistant respect the same dates, including requests submitted from an older open page. Dates follow Ottawa local time and the six-month booking window. Existing requests are retained; the panel shows how many pending or confirmed reservations need staff attention. Closing or reopening a day does not contact guests or change existing reservation statuses.

Use the **Notices** admin tab to add, edit, disable, or remove homepage announcements, closure notices, and events such as live music. Set optional first/last display dates and an event date; display dates are inclusive in Ottawa time. Notices appear above the homepage navigation. Guests can dismiss them, and their browser remembers the dismissal until that notice is edited. Publishing a closure notice does not close bookings: use Reservation availability as well.

The public site includes a Groq guest assistant that can answer read-only menu questions and submit reservation requests after the guest explicitly confirms the details. The `/admin` dashboard includes a private owner assistant that tries OpenRouter free models first and falls back to Groq. It can inspect menu items and reservation requests, prepare menu edits, change visibility, and attach uploaded food images; the server requires the signed-in owner session and a signed proposal confirmation button before any mutation. Configure the server-only `GROQ_API_KEY` (required for the public chatbot), `OPENROUTER_API_KEY` (used by the owner assistant), `AI_CONFIRMATION_SECRET`, and optional comma-separated model fallback lists from `.env.example`. Never expose these values through a `NEXT_PUBLIC_` variable.

Bookings begin as pending. Staff must contact the guest directly before confirming a table. To cancel, select **cancelled**, enter a required **Cancellation note**, and click **Cancel reservation**. The reason is saved separately from guest notes, remains visible to staff, and is included in the guest’s cancellation email when SMTP is configured. **Keep booking** discards the draft without cancelling. Changing the status away from cancelled clears the cancellation note. The save message confirms whether an email was sent. When SMTP is configured, new requests and status changes send the existing reservation emails. Closing or reopening dates does not send email. All requested times are Ottawa local time. Opening hours have not been supplied; the site asks guests to call for hours and does not promise availability.

All order actions link to https://online.namchekitchen.ca/. This website does not collect payments or process orders. Beverage prices absent from the source document display “Ask your server”. The supplied Google reviews are curated excerpts with expandable full text, not a live feed or aggregate rating.

## Validation

`npm run build` checks compilation and TypeScript. Run `node --test tests/menu-delete.test.mjs tests/menu-categories.test.mjs` for menu-management API checks. The browser check in `tests/menu-management-ui.mjs` requires the same isolated database/server, disabled SMTP, test staff credentials and write guard as the reservation browser tests; it creates and removes its own temporary fixtures. With the local server running, `npm test` tests real Neon persistence, staff access control, CSRF origin checks, upload, menu editing, booking creation, status updates, and logout. Tests create uniquely identified temporary records and remove them in a finally block. `tests/visual.mjs` captures desktop/mobile screenshots and checks route/image loading and overflow.

Run `node --test tests/notices.test.mjs` for notice scheduling and validation without database access. `tests/notices-api.test.mjs` and `tests/notices-ui.mjs` require the isolated local server, disabled SMTP, test staff credentials, and `TEST_ALLOW_DATABASE_WRITES=isolated-reservation-tests`; they clean up only their own temporary notices and closures.

Run `node --test tests/reservation-status.test.mjs` for cancellation API and email checks without database writes. The browser check in `tests/reservation-cancellation-ui.mjs` requires the same isolated database/server, disabled SMTP, test staff credentials and `TEST_ALLOW_DATABASE_WRITES=isolated-reservation-tests` as the closure integration test; it creates and removes its own temporary booking.

Run `node --test tests/reservation-dates.test.mjs tests/public-chat-context.test.mjs` for pure date and chatbot-context checks without database access. The reservation closure integration test requires an isolated database/server, SMTP disabled, `TEST_BASE_URL`, test staff credentials (`TEST_ADMIN_USERNAME` / `TEST_ADMIN_PASSWORD`), and `TEST_ALLOW_DATABASE_WRITES=isolated-reservation-tests`. The admin browser check in `tests/reservation-availability-ui.mjs` uses test staff credentials and mocks closure mutations; run it against the test server with installed Chrome.

## Sources

Food baseline: NAMCHE FINAL MENU SEPT 20.doc, extracted to Menus/source-menu-verified.txt. Beverage baseline: Beverage for website.doc, extracted to Menus/source-beverages.txt. The user's seven food updates override the documents, including Chicken Khaja Set at $28. The older Menus/source-menu.txt is not the import source. Photos lacking a corresponding item in the final menu are retained in Neon for staff reuse without inventing new menu entries.
