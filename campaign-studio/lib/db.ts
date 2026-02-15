import Database from "better-sqlite3";
import path from "path";
import type { User, Campaign } from "./types";

const db = new Database(path.join(process.cwd(), "campaign-studio.sqlite"));

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS campaigns (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    thread_id TEXT,
    product_input TEXT NOT NULL,
    campaign_output TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// --- User queries ---
export function createUser(id: string, username: string, passwordHash: string) {
  db.prepare("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)").run(
    id,
    username,
    passwordHash
  );
}

export function getUserByUsername(username: string): User | undefined {
  return db
    .prepare("SELECT * FROM users WHERE username = ?")
    .get(username) as User | undefined;
}

export function getUserById(id: string): User | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as User | undefined;
}

// --- Campaign queries ---
export function createCampaign(
  id: string,
  userId: string,
  productInput: string,
  threadId?: string
) {
  db.prepare(
    "INSERT INTO campaigns (id, user_id, product_input, thread_id) VALUES (?, ?, ?, ?)"
  ).run(id, userId, productInput, threadId || null);
}

export function getCampaign(id: string): Campaign | undefined {
  const row = db.prepare("SELECT * FROM campaigns WHERE id = ?").get(id) as any;
  if (!row) return undefined;

  return {
    ...row,
    product_input: JSON.parse(row.product_input),
    campaign_output: row.campaign_output ? JSON.parse(row.campaign_output) : null,
  };
}

export function getUserCampaigns(userId: string): Campaign[] {
  const rows = db
    .prepare("SELECT * FROM campaigns WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as any[];

  return rows.map(row => ({
    ...row,
    product_input: JSON.parse(row.product_input),
    campaign_output: row.campaign_output ? JSON.parse(row.campaign_output) : null,
  }));
}

export function updateCampaign(
  id: string,
  fields: {
    thread_id?: string;
    campaign_output?: object;
  }
) {
  const updates: string[] = [];
  const values: any[] = [];

  if (fields.thread_id !== undefined) {
    updates.push("thread_id = ?");
    values.push(fields.thread_id);
  }

  if (fields.campaign_output !== undefined) {
    updates.push("campaign_output = ?");
    values.push(JSON.stringify(fields.campaign_output));
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    db.prepare(`UPDATE campaigns SET ${updates.join(", ")} WHERE id = ?`).run(
      ...values,
      id
    );
  }
}

export default db;
