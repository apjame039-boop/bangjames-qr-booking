const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function createSaasManager(app, ctx) {
  const { pgPool, DATA_DIR, ADMIN_EMAIL, ADMIN_PASS, TOKEN_SECRET, getBangkokNow } = ctx;
  const SAAS_KEY = 'saas_shops';
  const SAAS_PAYMENTS_KEY = 'saas_payments';

  function filePathFor(key) {
    return path.join(DATA_DIR, `${key}.json`);
  }

  function normSlug(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  function addDays(ymd, days) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(ymd || '')) ? ymd : getBangkokNow().date;
    const d = new Date(`${base}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + Number(days || 0));
    return d.toISOString().slice(0, 10);
  }

  function defaultShops() {
    const today = getBangkokNow().date;
    return [
      {
        slug: 'bangjames',
        name: 'อู่บังเจมส์ รีแมพ & เซอร์วิส',
        ownerName: 'บังเจมส์',
        ownerPhone: '099-790-4459',
        adminEmail: ADMIN_EMAIL,
        adminPassword: ADMIN_PASS,
        planName: 'Owner (Master)',
        monthlyPrice: 0,
        status: 'active',
        isMaster: true,
        expiresAt: '2099-12-31',
        promptpayId: '0997904459',
        lineId: 'yasssss.',
        note: 'บัญชีเจ้าของระบบหลัก (ไม่หมดอายุ)',
        createdAt: new Date().toISOString(),
        lastPaidAt: today
      }
    ];
  }

  async function readJsonKey(key, fallbackFn) {
    if (!pgPool) {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const fp = filePathFor(key);
      if (!fs.existsSync(fp)) {
        const def = fallbackFn();
        fs.writeFileSync(fp, JSON.stringify(def, null, 2), 'utf-8');
        return def;
      }
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
        return Array.isArray(parsed) ? parsed : fallbackFn();
      } catch {
        return fallbackFn();
      }
    }
    const res = await pgPool.query('SELECT value FROM shop_settings WHERE key = $1', [key]);
    if (res.rows.length === 0) {
      const def = fallbackFn();
      await pgPool.query(
        'INSERT INTO shop_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [key, JSON.stringify(def)]
      );
      return def;
    }
    return Array.isArray(res.rows[0].value) ? res.rows[0].value : fallbackFn();
  }

  async function writeJsonKey(key, arr) {
    if (!pgPool) {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const fp = filePathFor(key);
      const tmp = fp + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(arr, null, 2), 'utf-8');
      fs.renameSync(tmp, fp);
      return arr;
    }
    await pgPool.query(
      `INSERT INTO shop_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, JSON.stringify(arr)]
    );
    return arr;
  }

  async function readShops() {
    const list = await readJsonKey(SAAS_KEY, defaultShops);
    if (!list.some(s => s.slug === 'bangjames')) {
      list.unshift(defaultShops()[0]);
      await writeJsonKey(SAAS_KEY, list);
    }
    return list;
  }

  function signTenantToken(shop) {
    const payload = Buffer.from(JSON.stringify({
      email: shop.adminEmail,
      shopSlug: shop.slug,
      isSuperAdmin: Boolean(shop.isMaster || shop.slug === 'bangjames'),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyTokenPayload(token) {
    if (!token || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
      if (!data.exp || Date.now() > data.exp) return null;
      return {
        email: data.email || '',
        shopSlug: data.shopSlug || 'bangjames',
        isSuperAdmin: Boolean(data.isSuperAdmin || (data.email && data.email.toLowerCase() === ADMIN_EMAIL))
      };
    } catch {
      return null;
    }
  }

  function getAuthContext(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    return verifyTokenPayload(token);
  }

  async function requireTenantAuth(req, res, next) {
    const auth = getAuthContext(req);
    if (!auth) return res.status(401).json({ error: 'Unauthorized' });
    const shops = await readShops();
    const shop = shops.find(s => s.slug === auth.shopSlug);
    if (!shop) return res.status(401).json({ error: 'ไม่พบร้านค้านี้ในระบบ' });

    const today = getBangkokNow().date;
    const isMaster = Boolean(shop.isMaster || shop.slug === 'bangjames');
    if (!isMaster) {
      if (shop.status === 'suspended') {
        return res.status(402).json({
          error: 'ร้านนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ (099-790-4459 / LINE: yasssss.)',
          code: 'SHOP_SUSPENDED'
        });
      }
      if (shop.expiresAt && shop.expiresAt < today) {
        return res.status(402).json({
          error: `แพ็กเกจรายเดือนหมดอายุเมื่อ ${shop.expiresAt} กรุณาต่ออายุที่เจ้าของระบบ (099-790-4459 / LINE: yasssss.)`,
          code: 'SUBSCRIPTION_EXPIRED'
        });
      }
    }

    req.auth = auth;
    req.shop = shop;
    next();
  }

  function requireSuperAdmin(req, res, next) {
    const auth = getAuthContext(req);
    if (!auth || !auth.isSuperAdmin) {
      return res.status(403).json({ error: 'เฉพาะเจ้าของระบบ (Super Admin) เท่านั้น' });
    }
    req.auth = auth;
    next();
  }

  function sanitizeShopPublic(s) {
    const today = getBangkokNow().date;
    const expired = !s.isMaster && s.slug !== 'bangjames' && s.expiresAt && s.expiresAt < today;
    return {
      slug: s.slug,
      name: s.name,
      ownerPhone: s.ownerPhone || '',
      lineId: s.lineId || '',
      planName: s.planName || 'Pro',
      status: expired ? 'expired' : s.status,
      expiresAt: s.expiresAt,
      isMaster: Boolean(s.isMaster || s.slug === 'bangjames')
    };
  }

  // Public shop metadata lookup for ?shop=<slug>
  app.get('/api/saas/shop-info', async (req, res) => {
    const slug = normSlug(req.query.shop || 'bangjames') || 'bangjames';
    const shops = await readShops();
    const shop = shops.find(s => s.slug === slug);
    if (!shop) return res.status(404).json({ error: 'ไม่พบร้านค้านี้' });
    res.json({ shop: sanitizeShopPublic(shop), today: getBangkokNow().date });
  });

  // Multi-tenant shop login (works for both master admin and customer shops!)
  app.post('/api/saas/login', async (req, res) => {
    const email = String((req.body || {}).email || '').trim().toLowerCase();
    const password = String((req.body || {}).password || '').trim();
    const requestedSlug = normSlug((req.body || {}).shopSlug || '');
    const shops = await readShops();

    const shop = shops.find(s =>
      (requestedSlug ? s.slug === requestedSlug : true) &&
      String(s.adminEmail || '').trim().toLowerCase() === email &&
      String(s.adminPassword || '').trim() === password
    );

    if (!shop) {
      return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    }
    const token = signTenantToken(shop);
    res.json({ token, shop: sanitizeShopPublic(shop), isSuperAdmin: Boolean(shop.isMaster || shop.slug === 'bangjames') });
  });

  // Super Admin: List all shops + MRR KPIs + payment history
  app.get('/api/saas/shops', requireSuperAdmin, async (req, res) => {
    const [shops, payments] = await Promise.all([
      readShops(),
      readJsonKey(SAAS_PAYMENTS_KEY, () => [])
    ]);
    const today = getBangkokNow().date;
    const paidShops = shops.filter(s => !s.isMaster && s.slug !== 'bangjames');
    const activeShops = paidShops.filter(s => s.status === 'active' && (!s.expiresAt || s.expiresAt >= today));
    const trialShops = paidShops.filter(s => s.status === 'trial' && (!s.expiresAt || s.expiresAt >= today));
    const expiredShops = paidShops.filter(s => s.status === 'suspended' || (s.expiresAt && s.expiresAt < today));
    const mrr = activeShops.reduce((sum, s) => sum + (Number(s.monthlyPrice) || 0), 0);

    const safeShops = shops.map(s => {
      const { adminPassword, ...rest } = s;
      return {
        ...rest,
        isExpired: !s.isMaster && s.slug !== 'bangjames' && s.expiresAt && s.expiresAt < today
      };
    });

    res.json({
      today,
      stats: {
        totalShops: paidShops.length,
        activeShops: activeShops.length,
        trialShops: trialShops.length,
        expiredShops: expiredShops.length,
        mrr
      },
      shops: safeShops,
      payments: payments.slice(-30).reverse()
    });
  });

  // Super Admin: Create new shop tenant
  app.post('/api/saas/shops', requireSuperAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const slug = normSlug(b.slug);
      const name = String(b.name || '').trim();
      const adminEmail = String(b.adminEmail || '').trim().toLowerCase();
      const adminPassword = String(b.adminPassword || '').trim();
      if (!slug || !name || !adminEmail || !adminPassword) {
        return res.status(400).json({ error: 'กรุณากรอก รหัสร้าน (slug), ชื่อร้าน, อีเมลแอดมิน และรหัสผ่านให้ครบ' });
      }
      const shops = await readShops();
      if (shops.some(s => s.slug === slug)) {
        return res.status(400).json({ error: `รหัสร้าน "${slug}" มีอยู่แล้ว กรุณาใช้ชื่ออื่น` });
      }
      const today = getBangkokNow().date;
      const days = Math.max(1, Number(b.initialDays) || 30);
      const status = b.status === 'trial' ? 'trial' : 'active';
      const newShop = {
        slug,
        name,
        ownerName: String(b.ownerName || '').trim(),
        ownerPhone: String(b.ownerPhone || '').trim(),
        adminEmail,
        adminPassword,
        planName: String(b.planName || 'Pro ERP').trim(),
        monthlyPrice: Math.max(0, Math.round(Number(b.monthlyPrice) || 0)),
        status,
        isMaster: false,
        expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiresAt || '')) ? String(b.expiresAt) : addDays(today, days),
        promptpayId: String(b.promptpayId || '').trim(),
        lineId: String(b.lineId || '').trim(),
        note: String(b.note || '').trim(),
        createdAt: new Date().toISOString(),
        lastPaidAt: status === 'active' ? today : ''
      };
      shops.push(newShop);
      await writeJsonKey(SAAS_KEY, shops);
      const { adminPassword: _, ...safe } = newShop;
      res.status(201).json({ shop: safe });
    } catch (err) {
      res.status(500).json({ error: 'สร้างร้านใหม่ไม่สำเร็จ' });
    }
  });

  // Super Admin: Update shop details / suspend / activate / reset password
  app.patch('/api/saas/shops/:slug', requireSuperAdmin, async (req, res) => {
    const slug = normSlug(req.params.slug);
    const shops = await readShops();
    const shop = shops.find(s => s.slug === slug);
    if (!shop) return res.status(404).json({ error: 'ไม่พบร้านค้านี้' });

    const b = req.body || {};
    if (b.name !== undefined) shop.name = String(b.name).trim() || shop.name;
    if (b.ownerName !== undefined) shop.ownerName = String(b.ownerName).trim();
    if (b.ownerPhone !== undefined) shop.ownerPhone = String(b.ownerPhone).trim();
    if (b.planName !== undefined) shop.planName = String(b.planName).trim();
    if (b.monthlyPrice !== undefined) shop.monthlyPrice = Math.max(0, Math.round(Number(b.monthlyPrice) || 0));
    if (b.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiresAt))) shop.expiresAt = String(b.expiresAt);
    if (b.adminPassword && String(b.adminPassword).trim().length >= 4) shop.adminPassword = String(b.adminPassword).trim();
    if (b.note !== undefined) shop.note = String(b.note).trim();
    if (!shop.isMaster && ['active', 'trial', 'suspended'].includes(b.status)) {
      shop.status = b.status;
    }

    await writeJsonKey(SAAS_KEY, shops);
    const { adminPassword: _, ...safe } = shop;
    res.json({ shop: safe });
  });

  // Super Admin: Renew subscription (+30 days / +365 days) & log payment
  app.post('/api/saas/shops/:slug/renew', requireSuperAdmin, async (req, res) => {
    const slug = normSlug(req.params.slug);
    const shops = await readShops();
    const shop = shops.find(s => s.slug === slug);
    if (!shop) return res.status(404).json({ error: 'ไม่พบร้านค้านี้' });

    const b = req.body || {};
    const days = Math.max(1, Number(b.days) || 30);
    const amount = b.amount !== undefined ? Math.max(0, Math.round(Number(b.amount) || 0)) : (Number(shop.monthlyPrice) || 0);
    const today = getBangkokNow().date;
    const baseDate = (shop.expiresAt && shop.expiresAt >= today) ? shop.expiresAt : today;

    shop.expiresAt = addDays(baseDate, days);
    shop.status = 'active';
    shop.lastPaidAt = today;
    await writeJsonKey(SAAS_KEY, shops);

    const payments = await readJsonKey(SAAS_PAYMENTS_KEY, () => []);
    const payment = {
      id: `PAY-${Date.now()}`,
      slug: shop.slug,
      shopName: shop.name,
      amount,
      days,
      newExpiresAt: shop.expiresAt,
      note: String(b.note || `ต่ออายุ +${days} วัน`).trim(),
      paidAt: new Date().toISOString()
    };
    payments.push(payment);
    await writeJsonKey(SAAS_PAYMENTS_KEY, payments);

    const { adminPassword: _, ...safe } = shop;
    res.json({ shop: safe, payment });
  });

  // Super Admin: Delete non-master shop
  app.delete('/api/saas/shops/:slug', requireSuperAdmin, async (req, res) => {
    const slug = normSlug(req.params.slug);
    if (slug === 'bangjames') return res.status(400).json({ error: 'ไม่สามารถลบร้านหลัก (bangjames) ได้' });
    const shops = await readShops();
    const next = shops.filter(s => s.slug !== slug);
    await writeJsonKey(SAAS_KEY, next);
    res.json({ ok: true });
  });

  return {
    requireTenantAuth,
    requireSuperAdmin,
    verifyTokenPayload,
    readShops
  };
};
