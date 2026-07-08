import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// DB, build sırasında değil ilk kullanımda açılır (lazy init).
// Aksi halde Next.js build işçileri aynı anda açıp "database is locked" hatası üretir.
function getDb() {
  if (globalThis.__lucevDb) return globalThis.__lucevDb;

  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const db = new DatabaseSync(path.join(dataDir, 'lucev.db'));
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  initSchema(db);
  globalThis.__lucevDb = db;
  return db;
}

function initSchema(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  location TEXT DEFAULT '',
  starts_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invitees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | declined
  responded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(event_id, email)
);

CREATE TABLE IF NOT EXISTS mail_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitee_id INTEGER NOT NULL REFERENCES invitees(id) ON DELETE CASCADE,
  type TEXT NOT NULL,            -- invite | ticket
  status TEXT NOT NULL,          -- sent | failed | dry_run
  error TEXT,
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitee_id INTEGER NOT NULL UNIQUE REFERENCES invitees(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  checked_in_at TEXT
);
`);
}

export function newToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function newTicketCode() {
  // Kapıda okunacak kısa ama tahmin edilemez kod
  return 'LCV-' + crypto.randomBytes(12).toString('base64url').toUpperCase();
}

// --- Events ---
export const createEvent = (e) =>
  getDb().prepare(`INSERT INTO events (name, description, location, starts_at) VALUES (?, ?, ?, ?)`)
    .run(e.name, e.description || '', e.location || '', e.starts_at);

export const listEvents = () =>
  getDb().prepare(`
    SELECT e.*,
      (SELECT COUNT(*) FROM invitees i WHERE i.event_id = e.id) AS invitee_count,
      (SELECT COUNT(*) FROM invitees i WHERE i.event_id = e.id AND i.status='accepted') AS accepted_count,
      (SELECT COUNT(*) FROM invitees i WHERE i.event_id = e.id AND i.status='declined') AS declined_count
    FROM events e ORDER BY e.starts_at DESC
  `).all();

export const getEvent = (id) =>
  getDb().prepare(`SELECT * FROM events WHERE id = ?`).get(id);

// --- Invitees ---
export function addInvitee(eventId, name, email) {
  return getDb().prepare(
    `INSERT INTO invitees (event_id, name, email, token) VALUES (?, ?, ?, ?)
     ON CONFLICT(event_id, email) DO NOTHING`
  ).run(eventId, name.trim(), email.trim().toLowerCase(), newToken());
}

export const listInvitees = (eventId) =>
  getDb().prepare(`
    SELECT i.*,
      t.code AS ticket_code, t.checked_in_at,
      (SELECT COUNT(*) FROM mail_log m WHERE m.invitee_id = i.id AND m.type='invite' AND m.status IN ('sent','dry_run')) AS invite_mail_count,
      (SELECT COUNT(*) FROM mail_log m WHERE m.invitee_id = i.id AND m.type='ticket' AND m.status IN ('sent','dry_run')) AS ticket_mail_count,
      (SELECT MAX(m.sent_at) FROM mail_log m WHERE m.invitee_id = i.id) AS last_mail_at
    FROM invitees i
    LEFT JOIN tickets t ON t.invitee_id = i.id
    WHERE i.event_id = ?
    ORDER BY i.name COLLATE NOCASE
  `).all(eventId);

export const getInvitee = (id) =>
  getDb().prepare(`SELECT * FROM invitees WHERE id = ?`).get(id);

export const getInviteeByToken = (token) =>
  getDb().prepare(`SELECT * FROM invitees WHERE token = ?`).get(token);

export function setInviteeStatus(id, status) {
  getDb().prepare(`UPDATE invitees SET status = ?, responded_at = datetime('now') WHERE id = ?`)
    .run(status, id);
}

export const deleteInvitee = (id) =>
  getDb().prepare(`DELETE FROM invitees WHERE id = ?`).run(id);

// --- Mail log ---
export const logMail = (inviteeId, type, status, error = null) =>
  getDb().prepare(`INSERT INTO mail_log (invitee_id, type, status, error) VALUES (?, ?, ?, ?)`)
    .run(inviteeId, type, status, error);

export const listMailLog = (eventId) =>
  getDb().prepare(`
    SELECT m.*, i.name, i.email FROM mail_log m
    JOIN invitees i ON i.id = m.invitee_id
    WHERE i.event_id = ? ORDER BY m.sent_at DESC LIMIT 200
  `).all(eventId);

// --- Tickets ---
export function ensureTicket(inviteeId) {
  const existing = getDb().prepare(`SELECT * FROM tickets WHERE invitee_id = ?`).get(inviteeId);
  if (existing) return existing;
  getDb().prepare(`INSERT INTO tickets (invitee_id, code) VALUES (?, ?)`)
    .run(inviteeId, newTicketCode());
  return getDb().prepare(`SELECT * FROM tickets WHERE invitee_id = ?`).get(inviteeId);
}

export const getTicketByCode = (code) =>
  getDb().prepare(`
    SELECT t.*, i.name, i.email, i.status AS rsvp_status, e.name AS event_name, e.starts_at, e.id AS event_id
    FROM tickets t
    JOIN invitees i ON i.id = t.invitee_id
    JOIN events e ON e.id = i.event_id
    WHERE t.code = ?
  `).get(code);

export function checkInTicket(code) {
  const t = getTicketByCode(code);
  if (!t) return { result: 'invalid' };
  if (t.checked_in_at) return { result: 'already_checked_in', ticket: t };
  getDb().prepare(`UPDATE tickets SET checked_in_at = datetime('now') WHERE code = ?`).run(code);
  return { result: 'ok', ticket: getTicketByCode(code) };
}

export default getDb;
