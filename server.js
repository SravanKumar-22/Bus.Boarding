const express = require('express');
const path = require('path');
const QRCode = require('qrcode');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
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

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const clean = (v) => String(v ?? '').trim();
const getEmp = db.prepare('SELECT * FROM employees WHERE emp_id = ?');

app.post('/api/employees', async (req, res) => {
  try {
    const name = clean(req.body.name), empId = clean(req.body.emp_id).toUpperCase(), phone = clean(req.body.phone);
    if (!name || !empId || !phone) return res.status(400).json({ error: 'Employee Name, Employee ID and Contact Number are mandatory.' });
    if (!/^[A-Z0-9\-_/]{2,20}$/.test(empId)) return res.status(400).json({ error: 'Enter a valid Employee ID (letters, numbers, - _ / only).' });
    if (!/^[0-9+\-\s]{7,15}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid contact number.' });

    const existing = getEmp.get(empId);
    if (existing) return res.status(409).json({ error: `${existing.name} and Employee ID ${existing.emp_id} already registered.` });

    db.prepare('INSERT INTO employees (emp_id, name, phone) VALUES (?,?,?)').run(empId, name, phone);
    const qr = await QRCode.toDataURL(empId, { width: 320, margin: 2, color: { dark: '#0a2a5e', light: '#ffffff' } });
    res.status(201).json({ emp_id: empId, name, qr });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error.' });
  }
});

app.get('/api/employees/:id', (req, res) => {
  const p = getEmp.get(clean(req.params.id).toUpperCase());
  if (!p) return res.status(404).json({ error: 'Invalid QR: employee not found.' });
  res.json(p);
});

app.post('/api/employees/:id/board', (req, res) => {
  const id = clean(req.params.id).toUpperCase();
  const p = getEmp.get(id);
  if (!p) return res.status(404).json({ error: 'Invalid QR: employee not found.' });
  if (p.boarded) return res.status(409).json({ error: `${p.name} has already boarded the bus.`, employee: p });
  db.prepare("UPDATE employees SET boarded=1, boarded_at=datetime('now') WHERE emp_id=?").run(id);
  res.json(getEmp.get(id));
});

app.post('/api/drop', (req, res) => {
  db.exec('UPDATE employees SET boarded = 0, boarded_at = NULL');
  res.json({ ok: true });
});

app.get('/api/dashboard', (req, res) => {
  const s = db.prepare('SELECT COUNT(*) total, COALESCE(SUM(boarded),0) boarded FROM employees').get();
  const employees = db.prepare('SELECT emp_id, name, phone, boarded, boarded_at FROM employees ORDER BY boarded DESC, name').all();
  res.json({ total: s.total, boarded: s.boarded, pending: s.total - s.boarded, employees });
});

app.listen(PORT, () => console.log(`Running at http://localhost:${PORT}`));
