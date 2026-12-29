/* Workshop ERP Module - Bold Color-Coded Garage UI (อู่บังเจมส์ รีแมพ & เซอร์วิส + SaaS Multi-Tenant) */
(function () {
  const TOKEN_KEY = 'moto_remap_admin_token_v1';
  const API_BASE = '/api/workshop';

  const ws = {
    initialized: false,
    loaded: false,
    loading: false,
    activeSubTab: 'home', // home | quick | board | alerts | inventory | customers | mechanics | projects | logs | closing | finance
    today: new Date().toISOString().slice(0, 10),
    shop: null,
    customers: [],
    inventory: [],
    invSearch: '',
    mechanics: [],
    jobs: [],
    projects: [],
    logs: [],
    expenses: [],
    closings: [],
    presets: [],
    loyalty: [],
    pnl: null,
    pnlYear: String(new Date().getFullYear()),
    monthlyTarget: 150000,
    closingDate: new Date().toISOString().slice(0, 10),
    closingFloat: 2000,
    closingActualCash: '',
    bookings: [],
    selectedBookingId: '',
    autoApplyBookingId: '',
    editingInvId: null,
    logCurveDraft: [{ rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' }],
    editingJobId: null,
    jobItemsDraft: []
  };

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmt(n) {
    return (Number(n) || 0).toLocaleString('th-TH');
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
    else console.log('[Workshop]', msg);
  }

  function getTrackUrl(jobId) {
    const slug = (ws.shop && ws.shop.slug && ws.shop.slug !== 'bangjames') ? `shop=${encodeURIComponent(ws.shop.slug)}&` : '';
    return `${window.location.origin}/track.html?${slug}q=${encodeURIComponent(jobId)}`;
  }

  async function api(path, options = {}) {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 402) {
      const msg = data.error || 'แพ็กเกจรายเดือนหมดอายุ กรุณาต่ออายุที่เจ้าของระบบ (099-790-4459)';
      toast(msg);
      throw new Error(msg);
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function loadBootstrap(force = false) {
    const root = ensureRootAndModals();
    if (!getToken()) {
      if (root) {
        root.innerHTML = `<div class="p-4 text-center text-xs text-slate-600 font-bold">กรุณาออกจากระบบแล้วเข้าสู่ระบบแอดมินใหม่อีกครั้งเพื่อเปิดใช้งานระบบบริหารอู่ 10 ฟีเจอร์</div>`;
      }
      return;
    }
    if (ws.loading) return;
    if (ws.loaded && !force) {
      const ae = document.activeElement;
      const typingInside = ae && root && root.contains(ae) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName);
      if (!typingInside) render();
      return;
    }
    ws.loading = true;
    if (root && !ws.loaded) {
      root.innerHTML = `<div class="p-6 text-center text-xs text-slate-600 font-bold">กำลังโหลดระบบบริหารอู่ 10 ฟีเจอร์...</div>`;
    }
    try {
      const d = await api('/bootstrap');
      ws.today = d.today || ws.today;
      ws.closingDate = ws.closingDate || ws.today;
      ws.shop = d.shop || null;
      ws.customers = d.customers || [];
      ws.inventory = d.inventory || [];
      ws.mechanics = d.mechanics || [];
      ws.jobs = d.jobs || [];
      ws.projects = d.projects || [];
      ws.logs = d.logs || [];
      ws.expenses = d.expenses || [];
      ws.closings = d.closings || [];
      ws.presets = Array.isArray(d.presets) ? d.presets : [];
      ws.loyalty = Array.isArray(d.loyalty) ? d.loyalty : [];
      ws.pnlYear = ws.today.slice(0, 4);
      if (!ws.shop || ws.shop.isMaster) {
        try {
          const bRes = await fetch('/api/bookings', { headers: { 'Authorization': `Bearer ${getToken()}` } });
          if (bRes.ok) {
            const bData = await bRes.json();
            ws.bookings = Array.isArray(bData.bookings) ? bData.bookings : [];
          }
        } catch { ws.bookings = []; }
      } else {
        ws.bookings = [];
      }
      ws.loaded = true;
      await loadPnl(ws.pnlYear);
      render();
    } catch (err) {
      console.warn('Workshop bootstrap error:', err.message);
      if (root) {
        root.innerHTML = `<div class="p-5 rounded-xl bg-rose-50 border border-rose-200 text-center space-y-2 text-xs">
          <p class="font-extrabold text-rose-700">โหลดระบบบริหารอู่ 10 ฟีเจอร์ไม่สำเร็จ</p>
          <p class="text-rose-600">${esc(err.message)}</p>
          <p class="text-slate-600">ถ้าขึ้น HTTP 404 แปลว่ายังไม่ได้อัปโหลดไฟล์ <strong>workshop-api.js</strong> และ <strong>server.js</strong> ขึ้น GitHub • ถ้าขึ้น 401 ให้กดออกจากระบบแล้วล็อกอินใหม่ครับ</p>
          <button type="button" id="ws-retry-boot-btn" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold">ลองใหม่อีกครั้ง</button>
        </div>`;
        root.querySelector('#ws-retry-boot-btn')?.addEventListener('click', () => loadBootstrap(true));
      }
    } finally {
      ws.loading = false;
    }
  }

  async function loadPnl(year) {
    try {
      ws.pnlYear = String(year);
      ws.pnl = await api(`/pnl?year=${encodeURIComponent(ws.pnlYear)}`);
    } catch { ws.pnl = null; }
  }

  function daysBetween(fromYmd, toYmd) {
    const a = new Date(`${fromYmd}T00:00:00Z`).getTime();
    const b = new Date(`${toYmd}T00:00:00Z`).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  function getUrgencyInfo(job) {
    if (!job || ['done', 'delivered', 'cancelled'].includes(job.status)) return { type: 'normal', text: '' };
    const d = String(job.dueDate || '');
    if (!d) return { type: 'normal', text: '' };
    const diff = daysBetween(ws.today, d);
    if (diff < 0) return { type: 'overdue', text: `เลยนัด ${Math.abs(diff)} วัน` };
    if (diff === 0) return { type: 'due_today', text: 'นัดรับวันนี้' };
    return { type: 'normal', text: `เหลือ ${diff} วัน` };
  }

  function statusLabel(s) {
    return {
      waiting: 'รอคิว',
      in_progress: 'กำลังทำ',
      waiting_parts: 'รออะไหล่',
      done: 'เสร็จ รอรับรถ',
      delivered: 'ส่งมอบแล้ว',
      cancelled: 'ยกเลิก'
    }[s] || s;
  }

  function catLabel(c) {
    return { part: 'อะไหล่', accessory: 'ของแต่ง', fluid: 'ของเหลว', labor: 'ค่าแรง' }[c] || c;
  }

  function computeAlerts() {
    const dueUrgent = ws.jobs.filter(j => {
      const u = getUrgencyInfo(j);
      return u.type === 'overdue' || u.type === 'due_today';
    });
    const debtors = ws.jobs.filter(j => j.status !== 'cancelled' && Number(j.debtAmount) > 0);
    const lowStock = ws.inventory.filter(i => i.category !== 'labor' && Number(i.stock) <= Number(i.minStock));
    const serviceDue = ws.customers.filter(c => Number(c.nextServiceMileage) > 0 && Number(c.currentMileage) >= Number(c.nextServiceMileage) - 500);
    const taxPrb = [];
    ws.customers.forEach(c => {
      if (c.taxExpiry) {
        const diff = daysBetween(ws.today, c.taxExpiry);
        if (diff !== null && diff <= 30) taxPrb.push({ ...c, alertType: 'ภาษี', expiryDate: c.taxExpiry, daysLeft: diff });
      }
      if (c.prbExpiry) {
        const diff = daysBetween(ws.today, c.prbExpiry);
        if (diff !== null && diff <= 30) taxPrb.push({ ...c, alertType: 'พ.ร.บ.', expiryDate: c.prbExpiry, daysLeft: diff });
      }
    });
    return { dueUrgent, debtors, lowStock, serviceDue, taxPrb, total: dueUrgent.length + debtors.length + lowStock.length + serviceDue.length + taxPrb.length };
  }

  function getStockValue() {
    return ws.inventory
      .filter(i => i.category !== 'labor')
      .reduce((s, i) => s + Math.round((Number(i.costPrice) || 0) * (Number(i.stock) || 0)), 0);
  }

  function buildChatMessages(job) {
    const plate = job.plate || '-';
    const model = job.brandModel || '-';
    const name = job.customerName || 'ลูกค้า';
    const total = fmt(job.grandTotal);
    const debt = fmt(job.debtAmount);
    const due = job.dueDate ? `${job.dueDate} ${job.dueTime || ''} น.` : '-';
    const cust = ws.customers.find(c => (c.plate || '').toUpperCase() === plate.toUpperCase()) || {};
    const taxDate = cust.taxExpiry || 'เร็วๆ นี้';
    const prbDate = cust.prbExpiry || 'เร็วๆ นี้';
    const nextKm = fmt(job.nextServiceMileage || cust.nextServiceMileage || 0);
    const shopName = (ws.shop && ws.shop.name) || 'อู่บังเจมส์ รีแมพ & เซอร์วิส';

    return [
      { title: '1. ยืนยันรับรถ / เปิดใบงาน', text: `สวัสดีครับคุณ${name} 🏍️ ${shopName} ได้รับรถ ${model} ทะเบียน ${plate} เรียบร้อยแล้ว (ใบงาน ${job.id})\nรายการ: ${job.symptom || 'ตรวจเช็ค/ซ่อมบำรุง'}\nยอดประเมิน: ฿${total}\nกำหนดรับรถ: ${due}\nเช็กสถานะรถได้ที่: ${getTrackUrl(job.id)}\nสอบถามเพิ่มเติมโทร 099-790-4459 ครับ` },
      { title: '2. แจ้งความคืบหน้า / กำลังทำ', text: `อัปเดตงานครับคุณ${name} 🔧 รถ ${model} (${plate}) ใบงาน ${job.id} ช่างกำลังดำเนินการอยู่ในขั้นตอน "${statusLabel(job.status)}" ครับ\nเช็กสถานะล่าสุดได้ที่: ${getTrackUrl(job.id)}\nหากมีความคืบหน้าจะรีบแจ้งทันทีครับ` },
      { title: '3. แจ้งรถเสร็จพร้อมรับ & ยอดชำระ', text: `แจ้งรถเสร็จแล้วครับคุณ${name} ✅ รถ ${model} (${plate}) ใบงาน ${job.id} พร้อมรับรถแล้วครับ\nยอดชำระสุทธิ: ฿${total}${Number(job.debtAmount) > 0 ? ` (คงค้าง ฿${debt})` : ' (ชำระครบแล้ว)'}\nร้านเปิด 13:00–22:00 น. โทร 099-790-4459 ขอบคุณครับ` },
      { title: '4. แจ้งเตือนยอดค้างชำระ', text: `สวัสดีครับคุณ${name} ขออนุญาตแจ้งยอดค้างชำระใบงาน ${job.id} (${model} ${plate}) จำนวน ฿${debt} ครับ สะดวกชำระผ่านเงินสดหรือโอนบัญชีร้านได้เลยครับ ขอบคุณมากครับ` },
      { title: '5. แจ้งเตือนครบกำหนดเช็คระยะ', text: `สวัสดีครับคุณ${name} 🔔 รถ ${model} ทะเบียน ${plate} ใกล้/ครบกำหนดเช็คระยะ (${nextKm} กม.) แล้วครับ แวะมาเช็คถ่ายน้ำมันเครื่องและชุดขับได้ที่${shopName}นะครับ โทร 099-790-4459 ครับ` },
      { title: '6. แจ้งเตือนภาษี / พ.ร.บ. ใกล้หมด', text: `สวัสดีครับคุณ${name} ⚠️ ขอแจ้งเตือนรถ ${model} ทะเบียน ${plate} วันหมดอายุภาษี: ${taxDate} / พ.ร.บ.: ${prbDate} ครับ อย่าลืมต่อให้ทันกำหนดนะครับ` }
    ];
  }

  function ensureRootAndModals() {
    const dash = document.getElementById('admin-dashboard-content');
    if (!dash) return null;
    let root = document.getElementById('workshop-erp-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'workshop-erp-root';
      root.className = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4 space-y-3';
      dash.appendChild(root);
    }
    if (!document.getElementById('ws-doc-modal')) {
      const m = document.createElement('div');
      m.id = 'ws-doc-modal';
      m.className = 'hidden fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3';
      m.innerHTML = `
        <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 ws-no-print border-b border-slate-200 pb-3">
            <div class="flex flex-wrap gap-1.5" id="ws-doc-type-tabs"></div>
            <div class="flex gap-2">
              <button type="button" id="ws-doc-print-btn" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">พิมพ์เอกสาร / PDF</button>
              <button type="button" id="ws-doc-close-btn" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">ปิด</button>
            </div>
          </div>
          <div id="ws-doc-print-area" class="text-slate-900 text-sm"></div>
        </div>`;
      document.body.appendChild(m);
      m.querySelector('#ws-doc-close-btn').addEventListener('click', () => m.classList.add('hidden'));
      m.querySelector('#ws-doc-print-btn').addEventListener('click', () => window.print());
    }
    if (!document.getElementById('ws-chat-modal')) {
      const cm = document.createElement('div');
      cm.id = 'ws-chat-modal';
      cm.className = 'hidden fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3';
      cm.innerHTML = `
        <div class="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl space-y-3">
          <div class="flex items-center justify-between border-b border-slate-200 pb-2">
            <h3 class="font-bold text-slate-900 text-sm">ข้อความแจ้งลูกค้า 6 แบบ (คัดลอกส่งแชตได้เลย)</h3>
            <button type="button" id="ws-chat-close-btn" class="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold">ปิด</button>
          </div>
          <div id="ws-chat-list" class="space-y-2.5"></div>
        </div>`;
      document.body.appendChild(cm);
      cm.querySelector('#ws-chat-close-btn').addEventListener('click', () => cm.classList.add('hidden'));
    }
    return root;
  }

  function sectionHeader(colorClass, title, rightHtml = '') {
    return `
      <div class="ws-section-bar ${colorClass}">
        <div class="flex items-center gap-2.5 flex-wrap">
          <button type="button" data-ws-go="home" class="ws-home-btn">◄ หน้าหลัก</button>
          <span class="text-sm sm:text-base">${title}</span>
        </div>
        <div class="text-xs font-semibold opacity-95 flex flex-wrap items-center gap-2">${rightHtml}</div>
      </div>`;
  }

  function renderHome() {
    const a = computeAlerts();
    const activeJobs = ws.jobs.filter(j => !['done', 'delivered', 'cancelled'].includes(j.status));
    const urgentCount = a.dueUrgent.length;
    const todayJobs = ws.jobs.filter(j => (j.doneDate || j.createdDate) === ws.today && j.status !== 'cancelled');
    const todayRev = todayJobs.reduce((s, j) => s + (Number(j.paidAmount) || 0), 0);
    const todayExp = ws.expenses.filter(e => e.date === ws.today).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const totalDebt = a.debtors.reduce((s, j) => s + (Number(j.debtAmount) || 0), 0);
    const stockVal = getStockValue();
    const shopName = (ws.shop && ws.shop.name) || 'อู่บังเจมส์ รีแมพ & เซอร์วิส';

    const tile = (go, headBg, title, desc) => `
      <button type="button" data-ws-go="${go}" class="ws-menu-tile">
        <div class="ws-menu-tile-head ${headBg}"><span>${title}</span><span>▸</span></div>
        <div class="ws-menu-tile-body">${desc}</div>
      </button>`;

    return `
      <div class="space-y-4">
        <div class="ws-hero-banner flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold text-orange-400">ระบบบริหารอู่ซ่อม จูน &amp; แต่งรถครบวงจร</p>
            <h2 class="text-lg sm:text-2xl font-extrabold">${esc(shopName)}</h2>
            <p class="text-xs text-slate-300 mt-0.5">วันที่ ${esc(ws.today)} • โทร 099-790-4459</p>
          </div>
          <button type="button" id="ws-refresh-btn" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold">รีเฟรชข้อมูล</button>
        </div>

        <!-- 4 Bold Solid KPI Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="ws-kpi-tile ws-bg-orange">
            <span class="ws-kpi-title">งานค้างในอู่</span>
            <span class="ws-kpi-val">${activeJobs.length} คัน</span>
            <span class="ws-kpi-sub">เลยนัด/นัดวันนี้ ${urgentCount} คัน</span>
          </div>
          <div class="ws-kpi-tile ws-bg-green">
            <span class="ws-kpi-title">รับเงินวันนี้</span>
            <span class="ws-kpi-val">฿${fmt(todayRev)}</span>
            <span class="ws-kpi-sub">รายจ่ายวันนี้ ฿${fmt(todayExp)}</span>
          </div>
          <div class="ws-kpi-tile ws-bg-red">
            <span class="ws-kpi-title">ลูกหนี้ค้างชำระ</span>
            <span class="ws-kpi-val">฿${fmt(totalDebt)}</span>
            <span class="ws-kpi-sub">จำนวน ${a.debtors.length} ใบงาน</span>
          </div>
          <div class="ws-kpi-tile ws-bg-teal">
            <span class="ws-kpi-title">อะไหล่ต้องสั่งซื้อ</span>
            <span class="ws-kpi-val">${a.lowStock.length} รายการ</span>
            <span class="ws-kpi-sub">มูลค่าสต็อก ฿${fmt(stockVal)}</span>
          </div>
        </div>

        <!-- Quick Import from Online QR Bookings -->
        ${(() => {
          const importedMap = {};
          ws.jobs.forEach(j => {
            if (j.sourceBookingId && j.status !== 'cancelled') importedMap[j.sourceBookingId] = j.id;
          });
          const activeBookings = (Array.isArray(ws.bookings) ? ws.bookings : [])
            .filter(b => b.status !== 'cancelled')
            .slice()
            .reverse()
            .sort((x, y) => (importedMap[x.id] ? 1 : 0) - (importedMap[y.id] ? 1 : 0));
          const pendingBookings = activeBookings.filter(b => !importedMap[b.id]);
          const optionsHtml = activeBookings.map(b => {
            const jid = importedMap[b.id];
            const tag = jid ? `[เปิดแล้ว ${jid}]` : '[ยังไม่เปิดใบงาน]';
            return `<option value="${esc(b.id)}">${tag} ${esc(b.id)} • ${esc(b.customerName || '-')} (${esc(b.plate || b.submodel || '-')}) • ${esc(b.date || '')} ${esc(b.time || '')}</option>`;
          }).join('');
          const quickRows = pendingBookings.slice(0, 4).map(b => `
            <div class="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-xs">
              <div class="min-w-0 flex-1">
                <div class="font-extrabold text-slate-900 truncate">
                  <span class="inline-block px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] mr-1">${esc(b.id)}</span>
                  ${esc(b.customerName || '-')} <span class="text-slate-500 font-semibold">• ${esc(b.phone || '-')}</span>
                </div>
                <div class="text-[11px] text-slate-600 truncate mt-0.5">
                  ${esc(b.submodel || b.brandModel || '-')} ${b.plate ? `• ทะเบียน ${esc(b.plate)}` : ''} • นัด ${esc(b.date || '-')} ${esc(b.time || '')} น. ${b.totalPrice ? `• ฿${fmt(b.totalPrice)}` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-ws-home-quick-fill="${esc(b.id)}" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-[11px]">แก้ในฟอร์ม</button>
                <button type="button" data-ws-home-quick-import="${esc(b.id)}" class="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px]">+ เปิดใบงาน</button>
              </div>
            </div>`).join('');
          return `
          <div class="rounded-xl border border-slate-300 overflow-hidden shadow-sm">
            <div class="bg-slate-900 text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b-2 border-orange-500">
              <div class="text-xs sm:text-sm font-extrabold flex items-center gap-2">
                <span>คิวออนไลน์ที่ลูกค้าจองมา</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${pendingBookings.length ? 'bg-orange-500 text-white' : 'bg-slate-700 text-slate-200'}">
                  ${pendingBookings.length ? `รอเปิดใบงาน ${pendingBookings.length} คิว` : 'ไม่มีคิวค้างเปิดใบงาน'}
                </span>
              </div>
              <span class="text-[10px] text-slate-300">ดึงข้อมูลเข้าใบงานได้ทันทีในคลิกเดียว</span>
            </div>
            <div class="bg-orange-50/50 p-3 space-y-2.5">
              ${activeBookings.length ? `
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <select id="ws-home-import-select" class="flex-1 min-w-[220px] px-2.5 py-1.5 rounded-lg border border-orange-300 bg-white font-semibold text-slate-900">
                    ${optionsHtml}
                  </select>
                  <button type="button" id="ws-home-import-btn" class="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-extrabold">+ เปิดใบงานทันที</button>
                  <button type="button" id="ws-home-fill-btn" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold">กรอกในฟอร์มละเอียด</button>
                </div>
                ${quickRows ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-2">${quickRows}</div>` : ''}
                ${pendingBookings.length > 4 ? `<p class="text-[11px] text-slate-600 font-semibold">มีคิวรอเปิดใบงานอีก ${pendingBookings.length - 4} คิว เลือกได้จากช่องด้านบน</p>` : ''}
              ` : `
                <p class="text-xs text-slate-600">ยังไม่มีคิวจองออนไลน์ที่ใช้งานอยู่ เมื่อลูกค้าจองผ่าน QR Code รายการจะขึ้นที่นี่อัตโนมัติ</p>
              `}
            </div>
          </div>`;
        })()}

        <!-- Group 1: Daily Operations -->
        <div class="space-y-2">
          <h3 class="text-xs font-extrabold text-slate-800 border-b-2 border-orange-500 pb-1">งานประจำวัน</h3>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${tile('quick', 'ws-bg-orange', 'รายการข้อมูลรถลูกค้า', 'เปิดใบงาน ดึงคิว QR ตัดสต็อก')}
            ${tile('board', 'ws-bg-blue', 'กระดานงานในอู่', 'ดูรถทุกคันแยกตามสถานะ')}
            ${tile('alerts', 'ws-bg-red', `ศูนย์แจ้งเตือน (${a.total})`, 'เลยนัด ลูกหนี้ สต็อก ภาษี/พ.ร.บ.')}
            ${tile('closing', 'ws-bg-amber', 'ปิดยอดรายวัน', 'แยกช่องทาง & นับเงินสดในลิ้นชัก')}
          </div>
        </div>

        <!-- Group 2: Tuning, Stock & Team -->
        <div class="space-y-2">
          <h3 class="text-xs font-extrabold text-slate-800 border-b-2 border-purple-600 pb-1">งานแต่ง งานเครื่อง และสต็อก</h3>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${tile('inventory', 'ws-bg-teal', 'สต็อกอะไหล่ & ค่าแรง', 'คลังของแต่ง บอกของที่ต้องสั่ง')}
            ${tile('projects', 'ws-bg-purple', 'โปรเจกต์แต่งรถ', 'ติดตามความคืบหน้า & งบประมาณ')}
            ${tile('logs', 'ws-bg-purple', 'จูน/ไดโน่ & กำลังอัด', 'มอเตอร์ไซค์ & เครื่องยนต์รถยนต์')}
            ${tile('mechanics', 'ws-bg-purple', 'ช่างและค่าคอม', 'คิดค่าคอมให้อัตโนมัติรายเดือน')}
          </div>
        </div>

        <!-- Group 3: CRM & Executive Finance -->
        <div class="space-y-2">
          <h3 class="text-xs font-extrabold text-slate-800 border-b-2 border-blue-700 pb-1">ประวัติรถ และบัญชีผู้บริหาร</h3>
          <div class="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${tile('customers', 'ws-bg-slate', 'ประวัติรถ & ลูกค้า', 'เลขไมล์ เช็คระยะ ภาษี/พ.ร.บ.')}
            ${tile('finance', 'ws-bg-blue', 'แดชบอร์ด & งบ 12 เดือน', 'กราฟรายได้ กำไรขั้นต้น & กำไรสุทธิ')}
            <button type="button" id="ws-open-track-page" class="ws-menu-tile">
              <div class="ws-menu-tile-head ws-bg-green"><span>หน้าลูกค้าเช็กสถานะ</span><span>↗</span></div>
              <div class="ws-menu-tile-body">เปิดดูหน้าติดตามรถสำหรับลูกค้า</div>
            </button>
          </div>
        </div>
      </div>`;
  }

  function renderBoard() {
    const activeCount = ws.jobs.filter(j => !['done', 'delivered', 'cancelled'].includes(j.status)).length;
    const cols = [
      { key: 'waiting', title: 'รอคิว', bg: 'ws-bg-slate' },
      { key: 'in_progress', title: 'กำลังทำ', bg: 'ws-bg-brown' },
      { key: 'waiting_parts', title: 'รออะไหล่', bg: 'ws-bg-red' },
      { key: 'done', title: 'เสร็จ รอรับรถ', bg: 'ws-bg-green' },
      { key: 'delivered', title: 'ส่งมอบแล้ว', bg: 'ws-bg-blue' }
    ];

    const qrList = (Array.isArray(ws.bookings) ? ws.bookings : []).filter(b => b.status !== 'cancelled').slice().reverse();
    const importHtml = qrList.length ? `
      <div class="bg-sky-50 border border-sky-200 rounded-xl p-2.5 flex flex-wrap items-center gap-2 text-xs">
        <span class="font-bold text-sky-900">นำเข้าคิว QR เป็นใบงาน:</span>
        <select id="ws-import-booking-select" class="px-2.5 py-1 rounded-lg border border-sky-300 bg-white font-semibold">
          ${qrList.map(b => `<option value="${esc(b.id)}">${esc(b.id)} • ${esc(b.customerName)} (${esc(b.plate || b.submodel)})</option>`).join('')}
        </select>
        <button type="button" id="ws-import-booking-btn" class="px-3 py-1 rounded-lg bg-orange-600 text-white font-bold">นำเข้าทันที</button>
      </div>` : '';

    const kanbanHtml = `
      <div class="ws-kanban-grid">
        ${cols.map(col => {
          const items = ws.jobs.filter(j => j.status === col.key);
          const cards = items.map(j => {
            const u = getUrgencyInfo(j);
            const cls = u.type === 'overdue' ? 'ws-card-overdue' : (u.type === 'due_today' ? 'ws-card-due-today' : '');
            const nextBtn = j.status === 'waiting'
              ? `<button type="button" data-ws-quick-status="${esc(j.id)}" data-ws-next-st="in_progress" class="mt-1 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">▶ เริ่มทำ</button>`
              : (j.status === 'in_progress' || j.status === 'waiting_parts'
                ? `<button type="button" data-ws-quick-status="${esc(j.id)}" data-ws-next-st="done" class="mt-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">✓ เสร็จแล้ว</button>`
                : (j.status === 'done'
                  ? `<button type="button" data-ws-quick-deliver="${esc(j.id)}" class="mt-1 px-1.5 py-0.5 rounded bg-orange-600 text-white text-[10px] font-bold">฿ ส่งมอบ&รับเงิน</button>`
                  : ''));
            return `
              <div class="ws-kanban-card ${cls}">
                <div class="font-extrabold text-slate-900">${esc(j.id)} • ${esc(j.plate || '-')}</div>
                <div class="text-slate-700 font-semibold">${esc(j.brandModel || '-')}</div>
                <div class="text-[10px] ${u.type === 'overdue' ? 'text-red-700 font-extrabold' : u.type === 'due_today' ? 'text-amber-700 font-extrabold' : 'text-slate-500'}">
                  ${esc(j.mechanicName || 'ยังไม่ระบุช่าง')}${u.text ? ` • ${u.text}` : ''}
                </div>
                <div class="flex flex-wrap gap-1">${nextBtn}<button type="button" data-ws-qr-job="${esc(j.id)}" class="mt-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">QR</button></div>
              </div>`;
          }).join('');
          return `
            <div class="ws-kanban-col">
              <div class="ws-kanban-col-head ${col.bg}">${col.title} (${items.length})</div>
              <div class="p-1 flex-1">${cards || '<p class="text-[10px] text-slate-400 text-center py-4">ว่าง</p>'}</div>
            </div>`;
        }).join('')}
      </div>`;

    const listCards = ws.jobs.slice().reverse().map(j => {
      const u = getUrgencyInfo(j);
      const cls = u.type === 'overdue' ? 'ws-card-overdue' : (u.type === 'due_today' ? 'ws-card-due-today' : 'border-slate-200 bg-white');
      return `
        <div class="p-3 rounded-xl border ${cls} space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-extrabold text-slate-900">${esc(j.id)}</span>
              ${u.type === 'overdue' ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ws-badge-overdue">${u.text}</span>` : ''}
              ${u.type === 'due_today' ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ws-badge-due-today">${u.text}</span>` : ''}
              <span class="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">${statusLabel(j.status)}</span>
              <span class="text-slate-700 font-bold">${esc(j.plate || '-')} • ${esc(j.brandModel || '-')}</span>
            </div>
            <div class="font-extrabold text-orange-600">฿${fmt(j.grandTotal)} ${Number(j.debtAmount) > 0 ? `<span class="text-rose-600">(ค้าง ฿${fmt(j.debtAmount)})</span>` : ''}</div>
          </div>
          <div class="text-slate-700">ลูกค้า: <strong>${esc(j.customerName || '-')}</strong> (${esc(j.phone || '-')}) • นัดรับ: <strong>${esc(j.dueDate || '-')} ${esc(j.dueTime || '')} น.</strong> • ช่าง: ${esc(j.mechanicName || '-')} (คอม ฿${fmt(j.commissionAmount)})</div>
          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/70">
            <select data-ws-job-status="${esc(j.id)}" class="px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold">
              ${['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered', 'cancelled'].map(st => `<option value="${st}" ${j.status === st ? 'selected' : ''}>${statusLabel(st)}</option>`).join('')}
            </select>
            <button type="button" data-ws-edit-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold">แก้ไข/เพิ่มอะไหล่</button>
            <button type="button" data-ws-doc-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold">เอกสาร 5 แบบ</button>
            <button type="button" data-ws-chat-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">แชตลูกค้า 6 แบบ</button>
            ${j.status !== 'delivered' && j.status !== 'cancelled' ? `<button type="button" data-ws-quick-deliver="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-orange-600 text-white font-bold">ส่งมอบ & รับเงิน</button>` : ''}
            <button type="button" data-ws-qr-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-bold">QR แปะรถ</button>
            <button type="button" data-ws-track-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 font-bold">ลิงก์ให้ลูกค้าเช็ก</button>
            <button type="button" data-ws-del-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold ml-auto">ลบ</button>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-blue', 'กระดานงานในอู่', `<span>งานค้างทั้งหมด ${activeCount} คัน • แดง = เลยนัด / เหลือง = นัดรับวันนี้</span>`)}
        ${importHtml}
        ${kanbanHtml}
        <h4 class="text-xs font-extrabold text-slate-700 pt-1">จัดการใบงานทั้งหมด (${ws.jobs.length})</h4>
        <div class="space-y-2">${listCards || '<p class="text-center py-6 text-xs text-slate-500">ยังไม่มีใบงาน</p>'}</div>
      </div>`;
  }

  function renderQuickJobForm() {
    const editing = ws.editingJobId ? ws.jobs.find(j => j.id === ws.editingJobId) : null;
    const plateOptions = ws.customers.map(c => `<option value="${esc(c.plate)}">${esc(c.customerName)} (${esc(c.brandModel)})</option>`).join('');
    const qrBookingOptions = (Array.isArray(ws.bookings) ? ws.bookings : [])
      .filter(b => b.status !== 'cancelled').slice().reverse()
      .map(b => `<option value="${esc(b.id)}" ${ws.selectedBookingId === b.id ? 'selected' : ''}>${esc(b.id)} • ${esc(b.customerName || '-')} (${esc(b.plate || b.submodel || '-')}) — ${esc(b.date || '')} ${esc(b.time || '')} น.</option>`).join('');
    const invOptions = ws.inventory.map(i => `<option value="${esc(i.id)}">[${catLabel(i.category)}] ${esc(i.name)} — ฿${fmt(i.sellPrice)} (เหลือ ${i.stock})</option>`).join('');
    const mechOptions = `<option value="">-- ไม่ระบุช่าง --</option>` + ws.mechanics.map(m => `<option value="${esc(m.id)}" ${editing && editing.mechanicId === m.id ? 'selected' : ''}>${esc(m.name)} (${m.commissionRate}%)</option>`).join('');

    const itemRows = ws.jobItemsDraft.map((it, idx) => `
      <div class="grid grid-cols-12 gap-1.5 items-center text-xs bg-slate-50 p-2 rounded-lg border border-slate-200">
        <div class="col-span-5 font-semibold truncate">${esc(it.name)} <span class="text-[10px] text-slate-500">(${catLabel(it.category)})</span></div>
        <input type="number" min="0.1" step="0.1" value="${it.qty}" data-ws-item-qty="${idx}" class="col-span-2 px-1.5 py-1 rounded border border-slate-300 bg-white text-center" />
        <input type="number" min="0" step="1" value="${it.sellPrice}" data-ws-item-price="${idx}" class="col-span-2 px-1.5 py-1 rounded border border-slate-300 bg-white text-right" />
        <div class="col-span-2 text-right font-bold">฿${fmt(Math.round(it.qty * it.sellPrice))}</div>
        <button type="button" data-ws-item-del="${idx}" class="col-span-1 text-red-600 font-bold text-center">✕</button>
      </div>`).join('');
    const subtotal = ws.jobItemsDraft.reduce((s, it) => s + Math.round(it.qty * it.sellPrice), 0);

    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-orange', editing ? `แก้ไขรายการข้อมูลรถลูกค้า (${esc(editing.id)})` : 'รายการข้อมูลรถลูกค้า', editing ? '<button type="button" id="ws-cancel-edit-job" class="ws-home-btn">ยกเลิกแก้ไข</button>' : '<span>เลือกทะเบียน ชื่อ-เบอร์ขึ้นเอง • ตัดสต็อกอัตโนมัติ</span>')}
        <form id="ws-job-form" class="space-y-3 text-xs">
          ${!editing ? `
          <div class="bg-sky-50 border border-sky-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <span class="font-bold text-sky-900">ดึงข้อมูลจากคิวที่ลูกค้าจอง:</span>
            <select id="ws-quick-booking-pick" class="flex-1 min-w-[210px] px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-semibold text-slate-800">
              <option value="">-- เลือกคิวจองของลูกค้าเพื่อกรอกอัตโนมัติ --</option>
              ${qrBookingOptions}
            </select>
            <button type="button" id="ws-quick-apply-booking" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold">ใช้ข้อมูลคิวนี้</button>
          </div>` : ''}
          <input type="hidden" id="ws-j-source-booking" value="${esc(editing?.sourceBookingId || ws.selectedBookingId || '')}" />
          <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-orange-50/70 p-3 rounded-xl border border-orange-200">
            <div class="col-span-2 sm:col-span-1"><label class="font-bold text-slate-700">ทะเบียน *</label><input id="ws-j-plate" list="ws-plates-datalist" value="${esc(editing?.plate || '')}" required placeholder="เช่น 2กท 4512" class="w-full mt-0.5 px-2 py-1.5 rounded-lg ws-yellow-input" /><datalist id="ws-plates-datalist">${plateOptions}</datalist></div>
            <div class="col-span-2 sm:col-span-1"><label class="font-bold text-slate-700">ชื่อลูกค้า *</label><input id="ws-j-name" value="${esc(editing?.customerName || '')}" required placeholder="ชื่อลูกค้า" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
            <div class="col-span-2 sm:col-span-1"><label class="font-bold text-slate-700">เบอร์โทร</label><input id="ws-j-phone" value="${esc(editing?.phone || '')}" placeholder="08x-xxx-xxxx" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
            <div class="col-span-1"><label class="font-bold text-slate-700">ประเภท</label><select id="ws-j-vtype" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="motorcycle" ${editing?.vehicleType !== 'car' ? 'selected' : ''}>มอเตอร์ไซค์</option><option value="car" ${editing?.vehicleType === 'car' ? 'selected' : ''}>รถยนต์</option></select></div>
            <div class="col-span-1"><label class="font-bold text-slate-700">รุ่นรถ</label><input id="ws-j-model" value="${esc(editing?.brandModel || '')}" placeholder="เช่น PCX 160" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
            <div class="col-span-2 sm:col-span-1"><label class="font-bold text-slate-700">นัดรับรถ</label><input id="ws-j-due" type="date" value="${esc(editing?.dueDate || ws.today)}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg ws-yellow-input" /></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input id="ws-j-symptom" value="${esc(editing?.symptom || '')}" placeholder="อาการ / งานที่สั่งทำ" class="px-2.5 py-2 rounded-lg border border-slate-300" />
            <select id="ws-j-mechanic" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white">${mechOptions}</select>
            <select id="ws-j-status" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
              ${['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered'].map(st => `<option value="${st}" ${(editing?.status || 'waiting') === st ? 'selected' : ''}>สถานะ: ${statusLabel(st)}</option>`).join('')}
            </select>
          </div>
          <div class="p-3 rounded-xl border border-slate-200 space-y-2">
            <p class="font-extrabold text-slate-800">รายการอะไหล่ ของแต่ง และค่าแรงในใบงาน</p>
            ${Array.isArray(ws.presets) && ws.presets.length ? `
              <div class="bg-orange-50 border border-orange-200 rounded-lg p-2 space-y-1.5">
                <div class="text-[11px] font-extrabold text-orange-800">⚡ ชุดบริการสำเร็จรูป (คลิกเดียวลงรายการครบ)</div>
                <div class="flex flex-wrap gap-1.5">
                  ${ws.presets.map(p => `<button type="button" data-ws-apply-preset="${esc(p.id)}" class="px-2.5 py-1 rounded-lg bg-white hover:bg-orange-600 hover:text-white border border-orange-300 text-slate-900 font-bold text-[11px] transition">${esc(p.name)}</button>`).join('')}
                </div>
              </div>` : ''}
            <div class="flex flex-wrap gap-2">
              <select id="ws-pick-inv" class="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${invOptions}</select>
              <button type="button" id="ws-add-inv-item" class="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold">+ เพิ่มจากสต็อก</button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
              <input id="ws-custom-name" placeholder="หรือพิมพ์รายการเอง" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300" />
              <select id="ws-custom-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="part">อะไหล่</option><option value="accessory">ของแต่ง</option><option value="fluid">ของเหลว</option><option value="labor">ค่าแรง</option></select>
              <input id="ws-custom-price" type="number" min="0" placeholder="ราคาขาย" class="px-2 py-1.5 rounded-lg border border-slate-300" />
              <button type="button" id="ws-add-custom-item" class="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white font-bold">+ เพิ่มเอง</button>
            </div>
            <div class="space-y-1.5 pt-2">${itemRows || '<p class="text-slate-400 text-center py-2">ยังไม่มีรายการอะไหล่/ค่าแรง</p>'}</div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 items-end">
            <div><label class="font-semibold">ส่วนลด (฿)</label><input id="ws-j-discount" type="number" min="0" value="${editing?.discount || 0}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
            <div><label class="font-semibold">ชำระแล้ว (฿)</label><input id="ws-j-paid" type="number" min="0" value="${editing?.paidAmount || 0}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
            <div><label class="font-semibold">วิธีชำระ</label><select id="ws-j-pay" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="cash" ${editing?.paymentMethod === 'cash' ? 'selected' : ''}>เงินสด</option><option value="transfer" ${editing?.paymentMethod === 'transfer' ? 'selected' : ''}>โอน/พร้อมเพย์</option><option value="partial" ${editing?.paymentMethod === 'partial' ? 'selected' : ''}>มัดจำ/บางส่วน</option><option value="credit" ${editing?.paymentMethod === 'credit' ? 'selected' : ''}>ค้างชำระ</option></select></div>
            <label class="flex items-center gap-1.5 font-bold pb-2"><input id="ws-j-vat" type="checkbox" ${editing?.vatEnabled ? 'checked' : ''} /> คิด VAT 7%</label>
            <div class="text-right font-extrabold text-sm text-orange-600 pb-1">รวมรายการ: ฿${fmt(subtotal)}</div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="font-semibold">เลขไมล์ปัจจุบัน</label><input id="ws-j-mileage" type="number" min="0" value="${editing?.mileage ?? ''}" placeholder="เช่น 15400" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300" /></div>
            <div><label class="font-semibold">เลขไมล์เช็คระยะถัดไป</label><input id="ws-j-nextkm" type="number" min="0" value="${editing?.nextServiceMileage ?? ''}" placeholder="เช่น 18400" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300" /></div>
          </div>
          <button type="submit" class="w-full ws-bg-orange hover:opacity-95 text-white font-extrabold py-2.5 rounded-xl text-sm shadow">${editing ? 'บันทึกการแก้ไขใบงาน' : 'บันทึกใบงาน & ตัดสต็อกอัตโนมัติ'}</button>
        </form>
      </div>`;
  }

  function renderAlerts() {
    const a = computeAlerts();
    const tblBox = (headBg, title, headers, rowsHtml, emptyText) => `
      <div class="rounded-lg overflow-hidden border border-slate-200 bg-white">
        <div class="${headBg} text-white text-xs font-extrabold px-3 py-2">${title}</div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs border-collapse">
            <thead><tr class="bg-slate-50 text-slate-600 border-b border-slate-200">${headers.map(h => `<th class="py-1.5 px-2 text-left font-bold">${h}</th>`).join('')}</tr></thead>
            <tbody class="divide-y divide-slate-100">${rowsHtml || `<tr><td colspan="${headers.length}" class="py-3 px-2 text-center text-slate-400">${emptyText}</td></tr>`}</tbody>
          </table>
        </div>
      </div>`;

    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-red', 'ศูนย์แจ้งเตือน', `<span>รวมทั้งหมด ${a.total} รายการ</span>`)}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          ${tblBox('ws-bg-red', `งานเลยนัดและนัดรับวันนี้ (${a.dueUrgent.length})`, ['ใบงาน / ทะเบียน', 'สถานะ', 'แจ้งเตือน', 'LINE'],
            a.dueUrgent.map(j => {
              const u = getUrgencyInfo(j);
              const msg = `สวัสดีครับคุณ${j.customerName || ''} รถทะเบียน ${j.plate || '-'} (ใบงาน ${j.id}) สถานะ: ${statusLabel(j.status)} • เช็กสถานะสดได้ที่ ${getTrackUrl(j.id)} ครับ`;
              return `<tr><td class="py-1.5 px-2 font-semibold">${esc(j.id)} • ${esc(j.plate)} • ${esc(j.customerName)}</td><td class="py-1.5 px-2">${statusLabel(j.status)}</td><td class="py-1.5 px-2 font-extrabold ${u.type === 'overdue' ? 'text-red-600' : 'text-amber-600'}">${u.text}</td><td class="py-1.5 px-2"><button type="button" data-ws-copy-msg="${esc(msg)}" class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">คัดลอก</button></td></tr>`;
            }).join(''), 'ไม่มีงานเลยนัดหรือนัดวันนี้')}
          ${tblBox('ws-bg-brown', `ลูกหนี้ค้างชำระ (${a.debtors.length})`, ['ใบงาน / ทะเบียน', 'กำหนดนัด', 'ค้าง (฿)', 'LINE'],
            a.debtors.map(j => {
              const msg = `สวัสดีครับคุณ${j.customerName || ''} แจ้งยอดค้างชำระใบงาน ${j.id} (${j.plate || '-'}) จำนวน ฿${fmt(j.debtAmount)} ครับ ขอบคุณที่ใช้บริการอู่บังเจมส์ครับ`;
              return `<tr><td class="py-1.5 px-2 font-semibold">${esc(j.id)} • ${esc(j.plate)} • ${esc(j.customerName)}</td><td class="py-1.5 px-2">${esc(j.dueDate || '-')}</td><td class="py-1.5 px-2 font-extrabold text-rose-700">${fmt(j.debtAmount)}</td><td class="py-1.5 px-2"><button type="button" data-ws-copy-msg="${esc(msg)}" class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">คัดลอก</button></td></tr>`;
            }).join(''), 'ไม่มีลูกหนี้ค้างชำระ')}
          ${tblBox('ws-bg-amber', `ครบกำหนดเช็คระยะ / อะไหล่ต้องสั่ง (${a.serviceDue.length + a.lowStock.length})`, ['รายการ / ทะเบียน', 'สถานะ', 'หมายเหตุ', 'LINE'],
            [
              ...a.lowStock.map(i => `<tr class="bg-amber-50/50"><td class="py-1.5 px-2 font-semibold">${esc(i.name)}</td><td class="py-1.5 px-2 font-bold text-red-600">เหลือ ${i.stock}</td><td class="py-1.5 px-2">จุดสั่ง ${i.minStock} ${esc(i.unit)}</td><td class="py-1.5 px-2">-</td></tr>`),
              ...a.serviceDue.map(c => {
                const msg = `สวัสดีครับคุณ${c.customerName || ''} รถทะเบียน ${c.plate || '-'} ใกล้ถึงรอบเช็คระยะแล้วครับ (${fmt(c.nextServiceMileage)} กม.) จองคิวด่วนได้ที่ ${window.location.origin} ครับ`;
                return `<tr><td class="py-1.5 px-2 font-semibold">${esc(c.plate)} • ${esc(c.customerName)}</td><td class="py-1.5 px-2 font-bold text-amber-700">ครบเช็คระยะ</td><td class="py-1.5 px-2">${fmt(c.currentMileage)} / ${fmt(c.nextServiceMileage)}</td><td class="py-1.5 px-2"><button type="button" data-ws-copy-msg="${esc(msg)}" class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">คัดลอก</button></td></tr>`;
              })
            ].join(''), 'ทุกรายการปกติ')}
          ${tblBox('ws-bg-brown', `ภาษี / พ.ร.บ. ใกล้หมดอายุ (${a.taxPrb.length})`, ['ทะเบียนรถ / ชื่อ', 'หมดอายุ', 'สถานะ', 'LINE'],
            a.taxPrb.map(x => {
              const msg = `สวัสดีครับคุณ${x.customerName || ''} แจ้งเตือน${x.alertType}รถทะเบียน ${x.plate || '-'} หมดอายุวันที่ ${x.expiryDate} ครับ สามารถเข้ามาตรวจเช็ครถพร้อมกันได้ที่อู่บังเจมส์ครับ`;
              return `<tr><td class="py-1.5 px-2 font-semibold">${esc(x.plate)} • ${esc(x.customerName)} (${esc(x.alertType)})</td><td class="py-1.5 px-2">${esc(x.expiryDate)}</td><td class="py-1.5 px-2 font-extrabold ${x.daysLeft < 0 ? 'text-red-600' : 'text-amber-700'}">${x.daysLeft < 0 ? `หมดแล้ว ${Math.abs(x.daysLeft)} วัน` : `อีก ${x.daysLeft} วัน`}</td><td class="py-1.5 px-2"><button type="button" data-ws-copy-msg="${esc(msg)}" class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">คัดลอก</button></td></tr>`;
            }).join(''), 'ไม่มีรถใกล้หมดภาษี/พ.ร.บ.')}
        </div>
      </div>`;
  }

  function buildInvRowsHtml(list) {
    if (!list.length) return '<tr><td colspan="8" class="p-4 text-center text-slate-500">ไม่พบรายการที่ค้นหา</td></tr>';
    return list.map((i, idx) => `
      <tr class="${ws.editingInvId === i.id ? 'bg-amber-100/70' : (i.category !== 'labor' && i.stock <= i.minStock ? 'bg-amber-50' : (idx % 2 ? 'bg-slate-50/60' : 'bg-white'))}">
        <td class="p-2 font-bold text-slate-700">${esc(i.sku || i.id)}</td>
        <td class="p-2 font-semibold">${esc(i.name)}</td>
        <td class="p-2 text-center">${catLabel(i.category)}</td>
        <td class="p-2 text-right font-extrabold">฿${fmt(i.sellPrice)}</td>
        <td class="p-2 text-right text-slate-600">฿${fmt(i.costPrice)}</td>
        <td class="p-2 text-center font-extrabold ${i.category !== 'labor' && i.stock <= i.minStock ? 'text-red-600' : 'text-slate-900'}">
          ${i.category === 'labor' ? '∞' : `
            <div class="inline-flex items-center gap-1">
              <button type="button" data-ws-adj-inv="${esc(i.id)}" data-ws-adj-delta="-1" class="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold leading-none">−</button>
              <span class="min-w-[44px]">${i.stock} ${esc(i.unit)}</span>
              <button type="button" data-ws-adj-inv="${esc(i.id)}" data-ws-adj-delta="1" class="w-5 h-5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-extrabold leading-none">+</button>
            </div>`}
        </td>
        <td class="p-2 text-center text-slate-500">${i.category === 'labor' ? '-' : i.minStock}</td>
        <td class="p-2 text-center whitespace-nowrap">
          <button type="button" data-ws-edit-inv="${esc(i.id)}" class="text-orange-600 font-bold mr-2">แก้ไข</button>
          <button type="button" data-ws-del-inv="${esc(i.id)}" class="text-red-600 font-bold">ลบ</button>
        </td>
      </tr>`).join('');
  }

  function renderInventory() {
    const lowCnt = ws.inventory.filter(i => i.category !== 'labor' && i.stock <= i.minStock).length;
    const stockVal = getStockValue();
    const q = (ws.invSearch || '').trim().toLowerCase();
    const list = ws.inventory.filter(i => !q || String(i.name).toLowerCase().includes(q) || String(i.sku).toLowerCase().includes(q));
    const ed = ws.editingInvId ? ws.inventory.find(i => i.id === ws.editingInvId) : null;
    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-teal', 'สต็อกอะไหล่ ของแต่ง และราคาค่าแรง', `<span>มูลค่าสต็อกรวม ฿${fmt(stockVal)} • ต้องสั่งซื้อ/หมด ${lowCnt} รายการ</span>`)}
        <form id="ws-inv-form" class="space-y-2 text-xs ${ed ? 'bg-amber-50 border-amber-300' : 'bg-teal-50/70 border-teal-200'} p-3 rounded-xl border">
          ${ed ? `<div class="flex items-center justify-between gap-2 text-amber-900 font-extrabold"><span>กำลังแก้ไข: ${esc(ed.sku || ed.id)} • ${esc(ed.name)}</span><button type="button" id="ws-inv-cancel-edit" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-slate-800 text-[11px] font-bold">ยกเลิกแก้ไข</button></div>` : ''}
          <input type="hidden" id="ws-i-id" value="${esc(ed?.id || '')}" />
          <input type="hidden" id="ws-i-sku" value="${esc(ed?.sku || '')}" />
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input id="ws-i-name" value="${esc(ed?.name || '')}" required placeholder="ชื่ออะไหล่/ของแต่ง/ค่าแรง *" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <select id="ws-i-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
              <option value="part" ${ed?.category === 'part' ? 'selected' : ''}>อะไหล่</option>
              <option value="accessory" ${ed?.category === 'accessory' ? 'selected' : ''}>ของแต่ง</option>
              <option value="fluid" ${ed?.category === 'fluid' ? 'selected' : ''}>ของเหลว</option>
              <option value="labor" ${ed?.category === 'labor' ? 'selected' : ''}>ค่าแรง</option>
            </select>
            <input id="ws-i-unit" value="${esc(ed?.unit || '')}" placeholder="หน่วย (เช่น ชิ้น/ขวด)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input id="ws-i-cost" value="${ed ? ed.costPrice : ''}" type="number" min="0" placeholder="ทุน (฿)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-i-sell" value="${ed ? ed.sellPrice : ''}" type="number" min="0" placeholder="ขาย (฿)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-i-stock" value="${ed ? ed.stock : ''}" type="number" min="0" placeholder="คงเหลือ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-i-min" value="${ed ? ed.minStock : ''}" type="number" min="0" placeholder="จุดสั่งซื้อ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <button type="submit" class="px-2 py-1.5 rounded-lg ${ed ? 'bg-orange-600 hover:bg-orange-700' : 'ws-bg-teal'} text-white font-bold">${ed ? 'บันทึกการแก้ไข' : '+ เพิ่มรายการ'}</button>
          </div>
        </form>
        <input id="ws-inv-search" type="text" value="${esc(ws.invSearch)}" placeholder="กรอกคำค้นหาชื่อหรือรหัสอะไหล่..." class="w-full px-3 py-1.5 rounded-lg ws-yellow-input text-xs" />
        <div class="overflow-x-auto rounded-lg border border-slate-200 text-xs">
          <table class="w-full border-collapse">
            <thead><tr class="ws-bg-teal text-white"><th class="p-2 text-left">รหัส</th><th class="p-2 text-left">ชื่อรายการ</th><th class="p-2">หมวด</th><th class="p-2 text-right">ราคาขาย</th><th class="p-2 text-right">ต้นทุน</th><th class="p-2 text-center">คงเหลือ</th><th class="p-2 text-center">จุดสั่งซื้อ</th><th class="p-2">จัดการ</th></tr></thead>
            <tbody id="ws-inv-tbody" class="divide-y divide-slate-100">
              ${buildInvRowsHtml(list)}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderClosing() {
    const d = ws.closingDate || ws.today;
    const dayJobs = ws.jobs.filter(j => (j.doneDate || j.createdDate || j.dueDate) === d && j.status !== 'cancelled');
    const dayExp = ws.expenses.filter(e => e.date === d).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const cashIn = dayJobs.filter(j => j.paymentMethod === 'cash').reduce((s, j) => s + (Number(j.paidAmount) || 0), 0);
    const transferIn = dayJobs.filter(j => j.paymentMethod === 'transfer').reduce((s, j) => s + (Number(j.paidAmount) || 0), 0);
    const otherIn = dayJobs.filter(j => !['cash', 'transfer'].includes(j.paymentMethod)).reduce((s, j) => s + (Number(j.paidAmount) || 0), 0);
    const totalIn = cashIn + transferIn + otherIn;
    const expectedCash = (Number(ws.closingFloat) || 0) + cashIn - dayExp;
    const actualCash = ws.closingActualCash === '' ? null : Number(ws.closingActualCash);
    const diff = actualCash === null ? null : actualCash - expectedCash;

    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-blue', 'ปิดยอดประจำวัน')}
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span class="font-extrabold text-slate-800">วันที่ปิดยอด ▸</span>
          <input id="ws-cl-date" type="date" value="${esc(d)}" class="px-3 py-1.5 rounded-lg ws-yellow-input" />
          <span class="text-slate-500">เลือกวันอื่นเพื่อดูหรือปิดยอดย้อนหลังได้</span>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          <div class="space-y-3">
            <div class="rounded-lg overflow-hidden border border-slate-200">
              <table class="w-full border-collapse">
                <thead><tr class="bg-slate-800 text-white"><th class="p-2 text-left">ช่องทาง</th><th class="p-2 text-right">รับเงิน</th><th class="p-2 text-right">รายจ่าย</th><th class="p-2 text-right">สุทธิ</th></tr></thead>
                <tbody class="divide-y divide-slate-100 bg-white">
                  <tr><td class="p-2 font-semibold">เงินสด</td><td class="p-2 text-right">${fmt(cashIn)}</td><td class="p-2 text-right">${fmt(dayExp)}</td><td class="p-2 text-right font-bold">${fmt(cashIn - dayExp)}</td></tr>
                  <tr><td class="p-2 font-semibold">โอน / พร้อมเพย์</td><td class="p-2 text-right">${fmt(transferIn)}</td><td class="p-2 text-right">-</td><td class="p-2 text-right font-bold">${fmt(transferIn)}</td></tr>
                  <tr><td class="p-2 font-semibold">มัดจำ / อื่นๆ</td><td class="p-2 text-right">${fmt(otherIn)}</td><td class="p-2 text-right">-</td><td class="p-2 text-right font-bold">${fmt(otherIn)}</td></tr>
                  <tr class="bg-slate-100 font-extrabold"><td class="p-2">รวมทั้งวัน</td><td class="p-2 text-right">฿${fmt(totalIn)}</td><td class="p-2 text-right">฿${fmt(dayExp)}</td><td class="p-2 text-right text-emerald-700">฿${fmt(totalIn - dayExp)}</td></tr>
                </tbody>
              </table>
            </div>
            <form id="ws-closing-form" class="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <p class="font-extrabold text-slate-900">นับเงินสดในลิ้นชัก</p>
              <div class="grid grid-cols-2 gap-2 items-center"><label>เงินทอนตั้งต้นวันนี้:</label><input id="ws-cl-float" type="number" min="0" value="${ws.closingFloat}" class="px-2 py-1 rounded ws-yellow-input text-right" /></div>
              <div class="flex justify-between"><span>บวกรับเงินสดวันนี้:</span><span class="font-bold">฿${fmt(cashIn)}</span></div>
              <div class="flex justify-between"><span>หักจ่ายเงินสดวันนี้:</span><span class="font-bold text-rose-600">-฿${fmt(dayExp)}</span></div>
              <div class="flex justify-between font-extrabold border-t border-slate-300 pt-1"><span>เงินสดที่ควรมีในลิ้นชัก:</span><span id="ws-cl-expected" data-cash-in="${cashIn}" data-day-exp="${dayExp}">฿${fmt(expectedCash)}</span></div>
              <div class="grid grid-cols-2 gap-2 items-center"><label>เงินสดที่นับได้จริง:</label><input id="ws-cl-cash" type="number" min="0" value="${esc(ws.closingActualCash)}" placeholder="กรอกยอดนับจริง" class="px-2 py-1 rounded ws-yellow-input text-right" /></div>
              <div class="flex justify-between font-extrabold"><span>ผลต่าง (ขาด/เกิน):</span><span id="ws-cl-diff" class="${diff === null ? 'text-slate-500' : diff < 0 ? 'text-red-600' : 'text-emerald-700'}">${diff === null ? 'ยังไม่นับเงิน' : `฿${fmt(diff)}`}</span></div>
              <input id="ws-cl-note" placeholder="หมายเหตุปิดยอด" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
              <button type="submit" class="w-full py-2 rounded-lg ws-bg-blue text-white font-extrabold">บันทึกปิดยอดประจำวัน</button>
            </form>
          </div>
          <div class="rounded-lg overflow-hidden border border-slate-200 bg-white">
            <div class="bg-slate-800 text-white text-xs font-extrabold px-3 py-2 flex justify-between"><span>รายการรับเงินวันนี้ (${dayJobs.length})</span><span>ช่องทาง</span></div>
            <div class="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              ${dayJobs.map(j => `<div class="p-2.5 flex justify-between gap-2"><span><strong>${esc(j.id)}</strong> • ${esc(j.plate || '-')} • ${esc(j.customerName || '-')}</span><span class="font-bold text-right">฿${fmt(j.paidAmount)} <span class="text-slate-500 font-normal">(${j.paymentMethod === 'cash' ? 'เงินสด' : 'โอน/พร้อมเพย์'})</span></span></div>`).join('') || '<p class="p-6 text-center text-slate-400">ยังไม่มีรายการรับเงินวันนี้</p>'}
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderFinance() {
    const months = (ws.pnl && ws.pnl.months) || [];
    const curMonthStr = ws.today.slice(0, 7);
    const curM = months.find(m => m.month === curMonthStr) || { revenue: 0, partsCost: 0, grossProfit: 0, commission: 0, operatingExpense: 0, netProfit: 0, jobCount: 0 };
    const totalDebt = ws.jobs.filter(j => j.status !== 'cancelled').reduce((s, j) => s + (Number(j.debtAmount) || 0), 0);
    const debtJobsCnt = ws.jobs.filter(j => j.status !== 'cancelled' && Number(j.debtAmount) > 0).length;
    const stockVal = getStockValue();
    const lowStockCnt = ws.inventory.filter(i => i.category !== 'labor' && i.stock <= i.minStock).length;
    const activeInShop = ws.jobs.filter(j => !['done', 'delivered', 'cancelled'].includes(j.status)).length;
    const avgPerCar = curM.jobCount > 0 ? Math.round(curM.revenue / curM.jobCount) : 0;
    const grossMargin = curM.revenue > 0 ? ((curM.grossProfit / curM.revenue) * 100).toFixed(1) : '0.0';
    const netMargin = curM.revenue > 0 ? ((curM.netProfit / curM.revenue) * 100).toFixed(1) : '0.0';
    const targetPct = ws.monthlyTarget > 0 ? Math.min(100, Math.round((curM.revenue / ws.monthlyTarget) * 100)) : 0;

    // Inline SVG Bar Chart (revenue & grossProfit)
    const maxVal = Math.max(1000, ...months.map(m => m.revenue));
    const barW = 24, gap = 14, h = 110;
    const svgBars = months.map((m, i) => {
      const x = 16 + i * (barW + gap);
      const revH = Math.round((m.revenue / maxVal) * h);
      const gpH = Math.round((Math.max(0, m.grossProfit) / maxVal) * h);
      return `<rect x="${x}" y="${h - revH + 8}" width="10" height="${revH}" rx="2" fill="#1d4ed8"></rect>
              <rect x="${x + 11}" y="${h - gpH + 8}" width="10" height="${gpH}" rx="2" fill="#15803d"></rect>
              <text x="${x + 10}" y="${h + 22}" font-size="9" text-anchor="middle" fill="#475569">${i + 1}</text>`;
    }).join('');

    // Donut chart breakdown (labor / part / accessory)
    const curJobs = ws.jobs.filter(j => String(j.doneDate || j.createdDate || '').startsWith(curMonthStr) && j.status !== 'cancelled');
    let laborSum = 0, partSum = 0, accSum = 0;
    curJobs.forEach(j => (j.items || []).forEach(it => {
      if (it.category === 'labor') laborSum += Number(it.lineTotal) || 0;
      else if (it.category === 'accessory') accSum += Number(it.lineTotal) || 0;
      else partSum += Number(it.lineTotal) || 0;
    }));
    const dTot = Math.max(1, laborSum + partSum + accSum);
    const lPct = Math.round((laborSum / dTot) * 100);
    const pPct = Math.round((partSum / dTot) * 100);
    const aPct = Math.max(0, 100 - lPct - pPct);

    const shortM = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-orange', 'แดชบอร์ดผู้บริหาร + งบกำไรขาดทุนรายเดือน', `<input id="ws-pnl-year" type="number" min="2020" max="2035" value="${esc(ws.pnlYear)}" class="w-16 px-1.5 py-0.5 rounded ws-yellow-input text-xs" /><button type="button" id="ws-pnl-load" class="ws-home-btn">ดูปีนี้</button>`)}

        <!-- 8 Bold KPI Cards (2 rows x 4) -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div class="ws-kpi-tile ws-bg-orange"><span class="ws-kpi-title">รายได้เดือนนี้</span><span class="ws-kpi-val">฿${fmt(curM.revenue)}</span><span class="ws-kpi-sub">รวมคิว QR + ใบงาน</span></div>
          <div class="ws-kpi-tile ws-bg-green"><span class="ws-kpi-title">กำไรขั้นต้น</span><span class="ws-kpi-val">฿${fmt(curM.grossProfit)}</span><span class="ws-kpi-sub">อัตรากำไร ${grossMargin}%</span></div>
          <div class="ws-kpi-tile ws-bg-purple"><span class="ws-kpi-title">กำไรสุทธิหลังหักค่าใช้จ่าย</span><span class="ws-kpi-val">฿${fmt(curM.netProfit)}</span><span class="ws-kpi-sub">คิดเป็น ${netMargin}% ของรายได้</span></div>
          <div class="ws-kpi-tile ws-bg-blue">
            <span class="ws-kpi-title">เป้าหมายรายได้เดือนนี้</span>
            <span class="ws-kpi-val">${targetPct}%</span>
            <div class="ws-kpi-sub"><div class="w-full h-2 bg-white/30 rounded overflow-hidden"><div class="h-full bg-white" style="width:${targetPct}%"></div></div>เป้า ฿${fmt(ws.monthlyTarget)}</div>
          </div>
          <div class="ws-kpi-tile ws-bg-teal"><span class="ws-kpi-title">ส่งมอบงานแล้ว</span><span class="ws-kpi-val">${curM.jobCount} คัน</span><span class="ws-kpi-sub">งานค้างในอู่ ${activeInShop} คัน</span></div>
          <div class="ws-kpi-tile ws-bg-amber"><span class="ws-kpi-title">รายได้เฉลี่ยต่อคัน</span><span class="ws-kpi-val">฿${fmt(avgPerCar)}</span><span class="ws-kpi-sub">คำนวณจากเดือนปัจจุบัน</span></div>
          <div class="ws-kpi-tile ws-bg-red"><span class="ws-kpi-title">ลูกหนี้ค้างชำระ (ทั้งหมด)</span><span class="ws-kpi-val">฿${fmt(totalDebt)}</span><span class="ws-kpi-sub">จำนวน ${debtJobsCnt} ใบงาน</span></div>
          <div class="ws-kpi-tile ws-bg-slate"><span class="ws-kpi-title">มูลค่าสต็อกคงเหลือ</span><span class="ws-kpi-val">฿${fmt(stockVal)}</span><span class="ws-kpi-sub">ต้องสั่งซื้อ/หมด ${lowStockCnt} รายการ</span></div>
        </div>

        <!-- Inline SVG Charts -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div class="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-3">
            <p class="text-xs font-extrabold text-center text-slate-800 mb-2">รายได้ (น้ำเงิน) และกำไรขั้นต้นรายเดือน (เขียว)</p>
            <svg viewBox="0 0 480 142" class="w-full h-40">${svgBars}</svg>
          </div>
          <div class="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center gap-2 text-xs">
            <p class="font-extrabold text-slate-800">สัดส่วนรายได้เดือนนี้</p>
            <div class="w-28 h-28 rounded-full" style="background: conic-gradient(#1d4ed8 0% ${lPct}%, #d97706 ${lPct}% ${lPct + pPct}%, #15803d ${lPct + pPct}% 100%); position:relative;">
              <div class="absolute inset-5 rounded-full bg-white flex items-center justify-center font-extrabold text-slate-800">${lPct}%</div>
            </div>
            <div class="flex flex-wrap justify-center gap-2 text-[11px] font-semibold">
              <span class="text-blue-700">● ค่าแรง ${lPct}%</span>
              <span class="text-amber-700">● อะไหล่ ${pPct}%</span>
              <span class="text-emerald-700">● ของแต่ง ${aPct}%</span>
            </div>
          </div>
        </div>

        <!-- Add operating expense -->
        <form id="ws-exp-form" class="p-3 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <input id="ws-e-date" type="date" value="${esc(ws.today)}" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <select id="ws-e-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="rent">ค่าเช่า</option><option value="utility">ค่าน้ำ/ไฟ</option><option value="salary">เงินเดือน</option><option value="tool">เครื่องมือ</option><option value="marketing">การตลาด</option><option value="other">อื่นๆ</option></select>
          <input id="ws-e-desc" placeholder="รายละเอียดค่าใช้จ่าย" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-e-amt" type="number" min="1" required placeholder="จำนวนเงิน (฿)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <button type="submit" class="px-2 py-1.5 rounded-lg ws-bg-red text-white font-bold">+ บันทึกค่าใช้จ่าย</button>
        </form>

        <!-- 12-Month P&L Table -->
        <div class="rounded-lg overflow-hidden border border-slate-300">
          <div class="ws-bg-brown text-white text-xs font-extrabold px-3 py-2">งบกำไรขาดทุนรายเดือน ปี ${esc(ws.pnlYear)}</div>
          <div class="overflow-x-auto text-[11px]">
            <table class="w-full border-collapse min-w-[760px]">
              <thead><tr class="bg-slate-800 text-white"><th class="p-1.5 text-left">รายการ (บาท)</th>${shortM.map(m => `<th class="p-1.5 text-right">${m}</th>`).join('')}</tr></thead>
              <tbody class="divide-y divide-slate-100 bg-white">
                <tr class="ws-bg-green text-white font-bold"><td colspan="13" class="px-2 py-1">รายได้</td></tr>
                <tr><td class="p-1.5 font-semibold">รายได้สุทธิ (QR + ใบงาน)</td>${months.map(m => `<td class="p-1.5 text-right font-bold">${fmt(m.revenue)}</td>`).join('')}</tr>
                <tr class="ws-bg-brown text-white font-bold"><td colspan="13" class="px-2 py-1">ต้นทุนงาน</td></tr>
                <tr><td class="p-1.5">ต้นทุนอะไหล่และของแต่ง</td>${months.map(m => `<td class="p-1.5 text-right">${fmt(m.partsCost)}</td>`).join('')}</tr>
                <tr class="bg-emerald-50 font-extrabold"><td class="p-1.5 text-emerald-800">กำไรขั้นต้น</td>${months.map(m => `<td class="p-1.5 text-right text-emerald-800">${fmt(m.grossProfit)}</td>`).join('')}</tr>
                <tr class="ws-bg-red text-white font-bold"><td colspan="13" class="px-2 py-1">ค่าใช้จ่ายดำเนินงาน</td></tr>
                <tr><td class="p-1.5">ค่าคอมช่าง (ระบบคำนวณ)</td>${months.map(m => `<td class="p-1.5 text-right">${fmt(m.commission)}</td>`).join('')}</tr>
                <tr><td class="p-1.5">ค่าใช้จ่ายร้าน (เช่า/น้ำไฟ/อื่นๆ)</td>${months.map(m => `<td class="p-1.5 text-right">${fmt(m.operatingExpense)}</td>`).join('')}</tr>
                <tr class="bg-purple-50 font-extrabold"><td class="p-1.5 text-purple-900">กำไรสุทธิ</td>${months.map(m => `<td class="p-1.5 text-right ${m.netProfit < 0 ? 'text-red-600' : 'text-purple-900'}">${fmt(m.netProfit)}</td>`).join('')}</tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function renderCustomers() {
    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-slate', 'ประวัติรถ & ลูกค้า (ไมล์ / ภาษี / พ.ร.บ.)')}
        <form id="ws-cust-form" class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <input id="ws-c-plate" required placeholder="ทะเบียนรถ *" class="px-2 py-1.5 rounded-lg ws-yellow-input" />
          <input id="ws-c-name" placeholder="ชื่อลูกค้า" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-phone" placeholder="เบอร์โทร" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-model" placeholder="รุ่นรถ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-km" type="number" min="0" placeholder="เลขไมล์ล่าสุด" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-nextkm" type="number" min="0" placeholder="เช็คระยะถัดไป (กม.)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-tax" type="date" title="วันหมดอายุภาษี" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-c-prb" type="date" title="วันหมดอายุ พ.ร.บ." class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <button type="submit" class="col-span-2 sm:col-span-4 py-2 rounded-lg ws-bg-slate text-white font-bold">บันทึกข้อมูลรถ / ลูกค้า</button>
        </form>
        <div class="space-y-1.5 text-xs">
          ${ws.customers.map(c => {
            const pNorm = String(c.phone || '').replace(/\D/g, '');
            const visits = pNorm.length >= 6 ? ws.jobs.filter(j => (j.status === 'done' || j.status === 'delivered') && String(j.phone || '').replace(/\D/g, '').endsWith(pNorm.slice(-8))).length : 0;
            const lRec = pNorm.length >= 6 ? (ws.loyalty || []).find(x => String(x.phone || '').replace(/\D/g, '').endsWith(pNorm.slice(-8))) : null;
            const redeemed = lRec ? Number(lRec.redeemedCount || 0) : 0;
            const avail = Math.max(0, visits - redeemed * 5);
            const canRedeem = pNorm.length >= 6 && avail >= 5;
            return `<div class="p-2.5 rounded-xl border border-slate-200 bg-white flex flex-wrap justify-between gap-2 items-center">
              <div>
                <strong>${esc(c.plate)}</strong> • ${esc(c.brandModel)} — ${esc(c.customerName)} (${esc(c.phone)})
                ${pNorm.length >= 6 ? `<span class="ml-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${canRedeem ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-700'}">แต้ม ${avail % 5}/5${Math.floor(avail/5) > 0 ? ` • แลกได้ ${Math.floor(avail/5)} สิทธิ์` : ''}</span>` : ''}
                <div class="text-[11px] text-slate-500 mt-0.5">ไมล์ ${fmt(c.currentMileage)} / นัด ${fmt(c.nextServiceMileage)} | ภาษี: ${esc(c.taxExpiry || '-')} | พ.ร.บ.: ${esc(c.prbExpiry || '-')}</div>
              </div>
              <div class="flex items-center gap-2">
                ${canRedeem ? `<button type="button" data-ws-redeem-loyalty="${esc(c.phone)}" class="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-bold">แลกสิทธิ์ฟรี</button>` : ''}
                <button type="button" data-ws-del-cust="${esc(c.id)}" class="text-red-600 font-bold">ลบ</button>
              </div>
            </div>`;
          }).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีข้อมูลลูกค้า</p>'}
        </div>
      </div>`;
  }

  function renderMechanics() {
    const month = ws.today.slice(0, 7);
    const summary = ws.mechanics.map(m => {
      const mJobs = ws.jobs.filter(j => j.mechanicId === m.id && j.status !== 'cancelled' && String(j.doneDate || j.createdDate || '').startsWith(month));
      const totalComm = mJobs.reduce((s, j) => s + (Number(j.commissionAmount) || 0), 0);
      return { ...m, jobCount: mJobs.length, totalComm };
    });
    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-purple', 'ช่างและค่าคอมมิชชันอัตโนมัติ', `<span>เดือน ${month}</span>`)}
        <form id="ws-mech-form" class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-purple-50 p-3 rounded-xl border border-purple-200">
          <input id="ws-m-name" required placeholder="ชื่อช่าง *" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-m-role" placeholder="ตำแหน่ง" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-m-rate" type="number" min="0" max="100" step="0.5" placeholder="% ค่าคอม" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <select id="ws-m-base" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="labor">คิดจากค่าแรง</option><option value="total">คิดจากยอดรวม</option></select>
          <button type="submit" class="px-2 py-1.5 rounded-lg ws-bg-purple text-white font-bold">+ เพิ่มช่าง</button>
        </form>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          ${summary.map(m => `<div class="p-3 rounded-xl border border-slate-200 bg-white flex justify-between items-center"><div><p class="font-extrabold text-slate-900">${esc(m.name)} <span class="text-slate-500 font-normal">(${esc(m.role)})</span></p><p class="text-slate-600">อัตราคอม: <strong>${m.commissionRate}%</strong> (${m.commissionBase === 'total' ? 'ยอดรวม' : 'ค่าแรง'}) • เดือนนี้: <strong>${m.jobCount} งาน</strong></p><p class="text-emerald-700 font-extrabold text-sm">ค่าคอมสะสม: ฿${fmt(m.totalComm)}</p></div><button type="button" data-ws-del-mech="${esc(m.id)}" class="text-red-600 font-bold">ลบ</button></div>`).join('')}
        </div>
      </div>`;
  }

  function renderProjects() {
    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-purple', 'โปรเจกต์แต่งรถ (ความคืบหน้า & งบประมาณ)')}
        <form id="ws-prj-form" class="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs bg-purple-50 p-3 rounded-xl border border-purple-200">
          <input id="ws-p-title" required placeholder="ชื่อโปรเจกต์แต่ง *" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-p-plate" placeholder="ทะเบียน" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-p-budget" type="number" min="0" placeholder="งบประมาณ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-p-spent" type="number" min="0" placeholder="ใช้ไปแล้ว" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-p-prog" type="number" min="0" max="100" placeholder="% คืบหน้า" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-p-notes" placeholder="รายละเอียด/สเปก" class="col-span-2 sm:col-span-5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <button type="submit" class="px-2 py-1.5 rounded-lg ws-bg-purple text-white font-bold">+ บันทึก</button>
        </form>
        <div class="space-y-2 text-xs">
          ${ws.projects.map(p => { const pct = Math.max(0, Math.min(100, Number(p.progress) || 0)); return `<div class="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"><div class="flex justify-between items-center"><strong class="text-sm text-slate-900">${esc(p.title)} (${esc(p.plate || '-')})</strong><button type="button" data-ws-del-prj="${esc(p.id)}" class="text-red-600 font-bold">ลบ</button></div><div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden"><div class="h-full ws-bg-purple" style="width:${pct}%"></div></div><div class="flex justify-between text-slate-600"><span>ความคืบหน้า: <strong>${pct}%</strong></span><span>งบใช้ไป: <strong class="${p.spent > p.budget && p.budget > 0 ? 'text-red-600' : 'text-emerald-700'}">฿${fmt(p.spent)}</strong> / ฿${fmt(p.budget)}</span></div>${p.notes ? `<p class="text-slate-500">${esc(p.notes)}</p>` : ''}</div>`; }).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีโปรเจกต์แต่งรถ</p>'}
        </div>
      </div>`;
  }

  function renderLogs() {
    const qrBookingOptions = (Array.isArray(ws.bookings) ? ws.bookings : [])
      .filter(b => b.status !== 'cancelled').slice().reverse()
      .map(b => `<option value="${esc(b.id)}">${esc(b.id)} • ${esc(b.customerName || '-')} (${esc(b.plate || b.submodel || '-')}) — ${esc(b.date || '')} ${esc(b.time || '')} น.</option>`).join('');
    return `
      <div class="space-y-3">
        ${sectionHeader('ws-bg-purple', 'บันทึกผลจูน / ไดโน่ (มอเตอร์ไซค์) & งานเครื่อง วัดกำลังอัด (รถยนต์)')}
        <form id="ws-log-form" class="space-y-2 text-xs bg-purple-50 p-3 rounded-xl border border-purple-200">
          ${qrBookingOptions ? `
          <div class="bg-sky-50 border border-sky-200 rounded-xl p-2.5 flex flex-wrap items-center gap-2">
            <span class="font-bold text-sky-900">ดึงข้อมูลจากคิวที่ลูกค้าจอง:</span>
            <select id="ws-log-booking-pick" class="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-semibold text-slate-800">
              <option value="">-- เลือกคิวจองเพื่อกรอกอัตโนมัติ --</option>
              ${qrBookingOptions}
            </select>
            <button type="button" id="ws-log-apply-booking" class="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold">ใช้ข้อมูลคิวนี้</button>
          </div>` : ''}
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select id="ws-l-type" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"><option value="moto_dyno">มอเตอร์ไซค์: ผลจูน / ไดโน่</option><option value="car_engine">รถยนต์: งานเครื่อง / วัดกำลังอัด</option></select>
            <input id="ws-l-plate" placeholder="ทะเบียนรถ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-model" required placeholder="รุ่นรถ *" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-date" type="date" value="${esc(ws.today)}" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-6 gap-2" id="ws-l-moto-fields">
            <input id="ws-l-ecu" placeholder="ไฟล์จูน/ECU" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-hp1" type="number" step="0.1" placeholder="HP ก่อน" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-hp2" type="number" step="0.1" placeholder="HP หลัง" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-tq2" type="number" step="0.1" placeholder="Torque หลัง" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-afr" placeholder="AFR (เช่น 12.8)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-rpm" type="number" placeholder="Max RPM" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-speed" type="number" step="0.1" placeholder="Peak Speed (km/h)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-runtime" placeholder="Run Time (เช่น 00:17.0)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-hprpm" type="number" placeholder="Peak HP @ RPM" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-tqrqm" type="number" placeholder="Peak Tq @ RPM" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="hidden grid grid-cols-3 sm:grid-cols-6 gap-2" id="ws-l-car-fields">
            <input id="ws-l-c1" type="number" placeholder="สูบ1 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-c2" type="number" placeholder="สูบ2 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-c3" type="number" placeholder="สูบ3 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-c4" type="number" placeholder="สูบ4 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-c5" type="number" placeholder="สูบ5 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-l-c6" type="number" placeholder="สูบ6 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <input type="hidden" id="ws-l-phone" value="" />
          <input type="hidden" id="ws-l-source-booking" value="" />
          <div class="bg-slate-900 text-white border border-slate-700 rounded-xl p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-extrabold text-orange-400 text-xs">📈 กรอกตัวเลขจากไดโน่เพื่อสร้างเส้นกราฟ (RPM / HP / Torque)</span>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" id="ws-curve-paste-toggle" class="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold">วางจาก Excel/CSV</button>
                <button type="button" id="ws-curve-autopeak" class="px-2 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-[10px] font-bold">ดึงค่าสูงสุดอัตโนมัติ</button>
                <button type="button" id="ws-curve-add-row" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[10px] font-bold">+ เพิ่มแถว</button>
              </div>
            </div>
            <div id="ws-curve-paste-box" class="hidden space-y-1.5 bg-slate-800 p-2 rounded-lg border border-slate-600">
              <p class="text-[10px] text-slate-300">วางตัวเลขแถวละ 1 จุด คั่นด้วยคอมม่าหรือ Tab รูปแบบ: <code>RPM, HPก่อน, HPหลัง, Torque</code></p>
              <textarea id="ws-curve-paste-text" rows="4" placeholder="4000, 4.2, 4.9, 6.8&#10;6000, 8.1, 9.5, 9.2&#10;8000, 11.4, 13.6, 10.4" class="w-full px-2 py-1 rounded bg-slate-950 text-white border border-slate-600 text-[11px] font-mono"></textarea>
              <button type="button" id="ws-curve-paste-apply" class="px-3 py-1 rounded-lg bg-orange-500 text-white font-bold text-[10px]">นำเข้าลงตาราง & สร้างกราฟ</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="text-slate-300 border-b border-slate-700">
                    <th class="p-1 text-left">RPM</th>
                    <th class="p-1 text-left">HP ก่อน</th>
                    <th class="p-1 text-left text-orange-400">HP หลัง</th>
                    <th class="p-1 text-left text-sky-400">Torque</th>
                    <th class="p-1 text-left text-amber-400">AFR</th>
                    <th class="p-1 w-7"></th>
                  </tr>
                </thead>
                <tbody id="ws-curve-tbody" class="divide-y divide-slate-800">
                  ${(ws.logCurveDraft || []).map((pt, idx) => `
                    <tr>
                      <td class="p-1"><input type="number" data-curve-idx="${idx}" data-curve-key="rpm" value="${esc(pt.rpm ?? '')}" placeholder="${(idx + 3) * 1000}" class="w-full px-1.5 py-1 rounded bg-slate-800 border border-slate-600 text-white" /></td>
                      <td class="p-1"><input type="number" step="0.1" data-curve-idx="${idx}" data-curve-key="hpBefore" value="${esc(pt.hpBefore ?? '')}" placeholder="0.0" class="w-full px-1.5 py-1 rounded bg-slate-800 border border-slate-600 text-white" /></td>
                      <td class="p-1"><input type="number" step="0.1" data-curve-idx="${idx}" data-curve-key="hpAfter" value="${esc(pt.hpAfter ?? '')}" placeholder="0.0" class="w-full px-1.5 py-1 rounded bg-slate-800 border border-orange-500/60 text-orange-300 font-bold" /></td>
                      <td class="p-1"><input type="number" step="0.1" data-curve-idx="${idx}" data-curve-key="torqueAfter" value="${esc(pt.torqueAfter ?? '')}" placeholder="0.0" class="w-full px-1.5 py-1 rounded bg-slate-800 border border-sky-500/50 text-sky-300" /></td>
                      <td class="p-1"><input type="number" step="0.1" data-curve-idx="${idx}" data-curve-key="afr" value="${esc(pt.afr ?? '')}" placeholder="12.8" class="w-full px-1.5 py-1 rounded bg-slate-800 border border-amber-500/50 text-amber-300" /></td>
                      <td class="p-1 text-center"><button type="button" data-curve-del="${idx}" class="text-rose-400 font-bold">✕</button></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
            <div id="ws-curve-live-preview" class="pt-1"></div>
          </div>
          <div class="flex gap-2">
            <input id="ws-l-notes" placeholder="สเปก / ของแต่ง / หมายเหตุเพิ่มเติม" class="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <button type="submit" class="px-4 py-1.5 rounded-lg ws-bg-purple text-white font-bold">บันทึกผล</button>
          </div>
        </form>
        <div class="space-y-2 text-xs">
          ${ws.logs.slice().reverse().map(l => `<div class="p-3 rounded-xl border border-slate-200 bg-white flex flex-wrap justify-between gap-2"><div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${l.type === 'car_engine' ? 'bg-indigo-100 text-indigo-800' : 'bg-orange-100 text-orange-800'}">${l.type === 'car_engine' ? 'รถยนต์/วัดกำลังอัด' : 'มอเตอร์ไซค์/ไดโน่'}</span><strong class="ml-1">${esc(l.model)} (${esc(l.plate || '-')})</strong> • ${esc(l.date)}${l.type === 'car_engine' ? `<p class="text-slate-700 mt-1">กำลังอัด (PSI): สูบ1=<strong>${l.cyl1 ?? '-'}</strong> สูบ2=<strong>${l.cyl2 ?? '-'}</strong> สูบ3=<strong>${l.cyl3 ?? '-'}</strong> สูบ4=<strong>${l.cyl4 ?? '-'}</strong> ${l.cyl5 ? `สูบ5=${l.cyl5}` : ''} ${l.cyl6 ? `สูบ6=${l.cyl6}` : ''}</p>` : `<p class="text-slate-700 mt-1">ECU: <strong>${esc(l.ecuFile || '-')}</strong> | HP: ${l.hpBefore ?? '-'} → <strong class="text-emerald-700">${l.hpAfter ?? '-'}</strong> | Torque: <strong>${l.torqueAfter ?? '-'}</strong> | AFR: <strong>${esc(l.afr || '-')}</strong> | RPM: <strong>${l.maxRpm ?? '-'}</strong></p>`}${l.notes ? `<p class="text-slate-500">${esc(l.notes)}</p>` : ''}</div><div class="flex items-center gap-2 shrink-0">
              ${Array.isArray(l.curvePoints) && l.curvePoints.length >= 2 ? `<span class="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-bold">เส้นกราฟ ${l.curvePoints.length} จุด</span>` : ''}
              <button type="button" data-ws-view-log="${esc(l.id)}" class="px-2.5 py-1 rounded-lg bg-slate-900 text-orange-400 font-bold text-[11px]">ดูกราฟ</button>
              <button type="button" data-ws-del-log="${esc(l.id)}" class="text-red-600 font-bold">ลบ</button>
            </div></div>`).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีบันทึกผลจูน/วัดกำลังอัด</p>'}
        </div>
      </div>`;
  }

  function render() {
    const root = ensureRootAndModals();
    if (!root) return;
    let body = '';
    switch (ws.activeSubTab) {
      case 'home': body = renderHome(); break;
      case 'board': body = renderBoard(); break;
      case 'quick': body = renderQuickJobForm(); break;
      case 'alerts': body = renderAlerts(); break;
      case 'inventory': body = renderInventory(); break;
      case 'customers': body = renderCustomers(); break;
      case 'mechanics': body = renderMechanics(); break;
      case 'projects': body = renderProjects(); break;
      case 'logs': body = renderLogs(); break;
      case 'closing': body = renderClosing(); break;
      case 'finance': body = renderFinance(); break;
      default: body = renderHome();
    }
    root.innerHTML = body;
    bindEvents(root);
  }

  function openQrTagModal(job) {
    const m = document.getElementById('ws-chat-modal');
    if (!m || !job) return;
    const url = getTrackUrl(job.id);
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`;
    m.innerHTML = `<div class="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3 text-center">
      <div class="flex items-center justify-between text-left border-b border-slate-200 pb-2">
        <h3 class="font-extrabold text-sm text-slate-900">QR ใบงานแปะรถ (${esc(job.id)})</h3>
        <button type="button" id="ws-chat-close" class="px-2.5 py-1 rounded-lg bg-slate-200 text-xs font-bold">ปิด</button>
      </div>
      <div class="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-white space-y-2">
        <p class="font-extrabold text-xs text-orange-600">อู่บังเจมส์ รีแมพ & เซอร์วิส (JKT Dyno)</p>
        <img src="${qrImg}" alt="QR ${esc(job.id)}" class="w-44 h-44 mx-auto rounded-lg border border-slate-200" />
        <p class="font-extrabold text-base text-slate-900">${esc(job.id)} • ${esc(job.plate || '-')}</p>
        <p class="text-xs font-semibold text-slate-700">${esc(job.brandModel || '-')} • ${esc(job.customerName || '-')}</p>
        <p class="text-[10px] text-slate-500">สแกนเพื่อเช็กสถานะรถแบบเรียลไทม์</p>
      </div>
      <div class="flex gap-2">
        <button type="button" id="ws-qr-print-btn" class="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold">พิมพ์แปะรถ</button>
        <button type="button" id="ws-qr-copy-btn" class="flex-1 py-2 rounded-xl bg-orange-600 text-white text-xs font-extrabold">คัดลอกลิงก์</button>
      </div>
    </div>`;
    m.querySelector('#ws-chat-close')?.addEventListener('click', () => m.classList.add('hidden'));
    m.querySelector('#ws-qr-print-btn')?.addEventListener('click', () => window.print());
    m.querySelector('#ws-qr-copy-btn')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์เช็กสถานะแล้ว'); } catch { toast(url); }
    });
    m.classList.remove('hidden');
  }

  function openQuickDeliverModal(job) {
    const m = document.getElementById('ws-chat-modal');
    if (!m || !job) return;
    m.innerHTML = `<div class="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3 text-xs">
      <div class="flex items-center justify-between border-b border-slate-200 pb-2">
        <h3 class="font-extrabold text-sm text-slate-900">ส่งมอบ & รับเงิน (${esc(job.id)})</h3>
        <button type="button" id="ws-chat-close" class="px-2.5 py-1 rounded-lg bg-slate-200 font-bold">ปิด</button>
      </div>
      <div class="bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-1">
        <p class="font-extrabold text-slate-900">${esc(job.plate || '-')} • ${esc(job.brandModel || '-')}</p>
        <p class="text-slate-700">ลูกค้า: ${esc(job.customerName || '-')}</p>
        <p class="text-lg font-extrabold text-orange-600">ยอดรับเต็ม: ฿${fmt(job.grandTotal)}</p>
        <p class="text-[11px] text-slate-500">กดเลือกช่องทางจ่าย ระบบจะลงยอดเข้าปิดยอดรายวัน ค่าคอม และงบ 12 เดือนให้อัตโนมัติครับ</p>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" data-ws-confirm-pay="cash" class="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">รับเงินสด</button>
        <button type="button" data-ws-confirm-pay="transfer" class="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold">โอน / พร้อมเพย์</button>
      </div>
    </div>`;
    m.querySelector('#ws-chat-close')?.addEventListener('click', () => m.classList.add('hidden'));
    m.querySelectorAll('[data-ws-confirm-pay]').forEach(btn => btn.addEventListener('click', async () => {
      const paymentMethod = btn.getAttribute('data-ws-confirm-pay');
      try {
        const d = await api(`/jobs/${encodeURIComponent(job.id)}/quick-deliver`, { method: 'POST', body: JSON.stringify({ paymentMethod }) });
        ws.jobs = d.jobs || ws.jobs;
        await loadPnl(ws.pnlYear);
        m.classList.add('hidden');
        const msg = `ส่งมอบรถ ${job.plate || job.id} เรียบร้อยแล้วครับ ยอดชำระ ฿${fmt(job.grandTotal)} (${paymentMethod === 'cash' ? 'เงินสด' : 'โอน/พร้อมเพย์'}) ขอบคุณที่ใช้บริการอู่บังเจมส์ครับ`;
        try { await navigator.clipboard.writeText(msg); } catch {}
        if (typeof syncBookingsFromServer === 'function') syncBookingsFromServer();
        toast(`ปิดงาน & รับเงิน ${job.id} และซิงก์คิว QR สำเร็จ`);
        render();
      } catch (err) { toast(err.message); }
    }));
    m.classList.remove('hidden');
  }

  function openDocumentModal(job, docType = 'receipt') {
    const m = document.getElementById('ws-doc-modal');
    if (!m || !job) return;
    const types = [
      { id: 'quotation', code: 'QT', title: 'ใบเสนอราคา' },
      { id: 'invoice', code: 'INV', title: 'ใบแจ้งหนี้' },
      { id: 'receipt', code: 'RC', title: 'ใบเสร็จรับเงิน' },
      { id: 'tax_invoice', code: 'TX', title: 'ใบกำกับภาษี' },
      { id: 'intake', code: 'IN', title: 'ใบรับรถ' }
    ];
    const active = types.find(t => t.id === docType) || types[2];
    m.querySelector('#ws-doc-type-tabs').innerHTML = types.map(t => `<button type="button" data-ws-doc-switch="${t.id}" class="px-2.5 py-1 rounded-lg text-xs font-bold ${t.id === active.id ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700'}">${t.title}</button>`).join('');
    m.querySelectorAll('[data-ws-doc-switch]').forEach(btn => btn.addEventListener('click', () => openDocumentModal(job, btn.getAttribute('data-ws-doc-switch'))));
    const itemsRows = (job.items || []).map((it, idx) => `<tr class="border-b border-slate-200"><td class="py-1.5 pr-2 text-center">${idx + 1}</td><td class="py-1.5 pr-2">${esc(it.name)} <span class="text-xs text-slate-500">(${catLabel(it.category)})</span></td><td class="py-1.5 px-2 text-center">${it.qty}</td><td class="py-1.5 px-2 text-right">${fmt(it.sellPrice)}</td><td class="py-1.5 pl-2 text-right font-semibold">${fmt(it.lineTotal)}</td></tr>`).join('');
    const shopName = (ws.shop && ws.shop.name) || 'อู่บังเจมส์ รีแมพ & เซอร์วิส (JKT Dyno)';
    m.querySelector('#ws-doc-print-area').innerHTML = `
      <div class="space-y-4 p-1">
        <div class="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
          <div><h2 class="text-lg font-extrabold text-slate-900">${esc(shopName)}</h2><p class="text-xs text-slate-600">โทร 099-790-4459 • LINE: yasssss.</p></div>
          <div class="text-right"><p class="text-base font-extrabold text-orange-600">${active.title}</p><p class="text-xs font-semibold text-slate-700">เลขที่: ${active.code}-${esc(job.id)}</p><p class="text-xs text-slate-500">วันที่: ${esc(ws.today)}</p></div>
        </div>
        <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><p><strong>ลูกค้า:</strong> ${esc(job.customerName || '-')}</p><p><strong>โทร:</strong> ${esc(job.phone || '-')}</p><p><strong>ช่าง:</strong> ${esc(job.mechanicName || '-')}</p></div>
          <div><p><strong>ทะเบียน:</strong> ${esc(job.plate || '-')}</p><p><strong>รถ/รุ่น:</strong> ${esc(job.brandModel || '-')}</p><p><strong>นัดรับ:</strong> ${esc(job.dueDate || '-')} ${esc(job.dueTime || '')} น.</p></div>
        </div>
        <table class="w-full text-xs border-collapse">
          <thead><tr class="bg-slate-900 text-white"><th class="py-2 px-2 w-10">#</th><th class="py-2 px-2 text-left">รายการ</th><th class="py-2 px-2 w-16">จำนวน</th><th class="py-2 px-2 w-24 text-right">ราคา/หน่วย</th><th class="py-2 px-2 w-24 text-right">รวม (฿)</th></tr></thead>
          <tbody>${itemsRows || '<tr><td colspan="5" class="py-3 text-center text-slate-500">ไม่มีรายการ</td></tr>'}</tbody>
        </table>
        <div class="flex justify-end"><div class="w-64 text-xs space-y-1">
          <div class="flex justify-between"><span>รวมเป็นเงิน:</span><span>฿${fmt(job.subtotal)}</span></div>
          <div class="flex justify-between"><span>ส่วนลด:</span><span>-฿${fmt(job.discount)}</span></div>
          ${job.vatEnabled ? `<div class="flex justify-between"><span>VAT 7%:</span><span>฿${fmt(job.vatAmount)}</span></div>` : ''}
          <div class="flex justify-between text-sm font-extrabold border-t border-slate-900 pt-1"><span>ยอดสุทธิ:</span><span>฿${fmt(job.grandTotal)}</span></div>
          <div class="flex justify-between text-emerald-700 font-semibold"><span>ชำระแล้ว:</span><span>฿${fmt(job.paidAmount)}</span></div>
          ${Number(job.debtAmount) > 0 ? `<div class="flex justify-between text-rose-600 font-bold"><span>คงค้างชำระ:</span><span>฿${fmt(job.debtAmount)}</span></div>` : ''}
        </div></div>
        <div class="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-600">
          <div><div class="border-b border-slate-400 h-8 mb-1"></div>ลงชื่อลูกค้า</div>
          <div><div class="border-b border-slate-400 h-8 mb-1"></div>ช่างผู้รับผิดชอบ</div>
          <div><div class="border-b border-slate-400 h-8 mb-1"></div>ผู้มีอำนาจลงนาม</div>
        </div>
      </div>`;
    m.classList.remove('hidden');
  }

  function openChatModal(job) {
    const m = document.getElementById('ws-chat-modal');
    if (!m || !job) return;
    const msgs = buildChatMessages(job);
    m.querySelector('#ws-chat-list').innerHTML = msgs.map((item, idx) => `<div class="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"><div class="flex items-center justify-between"><span class="text-xs font-bold text-slate-800">${esc(item.title)}</span><button type="button" data-ws-copy-msg="${idx}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">คัดลอก</button></div><pre class="text-xs text-slate-700 whitespace-pre-wrap font-sans">${esc(item.text)}</pre></div>`).join('');
    m.querySelectorAll('[data-ws-copy-msg]').forEach(btn => btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(msgs[Number(btn.getAttribute('data-ws-copy-msg'))].text); toast('คัดลอกข้อความเรียบร้อย นำไปวางในแชตได้เลย'); } catch { toast('คัดลอกไม่สำเร็จ'); }
    }));
    m.classList.remove('hidden');
  }

  function bindEvents(root) {
    root.querySelector('#ws-refresh-btn')?.addEventListener('click', () => loadBootstrap(true));
    root.querySelector('#ws-open-track-page')?.addEventListener('click', () => {
      const slug = (ws.shop && ws.shop.slug && ws.shop.slug !== 'bangjames') ? `?shop=${encodeURIComponent(ws.shop.slug)}` : '';
      window.open(`/track.html${slug}`, '_blank');
    });
    root.querySelectorAll('[data-ws-go]').forEach(btn => btn.addEventListener('click', () => {
      ws.activeSubTab = btn.getAttribute('data-ws-go');
      if (ws.activeSubTab !== 'quick') ws.editingJobId = null;
      render();
    }));

    // Home Quick QR Import actions
    const doImportBooking = async (bookingId) => {
      if (!bookingId) return;
      try {
        const d = await api('/jobs/import-booking', { method: 'POST', body: JSON.stringify({ bookingId }) });
        ws.jobs = d.jobs || ws.jobs; ws.customers = d.customers || ws.customers;
        toast(d.alreadyImported ? `คิว ${bookingId} เปิดใบงานไว้แล้ว (${d.job?.id || ''})` : `สร้างใบงาน ${d.job.id} จากคิว ${bookingId} เรียบร้อย`);
        render();
      } catch (err) { toast(err.message); }
    };
    const goQuickWithBooking = (bookingId) => {
      if (!bookingId) return;
      ws.editingJobId = null;
      ws.selectedBookingId = bookingId;
      ws.autoApplyBookingId = bookingId;
      ws.activeSubTab = 'quick';
      render();
    };
    root.querySelector('#ws-home-import-btn')?.addEventListener('click', () => {
      const sel = root.querySelector('#ws-home-import-select');
      doImportBooking(sel ? sel.value : '');
    });
    root.querySelector('#ws-home-fill-btn')?.addEventListener('click', () => {
      const sel = root.querySelector('#ws-home-import-select');
      goQuickWithBooking(sel ? sel.value : '');
    });
    root.querySelectorAll('[data-ws-home-quick-import]').forEach(btn => btn.addEventListener('click', () => {
      doImportBooking(btn.getAttribute('data-ws-home-quick-import'));
    }));
    root.querySelectorAll('[data-ws-home-quick-fill]').forEach(btn => btn.addEventListener('click', () => {
      goQuickWithBooking(btn.getAttribute('data-ws-home-quick-fill'));
    }));

    // Auto-apply booking when navigated from Home "แก้ในฟอร์ม"
    if (ws.activeSubTab === 'quick' && ws.autoApplyBookingId && !ws.editingJobId) {
      const targetId = ws.autoApplyBookingId;
      ws.autoApplyBookingId = '';
      setTimeout(() => {
        const pick = root.querySelector('#ws-quick-booking-pick');
        const applyBtn = root.querySelector('#ws-quick-apply-booking');
        if (pick) pick.value = targetId;
        if (applyBtn) applyBtn.click();
      }, 0);
    }

    // Board & Job actions
    root.querySelector('#ws-import-booking-btn')?.addEventListener('click', async () => {
      const sel = root.querySelector('#ws-import-booking-select');
      if (!sel || !sel.value) return;
      try {
        const d = await api('/jobs/import-booking', { method: 'POST', body: JSON.stringify({ bookingId: sel.value }) });
        ws.jobs = d.jobs || ws.jobs; ws.customers = d.customers || ws.customers;
        toast(d.alreadyImported ? 'คิวนี้ถูกนำเข้าแล้ว' : `สร้างใบงาน ${d.job.id} จากคิว QR เรียบร้อย`);
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-job-status]').forEach(sel => sel.addEventListener('change', async () => {
      const id = sel.getAttribute('data-ws-job-status');
      try {
        const d = await api(`/jobs/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
        ws.jobs = d.jobs; ws.inventory = d.inventory; ws.customers = d.customers;
        await loadPnl(ws.pnlYear); if (typeof syncBookingsFromServer === 'function') syncBookingsFromServer(); toast(`อัปเดตสถานะใบงาน ${id} และซิงก์คิว QR เรียบร้อย`); render();
      } catch (err) { toast(err.message); }
    }));
    root.querySelectorAll('[data-ws-edit-job]').forEach(btn => btn.addEventListener('click', () => {
      const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-edit-job'));
      if (!job) return;
      ws.editingJobId = job.id; ws.jobItemsDraft = (job.items || []).map(it => ({ ...it })); ws.activeSubTab = 'quick'; render();
    }));
    root.querySelectorAll('[data-ws-doc-job]').forEach(btn => btn.addEventListener('click', () => {
      const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-doc-job')); if (job) openDocumentModal(job, 'receipt');
    }));
    root.querySelectorAll('[data-ws-track-job]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-ws-track-job'); const url = getTrackUrl(id);
      try { await navigator.clipboard.writeText(url); toast(`คัดลอกลิงก์เช็กสถานะใบงาน ${id} แล้ว`); } catch { toast(`ลิงก์: ${url}`); }
    }));
    root.querySelectorAll('[data-ws-chat-job]').forEach(btn => btn.addEventListener('click', () => {
      const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-chat-job')); if (job) openChatModal(job);
    }));
    root.querySelectorAll('[data-ws-del-job]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-ws-del-job');
      if (!confirm(`ลบใบงาน ${id} และคืนสต็อกอะไหล่อัตโนมัติใช่ไหม?`)) return;
      try {
        const d = await api(`/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
        ws.jobs = d.jobs; ws.inventory = d.inventory; toast(`ลบใบงาน ${id} และคืนสต็อกแล้ว`); render();
      } catch (err) { toast(err.message); }
    }));

    // Quick Job Form
    const plateIn = root.querySelector('#ws-j-plate');
    if (plateIn) plateIn.addEventListener('change', () => {
      const found = ws.customers.find(c => (c.plate || '').trim().toUpperCase() === plateIn.value.trim().toUpperCase());
      if (found) {
        root.querySelector('#ws-j-name').value = found.customerName || '';
        root.querySelector('#ws-j-phone').value = found.phone || '';
        root.querySelector('#ws-j-model').value = found.brandModel || '';
        root.querySelector('#ws-j-vtype').value = found.vehicleType || 'motorcycle';
        if (found.currentMileage) root.querySelector('#ws-j-mileage').value = found.currentMileage;
        if (found.nextServiceMileage) root.querySelector('#ws-j-nextkm').value = found.nextServiceMileage;
        toast(`ดึงข้อมูลลูกค้า ${found.customerName} อัตโนมัติแล้ว`);
      }
    });
    root.querySelector('#ws-quick-apply-booking')?.addEventListener('click', () => {
      const sel = root.querySelector('#ws-quick-booking-pick');
      const bk = (ws.bookings || []).find(b => b.id === (sel ? sel.value : ''));
      if (!bk) return toast('กรุณาเลือกคิวจองก่อนครับ');
      ws.selectedBookingId = bk.id;
      const items = (bk.serviceNames || []).map((name, idx) => ({ inventoryId: '', name, category: 'labor', qty: 1, costPrice: 0, sellPrice: idx === 0 ? Math.max(0, Number(bk.totalPrice) || 0) : 0 }));
      if (!items.length && (Number(bk.totalPrice) || 0) > 0) items.push({ inventoryId: '', name: 'ค่าบริการตามคิวจอง', category: 'labor', qty: 1, costPrice: 0, sellPrice: Number(bk.totalPrice) || 0 });
      if ((Number(bk.extraFee) || 0) > 0) items.push({ inventoryId: '', name: bk.extraNote || 'ค่าใช้จ่ายเพิ่มเติม', category: 'part', qty: 1, costPrice: 0, sellPrice: Number(bk.extraFee) || 0 });
      ws.jobItemsDraft = items; render();
      const setVal = (id, v) => { const el = root.querySelector(id); if (el) el.value = v ?? ''; };
      setVal('#ws-j-source-booking', bk.id); setVal('#ws-j-plate', bk.plate || ''); setVal('#ws-j-name', bk.customerName || ''); setVal('#ws-j-phone', bk.customerPhone || '');
      setVal('#ws-j-vtype', 'motorcycle'); setVal('#ws-j-model', bk.submodel || bk.modelName || ''); setVal('#ws-j-due', bk.date || ws.today);
      setVal('#ws-j-symptom', (bk.serviceNames || []).join(', ') + (bk.note ? ` (${bk.note})` : ''));
      if (bk.mileage) setVal('#ws-j-mileage', bk.mileage); if (bk.nextServiceMileage) setVal('#ws-j-nextkm', bk.nextServiceMileage);
      toast(`ดึงข้อมูลจากคิว ${bk.id} เรียบร้อยแล้ว`);
    });
    root.querySelector('#ws-cancel-edit-job')?.addEventListener('click', () => { ws.editingJobId = null; ws.selectedBookingId = ''; ws.jobItemsDraft = []; ws.activeSubTab = 'board'; render(); });
    root.querySelector('#ws-add-inv-item')?.addEventListener('click', () => {
      const row = ws.inventory.find(i => i.id === root.querySelector('#ws-pick-inv')?.value);
      if (!row) return;
      ws.jobItemsDraft.push({ inventoryId: row.id, name: row.name, category: row.category, qty: 1, costPrice: row.costPrice, sellPrice: row.sellPrice }); preserveJobAndRender();
    });
    root.querySelector('#ws-add-custom-item')?.addEventListener('click', () => {
      const name = root.querySelector('#ws-custom-name')?.value.trim();
      if (!name) return toast('กรุณากรอกชื่อรายการ');
      ws.jobItemsDraft.push({ inventoryId: '', name, category: root.querySelector('#ws-custom-cat')?.value || 'part', qty: 1, costPrice: 0, sellPrice: Math.max(0, Number(root.querySelector('#ws-custom-price')?.value) || 0) }); preserveJobAndRender();
    });
    const preserveJobAndRender = () => {
      const ids = ['ws-j-source-booking','ws-j-plate','ws-j-name','ws-j-phone','ws-j-vtype','ws-j-model','ws-j-due','ws-j-symptom','ws-j-mechanic','ws-j-status','ws-j-discount','ws-j-paid','ws-j-pay','ws-j-mileage','ws-j-nextkm'];
      const snap = {};
      ids.forEach(id => { const el = root.querySelector('#' + id); if (el) snap[id] = el.value; });
      const vatEl = root.querySelector('#ws-j-vat');
      const vatChecked = vatEl ? vatEl.checked : false;
      render();
      ids.forEach(id => { const el = root.querySelector('#' + id); if (el && snap[id] !== undefined) el.value = snap[id]; });
      const vatEl2 = root.querySelector('#ws-j-vat');
      if (vatEl2) vatEl2.checked = vatChecked;
    };
    root.querySelectorAll('[data-ws-item-qty]').forEach(inp => inp.addEventListener('change', () => { ws.jobItemsDraft[Number(inp.getAttribute('data-ws-item-qty'))].qty = Math.max(0.1, Number(inp.value) || 1); preserveJobAndRender(); }));
    root.querySelectorAll('[data-ws-item-price]').forEach(inp => inp.addEventListener('change', () => { ws.jobItemsDraft[Number(inp.getAttribute('data-ws-item-price'))].sellPrice = Math.max(0, Number(inp.value) || 0); preserveJobAndRender(); }));
    root.querySelectorAll('[data-ws-item-del]').forEach(btn => btn.addEventListener('click', () => { ws.jobItemsDraft.splice(Number(btn.getAttribute('data-ws-item-del')), 1); preserveJobAndRender(); }));
    root.querySelector('#ws-job-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        sourceBookingId: root.querySelector('#ws-j-source-booking')?.value || '',
        plate: root.querySelector('#ws-j-plate').value, customerName: root.querySelector('#ws-j-name').value, phone: root.querySelector('#ws-j-phone').value,
        vehicleType: root.querySelector('#ws-j-vtype').value, brandModel: root.querySelector('#ws-j-model').value, dueDate: root.querySelector('#ws-j-due').value,
        symptom: root.querySelector('#ws-j-symptom').value, mechanicId: root.querySelector('#ws-j-mechanic').value, status: root.querySelector('#ws-j-status').value,
        discount: Number(root.querySelector('#ws-j-discount').value) || 0, paidAmount: Number(root.querySelector('#ws-j-paid').value) || 0, paymentMethod: root.querySelector('#ws-j-pay').value,
        vatEnabled: root.querySelector('#ws-j-vat').checked, mileage: root.querySelector('#ws-j-mileage').value, nextServiceMileage: root.querySelector('#ws-j-nextkm').value,
        items: ws.jobItemsDraft
      };
      try {
        const d = ws.editingJobId ? await api(`/jobs/${encodeURIComponent(ws.editingJobId)}`, { method: 'PATCH', body: JSON.stringify(payload) }) : await api('/jobs', { method: 'POST', body: JSON.stringify(payload) });
        ws.jobs = d.jobs; ws.inventory = d.inventory; ws.customers = d.customers;
        ws.editingJobId = null; ws.selectedBookingId = ''; ws.jobItemsDraft = []; ws.activeSubTab = 'board';
        await loadPnl(ws.pnlYear); toast(`บันทึกใบงาน ${d.job.id} และตัดสต็อกเรียบร้อย`); render();
      } catch (err) { toast(err.message); }
    });

    // Inventory search & CRUD (in-place DOM update so typing never loses focus)
    const bindInvRowActions = () => {
      root.querySelectorAll('[data-ws-edit-inv]').forEach(btn => btn.addEventListener('click', () => {
        ws.editingInvId = btn.getAttribute('data-ws-edit-inv');
        render();
        root.querySelector('#ws-inv-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }));
      root.querySelectorAll('[data-ws-adj-inv]').forEach(btn => btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ws-adj-inv');
        const delta = Number(btn.getAttribute('data-ws-adj-delta')) || 0;
        const item = ws.inventory.find(x => x.id === id);
        if (!item) return;
        const nextStock = Math.max(0, (Number(item.stock) || 0) + delta);
        try {
          const d = await api('/inventory', { method: 'POST', body: JSON.stringify({ ...item, stock: nextStock }) });
          ws.inventory = d.inventory;
          toast(`ปรับสต็อก ${item.name} เป็น ${nextStock} ${item.unit || 'ชิ้น'}`);
          render();
        } catch (err) { toast(err.message); }
      }));
      root.querySelectorAll('[data-ws-del-inv]').forEach(btn => btn.addEventListener('click', async () => {
        try {
          const id = btn.getAttribute('data-ws-del-inv');
          const d = await api(`/inventory/${encodeURIComponent(id)}`, { method: 'DELETE' });
          ws.inventory = d.inventory;
          if (ws.editingInvId === id) ws.editingInvId = null;
          toast('ลบรายการสต็อกแล้ว'); render();
        } catch (err) { toast(err.message); }
      }));
    };
    const invSearchEl = root.querySelector('#ws-inv-search');
    if (invSearchEl) {
      invSearchEl.addEventListener('input', (e) => {
        ws.invSearch = e.target.value;
        const q = (ws.invSearch || '').trim().toLowerCase();
        const filtered = ws.inventory.filter(i => !q || String(i.name).toLowerCase().includes(q) || String(i.sku).toLowerCase().includes(q));
        const tbody = root.querySelector('#ws-inv-tbody');
        if (tbody) {
          tbody.innerHTML = buildInvRowsHtml(filtered);
          bindInvRowActions();
        }
      });
    }
    root.querySelector('#ws-inv-cancel-edit')?.addEventListener('click', () => { ws.editingInvId = null; render(); });
    root.querySelector('#ws-inv-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const editId = root.querySelector('#ws-i-id')?.value || '';
        const payload = {
          id: editId || undefined,
          sku: root.querySelector('#ws-i-sku')?.value || '',
          name: root.querySelector('#ws-i-name').value,
          category: root.querySelector('#ws-i-cat').value,
          unit: root.querySelector('#ws-i-unit')?.value || '',
          costPrice: root.querySelector('#ws-i-cost').value,
          sellPrice: root.querySelector('#ws-i-sell').value,
          stock: root.querySelector('#ws-i-stock').value,
          minStock: root.querySelector('#ws-i-min')?.value || 0
        };
        const d = await api('/inventory', { method: 'POST', body: JSON.stringify(payload) });
        ws.inventory = d.inventory;
        ws.editingInvId = null;
        toast(editId ? 'แก้ไขรายการสต็อกเรียบร้อย' : 'เพิ่มรายการสต็อกเรียบร้อย');
        render();
      } catch (err) { toast(err.message); }
    });
    bindInvRowActions();

    // Customers, Mechanics, Projects, Logs
    root.querySelector('#ws-cust-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/customers', { method: 'POST', body: JSON.stringify({ plate: root.querySelector('#ws-c-plate').value, customerName: root.querySelector('#ws-c-name').value, phone: root.querySelector('#ws-c-phone').value, brandModel: root.querySelector('#ws-c-model').value, currentMileage: root.querySelector('#ws-c-km').value, nextServiceMileage: root.querySelector('#ws-c-nextkm').value, taxExpiry: root.querySelector('#ws-c-tax').value, prbExpiry: root.querySelector('#ws-c-prb').value }) });
        ws.customers = d.customers; toast('บันทึกข้อมูลรถ/ลูกค้าแล้ว'); render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-cust]').forEach(btn => btn.addEventListener('click', async () => {
      try { const d = await api(`/customers/${encodeURIComponent(btn.getAttribute('data-ws-del-cust'))}`, { method: 'DELETE' }); ws.customers = d.customers; toast('ลบข้อมูลลูกค้าแล้ว'); render(); } catch (err) { toast(err.message); }
    }));
    root.querySelector('#ws-mech-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/mechanics', { method: 'POST', body: JSON.stringify({ name: root.querySelector('#ws-m-name').value, role: root.querySelector('#ws-m-role').value, commissionRate: root.querySelector('#ws-m-rate').value, commissionBase: root.querySelector('#ws-m-base').value }) });
        ws.mechanics = d.mechanics; toast('บันทึกข้อมูลช่างแล้ว'); render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-mech]').forEach(btn => btn.addEventListener('click', async () => {
      try { const d = await api(`/mechanics/${encodeURIComponent(btn.getAttribute('data-ws-del-mech'))}`, { method: 'DELETE' }); ws.mechanics = d.mechanics; toast('ลบข้อมูลช่างแล้ว'); render(); } catch (err) { toast(err.message); }
    }));
    root.querySelector('#ws-prj-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/projects', { method: 'POST', body: JSON.stringify({ title: root.querySelector('#ws-p-title').value, plate: root.querySelector('#ws-p-plate').value, budget: root.querySelector('#ws-p-budget').value, spent: root.querySelector('#ws-p-spent').value, progress: root.querySelector('#ws-p-prog').value, notes: root.querySelector('#ws-p-notes').value }) });
        ws.projects = d.projects; toast('บันทึกโปรเจกต์แต่งรถแล้ว'); render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-prj]').forEach(btn => btn.addEventListener('click', async () => {
      try { const d = await api(`/projects/${encodeURIComponent(btn.getAttribute('data-ws-del-prj'))}`, { method: 'DELETE' }); ws.projects = d.projects; toast('ลบโปรเจกต์แล้ว'); render(); } catch (err) { toast(err.message); }
    }));
    const applyBookingToLog = () => {
      const sel = root.querySelector('#ws-log-booking-pick');
      const bk = (ws.bookings || []).find(b => b.id === (sel ? sel.value : ''));
      if (!bk) return;
      const setVal = (id, v) => { const el = root.querySelector(id); if (el) el.value = v || ''; };
      setVal('#ws-l-plate', bk.plate || '');
      setVal('#ws-l-model', bk.submodel || bk.model || bk.brandModel || '');
      if (bk.date) setVal('#ws-l-date', bk.date);
      const noteParts = [`คิว ${bk.id}`, bk.customerName ? `ลูกค้า ${bk.customerName}` : '', bk.serviceLabel || bk.service || '', bk.note || bk.notes || ''].filter(Boolean);
      setVal('#ws-l-phone', bk.phone || '');
      setVal('#ws-l-source-booking', bk.id || '');
      setVal('#ws-l-notes', noteParts.join(' • '));
      toast(`ดึงข้อมูลคิว ${bk.id} ลงฟอร์มเรียบร้อย`);
    };
    root.querySelector('#ws-log-apply-booking')?.addEventListener('click', applyBookingToLog);
    root.querySelector('#ws-log-booking-pick')?.addEventListener('change', () => {
      if (root.querySelector('#ws-log-booking-pick')?.value) applyBookingToLog();
    });
    root.querySelector('#ws-l-type')?.addEventListener('change', (e) => {
      const isCar = e.target.value === 'car_engine';
      root.querySelector('#ws-l-moto-fields').classList.toggle('hidden', isCar);
      root.querySelector('#ws-l-car-fields').classList.toggle('hidden', !isCar);
    });
    const getCleanCurvePoints = () => (ws.logCurveDraft || [])
      .map(pt => ({
        rpm: pt.rpm !== '' && pt.rpm !== null && pt.rpm !== undefined ? Math.round(Number(pt.rpm)) : null,
        hpBefore: pt.hpBefore !== '' && pt.hpBefore !== null && pt.hpBefore !== undefined ? Number(pt.hpBefore) : null,
        hpAfter: pt.hpAfter !== '' && pt.hpAfter !== null && pt.hpAfter !== undefined ? Number(pt.hpAfter) : null,
        torqueAfter: pt.torqueAfter !== '' && pt.torqueAfter !== null && pt.torqueAfter !== undefined ? Number(pt.torqueAfter) : null,
        afr: pt.afr !== '' && pt.afr !== null && pt.afr !== undefined ? Number(pt.afr) : null
      }))
      .filter(pt => pt.rpm !== null && pt.rpm > 0 && (Number.isFinite(pt.hpBefore) || Number.isFinite(pt.hpAfter) || Number.isFinite(pt.torqueAfter) || Number.isFinite(pt.afr)))
      .sort((a, b) => a.rpm - b.rpm);

    const updateLiveCurvePreview = () => {
      const el = root.querySelector('#ws-curve-live-preview');
      if (!el) return;
      const pts = getCleanCurvePoints();
      el.innerHTML = pts.length >= 2
        ? renderDynoCurveSvg(pts)
        : '<p class="text-[10px] text-slate-400 text-center py-1">กรอกอย่างน้อย 2 จุด RPM เพื่อสร้างเส้นกราฟอัตโนมัติ</p>';
    };
    updateLiveCurvePreview();

    const preserveLogFormAndRender = () => {
      const ids = ['ws-l-type','ws-l-plate','ws-l-model','ws-l-date','ws-l-phone','ws-l-source-booking','ws-l-ecu','ws-l-hp1','ws-l-hp2','ws-l-tq2','ws-l-afr','ws-l-rpm','ws-l-speed','ws-l-runtime','ws-l-hprpm','ws-l-tqrqm','ws-l-c1','ws-l-c2','ws-l-c3','ws-l-c4','ws-l-c5','ws-l-c6','ws-l-notes'];
      const snap = {};
      ids.forEach(id => { const el = root.querySelector('#' + id); if (el) snap[id] = el.value; });
      render();
      ids.forEach(id => { const el = root.querySelector('#' + id); if (el && snap[id] !== undefined) el.value = snap[id]; });
      const isCar = snap['ws-l-type'] === 'car_engine';
      root.querySelector('#ws-l-moto-fields')?.classList.toggle('hidden', isCar);
      root.querySelector('#ws-l-car-fields')?.classList.toggle('hidden', !isCar);
    };

    root.querySelectorAll('[data-curve-idx]').forEach(inp => inp.addEventListener('input', () => {
      const idx = Number(inp.getAttribute('data-curve-idx'));
      const key = inp.getAttribute('data-curve-key');
      if (ws.logCurveDraft[idx]) ws.logCurveDraft[idx][key] = inp.value;
      updateLiveCurvePreview();
    }));
    root.querySelectorAll('[data-curve-del]').forEach(btn => btn.addEventListener('click', () => {
      ws.logCurveDraft.splice(Number(btn.getAttribute('data-curve-del')), 1);
      if (!ws.logCurveDraft.length) ws.logCurveDraft.push({ rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' });
      preserveLogFormAndRender();
    }));
    root.querySelector('#ws-curve-add-row')?.addEventListener('click', () => {
      ws.logCurveDraft.push({ rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '', afr: '' });
      preserveLogFormAndRender();
    });
    root.querySelector('#ws-curve-paste-toggle')?.addEventListener('click', () => {
      root.querySelector('#ws-curve-paste-box')?.classList.toggle('hidden');
    });
    root.querySelector('#ws-curve-paste-apply')?.addEventListener('click', () => {
      const raw = (root.querySelector('#ws-curve-paste-text')?.value || '').trim();
      if (!raw) return;
      const parsed = raw.split(/\r?\n/).map(line => {
        const parts = line.trim().split(/[,\t;\s]+/).filter(Boolean);
        if (parts.length < 2) return null;
        return {
          rpm: parts[0] || '',
          hpBefore: parts[1] || '',
          hpAfter: parts[2] || '',
          torqueAfter: parts[3] || '',
          afr: parts[4] || ''
        };
      }).filter(Boolean);
      if (!parsed.length) return toast('ไม่พบตัวเลขที่อ่านได้ ลองรูปแบบ: 4000, 4.2, 4.9, 6.8');
      ws.logCurveDraft = parsed;
      preserveLogFormAndRender();
      toast(`นำเข้าตัวเลขไดโน่ ${parsed.length} จุดแล้ว`);
    });
    root.querySelector('#ws-curve-autopeak')?.addEventListener('click', () => {
      const pts = getCleanCurvePoints();
      if (!pts.length) return toast('กรุณากรอกตัวเลข RPM ก่อนครับ');
      const maxHp1 = Math.max(...pts.map(p => Number.isFinite(p.hpBefore) ? p.hpBefore : -Infinity));
      const maxHp2 = Math.max(...pts.map(p => Number.isFinite(p.hpAfter) ? p.hpAfter : -Infinity));
      const maxTq = Math.max(...pts.map(p => Number.isFinite(p.torqueAfter) ? p.torqueAfter : -Infinity));
      const maxRpm = Math.max(...pts.map(p => p.rpm || 0));
      if (Number.isFinite(maxHp1)) root.querySelector('#ws-l-hp1').value = maxHp1;
      if (Number.isFinite(maxHp2)) { root.querySelector('#ws-l-hp2').value = maxHp2; const pk = pts.find(p => p.hpAfter === maxHp2); if (pk && root.querySelector('#ws-l-hprpm')) root.querySelector('#ws-l-hprpm').value = pk.rpm; }
      if (Number.isFinite(maxTq)) { root.querySelector('#ws-l-tq2').value = maxTq; const pk = pts.find(p => p.torqueAfter === maxTq); if (pk && root.querySelector('#ws-l-tqrqm')) root.querySelector('#ws-l-tqrqm').value = pk.rpm; }
      if (maxRpm > 0) root.querySelector('#ws-l-rpm').value = maxRpm;
      toast('ดึงค่า HP / Torque / RPM สูงสุดลงช่องสรุปแล้ว');
    });
    root.querySelectorAll('[data-ws-view-log]').forEach(el => el.addEventListener('click', () => {
      const lg = ws.logs.find(x => x.id === el.getAttribute('data-ws-view-log'));
      if (lg) openDynoGraphModal(lg);
    }));
    root.querySelector('#ws-log-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/logs', {
          method: 'POST',
          body: JSON.stringify({
            type: root.querySelector('#ws-l-type').value,
            plate: root.querySelector('#ws-l-plate').value,
            model: root.querySelector('#ws-l-model').value,
            date: root.querySelector('#ws-l-date').value,
            customerPhone: root.querySelector('#ws-l-phone')?.value || '',
            sourceBookingId: root.querySelector('#ws-l-source-booking')?.value || '',
            curvePoints: getCleanCurvePoints(),
            ecuFile: root.querySelector('#ws-l-ecu')?.value || '',
            hpBefore: root.querySelector('#ws-l-hp1')?.value || '',
            hpAfter: root.querySelector('#ws-l-hp2')?.value || '',
            torqueAfter: root.querySelector('#ws-l-tq2')?.value || '',
            afr: root.querySelector('#ws-l-afr')?.value || '',
            maxRpm: root.querySelector('#ws-l-rpm')?.value || '',
            peakSpeed: root.querySelector('#ws-l-speed')?.value || '',
            runTime: root.querySelector('#ws-l-runtime')?.value || '',
            peakHpRpm: root.querySelector('#ws-l-hprpm')?.value || '',
            peakTorqueRpm: root.querySelector('#ws-l-tqrqm')?.value || '',
            cyl1: root.querySelector('#ws-l-c1')?.value || '',
            cyl2: root.querySelector('#ws-l-c2')?.value || '',
            cyl3: root.querySelector('#ws-l-c3')?.value || '',
            cyl4: root.querySelector('#ws-l-c4')?.value || '',
            cyl5: root.querySelector('#ws-l-c5')?.value || '',
            cyl6: root.querySelector('#ws-l-c6')?.value || '',
            notes: root.querySelector('#ws-l-notes').value
          })
        });
        ws.logs = d.logs;
        ws.logCurveDraft = [{ rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '' }, { rpm: '', hpBefore: '', hpAfter: '', torqueAfter: '' }];
        toast('บันทึกผลจูน/กราฟเรียบร้อยแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-log]').forEach(btn => btn.addEventListener('click', async () => {
      try { const d = await api(`/logs/${encodeURIComponent(btn.getAttribute('data-ws-del-log'))}`, { method: 'DELETE' }); ws.logs = d.logs; toast('ลบบันทึกผลจูน/กำลังอัดแล้ว'); render(); } catch (err) { toast(err.message); }
    }));

    // Quick status, Quick Deliver, QR Tag, Preset Apply, Alerts Copy, Loyalty Redeem
    root.querySelectorAll('[data-ws-quick-status]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-ws-quick-status');
      const nextSt = btn.getAttribute('data-ws-next-st');
      try {
        const d = await api(`/jobs/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: nextSt }) });
        ws.jobs = d.jobs; ws.inventory = d.inventory; ws.customers = d.customers;
        await loadPnl(ws.pnlYear);
        const job = ws.jobs.find(j => j.id === id);
        if (job && nextSt === 'done') {
          const msg = `สวัสดีครับคุณ${job.customerName || ''} รถทะเบียน ${job.plate || '-'} (ใบงาน ${job.id}) ทำเสร็จเรียบร้อยพร้อมรับรถแล้วครับ เช็กรายละเอียดได้ที่ ${getTrackUrl(job.id)} ครับ`;
          try { await navigator.clipboard.writeText(msg); } catch {}
          if (typeof syncBookingsFromServer === 'function') syncBookingsFromServer();
          toast(`อัปเดตเป็น "เสร็จ รอรับรถ" และซิงก์คิว QR แล้ว!`);
        } else {
          toast(`อัปเดตสถานะ ${id} → ${statusLabel(nextSt)} เรียบร้อย`);
        }
        render();
      } catch (err) { toast(err.message); }
    }));
    root.querySelectorAll('[data-ws-quick-deliver]').forEach(btn => btn.addEventListener('click', () => {
      const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-quick-deliver'));
      if (job) openQuickDeliverModal(job);
    }));
    root.querySelectorAll('[data-ws-qr-job]').forEach(btn => btn.addEventListener('click', () => {
      const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-qr-job'));
      if (job) openQrTagModal(job);
    }));
    root.querySelectorAll('[data-ws-apply-preset]').forEach(btn => btn.addEventListener('click', () => {
      const p = (ws.presets || []).find(x => x.id === btn.getAttribute('data-ws-apply-preset'));
      if (!p) return;
      (p.items || []).forEach(it => ws.jobItemsDraft.push({ ...it }));
      const sym = root.querySelector('#ws-j-symptom');
      if (sym && !sym.value.trim()) sym.value = p.name;
      preserveJobAndRender();
      toast(`เพิ่มชุด "${p.name}" ลงใบงานแล้ว`);
    }));
    root.querySelectorAll('[data-ws-copy-msg]').forEach(btn => btn.addEventListener('click', async () => {
      const msg = btn.getAttribute('data-ws-copy-msg') || '';
      try { await navigator.clipboard.writeText(msg); toast('คัดลอกข้อความพร้อมส่ง LINE แล้ว!'); } catch { toast(msg); }
    }));
    root.querySelectorAll('[data-ws-redeem-loyalty]').forEach(btn => btn.addEventListener('click', async () => {
      const phone = btn.getAttribute('data-ws-redeem-loyalty');
      try {
        const d = await api('/loyalty/redeem', { method: 'POST', body: JSON.stringify({ phone }) });
        ws.loyalty = d.loyalty || ws.loyalty;
        toast('แลกสิทธิ์ลูกค้าประจำครบ 5 ครั้งเรียบร้อย!');
        render();
      } catch (err) { toast(err.message); }
    }));

    // Daily closing & Finance
    const updateClosingMath = () => {
      const expEl = root.querySelector('#ws-cl-expected');
      const diffEl = root.querySelector('#ws-cl-diff');
      if (!expEl || !diffEl) return;
      const cashIn = Number(expEl.getAttribute('data-cash-in')) || 0;
      const dayExp = Number(expEl.getAttribute('data-day-exp')) || 0;
      const expectedCash = (Number(ws.closingFloat) || 0) + cashIn - dayExp;
      expEl.textContent = `฿${fmt(expectedCash)}`;
      const actual = ws.closingActualCash === '' ? null : Number(ws.closingActualCash);
      if (actual === null) {
        diffEl.className = 'text-slate-500';
        diffEl.textContent = 'ยังไม่นับเงิน';
      } else {
        const df = actual - expectedCash;
        diffEl.className = df < 0 ? 'text-red-600' : 'text-emerald-700';
        diffEl.textContent = `฿${fmt(df)}`;
      }
    };
    root.querySelector('#ws-cl-date')?.addEventListener('change', (e) => { ws.closingDate = e.target.value; render(); });
    root.querySelector('#ws-cl-float')?.addEventListener('input', (e) => { ws.closingFloat = Number(e.target.value) || 0; updateClosingMath(); });
    root.querySelector('#ws-cl-cash')?.addEventListener('input', (e) => { ws.closingActualCash = e.target.value; updateClosingMath(); });
    root.querySelector('#ws-closing-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/closings', { method: 'POST', body: JSON.stringify({ date: ws.closingDate, cashDrawerCount: ws.closingActualCash || 0, note: root.querySelector('#ws-cl-note').value }) });
        ws.closings = d.closings; toast(`ปิดยอดวันที่ ${d.closing.date} เรียบร้อย (สุทธิ ฿${fmt(d.closing.netProfit)})`); render();
      } catch (err) { toast(err.message); }
    });
    root.querySelector('#ws-exp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/expenses', { method: 'POST', body: JSON.stringify({ date: root.querySelector('#ws-e-date').value, category: root.querySelector('#ws-e-cat').value, description: root.querySelector('#ws-e-desc').value, amount: root.querySelector('#ws-e-amt').value }) });
        ws.expenses = d.expenses; await loadPnl(ws.pnlYear); toast('บันทึกค่าใช้จ่ายร้านแล้ว'); render();
      } catch (err) { toast(err.message); }
    });
    root.querySelector('#ws-pnl-load')?.addEventListener('click', async () => { await loadPnl(root.querySelector('#ws-pnl-year').value); render(); });
  }

  // Inline live vehicle status tracker directly inside customer #tab-status
  function mountInlineCustomerTracker() {
    const input = document.getElementById('status-search-input');
    const summary = document.getElementById('status-summary-cards');
    if (!input || !summary) return;
    let box = document.getElementById('public-workshop-status-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'public-workshop-status-box';
      box.className = 'hidden space-y-2.5';
      summary.parentNode.insertBefore(box, summary.nextSibling);
    }
    const STEPS = [
      { key: 'waiting', label: 'รอคิว' },
      { key: 'in_progress', label: 'กำลังทำ' },
      { key: 'waiting_parts', label: 'รออะไหล่' },
      { key: 'done', label: 'เสร็จแล้ว' },
      { key: 'delivered', label: 'ส่งมอบแล้ว' }
    ];
    let timer = null;
    async function runLookup() {
      const q = (input.value || '').trim();
      if (q.length < 2) { box.classList.add('hidden'); box.innerHTML = ''; return; }
      try {
        const res = await fetch(`/api/workshop/public-status?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        const rows = Array.isArray(data.results) ? data.results : [];
        if (!rows.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
        box.innerHTML = rows.map(j => {
          const activeIdx = Math.max(0, STEPS.findIndex(s => s.key === j.status));
          const badgeCls = j.status === 'done' || j.status === 'delivered' ? 'bg-emerald-600 text-white' : j.status === 'waiting_parts' ? 'bg-amber-500 text-slate-950' : j.status === 'in_progress' ? 'bg-blue-600 text-white' : 'bg-slate-700 text-white';
          const stepsHtml = STEPS.map((st, idx) => `<div class="flex flex-col items-center flex-1"><div class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${idx <= activeIdx ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-500'}">${idx <= activeIdx ? '✓' : idx + 1}</div><span class="text-[10px] mt-0.5 text-center font-semibold ${idx <= activeIdx ? 'text-slate-900' : 'text-slate-400'}">${st.label}</span></div>`).join('');
          return `<div class="bg-orange-50/70 rounded-2xl p-3.5 border border-orange-200 space-y-2"><div class="flex items-start justify-between gap-2"><div><p class="text-[11px] font-extrabold text-orange-700">สถานะใบงานจริง (${esc(j.id)})</p><p class="text-sm font-extrabold text-slate-900">${esc(j.brandModel)} • ${esc(j.plate)}</p></div><span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${badgeCls}">${esc(j.statusLabel)}</span></div><div class="flex items-start justify-between gap-1 bg-white rounded-xl p-2 border border-orange-100">${stepsHtml}</div>${j.symptom ? `<p class="text-[11px] text-slate-700"><strong>งาน/อาการ:</strong> ${esc(j.symptom)}</p>` : ''}<div class="flex flex-wrap justify-between gap-2 text-[11px] pt-1 border-t border-orange-100"><span>นัดรับ: <strong>${esc(j.dueDate || '-')} ${esc(j.dueTime || '')} น.</strong></span><span>ยอดสุทธิ: <strong class="text-orange-700">฿${fmt(j.grandTotal)}</strong>${Number(j.debtAmount) > 0 ? ` (<span class="text-rose-600 font-bold">ค้าง ฿${fmt(j.debtAmount)}</span>)` : ''}</span></div></div>`;
        }).join('');
        box.classList.remove('hidden');
      } catch {}
    }
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(runLookup, 220); });
    if ((input.value || '').trim().length >= 2) runLookup();
    const tabStatus = document.getElementById('tab-status');
    if (tabStatus) new MutationObserver(() => { if (!tabStatus.classList.contains('hidden')) runLookup(); }).observe(tabStatus, { attributes: true, attributeFilter: ['class'] });
  }

  function watchAdminDashboard() {
    const dash = document.getElementById('admin-dashboard-content');
    if (!dash) return;
    const check = () => { if (!dash.classList.contains('hidden') && getToken()) loadBootstrap(false); };
    new MutationObserver(check).observe(dash, { attributes: true, attributeFilter: ['class'] });
    check();
  }

  function renderDynoCurveSvg(rawPoints) {
    const pts = (Array.isArray(rawPoints) ? rawPoints : [])
      .filter(p => p && Number(p.rpm) > 0)
      .slice()
      .sort((a, b) => Number(a.rpm) - Number(b.rpm));
    if (pts.length < 2) return '';
    const W = 540, H = 250, padL = 48, padR = 78, padT = 22, padB = 34;
    const minRpm = Math.min(...pts.map(p => Number(p.rpm)));
    const maxRpm = Math.max(...pts.map(p => Number(p.rpm)));
    const rpmSpan = Math.max(maxRpm - minRpm, 1);

    const hpVals = [];
    const tqVals = [];
    const afrVals = [];
    pts.forEach(p => {
      if (p.hpBefore !== null && p.hpBefore !== undefined && Number.isFinite(Number(p.hpBefore))) hpVals.push(Number(p.hpBefore));
      if (p.hpAfter !== null && p.hpAfter !== undefined && Number.isFinite(Number(p.hpAfter))) hpVals.push(Number(p.hpAfter));
      if (p.torqueAfter !== null && p.torqueAfter !== undefined && Number.isFinite(Number(p.torqueAfter))) tqVals.push(Number(p.torqueAfter));
      if (p.afr !== null && p.afr !== undefined && Number.isFinite(Number(p.afr))) afrVals.push(Number(p.afr));
    });
    const maxHp = Math.max(...hpVals, 10) * 1.15;
    const maxTq = Math.max(...tqVals, 10) * 1.15;
    const minAfr = 10, maxAfr = 20;

    const xOf = (rpm) => padL + ((Number(rpm) - minRpm) / rpmSpan) * (W - padL - padR);
    const yHp = (v) => H - padB - (Math.max(0, Number(v)) / maxHp) * (H - padT - padB);
    const yTq = (v) => H - padB - (Math.max(0, Number(v)) / maxTq) * (H - padT - padB);
    const yAfr = (v) => H - padB - (Math.min(maxAfr, Math.max(minAfr, Number(v))) - minAfr) / (maxAfr - minAfr) * (H - padT - padB);

    const smoothPath = (valid, yFn) => {
      if (valid.length < 2) return '';
      const coords = valid.map(p => [xOf(p.rpm), yFn(p.__v)]);
      let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
      for (let i = 1; i < coords.length; i++) {
        const prev = coords[i - 1], cur = coords[i];
        const mx = ((prev[0] + cur[0]) / 2).toFixed(1);
        d += ` C ${mx} ${prev[1].toFixed(1)}, ${mx} ${cur[1].toFixed(1)}, ${cur[0].toFixed(1)} ${cur[1].toFixed(1)}`;
      }
      return d;
    };

    const getValid = (key) => pts
      .filter(p => p[key] !== null && p[key] !== undefined && p[key] !== '' && Number.isFinite(Number(p[key])))
      .map(p => ({ rpm: Number(p.rpm), __v: Number(p[key]) }));

    const vBefore = getValid('hpBefore');
    const vAfter = getValid('hpAfter');
    const vTq = getValid('torqueAfter');
    const vAfr = getValid('afr');

    const dBefore = smoothPath(vBefore, yHp);
    const dAfter = smoothPath(vAfter, yHp);
    const dTq = smoothPath(vTq, yTq);
    const dAfr = smoothPath(vAfr, yAfr);

    const areaAfter = vAfter.length >= 2
      ? `${dAfter} L ${xOf(vAfter[vAfter.length - 1].rpm).toFixed(1)} ${(H - padB).toFixed(1)} L ${xOf(vAfter[0].rpm).toFixed(1)} ${(H - padB).toFixed(1)} Z`
      : '';

    // Grid & triple Y-axes
    const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const y = H - padB - f * (H - padT - padB);
      const hv = maxHp * f;
      const tv = maxTq * f;
      const av = minAfr + (maxAfr - minAfr) * f;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#1e293b" stroke-width="1" />
        <text x="${padL - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#60a5fa" font-size="9.5" font-weight="bold">${hv.toFixed(hv < 20 ? 1 : 0)}</text>
        <text x="${W - padR + 7}" y="${(y + 3).toFixed(1)}" text-anchor="start" fill="#e2e8f0" font-size="9.5" font-weight="bold">${tv.toFixed(tv < 20 ? 1 : 0)}</text>
        <text x="${W - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#f59e0b" font-size="9">${av.toFixed(1)}</text>`;
    }).join('');

    const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const r = Math.round(minRpm + rpmSpan * f);
      const x = xOf(r);
      return `<text x="${x.toFixed(1)}" y="${H - 13}" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="bold">${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}k</text>`;
    }).join('');

    const peakMark = (valid, yFn, color) => {
      if (!valid.length) return '';
      const best = valid.reduce((a, b) => b.__v > a.__v ? b : a);
      const cx = xOf(best.rpm), cy = yFn(best.__v);
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="${color}" fill-opacity="0.25" />
              <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${color}" stroke="#020617" stroke-width="1.5" />`;
    };

    return `
      <div class="bg-[#020b1f] rounded-xl p-2 border border-blue-900/70 shadow-inner">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] mb-1 px-1">
          <span class="font-extrabold tracking-wider text-blue-300">LIVE RUN GRAPH</span>
          <div class="flex flex-wrap gap-2.5 font-bold">
            ${dBefore ? '<span class="text-slate-400">--- HP ก่อน</span>' : ''}
            ${dAfter ? '<span class="text-sky-400">━ POWER (HP)</span>' : ''}
            ${dTq ? '<span class="text-slate-100">━ TORQUE (Nm)</span>' : ''}
            ${dAfr ? '<span class="text-amber-400">━ AFR</span>' : ''}
          </div>
        </div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-56 sm:h-64">
          <defs>
            <linearGradient id="jktHpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.45" />
              <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          <rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="#04102a" stroke="#1d4ed8" stroke-opacity="0.4" />
          ${gridTicks}
          ${xTicks}
          <text x="12" y="${H / 2}" transform="rotate(-90 12 ${H / 2})" text-anchor="middle" fill="#38bdf8" font-size="9.5" font-weight="bold">POWER (HP)</text>
          <text x="${W - 34}" y="${H / 2}" transform="rotate(90 ${W - 34} ${H / 2})" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="bold">TORQUE (Nm)</text>
          <text x="${W / 2}" y="${H - 1}" text-anchor="middle" fill="#64748b" font-size="9">ENGINE RPM (×1,000)</text>
          ${areaAfter ? `<path d="${areaAfter}" fill="url(#jktHpGrad)" />` : ''}
          ${dBefore ? `<path d="${dBefore}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" />` : ''}
          ${dTq ? `<path d="${dTq}" fill="none" stroke="#e2e8f0" stroke-width="2.6" stroke-linecap="round" />` : ''}
          ${dAfr ? `<path d="${dAfr}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" />` : ''}
          ${dAfter ? `<path d="${dAfter}" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round" />` : ''}
          ${peakMark(vAfter, yHp, '#38bdf8')}
          ${peakMark(vTq, yTq, '#f8fafc')}
        </svg>
      </div>`;
  }

  function buildEstimatedCurveFromSummary(it) {
    const maxRpm = Math.max(4000, Number(it.maxRpm) || 10500);
    const startRpm = Math.max(2500, Math.round(maxRpm * 0.30 / 100) * 100);
    const hp1 = Number(it.hpBefore) || 0;
    const hp2 = Number(it.hpAfter) || 0;
    const tq2 = Number(it.torqueAfter) || 0;
    const afrVal = Number(String(it.afr || '').replace(/[^\d.]/g, ''));
    const peakHpRpm = Number(it.peakHpRpm) || Math.round(maxRpm * 0.86);
    const peakTqRpm = Number(it.peakTorqueRpm) || Math.round(maxRpm * 0.72);
    if (hp1 <= 0 && hp2 <= 0 && tq2 <= 0) return [];

    const pts = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const rpm = Math.round(startRpm + (maxRpm - startRpm) * f);
      // Smooth realistic bell-like shape peaking around peakHpRpm / peakTqRpm
      const shapeHp = Math.exp(-Math.pow((rpm - peakHpRpm) / (maxRpm * 0.42), 2));
      const shapeTq = Math.exp(-Math.pow((rpm - peakTqRpm) / (maxRpm * 0.48), 2));
      const endDrop = f > 0.9 ? (1 - (f - 0.9) * 1.1) : 1;
      pts.push({
        rpm,
        hpBefore: hp1 > 0 ? Number((hp1 * Math.max(0.18, shapeHp * endDrop)).toFixed(2)) : null,
        hpAfter: hp2 > 0 ? Number((hp2 * Math.max(0.20, shapeHp * endDrop)).toFixed(2)) : null,
        torqueAfter: tq2 > 0 ? Number((tq2 * Math.max(0.32, shapeTq)).toFixed(2)) : null,
        afr: Number.isFinite(afrVal) && afrVal >= 10 && afrVal <= 20 ? Number((afrVal + (0.4 - 0.7 * f)).toFixed(2)) : null
      });
    }
    return pts;
  }

  function openDynoGraphModal(it) {
    if (!it) return;
    let m = document.getElementById('jkt-dyno-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'jkt-dyno-modal';
      m.className = 'fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 hidden';
      m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); });
      document.body.appendChild(m);
    }
    const hp1 = Number(it.hpBefore);
    const hp2 = Number(it.hpAfter);
    const hasHp = Number.isFinite(hp1) && Number.isFinite(hp2) && (hp1 > 0 || hp2 > 0);
    const hpGain = (hp1 > 0 && hp2 > 0) ? Number((hp2 - hp1).toFixed(1)) : null;
    const hpPct = (hpGain !== null && hp1 > 0) ? Math.round((hpGain / hp1) * 100) : null;
    const maxVal = Math.max(hp1 || 0, hp2 || 0, 1);
    const h1 = Math.round(((hp1 || 0) / maxVal) * 100);
    const h2 = Math.round(((hp2 || 0) / maxVal) * 100);

    const chartSvg = hasHp ? `
      <div class="bg-slate-900 rounded-xl p-3 border border-slate-700">
        <div class="flex items-center justify-between text-[11px] text-slate-300 mb-2">
          <span class="font-bold">กราฟเปรียบเทียบแรงม้า (สรุปก่อน–หลังจูน)</span>
          ${hpGain !== null ? `<span class="px-2 py-0.5 rounded-full bg-orange-500 text-white font-extrabold">${hpGain >= 0 ? '+' : ''}${hpGain} HP${hpPct !== null ? ` (${hpPct >= 0 ? '+' : ''}${hpPct}%)` : ''}</span>` : ''}
        </div>
        <svg viewBox="0 0 320 140" class="w-full h-36">
          <line x1="25" y1="115" x2="295" y2="115" stroke="#475569" stroke-width="1.5" />
          <line x1="25" y1="65" x2="295" y2="65" stroke="#334155" stroke-dasharray="4 4" stroke-width="1" />
          <line x1="25" y1="15" x2="295" y2="15" stroke="#334155" stroke-dasharray="4 4" stroke-width="1" />
          <rect x="65" y="${115 - h1}" width="65" height="${h1}" rx="6" fill="#64748b" />
          <text x="97.5" y="${108 - h1}" text-anchor="middle" fill="#cbd5e1" font-size="13" font-weight="bold">${hp1 || 0} HP</text>
          <text x="97.5" y="133" text-anchor="middle" fill="#94a3b8" font-size="12" font-weight="bold">ก่อนจูน</text>
          <rect x="190" y="${115 - h2}" width="65" height="${h2}" rx="6" fill="#f97316" />
          <text x="222.5" y="${108 - h2}" text-anchor="middle" fill="#fdba74" font-size="14" font-weight="bold">${hp2 || 0} HP</text>
          <text x="222.5" y="133" text-anchor="middle" fill="#fb923c" font-size="12" font-weight="bold">หลังจูน</text>
        </svg>
      </div>` : '';

    const hasCurve = Array.isArray(it.curvePoints) && it.curvePoints.length >= 2;
    const estCurve = !hasCurve && it.type !== 'car_engine' ? buildEstimatedCurveFromSummary(it) : [];
    const activeCurve = hasCurve ? it.curvePoints : estCurve;
    const graphImgHtml = activeCurve.length >= 2 ? `
      <div class="space-y-2">
        ${!hasCurve ? `<div class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-bold text-center">กราฟจำลองจากค่า Peak ที่บันทึกไว้ (กรอกตัวเลขรายรอบ RPM ในหน้าแอดมินเพื่อแสดงเส้นกราฟจริง)</div>` : ''}
        ${renderDynoCurveSvg(activeCurve)}
        ${hasCurve ? `<div class="overflow-x-auto rounded-lg border border-blue-900">
          <table class="w-full text-[11px] border-collapse">
            <thead><tr class="bg-[#04102a] text-white"><th class="p-1.5 text-left">RPM</th><th class="p-1.5 text-right">HP ก่อน</th><th class="p-1.5 text-right text-sky-400">HP หลัง</th><th class="p-1.5 text-right text-slate-200">Torque</th><th class="p-1.5 text-right text-amber-400">AFR</th></tr></thead>
            <tbody class="divide-y divide-slate-800 bg-[#020817] text-slate-200">
              ${it.curvePoints.map(pt => `<tr><td class="p-1.5 font-bold">${pt.rpm}</td><td class="p-1.5 text-right text-slate-400">${pt.hpBefore ?? '-'}</td><td class="p-1.5 text-right font-extrabold text-sky-400">${pt.hpAfter ?? '-'}</td><td class="p-1.5 text-right text-slate-200">${pt.torqueAfter ?? '-'}</td><td class="p-1.5 text-right text-amber-400">${pt.afr ?? '-'}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>` : ''}
      </div>` : '';

    const carHtml = it.type === 'car_engine' ? `
      <div class="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
        ${[1,2,3,4,5,6].map(n => `<div class="p-2 rounded-lg bg-slate-100 border border-slate-200"><div class="text-[10px] text-slate-500">สูบ ${n}</div><div class="font-extrabold text-slate-900">${it['cyl'+n] ?? '-'} PSI</div></div>`).join('')}
      </div>` : `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
        <div class="p-2 rounded-lg bg-slate-100 border border-slate-200"><div class="text-[10px] text-slate-500">HP ก่อน → หลัง</div><div class="font-extrabold text-orange-600">${it.hpBefore ?? '-'} → ${it.hpAfter ?? '-'}</div></div>
        <div class="p-2 rounded-lg bg-slate-100 border border-slate-200"><div class="text-[10px] text-slate-500">Torque หลัง</div><div class="font-extrabold text-slate-900">${it.torqueAfter ?? '-'}</div></div>
        <div class="p-2 rounded-lg bg-slate-100 border border-slate-200"><div class="text-[10px] text-slate-500">AFR</div><div class="font-extrabold text-slate-900">${esc(it.afr || '-')}</div></div>
        <div class="p-2 rounded-lg bg-slate-100 border border-slate-200"><div class="text-[10px] text-slate-500">Max RPM</div><div class="font-extrabold text-slate-900">${it.maxRpm ?? '-'}</div></div>
      </div>`;

    const telemetryHeader = it.type !== 'car_engine' ? `
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center">
        <div class="bg-[#04102a] border border-blue-700/70 rounded-lg p-2">
          <div class="text-[9px] font-bold text-blue-300">ENGINE RPM</div>
          <div class="text-sm sm:text-base font-extrabold text-white">${it.maxRpm ? Number(it.maxRpm).toLocaleString() : '-'} <span class="text-[9px] text-blue-400">rpm</span></div>
        </div>
        <div class="bg-[#04102a] border border-blue-700/70 rounded-lg p-2">
          <div class="text-[9px] font-bold text-blue-300">SPEED</div>
          <div class="text-sm sm:text-base font-extrabold text-white">${it.peakSpeed ?? '-'} <span class="text-[9px] text-blue-400">km/h</span></div>
        </div>
        <div class="bg-[#04102a] border border-sky-500 rounded-lg p-2 shadow-inner">
          <div class="text-[9px] font-bold text-sky-300">HP</div>
          <div class="text-sm sm:text-base font-extrabold text-sky-300">${it.hpAfter ?? '-'} <span class="text-[9px]">hp</span></div>
        </div>
        <div class="bg-[#04102a] border border-blue-700/70 rounded-lg p-2">
          <div class="text-[9px] font-bold text-slate-300">TORQUE</div>
          <div class="text-sm sm:text-base font-extrabold text-white">${it.torqueAfter ?? '-'} <span class="text-[9px] text-slate-400">Nm</span></div>
        </div>
        <div class="col-span-2 sm:col-span-1 bg-[#04102a] border border-amber-500/70 rounded-lg p-2">
          <div class="text-[9px] font-bold text-amber-400">AFR (λ)</div>
          <div class="text-sm sm:text-base font-extrabold text-amber-300">${esc(it.afr || '—')}</div>
        </div>
      </div>
      <div class="bg-[#030b1c] border border-blue-900 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-200">
        <span class="font-extrabold text-sky-400">FINAL RESULT ///</span>
        <span>PEAK HP <strong class="text-white">${it.hpAfter ?? '-'}</strong>${it.peakHpRpm ? ` @ ${Number(it.peakHpRpm).toLocaleString()} rpm` : ''}</span>
        <span>PEAK TORQUE <strong class="text-white">${it.torqueAfter ?? '-'}</strong>${it.peakTorqueRpm ? ` @ ${Number(it.peakTorqueRpm).toLocaleString()} rpm` : ''}</span>
        <span>MAX RPM <strong class="text-white">${it.maxRpm ? Number(it.maxRpm).toLocaleString() : '-'}</strong></span>
        ${it.runTime ? `<span>RUN TIME <strong class="text-white">${esc(it.runTime)}</strong></span>` : ''}
      </div>` : '';

    m.innerHTML = `
      <div class="bg-[#020817] text-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-blue-800/80">
        <div class="bg-gradient-to-r from-[#020b1f] via-[#07193d] to-[#020b1f] px-4 py-3 border-b-2 border-orange-500 flex items-center justify-between gap-2 sticky top-0 z-10">
          <div>
            <p class="text-[10px] font-bold tracking-wider text-orange-400">JKT DYNO • CUSTOMER DISPLAY // DYNO TELEMETRY</p>
            <h3 class="text-sm sm:text-base font-extrabold text-white">${esc(it.model || '-')}${it.plate ? ` • ${esc(it.plate)}` : ''}</h3>
          </div>
          <button type="button" id="jkt-dyno-modal-close" class="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold">ปิด</button>
        </div>
        <div class="p-3 sm:p-4 space-y-2.5 text-xs">
          ${telemetryHeader}
          ${graphImgHtml}
          ${activeCurve.length >= 2 ? '' : chartSvg}
          ${it.type === 'car_engine' ? carHtml : ''}
          <div class="bg-[#04102a] border border-blue-900 rounded-xl p-2.5 text-slate-300 space-y-0.5 text-[11px]">
            ${it.ecuFile ? `<p><strong class="text-white">ไฟล์จูน/ECU:</strong> ${esc(it.ecuFile)}</p>` : ''}
            <p><strong class="text-white">วันที่บันทึก:</strong> ${esc(it.date || '-')}</p>
            ${it.notes ? `<p><strong class="text-white">หมายเหตุ/สเปก:</strong> ${esc(it.notes)}</p>` : ''}
          </div>
        </div>
      </div>`;
    m.querySelector('#jkt-dyno-modal-close')?.addEventListener('click', () => m.classList.add('hidden'));
    m.classList.remove('hidden');
  }

  async function mountPublicShowcase() {
    const tabBooking = document.getElementById('tab-booking');
    if (!tabBooking || document.getElementById('jkt-dyno-showcase')) return;
    try {
      const res = await fetch('/api/workshop/public-showcase');
      if (!res.ok) return;
      const d = await res.json();
      const items = Array.isArray(d.items) ? d.items : [];
      if (!items.length) return;
      const box = document.createElement('div');
      box.id = 'jkt-dyno-showcase';
      box.className = 'mt-5 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm';
      box.innerHTML = `
        <div class="bg-slate-900 text-white px-4 py-3 border-b-2 border-orange-500 flex items-center justify-between">
          <div>
            <p class="text-[11px] font-bold text-orange-400">ผลงานจริงจากห้องไดโน่</p>
            <h3 class="text-sm sm:text-base font-extrabold">ผลจูน & แรงม้าก่อน–หลังล่าสุด</h3>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 text-[10px] font-bold">${items.length} ผลงาน</span>
        </div>
        <div class="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          ${items.slice(0, 6).map((it, idx) => `
            <button type="button" data-sc-idx="${idx}" class="text-left w-full p-3 rounded-xl border border-slate-200 hover:border-orange-400 bg-slate-50 hover:bg-orange-50/40 space-y-1 transition">
              <div class="flex items-center justify-between gap-2">
                <strong class="text-slate-900 truncate">${esc(it.model)}</strong>
                ${it.hpGain !== null ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">+${it.hpGain} HP${it.hpPct !== null ? ` (+${it.hpPct}%)` : ''}</span>` : ''}
              </div>
              ${it.type === 'car_engine'
                ? `<p class="text-slate-600 text-[11px]">งานเครื่องยนต์ / วัดกำลังอัด</p>`
                : `<p class="text-slate-700 font-bold">HP: ${it.hpBefore ?? '-'} → <span class="text-orange-600">${it.hpAfter ?? '-'}</span> ${it.torqueAfter ? `| Tq: ${it.torqueAfter}` : ''}</p>
                   <p class="text-[10px] text-slate-500">${it.afr ? `AFR ${esc(it.afr)} • ` : ''}${it.ecuFile ? `ECU ${esc(it.ecuFile)} • ` : ''}${esc(it.date || '')}</p>`}
              ${it.notes ? `<p class="text-[10px] text-slate-500 truncate">${esc(it.notes)}</p>` : ''}
              <p class="text-[10px] font-extrabold text-orange-600 pt-0.5">${it.hasGraph ? '📊 กดดูเส้นกราฟจริง →' : '📊 กดดูกราฟเทียบแรงม้า →'}</p>
            </button>`).join('')}
        </div>`;
      box.querySelectorAll('[data-sc-idx]').forEach(btn => btn.addEventListener('click', () => {
        const it = items[Number(btn.getAttribute('data-sc-idx'))];
        if (it) openDynoGraphModal(it);
      }));
      tabBooking.appendChild(box);
    } catch {}
  }

  function mountInlineLoyaltyCard() {
    const input = document.getElementById('status-search-input');
    const tabStatus = document.getElementById('tab-status');
    if (!input || !tabStatus || document.getElementById('jkt-loyalty-card')) return;
    const box = document.createElement('div');
    box.id = 'jkt-loyalty-card';
    box.className = 'hidden mt-3 rounded-2xl border border-orange-200 bg-gradient-to-r from-slate-900 to-slate-800 text-white p-4 text-xs shadow';
    input.parentElement?.parentElement?.appendChild(box);
    let t = null;
    const run = async () => {
      const digits = (input.value || '').replace(/\D/g, '');
      if (digits.length < 6) { box.classList.add('hidden'); return; }
      try {
        const res = await fetch(`/api/workshop/public-loyalty?phone=${encodeURIComponent(digits)}`);
        if (!res.ok) return;
        const d = await res.json();
        if (!d.found) { box.classList.add('hidden'); return; }
        const dots = Array.from({ length: d.target || 5 }, (_, idx) => {
          const filled = idx < d.stamps || d.rewardsAvailable > 0;
          return `<span class="w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-xs ${filled ? 'bg-orange-500 text-white' : 'bg-white/15 text-slate-300'}">${filled ? '✓' : idx + 1}</span>`;
        }).join('');
        box.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <p class="text-[10px] text-orange-400 font-bold">การ์ดสะสมแต้มลูกค้าประจำ</p>
              <p class="font-extrabold text-sm">มาใช้บริการแล้ว ${d.totalVisits} ครั้ง${d.lastModel ? ` (${esc(d.lastModel)})` : ''}</p>
            </div>
            ${d.rewardsAvailable > 0 ? `<span class="px-2.5 py-1 rounded-full bg-orange-500 text-white font-extrabold text-[11px]">🎁 มีสิทธิ์แลก ${d.rewardsAvailable} ครั้ง!</span>` : `<span class="text-[11px] text-slate-300">อีก ${5 - d.stamps} ครั้งรับสิทธิ์พิเศษ</span>`}
          </div>
          <div class="flex items-center gap-2">${dots}</div>`;
        box.classList.remove('hidden');
      } catch {}
    };
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 300); });
  }

  function handleDeepLinkJob() {
    try {
      const p = new URLSearchParams(window.location.search);
      const jid = p.get('job');
      if (jid && getToken()) {
        ws.activeSubTab = 'board';
        setTimeout(() => loadBootstrap(true), 200);
      }
    } catch {}
  }

  function mountInlineDynoCard() {
    const input = document.getElementById('status-search-input');
    const tabStatus = document.getElementById('tab-status');
    if (!input || !tabStatus || document.getElementById('jkt-my-dyno-card')) return;
    const box = document.createElement('div');
    box.id = 'jkt-my-dyno-card';
    box.className = 'hidden mt-3 space-y-2';
    input.parentElement?.parentElement?.appendChild(box);
    let t = null;
    const run = async () => {
      const q = (input.value || '').trim();
      if (q.length < 2) { box.classList.add('hidden'); return; }
      try {
        const res = await fetch(`/api/workshop/public-dyno?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const d = await res.json();
        const items = Array.isArray(d.items) ? d.items : [];
        if (!items.length) { box.classList.add('hidden'); return; }
        box.innerHTML = `
          <div class="rounded-2xl border border-orange-300 bg-white overflow-hidden shadow-sm">
            <div class="bg-slate-900 text-white px-3.5 py-2 border-b-2 border-orange-500 text-xs font-extrabold flex justify-between items-center">
              <span>📈 ผลจูน & เส้นกราฟแรงม้าของรถคุณ (${items.length})</span>
              <span class="text-[10px] text-orange-400">กดเพื่อเปิดดูกราฟเต็ม</span>
            </div>
            <div class="p-2.5 space-y-2 text-xs">
              ${items.map((it, idx) => `
                <div class="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div class="font-extrabold text-slate-900">${esc(it.model)}${it.plate ? ` • ${esc(it.plate)}` : ''}</div>
                    <div class="text-[11px] text-slate-700 font-semibold">
                      ${it.type === 'car_engine' ? 'ผลวัดกำลังอัดเครื่องยนต์' : `HP: ${it.hpBefore ?? '-'} → <span class="text-orange-600 font-extrabold">${it.hpAfter ?? '-'}</span>${it.hpGain !== null ? ` (+${it.hpGain} HP)` : ''}`} • ${esc(it.date || '')}
                    </div>
                  </div>
                  <button type="button" data-my-dyno-idx="${idx}" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-orange-400 font-extrabold text-[11px]">
                    ${it.hasGraph ? 'ดูเส้นกราฟจริง' : 'ดูกราฟ & ผลจูน'}
                  </button>
                </div>`).join('')}
            </div>
          </div>`;
        box.querySelectorAll('[data-my-dyno-idx]').forEach(btn => btn.addEventListener('click', () => {
          const it = items[Number(btn.getAttribute('data-my-dyno-idx'))];
          if (it) openDynoGraphModal(it);
        }));
        box.classList.remove('hidden');
      } catch {}
    };
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 280); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { mountInlineCustomerTracker(); mountInlineLoyaltyCard(); mountInlineDynoCard(); mountPublicShowcase(); watchAdminDashboard(); handleDeepLinkJob(); });
  } else {
    mountInlineCustomerTracker();
    mountInlineLoyaltyCard();
    mountInlineDynoCard();
    mountPublicShowcase();
    watchAdminDashboard();
    handleDeepLinkJob();
  }
})();
