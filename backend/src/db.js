import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config();
const dbFile = process.env.DATABASE_FILE || './data/events.sqlite';
fs.mkdirSync(path.dirname(path.resolve(dbFile)), { recursive: true });
export const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS events (
 id TEXT PRIMARY KEY, event_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 venue TEXT NOT NULL, category TEXT NOT NULL, starts_at TEXT NOT NULL,
 ticket_price REAL NOT NULL CHECK(ticket_price >= 0),
 seats_available INTEGER NOT NULL CHECK(seats_available >= 0),
 description TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
 event_id TEXT NOT NULL REFERENCES events(id), tickets INTEGER NOT NULL CHECK(tickets > 0),
 total_price REAL NOT NULL, booked_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('confirmed','cancelled'))
);
CREATE INDEX IF NOT EXISTS idx_events_starts_at ON events(starts_at);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
`);
export function seedAdmin() {
 const row = db.prepare('SELECT id FROM users WHERE email=?').get('admin@example.com');
 if (!row) {
  db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)')
   .run('seed-admin','Assessment Admin','admin@example.com',bcrypt.hashSync('Admin123!',10),'admin');
 }
 const count=db.prepare('SELECT COUNT(*) n FROM events').get().n;
 if (!count) {
  const insert=db.prepare(`INSERT INTO events(id,event_code,name,venue,category,starts_at,ticket_price,seats_available,description)
   VALUES(?,?,?,?,?,?,?,?,?)`);
  const samples=[
   ['sample-1','EVT-MUSIC-01','Afterglow: Indie Night','The Courtyard, Bengaluru','concert',new Date(Date.now()+7*86400000).toISOString(),799,120,'An evening of independent music and good company.'],
   ['sample-2','EVT-IDEAS-01','Ideas That Move Us','Bangalore International Centre','conference',new Date(Date.now()+14*86400000).toISOString(),499,80,'Conversations on design, technology and the future.'],
   ['sample-3','EVT-PLAY-01','City Lights Theatre','Ranga Shankara, Bengaluru','theatre',new Date(Date.now()+21*86400000).toISOString(),650,65,'A contemporary stage story about finding your place.']
  ];
  for(const e of samples) insert.run(...e);
 }
}
