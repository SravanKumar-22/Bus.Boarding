const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;

// Coordinator area lives under a private link: /bus-coordinator/<COORDINATOR_PATH>
let SLUG = process.env.COORDINATOR_PATH || '';
if (!/^[A-Za-z0-9_-]{16,}$/.test(SLUG)) {
  if (SLUG) console.warn('WARNING: COORDINATOR_PATH must be 16+ characters (letters, numbers, - or _). Ignoring it.');
  else console.warn('WARNING: COORDINATOR_PATH is not set. A random link was generated and will change on every restart.');
  SLUG = crypto.randomBytes(18).toString('base64url');
}
const BASE = `/bus-coordinator/${SLUG}`;
const page = (f) => fs.readFileSync(path.join(__dirname, 'coordinator', f), 'utf8').split('__BASE__').join(BASE);
const homeHtml = page('home.html');
const employeeHtml = fs.readFileSync(path.join(__dirname, 'pages', 'employee-details.html'), 'utf8');
const operatorHtml = page('operator.html');

const db = new DatabaseSync(path.join(__dirname, 'attendance.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS employees (
  emp_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  boarded INTEGER NOT NULL DEFAULT 0,
  boarded_at TEXT
);`);

const clean = (v) => String(v ?? '').trim();
const getEmp = db.prepare('SELECT * FROM employees WHERE emp_id = ?');

const app = express();
app.use(express.json());

// ---- Public: employee registration only
app.get('/', (req, res) => res.redirect('/employee-details'));
app.get(['/passenger', '/passenger/'], (req, res) => res.redirect('/employee-details')); // old link
app.get('/employee-details', (req, res) => res.type('html').send(employeeHtml));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/employees', async (req, res) => {
  try {
    const name = clean(req.body.name), empId = clean(req.body.emp_id).toUpperCase(), phone = clean(req.body.phone);
    if (!name || !empId || !phone) return res.status(400).json({ error: 'Employee Name, Employee ID and Contact Number are mandatory.' });
    if (!/^[A-Z0-9\-_/]{2,20}$/.test(empId)) return res.status(400).json({ error: 'Enter a valid Employee ID (letters, numbers, - _ / only).' });
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Contact number must be exactly 10 digits.' });

    const existing = getEmp.get(empId);
    if (existing) return res.status(409).json({ error: `${existing.name} and Employee ID ${existing.emp_id} already registered.`, existing: { name: existing.name, emp_id: existing.emp_id } });

    db.prepare('INSERT INTO employees (emp_id, name, phone) VALUES (?,?,?)').run(empId, name, phone);
    const qr = await QRCode.toDataURL(empId, { width: 320, margin: 2, color: { dark: '#18206e', light: '#ffffff' } });
    res.status(201).json({ emp_id: empId, name, qr });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error.' });
  }
});

// ---- Coordinator area (pages + APIs) under the private link
const coord = express.Router();
coord.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' });
  next();
});
coord.get('/', (req, res) => res.type('html').send(operatorHtml));   // Bus Coordinator page
coord.get('/home', (req, res) => res.type('html').send(homeHtml));    // home page with both boxes

coord.get('/api/employees/:id', (req, res) => {
  const p = getEmp.get(clean(req.params.id).toUpperCase());
  if (!p) return res.status(404).json({ error: 'Invalid QR: employee not found.' });
  res.json(p);
});

coord.post('/api/employees/:id/board', (req, res) => {
  const id = clean(req.params.id).toUpperCase();
  const p = getEmp.get(id);
  if (!p) return res.status(404).json({ error: 'Invalid QR: employee not found.' });
  if (p.boarded) return res.status(409).json({ error: `${p.name} has already boarded the bus.`, employee: p });
  db.prepare("UPDATE employees SET boarded=1, boarded_at=datetime('now') WHERE emp_id=?").run(id);
  res.json(getEmp.get(id));
});

coord.post('/api/employees/:id/drop', (req, res) => {
  const id = clean(req.params.id).toUpperCase();
  const p = getEmp.get(id);
  if (!p) return res.status(404).json({ error: 'Employee not found.' });
  if (!p.boarded) return res.status(409).json({ error: `${p.name} is not boarded.` });
  db.prepare('UPDATE employees SET boarded=0, boarded_at=NULL WHERE emp_id=?').run(id);
  res.json(getEmp.get(id));
});

coord.post('/api/drop', (req, res) => {
  db.exec('UPDATE employees SET boarded = 0, boarded_at = NULL');
  res.json({ ok: true });
});

coord.post('/api/records/clear', (req, res) => {
  db.exec('DELETE FROM employees');
  db.exec('VACUUM'); // rewrite the file so deleted rows do not linger
  res.json({ ok: true });
});

coord.get('/api/dashboard', (req, res) => {
  const s = db.prepare('SELECT COUNT(*) total, COALESCE(SUM(boarded),0) boarded FROM employees').get();
  const employees = db.prepare('SELECT emp_id, name, phone, boarded, boarded_at FROM employees ORDER BY name').all();
  res.json({ total: s.total, boarded: s.boarded, pending: s.total - s.boarded, employees });
});

app.use(BASE, coord);

app.listen(PORT, () => {
  const site = process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
  console.log(`Employee Details:  ${site}/employee-details`);
  console.log(`Bus Coordinator:   ${site}${BASE}`);
  console.log(`Home (both boxes): ${site}${BASE}/home`);
});
