/* Workshop ERP Module - อู่บังเจมส์ รีแมพ & เซอร์วิส */
(function () {
  const TOKEN_KEY = 'moto_remap_admin_token_v1';
  const API_BASE = '/api/workshop';

  const ws = {
    initialized: false,
    loaded: false,
    loading: false,
    activeSubTab: 'board', // board | quick | alerts | inventory | customers | mechanics | projects | logs | finance
    today: new Date().toISOString().slice(0, 10),
    customers: [],
    inventory: [],
    mechanics: [],
    jobs: [],
    projects: [],
    logs: [],
    expenses: [],
    closings: [],
    pnl: null,
    pnlYear: String(new Date().getFullYear()),
    bookings: [],
    selectedBookingId: '',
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
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      console.log('[Workshop]', msg);
    }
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
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  async function loadBootstrap(force = false) {
    if (!getToken()) return;
    if (ws.loading) return;
    if (ws.loaded && !force) return;
    ws.loading = true;
    try {
      const d = await api('/bootstrap');
      ws.today = d.today || ws.today;
      ws.customers = d.customers || [];
      ws.inventory = d.inventory || [];
      ws.mechanics = d.mechanics || [];
      ws.jobs = d.jobs || [];
      ws.projects = d.projects || [];
      ws.logs = d.logs || [];
      ws.expenses = d.expenses || [];
      ws.closings = d.closings || [];
      ws.shop = d.shop || null;
      ws.pnlYear = ws.today.slice(0, 4);
      if (!ws.shop || ws.shop.isMaster) {
        try {
          const bRes = await fetch('/api/bookings', {
          headers: { 'Authorization': `Bearer ${getToken()}` }
        });
        if (bRes.ok) {
          const bData = await bRes.json();
          ws.bookings = Array.isArray(bData.bookings) ? bData.bookings : [];
          }
        } catch (e) {
          ws.bookings = [];
        }
      } else {
        ws.bookings = [];
      }
      ws.loaded = true;
      await loadPnl(ws.pnlYear);
      render();
    } catch (err) {
      console.warn('Workshop bootstrap error:', err.message);
    } finally {
      ws.loading = false;
    }
  }

  async function loadPnl(year) {
    try {
      ws.pnlYear = String(year);
      ws.pnl = await api(`/pnl?year=${encodeURIComponent(ws.pnlYear)}`);
    } catch (err) {
      ws.pnl = null;
    }
  }

  function getUrgency(job) {
    if (!job || ['done', 'delivered', 'cancelled'].includes(job.status)) return 'normal';
    const d = String(job.dueDate || '');
    if (!d) return 'normal';
    if (d < ws.today) return 'overdue';
    if (d === ws.today) return 'due_today';
    return 'normal';
  }

  function statusLabel(s) {
    return {
      waiting: 'รอคิว',
      in_progress: 'กำลังทำ',
      waiting_parts: 'รออะไหล่',
      done: 'เสร็จแล้ว',
      delivered: 'ส่งมอบแล้ว',
      cancelled: 'ยกเลิก'
    }[s] || s;
  }

  function catLabel(c) {
    return { part: 'อะไหล่', accessory: 'ของแต่ง', fluid: 'ของเหลว/น้ำมัน', labor: 'ค่าแรง' }[c] || c;
  }

  function daysBetween(fromYmd, toYmd) {
    const a = new Date(`${fromYmd}T00:00:00Z`).getTime();
    const b = new Date(`${toYmd}T00:00:00Z`).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  function computeAlerts() {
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
    return { debtors, lowStock, serviceDue, taxPrb, total: debtors.length + lowStock.length + serviceDue.length + taxPrb.length };
  }

  function getTrackUrl(jobId) {
    const slug = (ws.shop && ws.shop.slug && ws.shop.slug !== 'bangjames') ? `shop=${encodeURIComponent(ws.shop.slug)}&` : '';
    return `${window.location.origin}/track.html?${slug}q=${encodeURIComponent(jobId)}`;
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

    return [
      { title: '1. ยืนยันรับรถ / เปิดใบงาน', text: `สวัสดีครับคุณ${name} 🏍️ อู่บังเจมส์ รีแมพ & เซอร์วิส ได้รับรถ ${model} ทะเบียน ${plate} เรียบร้อยแล้ว (ใบงาน ${job.id})\nรายการ: ${job.symptom || 'ตรวจเช็ค/ซ่อมบำรุง'}\nยอดประเมิน: ฿${total}\nกำหนดรับรถ: ${due}\nเช็กสถานะรถได้ที่: ${getTrackUrl(job.id)}\nสอบถามเพิ่มเติมโทร 099-790-4459 ครับ` },
      { title: '2. แจ้งความคืบหน้า / กำลังทำ', text: `อัปเดตงานครับคุณ${name} 🔧 รถ ${model} (${plate}) ใบงาน ${job.id} ช่างกำลังดำเนินการอยู่ในขั้นตอน "${statusLabel(job.status)}" ครับ เช็กสถานะล่าสุดได้ที่: ${getTrackUrl(job.id)}\nหากมีความคืบหน้าจะรีบแจ้งทันทีครับ` },
      { title: '3. แจ้งรถเสร็จพร้อมรับ & ยอดชำระ', text: `แจ้งรถเสร็จแล้วครับคุณ${name} ✅ รถ ${model} (${plate}) ใบงาน ${job.id} พร้อมรับรถแล้วครับ\nยอดชำระสุทธิ: ฿${total}${Number(job.debtAmount) > 0 ? ` (คงค้าง ฿${debt})` : ' (ชำระครบแล้ว)'}\nร้านเปิด 13:00–22:00 น. โทร 099-790-4459 ขอบคุณครับ` },
      { title: '4. แจ้งเตือนยอดค้างชำระ', text: `สวัสดีครับคุณ${name} ขออนุญาตแจ้งยอดค้างชำระใบงาน ${job.id} (${model} ${plate}) จำนวน ฿${debt} ครับ สะดวกชำระผ่านเงินสดหรือโอนบัญชีร้านได้เลยครับ ขอบคุณมากครับ` },
      { title: '5. แจ้งเตือนครบกำหนดเช็คระยะ', text: `สวัสดีครับคุณ${name} 🔔 รถ ${model} ทะเบียน ${plate} ใกล้/ครบกำหนดเช็คระยะ (${nextKm} กม.) แล้วครับ แวะมาเช็คถ่ายน้ำมันเครื่องและชุดขับได้ที่อู่บังเจมส์นะครับ จองคิวผ่าน QR หรือโทร 099-790-4459 ครับ` },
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
      root.className = 'bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4';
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

    m.querySelector('#ws-doc-type-tabs').innerHTML = types.map(t =>
      `<button type="button" data-ws-doc-switch="${t.id}" class="px-2.5 py-1 rounded-lg text-xs font-bold ${t.id === active.id ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700'}">${t.title}</button>`
    ).join('');
    m.querySelectorAll('[data-ws-doc-switch]').forEach(btn => {
      btn.addEventListener('click', () => openDocumentModal(job, btn.getAttribute('data-ws-doc-switch')));
    });

    const itemsRows = (job.items || []).map((it, idx) => `
      <tr class="border-b border-slate-200">
        <td class="py-1.5 pr-2 text-center">${idx + 1}</td>
        <td class="py-1.5 pr-2">${esc(it.name)} <span class="text-xs text-slate-500">(${catLabel(it.category)})</span></td>
        <td class="py-1.5 px-2 text-center">${it.qty}</td>
        <td class="py-1.5 px-2 text-right">${fmt(it.sellPrice)}</td>
        <td class="py-1.5 pl-2 text-right font-semibold">${fmt(it.lineTotal)}</td>
      </tr>`).join('');

    m.querySelector('#ws-doc-print-area').innerHTML = `
      <div class="space-y-4 p-1">
        <div class="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
          <div>
            <h2 class="text-lg font-extrabold text-slate-900">อู่บังเจมส์ รีแมพ &amp; เซอร์วิส (JKT Dyno)</h2>
            <p class="text-xs text-slate-600">กะทู้ จ.ภูเก็ต • โทร 099-790-4459 • LINE: yasssss.</p>
          </div>
          <div class="text-right">
            <p class="text-base font-extrabold text-orange-600">${active.title}</p>
            <p class="text-xs font-semibold text-slate-700">เลขที่: ${active.code}-${esc(job.id)}</p>
            <p class="text-xs text-slate-500">วันที่: ${esc(ws.today)}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div>
            <p><strong>ลูกค้า:</strong> ${esc(job.customerName || '-')}</p>
            <p><strong>โทร:</strong> ${esc(job.phone || '-')}</p>
            <p><strong>ช่างผู้รับผิดชอบ:</strong> ${esc(job.mechanicName || '-')}</p>
          </div>
          <div>
            <p><strong>ทะเบียน:</strong> ${esc(job.plate || '-')}</p>
            <p><strong>รถ/รุ่น:</strong> ${esc(job.brandModel || '-')} (${job.vehicleType === 'car' ? 'รถยนต์' : 'มอเตอร์ไซค์'})</p>
            <p><strong>นัดรับ:</strong> ${esc(job.dueDate || '-')} ${esc(job.dueTime || '')} น.</p>
          </div>
        </div>
        ${active.id === 'intake' ? `<div class="p-3 rounded-xl border border-slate-200 text-xs"><strong>อาการ / งานที่รับแจ้ง:</strong> ${esc(job.symptom || '-')}<br><strong>เลขไมล์เข้า:</strong> ${job.mileage ? fmt(job.mileage) + ' กม.' : '-'}<br><strong>หมายเหตุสภาพรถ:</strong> ${esc(job.notes || '-')}</div>` : ''}
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-slate-900 text-white">
              <th class="py-2 px-2 w-10">#</th>
              <th class="py-2 px-2 text-left">รายการ</th>
              <th class="py-2 px-2 w-16">จำนวน</th>
              <th class="py-2 px-2 w-24 text-right">ราคา/หน่วย</th>
              <th class="py-2 px-2 w-24 text-right">รวม (฿)</th>
            </tr>
          </thead>
          <tbody>${itemsRows || '<tr><td colspan="5" class="py-3 text-center text-slate-500">ไม่มีรายการ</td></tr>'}</tbody>
        </table>
        <div class="flex justify-end">
          <div class="w-64 text-xs space-y-1">
            <div class="flex justify-between"><span>รวมเป็นเงิน:</span><span>฿${fmt(job.subtotal)}</span></div>
            <div class="flex justify-between"><span>ส่วนลด:</span><span>-฿${fmt(job.discount)}</span></div>
            ${job.vatEnabled ? `<div class="flex justify-between"><span>VAT 7%:</span><span>฿${fmt(job.vatAmount)}</span></div>` : ''}
            <div class="flex justify-between text-sm font-extrabold border-t border-slate-900 pt-1"><span>ยอดสุทธิ:</span><span>฿${fmt(job.grandTotal)}</span></div>
            <div class="flex justify-between text-emerald-700 font-semibold"><span>ชำระแล้ว:</span><span>฿${fmt(job.paidAmount)}</span></div>
            ${Number(job.debtAmount) > 0 ? `<div class="flex justify-between text-rose-600 font-bold"><span>คงค้างชำระ:</span><span>฿${fmt(job.debtAmount)}</span></div>` : ''}
          </div>
        </div>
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
    m.querySelector('#ws-chat-list').innerHTML = msgs.map((item, idx) => `
      <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-slate-800">${esc(item.title)}</span>
          <button type="button" data-ws-copy-msg="${idx}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">คัดลอก</button>
        </div>
        <pre class="text-xs text-slate-700 whitespace-pre-wrap font-sans">${esc(item.text)}</pre>
      </div>`).join('');
    m.querySelectorAll('[data-ws-copy-msg]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const msg = msgs[Number(btn.getAttribute('data-ws-copy-msg'))].text;
        try {
          await navigator.clipboard.writeText(msg);
          toast('คัดลอกข้อความเรียบร้อย นำไปวางในแชตได้เลย');
        } catch {
          toast('คัดลอกไม่สำเร็จ กรุณาคลุมข้อความแล้วคัดลอกเอง');
        }
      });
    });
    m.classList.remove('hidden');
  }

  function renderTabs(alertsCount) {
    const tabs = [
      { id: 'board', label: 'กระดานงาน' },
      { id: 'quick', label: '+ ข้อมูลรถลูกค้า' },
      { id: 'alerts', label: `แจ้งเตือน (${alertsCount})` },
      { id: 'inventory', label: 'อะไหล่/สต็อก' },
      { id: 'customers', label: 'รถ/ลูกค้า' },
      { id: 'mechanics', label: 'ช่าง/ค่าคอม' },
      { id: 'projects', label: 'โปรเจกต์แต่ง' },
      { id: 'logs', label: 'ไดโน่/กำลังอัด' },
      { id: 'finance', label: 'ปิดยอด & งบ 12 ด.' }
    ];
    return `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 class="text-base font-extrabold text-slate-900">ระบบบริหารอู่ครบวงจร (Workshop ERP)</h3>
          <p class="text-xs text-slate-500">ใบงาน • สต็อก • ค่าคอมช่าง • เอกสาร 5 แบบ • ไดโน่/กำลังอัด • งบกำไรขาดทุน 12 เดือน</p>
        </div>
        <button type="button" id="ws-refresh-btn" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">รีเฟรชข้อมูล</button>
      </div>
      <div class="flex gap-1.5 overflow-x-auto pb-1">
        ${tabs.map(t => `<button type="button" data-ws-tab="${t.id}" class="ws-tab-btn px-3 py-2 rounded-xl text-xs font-bold ${ws.activeSubTab === t.id ? 'active' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">${t.label}</button>`).join('')}
      </div>`;
  }

  function renderBoard() {
    const overdue = ws.jobs.filter(j => getUrgency(j) === 'overdue').length;
    const dueToday = ws.jobs.filter(j => getUrgency(j) === 'due_today').length;
    const debtSum = ws.jobs.filter(j => j.status !== 'cancelled').reduce((s, j) => s + (Number(j.debtAmount) || 0), 0);

    const qrList = (Array.isArray(ws.bookings) ? ws.bookings : []).filter(b => b.status !== 'cancelled').slice().reverse();
    const importHtml = qrList.length ? `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs">
        <span class="font-bold text-slate-700">ดึงคิว QR เป็นใบงาน:</span>
        <select id="ws-import-booking-select" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white">
          ${qrList.map(b => `<option value="${esc(b.id)}">${esc(b.id)} • ${esc(b.customerName)} (${esc(b.plate || b.submodel)})</option>`).join('')}
        </select>
        <button type="button" id="ws-import-booking-btn" class="px-2.5 py-1 rounded-lg bg-orange-600 text-white font-bold">นำเข้าเป็นใบงาน</button>
      </div>` : '';

    const cards = ws.jobs.slice().reverse().map(j => {
      const urg = getUrgency(j);
      const cls = urg === 'overdue' ? 'ws-card-overdue' : (urg === 'due_today' ? 'ws-card-due-today' : 'border-slate-200 bg-white');
      const badge = urg === 'overdue'
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ws-badge-overdue">เลยนัด</span>'
        : urg === 'due_today'
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ws-badge-due-today">นัดรับวันนี้</span>'
          : '';
      return `
        <div class="p-3 rounded-xl border ${cls} space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-extrabold text-slate-900">${esc(j.id)}</span>
              ${badge}
              <span class="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">${statusLabel(j.status)}</span>
              <span class="text-slate-600 font-semibold">${esc(j.plate || '-')} • ${esc(j.brandModel || '-')}</span>
            </div>
            <div class="font-extrabold text-orange-600">฿${fmt(j.grandTotal)} ${Number(j.debtAmount) > 0 ? `<span class="text-rose-600">(ค้าง ฿${fmt(j.debtAmount)})</span>` : ''}</div>
          </div>
          <div class="text-slate-700">ลูกค้า: <strong>${esc(j.customerName || '-')}</strong> (${esc(j.phone || '-')}) • นัดรับ: <strong>${esc(j.dueDate || '-')} ${esc(j.dueTime || '')} น.</strong> • ช่าง: ${esc(j.mechanicName || '-')} (คอม ฿${fmt(j.commissionAmount)})</div>
          ${j.symptom ? `<div class="text-slate-600">งาน/อาการ: ${esc(j.symptom)}</div>` : ''}
          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/70">
            <select data-ws-job-status="${esc(j.id)}" class="px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold">
              ${['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered', 'cancelled'].map(st => `<option value="${st}" ${j.status === st ? 'selected' : ''}>${statusLabel(st)}</option>`).join('')}
            </select>
            <button type="button" data-ws-edit-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold">แก้ไข/เพิ่มอะไหล่</button>
            <button type="button" data-ws-doc-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold">ออกเอกสาร 5 แบบ</button>
            <button type="button" data-ws-chat-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">แชตลูกค้า 6 แบบ</button>
            <button type="button" data-ws-track-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 font-bold">ลิงก์ให้ลูกค้าเช็ก</button>
            <button type="button" data-ws-del-job="${esc(j.id)}" class="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold ml-auto">ลบ</button>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div class="p-3 rounded-xl bg-red-50 border border-red-200"><p class="text-red-700 font-bold">เลยนัด (แดง)</p><p class="text-xl font-extrabold text-red-700">${overdue}</p></div>
        <div class="p-3 rounded-xl bg-amber-50 border border-amber-200"><p class="text-amber-700 font-bold">นัดรับวันนี้ (เหลือง)</p><p class="text-xl font-extrabold text-amber-700">${dueToday}</p></div>
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><p class="text-slate-600 font-bold">ใบงานทั้งหมด</p><p class="text-xl font-extrabold text-slate-900">${ws.jobs.length}</p></div>
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200"><p class="text-rose-700 font-bold">ยอดลูกหนี้ค้าง</p><p class="text-xl font-extrabold text-rose-700">฿${fmt(debtSum)}</p></div>
      </div>
      ${importHtml}
      <div class="space-y-2.5">${cards || '<p class="text-center py-8 text-xs text-slate-500">ยังไม่มีใบงาน กด "+ เปิดใบงาน" หรือนำเข้าจากคิว QR ได้เลยครับ</p>'}</div>`;
  }

  function renderQuickJobForm() {
    const editing = ws.editingJobId ? ws.jobs.find(j => j.id === ws.editingJobId) : null;
    const plateOptions = ws.customers.map(c => `<option value="${esc(c.plate)}">${esc(c.customerName)} (${esc(c.brandModel)})</option>`).join('');
    const qrBookingOptions = (Array.isArray(ws.bookings) ? ws.bookings : [])
      .filter(b => b.status !== 'cancelled')
      .slice().reverse()
      .map(b => `<option value="${esc(b.id)}" ${ws.selectedBookingId === b.id ? 'selected' : ''}>${esc(b.id)} • ${esc(b.customerName || '-')} (${esc(b.plate || b.submodel || '-')}) — ${esc(b.date || '')} ${esc(b.time || '')} น.</option>`)
      .join('');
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
      <form id="ws-job-form" class="space-y-3 text-xs">
        <div class="flex items-center justify-between">
          <h4 class="font-extrabold text-sm text-slate-900">${editing ? `แก้ไขรายการข้อมูลรถลูกค้า (${esc(editing.id)})` : 'รายการข้อมูลรถลูกค้า'}</h4>
          ${editing ? `<button type="button" id="ws-cancel-edit-job" class="px-2.5 py-1 rounded-lg bg-slate-200 font-bold">ยกเลิกแก้ไข</button>` : ''}
        </div>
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
        <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-orange-50/60 p-3 rounded-xl border border-orange-200">
          <div class="col-span-2 sm:col-span-1">
            <label class="font-bold text-slate-700">ทะเบียน *</label>
            <input id="ws-j-plate" list="ws-plates-datalist" value="${esc(editing?.plate || '')}" required placeholder="เช่น 2กท 4512" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold" />
            <datalist id="ws-plates-datalist">${plateOptions}</datalist>
          </div>
          <div class="col-span-2 sm:col-span-1">
            <label class="font-bold text-slate-700">ชื่อลูกค้า *</label>
            <input id="ws-j-name" value="${esc(editing?.customerName || '')}" required placeholder="ชื่อลูกค้า" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="col-span-2 sm:col-span-1">
            <label class="font-bold text-slate-700">เบอร์โทร</label>
            <input id="ws-j-phone" value="${esc(editing?.phone || '')}" placeholder="08x-xxx-xxxx" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="col-span-1">
            <label class="font-bold text-slate-700">ประเภท</label>
            <select id="ws-j-vtype" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
              <option value="motorcycle" ${editing?.vehicleType !== 'car' ? 'selected' : ''}>มอเตอร์ไซค์</option>
              <option value="car" ${editing?.vehicleType === 'car' ? 'selected' : ''}>รถยนต์</option>
            </select>
          </div>
          <div class="col-span-1">
            <label class="font-bold text-slate-700">รุ่นรถ</label>
            <input id="ws-j-model" value="${esc(editing?.brandModel || '')}" placeholder="เช่น PCX 160" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="col-span-2 sm:col-span-1">
            <label class="font-bold text-slate-700">นัดรับรถ</label>
            <input id="ws-j-due" type="date" value="${esc(editing?.dueDate || ws.today)}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="ws-j-symptom" value="${esc(editing?.symptom || '')}" placeholder="อาการ / งานที่สั่งทำ" class="px-2.5 py-2 rounded-lg border border-slate-300" />
          <select id="ws-j-mechanic" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white">${mechOptions}</select>
          <select id="ws-j-status" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
            ${['waiting', 'in_progress', 'waiting_parts', 'done', 'delivered'].map(st => `<option value="${st}" ${(editing?.status || 'waiting') === st ? 'selected' : ''}>สถานะ: ${statusLabel(st)}</option>`).join('')}
          </select>
        </div>
        <div class="p-3 rounded-xl border border-slate-200 space-y-2">
          <p class="font-bold text-slate-800">เพิ่มอะไหล่ / ของแต่ง / ค่าแรง (ตัดสต็อกให้อัตโนมัติ)</p>
          <div class="flex flex-wrap gap-2">
            <select id="ws-pick-inv" class="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${invOptions}</select>
            <button type="button" id="ws-add-inv-item" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold">+ เพิ่มจากสต็อก</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
            <input id="ws-custom-name" placeholder="หรือพิมพ์รายการเอง" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300" />
            <select id="ws-custom-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
              <option value="part">อะไหล่</option><option value="accessory">ของแต่ง</option><option value="fluid">ของเหลว</option><option value="labor">ค่าแรง</option>
            </select>
            <input id="ws-custom-price" type="number" min="0" placeholder="ราคาขาย" class="px-2 py-1.5 rounded-lg border border-slate-300" />
            <button type="button" id="ws-add-custom-item" class="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white font-bold">+ เพิ่มเอง</button>
          </div>
          <div class="space-y-1.5 pt-2">${itemRows || '<p class="text-slate-400 text-center py-2">ยังไม่มีรายการอะไหล่/ค่าแรง</p>'}</div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 items-end">
          <div><label class="font-semibold">ส่วนลด (฿)</label><input id="ws-j-discount" type="number" min="0" value="${editing?.discount || 0}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
          <div><label class="font-semibold">ชำระแล้ว (฿)</label><input id="ws-j-paid" type="number" min="0" value="${editing?.paidAmount || 0}" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
          <div><label class="font-semibold">วิธีชำระ</label><select id="ws-j-pay" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="cash" ${editing?.paymentMethod === 'cash' ? 'selected' : ''}>เงินสด</option><option value="transfer" ${editing?.paymentMethod === 'transfer' ? 'selected' : ''}>โอนเงิน</option><option value="partial" ${editing?.paymentMethod === 'partial' ? 'selected' : ''}>มัดจำ/บางส่วน</option><option value="credit" ${editing?.paymentMethod === 'credit' ? 'selected' : ''}>ค้างชำระ</option></select></div>
          <label class="flex items-center gap-1.5 font-bold pb-2"><input id="ws-j-vat" type="checkbox" ${editing?.vatEnabled ? 'checked' : ''} /> คิด VAT 7%</label>
          <div class="text-right font-extrabold text-sm text-orange-600 pb-1">รวมรายการ: ฿${fmt(subtotal)}</div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold">เลขไมล์ปัจจุบัน</label><input id="ws-j-mileage" type="number" min="0" value="${editing?.mileage ?? ''}" placeholder="เช่น 15400" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300" /></div>
          <div><label class="font-semibold">เลขไมล์เช็คระยะถัดไป</label><input id="ws-j-nextkm" type="number" min="0" value="${editing?.nextServiceMileage ?? ''}" placeholder="เช่น 18400" class="w-full mt-0.5 px-2 py-1.5 rounded-lg border border-slate-300" /></div>
        </div>
        <button type="submit" class="w-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2.5 rounded-xl text-sm shadow-sm">${editing ? 'บันทึกการแก้ไขใบงาน' : 'เปิดใบงาน & ตัดสต็อกอัตโนมัติ'}</button>
      </form>`;
  }

  function renderAlerts() {
    const a = computeAlerts();
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div class="p-3 rounded-xl border border-rose-200 bg-rose-50 space-y-1.5">
          <h4 class="font-extrabold text-rose-800">1. ลูกหนี้ / ค้างชำระ (${a.debtors.length})</h4>
          ${a.debtors.map(j => `<div class="bg-white p-2 rounded-lg border border-rose-100 flex justify-between"><span><strong>${esc(j.id)}</strong> ${esc(j.customerName)} (${esc(j.plate)})</span><span class="font-bold text-rose-600">ค้าง ฿${fmt(j.debtAmount)}</span></div>`).join('') || '<p class="text-slate-500">ไม่มีลูกหนี้ค้างชำระ</p>'}
        </div>
        <div class="p-3 rounded-xl border border-amber-200 bg-amber-50 space-y-1.5">
          <h4 class="font-extrabold text-amber-800">2. อะไหล่ต้องสั่งซื้อ (${a.lowStock.length})</h4>
          ${a.lowStock.map(i => `<div class="bg-white p-2 rounded-lg border border-amber-100 flex justify-between"><span>${esc(i.name)}</span><span class="font-bold text-amber-700">เหลือ ${i.stock} / จุดสั่ง ${i.minStock} ${esc(i.unit)}</span></div>`).join('') || '<p class="text-slate-500">สต็อกเพียงพอทุกรายการ</p>'}
        </div>
        <div class="p-3 rounded-xl border border-sky-200 bg-sky-50 space-y-1.5">
          <h4 class="font-extrabold text-sky-800">3. รถครบกำหนดเช็คระยะ (${a.serviceDue.length})</h4>
          ${a.serviceDue.map(c => `<div class="bg-white p-2 rounded-lg border border-sky-100 flex justify-between"><span><strong>${esc(c.plate)}</strong> ${esc(c.customerName)}</span><span class="font-bold text-sky-700">${fmt(c.currentMileage)} / ${fmt(c.nextServiceMileage)} กม.</span></div>`).join('') || '<p class="text-slate-500">ยังไม่มีรถครบระยะ</p>'}
        </div>
        <div class="p-3 rounded-xl border border-purple-200 bg-purple-50 space-y-1.5">
          <h4 class="font-extrabold text-purple-800">4. ภาษี / พ.ร.บ. ใกล้หมดภายใน 30 วัน (${a.taxPrb.length})</h4>
          ${a.taxPrb.map(x => `<div class="bg-white p-2 rounded-lg border border-purple-100 flex justify-between"><span><strong>${esc(x.plate)}</strong> ${esc(x.alertType)} (${esc(x.expiryDate)})</span><span class="font-bold ${x.daysLeft < 0 ? 'text-red-600' : 'text-purple-700'}">${x.daysLeft < 0 ? `หมดแล้ว ${Math.abs(x.daysLeft)} วัน` : `อีก ${x.daysLeft} วัน`}</span></div>`).join('') || '<p class="text-slate-500">ไม่มีรถใกล้หมดภาษี/พ.ร.บ.</p>'}
        </div>
      </div>`;
  }

  function renderInventory() {
    return `
      <form id="ws-inv-form" class="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <input id="ws-i-name" required placeholder="ชื่ออะไหล่/ของแต่ง/ค่าแรง *" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <select id="ws-i-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="part">อะไหล่</option><option value="accessory">ของแต่ง</option><option value="fluid">ของเหลว</option><option value="labor">ค่าแรง</option></select>
        <input id="ws-i-cost" type="number" min="0" placeholder="ทุน (฿)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-i-sell" type="number" min="0" placeholder="ขาย (฿)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-i-stock" type="number" min="0" placeholder="คงเหลือ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <button type="submit" class="px-2 py-1.5 rounded-lg bg-slate-900 text-white font-bold">+ เพิ่ม/บันทึก</button>
      </form>
      <div class="overflow-x-auto text-xs">
        <table class="w-full border-collapse">
          <thead><tr class="bg-slate-100 text-slate-700"><th class="p-2 text-left">รายการ</th><th class="p-2">หมวด</th><th class="p-2 text-right">ทุน</th><th class="p-2 text-right">ขาย</th><th class="p-2 text-center">คงเหลือ</th><th class="p-2">จัดการ</th></tr></thead>
          <tbody class="divide-y divide-slate-100">
            ${ws.inventory.map(i => `
              <tr class="${i.category !== 'labor' && i.stock <= i.minStock ? 'bg-amber-50' : ''}">
                <td class="p-2 font-semibold">${esc(i.name)}</td>
                <td class="p-2 text-center">${catLabel(i.category)}</td>
                <td class="p-2 text-right">฿${fmt(i.costPrice)}</td>
                <td class="p-2 text-right font-bold">฿${fmt(i.sellPrice)}</td>
                <td class="p-2 text-center font-bold">${i.category === 'labor' ? '∞' : `${i.stock} ${esc(i.unit)}`}</td>
                <td class="p-2 text-center"><button type="button" data-ws-del-inv="${esc(i.id)}" class="text-red-600 font-bold">ลบ</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderCustomers() {
    return `
      <form id="ws-cust-form" class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <input id="ws-c-plate" required placeholder="ทะเบียนรถ *" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold" />
        <input id="ws-c-name" placeholder="ชื่อลูกค้า" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-phone" placeholder="เบอร์โทร" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-model" placeholder="รุ่นรถ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-km" type="number" min="0" placeholder="เลขไมล์ล่าสุด" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-nextkm" type="number" min="0" placeholder="เช็คระยะถัดไป (กม.)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-tax" type="date" title="วันหมดอายุภาษี" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-c-prb" type="date" title="วันหมดอายุ พ.ร.บ." class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <button type="submit" class="col-span-2 sm:col-span-4 py-2 rounded-lg bg-slate-900 text-white font-bold">บันทึกข้อมูลรถ / ลูกค้า (ใช้ดึงอัตโนมัติในหน้าเปิดใบงาน)</button>
      </form>
      <div class="space-y-1.5 text-xs">
        ${ws.customers.map(c => `
          <div class="p-2.5 rounded-xl border border-slate-200 flex flex-wrap justify-between gap-2 items-center">
            <div><strong>${esc(c.plate)}</strong> • ${esc(c.brandModel)} — ${esc(c.customerName)} (${esc(c.phone)}) | ไมล์ ${fmt(c.currentMileage)} / นัด ${fmt(c.nextServiceMileage)} | ภาษี: ${esc(c.taxExpiry || '-')} | พ.ร.บ.: ${esc(c.prbExpiry || '-')}</div>
            <button type="button" data-ws-del-cust="${esc(c.id)}" class="text-red-600 font-bold">ลบ</button>
          </div>`).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีข้อมูลลูกค้า</p>'}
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
      <form id="ws-mech-form" class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <input id="ws-m-name" required placeholder="ชื่อช่าง *" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-m-role" placeholder="ตำแหน่ง" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-m-rate" type="number" min="0" max="100" step="0.5" placeholder="% ค่าคอม" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <select id="ws-m-base" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="labor">คิดจากค่าแรง</option><option value="total">คิดจากยอดรวม</option></select>
        <button type="submit" class="px-2 py-1.5 rounded-lg bg-slate-900 text-white font-bold">+ เพิ่มช่าง</button>
      </form>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        ${summary.map(m => `
          <div class="p-3 rounded-xl border border-slate-200 bg-white flex justify-between items-center">
            <div>
              <p class="font-extrabold text-slate-900">${esc(m.name)} <span class="text-slate-500 font-normal">(${esc(m.role)})</span></p>
              <p class="text-slate-600">อัตราคอม: <strong>${m.commissionRate}%</strong> (${m.commissionBase === 'total' ? 'ยอดรวม' : 'ค่าแรง'}) • เดือน ${month}: <strong>${m.jobCount} งาน</strong></p>
              <p class="text-emerald-700 font-extrabold text-sm">ค่าคอมสะสมเดือนนี้: ฿${fmt(m.totalComm)}</p>
            </div>
            <button type="button" data-ws-del-mech="${esc(m.id)}" class="text-red-600 font-bold">ลบ</button>
          </div>`).join('')}
      </div>`;
  }

  function renderProjects() {
    return `
      <form id="ws-prj-form" class="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <input id="ws-p-title" required placeholder="ชื่อโปรเจกต์แต่ง *" class="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-p-plate" placeholder="ทะเบียน" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-p-budget" type="number" min="0" placeholder="งบประมาณ" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-p-spent" type="number" min="0" placeholder="ใช้ไปแล้ว" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-p-prog" type="number" min="0" max="100" placeholder="% คืบหน้า" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <input id="ws-p-notes" placeholder="รายละเอียด/สเปก" class="col-span-2 sm:col-span-5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        <button type="submit" class="px-2 py-1.5 rounded-lg bg-slate-900 text-white font-bold">+ บันทึกโปรเจกต์</button>
      </form>
      <div class="space-y-2 text-xs">
        ${ws.projects.map(p => {
          const pct = Math.max(0, Math.min(100, Number(p.progress) || 0));
          return `
            <div class="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div class="flex justify-between items-center">
                <strong class="text-sm text-slate-900">${esc(p.title)} (${esc(p.plate || '-')})</strong>
                <button type="button" data-ws-del-prj="${esc(p.id)}" class="text-red-600 font-bold">ลบ</button>
              </div>
              <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden"><div class="h-full bg-orange-600" style="width:${pct}%"></div></div>
              <div class="flex justify-between text-slate-600"><span>ความคืบหน้า: <strong>${pct}%</strong></span><span>งบใช้ไป: <strong class="${p.spent > p.budget && p.budget > 0 ? 'text-red-600' : 'text-emerald-700'}">฿${fmt(p.spent)}</strong> / ฿${fmt(p.budget)}</span></div>
              ${p.notes ? `<p class="text-slate-500">${esc(p.notes)}</p>` : ''}
            </div>`;
        }).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีโปรเจกต์แต่งรถ</p>'}
      </div>`;
  }

  function renderLogs() {
    return `
      <form id="ws-log-form" class="space-y-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select id="ws-l-type" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold">
            <option value="moto_dyno">มอเตอร์ไซค์: ผลจูน / ไดโน่</option>
            <option value="car_engine">รถยนต์: งานเครื่อง / วัดกำลังอัด</option>
          </select>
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
        </div>
        <div class="hidden grid grid-cols-3 sm:grid-cols-6 gap-2" id="ws-l-car-fields">
          <input id="ws-l-c1" type="number" placeholder="สูบ1 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-l-c2" type="number" placeholder="สูบ2 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-l-c3" type="number" placeholder="สูบ3 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-l-c4" type="number" placeholder="สูบ4 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-l-c5" type="number" placeholder="สูบ5 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <input id="ws-l-c6" type="number" placeholder="สูบ6 (PSI)" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
        </div>
        <div class="flex gap-2">
          <input id="ws-l-notes" placeholder="สเปก / ของแต่ง / หมายเหตุเพิ่มเติม" class="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <button type="submit" class="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold">บันทึกผล</button>
        </div>
      </form>
      <div class="space-y-2 text-xs">
        ${ws.logs.slice().reverse().map(l => `
          <div class="p-3 rounded-xl border border-slate-200 bg-white flex flex-wrap justify-between gap-2">
            <div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${l.type === 'car_engine' ? 'bg-indigo-100 text-indigo-800' : 'bg-orange-100 text-orange-800'}">${l.type === 'car_engine' ? 'รถยนต์/วัดกำลังอัด' : 'มอเตอร์ไซค์/ไดโน่'}</span>
              <strong class="ml-1">${esc(l.model)} (${esc(l.plate || '-')})</strong> • ${esc(l.date)}
              ${l.type === 'car_engine'
                ? `<p class="text-slate-700 mt-1">กำลังอัด (PSI): สูบ1=<strong>${l.cyl1 ?? '-'}</strong> สูบ2=<strong>${l.cyl2 ?? '-'}</strong> สูบ3=<strong>${l.cyl3 ?? '-'}</strong> สูบ4=<strong>${l.cyl4 ?? '-'}</strong> ${l.cyl5 ? `สูบ5=${l.cyl5}` : ''} ${l.cyl6 ? `สูบ6=${l.cyl6}` : ''}</p>`
                : `<p class="text-slate-700 mt-1">ECU: <strong>${esc(l.ecuFile || '-')}</strong> | HP: ${l.hpBefore ?? '-'} → <strong class="text-emerald-700">${l.hpAfter ?? '-'}</strong> | Torque: <strong>${l.torqueAfter ?? '-'}</strong> | AFR: <strong>${esc(l.afr || '-')}</strong> | RPM: <strong>${l.maxRpm ?? '-'}</strong></p>`}
              ${l.notes ? `<p class="text-slate-500">${esc(l.notes)}</p>` : ''}
            </div>
            <button type="button" data-ws-del-log="${esc(l.id)}" class="text-red-600 font-bold">ลบ</button>
          </div>`).join('') || '<p class="text-slate-500 text-center py-4">ยังไม่มีบันทึกผลจูน/วัดกำลังอัด</p>'}
      </div>`;
  }

  function renderFinance() {
    const months = (ws.pnl && ws.pnl.months) || [];
    const totalRev = months.reduce((s, m) => s + m.revenue, 0);
    const totalNet = months.reduce((s, m) => s + m.netProfit, 0);
    const maxRev = Math.max(1, ...months.map(m => m.revenue));

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <form id="ws-closing-form" class="p-3 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2">
          <h4 class="font-extrabold text-emerald-900">ปิดยอดรายวัน (Z-Report)</h4>
          <div class="grid grid-cols-2 gap-2">
            <input id="ws-cl-date" type="date" value="${esc(ws.today)}" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-cl-cash" type="number" min="0" placeholder="นับเงินสดจริงในลิ้นชัก" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <input id="ws-cl-note" placeholder="หมายเหตุปิดยอด" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          <button type="submit" class="w-full py-2 rounded-lg bg-emerald-600 text-white font-bold">กดปิดยอดประจำวัน</button>
          ${ws.closings[0] ? `<p class="text-emerald-800">ล่าสุด (${esc(ws.closings[0].date)}): รับรวม <strong>฿${fmt(ws.closings[0].totalRevenue)}</strong> | สุทธิ <strong>฿${fmt(ws.closings[0].netProfit)}</strong></p>` : ''}
        </form>
        <form id="ws-exp-form" class="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
          <h4 class="font-extrabold text-slate-900">บันทึกค่าใช้จ่ายร้าน (หักในงบกำไรขาดทุน)</h4>
          <div class="grid grid-cols-2 gap-2">
            <input id="ws-e-date" type="date" value="${esc(ws.today)}" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <select id="ws-e-cat" class="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"><option value="rent">ค่าเช่า</option><option value="utility">ค่าน้ำ/ไฟ</option><option value="salary">เงินเดือน</option><option value="tool">เครื่องมือ</option><option value="marketing">การตลาด</option><option value="other">อื่นๆ</option></select>
          </div>
          <div class="flex gap-2">
            <input id="ws-e-desc" placeholder="รายละเอียด" class="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
            <input id="ws-e-amt" type="number" min="1" required placeholder="จำนวนเงิน" class="w-28 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
          </div>
          <button type="submit" class="w-full py-2 rounded-lg bg-slate-900 text-white font-bold">+ บันทึกค่าใช้จ่าย</button>
        </form>
      </div>
      <div class="space-y-2 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="font-extrabold text-sm text-slate-900">งบกำไรขาดทุน 12 เดือน (ปี ${esc(ws.pnlYear)}) • รายรับรวม ฿${fmt(totalRev)} • กำไรสุทธิ ฿${fmt(totalNet)}</h4>
          <div class="flex gap-1.5">
            <input id="ws-pnl-year" type="number" min="2020" max="2035" value="${esc(ws.pnlYear)}" class="w-20 px-2 py-1 rounded-lg border border-slate-300 font-bold" />
            <button type="button" id="ws-pnl-load" class="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">ดูปีนี้</button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse">
            <thead><tr class="bg-slate-900 text-white"><th class="p-2 text-left">เดือน</th><th class="p-2 text-right">รายรับ (QR+ใบงาน)</th><th class="p-2 text-right">ต้นทุนอะไหล่</th><th class="p-2 text-right">ค่าคอมช่าง</th><th class="p-2 text-right">ค่าใช้จ่าย</th><th class="p-2 text-right">กำไรสุทธิ</th></tr></thead>
            <tbody class="divide-y divide-slate-100">
              ${months.map(m => `
                <tr>
                  <td class="p-2 font-bold">${esc(m.month)}<div class="w-20 h-1.5 bg-slate-200 rounded mt-0.5"><div class="h-full bg-orange-500 rounded" style="width:${Math.round((m.revenue / maxRev) * 100)}%"></div></div></td>
                  <td class="p-2 text-right font-semibold">฿${fmt(m.revenue)}</td>
                  <td class="p-2 text-right text-slate-600">฿${fmt(m.partsCost)}</td>
                  <td class="p-2 text-right text-slate-600">฿${fmt(m.commission)}</td>
                  <td class="p-2 text-right text-slate-600">฿${fmt(m.operatingExpense)}</td>
                  <td class="p-2 text-right font-extrabold ${m.netProfit < 0 ? 'text-red-600' : 'text-emerald-700'}">฿${fmt(m.netProfit)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function render() {
    const root = ensureRootAndModals();
    if (!root) return;
    const alerts = computeAlerts();
    let body = '';
    switch (ws.activeSubTab) {
      case 'board': body = renderBoard(); break;
      case 'quick': body = renderQuickJobForm(); break;
      case 'alerts': body = renderAlerts(); break;
      case 'inventory': body = renderInventory(); break;
      case 'customers': body = renderCustomers(); break;
      case 'mechanics': body = renderMechanics(); break;
      case 'projects': body = renderProjects(); break;
      case 'logs': body = renderLogs(); break;
      case 'finance': body = renderFinance(); break;
    }
    root.innerHTML = renderTabs(alerts.total) + `<div class="pt-1">${body}</div>`;
    bindEvents(root);
  }

  function bindEvents(root) {
    root.querySelector('#ws-refresh-btn')?.addEventListener('click', () => loadBootstrap(true));
    root.querySelectorAll('[data-ws-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        ws.activeSubTab = btn.getAttribute('data-ws-tab');
        if (ws.activeSubTab !== 'quick') ws.editingJobId = null;
        render();
      });
    });

    // Import QR booking to job
    root.querySelector('#ws-import-booking-btn')?.addEventListener('click', async () => {
      const sel = root.querySelector('#ws-import-booking-select');
      if (!sel || !sel.value) return;
      try {
        const d = await api('/jobs/import-booking', { method: 'POST', body: JSON.stringify({ bookingId: sel.value }) });
        ws.jobs = d.jobs || ws.jobs;
        ws.customers = d.customers || ws.customers;
        toast(d.alreadyImported ? 'คิวนี้ถูกนำเข้าแล้ว' : `สร้างใบงาน ${d.job.id} จากคิว QR เรียบร้อย`);
        render();
      } catch (err) { toast(err.message); }
    });

    // Board actions
    root.querySelectorAll('[data-ws-job-status]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-ws-job-status');
        try {
          const d = await api(`/jobs/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
          ws.jobs = d.jobs; ws.inventory = d.inventory; ws.customers = d.customers;
          await loadPnl(ws.pnlYear);
          toast(`อัปเดตสถานะใบงาน ${id} เรียบร้อย`);
          render();
        } catch (err) { toast(err.message); }
      });
    });
    root.querySelectorAll('[data-ws-edit-job]').forEach(btn => {
      btn.addEventListener('click', () => {
        const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-edit-job'));
        if (!job) return;
        ws.editingJobId = job.id;
        ws.jobItemsDraft = (job.items || []).map(it => ({ ...it }));
        ws.activeSubTab = 'quick';
        render();
      });
    });
    root.querySelectorAll('[data-ws-doc-job]').forEach(btn => {
      btn.addEventListener('click', () => {
        const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-doc-job'));
        if (job) openDocumentModal(job, 'receipt');
      });
    });
    root.querySelectorAll('[data-ws-track-job]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ws-track-job');
        const url = getTrackUrl(id);
        try {
          await navigator.clipboard.writeText(url);
          toast(`คัดลอกลิงก์เช็กสถานะใบงาน ${id} แล้ว ส่งให้ลูกค้าได้เลย`);
        } catch {
          toast(`ลิงก์: ${url}`);
        }
      });
    });
    root.querySelectorAll('[data-ws-chat-job]').forEach(btn => {
      btn.addEventListener('click', () => {
        const job = ws.jobs.find(j => j.id === btn.getAttribute('data-ws-chat-job'));
        if (job) openChatModal(job);
      });
    });
    root.querySelectorAll('[data-ws-del-job]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ws-del-job');
        if (!confirm(`ลบใบงาน ${id} และคืนสต็อกอะไหล่อัตโนมัติใช่ไหม?`)) return;
        try {
          const d = await api(`/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
          ws.jobs = d.jobs; ws.inventory = d.inventory;
          toast(`ลบใบงาน ${id} และคืนสต็อกแล้ว`);
          render();
        } catch (err) { toast(err.message); }
      });
    });

    // Quick Job Form: auto-fill by license plate
    const plateIn = root.querySelector('#ws-j-plate');
    if (plateIn) {
      const autofill = () => {
        const v = plateIn.value.trim().toUpperCase();
        const found = ws.customers.find(c => (c.plate || '').trim().toUpperCase() === v);
        if (found) {
          root.querySelector('#ws-j-name').value = found.customerName || '';
          root.querySelector('#ws-j-phone').value = found.phone || '';
          root.querySelector('#ws-j-model').value = found.brandModel || '';
          root.querySelector('#ws-j-vtype').value = found.vehicleType || 'motorcycle';
          if (found.currentMileage) root.querySelector('#ws-j-mileage').value = found.currentMileage;
          if (found.nextServiceMileage) root.querySelector('#ws-j-nextkm').value = found.nextServiceMileage;
          toast(`ดึงข้อมูลลูกค้า ${found.customerName} อัตโนมัติแล้ว`);
        }
      };
      plateIn.addEventListener('change', autofill);
    }
    root.querySelector('#ws-quick-apply-booking')?.addEventListener('click', () => {
      const sel = root.querySelector('#ws-quick-booking-pick');
      const bookingId = sel ? sel.value : '';
      if (!bookingId) return toast('กรุณาเลือกคิวจองก่อนครับ');
      const bk = (ws.bookings || []).find(b => b.id === bookingId);
      if (!bk) return toast('ไม่พบข้อมูลคิวที่เลือก');
      ws.selectedBookingId = bk.id;
      const items = (bk.serviceNames || []).map((name, idx) => ({
        inventoryId: '',
        name,
        category: 'labor',
        qty: 1,
        costPrice: 0,
        sellPrice: idx === 0 ? Math.max(0, Number(bk.totalPrice) || 0) : 0
      }));
      if (items.length === 0 && (Number(bk.totalPrice) || 0) > 0) {
        items.push({ inventoryId: '', name: 'ค่าบริการตามคิวจอง', category: 'labor', qty: 1, costPrice: 0, sellPrice: Number(bk.totalPrice) || 0 });
      }
      if ((Number(bk.extraFee) || 0) > 0) {
        items.push({ inventoryId: '', name: bk.extraNote || 'ค่าใช้จ่ายเพิ่มเติม', category: 'part', qty: 1, costPrice: 0, sellPrice: Number(bk.extraFee) || 0 });
      }
      ws.jobItemsDraft = items;
      render();
      const setVal = (id, v) => { const el = root.querySelector(id); if (el) el.value = v ?? ''; };
      setVal('#ws-j-source-booking', bk.id);
      setVal('#ws-j-plate', bk.plate || '');
      setVal('#ws-j-name', bk.customerName || '');
      setVal('#ws-j-phone', bk.customerPhone || '');
      setVal('#ws-j-vtype', 'motorcycle');
      setVal('#ws-j-model', bk.submodel || bk.modelName || '');
      setVal('#ws-j-due', bk.date || ws.today);
      setVal('#ws-j-symptom', (bk.serviceNames || []).join(', ') + (bk.note ? ` (${bk.note})` : ''));
      if (bk.mileage) setVal('#ws-j-mileage', bk.mileage);
      if (bk.nextServiceMileage) setVal('#ws-j-nextkm', bk.nextServiceMileage);
      toast(`ดึงข้อมูลจากคิว ${bk.id} (${bk.customerName || '-'}) เรียบร้อยแล้ว`);
    });
    root.querySelector('#ws-cancel-edit-job')?.addEventListener('click', () => {
      ws.editingJobId = null; ws.selectedBookingId = ''; ws.jobItemsDraft = []; ws.activeSubTab = 'board'; render();
    });
    root.querySelector('#ws-add-inv-item')?.addEventListener('click', () => {
      const id = root.querySelector('#ws-pick-inv')?.value;
      const row = ws.inventory.find(i => i.id === id);
      if (!row) return;
      ws.jobItemsDraft.push({ inventoryId: row.id, name: row.name, category: row.category, qty: 1, costPrice: row.costPrice, sellPrice: row.sellPrice });
      render();
    });
    root.querySelector('#ws-add-custom-item')?.addEventListener('click', () => {
      const name = root.querySelector('#ws-custom-name')?.value.trim();
      const cat = root.querySelector('#ws-custom-cat')?.value || 'part';
      const price = Math.max(0, Number(root.querySelector('#ws-custom-price')?.value) || 0);
      if (!name) return toast('กรุณากรอกชื่อรายการ');
      ws.jobItemsDraft.push({ inventoryId: '', name, category: cat, qty: 1, costPrice: 0, sellPrice: price });
      render();
    });
    root.querySelectorAll('[data-ws-item-qty]').forEach(inp => {
      inp.addEventListener('change', () => {
        ws.jobItemsDraft[Number(inp.getAttribute('data-ws-item-qty'))].qty = Math.max(0.1, Number(inp.value) || 1);
        render();
      });
    });
    root.querySelectorAll('[data-ws-item-price]').forEach(inp => {
      inp.addEventListener('change', () => {
        ws.jobItemsDraft[Number(inp.getAttribute('data-ws-item-price'))].sellPrice = Math.max(0, Number(inp.value) || 0);
        render();
      });
    });
    root.querySelectorAll('[data-ws-item-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        ws.jobItemsDraft.splice(Number(btn.getAttribute('data-ws-item-del')), 1);
        render();
      });
    });
    root.querySelector('#ws-job-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        sourceBookingId: root.querySelector('#ws-j-source-booking')?.value || '',
        plate: root.querySelector('#ws-j-plate').value,
        customerName: root.querySelector('#ws-j-name').value,
        phone: root.querySelector('#ws-j-phone').value,
        vehicleType: root.querySelector('#ws-j-vtype').value,
        brandModel: root.querySelector('#ws-j-model').value,
        dueDate: root.querySelector('#ws-j-due').value,
        symptom: root.querySelector('#ws-j-symptom').value,
        mechanicId: root.querySelector('#ws-j-mechanic').value,
        status: root.querySelector('#ws-j-status').value,
        discount: Number(root.querySelector('#ws-j-discount').value) || 0,
        paidAmount: Number(root.querySelector('#ws-j-paid').value) || 0,
        paymentMethod: root.querySelector('#ws-j-pay').value,
        vatEnabled: root.querySelector('#ws-j-vat').checked,
        mileage: root.querySelector('#ws-j-mileage').value,
        nextServiceMileage: root.querySelector('#ws-j-nextkm').value,
        items: ws.jobItemsDraft
      };
      try {
        const d = ws.editingJobId
          ? await api(`/jobs/${encodeURIComponent(ws.editingJobId)}`, { method: 'PATCH', body: JSON.stringify(payload) })
          : await api('/jobs', { method: 'POST', body: JSON.stringify(payload) });
        ws.jobs = d.jobs; ws.inventory = d.inventory; ws.customers = d.customers;
        ws.editingJobId = null; ws.selectedBookingId = ''; ws.jobItemsDraft = []; ws.activeSubTab = 'board';
        await loadPnl(ws.pnlYear);
        toast(`บันทึกใบงาน ${d.job.id} และตัดสต็อกเรียบร้อย`);
        render();
      } catch (err) { toast(err.message); }
    });

    // Inventory
    root.querySelector('#ws-inv-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/inventory', {
          method: 'POST',
          body: JSON.stringify({
            name: root.querySelector('#ws-i-name').value,
            category: root.querySelector('#ws-i-cat').value,
            costPrice: root.querySelector('#ws-i-cost').value,
            sellPrice: root.querySelector('#ws-i-sell').value,
            stock: root.querySelector('#ws-i-stock').value
          })
        });
        ws.inventory = d.inventory;
        toast('บันทึกรายการสต็อกเรียบร้อย');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-inv]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const d = await api(`/inventory/${encodeURIComponent(btn.getAttribute('data-ws-del-inv'))}`, { method: 'DELETE' });
        ws.inventory = d.inventory; toast('ลบรายการสต็อกแล้ว'); render();
      } catch (err) { toast(err.message); }
    }));

    // Customers
    root.querySelector('#ws-cust-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/customers', {
          method: 'POST',
          body: JSON.stringify({
            plate: root.querySelector('#ws-c-plate').value,
            customerName: root.querySelector('#ws-c-name').value,
            phone: root.querySelector('#ws-c-phone').value,
            brandModel: root.querySelector('#ws-c-model').value,
            currentMileage: root.querySelector('#ws-c-km').value,
            nextServiceMileage: root.querySelector('#ws-c-nextkm').value,
            taxExpiry: root.querySelector('#ws-c-tax').value,
            prbExpiry: root.querySelector('#ws-c-prb').value
          })
        });
        ws.customers = d.customers;
        toast('บันทึกข้อมูลรถ/ลูกค้าแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-cust]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const d = await api(`/customers/${encodeURIComponent(btn.getAttribute('data-ws-del-cust'))}`, { method: 'DELETE' });
        ws.customers = d.customers; toast('ลบข้อมูลลูกค้าแล้ว'); render();
      } catch (err) { toast(err.message); }
    }));

    // Mechanics
    root.querySelector('#ws-mech-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/mechanics', {
          method: 'POST',
          body: JSON.stringify({
            name: root.querySelector('#ws-m-name').value,
            role: root.querySelector('#ws-m-role').value,
            commissionRate: root.querySelector('#ws-m-rate').value,
            commissionBase: root.querySelector('#ws-m-base').value
          })
        });
        ws.mechanics = d.mechanics;
        toast('บันทึกข้อมูลช่างแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-mech]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const d = await api(`/mechanics/${encodeURIComponent(btn.getAttribute('data-ws-del-mech'))}`, { method: 'DELETE' });
        ws.mechanics = d.mechanics; toast('ลบข้อมูลช่างแล้ว'); render();
      } catch (err) { toast(err.message); }
    }));

    // Projects
    root.querySelector('#ws-prj-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/projects', {
          method: 'POST',
          body: JSON.stringify({
            title: root.querySelector('#ws-p-title').value,
            plate: root.querySelector('#ws-p-plate').value,
            budget: root.querySelector('#ws-p-budget').value,
            spent: root.querySelector('#ws-p-spent').value,
            progress: root.querySelector('#ws-p-prog').value,
            notes: root.querySelector('#ws-p-notes').value
          })
        });
        ws.projects = d.projects;
        toast('บันทึกโปรเจกต์แต่งรถแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-prj]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const d = await api(`/projects/${encodeURIComponent(btn.getAttribute('data-ws-del-prj'))}`, { method: 'DELETE' });
        ws.projects = d.projects; toast('ลบโปรเจกต์แล้ว'); render();
      } catch (err) { toast(err.message); }
    }));

    // Logs (Dyno / Car Engine Compression)
    const lType = root.querySelector('#ws-l-type');
    if (lType) {
      lType.addEventListener('change', () => {
        const isCar = lType.value === 'car_engine';
        root.querySelector('#ws-l-moto-fields').classList.toggle('hidden', isCar);
        root.querySelector('#ws-l-car-fields').classList.toggle('hidden', !isCar);
      });
    }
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
            ecuFile: root.querySelector('#ws-l-ecu')?.value || '',
            hpBefore: root.querySelector('#ws-l-hp1')?.value || '',
            hpAfter: root.querySelector('#ws-l-hp2')?.value || '',
            torqueAfter: root.querySelector('#ws-l-tq2')?.value || '',
            afr: root.querySelector('#ws-l-afr')?.value || '',
            maxRpm: root.querySelector('#ws-l-rpm')?.value || '',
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
        toast('บันทึกผลจูน/วัดกำลังอัดแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelectorAll('[data-ws-del-log]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const d = await api(`/logs/${encodeURIComponent(btn.getAttribute('data-ws-del-log'))}`, { method: 'DELETE' });
        ws.logs = d.logs; toast('ลบบันทึกผลจูน/กำลังอัดแล้ว'); render();
      } catch (err) { toast(err.message); }
    }));

    // Finance: Daily Closing & Expenses & 12-Month P&L
    root.querySelector('#ws-closing-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/closings', {
          method: 'POST',
          body: JSON.stringify({
            date: root.querySelector('#ws-cl-date').value,
            cashDrawerCount: root.querySelector('#ws-cl-cash').value,
            note: root.querySelector('#ws-cl-note').value
          })
        });
        ws.closings = d.closings;
        toast(`ปิดยอดวันที่ ${d.closing.date} เรียบร้อย (สุทธิ ฿${fmt(d.closing.netProfit)})`);
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelector('#ws-exp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/expenses', {
          method: 'POST',
          body: JSON.stringify({
            date: root.querySelector('#ws-e-date').value,
            category: root.querySelector('#ws-e-cat').value,
            description: root.querySelector('#ws-e-desc').value,
            amount: root.querySelector('#ws-e-amt').value
          })
        });
        ws.expenses = d.expenses;
        await loadPnl(ws.pnlYear);
        toast('บันทึกค่าใช้จ่ายร้านแล้ว');
        render();
      } catch (err) { toast(err.message); }
    });
    root.querySelector('#ws-pnl-load')?.addEventListener('click', async () => {
      const y = root.querySelector('#ws-pnl-year').value;
      await loadPnl(y);
      render();
    });
  }

  // Watch admin dashboard visibility to auto-load whenever admin logs in
  function watchAdminDashboard() {
    const dash = document.getElementById('admin-dashboard-content');
    if (!dash) return;
    const check = () => {
      if (!dash.classList.contains('hidden') && getToken()) {
        loadBootstrap(false);
      }
    };
    const mo = new MutationObserver(check);
    mo.observe(dash, { attributes: true, attributeFilter: ['class'] });
    check();
  }


  // Inline live vehicle status tracker directly inside customer #tab-status (no extra link needed!)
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
      if (q.length < 2) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }
      try {
        const res = await fetch(`/api/workshop/public-status?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        const rows = Array.isArray(data.results) ? data.results : [];
        if (rows.length === 0) {
          box.classList.add('hidden');
          box.innerHTML = '';
          return;
        }
        box.innerHTML = rows.map(j => {
          const activeIdx = Math.max(0, STEPS.findIndex(s => s.key === j.status));
          const badgeCls = j.status === 'done' || j.status === 'delivered'
            ? 'bg-emerald-600 text-white'
            : j.status === 'waiting_parts'
              ? 'bg-amber-500 text-slate-950'
              : j.status === 'in_progress'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-700 text-white';
          const stepsHtml = STEPS.map((st, idx) => {
            const done = idx <= activeIdx;
            return `<div class="flex flex-col items-center flex-1">
              <div class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${done ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-500'}">${done ? '✓' : idx + 1}</div>
              <span class="text-[10px] mt-0.5 text-center font-semibold ${done ? 'text-slate-900' : 'text-slate-400'}">${st.label}</span>
            </div>`;
          }).join('');
          const itemsHtml = (j.items || []).length
            ? `<p class="text-[11px] text-slate-600">รายการ: ${j.items.map(it => `${esc(it.name)} x${it.qty}`).join(', ')}</p>`
            : '';
          return `<div class="bg-orange-50/70 rounded-2xl p-3.5 border border-orange-200 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="text-[11px] font-extrabold text-orange-700">สถานะใบงานจริง (${esc(j.id)})</p>
                <p class="text-sm font-extrabold text-slate-900">${esc(j.brandModel)} • ${esc(j.plate)}</p>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${badgeCls}">${esc(j.statusLabel)}</span>
            </div>
            <div class="flex items-start justify-between gap-1 bg-white rounded-xl p-2 border border-orange-100">${stepsHtml}</div>
            ${j.symptom ? `<p class="text-[11px] text-slate-700"><strong>งาน/อาการ:</strong> ${esc(j.symptom)}</p>` : ''}
            ${itemsHtml}
            <div class="flex flex-wrap justify-between gap-2 text-[11px] pt-1 border-t border-orange-100">
              <span>นัดรับ: <strong>${esc(j.dueDate || '-')} ${esc(j.dueTime || '')} น.</strong></span>
              <span>ยอดสุทธิ: <strong class="text-orange-700">฿${fmt(j.grandTotal)}</strong>${Number(j.debtAmount) > 0 ? ` (<span class="text-rose-600 font-bold">ค้าง ฿${fmt(j.debtAmount)}</span>)` : ''}</span>
            </div>
          </div>`;
        }).join('');
        box.classList.remove('hidden');
      } catch {}
    }

    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(runLookup, 220);
    });
    // Also trigger once if input already has a value (e.g. right after booking redirect!)
    if ((input.value || '').trim().length >= 2) {
      runLookup();
    }
    // Re-check whenever tab-status becomes visible
    const tabStatus = document.getElementById('tab-status');
    if (tabStatus) {
      const mo = new MutationObserver(() => {
        if (!tabStatus.classList.contains('hidden')) runLookup();
      });
      mo.observe(tabStatus, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountInlineCustomerTracker);
  } else {
    mountInlineCustomerTracker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchAdminDashboard);
  } else {
    watchAdminDashboard();
  }
})();
