# Estate MS — User & Authentication Stage

This package adds the first backend implementation stage for the MERN real-estate marketplace. It uses CommonJS to match the existing backend project.# Estate MS — Stage 5: Deals and Contract Management

This is an incremental backend package for the existing Estate MS MERN real-estate marketplace. It adds deal records created from accepted offers, transaction status tracking, contract records, party acknowledgements, cancellation/dispute handling, and administrator resolution.

It is designed to be merged into the backend from Stages 1–4. It does not replace those stages' models or controllers except for `server.js`.

## 1. What this stage does

Stage 4 already allows a buyer and seller to negotiate an offer. When one party accepts, the offer becomes `accepted` and the listing is reserved through `Listing.acceptedOfferId`.

Stage 5 continues that workflow:

1. Create one Deal from an accepted Offer.
2. Track the transaction's documentation and review progress.
3. Create and maintain a draft sale or rental contract record.
4. Send the contract to the buyer and seller for authenticated acknowledgement.
5. Mark the transaction completed after all required parties have acknowledged the contract and the seller-side party confirms the transaction has concluded.
6. Cancel an unsigned deal and release the listing, or mark a deal disputed for administrator resolution.

The agreed amount is copied from the final accepted offer amount. The app records ETB amounts but does not collect, hold, transfer, or escrow money. Payment-provider integration and legal/e-signature provider integration are not part of this stage.

## 2. Installation

1. Stop the backend with `Ctrl + C`.
2. Extract this ZIP.
3. Copy the ZIP's `models`, `controllers`, `routes`, and `utils` folders into your existing `backend` folder, merging folders when prompted.
4. Replace your existing `server.js` with the `server.js` included in this package.
5. Keep your existing `.env`, `config/db.js`, Stage 1–4 files, and `package.json`.
6. No additional npm packages are required. Stage 1–4 dependencies must already be installed (including Express, Mongoose, CORS, Helmet, and dotenv).
7. Start the backend:

```powershell
npm run dev
```

Expected startup output includes a successful MongoDB connection and `Server running on port 5000`.

New collections (`deals` and `contracts`) and their indexes are created by Mongoose when first used, subject to your Mongoose `autoIndex` configuration.

## 3. Important rules

- A Deal can only be created from an accepted Offer whose ID is still stored in the Listing's `acceptedOfferId` field.
- The unique `offerId` index prevents two Deal records from being created for the same Offer. Calling the create endpoint again returns the existing Deal to an authorized participant.
- Only the buyer, seller-side contact, authorized agency staff, or a platform administrator can access a Deal.
- Only seller-side users (direct property owner, assigned agent, agency owner/manager) can create and send a contract for signature.
- A Deal cannot be completed until all required contract parties have signed in the application.
- Completing a sale marks its Listing `sold`; completing a rental marks its Listing `rented`.
- Cancelling an unsigned Deal releases the listing reservation. If the listing's expiry date has passed, its status becomes `expired`; otherwise it becomes `published` again.
- A Deal with recorded signatures should be moved to `disputed` for administrator resolution rather than cancelled by an ordinary participant.
- The sign endpoint records an authenticated acknowledgement and the account that submitted it. It is **not** a cryptographic or legally certified electronic signature. Follow applicable local legal requirements and retain the signed agreement in an appropriate document-storage/signature service.
- No payment is processed by this module. A manager records completion only after the parties have completed the actual payment/settlement outside the application.

## 4. Postman workflow

Use the same accepted Offer from your successful Stage 4 test. You need the Offer `_id`, not its human-readable `offerNumber`.

### Step 1 — Create a Deal from the accepted Offer

The buyer or an authorized seller-side user can create it.

```http
POST http://localhost:5000/api/deals/from-offer/YOUR_ACCEPTED_OFFER_ID
```

Authorization: Bearer Token → a token belonging to the buyer or authorized seller-side user.

Body: **none**.

First call response (201):

```json
{
  "success": true,
  "message": "Deal created from accepted offer",
  "deal": {
    "_id": "DEAL_MONGODB_ID",
    "dealNumber": "DEAL-...",
    "status": "initiated",
    "listingType": "sale",
    "agreedAmount": 11800000,
    "currency": "ETB"
  }
}
```

Save `deal._id`. Repeating the request does not create another Deal; it returns the existing one.

If this fails, check that the Stage 4 Offer is `accepted` and the associated Listing's `acceptedOfferId` equals that Offer's `_id`.

### Step 2 — View your Deals

```http
GET http://localhost:5000/api/deals/mine
```

Authorization: Bearer Token → buyer or seller-side user. Body: **none**.

Optional filters: `?status=initiated&page=1&limit=20` or `?listingType=sale`.

Agency owner/manager accounts also see Deals belonging to their agencies. An agent sees only their assigned/associated Deals.

To open one Deal:

```http
GET http://localhost:5000/api/deals/YOUR_DEAL_ID
```

### Step 3 — Create a draft contract

Log in as the seller, property owner, assigned agent, or authorized agency owner/manager. Create a new request:

```http
POST http://localhost:5000/api/contracts/deal/YOUR_DEAL_ID
```

Authorization: Bearer Token → seller-side user. Body → raw → JSON:

```json
{
  "title": "Bole Apartment Sale Agreement",
  "termsSummary": "The seller agrees to sell the property to the buyer for the accepted amount of 11,800,000 ETB. The parties will complete the required documents and settlement before handover.",
  "documentUrl": "https://example.com/contract-draft.pdf",
  "effectiveDate": "2026-12-10T00:00:00.000Z",
  "expiryDate": "2027-01-10T00:00:00.000Z"
}
```

`documentUrl`, `effectiveDate`, and `expiryDate` are optional. If you do not have a document URL yet, omit `documentUrl`. `termsSummary` must contain at least 20 characters. Use a real HTTPS document location only when you have one; the example URL is illustrative.

The backend automatically chooses `sale_agreement` or `rental_agreement` from the Deal's listing type, and adds buyer/seller parties from the Deal and Property records. Creating the first contract moves an `initiated` Deal to `documentation`.

### Step 4 — Read or update the draft

List contracts for the Deal:

```http
GET http://localhost:5000/api/contracts/deal/YOUR_DEAL_ID
```

Open one contract:

```http
GET http://localhost:5000/api/contracts/YOUR_CONTRACT_ID
```

Update a draft contract (seller-side only):

```http
PATCH http://localhost:5000/api/contracts/YOUR_CONTRACT_ID
```

Example body:

```json
{
  "termsSummary": "Updated agreement terms: the buyer and seller agree on the accepted price, required documents, payment arrangement, handover conditions, and the target completion date."
}
```

Only `title`, `termsSummary`, `documentUrl`, `effectiveDate`, and `expiryDate` can be edited, and only while the contract is a draft.

### Step 5 — Send the contract for acknowledgement

Seller-side user:

```http
POST http://localhost:5000/api/contracts/YOUR_CONTRACT_ID/send-for-signature
```

Body: **none**.

The contract changes to `awaiting_signatures`; the Deal changes to `awaiting_signature`.

### Step 6 — Buyer acknowledges the contract

Log in as the buyer and send:

```http
POST http://localhost:5000/api/contracts/YOUR_CONTRACT_ID/sign
```

Authorization: Bearer Token → buyer. Body → raw → JSON:

```json
{
  "confirmation": true,
  "note": "I have reviewed and acknowledge the agreement terms."
}
```

The contract becomes `partially_signed` while the seller's acknowledgement is pending.

### Step 7 — Seller-side user acknowledges the contract

Log in as the seller-side user and send the same endpoint:

```http
POST http://localhost:5000/api/contracts/YOUR_CONTRACT_ID/sign
```

Body:

```json
{
  "confirmation": true,
  "note": "I have reviewed and acknowledge the agreement terms on behalf of the seller."
}
```

When all required parties have acknowledged it:

- Contract status becomes `signed`.
- Deal status becomes `contract_signed`.

### Step 8 — Complete the transaction

The seller-side user or platform administrator confirms that the actual settlement and handover have taken place:

```http
PATCH http://localhost:5000/api/deals/YOUR_DEAL_ID/status
```

Body:

```json
{
  "status": "completed",
  "note": "The parties completed the agreed settlement and property handover."
}
```

The note must contain at least 10 characters. A sale listing becomes `sold`; a rental listing becomes `rented`. The Deal becomes `completed`.

## 5. Cancellation and dispute handling

### Cancel before any party has signed

Either Deal participant can cancel before contract signatures have been recorded:

```http
PATCH http://localhost:5000/api/deals/YOUR_DEAL_ID/status
```

```json
{
  "status": "cancelled",
  "note": "The buyer and seller mutually decided not to proceed with this transaction."
}
```

If the active contract is still an unsigned draft/awaiting-signature document, the deal can be cancelled and the listing reservation is released. A deal with a partial or complete signature cannot be cancelled through this participant endpoint.

### Raise a dispute

Either buyer or seller-side participant can raise a dispute:

```http
PATCH http://localhost:5000/api/deals/YOUR_DEAL_ID/status
```

```json
{
  "status": "disputed",
  "note": "The parties disagree about a material condition in the property agreement."
}
```

A disputed listing stays reserved while the dispute is unresolved.

### Administrator review

A platform administrator can list Deals:

```http
GET http://localhost:5000/api/admin/deals?status=disputed
```

Authorization: Bearer Token → platform administrator.

Resolve a disputed deal:

```http
PATCH http://localhost:5000/api/admin/deals/YOUR_DEAL_ID/resolve
```

Complete (requires a fully signed active contract):

```json
{
  "decision": "complete",
  "note": "The dispute was resolved and the parties confirmed completion of the transaction."
}
```

Cancel (the active contract record, if any, is marked voided but its signing history is retained):

```json
{
  "decision": "cancel",
  "note": "The dispute was resolved outside the platform and the transaction will not proceed."
}
```

The administrator resolution endpoint is an operational record, not legal dispute adjudication. Record the authoritative outcome and supporting case references in the note.

## 6. Common issues

**`Offer not found`** — use the MongoDB `_id` of the Offer returned by Stage 4, not its `offerNumber`.

**`A deal can only be created from an accepted offer`** — the Offer must have `status: "accepted"`.

**`The listing is not currently reserved by this accepted offer`** — confirm that the Listing's `acceptedOfferId` matches the Offer `_id`.

**`A deal already exists`** — this is expected when the create endpoint is called again; use the returned existing Deal `_id`.

**`Only seller-side users...`** — create/update/send the contract using a property owner, assigned agent, agency owner/manager, or platform admin token. Buyers can view the contract and submit their own acknowledgement.

**`A fully signed active contract is required`** — both required parties must call the contract `/sign` endpoint successfully before the Deal can be completed.

**`The deal cannot be cancelled directly`** — if one party has already acknowledged the contract, raise a dispute and use the administrator resolution flow.

## 7. Files added

```text
models/
  Deal.js
  Contract.js

controllers/
  dealController.js
  contractController.js
  adminDealController.js

routes/
  dealRoutes.js
  contractRoutes.js
  adminDealRoutes.js

utils/
  transactionAccess.js
  transactionHelpers.js
  httpError.js

server.js  (updated to mount Stage 5 routes)
```


## 1. Copy the files

Copy the folders and `server.js` from this package into your existing `estate_MS/backend` directory. Merge the files; do not delete your existing `config/db.js` or `package.json`.

The included `server.js` expects your existing connection module at `config/db.js` to export an async `connectDB` function.

## 2. Install the additional packages

Run from the backend directory:

```powershell
npm install bcryptjs jsonwebtoken helmet express-rate-limit
```

You already installed `express`, `mongoose`, `dotenv`, and `cors` in the current project.

## 3. Update your existing .env

Do not overwrite your working `.env` or change the `MONGO_URI` that already connects to your database. Add these settings to the existing `.env`:

```env
NODE_ENV=development
JWT_SECRET=PASTE_A_RANDOM_SECRET_HERE
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
```

Generate a strong secret in PowerShell with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copy the generated value after `JWT_SECRET=`. Do not commit `.env` to Git.

## 4. Start the backend

```powershell
npm run dev
```

The server connects to MongoDB before it starts listening. Expected messages include:

```text
MongoDB Connected: 127.0.0.1
Database: estate_MS
Server running on port 5000
```

## 5. API endpoints

Base URL: `http://localhost:5000`

### Register

`POST /api/auth/register`

JSON body:

```json
{
  "fullName": "Sara Bekele",
  "email": "sara@example.com",
  "phone": "+251911000000",
  "password": "StrongPass123",
  "roles": ["buyer", "seller"]
}
```

`roles` is optional and defaults to `["buyer"]`. Public registration accepts only `buyer` and `seller`; `agent` membership must be granted through an agency invitation in the agency module. The server never accepts `platformRole`, account status, or verification status from public registration.

### Login

`POST /api/auth/login`

JSON body:

```json
{
  "email": "sara@example.com",
  "password": "StrongPass123"
}
```

### Get current user

`GET /api/auth/me`

Header:

```text
Authorization: Bearer YOUR_JWT_TOKEN
```

## 6. Expected security behavior

- Passwords are hashed with bcryptjs before being stored.
- Password hashes are excluded from normal queries and JSON responses.
- JWTs are signed using `JWT_SECRET`.
- Public users cannot assign themselves platform administrator or agent privileges.
- Suspended/deactivated users cannot log in or use protected routes.
- Login and registration endpoints have a basic rate limit.
- `helmet` adds common HTTP security headers.
- CORS uses `CLIENT_URL`; in development it defaults to open when no client URL is configured. Set `CLIENT_URL` explicitly for deployment.

## 7. Test with Postman

1. Send a POST request to `/api/auth/register` with the registration JSON above.
2. Confirm the response contains `success`, `token`, and `user`.
3. In MongoDB Compass, open the database configured by your `MONGO_URI`, then inspect the `users` collection. Confirm `passwordHash` contains a bcrypt hash, not the original password.
4. Send POST `/api/auth/login` with the same email/password.
5. Copy the returned token and send GET `/api/auth/me` with `Authorization: Bearer <token>`.
6. Confirm that the response returns the current user without a password hash.

## Scope note

This stage implements user identity and authentication only. Agency membership, agent invitations, email/phone verification delivery, password reset, refresh-token rotation, and administrative account-management endpoints will be added in their respective stages rather than being faked in this first version.
