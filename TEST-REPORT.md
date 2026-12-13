# Test report

## Execution status

Verification completed on December 12, 2026 with Node.js 26.13.1 and npm 11.20.0 after installing the declared dependencies.

- `npm test`: passed, 14 tests, 0 failures.
- `npm run build`: passed, Vite production build completed.
- `npm run dev`: API started at `http://localhost:4000` and frontend started at `http://localhost:5173`.
- `GET /api/health`: returned `{"status":"ok"}`.
- `npm audit`: 0 vulnerabilities after updating Zod to the patched v4 release.

## Automated coverage

- Invalid ticket quantity is rejected without changing inventory.
- Booking stores its booking-time total and decrements available seats.
- Overselling is rejected without changing inventory.
- Cancellation restores seats, cannot be repeated, and is blocked after the event starts.
- Booking requires authentication; cancellation requires the booking owner.
- Event creation is admin-only; duplicate event codes are rejected.
- Admin event updates, seat additions, and protected catalogue access work.
- Past events cannot be booked.
- Deletion is blocked while confirmed bookings exist and succeeds after cancellation.
- Search applies date and price ranges, includes the full `to` date, and rejects invalid filters.

## Commands

Run these from the repository root:

```bash
npm install
npm test
npm run build
npm run dev
```
