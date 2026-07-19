const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'tutor.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT,
    content TEXT,
    mode TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS vocabulary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT,
    translation TEXT,
    example TEXT,
    level TEXT,
    next_review DATETIME DEFAULT CURRENT_TIMESTAMP,
    interval_days INTEGER DEFAULT 1,
    ease_factor REAL DEFAULT 2.5
  );
`);

function scheduleReview(card, acertou) {
  if (acertou) {
    card.interval_days = Math.round(card.interval_days * card.ease_factor);
    card.ease_factor = Math.min(card.ease_factor + 0.1, 3.0);
  } else {
    card.interval_days = 1;
    card.ease_factor = Math.max(card.ease_factor - 0.2, 1.3);
  }
  card.next_review = new Date(Date.now() + card.interval_days * 86400000);
  return card;
}

module.exports = {
  db,
  scheduleReview
};
