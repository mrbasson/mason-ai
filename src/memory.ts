import db from "./db.js";

// ── Types ────────────────────────────────────────────────────

export interface Memory {
    id: number;
    content: string;
    category: string;
    source: string;
    created_at: string;
    updated_at: string;
}

export interface HistoryRow {
    id: number;
    user_id: number;
    role: string;
    content: string;
    created_at: string;
}

// ── Prepared statements ──────────────────────────────────────

const insertMemoryStmt = db.prepare(`
  INSERT INTO memories (content, category, source) VALUES (?, ?, ?)
`);

const searchMemoriesStmt = db.prepare(`
  SELECT m.id, m.content, m.category, m.source, m.created_at, m.updated_at,
         snippet(memories_fts, 0, '→', '←', '...', 32) AS snippet
  FROM memories_fts
  JOIN memories m ON m.id = memories_fts.rowid
  WHERE memories_fts MATCH ?
  ORDER BY rank
  LIMIT ?
`);

const listMemoriesStmt = db.prepare(`
  SELECT id, content, category, source, created_at, updated_at
  FROM memories
  ORDER BY created_at DESC
  LIMIT ?
`);

const listMemoriesByCategoryStmt = db.prepare(`
  SELECT id, content, category, source, created_at, updated_at
  FROM memories
  WHERE category = ?
  ORDER BY created_at DESC
  LIMIT ?
`);

const deleteMemoryStmt = db.prepare(`
  DELETE FROM memories WHERE id = ?
`);

const insertHistoryStmt = db.prepare(`
  INSERT INTO conversation_history (user_id, role, content) VALUES (?, ?, ?)
`);

const getHistoryStmt = db.prepare(`
  SELECT id, user_id, role, content, created_at
  FROM conversation_history
  WHERE user_id = ?
  ORDER BY created_at DESC
  LIMIT ?
`);

const clearHistoryStmt = db.prepare(`
  DELETE FROM conversation_history WHERE user_id = ?
`);

const countMemoriesStmt = db.prepare(`
  SELECT COUNT(*) AS count FROM memories
`);

// ── Memory functions ─────────────────────────────────────────

export function saveMemory(
    content: string,
    category: string = "general",
    source: string = "conversation"
): Memory {
    const result = insertMemoryStmt.run(content, category, source);
    return {
        id: result.lastInsertRowid as number,
        content,
        category,
        source,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };
}

export function searchMemories(
    query: string,
    limit: number = 5
): Array<Memory & { snippet: string }> {
    try {
        // FTS5 query — wrap terms for prefix matching
        const ftsQuery = query
            .split(/\s+/)
            .filter((t) => t.length > 0)
            .map((t) => `"${t}"*`)
            .join(" ");

        return searchMemoriesStmt.all(ftsQuery, limit) as Array<
            Memory & { snippet: string }
        >;
    } catch {
        // If FTS query fails (e.g., bad syntax), return empty
        return [];
    }
}

export function listRecentMemories(
    limit: number = 10,
    category?: string
): Memory[] {
    if (category) {
        return listMemoriesByCategoryStmt.all(category, limit) as Memory[];
    }
    return listMemoriesStmt.all(limit) as Memory[];
}

export function deleteMemory(id: number): boolean {
    const result = deleteMemoryStmt.run(id);
    return result.changes > 0;
}

export function getMemoryCount(): number {
    const row = countMemoriesStmt.get() as { count: number };
    return row.count;
}

// ── Conversation history functions ───────────────────────────

export function saveConversationTurn(
    userId: number,
    role: string,
    content: string
): void {
    insertHistoryStmt.run(userId, role, content);
}

export function getConversationHistory(
    userId: number,
    limit: number = 20
): HistoryRow[] {
    // Returns in DESC order, reverse to get chronological
    const rows = getHistoryStmt.all(userId, limit) as HistoryRow[];
    return rows.reverse();
}

export function clearConversationHistory(userId: number): void {
    clearHistoryStmt.run(userId);
}
