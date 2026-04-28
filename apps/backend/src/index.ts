import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 4000);
const DATABASE_URL = process.env.DATABASE_URL || "";
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret";

const pool = new Pool({ connectionString: DATABASE_URL });

type FieldConfig = {
  name: string;
  type?: "string" | "number" | "boolean" | "date";
  required?: boolean;
  default?: unknown;
};

type EntityConfig = {
  name: string;
  label?: string;
  fields?: FieldConfig[];
  ui?: {
    list?: string[];
    form?: string[];
  };
};

type AppConfig = {
  appName?: string;
  entities?: EntityConfig[];
};

const CONFIG_PATH = path.resolve(process.cwd(), "..", "..", "config", "app.json");

function loadConfig(): AppConfig {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(raw) as AppConfig;
    return parsed || {};
  } catch {
    return { appName: "Config App", entities: [] };
  }
}

function safeIdentifier(value: string) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
    return null;
  }
  return value;
}

function fieldSqlType(field: FieldConfig) {
  switch (field.type) {
    case "number":
      return "numeric";
    case "boolean":
      return "boolean";
    case "date":
      return "timestamptz";
    default:
      return "text";
  }
}

async function ensureSchema(config: AppConfig) {
  await pool.query(`
    create table if not exists users (
      id serial primary key,
      email text unique not null,
      password_hash text not null,
      created_at timestamptz default now()
    );
  `);

  const entities = config.entities || [];
  for (const entity of entities) {
    const table = safeIdentifier(entity.name);
    if (!table) continue;

    await pool.query(`
      create table if not exists ${table} (
        id serial primary key,
        user_id integer references users(id) on delete cascade,
        created_at timestamptz default now()
      );
    `);

    for (const field of entity.fields || []) {
      const column = safeIdentifier(field.name);
      if (!column) continue;
      const type = fieldSqlType(field);
      await pool.query(`alter table ${table} add column if not exists ${column} ${type};`);
    }
  }
}

function getEntity(config: AppConfig, entityName: string) {
  return (config.entities || []).find((e) => e.name === entityName);
}

function filterFields(entity: EntityConfig, data: Record<string, unknown>) {
  const fields = entity.fields || [];
  const allowed = new Set(fields.map((f) => f.name));
  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (allowed.has(key)) filtered[key] = value;
  }
  return filtered;
}

function validateRequired(entity: EntityConfig, data: Record<string, unknown>) {
  const fields = entity.fields || [];
  const missing = fields
    .filter((f) => f.required)
    .filter((f) => data[f.name] === undefined || data[f.name] === null);
  return missing.map((m) => m.name);
}

function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: number; email: string };
    (req as any).user = payload;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
}

app.get("/health", (_req, res) => res.json({ ok: true }));

app.get("/config", (_req, res) => {
  const config = loadConfig();
  res.json(config);
});

app.post("/auth/register", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Email and password required" });
  const hash = await bcrypt.hash(password, 10);
  try {
    const result = await pool.query(
      "insert into users (email, password_hash) values ($1, $2) returning id, email",
      [email, hash]
    );
    const user = result.rows[0];
    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, user });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || "Registration failed" });
  }
});

app.post("/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Email and password required" });
  const result = await pool.query("select * from users where email = $1", [email]);
  const user = result.rows[0];
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });
  const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { id: user.id, email: user.email } });
});

app.use("/api/:entity", authMiddleware);

app.get("/api/:entity", async (req, res) => {
  const config = loadConfig();
  const entity = getEntity(config, req.params.entity);
  if (!entity) return res.status(404).json({ error: "Unknown entity" });
  const table = safeIdentifier(entity.name);
  if (!table) return res.status(400).json({ error: "Invalid entity" });
  const userId = (req as any).user.userId;
  const result = await pool.query(`select * from ${table} where user_id = $1 order by id desc`, [userId]);
  res.json({ data: result.rows });
});

app.post("/api/:entity", async (req, res) => {
  const config = loadConfig();
  const entity = getEntity(config, req.params.entity);
  if (!entity) return res.status(404).json({ error: "Unknown entity" });
  const table = safeIdentifier(entity.name);
  if (!table) return res.status(400).json({ error: "Invalid entity" });

  const filtered = filterFields(entity, req.body || {});
  const missing = validateRequired(entity, filtered);
  if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(", ")}` });

  const columns = Object.keys(filtered);
  const values = Object.values(filtered);
  const userId = (req as any).user.userId;

  const allColumns = ["user_id", ...columns];
  const placeholders = allColumns.map((_, i) => `$${i + 1}`).join(", ");
  const params = [userId, ...values];

  const result = await pool.query(
    `insert into ${table} (${allColumns.join(", ")}) values (${placeholders}) returning *`,
    params
  );

  res.json({ data: result.rows[0] });
});

app.get("/api/:entity/:id", async (req, res) => {
  const config = loadConfig();
  const entity = getEntity(config, req.params.entity);
  if (!entity) return res.status(404).json({ error: "Unknown entity" });
  const table = safeIdentifier(entity.name);
  if (!table) return res.status(400).json({ error: "Invalid entity" });
  const userId = (req as any).user.userId;
  const result = await pool.query(`select * from ${table} where id = $1 and user_id = $2`, [
    req.params.id,
    userId
  ]);
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json({ data: row });
});

app.put("/api/:entity/:id", async (req, res) => {
  const config = loadConfig();
  const entity = getEntity(config, req.params.entity);
  if (!entity) return res.status(404).json({ error: "Unknown entity" });
  const table = safeIdentifier(entity.name);
  if (!table) return res.status(400).json({ error: "Invalid entity" });

  const filtered = filterFields(entity, req.body || {});
  const columns = Object.keys(filtered);
  if (!columns.length) return res.status(400).json({ error: "No valid fields to update" });

  const setSql = columns.map((c, i) => `${c} = $${i + 1}`).join(", ");
  const values = Object.values(filtered);
  const userId = (req as any).user.userId;

  const result = await pool.query(
    `update ${table} set ${setSql} where id = $${columns.length + 1} and user_id = $$${
      columns.length + 2
    } returning *`,
    [...values, req.params.id, userId]
  );

  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json({ data: row });
});

app.delete("/api/:entity/:id", async (req, res) => {
  const config = loadConfig();
  const entity = getEntity(config, req.params.entity);
  if (!entity) return res.status(404).json({ error: "Unknown entity" });
  const table = safeIdentifier(entity.name);
  if (!table) return res.status(400).json({ error: "Invalid entity" });
  const userId = (req as any).user.userId;
  const result = await pool.query(`delete from ${table} where id = $1 and user_id = $2 returning *`, [
    req.params.id,
    userId
  ]);
  if (!result.rows[0]) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});

async function start() {
  await ensureSchema(loadConfig());
  app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start", error);
  process.exit(1);
});
