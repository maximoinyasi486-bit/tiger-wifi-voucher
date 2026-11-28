require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) {
  console.error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in .env');
  process.exit(1);
}
const existing = db.prepare('SELECT id FROM admins WHERE email = ?').get(email);
if (!existing) {
  db.prepare('INSERT INTO admins (email, password_hash) VALUES (?, ?)').run(email, bcrypt.hashSync(password, 12));
  console.log('Initial admin created:', email);
} else console.log('Admin already exists:', email);

const count = db.prepare('SELECT COUNT(*) AS count FROM plans').get().count;
if (!count) {
  const insert = db.prepare('INSERT INTO plans (name, price_tzs, duration_minutes, device_limit) VALUES (?, ?, ?, ?)');
  const seed = db.transaction(() => {
    insert.run('1 Hour', 500, 60, 1);
    insert.run('6 Hours', 1000, 360, 1);
    insert.run('24 Hours', 2000, 1440, 2);
  });
  seed();
  console.log('Sample plans created.');
}
