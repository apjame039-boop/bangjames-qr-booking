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

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const today = new Date().toISOString().split('T')[0];
    const seed = [
      {
        id: 'Q-001',
        modelId: 'pcx',
        modelName: 'Honda PCX',
        submodel: 'PCX 160 (eSP+ 4V)',
        serviceNames: ['รีแมพกล่องเดิม Stage 1 (รถเดิม-ท่อผ่า)', 'ไล่เม็ด ขูดชาม เช็คสายพาน & ชุดคลัตช์'],
        totalPrice: 3300,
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
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf-8');
  }
}

function readBookings() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function writeBookings(bookings) {
  ensureDataFile();
  const tmpFile = DATA_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(bookings, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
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

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/config', (req, res) => {
  const qrTick = Math.floor(Date.now() / 60000);
  res.json({
    qrTick,
    refreshIntervalSec: 60,
    serverTime: new Date().toISOString()
  });
});

app.get('/api/bookings', (req, res) => {
  const bookings = readBookings();
  res.json({ bookings });
});

app.post('/api/bookings', (req, res) => {
  const b = req.body || {};
  if (!b.modelId || !b.submodel || !Array.isArray(b.serviceNames) || b.serviceNames.length === 0 || !b.date || !b.time || !b.customerName || !b.customerPhone) {
    return res.status(400).json({ error: 'ข้อมูลการจองไม่ครบถ้วน' });
  }

  const bookings = readBookings();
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
    totalDuration: Number(b.totalDuration) || 0,
    date: String(b.date),
    time: String(b.time),
    customerName: String(b.customerName).trim(),
    customerPhone: String(b.customerPhone).trim(),
    plate: String(b.plate || '').trim(),
    note: String(b.note || '').trim(),
    status: 'waiting',
    createdAt: new Date().toISOString()
  };

  bookings.push(newBooking);
  writeBookings(bookings);
  res.status(201).json({ booking: newBooking });
});

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (String(email || '').trim().toLowerCase() === ADMIN_EMAIL && String(password || '').trim() === ADMIN_PASS) {
    return res.json({ token: createAdminToken(ADMIN_EMAIL), email: ADMIN_EMAIL });
  }
  return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
});

app.patch('/api/bookings/:id/status', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { status, extraFee, extraNote } = req.body || {};
  const allowed = new Set(['waiting', 'in_progress', 'done', 'cancelled']);
  if (!allowed.has(status)) {
    return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
  }

  const bookings = readBookings();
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
  writeBookings(bookings);
  res.json({ booking: target });
});

app.patch('/api/bookings/:id/extra', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { extraFee, extraNote } = req.body || {};
  const parsedFee = Number(extraFee);
  if (!Number.isFinite(parsedFee) || parsedFee < 0) {
    return res.status(400).json({ error: 'ยอดค่าใช้จ่ายเพิ่มเติมต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' });
  }

  const bookings = readBookings();
  const target = bookings.find(x => x.id === id);
  if (!target) {
    return res.status(404).json({ error: 'ไม่พบคิวที่ระบุ' });
  }

  target.extraFee = Math.round(parsedFee);
  target.extraNote = String(extraNote || '').trim();
  writeBookings(bookings);
  res.json({ booking: target });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  ensureDataFile();
  console.log(`BangJames QR Booking server running on port ${PORT}`);
});
