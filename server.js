const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'apjame039@gmail.com').trim().toLowerCase();
const ADMIN_PASS = (process.env.ADMIN_PASS || '0949124768').trim();
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update(ADMIN_EMAIL + ':' + ADMIN_PASS + ':bangjames-secret').digest('hex');

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'bookings.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

let pgPool = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
  });
}

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getBangkokNow() {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now);
  return { date: dateFmt, time: timeFmt };
}

function defaultSeedBookings() {
  const today = getBangkokNow().date;
  return [
    {
      id: 'Q-001',
      modelId: 'pcx',
      modelName: 'Honda PCX',
      submodel: 'PCX 160 (eSP+ 4V)',
      serviceNames: ['รีแมพกล่องเดิม Stage 1 (รถเดิม-ท่อผ่า)', 'ไล่เม็ด ขูดชาม เช็คสายพาน & ชุดคลัตช์'],
      totalPrice: 3300,
      extraFee: 0,
      extraNote: '',
      paymentMethod: 'transfer',
      specNote: '',
      totalDuration: 90,
      date: today,
      time: '14:00',
      customerName: 'พี่บอย',
      customerPhone: '081-234-5678',
      plate: '2กท 4512',
      note: 'ท่อผ่าหมก อยากได้ต้นจัด',
      status: 'done',
      createdAt: new Date().toISOString()
    },
    {
      id: 'Q-002',
      modelId: 'giorno',
      modelName: 'Honda Giorno+',
      submodel: 'Giorno+ 125 ABS',
      serviceNames: ['รีแมพจูนสำหรับลูก 60mm+'],
      totalPrice: 1800,
      extraFee: 0,
      extraNote: '',
      paymentMethod: '',
      specNote: '',
      totalDuration: 60,
      date: today,
      time: '15:00',
      customerName: 'น้องมายด์',
      customerPhone: '089-777-8899',
      plate: '8ขค 1029',
      note: 'ขอจูนประหยัด + ลื่นๆ',
      status: 'in_progress',
      createdAt: new Date().toISOString()
    },
    {
      id: 'Q-003',
      modelId: 'wave',
      modelName: 'Honda Wave',
      submodel: 'Wave 125i LED (2023+)',
      serviceNames: ['รีแมพกล่องเดิม Stage 1 (รถเดิม-ท่อผ่า)', 'ตั้งโซ่-สเตอร์ & ตรวจเช็คชุดขับเคลื่อน'],
      totalPrice: 1550,
      extraFee: 0,
      extraNote: '',
      paymentMethod: '',
      specNote: '',
      totalDuration: 70,
      date: today,
      time: '13:00',
      customerName: 'ช่างเจ',
      customerPhone: '092-555-1212',
      plate: '1กง 7788',
      note: '',
      status: 'waiting',
      createdAt: new Date().toISOString()
    }
  ];
}

function ensureLocalFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultSeedBookings(), null, 2), 'utf-8');
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ bookingOpen: true, closedDates: [] }, null, 2), 'utf-8');
  }
}

async function initDb() {
  if (!pgPool) {
    ensureLocalFiles();
    return;
  }
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS shop_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL
    );
  `);
  const res = await pgPool.query('SELECT COUNT(*)::int AS cnt FROM bookings');
  if (res.rows[0].cnt === 0) {
    for (const b of defaultSeedBookings()) {
      await pgPool.query('INSERT INTO bookings (id, data) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [b.id, JSON.stringify(b)]);
    }
  }
  await pgPool.query(
    `INSERT INTO shop_settings (key, value) VALUES ('shop_state', $1) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ bookingOpen: true, closedDates: [] })]
  );
}

async function readBookings() {
  if (!pgPool) {
    ensureLocalFiles();
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  const res = await pgPool.query('SELECT data FROM bookings ORDER BY created_at ASC, id ASC');
  return res.rows.map(r => r.data);
}

async function writeBooking(booking) {
  if (!pgPool) {
    const all = await readBookings();
    const idx = all.findIndex(x => x.id === booking.id);
    if (idx >= 0) all[idx] = booking;
    else all.push(booking);
    const tmpFile = DATA_FILE + '.tmp';
    fs.writeFileSync(tmpFile, JSON.stringify(all, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
    return;
  }
  await pgPool.query(
    'INSERT INTO bookings (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data',
    [booking.id, JSON.stringify(booking)]
  );
}

async function readShopState() {
  if (!pgPool) {
    ensureLocalFiles();
    try {
      const s = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
      return {
        bookingOpen: s.bookingOpen !== false,
        closedDates: Array.isArray(s.closedDates) ? s.closedDates : []
      };
    } catch {
      return { bookingOpen: true, closedDates: [] };
    }
  }
  const res = await pgPool.query("SELECT value FROM shop_settings WHERE key = 'shop_state'");
  if (res.rows.length === 0) return { bookingOpen: true, closedDates: [] };
  const s = res.rows[0].value || {};
  return {
    bookingOpen: s.bookingOpen !== false,
    closedDates: Array.isArray(s.closedDates) ? s.closedDates : []
  };
}

async function writeShopState(nextState) {
  const clean = {
    bookingOpen: nextState.bookingOpen !== false,
    closedDates: Array.isArray(nextState.closedDates) ? Array.from(new Set(nextState.closedDates.map(String))).sort() : []
  };
  if (!pgPool) {
    ensureLocalFiles();
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(clean, null, 2), 'utf-8');
    return clean;
  }
  await pgPool.query(
    `INSERT INTO shop_settings (key, value) VALUES ('shop_state', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify(clean)]
  );
  return clean;
}

function normalizeDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function maskPhone(phone) {
  const d = normalizeDigits(phone);
  if (d.length < 7) return phone ? '***' : '-';
  return `${d.slice(0, 3)}-xxx-${d.slice(-4)}`;
}

function hashPhone(phone) {
  const d = normalizeDigits(phone);
  if (!d) return '';
  return crypto.createHash('sha256').update(d).digest('hex').slice(0, 16);
}

function sanitizePublicBooking(b) {
  const d = normalizeDigits(b.customerPhone);
  return {
    id: b.id,
    modelId: b.modelId,
    modelName: b.modelName,
    submodel: b.submodel,
    serviceNames: b.serviceNames,
    totalPrice: b.totalPrice,
    extraFee: b.extraFee || 0,
    extraNote: b.extraNote || '',
    totalDuration: b.totalDuration || 0,
    date: b.date,
    time: b.time,
    customerName: b.customerName,
    customerPhone: maskPhone(b.customerPhone),
    phoneTail: d.slice(-4),
    phoneHash: hashPhone(b.customerPhone),
    plate: b.plate || '',
    note: b.note || '',
    isWalkIn: Boolean(b.isWalkIn),
    status: b.status,
    createdAt: b.createdAt
  };
}

function createAdminToken(email) {
  const payload = Buffer.from(JSON.stringify({ email, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function isAdminRequest(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return verifyAdminToken(token);
}

function requireAdmin(req, res, next) {
  if (!isAdminRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: pgPool ? 'postgres' : 'json', timestamp: new Date().toISOString() });
});

app.get('/api/config', async (req, res) => {
  const qrTick = Math.floor(Date.now() / 60000);
  const shopState = await readShopState();
  res.json({
    qrTick,
    refreshIntervalSec: 60,
    shopState,
    serverTime: new Date().toISOString()
  });
});

app.get('/api/bookings', async (req, res) => {
  const bookings = await readBookings();
  const shopState = await readShopState();
  const isAdmin = isAdminRequest(req);
  res.json({
    bookings: isAdmin ? bookings : bookings.map(sanitizePublicBooking),
    shopState
  });
});

app.post('/api/bookings', async (req, res) => {
  const b = req.body || {};
  if (!b.modelId || !b.submodel || !Array.isArray(b.serviceNames) || b.serviceNames.length === 0 || !b.date || !b.time || !b.customerName || !b.customerPhone) {
    return res.status(400).json({ error: 'ข้อมูลการจองไม่ครบถ้วน' });
  }

  const shopState = await readShopState();
  if (!shopState.bookingOpen) {
    return res.status(403).json({ error: 'ขณะนี้ร้านปิดรับจองคิวชั่วคราว' });
  }
  if (shopState.closedDates.includes(String(b.date))) {
    return res.status(403).json({ error: 'วันที่เลือกเป็นวันหยุดร้าน กรุณาเลือกวันอื่น' });
  }

  const bkk = getBangkokNow();
  if (String(b.date) < bkk.date || (String(b.date) === bkk.date && String(b.time) <= bkk.time)) {
    return res.status(400).json({ error: 'ช่วงเวลานี้เลยเวลาแล้ว กรุณาเลือกรอบเวลาถัดไป' });
  }

  const bookings = await readBookings();
  const slotTaken = bookings.some(x => x.date === b.date && x.time === b.time && x.status !== 'cancelled');
  if (slotTaken) {
    return res.status(409).json({ error: 'ช่วงเวลานี้ถูกจองแล้ว กรุณาเลือกเวลาอื่น' });
  }

  const maxNum = bookings.reduce((max, item) => {
    const m = /^Q-(\d+)$/.exec(item.id || '');
    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, 0);
  const nextId = `Q-${String(maxNum + 1).padStart(3, '0')}`;

  const newBooking = {
    id: nextId,
    modelId: String(b.modelId),
    modelName: String(b.modelName || ''),
    submodel: String(b.submodel),
    serviceNames: b.serviceNames.map(String),
    totalPrice: Number(b.totalPrice) || 0,
    extraFee: 0,
    extraNote: '',
    paymentMethod: '',
    specNote: '',
    totalDuration: Number(b.totalDuration) || 0,
    date: String(b.date),
    time: String(b.time),
    customerName: String(b.customerName).trim(),
    customerPhone: String(b.customerPhone).trim(),
    plate: String(b.plate || '').trim(),
    note: String(b.note || '').trim(),
    isWalkIn: false,
    status: 'waiting',
    createdAt: new Date().toISOString()
  };

  await writeBooking(newBooking);
  res.status(201).json({ booking: newBooking });
});

app.post('/api/bookings/:id/cancel', async (req, res) => {
  const { id } = req.params;
  const { phone } = req.body || {};
  const inputDigits = normalizeDigits(phone);
  if (!inputDigits) {
    return res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์ที่ใช้จอง' });
  }

  const bookings = await readBookings();
  const target = bookings.find(x => x.id === id);
  if (!target) {
    return res.status(404).json({ error: 'ไม่พบคิวที่ระบุ' });
  }
  if (target.status === 'done' || target.status === 'cancelled') {
    return res.status(400).json({ error: 'ไม่สามารถยกเลิกคิวที่เสร็จแล้วหรือยกเลิกไปแล้วได้' });
  }
  if (normalizeDigits(target.customerPhone) !== inputDigits) {
    return res.status(403).json({ error: 'เบอร์โทรศัพท์ไม่ตรงกับข้อมูลที่จองไว้' });
  }

  target.status = 'cancelled';
  await writeBooking(target);
  res.json({ booking: sanitizePublicBooking(target) });
});

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (String(email || '').trim().toLowerCase() === ADMIN_EMAIL && String(password || '').trim() === ADMIN_PASS) {
    return res.json({ token: createAdminToken(ADMIN_EMAIL), email: ADMIN_EMAIL });
  }
  return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
});

app.patch('/api/admin/shop-state', requireAdmin, async (req, res) => {
  const current = await readShopState();
  const { bookingOpen, closedDates } = req.body || {};
  const next = {
    bookingOpen: typeof bookingOpen === 'boolean' ? bookingOpen : current.bookingOpen,
    closedDates: Array.isArray(closedDates) ? closedDates : current.closedDates
  };
  const saved = await writeShopState(next);
  res.json({ shopState: saved });
});

app.post('/api/admin/bookings', requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!b.modelId || !b.submodel || !b.customerName) {
    return res.status(400).json({ error: 'กรุณากรอกรุ่นรถและชื่อลูกค้า' });
  }
  const bkk = getBangkokNow();
  const bookings = await readBookings();
  const maxNum = bookings.reduce((max, item) => {
    const m = /^Q-(\d+)$/.exec(item.id || '');
    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, 0);
  const nextId = `Q-${String(maxNum + 1).padStart(3, '0')}`;

  const allowedStatus = new Set(['waiting', 'in_progress', 'done']);
  const status = allowedStatus.has(b.status) ? b.status : 'in_progress';
  const allowedPay = new Set(['', 'cash', 'transfer']);
  const paymentMethod = allowedPay.has(b.paymentMethod) ? b.paymentMethod : '';

  const newBooking = {
    id: nextId,
    modelId: String(b.modelId),
    modelName: String(b.modelName || ''),
    submodel: String(b.submodel),
    serviceNames: Array.isArray(b.serviceNames) && b.serviceNames.length > 0 ? b.serviceNames.map(String) : ['งานหน้าร้าน (Walk-in)'],
    totalPrice: Math.max(0, Math.round(Number(b.totalPrice) || 0)),
    extraFee: Math.max(0, Math.round(Number(b.extraFee) || 0)),
    extraNote: String(b.extraNote || '').trim(),
    paymentMethod,
    specNote: String(b.specNote || '').trim(),
    totalDuration: Number(b.totalDuration) || 45,
    date: String(b.date || bkk.date),
    time: String(b.time || bkk.time),
    customerName: String(b.customerName).trim(),
    customerPhone: String(b.customerPhone || 'หน้าร้าน').trim(),
    plate: String(b.plate || '').trim(),
    note: String(b.note || '').trim(),
    isWalkIn: true,
    status,
    createdAt: new Date().toISOString()
  };

  await writeBooking(newBooking);
  res.status(201).json({ booking: newBooking });
});

app.patch('/api/bookings/:id/status', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { status, extraFee, extraNote, paymentMethod, specNote } = req.body || {};
  const allowed = new Set(['waiting', 'in_progress', 'done', 'cancelled']);
  if (!allowed.has(status)) {
    return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
  }

  const bookings = await readBookings();
  const target = bookings.find(x => x.id === id);
  if (!target) {
    return res.status(404).json({ error: 'ไม่พบคิวที่ระบุ' });
  }

  target.status = status;
  if (extraFee !== undefined) {
    const parsedFee = Number(extraFee);
    if (Number.isFinite(parsedFee) && parsedFee >= 0) {
      target.extraFee = Math.round(parsedFee);
    }
  }
  if (extraNote !== undefined) {
    target.extraNote = String(extraNote || '').trim();
  }
  if (paymentMethod !== undefined) {
    const allowedPay = new Set(['', 'cash', 'transfer']);
    if (allowedPay.has(paymentMethod)) target.paymentMethod = paymentMethod;
  }
  if (specNote !== undefined) {
    target.specNote = String(specNote || '').trim();
  }

  await writeBooking(target);
  res.json({ booking: target });
});

app.patch('/api/bookings/:id/extra', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { extraFee, extraNote, paymentMethod, specNote } = req.body || {};
  const parsedFee = Number(extraFee);
  if (!Number.isFinite(parsedFee) || parsedFee < 0) {
    return res.status(400).json({ error: 'ยอดค่าใช้จ่ายเพิ่มเติมต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' });
  }

  const bookings = await readBookings();
  const target = bookings.find(x => x.id === id);
  if (!target) {
    return res.status(404).json({ error: 'ไม่พบคิวที่ระบุ' });
  }

  target.extraFee = Math.round(parsedFee);
  target.extraNote = String(extraNote || '').trim();
  if (paymentMethod !== undefined) {
    const allowedPay = new Set(['', 'cash', 'transfer']);
    if (allowedPay.has(paymentMethod)) target.paymentMethod = paymentMethod;
  }
  if (specNote !== undefined) {
    target.specNote = String(specNote || '').trim();
  }

  await writeBooking(target);
  res.json({ booking: target });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`BangJames QR Booking server running on port ${PORT} (${pgPool ? 'PostgreSQL' : 'JSON'})`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize storage:', err);
    process.exit(1);
  });
