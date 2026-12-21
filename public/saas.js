/* Super Admin SaaS Management Console - ขายระบบรายเดือนให้ร้านอื่น */
(function () {
  const TOKEN_KEY = 'moto_remap_admin_token_v1';
  const saasState = {
    open: false,
    loading: false,
    stats: null,
    shops: [],
    payments: []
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
    else alert(msg);
  }

  async function saasApi(path, options = {}) {
    const res = await fetch(`/api/saas${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`,
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function loadSaasData() {
    if (!getToken()) return;
    saasState.loading = true;
    try {
      const d = await saasApi('/shops');
      saasState.stats = d.stats || {};
      saasState.shops = d.shops || [];
      saasState.payments = d.payments || [];
      renderPanel();
    } catch (err) {
      const wrap = document.getElementById('saas-superadmin-panel');
      if (wrap) wrap.remove();
      console.log('SaaS access:', err.message);
    } finally {
      saasState.loading = false;
    }
  }

  function ensureContainer() {
    const dash = document.getElementById('admin-dashboard-content');
    if (!dash) return null;
    let wrap = document.getElementById('saas-superadmin-panel');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'saas-superadmin-panel';
      wrap.className = 'bg-slate-900 text-white rounded-3xl p-4 sm:p-5 shadow-lg space-y-4 border border-slate-700';
      const erp = document.getElementById('workshop-erp-root');
      if (erp) dash.insertBefore(wrap, erp);
      else dash.appendChild(wrap);
    }
    return wrap;
  }

  function shopUrl(slug) {
    return `${window.location.origin}/shop.html?shop=${encodeURIComponent(slug)}`;
  }

  function renderPanel() {
    const wrap = ensureContainer();
    if (!wrap) return;
    const st = saasState.stats || { totalShops: 0, activeShops: 0, trialShops: 0, expiredShops: 0, mrr: 0 };

    if (!saasState.open) {
      wrap.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-extrabold text-sm sm:text-base text-amber-400">ระบบขายซอฟต์แวร์รายเดือน (SaaS Owner Console)</h3>
            <p class="text-xs text-slate-300">ร้านค้าลูกค้า: <strong>${st.totalShops}</strong> ร้าน • ใช้งานอยู่ <strong>${st.activeShops}</strong> • รายได้ประจำ (MRR) <strong class="text-emerald-400">฿${fmt(st.mrr)}/เดือน</strong></p>
          </div>
          <button type="button" id="saas-toggle-btn" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold transition">เปิดจัดการร้านค้า / ต่ออายุ</button>
        </div>`;
      wrap.querySelector('#saas-toggle-btn').addEventListener('click', () => {
        saasState.open = true;
        loadSaasData();
        renderPanel();
      });
      return;
    }

    const shopRows = saasState.shops.filter(s => !s.isMaster).map(s => {
      const badge = s.status === 'suspended'
        ? '<span class="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">ถูกระงับ</span>'
        : s.isExpired
          ? '<span class="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">หมดอายุ</span>'
          : s.status === 'trial'
            ? '<span class="px-2 py-0.5 rounded-full bg-sky-500 text-white text-[10px] font-bold">ทดลองใช้</span>'
            : '<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">ใช้งานปกติ</span>';
      const url = shopUrl(s.slug);
      return `
        <div class="bg-slate-800 border border-slate-700 rounded-2xl p-3 space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-sm text-white">${esc(s.name)}</strong>
              ${badge}
              <span class="text-slate-400">(${esc(s.slug)})</span>
            </div>
            <div class="font-extrabold text-amber-400">฿${fmt(s.monthlyPrice)}/เดือน • หมดอายุ: ${esc(s.expiresAt || '-')}</div>
          </div>
          <div class="text-slate-300">เจ้าของ: ${esc(s.ownerName || '-')} (${esc(s.ownerPhone || '-')}) • อีเมลล็อกอิน: <strong>${esc(s.adminEmail)}</strong> • แพ็กเกจ: ${esc(s.planName)}</div>
          <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-700">
            <button type="button" data-saas-copy-url="${esc(url)}" class="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold">คัดลอกลิงก์ร้าน</button>
            <button type="button" data-saas-renew="${esc(s.slug)}:30:${Number(s.monthlyPrice) || 0}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold">ต่ออายุ +30 วัน</button>
            <button type="button" data-saas-renew="${esc(s.slug)}:365:${(Number(s.monthlyPrice) || 0) * 10}" class="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold">ต่อ +1 ปี</button>
            <button type="button" data-saas-copy-bill="${esc(s.slug)}" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold">ข้อความทวงค่าเช่า</button>
            <button type="button" data-saas-toggle-status="${esc(s.slug)}:${s.status === 'suspended' ? 'active' : 'suspended'}" class="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold">${s.status === 'suspended' ? 'เปิดใช้งาน' : 'ระงับร้าน'}</button>
            <button type="button" data-saas-del="${esc(s.slug)}" class="px-2.5 py-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-bold ml-auto">ลบร้าน</button>
          </div>
        </div>`;
    }).join('');

    wrap.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700">
        <div>
          <h3 class="font-extrabold text-base text-amber-400">ระบบขายซอฟต์แวร์รายเดือน (SaaS Owner Console)</h3>
          <p class="text-xs text-slate-300">สร้างบัญชีร้านค้าใหม่ • ตั้งราคาแพ็กเกจรายเดือน • ตัดสิทธิ์อัตโนมัติเมื่อหมดอายุ</p>
        </div>
        <button type="button" id="saas-close-btn" class="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold">ย่อหน้าต่าง</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div class="bg-slate-800 p-2.5 rounded-xl"><p class="text-slate-400">ร้านทั้งหมด</p><p class="text-xl font-extrabold">${st.totalShops}</p></div>
        <div class="bg-emerald-950/60 border border-emerald-700/50 p-2.5 rounded-xl"><p class="text-emerald-300">ใช้งานปกติ</p><p class="text-xl font-extrabold text-emerald-400">${st.activeShops}</p></div>
        <div class="bg-sky-950/60 border border-sky-700/50 p-2.5 rounded-xl"><p class="text-sky-300">ทดลองใช้</p><p class="text-xl font-extrabold text-sky-400">${st.trialShops}</p></div>
        <div class="bg-rose-950/60 border border-rose-700/50 p-2.5 rounded-xl"><p class="text-rose-300">หมดอายุ/ระงับ</p><p class="text-xl font-extrabold text-rose-400">${st.expiredShops}</p></div>
        <div class="bg-amber-950/60 border border-amber-700/50 p-2.5 rounded-xl col-span-2 sm:col-span-1"><p class="text-amber-300">รายได้/เดือน (MRR)</p><p class="text-xl font-extrabold text-amber-400">฿${fmt(st.mrr)}</p></div>
      </div>
      <form id="saas-create-form" class="bg-slate-800 border border-slate-700 rounded-2xl p-3 space-y-2 text-xs">
        <p class="font-bold text-amber-300">+ เพิ่มร้านค้าลูกค้าใหม่ (แยกข้อมูลอิสระ 100%)</p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input id="saas-slug" required placeholder="รหัสร้านอังกฤษ เช่น somchai" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-name" required placeholder="ชื่อร้าน เช่น อู่สมชาย เซอร์วิส" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-owner" placeholder="ชื่อเจ้าของร้าน" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-phone" placeholder="เบอร์โทรเจ้าของ" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-email" type="email" required placeholder="อีเมลล็อกอินร้าน *" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-pass" required placeholder="รหัสผ่านร้าน *" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <input id="saas-price" type="number" min="0" value="490" placeholder="ค่าเช่า/เดือน (฿)" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white" />
          <div class="flex gap-1">
            <select id="saas-status" class="flex-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white"><option value="trial">ทดลอง 7 วัน</option><option value="active">ใช้งาน 30 วัน</option></select>
            <button type="submit" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold">สร้าง</button>
          </div>
        </div>
      </form>
      <div class="space-y-2">${shopRows || '<p class="text-center text-xs text-slate-400 py-4">ยังไม่มีร้านค้าลูกค้า — กรอกฟอร์มด้านบนเพื่อสร้างร้านแรกได้เลยครับ</p>'}</div>
      ${saasState.payments.length ? `
      <div class="bg-slate-800/70 rounded-xl p-3 text-xs space-y-1">
        <p class="font-bold text-slate-300">ประวัติการรับชำระค่าเช่าล่าสุด</p>
        ${saasState.payments.slice(0, 5).map(p => `<div class="flex justify-between text-slate-300"><span>${esc(p.shopName)} (${esc(p.note)})</span><span class="text-emerald-400 font-bold">+฿${fmt(p.amount)} • หมด ${esc(p.newExpiresAt)}</span></div>`).join('')}
      </div>` : ''}`;

    wrap.querySelector('#saas-close-btn').addEventListener('click', () => { saasState.open = false; renderPanel(); });
    wrap.querySelector('#saas-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = wrap.querySelector('#saas-status').value;
      try {
        const d = await saasApi('/shops', {
          method: 'POST',
          body: JSON.stringify({
            slug: wrap.querySelector('#saas-slug').value,
            name: wrap.querySelector('#saas-name').value,
            ownerName: wrap.querySelector('#saas-owner').value,
            ownerPhone: wrap.querySelector('#saas-phone').value,
            adminEmail: wrap.querySelector('#saas-email').value,
            adminPassword: wrap.querySelector('#saas-pass').value,
            monthlyPrice: wrap.querySelector('#saas-price').value,
            planName: 'Pro ERP',
            status,
            initialDays: status === 'trial' ? 7 : 30
          })
        });
        toast(`สร้างร้าน "${d.shop.name}" เรียบร้อย! ส่งลิงก์ ${shopUrl(d.shop.slug)} ให้ลูกค้าได้เลย`);
        await loadSaasData();
      } catch (err) { toast(err.message); }
    });
    wrap.querySelectorAll('[data-saas-copy-url]').forEach(btn => btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(btn.getAttribute('data-saas-copy-url')); toast('คัดลอกลิงก์เข้าระบบร้านค้าแล้ว'); } catch { toast('คัดลอกไม่สำเร็จ'); }
    }));
    wrap.querySelectorAll('[data-saas-copy-bill]').forEach(btn => btn.addEventListener('click', async () => {
      const s = saasState.shops.find(x => x.slug === btn.getAttribute('data-saas-copy-bill'));
      if (!s) return;
      const msg = `สวัสดีครับร้าน ${s.name} 🔔\nขอแจ้งต่ออายุระบบบริหารอู่รายเดือน (${s.planName})\nยอดชำระ: ฿${fmt(s.monthlyPrice)} / เดือน\nวันหมดอายุปัจจุบัน: ${s.expiresAt}\nลิงก์เข้าร้าน: ${shopUrl(s.slug)}\nโอนเข้าบัญชีพร้อมเพย์ 099-790-4459 แล้วส่งสลิปทาง LINE: yasssss. ได้เลยครับ ขอบคุณครับ`;
      try { await navigator.clipboard.writeText(msg); toast('คัดลอกข้อความแจ้งต่ออายุแล้ว'); } catch { toast('คัดลอกไม่สำเร็จ'); }
    }));
    wrap.querySelectorAll('[data-saas-renew]').forEach(btn => btn.addEventListener('click', async () => {
      const [slug, days, amount] = btn.getAttribute('data-saas-renew').split(':');
      if (!confirm(`ยืนยันต่ออายุร้าน ${slug} เพิ่ม ${days} วัน (ยอด ฿${fmt(amount)}) ใช่ไหม?`)) return;
      try {
        await saasApi(`/shops/${encodeURIComponent(slug)}/renew`, {
          method: 'POST',
          body: JSON.stringify({ days: Number(days), amount: Number(amount) })
        });
        toast(`ต่ออายุร้าน ${slug} +${days} วันเรียบร้อย`);
        await loadSaasData();
      } catch (err) { toast(err.message); }
    }));
    wrap.querySelectorAll('[data-saas-toggle-status]').forEach(btn => btn.addEventListener('click', async () => {
      const [slug, status] = btn.getAttribute('data-saas-toggle-status').split(':');
      try {
        await saasApi(`/shops/${encodeURIComponent(slug)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
        toast(status === 'suspended' ? `ระงับร้าน ${slug} แล้ว` : `เปิดใช้งานร้าน ${slug} แล้ว`);
        await loadSaasData();
      } catch (err) { toast(err.message); }
    }));
    wrap.querySelectorAll('[data-saas-del]').forEach(btn => btn.addEventListener('click', async () => {
      const slug = btn.getAttribute('data-saas-del');
      if (!confirm(`ยืนยันลบบัญชีร้าน "${slug}" ใช่ไหม?`)) return;
      try {
        await saasApi(`/shops/${encodeURIComponent(slug)}`, { method: 'DELETE' });
        toast(`ลบร้าน ${slug} เรียบร้อย`);
        await loadSaasData();
      } catch (err) { toast(err.message); }
    }));
  }

  function watchAdmin() {
    const dash = document.getElementById('admin-dashboard-content');
    if (!dash) return;
    const check = () => {
      if (!dash.classList.contains('hidden') && getToken()) {
        loadSaasData();
      }
    };
    const mo = new MutationObserver(check);
    mo.observe(dash, { attributes: true, attributeFilter: ['class'] });
    check();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchAdmin);
  else watchAdmin();
})();
