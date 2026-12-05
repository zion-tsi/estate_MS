# Estate MS — User & Authentication Stage

This package adds the first backend implementation stage for the MERN real-estate marketplace. It uses CommonJS to match the existing backend project.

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
