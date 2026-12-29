'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash, createHmac} = require('node:crypto');

const HOUR = 3_600_000, DAY = 24 * HOUR, OFFSET = 8 * HOUR;
const dateAt = at => new Date(at + OFFSET).toISOString().slice(0, 10);

// Keep the database and its journal outside both the source tree and the served release.
function historyFile({origin, root, directory}) {
  const dir = directory || path.join(os.homedir(), '.doupo', 'presence');
  if (!path.isAbsolute(dir)) throw Error('PRESENCE_DATA_DIR must be absolute');
  fs.mkdirSync(dir, {recursive:true, mode:0o700});
  const real = fs.realpathSync(dir);
  for (const tree of [path.resolve(__dirname, '..'), root].filter(Boolean)) {
    const relative = path.relative(fs.realpathSync(tree), real);
    if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)) {
      throw Error('Use a private PRESENCE_DATA_DIR outside the project and static root');
    }
  }
  const site = createHash('sha256').update(new URL(origin).origin).digest('hex').slice(0, 24);
  return path.join(real, site + '.sqlite');
}

function createHistory({filename = ':memory:', now = Date.now} = {}) {
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(filename);
  try {
    db.exec(`
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS daily (
        date TEXT PRIMARY KEY, active INTEGER NOT NULL, peak INTEGER NOT NULL, peakAt INTEGER NOT NULL
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS highest ON daily(peak DESC, peakAt);
      CREATE TABLE IF NOT EXISTS hourly (
        date TEXT NOT NULL, hour INTEGER NOT NULL, peak INTEGER NOT NULL, peakAt INTEGER NOT NULL,
        PRIMARY KEY(date, hour)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS visitors (
        tag BLOB PRIMARY KEY, date TEXT NOT NULL
      ) WITHOUT ROWID;
    `);
    const clearOld = db.prepare('DELETE FROM visitors WHERE date < ?');
    const visit = db.prepare('INSERT OR IGNORE INTO visitors(tag, date) VALUES (?, ?)');
    const saveDay = db.prepare(`INSERT INTO daily VALUES (?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET active=active+excluded.active,
      peakAt=CASE WHEN excluded.peak > peak THEN excluded.peakAt ELSE peakAt END,
      peak=max(peak, excluded.peak)`);
    const saveHour = db.prepare(`INSERT INTO hourly VALUES (?, ?, ?, ?)
      ON CONFLICT(date, hour) DO UPDATE SET peak=excluded.peak, peakAt=excluded.peakAt
      WHERE excluded.peak > peak`);
    const best = db.prepare('SELECT peak, peakAt FROM daily ORDER BY peak DESC, peakAt LIMIT 1');
    const first = db.prepare('SELECT min(date) AS date FROM daily');
    const daily = db.prepare('SELECT * FROM daily WHERE date BETWEEN ? AND ? ORDER BY date DESC');
    const active = db.prepare('SELECT active FROM daily WHERE date=?');
    const hourly = db.prepare('SELECT hour, peak, peakAt FROM hourly WHERE date=? ORDER BY hour');
    let currentDate, lastHour, hourPeak = 0;
    function prune(at) {
      const date = dateAt(at);
      if (date !== currentDate) {
        clearOld.run(date);
        currentDate = date;
      }
    }
    prune(now());

    // Only new visitors and rising hourly peaks need a transaction. After a restart
    // the unique day tag and conditional updates protect existing totals and ties.
    function record(key, at, online, previousAt) {
      const bucket = Math.floor(at / HOUR);
      const firstToday = previousAt === undefined ||
        Math.floor((previousAt + OFFSET) / DAY) !== Math.floor((at + OFFSET) / DAY);
      if (!firstToday && lastHour === bucket && online <= hourPeak) return;
      prune(at);
      const hour = (bucket + 8) % 24;
      db.exec('BEGIN IMMEDIATE');
      try {
        let added = 0;
        if (firstToday) {
          const tag = createHmac('sha256', key).update('daily:' + currentDate).digest();
          added = visit.run(tag, currentDate).changes;
        }
        saveDay.run(currentDate, added, online, at);
        saveHour.run(currentDate, hour, online, at);
        db.exec('COMMIT');
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
      hourPeak = lastHour === bucket ? Math.max(online, hourPeak) : online;
      lastHour = bucket;
    }

    function query(requested) {
      const asOf = now(), today = dateAt(asOf);
      const date = requested ?? today;
      const end = Date.parse(date + 'T00:00:00+08:00');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(end) || dateAt(end) !== date ||
          date > today || date < '1970-01-01') return {status:400, body:{error:'Invalid date'}};
      return {status:200, body:{
        asOf, today, date, since:first.get().date, active:active.get(today)?.active ?? 0,
        record:best.get() ?? null, days:daily.all(dateAt(end - 6 * DAY), date), hours:hourly.all(date)
      }};
    }
    return {record, prune, query, close() { if (db.isOpen) db.close(); }};
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = {createHistory, historyFile};
