const express = require("express");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json());
app.use(express.static("public"));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const SECRET = process.env.JWT_SECRET;

// Tables auto create avtayi
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Applied',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  console.log("Tables ready");
}

// Login check middleware
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.replace("Bearer ", "");
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Please login" });
  }
}

// Register
app.post("/api/register", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 6)
    return res.status(400).json({ error: "Email and password (min 6 chars) required" });
  try {
    const hash = await bcrypt.hash(password, 10);
    const r = await pool.query(
      "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id",
      [email.toLowerCase(), hash]
    );
    const token = jwt.sign({ id: r.rows[0].id }, SECRET, { expiresIn: "7d" });
    res.json({ token });
  } catch (e) {
    res.status(400).json({ error: "Email already registered" });
  }
});

// Login
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  const r = await pool.query("SELECT * FROM users WHERE email = $1", [(email || "").toLowerCase()]);
  const user = r.rows[0];
  if (!user || !(await bcrypt.compare(password || "", user.password)))
    return res.status(400).json({ error: "Wrong email or password" });
  const token = jwt.sign({ id: user.id }, SECRET, { expiresIn: "7d" });
  res.json({ token });
});

// Jobs list (search + filter)
app.get("/api/jobs", auth, async (req, res) => {
  const { status, q } = req.query;
  let sql = "SELECT * FROM jobs WHERE user_id = $1";
  const params = [req.user.id];
  if (status) { params.push(status); sql += ` AND status = $${params.length}`; }
  if (q) { params.push(`%${q}%`); sql += ` AND (company ILIKE $${params.length} OR role ILIKE $${params.length})`; }
  sql += " ORDER BY created_at DESC";
  const r = await pool.query(sql, params);
  res.json(r.rows);
});

// Add job
app.post("/api/jobs", auth, async (req, res) => {
  const { company, role, status } = req.body;
  if (!company || !role) return res.status(400).json({ error: "Company and role required" });
  const r = await pool.query(
    "INSERT INTO jobs (user_id, company, role, status) VALUES ($1, $2, $3, $4) RETURNING *",
    [req.user.id, company, role, status || "Applied"]
  );
  res.json(r.rows[0]);
});

// Update job
app.put("/api/jobs/:id", auth, async (req, res) => {
  const { company, role, status } = req.body;
  const r = await pool.query(
    `UPDATE jobs SET company = COALESCE($1, company), role = COALESCE($2, role), status = COALESCE($3, status)
     WHERE id = $4 AND user_id = $5 RETURNING *`,
    [company, role, status, req.params.id, req.user.id]
  );
  res.json(r.rows[0] || {});
});

// Delete job
app.delete("/api/jobs/:id", auth, async (req, res) => {
  await pool.query("DELETE FROM jobs WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  res.json({ ok: true });
});

// Dashboard stats
app.get("/api/stats", auth, async (req, res) => {
  const r = await pool.query(
    "SELECT status, COUNT(*)::int AS count FROM jobs WHERE user_id = $1 GROUP BY status",
    [req.user.id]
  );
  res.json(r.rows);
});

initDB()
  .then(() => app.listen(process.env.PORT || 3000, () => console.log("Server running")))
  .catch(err => { console.error(err); process.exit(1); });
