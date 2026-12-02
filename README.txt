AYANFEOLUWA STORE 3.0 — LOCAL FULL-STACK TEST BUILD
===================================================

WHAT THIS VERSION ADDS
- Node.js backend API (Node built-ins only; no npm packages required).
- Customer registration and sign-in.
- Passwords stored as salted scrypt hashes, not plaintext.
- Role-separated customer and admin sessions.
- Server-side product/variant/price validation at checkout.
- JSON file database stored in /data/store-db.json.
- Customer order history and authenticated order tracking.
- Demo payment simulator (never charges money).
- Admin dashboard: order status management and test stock updates.
- Responsive orange/white storefront, search, filters, cart and WhatsApp support.
- TrebEdit can edit public/index.html; Termux runs the backend.

IMPORTANT: THIS IS STILL A TEST BUILD
This is a local learning/testing system, not a production store. It has no live Paystack integration, real payment collection, delivery provider, email/SMS, cloud database, HTTPS deployment, password reset, or hardened production security. The JSON database is suitable for a local demo, not concurrent commercial traffic. Admin access is local and must be configured with a unique test password. Do not use real customer data or accept real payments.

PHONE SETUP (ANDROID)
1. Extract this ZIP into a folder you can access from Termux.
2. In Termux, navigate into the extracted project folder. Example:
   cd /sdcard/Download/Ayanfeoluwa_Store_3_Full_Stack_Test
   (The exact folder name/location may differ.)
3. Check Node.js:
   node -v
   If Node is missing, install it in Termux:
   pkg update
   pkg install nodejs
4. Create your local environment file:
   cp .env.example .env
5. Edit .env and replace ADMIN_PASSWORD with a long unique test password.
   You can use nano:
   nano .env
   Save with CTRL+O, Enter, then CTRL+X.
6. Start the server:
   npm start
   (No npm install is required.)
7. Keep Termux open while testing. Open Chrome on the same phone:
   http://127.0.0.1:5000

TREBEDIT WORKFLOW
- Use TrebEdit to edit public/index.html.
- The Node server serves that exact file to Chrome.
- Do not use TrebEdit's file:// Preview for full-stack testing because API calls need the running server.
- Always open http://127.0.0.1:5000 in Chrome while the server is running.
- After editing, refresh Chrome. Restart Node only if you change server.js.

TEST CHECKLIST
A. Customer
1. Create a customer account with test-only details and a password of at least 10 characters.
2. Add different variants from Headphones, Wrist Watches, Shirts, Shoes and Bags.
3. Open cart and change quantities.
4. Checkout with sample delivery details.
5. Note the AYS order reference.
6. Choose the payment simulator. This does not charge money.
7. Open My account and inspect order history.
8. Track the order reference.

B. Admin
1. Sign out.
2. Sign in using ADMIN_EMAIL and ADMIN_PASSWORD from .env.
3. Open the Admin dashboard.
4. Update an order status.
5. Update a product variant's test stock.
6. Sign out and return to customer mode.

DATA / RESET
- Demo database: data/store-db.json
- It is created automatically on first start.
- To reset all demo customers, orders and stock, stop the server (CTRL+C), delete data/store-db.json, then run npm start again.
- Keep the data file private because it contains test customer profile and delivery details.

TROUBLESHOOTING
- "Cannot reach local server": confirm Termux shows the server running and use http://127.0.0.1:5000.
- "Address already in use": change PORT in .env to 5001 and open http://127.0.0.1:5001.
- "node: command not found": install Node.js in Termux with pkg install nodejs.
- If localStorage is unavailable, cart persistence may be affected; the server-side customer/order database remains on disk.
- If you edit HTML but do not see changes, refresh Chrome.

BUSINESS CONTACTS
- WhatsApp support: +234 708 028 4574
- Issues / emergency contact: +234 701 942 4560

PRODUCTION MILESTONES STILL REQUIRED
1. Hosted database and backups.
2. HTTPS deployment and hardened security/session storage.
3. Proper admin account provisioning and audit logs.
4. Real Paystack integration with server-side transaction verification and webhook handling.
5. Delivery integration, stock reservation, refund/cancellation rules and customer notifications.
6. Privacy policy, terms, business verification and operational testing.

Never paste API secret keys into public HTML or TrebEdit frontend files.


ADMIN LIVE PORTAL (NEW IN THIS UPGRADE)
---------------------------------------
- Open the main store at http://127.0.0.1:5000.
- Admin page: http://127.0.0.1:5000/admin.html
- Sign in using ADMIN_EMAIL and ADMIN_PASSWORD from your .env file.
- The admin page refreshes every 5 seconds while open and the server is running.
- It lists registered customers (name, email, phone and registration date).
- It lists every order with order reference, customer, delivery contact/address,
  purchased product names, variants, quantities, prices, total, payment state
  and current order status.
- New customer registrations and new orders are detected and shown in Activity
  Alerts. Browser notifications can be enabled from the admin page.
- Admin can update order status; changes are saved in the same local database
  used by the main store.
- The customer list endpoint is protected by admin authentication.
- This is polling, not instant push: allow up to about 5 seconds for updates.

DATA PRIVACY / TEST SAFETY
--------------------------
The admin portal intentionally exposes customer and delivery details only after
administrator authentication. Use fictional test details during development.
Anyone with access to the phone/project folder may potentially access its local
database file, so protect the device and do not use real customer information.
