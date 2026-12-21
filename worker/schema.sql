CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS articles (slug TEXT PRIMARY KEY, section TEXT, date TEXT, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, type TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS snap (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, shops INTEGER, listings INTEGER, sold_today INTEGER, n INTEGER);
CREATE TABLE IF NOT EXISTS item (snap_id INTEGER NOT NULL, item_id TEXT NOT NULL, name TEXT, cat TEXT, price INTEGER, available INTEGER, sold_week INTEGER, sellers INTEGER, PRIMARY KEY (snap_id, item_id));
CREATE INDEX IF NOT EXISTS snap_at ON snap (at);
CREATE TABLE IF NOT EXISTS wealth (at TEXT NOT NULL, rank INTEGER, name TEXT, label TEXT, copper INTEGER);
CREATE INDEX IF NOT EXISTS wealth_at ON wealth (at);

-- Entries from players (character pages, columns), waiting for the editor or published.
CREATE TABLE IF NOT EXISTS submission (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                       -- 'character' or 'column'
  status TEXT NOT NULL DEFAULT 'pending',   -- 'pending', 'published' or 'declined'
  created TEXT NOT NULL,
  updated TEXT,
  name TEXT NOT NULL,                       -- the in-game name shown as author
  contact TEXT,                             -- optional Discord name, seen only by the editor
  json TEXT NOT NULL,                       -- the answers on the form
  flags TEXT,                               -- things for the editor to check (links, contact details)
  note TEXT,                                -- the editor's own note
  slug TEXT                                 -- the article, once published
);
CREATE INDEX IF NOT EXISTS submission_status ON submission (status, created);

-- Pictures sent with entries, stored as base64 text (at most about 1.8 MB each).
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  slot TEXT NOT NULL,                       -- 'avatar', 'gallery1'..3, 'image1'..3
  type TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  data TEXT NOT NULL,
  created TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS media_submission ON media (submission_id);

-- Spam limits: a salted hash of the sender's address and the time, deleted after one day.
CREATE TABLE IF NOT EXISTS ratelimit (key TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ratelimit_key ON ratelimit (key, at);

-- The daily reading of a few public leaderboards, for the weekly players page. Kept for 16 days.
-- board: 'general.playtime' (num = minutes), 'prof.total_level' (num = level, num2 = XP), 'general.gold' (num = copper),
-- 'guild.top' (num = guild XP, num2 = guild level), 'guild.members' (num = members). key: the player's or guild's id.
CREATE TABLE IF NOT EXISTS ps (day TEXT NOT NULL, board TEXT NOT NULL, key TEXT NOT NULL, name TEXT, rank INTEGER, num INTEGER, num2 INTEGER, PRIMARY KEY (day, board, key));
