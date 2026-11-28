require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const path = require('node:path');
const db = require('./db');
const { requireAuth } = require('./security');
const { provisionVoucher } = require('./integrations/mikrotik');
const { initiatePayment } = require('./integrations/payments');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters');
}
const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.NODE_ENV === 'production' ? (process.env.PUBLIC_BASE_URL || false) : true }));
app.use(express.json({ limit: '20kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'Tiger WiFi Voucher' }));

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Email and password are required' });
  const admin = db.prepare('SELECT * FROM admins WHERE email = ?').get(email.toLowerCase().trim());
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) return res.status(401).json({ error: 'Invalid email or password' });
  const token = jwt.sign({ id: admin.id, email: admin.email, role: admin.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, admin: { id: admin.id, email: admin.email, role: admin.role } });
});

app.get('/api/plans', (_req, res) => {
  res.json(db.prepare('SELECT id, name, price_tzs, duration_minutes, device_limit FROM plans WHERE is_active = 1 ORDER BY price_tzs').all());
});

app.get('/api/admin/summary', requireAuth, (_req, res) => {
  const vouchers = db.prepare("SELECT COUNT(*) AS total, SUM(status = 'unused') AS unused, SUM(status = 'used') AS used FROM vouchers").get();
  const payments = db.prepare("SELECT COUNT(*) AS transactions, COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_tzs ELSE 0 END), 0) AS revenue_tzs FROM payments").get();
  res.json({ vouchers, payments });
});

app.get('/api/admin/plans', requireAuth, (_req, res) => res.json(db.prepare('SELECT * FROM plans ORDER BY id DESC').all()));
app.post('/api/admin/plans', requireAuth, (req, res) => {
  const { name, price_tzs, duration_minutes, device_limit = 1 } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || !Number.isInteger(price_tzs) || price_tzs < 0 || !Number.isInteger(duration_minutes) || duration_minutes < 1 || !Number.isInteger(device_limit) || device_limit < 1) return res.status(400).json({ error: 'Invalid plan details' });
  const result = db.prepare('INSERT INTO plans (name, price_tzs, duration_minutes, device_limit) VALUES (?, ?, ?, ?)').run(name.trim(), price_tzs, duration_minutes, device_limit);
  res.status(201).json(db.prepare('SELECT * FROM plans WHERE id = ?').get(result.lastInsertRowid));
});

app.get('/api/admin/vouchers', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT v.*, p.name AS plan_name FROM vouchers v JOIN plans p ON p.id = v.plan_id ORDER BY v.id DESC LIMIT 500').all());
});
app.post('/api/admin/vouchers', requireAuth, async (req, res) => {
  const { plan_id, quantity = 1 } = req.body || {};
  if (!Number.isInteger(plan_id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) return res.status(400).json({ error: 'Choose a plan and quantity from 1 to 100' });
  const plan = db.prepare('SELECT * FROM plans WHERE id = ? AND is_active = 1').get(plan_id);
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  const created = [];
  try {
    for (let i = 0; i < quantity; i++) {
      const code = crypto.randomBytes(5).toString('hex').toUpperCase();
      const result = await provisionVoucher({ code, plan });
      if (!result.provisioned) throw new Error('Voucher provisioning failed');
      db.prepare('INSERT INTO vouchers (code, plan_id) VALUES (?, ?)').run(code, plan.id);
      created.push({ code, plan: plan.name, status: 'unused', router_mode: result.mode });
    }
    res.status(201).json({ created });
  } catch (error) {
    res.status(502).json({ error: error.message, created });
  }
});

app.post('/api/payments/initiate', async (req, res) => {
  const { provider, phone, plan_id } = req.body || {};
  if (!['mpesa', 'tigopesa', 'airtelmoney'].includes(provider) || typeof phone !== 'string' || !/^\+?[0-9]{9,15}$/.test(phone) || !Number.isInteger(plan_id)) return res.status(400).json({ error: 'Valid provider, phone and plan are required' });
  const plan = db.prepare('SELECT * FROM plans WHERE id = ? AND is_active = 1').get(plan_id);
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  const reference = `TIG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  try {
    const result = await initiatePayment({ provider, phone, amount: plan.price_tzs, reference });
    db.prepare('INSERT INTO payments (reference, phone, plan_id, amount_tzs, provider, status) VALUES (?, ?, ?, ?, ?, ?)').run(reference, phone, plan.id, plan.price_tzs, provider, result.status);
    res.status(202).json({ reference, status: result.status, message: result.message || 'Payment request created' });
  } catch (error) { res.status(503).json({ error: error.message }); }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Tiger WiFi Voucher API listening on :${port}`));
