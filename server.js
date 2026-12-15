const express = require("express");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json());
app.use(express.static("public"));

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const SECRET = process.env.JWT_SECRET;
const STATUSES = ["Applied", "Viewed", "Shortlisted", "Rejected"];

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'candidate';
    CREATE TABLE IF NOT EXISTS jobs (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      company TEXT NOT NULL, role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Applied', created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS postings (
      id SERIAL PRIMARY KEY, recruiter_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL, company TEXT NOT NULL, location TEXT NOT NULL,
      salary TEXT, skills TEXT, description TEXT, created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS applications (
      id SERIAL PRIMARY KEY, posting_id INTEGER REFERENCES postings(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      resume TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Applied',
      created_at TIMESTAMP DEFAULT NOW(), UNIQUE (posting_id, user_id)
    );
  `);
}

// Errors vachina server crash avvakunda
const safe = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  res.status(500).json({ error: "Something went wrong" });
});

function auth(req, res, next) {
  try {
    req.user = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Please login" });
  }
}

const recruiter = (req, res, next) =>
  req.user.role === "recruiter" ? next() : res.status(403).json({ error: "Recruiters only" });

const sign = u => ({ token: jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: "7d" }), role: u.role });

app.post("/api/register", safe(async (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password || password.length < 6)
    return res.status(400).json({ error: "Email and password (min 6 chars) required" });
  const r = await pool.query(
    "INSERT INTO users (email, password, role) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, role",
    [email.toLowerCase(), await bcrypt.hash(password, 10), role === "recruiter" ? "recruiter" : "candidate"]
  );
  if (!r.rows[0]) return res.status(400).json({ error: "Email already registered" });
  res.json(sign(r.rows[0]));
}));

app.post("/api/login", safe(async (req, res) => {
  const { email, password } = req.body;
  const r = await pool.query("SELECT * FROM users WHERE email = $1", [(email || "").toLowerCase()]);
  const u = r.rows[0];
  if (!u || !(await bcrypt.compare(password || "", u.password)))
    return res.status(400).json({ error: "Wrong email or password" });
  res.json(sign(u));
}));

// Job postings
app.get("/api/postings", auth, safe(async (req, res) => {
  const r = await pool.query(
    "SELECT *, (recruiter_id = $1) AS mine FROM postings ORDER BY created_at DESC", [req.user.id]);
  res.json(r.rows);
}));

app.post("/api/postings", auth, recruiter, safe(async (req, res) => {
  const { title, company, location, salary, skills, description } = req.body;
  if (!title || !company || !location)
    return res.status(400).json({ error: "Title, company and location required" });
  const r = await pool.query(
    `INSERT INTO postings (recruiter_id, title, company, location, salary, skills, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [req.user.id, title, company, location, salary, skills, description]);
  res.json(r.rows[0]);
}));

app.delete("/api/postings/:id", auth, recruiter, safe(async (req, res) => {
  await pool.query("DELETE FROM postings WHERE id = $1 AND recruiter_id = $2", [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

// Apply + applications
app.post("/api/postings/:id/apply", auth, safe(async (req, res) => {
  if (req.user.role === "recruiter") return res.status(403).json({ error: "Candidates only" });
  const resume = (req.body.resume || "").trim();
  if (!/^https?:\/\//i.test(resume)) return res.status(400).json({ error: "Enter a valid resume link" });
  const r = await pool.query(
    "INSERT INTO applications (posting_id, user_id, resume) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
    [req.params.id, req.user.id, resume]);
  if (!r.rows[0]) return res.status(400).json({ error: "You already applied" });
  res.json({ ok: true });
}));

app.get("/api/applications", auth, safe(async (req, res) => {
  const who = req.user.role === "recruiter" ? "p.recruiter_id" : "a.user_id";
  const r = await pool.query(
    `SELECT a.id, a.posting_id, a.status, a.resume, p.title, p.company, u.email
     FROM applications a JOIN postings p ON p.id = a.posting_id JOIN users u ON u.id = a.user_id
     WHERE ${who} = $1 ORDER BY a.created_at DESC`, [req.user.id]);
  res.json(r.rows);
}));

app.put("/api/applications/:id", auth, recruiter, safe(async (req, res) => {
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: "Invalid status" });
  await pool.query(
    `UPDATE applications a SET status = $1 FROM postings p
     WHERE a.id = $2 AND p.id = a.posting_id AND p.recruiter_id = $3`,
    [req.body.status, req.params.id, req.user.id]);
  res.json({ ok: true });
}));

// Personal tracker (paatha features)
app.get("/api/jobs", auth, safe(async (req, res) => {
  const { status, q } = req.query;
  let sql = "SELECT * FROM jobs WHERE user_id = $1";
  const params = [req.user.id];
  if (status) { params.push(status); sql += ` AND status = $${params.length}`; }
  if (q) { params.push(`%${q}%`); sql += ` AND (company ILIKE $${params.length} OR role ILIKE $${params.length})`; }
  res.json((await pool.query(sql + " ORDER BY created_at DESC", params)).rows);
}));

app.post("/api/jobs", auth, safe(async (req, res) => {
  const { company, role, status } = req.body;
  if (!company || !role) return res.status(400).json({ error: "Company and role required" });
  const r = await pool.query(
    "INSERT INTO jobs (user_id, company, role, status) VALUES ($1,$2,$3,$4) RETURNING *",
    [req.user.id, company, role, status || "Applied"]);
  res.json(r.rows[0]);
}));

app.put("/api/jobs/:id", auth, safe(async (req, res) => {
  const { company, role, status } = req.body;
  const r = await pool.query(
    `UPDATE jobs SET company = COALESCE($1, company), role = COALESCE($2, role), status = COALESCE($3, status)
     WHERE id = $4 AND user_id = $5 RETURNING *`,
    [company, role, status, req.params.id, req.user.id]);
  res.json(r.rows[0] || {});
}));

app.delete("/api/jobs/:id", auth, safe(async (req, res) => {
  await pool.query("DELETE FROM jobs WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

app.get("/api/stats", auth, safe(async (req, res) => {
  const r = await pool.query(
    "SELECT status, COUNT(*)::int AS count FROM jobs WHERE user_id = $1 GROUP BY status", [req.user.id]);
  res.json(r.rows);
}));

initDB()
  .then(() => app.listen(process.env.PORT || 3000, () => console.log("Server running")))
  .catch(e => { console.error(e); process.exit(1); });
