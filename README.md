# Evently — Event Ticket Booking System

A full-stack single-page event discovery and ticket booking application built for the Incubyte TDD Kata.

## Stack
- **API:** Node.js (ES modules), Express, Zod validation, JWT authentication
- **Database:** SQLite via better-sqlite3; foreign keys and WAL enabled
- **Frontend:** React 18, Vite, Tailwind CSS, custom responsive CSS, Lucide icons
- **Tests:** Node's built-in test runner and `assert`

## Features
- Registration and login with bcrypt password hashing and JWT access tokens.
- Public upcoming-event discovery and filtering by name, venue, category, date and price (date/price filters are supported by the API).
- Admin dashboard to create, update, and delete events, and add seats.
- Booking with positive-integer validation, availability checks and transactional inventory decrement.
- Booking history and owner-only cancellation before the event starts.
- Cancellation marks the booking as cancelled and restores inventory in the same transaction.
- Unique event codes enforced by a database constraint.
- Responsive React UI with event search/category filters, booking modal, booking history, and admin event management.

## Requirements
Node.js 20+ and npm. Install dependencies from the repository root before running the app.

## Setup
```bash
# from the repository root
cp backend/.env.example backend/.env
# Replace JWT_SECRET with a long random secret before use.
npm install
npm run dev
```
- Frontend: http://localhost:5173
- API: http://localhost:4000/api
- Health: http://localhost:4000/api/health

The SQLite database is created automatically at `backend/data/events.sqlite` when the API starts.

### Development admin account
The app seeds a development-only administrator:
- Email: `admin@example.com`
- Password: `Admin123!`

Change/remove this seed before deploying or sharing the app. Do not use this account in production. The admin user can use the API admin endpoints; the UI currently focuses on the attendee flow.

## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register |
| POST | `/api/auth/login` | Public | Login |
| GET | `/api/events` | Public | Upcoming events |
| GET | `/api/events/search?q=&category=&from=&to=&minPrice=&maxPrice=` | Public | Search/filter |
| POST | `/api/events` | Admin | Create event |
| PUT | `/api/events/:id` | Admin | Update event |
| DELETE | `/api/events/:id` | Admin | Delete event (blocked when confirmed bookings exist) |
| POST | `/api/events/:id/add-seats` | Admin | Increase inventory |
| POST | `/api/events/:id/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | Current user's bookings |
| POST | `/api/bookings/:id/cancel` | Booking owner | Cancel booking |

### Example requests
Register:
```json
{"name":"Asha Rao","email":"asha@example.com","password":"securepass123"}
```
Book:
```json
{"tickets":2}
```
Add seats:
```json
{"seats":50}
```

## Tests
```bash
npm test
```
Tests cover invalid ticket counts, successful booking totals, overselling prevention, cancellation and inventory restoration, repeat cancellation, authentication, admin authorization, event creation and duplicate codes, admin updates and seat additions, past-event rejection, booking ownership, cancellation after an event starts, event deletion rules, and date/price search validation.

## Build
```bash
npm run build
```

## Data integrity and design notes
- Booking and inventory changes execute inside SQLite transactions.
- Inventory decrement uses a conditional update (`seats_available >= requested`) as a final oversell guard.
- The booking total is persisted at booking time, so later event price changes do not rewrite a historical purchase.
- Passwords are salted and hashed with bcrypt; plaintext passwords are never stored.
- JWT secret must be configured in the environment for any non-local use.
- API validation errors return HTTP 400; authentication, authorization, conflict and not-found cases use appropriate status codes.

## My AI Usage

AI tools used: ChatGPT and OpenAI Codex. ChatGPT was used during the initial project work to scaffold the structure, propose the API and database implementation, generate the initial UI, and draft tests and documentation. Codex was used to inspect the assessment and project, add the admin event management screen and missing business-rule tests, diagnose the Node/database dependency and file-watcher issues, and update the documentation. The candidate should add a personal reflection on how AI affected their workflow, review every file, and be prepared to explain the implementation and validation in an interview.

AI-assisted commits must include a `Co-authored-by` trailer, as requested by the assessment. Use the exact AI identity required by your Git hosting convention.

## AI prompt history
The assessment requires complete, unedited AI chat history for every session in `prompts/`. Do not treat this README or a summary as a substitute. Export the full conversation from each AI tool and save the original export in this folder before submission. The current ChatGPT interface may require you to use its share/export function; redact secrets and local personal paths as permitted by the assessment.
