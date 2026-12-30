# UTSAV 2027 — Festival of Cultures

A full-stack event registration prototype. Visitors register through a React form. The Express API validates the data, saves a record in MongoDB Atlas, assigns a unique registration ID and token, generates a QR code, optionally uploads the PNG to Cloudinary, and sends a confirmation email with the QR image attached.

## Stack

- React + Vite — responsive registration website
- Node.js + Express — API and application logic
- MongoDB Atlas + Mongoose — persistent registration records
- `qrcode` — QR PNG generation
- Cloudinary — optional hosted QR image storage
- Nodemailer + Mailtrap SMTP — confirmation emails
- Zod, Helmet and express-rate-limit — validation and baseline API protection

## Requirements

- Node.js 20 or newer (Node 22 LTS recommended)
- npm
- MongoDB Atlas account and cluster
- Cloudinary account (optional; QR attachment still works without it)
- Mailtrap Email Testing SMTP credentials (or an approved SMTP account)

## 1. Install dependencies

From the project root:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

## 2. Configure MongoDB Atlas

1. Create a free Atlas cluster at https://www.mongodb.com/atlas.
2. Create a database user with a strong password. This is separate from your Atlas website login.
3. In **Network Access**, allow your development IP address. Avoid `0.0.0.0/0` except as a temporary learning-only setting; remove it after testing.
4. Select **Connect → Drivers → Node.js** and copy the connection string.
5. Replace the username, password and cluster host. URL-encode special characters in the password.
6. The database name in the example URI is `utsav_registration`.

## 3. Configure backend environment

Copy `server/.env.example` to `server/.env` and fill in:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://.../utsav_registration?retryWrites=true&w=majority

CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

SMTP_HOST=sandbox.smtp.mailtrap.io
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
EMAIL_FROM="UTSAV Registrations <hello@your-approved-domain.example>"

PUBLIC_APP_URL=http://localhost:5000
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
ADMIN_SESSION_SECRET=replace-with-a-long-random-secret
```

Set unique, strong admin credentials and keep them only in the server environment. After starting the app, open `http://localhost:5173/admin` and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD`. The admin session expires after eight hours.

Cloudinary is optional. If it is not configured, QR generation and email attachments still work; `qrImageUrl` will be null. If Cloudinary is configured but temporarily fails, the app continues with the generated QR buffer and email attachment.

For local testing, Mailtrap Email Testing captures emails in its inbox rather than delivering to real attendees. Copy the SMTP host, port, username and password from your Mailtrap inbox's SMTP settings. Use an approved real SMTP provider only when authorised to send actual emails.

## 4. Configure frontend environment

Copy `client/.env.example` to `client/.env`:

```env
VITE_API_URL=
```

Leave `VITE_API_URL` empty for local development; the client uses the hostname from the page URL on port 5000. Set it to the deployed API URL when deploying the frontend.

## 5. Run locally

From the root folder:

```bash
npm run dev
```

Open http://localhost:5173. To let phones on the same Wi-Fi scan the QR code, set `CLIENT_URL` in `server/.env` to `http://<computer-LAN-IP>:5173` and restart the server. When the QR page is opened through localhost, the QR uses this configured LAN address instead. Alternatively, open the QR page at `http://<computer-LAN-IP>:5173/qr`. Allow ports 5173 and 5000 through the computer's firewall if prompted. The API health check is http://localhost:5000/api/health.

## Deploy to Vercel

This repository is configured as one Vercel project so the static client and API share an origin. This also keeps the admin session cookie first-party on mobile browsers.

1. Push the repository to a Git provider supported by Vercel, then import it as a new Vercel project with the repository root as the **Root Directory**.
2. Keep the detected/custom build settings from `vercel.json`: install the client and server dependencies, build the client, and publish `client/dist`.
3. In Vercel **Settings → Environment Variables**, add the server values from `server/.env.example` for Production: `MONGODB_URI`, `CLIENT_URL`, `PUBLIC_APP_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, SMTP settings, and Cloudinary settings if QR image hosting is enabled. These are server values; do not use the `VITE_` prefix. Leave `VITE_API_URL` unset so browser requests use the same Vercel origin. Vercel Preview domains are also allowed automatically through its `VERCEL_URL` system variable.
4. Deploy once to get the project's `*.vercel.app` domain. Set both `CLIENT_URL` and `PUBLIC_APP_URL` to that exact HTTPS origin, without a trailing slash, then redeploy. If you add a custom domain, update both variables to the custom origin and redeploy.
5. In MongoDB Atlas, allow the Vercel service to connect to the cluster. Vercel outbound IPs may not be fixed on all plans; use Vercel Secure Compute/static egress where available, or configure Atlas networking according to your plan and protect the database with a unique strong user/password.
6. Verify the deployed site, `/api/health`, `/qr`, and `/admin`. Configure SMTP credentials with a production email provider if confirmation emails must reach registrants.

The root `.gitignore` excludes `.env` files. Never commit `server/.env` or paste its values into source code; add them through Vercel's encrypted environment-variable settings.

Alternatively, run the backend and frontend in separate terminals:

```bash
npm run dev --prefix server
npm run dev --prefix client
```

## Registration API

### `POST /api/registrations`

Request body:

```json
{
  "fullName": "Aarav Mehta",
  "email": "aarav.demo@example.com",
  "mobile": "9000000001",
  "organisation": "Demo Design Studio"
}
```

Successful response includes `registrationId`, `qrImageUrl`, `qrStatus` and `emailStatus`. The QR attachment is sent in the confirmation email. A failed email does not delete the registration.

Duplicate policy in this prototype: both email address and mobile number must be unique. Change the unique indexes and duplicate checks if the event organiser later chooses email-only uniqueness.

### `GET /api/registrations/:registrationId`

Returns a limited registration summary. The current prototype includes the registrant's email in this response, so keep this endpoint private or add authentication before exposing it publicly in production.

### `GET /api/registrations/verify/:token`

The QR code contains this unique, random-token URL. It confirms that a registration record exists. It is **not** an event check-in system and does not mark attendance.

Admin endpoints are protected by the admin session cookie created through `POST /api/admin/login`. The `/admin` panel lets an authenticated admin browse and search registrations, update attendee details, and review email/QR status. Changing a registration's email automatically sends its QR confirmation email to the updated address. If delivery fails, the record is still updated and the panel reports the failure.

## Database model

Collection: `registrations`.

- `registrationId`: human-readable unique ID (e.g. `UTSAV-27-000001`)
- `requestKey`: duplicate request guard
- `fullName`, `email`, `mobile`, `organisation`
- `qrToken`: random 256-bit token; excluded from normal query results
- `qrImageUrl`, `qrPublicId`: Cloudinary image reference (optional)
- `qrStatus`: `pending`, `generated` or `failed`
- `emailStatus`: `pending`, `sent` or `failed`
- `emailAttempts`, `emailLastError`
- `registeredAt`, `createdAt`, `updatedAt`

A database-backed atomic counter assigns registration IDs. Unique indexes on email, mobile, registration ID, request key and QR token protect against collisions and duplicate records under concurrent requests.

## Add 10 dummy records

With the backend `.env` configured:

```bash
npm run seed --prefix server
```

This inserts ten clearly fictional sample records into Atlas. It does not send emails or create QR images. To demonstrate the complete workflow, submit ten unique dummy registrations through the website using addresses that Mailtrap can capture. Do not use real attendee data for training.

## Suggested demonstration checklist

1. Submit a valid dummy registration.
2. Confirm the record appears in Atlas → Browse Collections → `utsav_registration` → `registrations`.
3. Confirm a unique `UTSAV-27-xxxxxx` registration ID exists.
4. Confirm `qrStatus` is `generated` and, if Cloudinary is configured, `qrImageUrl` is populated.
5. Open the Mailtrap inbox and inspect the confirmation email and PNG attachment.
6. Scan the QR code and confirm that the verification page identifies the registration as found.
7. Submit the same email again and confirm a 409 duplicate response.
8. Temporarily use invalid SMTP credentials, submit a fresh dummy record, and confirm the registration remains saved with `emailStatus: failed`.
9. Restore SMTP credentials and call the protected retry endpoint.
10. Check that ten separate test registrations have unique IDs and QR tokens.

## Deployment notes

- Deploy the client and server separately (for example, Vercel for the Vite client and Render for the Express API).
- Set `VITE_API_URL` to the deployed API URL in the frontend deployment settings.
- Set `CLIENT_URL` to the deployed frontend origin in the backend environment.
- Set `PUBLIC_APP_URL` to the deployed backend URL so QR codes point to the deployed verification endpoint.
- Set all backend secrets in the hosting provider's environment settings. Never commit `.env` files.
- Add the hosting provider's outbound IP/network access as required by Atlas. Prefer a restricted Atlas IP access list where feasible.
- Configure Cloudinary and SMTP credentials in the backend host, not in frontend variables.

## Reliability scope and limitations

This is a training prototype, not a load-certified production service. It uses asynchronous Node.js I/O, a bounded MongoDB connection pool, request-size limits, API rate limiting, database unique indexes and a pooled SMTP transport. The email send currently happens in the registration request, so a slow SMTP provider can increase response time. For sustained high traffic, move email delivery to a durable queue/worker (for example BullMQ + Redis), add monitoring and automated retries, protect the registration lookup endpoint with authentication, and load-test the deployed environment. The manual retry endpoint is intended for demonstration and should not be treated as a complete job queue.

## Project structure

```text
utsav-registration/
├── client/                 # React + Vite frontend
│   └── src/
│       ├── App.jsx
│       └── styles.css
├── server/
│   ├── scripts/seed.js
│   └── src/
│       ├── config/db.js
│       ├── controllers/
│       ├── middleware/
│       ├── models/Registration.js
│       ├── routes/
│       ├── services/        # QR, Cloudinary and email
│       ├── utils/
│       └── server.js
├── docs/
└── README.md
```
