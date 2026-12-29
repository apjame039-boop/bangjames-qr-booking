const fs = require('fs');
const path = require('path');

module.exports = function mountWorkshopApi(app, ctx) {
  const { requireAdmin, pgPool, DATA_DIR, readBookings, writeBooking, getBangkokNow } = ctx;

  const KEYS = {
    customers: 'workshop_customers',
    inventory: 'workshop_inventory',
    mechanics: 'workshop_mechanics',
    jobs: 'workshop_jobs',
    projects: 'workshop_projects',
    logs: 'workshop_logs',
    expenses: 'workshop_expenses',
    closings: 'workshop_daily_closings',
    presets: 'workshop_presets',
    loyalty: 'workshop_loyalty'
  };

  function tenantKey(req, key) {
    const slug = (req && req.shop && req.shop.slug) ? String(req.shop.slug) : 'bangjames';
    if (!slug || slug === 'bangjames') return key;
    return `shop_${slug.replace(/[^a-z0-9_-]/gi, '_')}_${key}`;
  }

  function filePathFor(key) {
    return path.join(DATA_DIR, `${key}.json`);
  }

  function defaultDataFor(key) {
    const today = getBangkokNow().date;
    switch (key) {
      case KEYS.customers:
        return [
          {
            id: 'CUS-001',
            plate: '2กท 4512',
            vehicleType: 'motorcycle',
            brandModel: 'Honda PCX 160',
            customerName: 'พี่บอย',
            phone: '081-234-5678',
            currentMileage: 15200,
            nextServiceMileage: 15000,
            taxExpiry: addDays(today, 20),
            prbExpiry: addDays(today, 18),
            notes: 'ลูกค้าประจำ รีแมพท่อผ่า',
            updatedAt: new Date().toISOString()
          }
        ];
      case KEYS.inventory:
        return [
          { id: 'INV-001', sku: 'OIL-01', name: 'น้ำมันเครื่องสังเคราะห์แท้ 10W-40 (0.8L)', category: 'fluid', costPrice: 180, sellPrice: 350, stock: 12, minStock: 5, unit: 'ขวด' },
          { id: 'INV-002', sku: 'CVT-01', name: 'เม็ดตุ้มแต่ง PCX/Giorno+ (ชุด 6 เม็ด)', category: 'accessory', costPrice: 150, sellPrice: 350, stock: 3, minStock: 4, unit: 'ชุด' },
          { id: 'INV-003', sku: 'SPK-01', name: 'หัวเทียนเข็ม Iridium', category: 'part', costPrice: 160, sellPrice: 320, stock: 8, minStock: 3, unit: 'หัว' },
          { id: 'INV-004', sku: 'LAB-01', name: 'ค่าแรงรีแมพ ECU / จูนกล่อง', category: 'labor', costPrice: 0, sellPrice: 1500, stock: 999, minStock: 0, unit: 'งาน' },
          { id: 'INV-005', sku: 'LAB-02', name: 'ค่าแรงเช็คระยะ / ล้างชุดข้าง', category: 'labor', costPrice: 0, sellPrice: 500, stock: 999, minStock: 0, unit: 'งาน' }
        ];
      case KEYS.mechanics:
        return [
          { id: 'MEC-001', name: 'บังเจมส์ (จูนเนอร์)', role: 'เจ้าของ/จูนเนอร์หลัก', commissionRate: 15, commissionBase: 'labor', active: true },
          { id: 'MEC-002', name: 'ช่างบิว', role: 'ช่างเครื่อง/ชุดข้าง', commissionRate: 10, commissionBase: 'labor', active: true }
        ];
      case KEYS.jobs:
        return [];
      case KEYS.projects:
        return [];
      case KEYS.logs:
        return [];
      case KEYS.expenses:
        return [];
      case KEYS.closings:
        return [];
      case KEYS.presets:
        return [
          {
            id: 'PRE-001',
            name: 'เช็คระยะ Wave มาตรฐาน',
            desc: 'น้ำมันเครื่อง + แหวนรอง + เช็คระบบไฟ/เบรก/โซ่',
            items: [
              { inventoryId: '', name: 'น้ำมันเครื่องสังเคราะห์ 0.8L', category: 'fluid', qty: 1, costPrice: 120, sellPrice: 220 },
              { inventoryId: '', name: 'ค่าแรงเช็คระยะ & ตั้งโซ่', category: 'labor', qty: 1, costPrice: 0, sellPrice: 150 }
            ]
          },
          {
            id: 'PRE-002',
            name: 'รีแมพ + จูนไดโน่',
            desc: 'รีแมพกล่อง ECU ตรงรุ่น + วิ่งวัดแรงม้าไดโน่',
            items: [
              { inventoryId: '', name: 'รีแมพกล่อง ECU ตรงรุ่น', category: 'labor', qty: 1, costPrice: 0, sellPrice: 1200 },
              { inventoryId: '', name: 'วิ่งจูน & วัดแรงม้าไดโน่', category: 'labor', qty: 1, costPrice: 0, sellPrice: 500 }
            ]
          },
          {
            id: 'PRE-003',
            name: 'เช็คระยะ PCX / Lead / Giorno+',
            desc: 'น้ำมันเครื่อง + น้ำมันเฟืองท้าย + เช็คชุดข้าง CVT',
            items: [
              { inventoryId: '', name: 'น้ำมันเครื่องสังเคราะห์ 1L', category: 'fluid', qty: 1, costPrice: 160, sellPrice: 290 },
              { inventoryId: '', name: 'น้ำมันเฟืองท้าย', category: 'fluid', qty: 1, costPrice: 40, sellPrice: 80 },
              { inventoryId: '', name: 'ค่าแรงเช็คระยะ + เป่าชุดข้าง', category: 'labor', qty: 1, costPrice: 0, sellPrice: 200 }
            ]
          },
          {
            id: 'PRE-004',
            name: 'ไล่ข้าง / อัพสเต็ป',
            desc: 'ตรวจเช็คชาม เม็ด สปริง สายพาน และจูนอาการ',
            items: [
              { inventoryId: '', name: 'ชุดเม็ดแต่ง / สปริงคลัทช์', category: 'accessory', qty: 1, costPrice: 250, sellPrice: 450 },
              { inventoryId: '', name: 'ค่าแรงไล่ข้าง & ทดสอบ', category: 'labor', qty: 1, costPrice: 0, sellPrice: 350 }
            ]
          }
        ];
      case KEYS.loyalty:
        return [];
      default:
        return [];
    }
  }

  function addDays(ymd, days) {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function makeId(prefix, list) {
    let max = 0;
    for (const item of list) {
      const m = String(item.id || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > max) max = n;
      }
    }
    return `${prefix}-${String(max + 1).padStart(4, '0')}`;
  }

  function cleanNum(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function roundMoney(v) {
    return Math.round(cleanNum(v, 0));
  }

  function normPlate(p) {
    return String(p || '').trim().replace(/\s+/g, ' ').toUpperCase();
  }

  async function readStore(key, req) {
    key = tenantKey(req, key);
    if (!pgPool) {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const fp = filePathFor(key);
      if (!fs.existsSync(fp)) {
        const def = defaultDataFor(key);
        fs.writeFileSync(fp, JSON.stringify(def, null, 2), 'utf-8');
        return def;
      }
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    const res = await pgPool.query('SELECT value FROM shop_settings WHERE key = $1', [key]);
    if (res.rows.length === 0) {
      const def = defaultDataFor(key);
      await pgPool.query(
        'INSERT INTO shop_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [key, JSON.stringify(def)]
      );
      return def;
    }
    return Array.isArray(res.rows[0].value) ? res.rows[0].value : [];
  }

  async function writeStore(key, arr, req) {
    key = tenantKey(req, key);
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

  function computeJobTotals(body, mechanics) {
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .map(it => {
        const qty = Math.max(0.01, cleanNum(it.qty, 1));
        const costPrice = Math.max(0, roundMoney(it.costPrice));
        const sellPrice = Math.max(0, roundMoney(it.sellPrice));
        const category = ['part', 'accessory', 'fluid', 'labor'].includes(it.category) ? it.category : 'part';
        return {
          inventoryId: String(it.inventoryId || ''),
          name: String(it.name || '').trim(),
          category,
          qty,
          costPrice,
          sellPrice,
          lineTotal: Math.round(qty * sellPrice),
          lineCost: Math.round(qty * costPrice)
        };
      })
      .filter(it => it.name);

    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    const laborTotal = items.filter(it => it.category === 'labor').reduce((s, it) => s + it.lineTotal, 0);
    const partsCostTotal = items.filter(it => it.category !== 'labor').reduce((s, it) => s + it.lineCost, 0);
    const discount = Math.max(0, Math.min(subtotal, roundMoney(body.discount)));
    const afterDiscount = Math.max(0, subtotal - discount);
    const vatEnabled = Boolean(body.vatEnabled);
    const vatAmount = vatEnabled ? Math.round(afterDiscount * 0.07) : 0;
    const grandTotal = afterDiscount + vatAmount;
    const paidAmount = Math.max(0, Math.min(grandTotal, roundMoney(body.paidAmount)));
    const debtAmount = Math.max(0, grandTotal - paidAmount);

    const mech = mechanics.find(m => m.id === body.mechanicId);
    const commissionRate = mech ? cleanNum(mech.commissionRate, 0) : Math.max(0, cleanNum(body.commissionRate, 0));
    const commissionBase = mech ? (mech.commissionBase || 'labor') : (body.commissionBase || 'labor');
    const baseVal = commissionBase === 'total' ? afterDiscount : laborTotal;
    const commissionAmount = Math.round(baseVal * (commissionRate / 100));

    return {
      items,
      subtotal,
      laborTotal,
      partsCostTotal,
      discount,
      vatEnabled,
      vatAmount,
      grandTotal,
      paidAmount,
      debtAmount,
      mechanicId: mech ? mech.id : String(body.mechanicId || ''),
      mechanicName: mech ? mech.name : String(body.mechanicName || ''),
      commissionRate,
      commissionBase,
      commissionAmount
    };
  }

  async function adjustInventoryStock(prevItems, nextItems, req) {
    const inventory = await readStore(KEYS.inventory, req);
    const delta = new Map();

    // Restore previous deducted quantities
    for (const it of (prevItems || [])) {
      if (it.inventoryId && it.category !== 'labor') {
        delta.set(it.inventoryId, (delta.get(it.inventoryId) || 0) + cleanNum(it.qty, 0));
      }
    }
    // Deduct new quantities
    for (const it of (nextItems || [])) {
      if (it.inventoryId && it.category !== 'labor') {
        delta.set(it.inventoryId, (delta.get(it.inventoryId) || 0) - cleanNum(it.qty, 0));
      }
    }

    let changed = false;
    for (const [invId, diff] of delta.entries()) {
      if (diff === 0) continue;
      const row = inventory.find(x => x.id === invId);
      if (row) {
        row.stock = Math.max(0, Number((cleanNum(row.stock, 0) + diff).toFixed(2)));
        changed = true;
      }
    }
    if (changed) {
      await writeStore(KEYS.inventory, inventory, req);
    }
    return inventory;
  }

  async function upsertCustomerFromJob(job, req) {
    const plate = normPlate(job.plate);
    if (!plate) return;
    const customers = await readStore(KEYS.customers, req);
    const existing = customers.find(c => normPlate(c.plate) === plate);
    if (existing) {
      if (job.customerName) existing.customerName = job.customerName;
      if (job.phone) existing.phone = job.phone;
      if (job.brandModel) existing.brandModel = job.brandModel;
      if (job.vehicleType) existing.vehicleType = job.vehicleType;
      if (job.mileage !== null && job.mileage !== undefined && job.mileage !== '') {
        existing.currentMileage = Math.max(0, roundMoney(job.mileage));
      }
      if (job.nextServiceMileage !== null && job.nextServiceMileage !== undefined && job.nextServiceMileage !== '') {
        existing.nextServiceMileage = Math.max(0, roundMoney(job.nextServiceMileage));
      }
      existing.updatedAt = new Date().toISOString();
    } else {
      customers.push({
        id: makeId('CUS', customers),
        plate,
        vehicleType: job.vehicleType || 'motorcycle',
        brandModel: job.brandModel || '',
        customerName: job.customerName || '',
        phone: job.phone || '',
        currentMileage: job.mileage ? Math.max(0, roundMoney(job.mileage)) : 0,
        nextServiceMileage: job.nextServiceMileage ? Math.max(0, roundMoney(job.nextServiceMileage)) : 0,
        taxExpiry: '',
        prbExpiry: '',
        notes: '',
        updatedAt: new Date().toISOString()
      });
    }
    await writeStore(KEYS.customers, customers, req);
  }


  // Public privacy-safe customer vehicle tracking (by plate, job ID, or phone)
  app.get('/api/workshop/public-status', async (req, res) => {
    try {
      const qRaw = String(req.query.q || '').trim();
      const q = qRaw.toUpperCase().replace(/\s+/g, '');
      const qDigits = qRaw.replace(/\D/g, '');
      const slug = String(req.query.shop || 'bangjames').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '') || 'bangjames';
      const fakeReq = { shop: { slug } };

      const jobs = await readStore(KEYS.jobs, fakeReq);
      const statusLabels = {
        waiting: 'รอคิว',
        in_progress: 'กำลังดำเนินการ',
        waiting_parts: 'รออะไหล่',
        done: 'เสร็จแล้ว พร้อมรับรถ',
        delivered: 'ส่งมอบแล้ว',
        cancelled: 'ยกเลิก'
      };

      const matches = jobs.filter(j => {
        if (j.status === 'cancelled') return false;
        if (!q) return false;
        const jId = String(j.id || '').toUpperCase().replace(/\s+/g, '');
        const jSrc = String(j.sourceBookingId || '').toUpperCase().replace(/\s+/g, '');
        const jPlate = String(j.plate || '').toUpperCase().replace(/\s+/g, '');
        const jPhone = String(j.phone || '').replace(/\D/g, '');
        return jId === q || (jSrc && jSrc === q) || jPlate === q || (jPlate && q.length >= 2 && jPlate.includes(q)) || (qDigits.length >= 9 && jPhone === qDigits);
      }).slice().reverse().map(j => ({
        id: j.id,
        plate: j.plate || '-',
        vehicleType: j.vehicleType || 'motorcycle',
        brandModel: j.brandModel || '-',
        status: j.status,
        statusLabel: statusLabels[j.status] || j.status,
        dueDate: j.dueDate || '',
        dueTime: j.dueTime || '',
        symptom: j.symptom || '',
        items: (j.items || []).map(it => ({ name: it.name, qty: it.qty, category: it.category })),
        grandTotal: Number(j.grandTotal) || 0,
        paidAmount: Number(j.paidAmount) || 0,
        debtAmount: Number(j.debtAmount) || 0,
        updatedAt: j.updatedAt || j.createdAt || ''
      }));

      res.json({ ok: true, shop: slug, query: qRaw, results: matches });
    } catch (err) {
      res.status(500).json({ error: 'ไม่สามารถค้นหาสถานะรถได้' });
    }
  });

  // Bootstrap all data in one call
  app.get('/api/workshop/bootstrap', requireAdmin, async (req, res) => {
    try {
      const [customers, inventory, mechanics, jobs, projects, logs, expenses, closings, presets, loyalty] = await Promise.all([
        readStore(KEYS.customers, req),
        readStore(KEYS.inventory, req),
        readStore(KEYS.mechanics, req),
        readStore(KEYS.jobs, req),
        readStore(KEYS.projects, req),
        readStore(KEYS.logs, req),
        readStore(KEYS.expenses, req),
        readStore(KEYS.closings, req),
        readStore(KEYS.presets, req),
        readStore(KEYS.loyalty, req)
      ]);
      res.json({
        today: getBangkokNow().date,
        shop: req.shop ? { slug: req.shop.slug, name: req.shop.name, planName: req.shop.planName, expiresAt: req.shop.expiresAt, status: req.shop.status, isMaster: Boolean(req.shop.isMaster || req.shop.slug === 'bangjames') } : null,
        customers,
        inventory,
        mechanics,
        jobs,
        projects,
        logs,
        expenses,
        closings,
        presets,
        loyalty
      });
    } catch (err) {
      console.error('workshop bootstrap error:', err);
      res.status(500).json({ error: 'โหลดข้อมูลระบบอู่ไม่สำเร็จ' });
    }
  });

  // Customers & Vehicles
  app.post('/api/workshop/customers', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const plate = normPlate(b.plate);
      if (!plate) return res.status(400).json({ error: 'กรุณากรอกทะเบียนรถ' });
      const list = await readStore(KEYS.customers, req);
      let row = b.id ? list.find(x => x.id === b.id) : list.find(x => normPlate(x.plate) === plate);
      const data = {
        plate,
        vehicleType: b.vehicleType === 'car' ? 'car' : 'motorcycle',
        brandModel: String(b.brandModel || '').trim(),
        customerName: String(b.customerName || '').trim(),
        phone: String(b.phone || '').trim(),
        currentMileage: Math.max(0, roundMoney(b.currentMileage)),
        nextServiceMileage: Math.max(0, roundMoney(b.nextServiceMileage)),
        taxExpiry: String(b.taxExpiry || '').trim(),
        prbExpiry: String(b.prbExpiry || '').trim(),
        notes: String(b.notes || '').trim(),
        updatedAt: new Date().toISOString()
      };
      if (row) {
        Object.assign(row, data);
      } else {
        row = { id: makeId('CUS', list), ...data };
        list.push(row);
      }
      await writeStore(KEYS.customers, list, req);
      res.json({ customer: row, customers: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกข้อมูลลูกค้าไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/customers/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.customers, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.customers, next, req);
    res.json({ ok: true, customers: next });
  });

  // Inventory
  app.post('/api/workshop/inventory', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      if (!name) return res.status(400).json({ error: 'กรุณากรอกชื่อรายการอะไหล่/ค่าแรง' });
      const list = await readStore(KEYS.inventory, req);
      const category = ['part', 'accessory', 'fluid', 'labor'].includes(b.category) ? b.category : 'part';
      const data = {
        sku: String(b.sku || '').trim() || makeId('SKU', list),
        name,
        category,
        costPrice: Math.max(0, roundMoney(b.costPrice)),
        sellPrice: Math.max(0, roundMoney(b.sellPrice)),
        stock: category === 'labor' ? 999 : Math.max(0, cleanNum(b.stock, 0)),
        minStock: category === 'labor' ? 0 : Math.max(0, cleanNum(b.minStock, 0)),
        unit: String(b.unit || (category === 'labor' ? 'งาน' : 'ชิ้น')).trim()
      };
      let row = b.id ? list.find(x => x.id === b.id) : null;
      if (row) {
        Object.assign(row, data);
      } else {
        row = { id: makeId('INV', list), ...data };
        list.push(row);
      }
      await writeStore(KEYS.inventory, list, req);
      res.json({ item: row, inventory: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกสต็อกไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/inventory/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.inventory, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.inventory, next, req);
    res.json({ ok: true, inventory: next });
  });

  // Mechanics
  app.post('/api/workshop/mechanics', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      if (!name) return res.status(400).json({ error: 'กรุณากรอกชื่อช่าง' });
      const list = await readStore(KEYS.mechanics, req);
      const data = {
        name,
        role: String(b.role || '').trim(),
        commissionRate: Math.max(0, Math.min(100, cleanNum(b.commissionRate, 0))),
        commissionBase: b.commissionBase === 'total' ? 'total' : 'labor',
        active: b.active !== false
      };
      let row = b.id ? list.find(x => x.id === b.id) : null;
      if (row) {
        Object.assign(row, data);
      } else {
        row = { id: makeId('MEC', list), ...data };
        list.push(row);
      }
      await writeStore(KEYS.mechanics, list, req);
      res.json({ mechanic: row, mechanics: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกข้อมูลช่างไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/mechanics/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.mechanics, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.mechanics, next, req);
    res.json({ ok: true, mechanics: next });
  });

  // Job Orders
  app.post('/api/workshop/jobs', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const plate = normPlate(b.plate);
      const customerName = String(b.customerName || '').trim();
      if (!plate && !customerName) {
        return res.status(400).json({ error: 'กรุณาระบุทะเบียนรถหรือชื่อลูกค้า' });
      }
      const [jobs, mechanics] = await Promise.all([
        readStore(KEYS.jobs, req),
        readStore(KEYS.mechanics, req)
      ]);
      const allowedStatus = new Set(['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered', 'cancelled']);
      const status = allowedStatus.has(b.status) ? b.status : 'waiting';
      const totals = computeJobTotals(b, mechanics);
      const today = getBangkokNow().date;

      const job = {
        id: makeId('JB', jobs),
        sourceBookingId: String(b.sourceBookingId || ''),
        plate,
        vehicleType: b.vehicleType === 'car' ? 'car' : 'motorcycle',
        brandModel: String(b.brandModel || '').trim(),
        customerName,
        phone: String(b.phone || '').trim(),
        symptom: String(b.symptom || '').trim(),
        notes: String(b.notes || '').trim(),
        status,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.dueDate || '')) ? String(b.dueDate) : today,
        dueTime: String(b.dueTime || '18:00').trim(),
        paymentMethod: ['cash', 'transfer', 'partial', 'credit'].includes(b.paymentMethod) ? b.paymentMethod : (totals.debtAmount > 0 ? 'credit' : 'cash'),
        mileage: b.mileage !== '' && b.mileage !== null && b.mileage !== undefined ? Math.max(0, roundMoney(b.mileage)) : null,
        nextServiceMileage: b.nextServiceMileage !== '' && b.nextServiceMileage !== null && b.nextServiceMileage !== undefined ? Math.max(0, roundMoney(b.nextServiceMileage)) : null,
        ...totals,
        doneDate: (status === 'done' || status === 'delivered') ? today : '',
        createdDate: today,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const inventory = status === 'cancelled'
        ? await readStore(KEYS.inventory, req)
        : await adjustInventoryStock([], job.items, req);

      jobs.push(job);
      await writeStore(KEYS.jobs, jobs, req);
      await upsertCustomerFromJob(job, req);
      const customers = await readStore(KEYS.customers, req);

      res.status(201).json({ job, jobs, inventory, customers });
    } catch (err) {
      console.error('create job error:', err);
      res.status(500).json({ error: 'เปิดใบงานไม่สำเร็จ' });
    }
  });

  function mapJobStatusToBooking(st) {
    if (st === 'done' || st === 'delivered') return 'done';
    if (st === 'in_progress' || st === 'waiting_parts') return 'in_progress';
    if (st === 'cancelled') return 'cancelled';
    return 'waiting';
  }

  async function syncBookingFromJob(job) {
    if (!job || !job.sourceBookingId || typeof writeBooking !== 'function') return;
    const bookings = await readBookings();
    const bk = bookings.find(b => String(b.id || '').toUpperCase() === String(job.sourceBookingId || '').toUpperCase());
    if (!bk) return;
    const mapped = mapJobStatusToBooking(job.status);
    let changed = false;
    if (bk.status !== mapped) { bk.status = mapped; changed = true; }
    if ((job.status === 'done' || job.status === 'delivered') && (job.paymentMethod === 'cash' || job.paymentMethod === 'transfer') && bk.paymentMethod !== job.paymentMethod) {
      bk.paymentMethod = job.paymentMethod; changed = true;
    }
    if (changed) await writeBooking(bk);
  }

  if (app && app.locals) {
    app.locals.syncJobFromBooking = async (booking, req) => {
      if (!booking || !booking.id) return;
      const jobs = await readStore(KEYS.jobs, req);
      const linked = jobs.filter(j => String(j.sourceBookingId || '').toUpperCase() === String(booking.id).toUpperCase());
      if (!linked.length) return;
      const today = getBangkokNow().date;
      let changed = false;
      for (const j of linked) {
        if (booking.status === 'done') {
          if (j.status !== 'done' && j.status !== 'delivered') { j.status = 'done'; changed = true; }
          if (!j.doneDate) { j.doneDate = today; changed = true; }
          if ((booking.paymentMethod === 'cash' || booking.paymentMethod === 'transfer') && !j.paymentMethod) { j.paymentMethod = booking.paymentMethod; changed = true; }
        } else if (booking.status === 'in_progress') {
          if (j.status === 'waiting') { j.status = 'in_progress'; changed = true; }
        } else if (booking.status === 'waiting') {
          if (j.status !== 'waiting' && j.status !== 'cancelled') { j.status = 'waiting'; changed = true; }
        } else if (booking.status === 'cancelled') {
          if (j.status !== 'cancelled') { j.status = 'cancelled'; changed = true; }
        }
        j.updatedAt = new Date().toISOString();
      }
      if (changed) await writeStore(KEYS.jobs, jobs, req);
    };
  }

  app.patch('/api/workshop/jobs/:id', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const [jobs, mechanics] = await Promise.all([
        readStore(KEYS.jobs, req),
        readStore(KEYS.mechanics, req)
      ]);
      const target = jobs.find(x => x.id === req.params.id);
      if (!target) return res.status(404).json({ error: 'ไม่พบใบงานที่ระบุ' });

      const prevWasCancelled = target.status === 'cancelled';
      const prevItems = prevWasCancelled ? [] : (target.items || []);

      const allowedStatus = new Set(['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered', 'cancelled']);
      const nextStatus = b.status && allowedStatus.has(b.status) ? b.status : target.status;

      const merged = {
        ...target,
        ...b,
        plate: b.plate !== undefined ? normPlate(b.plate) : target.plate,
        vehicleType: b.vehicleType !== undefined ? (b.vehicleType === 'car' ? 'car' : 'motorcycle') : target.vehicleType,
        brandModel: b.brandModel !== undefined ? String(b.brandModel || '').trim() : target.brandModel,
        customerName: b.customerName !== undefined ? String(b.customerName || '').trim() : target.customerName,
        phone: b.phone !== undefined ? String(b.phone || '').trim() : target.phone,
        symptom: b.symptom !== undefined ? String(b.symptom || '').trim() : target.symptom,
        notes: b.notes !== undefined ? String(b.notes || '').trim() : target.notes,
        dueDate: b.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(b.dueDate)) ? String(b.dueDate) : target.dueDate,
        dueTime: b.dueTime !== undefined ? String(b.dueTime || '').trim() : target.dueTime,
        status: nextStatus
      };

      const totals = computeJobTotals(merged, mechanics);
      Object.assign(target, merged, totals, { updatedAt: new Date().toISOString() });

      const today = getBangkokNow().date;
      if ((nextStatus === 'done' || nextStatus === 'delivered') && !target.doneDate) {
        target.doneDate = today;
      }

      const nextItems = nextStatus === 'cancelled' ? [] : target.items;
      const inventory = await adjustInventoryStock(prevItems, nextItems, req);

      await writeStore(KEYS.jobs, jobs, req);
      await syncBookingFromJob(target);
      await upsertCustomerFromJob(target, req);
      const customers = await readStore(KEYS.customers, req);

      res.json({ job: target, jobs, inventory, customers });
    } catch (err) {
      console.error('update job error:', err);
      res.status(500).json({ error: 'อัปเดตใบงานไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/jobs/:id', requireAdmin, async (req, res) => {
    const jobs = await readStore(KEYS.jobs, req);
    const target = jobs.find(x => x.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'ไม่พบใบงานที่ระบุ' });
    const prevItems = target.status === 'cancelled' ? [] : (target.items || []);
    const inventory = await adjustInventoryStock(prevItems, [], req);
    const next = jobs.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.jobs, next, req);
    res.json({ ok: true, jobs: next, inventory });
  });

  app.post('/api/workshop/jobs/import-booking', requireAdmin, async (req, res) => {
    try {
      const bookingId = String((req.body || {}).bookingId || '');
      const bookings = (!req.shop || req.shop.slug === 'bangjames') ? await readBookings() : [];
      const bk = bookings.find(x => x.id === bookingId);
      if (!bk) return res.status(404).json({ error: 'ไม่พบคิวจองที่ระบุ' });
      const jobs = await readStore(KEYS.jobs, req);
      const existing = jobs.find(j => j.sourceBookingId === bk.id);
      if (existing) return res.json({ job: existing, jobs, alreadyImported: true });

      const mechanics = await readStore(KEYS.mechanics, req);
      const items = (bk.serviceNames || []).map(name => ({
        inventoryId: '',
        name,
        category: 'labor',
        qty: 1,
        costPrice: 0,
        sellPrice: 0
      }));
      const basePrice = Math.max(0, roundMoney(bk.totalPrice));
      const extraFee = Math.max(0, roundMoney(bk.extraFee));
      if (items.length === 1) {
        items[0].sellPrice = basePrice;
      } else if (items.length > 1) {
        items[0].sellPrice = basePrice;
      } else if (basePrice > 0) {
        items.push({ inventoryId: '', name: 'ค่าบริการตามคิวจอง', category: 'labor', qty: 1, costPrice: 0, sellPrice: basePrice });
      }
      if (extraFee > 0) {
        items.push({ inventoryId: '', name: bk.extraNote || 'ค่าใช้จ่ายเพิ่มเติม', category: 'part', qty: 1, costPrice: 0, sellPrice: extraFee });
      }

      const totals = computeJobTotals({ items, discount: 0, vatEnabled: false, paidAmount: bk.status === 'done' ? (basePrice + extraFee) : 0 }, mechanics);
      const today = getBangkokNow().date;
      const statusMap = { waiting: 'waiting', in_progress: 'in_progress', done: 'done', cancelled: 'cancelled' };

      const job = {
        id: makeId('JB', jobs),
        sourceBookingId: bk.id,
        plate: normPlate(bk.plate || ''),
        vehicleType: 'motorcycle',
        brandModel: bk.submodel || bk.modelName || '',
        customerName: bk.customerName || '',
        phone: bk.customerPhone || '',
        symptom: (bk.serviceNames || []).join(', '),
        notes: bk.note || '',
        status: statusMap[bk.status] || 'waiting',
        dueDate: bk.date || today,
        dueTime: bk.time || '18:00',
        paymentMethod: bk.paymentMethod || (totals.debtAmount > 0 ? 'credit' : 'cash'),
        mileage: bk.mileage ?? null,
        nextServiceMileage: bk.nextServiceMileage ?? null,
        ...totals,
        doneDate: bk.status === 'done' ? (bk.date || today) : '',
        createdDate: bk.date || today,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      jobs.push(job);
      await writeStore(KEYS.jobs, jobs, req);
      await upsertCustomerFromJob(job, req);
      const customers = await readStore(KEYS.customers, req);
      res.status(201).json({ job, jobs, customers });
    } catch (err) {
      res.status(500).json({ error: 'นำเข้าคิวเป็นใบงานไม่สำเร็จ' });
    }
  });

  // Projects Tracker
  app.post('/api/workshop/projects', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const title = String(b.title || '').trim();
      if (!title) return res.status(400).json({ error: 'กรุณากรอกชื่อโปรเจกต์' });
      const list = await readStore(KEYS.projects, req);
      const milestones = Array.isArray(b.milestones)
        ? b.milestones.map(m => ({ text: String(m.text || '').trim(), done: Boolean(m.done) })).filter(m => m.text)
        : [];
      const data = {
        title,
        plate: normPlate(b.plate || ''),
        customerName: String(b.customerName || '').trim(),
        vehicleType: b.vehicleType === 'car' ? 'car' : 'motorcycle',
        status: ['planning', 'in_progress', 'testing', 'done'].includes(b.status) ? b.status : 'planning',
        progress: Math.max(0, Math.min(100, roundMoney(b.progress))),
        budget: Math.max(0, roundMoney(b.budget)),
        spent: Math.max(0, roundMoney(b.spent)),
        dueDate: String(b.dueDate || '').trim(),
        notes: String(b.notes || '').trim(),
        milestones,
        updatedAt: new Date().toISOString()
      };
      let row = b.id ? list.find(x => x.id === b.id) : null;
      if (row) {
        Object.assign(row, data);
      } else {
        row = { id: makeId('PRJ', list), ...data, createdAt: new Date().toISOString() };
        list.push(row);
      }
      await writeStore(KEYS.projects, list, req);
      res.json({ project: row, projects: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกโปรเจกต์ไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/projects/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.projects, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.projects, next, req);
    res.json({ ok: true, projects: next });
  });

  // Dyno / Tune & Car Engine Compression Logs
  app.post('/api/workshop/logs', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const type = b.type === 'car_engine' ? 'car_engine' : 'moto_dyno';
      const plate = normPlate(b.plate || '');
      const model = String(b.model || '').trim();
      if (!plate && !model) return res.status(400).json({ error: 'กรุณากรอกทะเบียนหรือรุ่นรถ' });
      const list = await readStore(KEYS.logs, req);
      const today = getBangkokNow().date;
      const row = {
        id: b.id || makeId('LOG', list),
        type,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : today,
        plate,
        model,
        customerName: String(b.customerName || '').trim(),
        customerPhone: String(b.customerPhone || '').replace(/\D/g, '').slice(0, 15),
        sourceBookingId: String(b.sourceBookingId || '').trim().toUpperCase(),
        curvePoints: Array.isArray(b.curvePoints)
          ? b.curvePoints
              .map(pt => ({
                rpm: pt && pt.rpm !== '' && pt.rpm !== null && pt.rpm !== undefined ? Math.max(0, Math.round(cleanNum(pt.rpm, 0))) : null,
                hpBefore: pt && pt.hpBefore !== '' && pt.hpBefore !== null && pt.hpBefore !== undefined ? Number(cleanNum(pt.hpBefore, 0).toFixed(2)) : null,
                hpAfter: pt && pt.hpAfter !== '' && pt.hpAfter !== null && pt.hpAfter !== undefined ? Number(cleanNum(pt.hpAfter, 0).toFixed(2)) : null,
                torqueAfter: pt && pt.torqueAfter !== '' && pt.torqueAfter !== null && pt.torqueAfter !== undefined ? Number(cleanNum(pt.torqueAfter, 0).toFixed(2)) : null,
                afr: pt && pt.afr !== '' && pt.afr !== null && pt.afr !== undefined ? Number(cleanNum(pt.afr, 0).toFixed(2)) : null
              }))
              .filter(pt => pt.rpm !== null && pt.rpm > 0 && (pt.hpBefore !== null || pt.hpAfter !== null || pt.torqueAfter !== null || pt.afr !== null))
              .sort((a, b2) => a.rpm - b2.rpm)
              .slice(0, 60)
          : [],
        // Moto dyno fields
        ecuFile: String(b.ecuFile || '').trim(),
        mods: String(b.mods || '').trim(),
        hpBefore: b.hpBefore !== '' && b.hpBefore !== undefined ? cleanNum(b.hpBefore, 0) : null,
        hpAfter: b.hpAfter !== '' && b.hpAfter !== undefined ? cleanNum(b.hpAfter, 0) : null,
        torqueBefore: b.torqueBefore !== '' && b.torqueBefore !== undefined ? cleanNum(b.torqueBefore, 0) : null,
        torqueAfter: b.torqueAfter !== '' && b.torqueAfter !== undefined ? cleanNum(b.torqueAfter, 0) : null,
        afr: String(b.afr || '').trim(),
        maxRpm: b.maxRpm !== '' && b.maxRpm !== undefined ? roundMoney(b.maxRpm) : null,
        peakSpeed: b.peakSpeed !== '' && b.peakSpeed !== undefined ? Number(cleanNum(b.peakSpeed, 0).toFixed(1)) : null,
        runTime: String(b.runTime || '').trim(),
        peakHpRpm: b.peakHpRpm !== '' && b.peakHpRpm !== undefined ? roundMoney(b.peakHpRpm) : null,
        peakTorqueRpm: b.peakTorqueRpm !== '' && b.peakTorqueRpm !== undefined ? roundMoney(b.peakTorqueRpm) : null,
        // Car engine compression fields
        mileage: b.mileage !== '' && b.mileage !== undefined ? roundMoney(b.mileage) : null,
        cyl1: b.cyl1 !== '' && b.cyl1 !== undefined ? cleanNum(b.cyl1, 0) : null,
        cyl2: b.cyl2 !== '' && b.cyl2 !== undefined ? cleanNum(b.cyl2, 0) : null,
        cyl3: b.cyl3 !== '' && b.cyl3 !== undefined ? cleanNum(b.cyl3, 0) : null,
        cyl4: b.cyl4 !== '' && b.cyl4 !== undefined ? cleanNum(b.cyl4, 0) : null,
        cyl5: b.cyl5 !== '' && b.cyl5 !== undefined ? cleanNum(b.cyl5, 0) : null,
        cyl6: b.cyl6 !== '' && b.cyl6 !== undefined ? cleanNum(b.cyl6, 0) : null,
        oilSpec: String(b.oilSpec || '').trim(),
        coolantCheck: String(b.coolantCheck || '').trim(),
        sparkPlug: String(b.sparkPlug || '').trim(),
        notes: String(b.notes || '').trim(),
        createdAt: new Date().toISOString()
      };
      const existingIdx = list.findIndex(x => x.id === row.id);
      if (existingIdx >= 0) list[existingIdx] = row;
      else list.push(row);
      await writeStore(KEYS.logs, list, req);
      res.json({ log: row, logs: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกผลจูน/วัดกำลังอัดไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/logs/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.logs, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.logs, next, req);
    res.json({ ok: true, logs: next });
  });

  // Operating Expenses
  app.post('/api/workshop/expenses', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const amount = roundMoney(b.amount);
      if (amount <= 0) return res.status(400).json({ error: 'จำนวนเงินต้องมากกว่า 0' });
      const list = await readStore(KEYS.expenses, req);
      const today = getBangkokNow().date;
      const row = {
        id: makeId('EXP', list),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : today,
        category: String(b.category || 'other').trim(),
        description: String(b.description || '').trim() || 'ค่าใช้จ่ายร้าน',
        amount,
        createdAt: new Date().toISOString()
      };
      list.push(row);
      await writeStore(KEYS.expenses, list, req);
      res.json({ expense: row, expenses: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกค่าใช้จ่ายไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/expenses/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.expenses, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.expenses, next, req);
    res.json({ ok: true, expenses: next });
  });

  // Daily Closing (ปิดยอดรายวัน)
  app.post('/api/workshop/closings', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const today = getBangkokNow().date;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : today;
      const [bookings, jobs, expenses, closings] = await Promise.all([
        readBookings(),
        readStore(KEYS.jobs, req),
        readStore(KEYS.expenses, req),
        readStore(KEYS.closings, req)
      ]);

      const importedIds = new Set(jobs.map(j => j.sourceBookingId).filter(Boolean));
      const dayBookings = bookings.filter(x => x.status === 'done' && x.date === date && !importedIds.has(x.id));
      const dayJobs = jobs.filter(j => (j.status === 'done' || j.status === 'delivered') && (j.doneDate || j.dueDate || j.createdDate) === date);
      const dayExpenses = expenses.filter(e => e.date === date);

      const qrRevenue = dayBookings.reduce((s, x) => s + roundMoney(x.totalPrice) + roundMoney(x.extraFee), 0);
      const jobRevenue = dayJobs.reduce((s, j) => s + roundMoney(j.grandTotal), 0);
      const cashTotal =
        dayBookings.filter(x => x.paymentMethod === 'cash').reduce((s, x) => s + roundMoney(x.totalPrice) + roundMoney(x.extraFee), 0) +
        dayJobs.filter(j => j.paymentMethod === 'cash').reduce((s, j) => s + roundMoney(j.paidAmount), 0);
      const transferTotal =
        dayBookings.filter(x => x.paymentMethod === 'transfer').reduce((s, x) => s + roundMoney(x.totalPrice) + roundMoney(x.extraFee), 0) +
        dayJobs.filter(j => j.paymentMethod === 'transfer').reduce((s, j) => s + roundMoney(j.paidAmount), 0);
      const debtTotal = dayJobs.reduce((s, j) => s + roundMoney(j.debtAmount), 0);
      const partsCost = dayJobs.reduce((s, j) => s + roundMoney(j.partsCostTotal), 0);
      const commissionTotal = dayJobs.reduce((s, j) => s + roundMoney(j.commissionAmount), 0);
      const expenseTotal = dayExpenses.reduce((s, e) => s + roundMoney(e.amount), 0);
      const totalRevenue = qrRevenue + jobRevenue;
      const netProfit = totalRevenue - partsCost - commissionTotal - expenseTotal;

      const row = {
        id: `CLS-${date}`,
        date,
        qrCount: dayBookings.length,
        jobCount: dayJobs.length,
        qrRevenue,
        jobRevenue,
        totalRevenue,
        cashTotal,
        transferTotal,
        debtTotal,
        partsCost,
        commissionTotal,
        expenseTotal,
        netProfit,
        cashDrawerCount: roundMoney(b.cashDrawerCount),
        note: String(b.note || '').trim(),
        closedAt: new Date().toISOString()
      };

      const idx = closings.findIndex(c => c.date === date);
      if (idx >= 0) closings[idx] = row;
      else closings.push(row);
      closings.sort((a, z) => z.date.localeCompare(a.date));
      await writeStore(KEYS.closings, closings, req);
      res.json({ closing: row, closings });
    } catch (err) {
      res.status(500).json({ error: 'ปิดยอดรายวันไม่สำเร็จ' });
    }
  });

  // 12-Month Profit & Loss Summary
  app.get('/api/workshop/pnl', requireAdmin, async (req, res) => {
    try {
      const today = getBangkokNow().date;
      const year = /^\d{4}$/.test(String(req.query.year || '')) ? String(req.query.year) : today.slice(0, 4);
      const [bookings, jobs, expenses] = await Promise.all([
        readBookings(),
        readStore(KEYS.jobs, req),
        readStore(KEYS.expenses, req)
      ]);
      const importedIds = new Set(jobs.map(j => j.sourceBookingId).filter(Boolean));

      const months = [];
      for (let m = 1; m <= 12; m++) {
        const ym = `${year}-${String(m).padStart(2, '0')}`;
        const mBk = bookings.filter(x => x.status === 'done' && String(x.date || '').startsWith(ym) && !importedIds.has(x.id));
        const mJobs = jobs.filter(j => (j.status === 'done' || j.status === 'delivered') && String(j.doneDate || j.dueDate || j.createdDate || '').startsWith(ym));
        const mExp = expenses.filter(e => String(e.date || '').startsWith(ym));

        const qrRevenue = mBk.reduce((s, x) => s + roundMoney(x.totalPrice) + roundMoney(x.extraFee), 0);
        const jobRevenue = mJobs.reduce((s, j) => s + roundMoney(j.grandTotal), 0);
        const revenue = qrRevenue + jobRevenue;
        const partsCost = mJobs.reduce((s, j) => s + roundMoney(j.partsCostTotal), 0);
        const commission = mJobs.reduce((s, j) => s + roundMoney(j.commissionAmount), 0);
        const operatingExpense = mExp.reduce((s, e) => s + roundMoney(e.amount), 0);
        const grossProfit = revenue - partsCost;
        const netProfit = grossProfit - commission - operatingExpense;

        months.push({ month: ym, qrRevenue, jobRevenue, revenue, partsCost, grossProfit, commission, operatingExpense, netProfit, jobCount: mBk.length + mJobs.length });
      }
      res.json({ year, months });
    } catch (err) {
      res.status(500).json({ error: 'คำนวณงบกำไรขาดทุนไม่สำเร็จ' });
    }
  });
  // Public privacy-safe Dyno/Tune Showcase (for customer booking page)
  app.get('/api/workshop/public-showcase', async (req, res) => {
    try {
      const logs = await readStore(KEYS.logs, req);
      const items = logs
        .filter(l => l && l.model)
        .slice(-12)
        .reverse()
        .map(l => {
          const hp1 = Number(l.hpBefore);
          const hp2 = Number(l.hpAfter);
          const hpGain = (Number.isFinite(hp1) && Number.isFinite(hp2) && hp1 > 0 && hp2 > 0)
            ? Number((hp2 - hp1).toFixed(1))
            : null;
          const hpPct = (hpGain !== null && hp1 > 0) ? Math.round((hpGain / hp1) * 100) : null;
          return {
            id: l.id,
            type: l.type || 'moto_dyno',
            model: l.model,
            date: l.date || '',
            ecuFile: l.ecuFile || '',
            hpBefore: l.hpBefore ?? null,
            hpAfter: l.hpAfter ?? null,
            hpGain,
            hpPct,
            torqueAfter: l.torqueAfter ?? null,
            afr: l.afr || '',
            maxRpm: l.maxRpm ?? null,
            peakSpeed: l.peakSpeed ?? null,
            runTime: l.runTime || '',
            peakHpRpm: l.peakHpRpm ?? null,
            peakTorqueRpm: l.peakTorqueRpm ?? null,
            notes: l.notes || '',
            hasGraph: Array.isArray(l.curvePoints) && l.curvePoints.length >= 2,
            curvePoints: Array.isArray(l.curvePoints) ? l.curvePoints : []
          };
        });
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: 'โหลดผลงานจูนไม่สำเร็จ' });
    }
  });

  // Public Loyalty Stamps Lookup by phone (privacy-safe)
  const normPhone = (p) => String(p || '').replace(/\D/g, '');
  app.get('/api/workshop/public-loyalty', async (req, res) => {
    try {
      const rawPhone = normPhone(req.query.phone);
      if (rawPhone.length < 6) return res.json({ found: false, totalVisits: 0, stamps: 0, target: 5, rewardsAvailable: 0, redeemedCount: 0 });
      const [jobs, loyalty] = await Promise.all([
        readStore(KEYS.jobs, req),
        readStore(KEYS.loyalty, req)
      ]);
      const matched = jobs.filter(j => (j.status === 'done' || j.status === 'delivered') && normPhone(j.phone).endsWith(rawPhone.slice(-8)));
      const totalVisits = matched.length;
      const rec = loyalty.find(x => normPhone(x.phone) === rawPhone || (rawPhone.length >= 8 && normPhone(x.phone).endsWith(rawPhone.slice(-8))));
      const redeemedCount = rec ? Math.max(0, Math.floor(cleanNum(rec.redeemedCount, 0))) : 0;
      const spentStamps = redeemedCount * 5;
      const remaining = Math.max(0, totalVisits - spentStamps);
      const rewardsAvailable = Math.floor(remaining / 5);
      const stamps = remaining % 5;
      const lastJob = matched.slice().sort((a, b) => String(b.doneDate || b.createdDate || '').localeCompare(String(a.doneDate || a.createdDate || '')))[0];
      res.json({
        found: totalVisits > 0,
        lastModel: lastJob ? (lastJob.brandModel || '') : '',
        totalVisits,
        stamps,
        target: 5,
        rewardsAvailable,
        redeemedCount
      });
    } catch (err) {
      res.status(500).json({ error: 'ตรวจสอบแต้มสะสมไม่สำเร็จ' });
    }
  });

  // Admin: redeem 1 loyalty reward (5 stamps)
  app.post('/api/workshop/loyalty/redeem', requireAdmin, async (req, res) => {
    try {
      const phone = normPhone(req.body && req.body.phone);
      if (phone.length < 6) return res.status(400).json({ error: 'กรุณาระบุเบอร์โทรลูกค้าให้ถูกต้อง' });
      const [jobs, loyalty] = await Promise.all([
        readStore(KEYS.jobs, req),
        readStore(KEYS.loyalty, req)
      ]);
      const totalVisits = jobs.filter(j => (j.status === 'done' || j.status === 'delivered') && normPhone(j.phone).endsWith(phone.slice(-8))).length;
      let rec = loyalty.find(x => normPhone(x.phone) === phone || (phone.length >= 8 && normPhone(x.phone).endsWith(phone.slice(-8))));
      const currentRedeemed = rec ? Math.max(0, Math.floor(cleanNum(rec.redeemedCount, 0))) : 0;
      if (totalVisits - currentRedeemed * 5 < 5) {
        return res.status(400).json({ error: 'แต้มสะสมยังไม่ครบ 5 ครั้งสำหรับแลกสิทธิ์' });
      }
      if (rec) {
        rec.redeemedCount = currentRedeemed + 1;
        rec.lastRedeemedAt = new Date().toISOString();
      } else {
        rec = { id: makeId('LYL', loyalty), phone, redeemedCount: 1, lastRedeemedAt: new Date().toISOString() };
        loyalty.push(rec);
      }
      await writeStore(KEYS.loyalty, loyalty, req);
      res.json({ ok: true, loyalty });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกการแลกแต้มไม่สำเร็จ' });
    }
  });

  // Admin: Service Preset Packages CRUD
  app.get('/api/workshop/presets', requireAdmin, async (req, res) => {
    const presets = await readStore(KEYS.presets, req);
    res.json({ presets });
  });

  app.post('/api/workshop/presets', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      if (!name) return res.status(400).json({ error: 'กรุณากรอกชื่อชุดบริการ' });
      const list = await readStore(KEYS.presets, req);
      const items = Array.isArray(b.items) ? b.items.map(it => ({
        inventoryId: String(it.inventoryId || ''),
        name: String(it.name || '').trim(),
        category: ['part', 'accessory', 'fluid', 'labor'].includes(it.category) ? it.category : 'part',
        qty: Math.max(0.1, cleanNum(it.qty, 1)),
        costPrice: Math.max(0, roundMoney(it.costPrice)),
        sellPrice: Math.max(0, roundMoney(it.sellPrice))
      })).filter(it => it.name) : [];
      let row = b.id ? list.find(x => x.id === b.id) : null;
      if (row) {
        row.name = name;
        row.desc = String(b.desc || '').trim();
        row.items = items;
      } else {
        row = { id: makeId('PRE', list), name, desc: String(b.desc || '').trim(), items };
        list.push(row);
      }
      await writeStore(KEYS.presets, list, req);
      res.json({ preset: row, presets: list });
    } catch (err) {
      res.status(500).json({ error: 'บันทึกชุดบริการไม่สำเร็จ' });
    }
  });

  app.delete('/api/workshop/presets/:id', requireAdmin, async (req, res) => {
    const list = await readStore(KEYS.presets, req);
    const next = list.filter(x => x.id !== req.params.id);
    await writeStore(KEYS.presets, next, req);
    res.json({ ok: true, presets: next });
  });

  // Admin: One-click deliver & collect full payment
  app.post('/api/workshop/jobs/:id/quick-deliver', requireAdmin, async (req, res) => {
    try {
      const jobs = await readStore(KEYS.jobs, req);
      const job = jobs.find(j => j.id === req.params.id);
      if (!job) return res.status(404).json({ error: 'ไม่พบใบงานนี้' });
      const method = (req.body && ['cash', 'transfer', 'card', 'other'].includes(req.body.paymentMethod))
        ? req.body.paymentMethod
        : (job.paymentMethod || 'transfer');
      const total = roundMoney(job.grandTotal);
      job.status = 'delivered';
      job.paymentMethod = method;
      job.paidAmount = total;
      job.debtAmount = 0;
      job.doneDate = job.doneDate || getBangkokNow().date;
      job.updatedAt = new Date().toISOString();
      await writeStore(KEYS.jobs, jobs, req);
      await syncBookingFromJob(job);
      const inventory = await readStore(KEYS.inventory, req);
      const customers = await readStore(KEYS.customers, req);
      res.json({ ok: true, job, jobs, inventory, customers });
    } catch (err) {
      res.status(500).json({ error: 'ส่งมอบและรับเงินไม่สำเร็จ' });
    }
  });
  // Public lookup for customer's own Dyno graph & horsepower (by plate, phone, or Q-XXX booking ID)
  app.get('/api/workshop/public-dyno', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      if (q.length < 2) return res.json({ items: [] });
      const qLower = q.toLowerCase();
      const qPlate = normPlate(q).replace(/\s+/g, '').toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      const [logs, jobs, bookings] = await Promise.all([
        readStore(KEYS.logs, req),
        readStore(KEYS.jobs, req),
        readBookings()
      ]);

      // Collect plates linked to matching booking/job IDs or phone
      const matchedPlates = new Set();
      const matchedBookingIds = new Set();
      if (/^q-?\d+$/i.test(q)) matchedBookingIds.add(q.toUpperCase());
      bookings.forEach(bk => {
        const bp = String(bk.phone || '').replace(/\D/g, '');
        const bPlate = normPlate(bk.plate || '').replace(/\s+/g, '').toLowerCase();
        if (String(bk.id || '').toLowerCase() === qLower || (qDigits.length >= 6 && bp.endsWith(qDigits.slice(-8))) || (qPlate.length >= 3 && bPlate && bPlate.includes(qPlate))) {
          if (bk.id) matchedBookingIds.add(String(bk.id).toUpperCase());
          if (bPlate) matchedPlates.add(bPlate);
        }
      });
      jobs.forEach(j => {
        const jp = String(j.phone || '').replace(/\D/g, '');
        const jPlate = normPlate(j.plate || '').replace(/\s+/g, '').toLowerCase();
        if (String(j.id || '').toLowerCase() === qLower || (j.sourceBookingId && matchedBookingIds.has(String(j.sourceBookingId).toUpperCase())) || (qDigits.length >= 6 && jp.endsWith(qDigits.slice(-8))) || (qPlate.length >= 3 && jPlate && jPlate.includes(qPlate))) {
          if (j.sourceBookingId) matchedBookingIds.add(String(j.sourceBookingId).toUpperCase());
          if (jPlate) matchedPlates.add(jPlate);
        }
      });

      const items = logs
        .filter(l => {
          const lp = normPlate(l.plate || '').replace(/\s+/g, '').toLowerCase();
          const lPhone = String(l.customerPhone || '').replace(/\D/g, '');
          const lBk = String(l.sourceBookingId || '').toUpperCase();
          if (lBk && matchedBookingIds.has(lBk)) return true;
          if (qDigits.length >= 6 && lPhone && lPhone.endsWith(qDigits.slice(-8))) return true;
          if (lp && (matchedPlates.has(lp) || (qPlate.length >= 3 && lp.includes(qPlate)))) return true;
          return false;
        })
        .slice()
        .reverse()
        .map(l => {
          const hp1 = Number(l.hpBefore);
          const hp2 = Number(l.hpAfter);
          const hpGain = (Number.isFinite(hp1) && Number.isFinite(hp2) && hp1 > 0 && hp2 > 0)
            ? Number((hp2 - hp1).toFixed(1))
            : null;
          const hpPct = (hpGain !== null && hp1 > 0) ? Math.round((hpGain / hp1) * 100) : null;
          return {
            id: l.id,
            type: l.type || 'moto_dyno',
            date: l.date || '',
            plate: l.plate || '',
            model: l.model || '',
            ecuFile: l.ecuFile || '',
            hpBefore: l.hpBefore ?? null,
            hpAfter: l.hpAfter ?? null,
            hpGain,
            hpPct,
            torqueAfter: l.torqueAfter ?? null,
            afr: l.afr || '',
            maxRpm: l.maxRpm ?? null,
            peakSpeed: l.peakSpeed ?? null,
            runTime: l.runTime || '',
            peakHpRpm: l.peakHpRpm ?? null,
            peakTorqueRpm: l.peakTorqueRpm ?? null,
            cyl1: l.cyl1 ?? null,
            cyl2: l.cyl2 ?? null,
            cyl3: l.cyl3 ?? null,
            cyl4: l.cyl4 ?? null,
            cyl5: l.cyl5 ?? null,
            cyl6: l.cyl6 ?? null,
            notes: l.notes || '',
            hasGraph: Array.isArray(l.curvePoints) && l.curvePoints.length >= 2,
            curvePoints: Array.isArray(l.curvePoints) ? l.curvePoints : []
          };
        });
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: 'ค้นหากราฟและผลจูนไม่สำเร็จ' });
    }
  });
};
