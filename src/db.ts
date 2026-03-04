import Database, { type Database as BetterSQLite3Database } from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_PATH =
    process.env.DB_PATH ?? path.join(__dirname, "..", "mason.db");

const db: BetterSQLite3Database = new Database(DB_PATH);

// ── Performance settings ─────────────────────────────────────
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("foreign_keys = ON");

// ── Schema migrations ────────────────────────────────────────
db.exec(`
  -- Core memories (facts, preferences, notes)
  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    category TEXT DEFAULT 'general',
    source TEXT DEFAULT 'conversation',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  -- Conversation history (replaces in-memory Map)
  CREATE TABLE IF NOT EXISTS conversation_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Index for faster history lookups
  CREATE INDEX IF NOT EXISTS idx_conversation_user
    ON conversation_history(user_id, created_at DESC);
`);

// ── FTS5 setup (separate because CREATE VIRTUAL TABLE IF NOT EXISTS is tricky) ──
try {
    db.exec(`
    CREATE VIRTUAL TABLE memories_fts USING fts5(
      content,
      category,
      content=memories,
      content_rowid=id
    );

    -- Triggers to keep FTS5 in sync
    CREATE TRIGGER memories_ai AFTER INSERT ON memories BEGIN
      INSERT INTO memories_fts(rowid, content, category)
        VALUES (new.id, new.content, new.category);
    END;

    CREATE TRIGGER memories_ad AFTER DELETE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, content, category)
        VALUES('delete', old.id, old.content, old.category);
    END;

    CREATE TRIGGER memories_au AFTER UPDATE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, content, category)
        VALUES('delete', old.id, old.content, old.category);
      INSERT INTO memories_fts(rowid, content, category)
        VALUES (new.id, new.content, new.category);
    END;
  `);
} catch {
    // Tables/triggers already exist — that's fine
}

console.log(`💾 Database ready: ${DB_PATH}`);

export default db;
