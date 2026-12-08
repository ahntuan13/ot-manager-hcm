// ============================================================
//  PHIÊN BẢN APP — chỉ cần đổi số này mỗi lần update (vd: '2026.2', '2026.3'...)
// ============================================================
const APP_VERSION = '2026.175';
// Cloud (Firebase) — cloud.js đăng ký hàm đẩy; các hàm save* gọi cloudTouch() để tự lưu.
function cloudTouch() { if (window.CLOUD_ON && typeof window.cloudPush === 'function') window.cloudPush(); }

// ============================================================
//  PHÂN QUYỀN USER / ADMIN — chống xoá nhầm dữ liệu
// ============================================================
// Lưu vào sessionStorage (KHÔNG phải localStorage) — mỗi lần mở tab/trình duyệt MỚI sẽ phải chọn
// lại vai trò, tránh trường hợp lỡ để chế độ Admin mở sẵn qua nhiều ngày rồi ai đó vô tình xoá.
// LƯU Ý: đây là app chạy hoàn toàn phía trình duyệt (không có máy chủ xác thực) nên đây KHÔNG phải
// bảo mật thực sự (ai rành kỹ thuật vẫn có thể qua mặt) — mục đích chính là NGĂN THAO TÁC NHẦM của
// người dùng thường, không phải chống truy cập trái phép có chủ đích.
const ROLE_KEY = 'ot_manager_role_v1';
function isAdmin() { return sessionStorage.getItem(ROLE_KEY) === 'admin'; }
// Sub-admin (quản lý, không phải Admin): duyệt/từ chối Action Plan, nhận thông báo, luân chuyển NV, thêm dự án.
// KHÔNG vào được Cài đặt/upload dữ liệu/xoá dữ liệu. Tài khoản mặc định: quochuy / tve (chỉ để phân quyền, không phải bảo mật thực sự).
const SUBADMIN_DEFAULTS = {}; // (đã bỏ tài khoản mặc định — dùng đăng nhập Firebase)
function isSubAdmin() { return sessionStorage.getItem(ROLE_KEY) === 'sub'; }
function isManager() { return isAdmin() || isSubAdmin(); }
function checkSubAdminLogin(username, password) {
  const u = (username || '').trim().toLowerCase();
  if (!u) return null;
  if (SUBADMIN_DEFAULTS[u] !== undefined && SUBADMIN_DEFAULTS[u] === password) return u;
  const ex = Object.keys(USERS_DB || {}).find(k => k.toLowerCase() === u);
  if (ex && USERS_DB[ex].role === 'sub' && USERS_DB[ex].password === password) return ex;
  return null;
}
function showSubLoginForm() {
  document.getElementById('roleGateMain').style.display = 'none';
  document.getElementById('roleGateSubPw').style.display = 'block';
  document.getElementById('subUserInput').value = ''; document.getElementById('subPwInput').value = '';
  document.getElementById('subPwError').style.display = 'none';
  setTimeout(() => document.getElementById('subUserInput').focus(), 50);
}
function attemptSubLogin() {
  const u = checkSubAdminLogin(document.getElementById('subUserInput').value, document.getElementById('subPwInput').value);
  if (u) enterAsRole('sub', u);
  else document.getElementById('subPwError').style.display = 'block';
}
function requireManager(actionLabel) {
  if (isManager()) return true;
  toast(`⚠️ Chỉ Quản lý (Sub-admin) hoặc Admin mới được ${actionLabel || 'thực hiện thao tác này'}.`);
  return false;
}

// ── Mật khẩu Admin — đặt sẵn 1 mật khẩu cụ thể (không phải mặc định kiểu ai cũng đoán được),
// đổi lại trong Cài đặt bất cứ lúc nào nếu muốn.
const ADMIN_PW_KEY = 'ot_manager_admin_pw_v1';
function getAdminPassword() { return localStorage.getItem(ADMIN_PW_KEY) || null; } // (cũ) không còn mật khẩu mặc định trong mã nguồn; đăng nhập thật dùng Firebase
function setAdminPassword(newPw) { localStorage.setItem(ADMIN_PW_KEY, newPw); }
function changeAdminPassword() {
  if (!requireAdmin('đổi mật khẩu Admin')) return;
  const cur = prompt('Nhập mật khẩu Admin HIỆN TẠI để xác nhận:');
  if (cur === null) return;
  if (cur !== getAdminPassword()) { toast('Mật khẩu hiện tại không đúng'); return; }
  const next = prompt('Nhập mật khẩu Admin MỚI:');
  if (!next) return;
  const confirmNext = prompt('Nhập lại mật khẩu mới để xác nhận:');
  if (next !== confirmNext) { toast('2 lần nhập không khớp — huỷ đổi mật khẩu'); return; }
  setAdminPassword(next);
  toast('Đã đổi mật khẩu Admin — nhớ bấm "Lưu & Đồng bộ" để dùng được ở máy khác.');
}

// ── Danh sách tài khoản User do Admin tạo — lưu localStorage + đồng bộ qua Google Sheets (dùng
// chung cơ chế Update data/Lưu & Đồng bộ đã có) để quản lý ở máy khác cũng đăng nhập được.
// LƯU Ý: chỉ để NGĂN THAO TÁC NHẦM, không phải bảo mật thực sự (mật khẩu lưu dạng thường, ai
// mở DevTools cũng xem được) — phù hợp với mục đích "chống xoá nhầm data", không phải chống truy
// cập trái phép có chủ đích.
const USERS_KEY = 'ot_manager_users_v1';
let USERS_DB = {}; // { username: { password, note, createdAt } }
function loadUsersDB() { try { const raw = localStorage.getItem(USERS_KEY); if (raw) USERS_DB = JSON.parse(raw); } catch(e) {} }
function saveUsersDB() { try { localStorage.setItem(USERS_KEY, JSON.stringify(USERS_DB)); } catch(e) {} }
function addUser(username, password, note) {
  username = (username||'').trim();
  if (!username || !password) return false;
  if (USERS_DB[username]) return false;
  USERS_DB[username] = { password, note: note||'', createdAt: new Date().toLocaleString('vi-VN') };
  saveUsersDB();
  return true;
}
function deleteUser(username) {
  if (!requireAdmin('xoá tài khoản User')) return;
  if (!confirm(`Xoá tài khoản "${username}"?`)) return;
  delete USERS_DB[username];
  saveUsersDB();
  renderUsersManage();
  toast('Đã xoá tài khoản');
}
function promptAddUser() {
  if (!requireAdmin('tạo tài khoản User')) return;
  const username = prompt('Tên đăng nhập (VD: pm_reddragon):');
  if (!username) return;
  const password = prompt(`Mật khẩu cho "${username}":`);
  if (!password) return;
  const note = prompt('Ghi chú (VD: PM dự án Red Dragon) — có thể để trống:') || '';
  if (addUser(username, password, note)) { toast(`Đã tạo tài khoản "${username}"`); renderUsersManage(); }
  else toast('Tên đăng nhập đã tồn tại hoặc không hợp lệ');
}
function renderUsersManage() {
  const box = document.getElementById('usersManageBox');
  if (!box) return;
  const names = Object.keys(USERS_DB).sort();
  box.innerHTML = names.length ? names.map(u => {
    const info = USERS_DB[u];
    return `<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border2);border-radius:8px;margin-bottom:6px">
      <div style="flex:1">
        <div style="font-weight:600;font-family:var(--font-mono);font-size:12.5px">${u}</div>
        <div style="font-size:11px;color:var(--text2)">${info.note ? info.note+' · ' : ''}Mật khẩu: <span style="font-family:var(--font-mono)">${info.password}</span> · Tạo lúc ${info.createdAt}</div>
      </div>
      <button class="btn btn-danger" style="padding:4px 10px;font-size:11px" onclick="deleteUser('${u.replace(/'/g,"\\'")}')">Xoá</button>
    </div>`;
  }).join('') : '<div style="font-size:12px;color:var(--text2);padding:8px">Chưa có tài khoản User nào. Bấm "+ Tạo tài khoản" để thêm.</div>';
}

// ── Màn hình đăng nhập (vai trò User) — nhập đúng username/password do Admin tạo mới vào được.
function showAdminPwForm() {
  document.getElementById('roleGateMain').style.display = 'none';
  document.getElementById('roleGateAdminPw').style.display = 'block';
  document.getElementById('adminPwInput').value = '';
  document.getElementById('adminPwError').style.display = 'none';
  setTimeout(() => document.getElementById('adminPwInput').focus(), 50);
}
function backToRoleMain() {
  document.getElementById('roleGateAdminPw').style.display = 'none';
  const sp = document.getElementById('roleGateSubPw'); if (sp) sp.style.display = 'none';
  document.getElementById('roleGateMain').style.display = 'block';
}
function attemptAdminLogin() {
  const p = document.getElementById('adminPwInput').value;
  const errEl = document.getElementById('adminPwError');
  if (p && getAdminPassword() && p === getAdminPassword()) {
    enterAsRole('admin');
  } else {
    if (errEl) { errEl.style.display = 'block'; }
  }
}

function enterAsRole(role, username) {
  sessionStorage.setItem(ROLE_KEY, role);
  if (username) sessionStorage.setItem('ot_manager_username', username); else sessionStorage.removeItem('ot_manager_username');
  document.getElementById('roleGate').style.display = 'none';
  applyRoleUI();
  notifOnRoleChange();
  if (role !== 'admin') showUpdateReminderPopup(); // nhắc User/Quản lý — Admin thường đã chủ động biết cần Update
}
// ── Popup nhắc "Update data" ngay sau khi đăng nhập — tránh trường hợp User/Admin quên bấm,
// dẫn tới nhìn thấy dữ liệu cũ (thiếu tháng mới nhất) mà không hề hay biết.
function showUpdateReminderPopup() {
  if (window.CLOUD_ON) return;
  if (!SYNC_URL) return; // chưa cấu hình Sheet thì không có gì để nhắc
  const modal = document.getElementById('updateReminderModal');
  if (!modal) return;
  document.getElementById('updateReminderStep1').style.display = 'block';
  document.getElementById('updateReminderStep2').style.display = 'none';
  modal.style.display = 'flex';
}
async function doUpdateFromReminder() {
  const btn = document.getElementById('updateReminderBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Đang tải... / Loading...'; }
  const originalConfirm = window.confirm;
  window.confirm = () => true; // đã ở đây rồi tức là User đã đồng ý — khỏi hỏi lại lần 2
  try {
    await syncLoad();
    document.getElementById('updateReminderStep1').style.display = 'none';
    document.getElementById('updateReminderStep2').style.display = 'block';
  } catch(e) {
    toast('Lỗi Update data: ' + e.message);
  } finally {
    window.confirm = originalConfirm;
    if (btn) { btn.disabled = false; btn.textContent = '📥 Update data ngay'; }
  }
}
function closeUpdateReminderPopup() {
  document.getElementById('updateReminderModal').style.display = 'none';
}

function switchRole() {
  sessionStorage.removeItem(ROLE_KEY);
  sessionStorage.removeItem('ot_manager_username');
  document.getElementById('roleGate').style.display = 'flex';
  backToRoleMain();
}
// Ẩn mục "Cài đặt" khỏi sidebar + cập nhật hiển thị vai trò hiện tại, nếu không phải Admin.
// ── Phân quyền theo MỤC (menu): Admin chọn mục được xem cho từng tài khoản (users/{uid}.pages). Không đặt = theo vai trò.
const PAGE_KEYS = [['dash','Tổng quan OT'],['dept','OT phòng ban'],['employees','Danh sách NV OT'],['compare','So sánh OT'],['late','Late & Off-day'],['wlb','WLB'],['action','Action Plan'],['manpower','Nhân lực'],['pudelivery','PU Delivery'],['progress','Tiến độ dự án'],['interview','Tuyển dụng'],['report','Báo cáo'],['formula','Công thức tính']];
function pageAllowed(p) {
  if (window.SITE_HN && !(window.HN_PAGES || []).includes(p)) return false;   // Hà Nội: chỉ OT + Đi trễ (+ Công thức, Hướng dẫn, Cài đặt)
  if (p === 'guide') return true;                     // Hướng dẫn: ai cũng xem được
  if (p === 'settings') return isAdmin();
  if (isAdmin()) return true;
  const pg = window.CLOUD_USER && window.CLOUD_USER.pages;
  if (Array.isArray(pg)) return pg.includes(p);
  if (p === 'interview') return isManager();
  return true;
}
function applyPageAccess() {
  document.querySelectorAll('.sb-nav .nt[data-page]').forEach(el => { const p = el.dataset.page; if (!pageAllowed(p)) el.style.display = 'none'; else if (p === 'interview') el.style.display = ''; });
  const cur = document.querySelector('.sb-nav .nt.active'), cp = cur && cur.dataset.page;
  if (cp && !pageAllowed(cp)) { const first = [...document.querySelectorAll('.sb-nav .nt[data-page]')].find(el => pageAllowed(el.dataset.page)); if (first) goPage(first.dataset.page); }
}
// Admin: nút ẩn/hiện các mục phụ (Nhân lực, Danh mục, PU Delivery, Tiến độ dự án, Tuyển dụng) — chỉ ảnh hưởng giao diện máy này, không xoá dữ liệu / quyền.
function applyAuxNav() {
  let on = false; try { on = isAdmin() && localStorage.getItem('ot_hide_aux') === '1'; } catch (e) {}
  document.body.classList.toggle('hide-aux', on);
  const tx = document.getElementById('auxToggleTxt'); if (tx) tx.textContent = on ? 'Hiện mục phụ' : 'Ẩn mục phụ';
  if (on) { const cur = document.querySelector('.sb-nav .nt.active'); if (cur && ['manpower', 'catalog', 'pudelivery', 'progress', 'interview'].includes(cur.dataset.page)) goPage('dash'); }
}
function toggleAuxNav() {
  if (!isAdmin()) return;
  try { localStorage.setItem('ot_hide_aux', document.body.classList.contains('hide-aux') ? '0' : '1'); } catch (e) {}
  applyAuxNav();
}
function applyRoleUI() {
  const adminSection = document.querySelector('.sb-admin');
  if (adminSection) adminSection.style.display = isAdmin() ? 'block' : 'none';
  document.querySelectorAll('.admin-only-btn').forEach(el => { el.style.display = isAdmin() ? '' : 'none'; });
  document.querySelectorAll('.mp-nav').forEach(el => { el.style.display = canSeeManpower() ? '' : 'none'; });
  document.querySelectorAll('.mgr-nav').forEach(el => { el.style.display = isManager() ? '' : 'none'; });
  try { applyPageAccess(); } catch (e) { console.warn(e); }
  try { applyAuxNav(); } catch (e) { console.warn(e); }
  const badge = document.getElementById('roleBadge');
  const uname = sessionStorage.getItem('ot_manager_username');
  if (badge) badge.textContent = isAdmin() ? '🔑 Admin' : isSubAdmin() ? `🧑‍💼 Quản lý · ${uname || 'sub-admin'}` : (uname ? `👤 ${uname}` : '👤 User');
}
// Dùng để bọc quanh MỌI hành động xoá dữ liệu — nếu không phải Admin, chặn lại + báo rõ lý do,
// thay vì ẩn nút lặt vặt ở từng nơi (dễ sót) — gọi hàm này ở ĐẦU mỗi hàm xoá là đủ an toàn.
function requireAdmin(actionLabel) {
  if (isAdmin()) return true;
  toast(`⚠️ Chỉ Admin mới được ${actionLabel || 'xoá dữ liệu'}. Bấm vào tên app để đổi vai trò.`);
  return false;
}


// ═══ TOP NAV: đồng bộ với các nút sidebar (ẩn, vẫn là nguồn quyền/hiển thị) ═══
function tnClose() { document.querySelectorAll('.tn-menu.open').forEach(m => m.classList.remove('open')); }
function tnToggle(btn, isUser) {
  const menu = btn.parentElement.querySelector('.tn-menu'); if (!menu) return;
  const was = menu.classList.contains('open'); tnClose(); if (was) return;
  const r = btn.getBoundingClientRect(); menu.classList.add('open');
  menu.style.top = (r.bottom + 6) + 'px';
  const w = menu.offsetWidth; menu.style.left = Math.max(8, Math.min(isUser ? r.right - w : r.left, window.innerWidth - w - 8)) + 'px';
}
function tnGo(p) { tnClose(); goPage(p); }
function syncTopNav() {
  const bar = document.getElementById('topNav'); if (!bar) return;
  const cur = document.querySelector('.sb-nav .nt.active'), cp = cur && cur.dataset.page;
  const vis = p => { const el = document.querySelector('.sb-nav .nt[data-page="' + p + '"]'); if (p === 'guide') return !(el && getComputedStyle(el).display === 'none') ; return !!el && getComputedStyle(el).display !== 'none'; };
  bar.querySelectorAll('[data-tn]').forEach(b => { const p = b.dataset.tn; b.style.display = vis(p) ? '' : 'none'; b.classList.toggle('on', p === cp); });
  bar.querySelectorAll('.tn-g').forEach(g => {
    const kids = [...g.querySelectorAll('.tn-m')];
    g.style.display = kids.some(k => k.style.display !== 'none') ? '' : 'none';
    g.querySelector('.tn-gb').classList.toggle('on', kids.some(k => k.dataset.tn === cp));
  });
  const admin = typeof isAdmin === 'function' && isAdmin();
  const box = document.getElementById('tnAdminBox'); if (box) box.style.display = admin ? '' : 'none';
  const rb = (document.getElementById('roleBadge') || {}).textContent || '', sb = document.getElementById('siteBadge');
  const nm = document.getElementById('tnName'), rl = document.getElementById('tnRole');
  const clean = rb.replace(/^[^\wÀ-ỹ]+/, '').trim();
  if (nm) nm.textContent = admin ? 'Admin' : (clean || 'User'); if (rl) rl.textContent = admin ? 'Quản trị' : '';
  const st = document.getElementById('tnSite');
  if (st) {
    const lbl = (window.SITE_LABEL && window.SITE_LABEL[window.SITE]) || '';
    const canSwitch = !!(sb && sb.querySelector('a')) || !!(window.CLOUD_USER && (window.CLOUD_USER.sites || []).length > 1);
    st.innerHTML = lbl ? '📍 ' + lbl : ''; st.style.display = lbl ? '' : 'none';
    const sw = document.getElementById('tnSwitchSite'); if (sw) sw.style.display = canSwitch ? '' : 'none';
  }
  const ax = document.getElementById('auxToggleTxt'), tx = document.getElementById('tnAuxTxt'); if (ax && tx) tx.textContent = ax.textContent;
  const sy = document.querySelector('.tn-sync'), ss = document.getElementById('syncStatusText'); if (sy && ss) sy.textContent = '🔄 ' + ss.textContent;
}
(function () {
  const run = () => { try { syncTopNav(); } catch (e) {} };
  const start = () => {
    const nav = document.querySelector('.sb-nav'); if (!nav) return;
    const mo = new MutationObserver(run);
    mo.observe(nav, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    ['roleBadge', 'siteBadge', 'syncStatusText', 'auxToggleTxt'].forEach(id => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, characterData: true, subtree: true, attributes: true }); });
    run(); setInterval(run, 2000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  document.addEventListener('click', e => { if (!e.target.closest('.tn-g,.tn-user')) tnClose(); });
  window.addEventListener('resize', tnClose);
})();

(() => {
  const el = document.getElementById('appVersionBadge');
  if (el) el.textContent = 'v' + APP_VERSION;
  const lg = document.getElementById('tnLogo'); if (lg) lg.title = 'TVE - MD · v' + APP_VERSION;
})();

// ============================================================
//  CHART.JS GLOBAL DEFAULTS — earthy palette + Inter font
// ============================================================
Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
Chart.defaults.font.size = 12;
Chart.defaults.color = '#8A8378';
Chart.defaults.plugins.tooltip.backgroundColor = '#211F1C';
Chart.defaults.plugins.tooltip.titleColor = '#F3EFE8';
Chart.defaults.plugins.tooltip.bodyColor = '#F3EFE8';
Chart.defaults.plugins.tooltip.padding = 10;
Chart.defaults.plugins.tooltip.cornerRadius = 8;
Chart.defaults.plugins.tooltip.displayColors = false;
// Tắt hẳn animation — biểu đồ hiện dữ liệu NGAY LẬP TỨC thay vì "mọc dần". Lý do: biểu đồ tròn/
// donut dùng animation xoay mặc định của Chart.js, nếu bị chụp/đóng băng giữa chừng (hoặc bị
// resize() ngắt animation) sẽ hiện thành hình méo/vỡ dạng miếng bánh dở dang thay vì hình tròn đủ.
// Tắt animation loại bỏ hẳn khả năng này, đồng thời giúp chuyển trang/tab cảm giác nhanh hơn.
Chart.defaults.animation = false;

// ── Plugin số liệu trên biểu đồ (áp dụng CHUNG cho toàn bộ Chart.js trong app) ──
// Vẽ trực tiếp giá trị lên trên mỗi cột/điểm — không cần rê chuột vào mới thấy số (tooltip), nhìn
// trực quan hơn hẳn. Tự bỏ qua nếu có QUÁ NHIỀU cột/điểm (>25) để tránh chữ chồng chéo rối mắt,
// và bỏ qua hẳn với biểu đồ tròn/donut (loại này không hợp để vẽ số kiểu này).
// SỬA lỗi chữ chồng chữ (đã gặp ở nhiều biểu đồ nhóm cột/nhiều đường): thay vì TẮT HẲN số khi có
// nhiều dataset (cách cũ, khiến biểu đồ "So sánh WLB giữa các tháng" đang chỉ còn 2 phòng ban sau
// khi giới hạn WLB cũng bị tắt oan) — giờ SO LE vị trí số theo TỪNG dataset cùng loại (line so với
// line, bar so với bar), và tự giảm cỡ chữ khi có nhiều dataset — giảm chồng chéo mà vẫn giữ được
// số hiển thị ở những biểu đồ ít dataset (2-3 phòng ban) như yêu cầu.
Chart.register({
  id: 'valueLabelsPlugin',
  afterDatasetsDraw(chart) {
    if (chart.config.type === 'pie' || chart.config.type === 'doughnut') return;
    const { ctx } = chart;
    // Nếu chart đã CHỦ ĐỘNG bật barValueLabelsPlugin (on:true) thì plugin đó đã tự vẽ số cho các
    // dataset dạng CỘT rồi (theo đúng style/vị trí đã test kỹ trước đây) — valueLabelsPlugin ở đây chỉ
    // nên vẽ thêm cho dataset dạng ĐƯỜNG (line) trong cùng chart đó (barValueLabelsPlugin không vẽ line),
    // tránh 2 lớp số chồng lên nhau trên cùng 1 cột.
    const bvl = chart.options.plugins && chart.options.plugins.barValueLabels;
    const skipBars = !!(bvl && bvl.on === true);
    const realDatasets = chart.data.datasets.map((d,i)=>({d,i})).filter(({d}) => !d.borderDash);
    const lineIdx = realDatasets.filter(({d}) => (d.type||chart.config.type)==='line');
    const barIdx  = realDatasets.filter(({d}) => (d.type||chart.config.type)==='bar');
    const fontSize = realDatasets.length > 3 ? 9 : 10;

    // ── CỘT CHỒNG (stacked, dọc): không in số lên đầu từng lớp (chồng chữ lên nhau). Chỉ in số BÊN TRONG lớp nào đủ cao,
    //    và in TỔNG ở đầu mỗi cột. ──
    const stackedV = chart.options.indexAxis !== 'y' && !!(chart.options.scales && chart.options.scales.y && chart.options.scales.y.stacked) && barIdx.length > 1;
    if (stackedV && !skipBars) {
      const nCat = chart.data.labels ? chart.data.labels.length : 0;
      ctx.save(); ctx.textAlign = 'center';
      for (let i = 0; i < nCat; i++) {
        let tot = 0, topY = null, cx = null;
        barIdx.forEach(({ d, i: di }) => {
          const meta = chart.getDatasetMeta(di); if (meta.hidden || !meta.data[i]) return;
          const raw = d.data[i]; const v = raw && typeof raw === 'object' ? raw.y : raw; if (v === null || v === undefined || isNaN(v) || v === 0) return;
          const el = meta.data[i], p = el.getProps(['x', 'y', 'base'], true); tot += v; cx = p.x; topY = topY === null ? Math.min(p.y, p.base) : Math.min(topY, p.y, p.base);
          const h = Math.abs(p.base - p.y);
          if (h >= 15) { ctx.font = '700 10px Inter, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(Number.isInteger(v) ? String(v) : v.toFixed(1), p.x, (p.y + p.base) / 2 + 3.5); }
        });
        if (cx !== null && tot > 0) { ctx.font = '800 11px Inter, sans-serif'; ctx.fillStyle = '#334155'; ctx.fillText((Math.round(tot * 10) / 10).toLocaleString('en-US'), cx, topY - 6); }
      }
      ctx.restore();
    }

    // ── Phần CỘT: giữ nguyên cách cũ (mỗi cột 1 vị trí cố định, so le theo thứ tự dataset) ──
    chart.data.datasets.forEach((dataset, dsIndex) => {
      const dsType = dataset.type || chart.config.type;
      if (dsType !== 'bar') return;
      if (skipBars || stackedV) return; // đã có barValueLabelsPlugin lo phần cột của chart này
      const meta = chart.getDatasetMeta(dsIndex);
      if (meta.hidden || !meta.data || meta.data.length > 25) return;
      if (dataset.borderDash) return;
      const posInGroup = barIdx.findIndex(x => x.i === dsIndex);
      const yOffset = 6 + Math.max(0, posInGroup) * (fontSize + 3);
      ctx.save();
      ctx.font = `600 ${fontSize}px Inter, sans-serif`;
      ctx.fillStyle = dataset.borderColor || dataset.backgroundColor || '#5A5348';
      meta.data.forEach((el, i) => {
        const raw = dataset.data[i];
        if (raw === null || raw === undefined) return;
        const value = typeof raw === 'object' ? raw.y : raw;
        if (value === null || value === undefined || value === 0) return;
        const pos = el.tooltipPosition ? el.tooltipPosition() : { x: el.x, y: el.y };
        const isHorizontal = chart.options.indexAxis === 'y';
        const label = Number.isInteger(value) ? String(value) : value.toFixed(1);
        if (isHorizontal) {
          ctx.textAlign = 'left';
          ctx.fillText(label, pos.x + 6, pos.y + 3);
        } else {
          ctx.textAlign = 'center';
          ctx.fillText(label, pos.x, pos.y - yOffset);
        }
      });
      ctx.restore();
    });

    // ── Phần ĐƯỜNG: xử lý riêng theo TỪNG MỐC (index i) — sắp label theo vị trí pixel Y
    // THỰC TẾ (trên xuống dưới) rồi đẩy giãn ra khi 2 đường có giá trị gần nhau, thay vì so le
    // cứng theo thứ tự dataset như trước (cách cũ không biết đường nào đang ở gần đường nào tại
    // từng mốc cụ thể → vẫn chồng chữ khi nhiều phòng ban có số liệu sát nhau, ví dụ chart "Xu
    // hướng OT theo tuần" khi nhiều phòng ban nhỏ dồn cục gần đáy).
    if (lineIdx.length) {
      const nPoints = chart.data.labels?.length || 0;
      const minGap = fontSize + 4;
      for (let i = 0; i < nPoints; i++) {
        const entries = [];
        lineIdx.forEach(({ d: dataset, i: dsIndex }) => {
          const meta = chart.getDatasetMeta(dsIndex);
          if (meta.hidden || !meta.data || meta.data.length > 25 || i >= meta.data.length) return;
          const raw = dataset.data[i];
          if (raw === null || raw === undefined) return;
          const value = typeof raw === 'object' ? raw.y : raw;
          if (value === null || value === undefined || value === 0) return;
          const el = meta.data[i];
          if (!el) return;
          const pos = el.tooltipPosition ? el.tooltipPosition() : { x: el.x, y: el.y };
          entries.push({ pos, value, color: dataset.borderColor || dataset.backgroundColor || '#5A5348' });
        });
        if (!entries.length) continue;
        entries.sort((a, b) => a.pos.y - b.pos.y); // trên xuống dưới theo pixel thực tế
        let prevDrawY = null;
        entries.forEach(entry => {
          let drawY = entry.pos.y - 6;
          if (prevDrawY !== null && drawY < prevDrawY + minGap) drawY = prevDrawY + minGap;
          prevDrawY = drawY;
          entry.drawY = drawY;
        });
        ctx.save();
        ctx.font = `600 ${fontSize}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        entries.forEach(entry => {
          const label = Number.isInteger(entry.value) ? String(entry.value) : entry.value.toFixed(1);
          if (barIdx.length) { // đường chồng lên cột: nền trắng + viền màu để số không bị chìm vào màu cột
            const w = ctx.measureText(label).width + 10;
            ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = entry.color; ctx.lineWidth = 1.2;
            const x0 = entry.pos.x - w / 2, y0 = entry.drawY - fontSize - 1, hh = fontSize + 5;
            ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, y0, w, hh, 5); else ctx.rect(x0, y0, w, hh); ctx.fill(); ctx.stroke(); ctx.restore();
          }
          ctx.fillStyle = entry.color;
          ctx.fillText(label, entry.pos.x, entry.drawY);
        });
        ctx.restore();
      }
    }
  }
});

// ============================================================
//  CONFIG & STATE
// ============================================================
const DEPT_COLORS = ['#2D6CDF','#17a673','#7B5EA7','#e0455a','#0e9bb8','#f59e0b','#6B7DB3','#d6559b'];

// Lightweight plugin: draws "Xh" or "X%" on bars (vertical or horizontal).
// Enable per-chart via options.plugins.barValueLabels = { suffix: 'h' }
const barValueLabelsPlugin = {
  id: 'barValueLabels',
  afterDatasetsDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.barValueLabels;
    // QUAN TRỌNG: Chart.js tự động điền options.plugins.barValueLabels = {} cho MỌI chart ngay khi plugin
    // này được Chart.register() global — kể cả chart không hề khai báo dùng nó. Nếu chỉ check "!opts" thì
    // luôn là false (vì {} là truthy) → plugin này sẽ vẽ số đè lên TẤT CẢ cột ở TẤT CẢ biểu đồ, chồng lên
    // số của valueLabelsPlugin. Bắt buộc phải có cờ on:true tường minh mới cho vẽ.
    if (!opts || opts.on !== true) return;
    const { ctx } = chart;
    const suffix = opts.suffix || '';
    const showZero = !!opts.showZero;
    const fontSize = opts.fontSize || 11;
    const isHorizontal = chart.options.indexAxis === 'y';
    const isStacked = chart.options.scales?.y?.stacked || chart.options.scales?.x?.stacked;

    chart.data.datasets.forEach((dataset, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.type !== 'bar' || meta.hidden) return;
      meta.data.forEach((bar, i) => {
        const val = dataset.data[i];
        if (val === null || val === undefined) return;
        if (val === 0 && !showZero) return;
        const label = suffix === 'h' ? fmtH(val) : `${val}${suffix}`;

        // For stacked bars: draw label INSIDE the segment (white text) if segment is tall/wide enough
        if (isStacked && !isHorizontal) {
          const segH = Math.abs(bar.base - bar.y);
          if (segH < 16) return; // too thin to show text
          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = `700 ${segH > 24 ? 12 : 10}px "Inter", -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const cy = bar.y + segH / 2;
          const tw = ctx.measureText(label).width;
          if (tw < bar.width - 6) ctx.fillText(label, bar.x, cy);
          ctx.restore();
          return;
        }

        // Default: label outside the bar (for non-stacked charts) — kể cả giá trị 0
        ctx.save();
        ctx.fillStyle = val === 0
          ? (getComputedStyle(document.documentElement).getPropertyValue('--text3').trim() || '#9CA3AF')
          : (getComputedStyle(document.documentElement).getPropertyValue('--text2').trim() || '#6B7280');
        ctx.font = `${val === 0 ? 600 : 600} ${fontSize}px "Inter", -apple-system, sans-serif`;
        if (isHorizontal) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bar.x + 6, bar.y);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(label, bar.x, bar.y - 3);
        }
        ctx.restore();
      });
    });
  }
};
Chart.register(barValueLabelsPlugin);

// ── Màu gradient cho cột / vòng tròn: chỉ đổi lúc vẽ, không đụng cấu hình biểu đồ (legend, nhãn số giữ nguyên) ──
(function () {
  const VIV = { '7a9468': '#17a673', '5e7a4f': '#17a673', '6b4fa0': '#7b5ea7', 'e8a33d': '#f59e0b', 'c0392b': '#e0455a', 'b14b3f': '#e0455a', '3e7c8c': '#0e9bb8', '1f9d55': '#17a673', '9c5b8e': '#d6559b', 'a07a3e': '#f59e0b' };
  const parse = c => {
    if (typeof c !== 'string') return null; c = c.trim();
    { const mm = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c); if (mm && VIV[mm[1].toLowerCase()]) c = VIV[mm[1].toLowerCase()] + (mm[2] || ''); }
    let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c); if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), m[2] ? parseInt(m[2], 16) / 255 : 1];
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c); if (m) return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16), 1];
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c); if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    return null;
  };
  const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${a})`;
  const lighten = (c, t) => [Math.round(c[0] + (255 - c[0]) * t), Math.round(c[1] + (255 - c[1]) * t), Math.round(c[2] + (255 - c[2]) * t), c[3]];
  const apply = (el, grad) => { el.$gradOrig = el.options; el.options = Object.assign({}, el.options, { backgroundColor: grad }); };
  Chart.register({
    id: 'gradientFill',
    beforeDatasetDraw(chart, args) {
      try {
        const meta = args.meta, type = meta.type, ctx = chart.ctx;
        if (type === 'line') {
          // Biểu đồ đường: tô vùng gradient mờ dưới đường khi chỉ có 1–2 đường (nhiều đường chồng nhau thì giữ nguyên để không rối)
          const nLine = chart.data.datasets.filter((d, i) => (d.type || chart.config.type) === 'line' && chart.isDatasetVisible(i)).length;
          const ds = chart.data.datasets[args.index], c = parse(ds && ds.borderColor), ca = chart.chartArea;
          if (!c || nLine > 2 || ds.fill || !ca || meta.hidden || chart.data.datasets.some(d => d.type === 'bar' || (!d.type && chart.config.type === 'bar'))) return;
          const pts = meta.data.filter(e => e && !isNaN(e.x) && !isNaN(e.y)); if (pts.length < 2) return;
          const yMin = Math.min.apply(null, pts.map(e => e.y));
          const g = ctx.createLinearGradient(0, yMin, 0, ca.bottom); g.addColorStop(0, rgba(c[0], c[1], c[2], 0.28)); g.addColorStop(1, rgba(c[0], c[1], c[2], 0));
          ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0].x, ca.bottom); pts.forEach(e => ctx.lineTo(e.x, e.y)); ctx.lineTo(pts[pts.length - 1].x, ca.bottom); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.restore();
          return;
        }
        if (type !== 'bar' && type !== 'doughnut' && type !== 'pie') return;
        meta.data.forEach(el => {
          const c = parse(el.options && el.options.backgroundColor); if (!c || c[3] < 0.05) return;
          const top = lighten(c, 0.38);
          let g;
          if (type === 'bar') {
            const p = el.getProps(['x', 'y', 'base'], true);
            if (chart.options.indexAxis === 'y') { g = ctx.createLinearGradient(p.base, 0, p.x, 0); g.addColorStop(0, rgba(c[0], c[1], c[2], c[3])); g.addColorStop(1, rgba(top[0], top[1], top[2], top[3])); }
            else { g = ctx.createLinearGradient(0, p.base, 0, p.y); g.addColorStop(0, rgba(c[0], c[1], c[2], c[3])); g.addColorStop(1, rgba(top[0], top[1], top[2], top[3])); }
          } else {
            const p = el.getProps(['x', 'y', 'innerRadius', 'outerRadius'], true);
            if (!(p.outerRadius > 0)) return;
            g = ctx.createRadialGradient(p.x, p.y, p.innerRadius, p.x, p.y, p.outerRadius);
            g.addColorStop(0, rgba(top[0], top[1], top[2], top[3])); g.addColorStop(1, rgba(c[0], c[1], c[2], c[3]));
          }
          apply(el, g);
        });
      } catch (e) {}
    },
    afterDatasetDraw(chart, args) {
      args.meta.data.forEach(el => { if (el.$gradOrig) { el.options = el.$gradOrig; el.$gradOrig = null; } });
    }
  });
})();


// ── Tên hiển thị: phòng "HCM-EC" nay gọi là "S-PROJECT" ──
// Mã nội bộ vẫn là 'HCM-EC' (giữ nguyên dữ liệu đã lưu/đồng bộ, file Excel cũ); chỉ ĐỔI CHỮ HIỂN THỊ:
// nhãn biểu đồ, chữ trên trang (kể cả bảng/ô chọn render sau), không đụng giá trị (value) của ô nhập/chọn.
const DEPT_SHOW_FROM = /HCM-EC/g, DEPT_SHOW_TO = 'S-PROJECT';
const dispDeptText = t => (typeof t === 'string' && t.indexOf('HCM-EC') >= 0) ? t.replace(DEPT_SHOW_FROM, DEPT_SHOW_TO) : t;
Chart.register({
  id: 'deptDisplayName',
  beforeUpdate(chart) {
    const d = chart.data; if (!d) return;
    if (Array.isArray(d.labels)) d.labels = d.labels.map(dispDeptText);
    (d.datasets || []).forEach(ds => { if (ds && typeof ds.label === 'string') ds.label = dispDeptText(ds.label); });
  }
});
(function deptDisplayDom() {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
  const fix = n => {
    if (n.nodeType === 3) { if (n.nodeValue.indexOf('HCM-EC') >= 0 && !(n.parentNode && SKIP.has(n.parentNode.nodeName))) n.nodeValue = dispDeptText(n.nodeValue); return; }
    if (n.nodeType !== 1 || SKIP.has(n.nodeName)) return;
    ['title', 'placeholder'].forEach(a => { const v = n.getAttribute && n.getAttribute(a); if (v && v.indexOf('HCM-EC') >= 0) n.setAttribute(a, dispDeptText(v)); });
    for (let c = n.firstChild; c; c = c.nextSibling) fix(c);
  };
  const start = () => {
    fix(document.body);
    new MutationObserver(ms => ms.forEach(m => {
      if (m.type === 'characterData') fix(m.target);
      else m.addedNodes.forEach(fix);
    })).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

// Nền xen kẽ + đường kẻ giữa các NHÓM phòng ban trên grouped bar — giúp nhìn rõ
// cụm W1…W5 thuộc cùng 1 phòng ban (tránh phòng OT thấp bị tưởng là "thiếu cột").
const deptGroupBandsPlugin = {
  id: 'deptGroupBands',
  beforeDatasetsDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.deptGroupBands;
    // Cùng vấn đề với barValueLabelsPlugin: Chart.js tự điền {} cho mọi chart, nên bắt buộc cờ on:true.
    if (!opts || opts.on !== true) return;
    const x = chart.scales.x;
    const { ctx, chartArea, data } = chart;
    if (!x || !chartArea || !data.labels?.length) return;
    const n = data.labels.length;
    const band = (i) => {
      const c = x.getPixelForTick(i);
      const left = i === 0 ? chartArea.left : (x.getPixelForTick(i - 1) + c) / 2;
      const right = i === n - 1 ? chartArea.right : (c + x.getPixelForTick(i + 1)) / 2;
      return { left, right, c };
    };
    ctx.save();
    for (let i = 0; i < n; i++) {
      const { left, right } = band(i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(45,108,223,0.05)' : 'rgba(128,128,128,0.04)';
      ctx.fillRect(left, chartArea.top, right - left, chartArea.bottom - chartArea.top);
    }
    ctx.restore();
  },
  afterDatasetsDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.deptGroupBands;
    if (!opts || opts.on !== true) return;
    const x = chart.scales.x;
    const { ctx, chartArea, data } = chart;
    if (!x || !chartArea || !data.labels?.length) return;
    const n = data.labels.length;
    ctx.save();
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border2').trim() || 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (let i = 0; i < n - 1; i++) {
      const mid = (x.getPixelForTick(i) + x.getPixelForTick(i + 1)) / 2;
      ctx.beginPath();
      ctx.moveTo(mid, chartArea.top);
      ctx.lineTo(mid, chartArea.bottom);
      ctx.stroke();
    }
    ctx.restore();
  }
};
Chart.register(deptGroupBandsPlugin);

// Plugin vẽ NHÃN KÉO RA (leader line) cho biểu đồ tròn/doughnut — mỗi lát cắt có 1 đường thẳng
// kéo từ mép lát cắt ra ngoài, kèm nhãn "Tên: giá trị" — dễ đọc hơn nhét chữ vào trong lát nhỏ.
// Bật qua options.plugins.pieLeaderLabels = { formatLabel: (label, val, pct) => `${label}: ${fmtH(val)}` }.
const pieLeaderLabelsPlugin = {
  id: 'pieLeaderLabels',
  afterDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.pieLeaderLabels;
    // Cùng vấn đề: Chart.js tự điền {} cho mọi chart. Dùng formatLabel (luôn được truyền khi thật sự bật
    // tính năng này) làm điều kiện, thay vì chỉ check "!opts".
    if (!opts || typeof opts.formatLabel !== 'function') return;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data.length) return;
    const dataset = chart.data.datasets[0];
    const total = dataset.data.reduce((a,b)=>a+(b||0),0);
    if (!total) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11px Inter, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    const lineColor = getComputedStyle(document.documentElement).getPropertyValue('--text3').trim() || '#9CA3AF';
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#1A1D29';
    meta.data.forEach((arc, i) => {
      const val = dataset.data[i];
      if (!val) return;
      const pct = Math.round(val/total*100);
      const { x, y } = arc.getCenterPoint();
      const angle = (arc.startAngle + arc.endAngle) / 2;
      const outerR = arc.outerRadius;
      const sx = x + Math.cos(angle) * outerR;
      const sy = y + Math.sin(angle) * outerR;
      const ex = x + Math.cos(angle) * (outerR + 16);
      const ey = y + Math.sin(angle) * (outerR + 16);
      const isRight = Math.cos(angle) >= 0;
      const tx = ex + (isRight ? 18 : -18);
      const ty = ey;

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.textAlign = isRight ? 'left' : 'right';
      const label = opts.formatLabel ? opts.formatLabel(chart.data.labels[i], val, pct) : `${val}`;
      ctx.fillText(label, tx + (isRight?4:-4), ty);
    });
    ctx.restore();
  }
};
Chart.register(pieLeaderLabelsPlugin);

// Draws ONE clear total value above each stacked bar group (instead of cluttered per-segment text)
const stackedTotalLabelPlugin = {
  id:'stackedTotalLabel',
  afterDatasetsDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.stackedTotalLabel;
    if (!opts || !opts.totals) return;
    const { ctx } = chart;
    const lastDatasetIdx = chart.data.datasets.length - 1;
    const meta = chart.getDatasetMeta(lastDatasetIdx);
    ctx.save();
    ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#1A1D29';
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    meta.data.forEach((bar, i) => {
      const total = opts.totals[i];
      if (total === undefined || total === null) return;
      ctx.fillStyle = textColor;
      ctx.fillText(`${fmtH(total)}`, bar.x, bar.y - 5);
    });
    ctx.restore();
  }
};

const NV_COLORS   = ['#2D6CDF','#5E7A4F','#7B5EA7','#B14B3F','#3E7C8C','#A07A3E','#9C5B8E','#6B7280','#3E7C8C','#B5731E'];
const MN = ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'];
const STORAGE_KEY = 'ot_manager_v3';

let DB = {};
let activeMK = null;
let activePeriod = null;
let dashTab = 'week'; // 'week' | 'month'
let empMK = null;
let empPeriod = null;
let empTab = 'month'; // 'week' | 'month' — trang Danh sách nhân viên OT, độc lập với dashTab
let empProjectFilter = null; // {group, proj, codes:[staffCode..]} — lọc riêng theo dự án khi bấm từ Action Plan, null = không lọc
let CH = {};

// ============================================================
//  FIX TỔNG QUÁT: biểu đồ trắng do được tạo lúc trang/tab đang ẩn (display:none)
// ============================================================
// Chart.js đo kích thước canvas TẠI THỜI ĐIỂM tạo — nếu container đang ẩn lúc đó, nó đo ra 0×0
// và KHÔNG tự đo lại sau này dù trang có hiện lại. Đây là nguyên nhân gốc gây ra hiện tượng biểu
// đồ trắng lặp đi lặp lại ở nhiều trang (Dashboard, So sánh OT, Đi trễ, WLB...) — thay vì vá từng
// chỗ một, hàm này ép TẤT CẢ chart hiện có (trong cả 3 kho: CH, CHL, WLB_CH) đo lại kích thước
// thật ngay khi có, gọi ngay sau MỌI lần chuyển trang/tab để đảm bảo container đã hiện ra rồi.
function forceResizeAllCharts() {
  [CH, typeof CHL !== 'undefined' ? CHL : {}, typeof WLB_CH !== 'undefined' ? WLB_CH : {}].forEach(store => {
    Object.values(store).forEach(chart => {
      if (!chart || typeof chart.resize !== 'function') return;
      try {
        // Tự đo kích thước khung chứa bằng DOM thuần (getBoundingClientRect) rồi TRUYỀN THẲNG
        // vào resize(width, height) — không dựa vào Chart.js tự đo, vì cơ chế responsive tự động
        // của nó bị lỗi trong kiến trúc SPA này (canvas bị kẹt ở kích thước mặc định 300×150 của
        // HTML5 <canvas> khi Chart.js chưa từng đo được kích thước thật của khung chứa lúc tạo).
        const canvasEl = chart.canvas;
        const wrap = canvasEl && canvasEl.parentElement;
        if (wrap) {
          const rect = wrap.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            chart.resize(rect.width, rect.height);
            return;
          }
        }
        chart.resize(); // fallback nếu không đo được container (hiếm khi xảy ra)
      } catch(e) {}
    });
  });
}
// Gọi resize nhiều lần sau khi CSS display đổi — lần đầu browser có thể chưa kịp layout
// (đặc biệt chart nằm trong CSS grid vừa hiện từ display:none → width tạm = 0).
// Thêm setTimeout 50/200ms để bắt chắc layout ổn định trên mọi trình duyệt.
function scheduleChartResize() {
  requestAnimationFrame(() => {
    forceResizeAllCharts();
    requestAnimationFrame(() => {
      forceResizeAllCharts();
      setTimeout(forceResizeAllCharts, 50);
      setTimeout(forceResizeAllCharts, 200);
    });
  });
}

// Tạo chart an toàn: reset size canvas cũ → new Chart trong try/catch.
// Một chart lỗi không được làm đứt cả hàm render (tránh các khối sau bị trắng).
function safeMakeChart(store, killFn, id, canvasEl, config) {
  if (!canvasEl) return null;
  try {
    killFn(id);
    canvasEl.removeAttribute('width');
    canvasEl.removeAttribute('height');
    canvasEl.style.width = '';
    canvasEl.style.height = '';
    store[id] = new Chart(canvasEl, config);
    return store[id];
  } catch (err) {
    console.error('Chart create failed:', id, err);
    store[id] = null;
    return null;
  }
}

// ============================================================
//  UTILS
// ============================================================
const MONTH_NAMES_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function fmtMK(mk) {
  const [y,m] = mk.split('-').map(Number);
  return `${MONTH_NAMES_EN[m-1]} ${y}`;
}
function stOf(t) { return t > 70 ? 'd' : t > 45 ? 'w45' : 'o'; }
function stBadge(t) {
  const s = stOf(t);
  return s==='d' ? '<span class="badge bd">Vượt mức</span>'
       : s==='w45' ? '<span class="badge bw">Vượt mức 45</span>'
                 : '<span class="badge bo">Bình thường</span>';
}
function killChart(id) { if (CH[id]) { CH[id].destroy(); CH[id] = null; } }
function maxTot(arr) { return arr.length ? Math.max(...arr.map(t=>t.total)) : 80; }

// Lời chào theo thời gian thực: Xin chào buổi sáng/trưa/chiều/tối, Anh Chị 👋
function greetText() {
  const hr = new Date().getHours();
  const part = hr < 11 ? 'buổi sáng' : hr < 14 ? 'buổi trưa' : hr < 18 ? 'buổi chiều' : 'buổi tối';
  return `Xin chào ${part}, Anh Chị 👋`;
}

// Nhãn nhân viên dùng trong TẤT CẢ biểu đồ: "Mã NV - Tên" (thay vì chỉ lấy tên cuối).
// Dùng khi đã có object (t.staffCode / t.code) sẵn từ getTotals()/getLateTotals().
function nvLabel(t) {
  const code = (t && (t.staffCode || t.code)) || '';
  const name = (t && t.name) || '';
  return code ? `${code} - ${name}` : name;
}
// Dùng khi chỉ có tên (string) và cần tự tra mã NV từ DB/LATE_DB theo các tháng đã có.
function nvLabelByName(name, db, mkList) {
  for (const mk of mkList) {
    const e = db[mk] && db[mk].employees && db[mk].employees[name];
    if (e) { const code = e.staffCode || e.code || ''; return code ? `${code} - ${name}` : name; }
  }
  return name;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2500);
}

function mkDate(raw) {
  if (typeof raw === 'number') {
    const d = new Date(Math.round((raw - 25569) * 86400000));
    return isNaN(d) ? null : d;
  }
  const s = String(raw).trim();
  let d;
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
    const parts = s.split('/');
    d = new Date(`${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`);
  } else {
    d = new Date(s);
  }
  return isNaN(d) ? null : d;
}
function weekOf(raw) {
  const d = mkDate(raw); if (!d) return -1;
  const day = d.getDate();
  return day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
}
function monthKeyOf(raw) {
  const d = mkDate(raw); if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}

// ---- Company month cycle: runs from the 16th to the 15th of next month ----
// "Company month key" is labeled by the month/year of its END date (the 15th).
// e.g. 16/04 - 15/05 -> key "2026-05"
function companyMonthInfo(d) {
  const day = d.getDate();
  let endMonth, endYear;
  if (day >= 16) {
    endMonth = d.getMonth() + 1; // next month
    endYear  = d.getFullYear();
    if (endMonth > 11) { endMonth = 0; endYear++; }
  } else {
    endMonth = d.getMonth();
    endYear  = d.getFullYear();
  }
  const mk = `${endYear}-${String(endMonth+1).padStart(2,'0')}`;

  // Week index within the cycle: 16-22 -> 0, 23-29 -> 1, 30/31/1-6 -> 2, 7-15 -> 3
  let wi;
  if (day >= 16 && day <= 22) wi = 0;
  else if (day >= 23 && day <= 29) wi = 1;
  else if (day >= 30 || day <= 6) wi = 2;
  else wi = 3; // 7-15

  return { monthKey: mk, weekIdx: wi };
}
function companyMonthKeyOf(raw) {
  const d = mkDate(raw); if (!d) return null;
  return companyMonthInfo(d).monthKey;
}
// ISO date string "YYYY-MM-DD" for storage keys
function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function isoDateOf(raw) {
  const d = mkDate(raw); if (!d) return null;
  return isoDate(d);
}
// Day-of-cycle index (0-based) within the 16th-15th company month, 0..29/30
function dayOfCycleIdx(d) {
  const day = d.getDate();
  return day >= 16 ? (day - 16) : (day + (daysInMonth(prevMonth(d)) - 16));
}
function daysInMonth(d) { return new Date(d.getFullYear(), d.getMonth()+1, 0).getDate(); }
function prevMonth(d) { return new Date(d.getFullYear(), d.getMonth()-1, 1); }

// Get the cycle-start date (16th of start-month) for a company-month key
function cycleStartOf(mk) {
  const [y,mm] = mk.split('-').map(Number);
  let startMonth = mm - 1, startYear = y;
  if (startMonth < 1) { startMonth = 12; startYear--; }
  return new Date(startYear, startMonth-1, 16);
}
// Cycle-end date (15th of the mk month)
function cycleEndOf(mk) {
  const [y,mm] = mk.split('-').map(Number);
  return new Date(y, mm-1, 15);
}

// Chia tuần theo ĐÚNG LỊCH TUẦN THẬT (Thứ 2 → Chủ nhật), không phải cứ đếm cứng 7 ngày từ 16.
// Quy tắc (đúng theo ảnh lịch tháng công ty cung cấp):
//  · Các tuần Ở GIỮA chu kỳ = trọn vẹn 1 tuần lịch (Thứ 2 → Chủ nhật).
//  · Phần lẻ ĐẦU chu kỳ (từ ngày 16 đến hết tuần lịch chứa ngày 16, nếu 16 không rơi đúng Thứ 2)
//    → GỘP VÀO tuần lịch kế tiếp để thành "Tuần 1" (tránh 1 tuần chỉ có 1-2 ngày lẻ loi).
//    Ví dụ: 16/08/2026 là Chủ nhật → Tuần 1 = 16/08 (1 ngày lẻ) gộp với tuần 17-23/08 = 16→23/08.
//  · Phần lẻ CUỐI chu kỳ (từ đầu tuần lịch chứa ngày 15 đến hết ngày 15, nếu 15 không rơi đúng CN)
//    → GỘP VÀO tuần lịch liền trước để thành "Tuần cuối".
//    Ví dụ: 15/09/2026 là Thứ Ba → phần lẻ 14-15/09 gộp với tuần 07-13/09 = 07→15/09.
function fixedWeekEndDates(mk) {
  const cycleStart = cycleStartOf(mk);
  const cycleEnd = cycleEndOf(mk);

  // dow: 0=CN,1=T2,...,6=T7 → quy đổi sang "số ngày kể từ Thứ 2" (Thứ 2=0 ... Chủ nhật=6)
  const mondayIdx = (d) => (d.getDay() + 6) % 7;

  // Ngày Chủ nhật kết thúc tuần lịch chứa `d`
  const sundayOfWeek = (d) => { const r = new Date(d); r.setDate(r.getDate() + (6 - mondayIdx(d))); return r; };
  // Ngày Thứ 2 bắt đầu tuần lịch chứa `d`
  const mondayOfWeek = (d) => { const r = new Date(d); r.setDate(r.getDate() - mondayIdx(d)); return r; };

  // Danh sách mốc KẾT THÚC của từng tuần lịch (Chủ nhật), bắt đầu từ tuần lịch chứa cycleStart,
  // cho đến khi vượt quá cycleEnd.
  const weekEnds = [];
  let cur = sundayOfWeek(cycleStart);
  while (cur < cycleEnd) {
    weekEnds.push(new Date(cur));
    cur = new Date(cur); cur.setDate(cur.getDate() + 7);
  }
  weekEnds.push(new Date(cur)); // mốc tuần lịch cuối cùng (>= cycleEnd)

  // Nếu ngày 16 KHÔNG phải Thứ 2 → tuần lịch đầu tiên chỉ có vài ngày lẻ (16 → hết tuần đó).
  // Gộp mốc đầu tiên này vào mốc thứ 2 (bỏ mốc đầu) để thành "Tuần 1" đủ dài hơn.
  if (mondayIdx(cycleStart) !== 0 && weekEnds.length > 1) weekEnds.shift();

  // Nếu ngày 15 (cycleEnd) KHÔNG phải Chủ nhật → tuần lịch cuối cùng chỉ có vài ngày lẻ
  // (đầu tuần đó → 15). Gộp mốc áp chót vào mốc cuối (bỏ mốc áp chót) để thành "Tuần cuối" đủ dài hơn.
  if (mondayIdx(cycleEnd) !== 6 && weekEnds.length > 1) weekEnds.splice(weekEnds.length - 2, 1);

  // Luôn đảm bảo mốc cuối cùng = đúng cycleEnd (ngày 15), và không có mốc nào vượt quá phạm vi chu kỳ.
  return weekEnds.map(d => {
    if (d < cycleStart) return new Date(cycleStart);
    if (d > cycleEnd) return new Date(cycleEnd);
    return d;
  }).map((d,i,arr) => i === arr.length-1 ? new Date(cycleEnd) : d);
}

function collectDataDates(mk) {
  const m = DB[mk]; if (!m) return [];
  const all = new Set();
  (m.names || []).forEach(n => {
    const e = m.employees[n]; if (!e) return;
    Object.keys(e.days || {}).forEach(dt => all.add(dt));
    Object.keys(e.quotaDays || {}).forEach(dt => all.add(dt));
  });
  return [...all].sort();
}

// Snapshot / mốc tuần để buildPeriods:
//  · ≥2 snapshot từ upload tuần → giữ nguyên (W1…W5 theo lần upload).
//  · 0–1 snapshot (demo, sync thiếu, hoặc chỉ upload 1 file cả tháng) → TÁCH theo 4 tuần
//    cố định 16→15 dựa trên ngày có dữ liệu. Tránh gộp cả chu kỳ thành 1 cột "W1".
function getSnapshots(mk) {
  const m = DB[mk]; if (!m) return [];
  const uploaded = (m.snapshots || []).slice().sort();
  if (uploaded.length >= 2) return uploaded;

  const dataDates = collectDataDates(mk);
  if (!dataDates.length) return uploaded.length ? uploaded : [];

  const maxIso = dataDates[dataDates.length - 1];
  const fixed = fixedWeekEndDates(mk)
    .map(d => isoDate(d))
    .filter(iso => iso <= maxIso);
  if (!fixed.length) return [maxIso];
  // Nếu dữ liệu dừng giữa chừng tuần cuối (vd hết ngày 10 trong khi W4 = 15) → thêm mốc maxIso
  if (fixed[fixed.length - 1] < maxIso) fixed.push(maxIso);
  return fixed;
}

// Build period objects for display: each period is cumulative from cycle-start to that snapshot.
// weekNum = thứ tự tuần (W1, W2, …). Label hiện KHOẢNG NGÀY RIÊNG của tuần đó (không luỹ kế).
function buildPeriods(mk) {
  const snaps = getSnapshots(mk);
  if (!snaps.length) return [];
  const cycleStart = cycleStartOf(mk);
  return snaps.map((snapIso, i) => {
    const end = new Date(snapIso + 'T00:00:00');
    const isLast = i === snaps.length - 1;
    const weekNum = i + 1;
    let rangeStart = cycleStart;
    if (i > 0) {
      rangeStart = new Date(snaps[i - 1] + 'T00:00:00');
      rangeStart.setDate(rangeStart.getDate() + 1);
    }
    const dateRange = `${pad2(rangeStart.getDate())}/${pad2(rangeStart.getMonth()+1)}-${pad2(end.getDate())}/${pad2(end.getMonth()+1)}`;
    const label = `W${weekNum} · ${dateRange}`;
    return { start: cycleStart, end, label, isLast, snapIso, weekNum };
  });
}
function pad2(n){ return String(n).padStart(2,'0'); }

// Trả về khoảng ngày RIÊNG của 1 tuần (không tính luỹ kế từ ngày 16) — dùng cho Đi trễ tab "Theo tuần".
// Tuần đầu tiên (idx=0): từ ngày 16 (cycleStart) đến hết tuần đó. Các tuần sau: từ ngay-sau-tuần-trước đến hết tuần đó.
function getWeekOnlyRange(periods, idx) {
  if (!periods.length || idx < 0 || idx >= periods.length) return null;
  const period = periods[idx];
  if (idx === 0) return { start: period.start, end: period.end };
  const prevEnd = periods[idx-1].end;
  const start = new Date(prevEnd);
  start.setDate(start.getDate() + 1);
  return { start, end: period.end };
}

// Sum OT hours for an employee within a date range [start,end] inclusive.
// Tối ưu hiệu năng: so sánh CHUỖI ISO (YYYY-MM-DD) thay vì tạo `new Date()` cho từng entry —
// vì key ngày đã ở dạng ISO nên so sánh chuỗi cho kết quả CHÍNH XÁC như so sánh Date, nhưng nhanh
// hơn nhiều lần (không tốn chi phí tạo object Date) — quan trọng khi có hàng trăm NV × nhiều tháng.
function sumDaysInRange(daysObj, start, end) {
  if (!daysObj) return 0;
  const startIso = typeof start === 'string' ? start : isoDate(start);
  const endIso = typeof end === 'string' ? end : isoDate(end);
  let sum = 0;
  for (const dt in daysObj) {
    if (dt >= startIso && dt <= endIso) sum += daysObj[dt];
  }
  return sum;
}
// OT của 1 NGÀY = MAX(0, giờ làm − giờ chuẩn của ngày đó), chính xác tới phút. KHÔNG bù trừ giữa các ngày
// (đi trễ/về sớm/nghỉ không làm giảm OT của ngày khác). Mọi tổng hợp (tuần/kỳ/biểu đồ/chi tiết NV) đều dùng hàm này.
function dayOtH(worked, quota) { return Math.round(Math.max(0, (worked || 0) - (quota || 0)) * 60) / 60; }
// Tổng OT của NV trong khoảng ngày [startIso, endIso] (bỏ trống = cả kỳ) — cộng OT từng ngày.
function otSumRange(e, startIso, endIso) {
  const d = e.days || {}, q = e.quotaDays || {}; let mins = 0;
  for (const k in d) { if (startIso && k < startIso) continue; if (endIso && k > endIso) continue; mins += Math.round(dayOtH(d[k], q[k]) * 60); }
  return mins / 60;
}
// Hiển thị giờ dạng "2h15p" (đúng tới phút). 0 → "0h"; tròn giờ → "2h".
function fmtH(x) {
  const n = Number(x); if (!isFinite(n)) return String(x);
  const t = Math.round(Math.abs(n) * 60), h = Math.floor(t / 60), m = t % 60;
  return (n < 0 && t ? '-' : '') + (m ? (h ? h + 'h' + String(m).padStart(2, '0') + 'p' : m + 'p') : h + 'h');
}
// Total OT for an employee record — cộng OT từng ngày (không bù trừ giữa các ngày).
function totalOf(e) { return otSumRange(e); }
// Tổng phần OT phát sinh SAU 22:00 (Night OT) — chỉ để theo dõi riêng, đã nằm sẵn trong totalOf() ở trên.
function nightTotalOf(e) {
  return Object.values(e.nightDays || {}).reduce((a,b)=>a+b,0);
}

function fmtCompanyMK(mk) {
  const [y,m] = mk.split('-').map(Number);
  let startMonth = m - 1, startYear = y;
  if (startMonth < 1) { startMonth = 12; startYear--; }
  return `16/${String(startMonth).padStart(2,'0')} - 15/${String(m).padStart(2,'0')}/${y}`;
}

// ============================================================
//  STORAGE
// ============================================================
function saveDB(triggerAuto = true) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB)); } catch(e) {}
  cloudTouch();
  if (!window.CLOUD_ON && triggerAuto && AUTO_SYNC && SYNC_URL) syncSave();
}
function loadDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      DB = JSON.parse(raw);
      migrateOldFormat();
      return true;
    }
  } catch(e) {}
  return false;
}

// Migrate legacy data that used employees[name].weeks = [w1,w2,w3,w4] (no per-day storage)
function migrateOldFormat() {
  Object.keys(DB).forEach(mk => {
    const m = DB[mk];
    if (!m || !m.names) return;
    if (!m.snapshots) m.snapshots = [];
    m.names.forEach(n => {
      const e = m.employees[n];
      if (!e) return;
      if (!e.days && Array.isArray(e.weeks)) {
        // Spread each weekly total across 7 days starting at the cycle start + week offset
        const cycleStart = cycleStartOf(mk);
        e.days = {};
        e.weeks.forEach((wTotal, wi) => {
          if (!wTotal) return;
          const segStart = new Date(cycleStart);
          segStart.setDate(segStart.getDate() + wi*7);
          // put the whole week total on the first day of the segment (simplest safe migration)
          e.days[isoDate(segStart)] = Math.round(wTotal*100)/100;
        });
        delete e.weeks;
      }
      if (!e.days) e.days = {};
    });
    if (!m.snapshots.length) {
      const allDates = new Set();
      m.names.forEach(n => Object.keys(m.employees[n].days||{}).forEach(dt=>allDates.add(dt)));
      if (allDates.size) m.snapshots = [[...allDates].sort().pop()];
    }
  });
}

// ============================================================
//  DEPT / COMPARE SUB-TABS
// ============================================================
let deptTab = 'week';    // 'week' | 'month'
let deptPeriodIdx = null; // selected period in week view
let cmpTab = 'week';     // 'week' | 'month'

function setDashTab(tab) {
  dashTab = tab;
  document.getElementById('dashTabWeek').classList.toggle('active',  tab==='week');
  document.getElementById('dashTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('dashTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('dashTabYear').classList.toggle('active', tab==='year');
  document.getElementById('dashWeekBar').style.display = tab==='week' ? 'flex' : 'none';
  renderDash();
  scheduleChartResize();
}

function setDeptTab(tab) {
  deptTab = tab;
  document.getElementById('deptTabWeek').classList.toggle('active', tab==='week');
  document.getElementById('deptTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('deptTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('deptTabYear').classList.toggle('active', tab==='year');
  document.getElementById('deptWeekBar').style.display = tab==='week' ? 'flex' : 'none';
  renderDept();
  scheduleChartResize();
}

function setCmpTab(tab) {
  cmpTab = tab;
  document.getElementById('cmpTabWeek').classList.toggle('active',  tab==='week');
  document.getElementById('cmpTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('cmpTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('cmpTabYear').classList.toggle('active', tab==='year');
  document.getElementById('cmp-week').style.display    = tab==='week'    ? 'block' : 'none';
  document.getElementById('cmp-month').style.display   = tab==='month'   ? 'block' : 'none';
  document.getElementById('cmp-quarter').style.display = (tab==='quarter'||tab==='year') ? 'block' : 'none';
  const monthRow = document.getElementById('cmpMonthSelRow');
  if (monthRow) monthRow.style.display = (tab === 'quarter' || tab === 'year') ? 'none' : 'flex';
  if (tab === 'week') renderCompareWeek();
  else if (tab === 'quarter' || tab === 'year') periodRun(tab, 'cmp-quarter', renderCompareQuarter);
  else renderCompareMonth();
  scheduleChartResize();
}

// Đổi tháng trên dropdown dùng chung — render đúng tab đang mở (Tuần hoặc Tháng).
function onCmpMonthChange() {
  if (cmpTab === 'week') renderCompareWeek();
  else if (cmpTab === 'month') renderCompareMonth();
}

let lateTab = 'month';
function setLateTab(tab) {
  lateTab = tab;
  document.getElementById('lateTabWeek').classList.toggle('active', tab==='week');
  document.getElementById('lateTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('lateTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('lateTabYear').classList.toggle('active', tab==='year');
  document.getElementById('lateTabOff').classList.toggle('active', tab==='off');
  document.getElementById('late-off').style.display = tab==='off' ? 'block' : 'none';
  document.getElementById('late-week').style.display    = tab==='week'    ? 'block' : 'none';
  document.getElementById('late-month').style.display   = tab==='month'   ? 'block' : 'none';
  document.getElementById('late-quarter').style.display = (tab==='quarter'||tab==='year') ? 'block' : 'none';
  if (tab === 'off') { if (typeof renderOffDay === 'function') renderOffDay(); scheduleChartResize(); return; }
  if (tab === 'quarter' || tab === 'year') periodRun(tab, 'late-quarter', renderLateQuarter);
  else if (tab === 'week') renderLateWeek();
  else renderLate();
  scheduleChartResize();
}

// ============================================================
//  NAVIGATION
// ============================================================
// ============================================================
//  THEME TOGGLE (sáng/tối, lưu lựa chọn của người dùng)
// ============================================================
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.innerHTML = t === 'dark'
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
    : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>';
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme')
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('ot_theme', next); } catch(e) {}
}
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem('ot_theme'); } catch(e) {}
  if (saved === 'dark' || saved === 'light') applyTheme(saved);
})();

function goPage(p, deptFilter, keepProjectFilter) {
  // Chặn vào Cài đặt nếu không phải Admin — kể cả khi gọi trực tiếp qua code, không chỉ ẩn nút.
  if (p === 'settings' && !isAdmin()) {
    toast('⚠️ Chỉ Admin mới vào được mục Cài đặt. Bấm vào tên app để đổi vai trò.');
    return;
  }
  if (!pageAllowed(p === 'roster' ? 'catalog' : p)) { toast('🔒 Bạn chưa được cấp quyền vào mục này. Liên hệ Admin.'); return; }
  document.body.dataset.page = p;
  if (p === 'roster') { if (!isManager()) { toast('🔒 Danh sách nhân viên HCM chỉ dành cho Quản lý và Admin.'); return; } catTab = 'staff'; p = 'catalog'; document.body.dataset.page = p; }
  if (p === 'manpower' && !canSeeManpower()) {
    toast('🔒 Mục Manpower đang khoá — chỉ Admin xem được.');
    return;
  }
  const dashGroup = ['dash','dept','compare','late','wlb'];
  document.querySelectorAll('.pg').forEach(x => x.classList.remove('show'));
  document.querySelectorAll('.nt[data-page]').forEach(x => x.classList.remove('active'));
  document.querySelectorAll(`.nt[data-page="${p}"]`).forEach(x => x.classList.add('active'));
  { const lb = document.querySelector(`.sb-nav .nt[data-page="${p}"] .nt-vi`), le = document.querySelector(`.sb-nav .nt[data-page="${p}"] .nt-en`), tt = document.getElementById('thTitle'); if (tt && lb) tt.innerHTML = lb.textContent + (le ? ` <span class="th-en">/ ${le.textContent}</span>` : ''); }
  if (dashGroup.includes(p)) {
    goSub(p);
    return;
  }
  const pg = document.getElementById('pg-' + p);
  if (pg) pg.classList.add('show');
  if (p === 'settings')  { renderSavedMonths(); renderSyncPage(); }
  if (p === 'report') { populateReportSelectors(); }
  if (p === 'action') renderActionPlan();
  if (p === 'manpower') { if (typeof mpSetTab === 'function') mpSetTab(window.mpTab || 'main'); else if (typeof renderManpower === 'function') renderManpower(); }
  if (p === 'catalog' && typeof renderCatalog === 'function') renderCatalog();
  if (p === 'pudelivery' && typeof renderPuDelivery === 'function') renderPuDelivery();
  if (p === 'progress' && typeof renderProgress === 'function') renderProgress();
  if (p === 'interview' && typeof ivShow === 'function') ivShow();
  if (p === 'employees') {
    if (!keepProjectFilter) empProjectFilter = null; // điều hướng bình thường (không phải từ Action Plan) → bỏ lọc dự án cũ
    if (deptFilter) {
      const empDF = document.getElementById('empDeptFilter');
      // Đảm bảo select đã có option của phòng ban này trước khi gán giá trị
      if (empDF && ![...empDF.options].some(o => o.value === deptFilter)) {
        empDF.innerHTML += `<option value="${deptFilter}">${deptFilter}</option>`;
      }
      if (empDF) empDF.value = deptFilter;
    }
    renderEmployeeList();
  }
  scheduleChartResize();
}

function goSub(p) {
  ['dash','dept','compare','late','wlb'].forEach(x => {
    const el = document.getElementById('pg-' + x);
    if (el) el.classList.remove('show');
  });
  const pg = document.getElementById('pg-' + p);
  if (pg) pg.classList.add('show');
  // QUAN TRỌNG: phải re-render lại biểu đồ MỖI LẦN điều hướng vào 1 trang (kể cả 'dash') —
  // nếu chỉ hiện lại trang bằng CSS mà không gọi lại hàm render, biểu đồ nào từng được build
  // trong lúc trang đó đang ẩn (display:none) sẽ bị Chart.js đo kích thước = 0×0 và render TRẮNG
  // mãi mãi (Chart.js không tự đo lại khi container chuyển từ ẩn sang hiện). Đây là nguyên nhân
  // gốc gây ra hiện tượng "biểu đồ Dashboard trắng sau khi Update data ở trang khác".
  if (p === 'dash')    renderDash();
  if (p === 'dept')    renderDept();
  if (p === 'compare') renderCompare();
  if (p === 'late')    { if (lateTab === 'off') renderOffDay(); else if (lateTab === 'quarter' || lateTab === 'year') periodRun(lateTab, 'late-quarter', renderLateQuarter); else if (lateTab === 'week') renderLateWeek(); else renderLate(); }
  if (p === 'wlb')     { renderWlbSummary(); renderWlb(); }
  // Lưới an toàn cuối cùng: dù render function ở trên có tính đúng kích thước hay không, ép TẤT
  // CẢ chart hiện có đo lại kích thước thật ngay khi trang này đã thực sự hiện ra trên màn hình.
  scheduleChartResize();
}

// ============================================================
//  DATA HELPERS
// ============================================================
function getAllDepts() {
  const s = new Set();
  Object.values(DB).forEach(m => Object.keys(m.depts || {}).forEach(d => s.add(d)));
  return [...s].sort();
}

// Dùng riêng cho trang WLB: gộp tên phòng ban từ CẢ 2 nguồn (OT + Off Day).
// getAllDepts() gốc chỉ lấy từ OT (dùng cho Dashboard/OT phòng ban để khớp đúng dữ liệu OT thuần) —
// nhưng ở WLB nếu chỉ dùng danh sách đó, phòng ban nào chỉ xuất hiện trong file Off Day
// (tên hơi khác, hoặc NV đó chưa có OT tháng này) sẽ bị rớt khỏi bảng dù có dữ liệu.
// YÊU CẦU: WLB giờ chỉ tính cho 2 phòng HCM-EC (gồm các dự án) và S-ED — không hiển thị/tính cho
// các phòng khác (S-AD, S-AZ, S-PD, S-PU, S-QC) nữa dù có dữ liệu Off Day/OT của các phòng đó.
// v2026.150 (quy định mới): WLB chỉ tính nhóm "HCM - Project" = Project Base + CS (các NV thuộc dự án, phòng HCM-EC).
// Khối văn phòng (S-EC/HCM-EC chưa thuộc dự án, S-ED, S-QC, S-PU, S-PD, S-AZ) KHÔNG tính WLB.
const WLB_ALLOWED_DEPTS = ['HCM-EC'];
const wlbDeptLabel = d => d === 'HCM-EC' ? 'HCM - Project (Project Base + CS)' : d;
function getAllDeptsForWlb() {
  const s = new Set(getAllDepts());
  Object.values(OFF_DB).forEach(m => Object.keys(m.depts || {}).forEach(d => { if (d) s.add(d); }));
  wlbXlsAllDepts().forEach(d => s.add(d));
  return [...s].filter(d => WLB_ALLOWED_DEPTS.includes(d)).sort();
}

// Get totals for employees in month `mk`, cumulative up to period index `pIdx` (default: last/latest period).
// Returns { name, dept, total } per employee — `total` = MAX(0, tổng giờ đã làm − tổng giờ tiêu chuẩn)
// cộng dồn từ đầu chu kỳ (16) đến hết period đang xét — đúng công thức lấy từ file Excel VBA gốc.
// Khi đang ở tab "Theo tuần", thay .total/.nightTotal (luỹ kế) bằng .deltaTotal/.deltaNightTotal
// (chỉ riêng tuần đang xem, KHÔNG cộng dồn từ ngày 16) — áp dụng cho Dashboard & Danh sách NV OT.
// Tab "Theo tháng" giữ nguyên luỹ kế như cũ (không gọi hàm này).
function applyWeekDelta(totals) {
  // Giữ lại tổng LŨY KẾ gốc (từ ngày 16 đến hết tuần đang xem) dưới tên cumulativeTotal, TRƯỚC
  // khi ghi đè total = deltaTotal (chỉ riêng tuần đó) — để nơi nào cần "tổng lũy kế các tuần"
  // (như biểu đồ % Giới hạn KPI/Chi trả) vẫn lấy được đúng số, không bị mất sau bước này.
  return totals.map(t => ({ ...t, cumulativeTotal: t.total, total: t.deltaTotal, nightTotal: t.deltaNightTotal }));
}

function getTotals(mk, deptFilter = '__all__', pIdx = null) {
  const m = DB[mk]; if (!m) return [];
  const periods = buildPeriods(mk);
  if (!periods.length) return [];
  const idx = (pIdx === null || pIdx < 0 || pIdx >= periods.length) ? periods.length-1 : pIdx;
  const period = periods[idx];
  // Tính sẵn chuỗi ISO ranh giới MỘT LẦN cho cả lượt gọi (không phải mỗi nhân viên) — vì
  // period.start/end giống nhau cho mọi NV, tránh gọi isoDate() lặp lại hàng trăm lần không cần thiết.
  const startIso = isoDate(period.start), endIso = isoDate(period.end);
  // Cửa sổ NGÀY RIÊNG của tuần đang xét (sau hết tuần trước → hết tuần này) — dùng cho deltaTotal.
  // Tránh công thức cũ max(0, OT_luỹ_kế_n − OT_luỹ_kế_n−1) khiến W4 = 0 khi quota đuổi kịp giờ làm
  // dù tuần đó vẫn có giờ OT thật (phần OT bị dồn sang W5).
  const weekRange = getWeekOnlyRange(periods, idx);
  const weekStartIso = weekRange ? isoDate(weekRange.start) : startIso;
  const weekEndIso = weekRange ? isoDate(weekRange.end) : endIso;
  const sumIso = (obj, s, e) => { let sum=0; for (const k in obj) { if (k>=s && k<=e) sum+=obj[k]; } return sum; };
  return m.names
    .filter(n => deptFilter === '__all__' || m.employees[n]?.dept === deptFilter)
    .map(n => {
      const e = m.employees[n];
      const days = e.days || {};
      const quotaDays = e.quotaDays || {};
      const nightDays = e.nightDays || {};
      const tot = otSumRange(e, startIso, endIso);
      const nightTot = Math.round(sumIso(nightDays, startIso, endIso)*60)/60;
      // OT / Night PHÁT SINH RIÊNG trong đúng cửa sổ tuần (không trừ luỹ kế).
      const deltaTotal = otSumRange(e, weekStartIso, weekEndIso);
      const deltaNightTotal = Math.round(sumIso(nightDays, weekStartIso, weekEndIso)*60)/60;
      return { name: n, dept: e.dept, staffCode: e.staffCode || '', total: tot, nightTotal: nightTot, deltaTotal, deltaNightTotal };
    });
}

function updateSelects() {
  const depts = getAllDepts();
  const opts = '<option value="__all__">Tất cả phòng ban / All depts</option>' +
    depts.map(d => `<option value="${d}">${d}</option>`).join('');
  document.getElementById('deptFilterDash').innerHTML = opts;
  document.getElementById('deptSel').innerHTML = opts;
  const empDF = document.getElementById('empDeptFilter');
  if (empDF) empDF.innerHTML = opts;
  const keys = Object.keys(DB).sort();
  const mOpts = keys.map(mk => `<option value="${mk}" title="${fmtCompanyMK(mk)}">${fmtMK(mk)}</option>`).join('');
  const dms = document.getElementById('deptMonthSel'), dPrev = dms.value;
  dms.innerHTML = mOpts || '<option>Chưa có dữ liệu</option>';
  // Mặc định luôn là THÁNG MỚI NHẤT (không để về tháng đầu tiên); giữ lựa chọn người dùng nếu còn hợp lệ
  if (keys.includes(dPrev)) dms.value = dPrev;
  else if (activeMK && keys.includes(activeMK)) dms.value = activeMK;
  else if (keys.length) dms.value = keys[keys.length - 1];
}

// Parse "H:MM" or "HH:MM" time string -> minutes since midnight. Returns null if invalid.
function timeToMinutes(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    // Excel time fraction (0..1) or full datetime serial
    const frac = val % 1;
    return Math.round(frac * 24 * 60);
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return parseInt(m[1],10)*60 + parseInt(m[2],10);
}

// ── Danh sách ngày nghỉ lễ/Tết do công ty ban hành (theo lịch nghỉ chính thức 2026) ──
// Cập nhật mỗi năm theo thông báo lịch nghỉ mới của công ty. Vào các ngày này,
// OT được tính từ 8:00 sáng (toàn bộ thời gian làm việc được xem là OT theo quy định).
// Lưu ý: các ngày Chủ nhật chỉ ghi chú "Weekend day" (nghỉ tuần bình thường, không phải
// ngày nghỉ lễ riêng) KHÔNG đưa vào danh sách này — vẫn áp dụng quy tắc CN thông thường (cutoff 17:00).
const VN_HOLIDAYS = new Set([
  // 2026 — theo lịch nghỉ lễ/Tết công ty ban hành
  '2026-01-01', // Thu — Tết Dương lịch (Calendar New Year)
  '2026-02-14', // Sat — 27th Lunar New Year (*)
  '2026-02-16', // Mon — 29th Lunar New Year, ngày nghỉ bù do Tết trùng thứ 7 1/2/2025 (*)
  '2026-02-17', // Tue — Mùng 1 Tết
  '2026-02-18', // Wed — Mùng 2 Tết
  '2026-02-19', // Thu — Mùng 3 Tết
  '2026-02-20', // Fri — Mùng 4 Tết
  '2026-02-21', // Sat — 5th Lunar New Year (*)
  '2026-04-25', // Sat (*)
  '2026-04-27', // Mon — nghỉ bù Giỗ Tổ Hùng Vương (trùng CN 26/4)
  '2026-04-30', // Thu — Ngày Chiến thắng (Victory Day)
  '2026-05-01', // Fri — Quốc tế Lao động (Labor Day)
  '2026-05-02', // Sat (*)
  '2026-09-01', // Tue — Quốc khánh (Independence Day)
  '2026-09-02', // Wed — Quốc khánh (Independence Day, 2 ngày theo Luật LĐ 2019)
]);
function isVNHoliday(iso) { return !!iso && VN_HOLIDAYS.has(iso); }

// ============================================================
//  CÔNG THỨC TÍNH OT — theo đúng file Excel VBA (macro WT2 / New_Over_Hour) do công ty dùng trước đây.
//  OT (cả kỳ) = MAX(0, Tổng giờ ĐÃ LÀM trong kỳ − Tổng giờ TIÊU CHUẨN trong kỳ)
//  Đây là công thức TỔNG HỢP (không phải "quá X giờ mỗi ngày mới tính OT" như bản cũ) — mỗi ngày chỉ
//  đóng góp "giờ đã làm" (đã trừ giờ nghỉ trưa 12h-13h) và "giờ tiêu chuẩn" (8h/4h/0h theo loại ngày),
//  OT thực sự chỉ lộ ra ở phần CHÊNH LỆCH cộng dồn cả kỳ.
// ============================================================

// Làm tròn giờ (dạng phút) theo đúng cách file Excel: làm tròn LÊN 15 phút, rồi làm tròn XUỐNG 30 phút.
// Ví dụ: 7:32 → (làm tròn lên 15p) 7:45 → (làm tròn xuống 30p) 7:30.
function roundToHalfHourVBA(mins) {
  const upQuarter = Math.ceil(mins / 15) * 15;
  return Math.floor(upQuarter / 30) * 30;
}

// Tính "giờ đã làm" trong 1 ngày (đã trừ giờ nghỉ trưa 12h-13h) + phần OT sau 22h (theo dõi riêng).
// CẬP NHẬT theo yêu cầu: KHÔNG tính giờ đến sớm trước 8:00 nữa (trước đây có tính, khớp macro VBA
// gốc, nhưng gây OT "ảo" nếu NV có thói quen đến sớm không chủ ý làm thêm giờ). Giờ vào được "khoá"
// tối thiểu ở mốc 8:00 — đến sớm bao nhiêu cũng không cộng thêm giờ làm, chỉ tính từ 8:00 trở đi.
// OT chỉ thực sự "lộ ra" từ phần về TRỄ sau giờ tan làm (VD: về sau 17:00 với ngày thường).
//   · Thiếu 1 TRONG 2 (thiếu giờ vào HOẶC thiếu giờ ra) → ngày đó đóng góp 0 GIỜ LÀM — KHÔNG có giả định
//     8:00/17:00 nào cả. Quota (8h/4h) của ngày đó vẫn được tính bình thường.
//   · Chỉ khi CÓ ĐỦ CẢ giờ vào và giờ ra mới tính giờ làm thực tế của ngày đó.
const WORKDAY_START = 8 * 60; // 8:00 — mốc sớm nhất được tính, đến trước mốc này không cộng thêm
function computeDayWorked(inVal, outVal, iso) {
  const inM = timeToMinutes(inVal);
  const outM = timeToMinutes(outVal);
  if (inM === null || outM === null) return { worked: 0, night: 0 }; // thiếu 1 trong 2 → 0 giờ làm, đúng theo file gốc

  const inR = Math.max(inM, WORKDAY_START);   // khoá tối thiểu 8:00 — đến sớm hơn không tính. KHÔNG làm tròn: tính đúng từng phút
  const outR = outM;

  // Giờ đã làm (phút) = [vào → 12:00] + [13:00 (hoặc giờ vào nếu muộn hơn) → ra]  (nghỉ trưa 12:00–13:00)
  const morning = Math.max(0, Math.min(12 * 60, outR) - inR);
  const afternoon = Math.max(0, outR - Math.max(13 * 60, inR));
  const worked = Math.round((morning + afternoon) / 60 * 10000) / 10000;   // giờ (thập phân), chính xác tới phút

  // OT sau 22h — chỉ để theo dõi riêng (không trừ/cộng vào công thức chính ở trên).
  const NIGHT_START = 22 * 60;
  const night = outR > NIGHT_START ? Math.round((outR - NIGHT_START) / 60 * 10000) / 10000 : 0;

  return { worked, night };
}

// Giờ tiêu chuẩn (quota) của 1 ngày theo loại ngày — LUÔN cộng dồn dù ngày đó có đi làm hay không
// (nghỉ không phép/không chấm công vẫn tính đủ giờ tiêu chuẩn, làm giảm OT tháng đó — đúng theo file gốc).
// NGOẠI LỆ đã sửa so với file gốc: ngày lễ/Tết được MIỄN quota (0h) — vì công thức gốc không làm việc
// này, khiến người NGHỈ đúng ngày lễ bị kéo tụt OT cả tháng một cách bất hợp lý (còn người VẪN ĐI LÀM
// ngày lễ thì không bị ảnh hưởng, vì giờ làm hôm đó vẫn được tính OT 100% như cũ — xem computeDayWorked).
function getDayQuota(iso) {
  if (isVNHoliday(iso)) return 0; // ngày lễ: miễn quota, dù rơi vào thứ mấy
  const dow = new Date(iso + 'T00:00:00').getDay(); // 0=CN, 6=T7
  if (dow === 0) return 0;   // Chủ nhật
  if (dow === 6) return 4;   // Thứ 7
  return 8;                  // Thứ 2 - Thứ 6
}

// Lưu giờ vào/ra GỐC của từng ngày (phút trong ngày, dạng "496-1031"; thiếu giờ → để trống) để màn hình chi tiết
// hiển thị đúng như file Excel và giải thích cách tính OT.
function ioPut(e, iso, inV, outV) {
  const a = timeToMinutes(inV), b = timeToMinutes(outV);
  e.io = e.io || {};
  if (a === null && b === null) delete e.io[iso];
  else e.io[iso] = (a === null ? '' : a) + '-' + (b === null ? '' : b);
}

// Parse dd/mm/yyyy date string used in the checkin-out header row
function parseDDMMYYYY(s) {
  if (!s) return null;
  const str = String(s).trim();
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return new Date(`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`);
}

// Detect & parse the "Bảng theo dõi chấm công" checkin-out timesheet format.
// Returns true if handled, false if format not recognized.
function tryParseCheckinOutFormat(ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:null});
  if (aoa.length < 5) return false;

  // Header rows: row index 1 = column titles, row index 2 = dates, row index 3 = In/Out labels
  const titleRow = aoa[1] || [];
  const dateRow  = aoa[2] || [];
  const inOutRow = aoa[3] || [];

  // Find required columns by header name
  const nameCol  = titleRow.findIndex(c => /họ tên|ho ten|name/i.test(String(c||'')));
  const deptCol  = titleRow.findIndex(c => /phòng\/?ban|phong ban|department|dept/i.test(String(c||'')));
  const codeCol  = titleRow.findIndex(c => /staff\s*code|employee\s*(id|code)|emp\s*(id|code)|mã\s*nv\b|mã\s*nh[âa]n\s*vi[êe]n|ma\s*nv\b|ma\s*nhan\s*vien|msnv|staff\s*id/i.test(String(c||'')));
  if (nameCol < 0 || deptCol < 0) return false;

  // Find the starting column of the date grid (first column with a dd/mm/yyyy value in dateRow)
  let dateStart = -1;
  for (let c = 0; c < dateRow.length; c++) {
    if (parseDDMMYYYY(dateRow[c])) { dateStart = c; break; }
  }
  if (dateStart < 0) return false;

  // Only include these HCM departments
  const ALLOWED_DEPTS = new Set(['HCM-EC','S-EC','S-AD','S-ED','S-QC','S-PU','S-PD','S-AZ']);

  // Build list of {inCol, outCol, isoDate, monthKey} for each "In" column (pairs In/Out)
  const dayCols = [];
  for (let c = dateStart; c < dateRow.length; c++) {
    const d = parseDDMMYYYY(dateRow[c]);
    if (!d) continue;
    const label = String(inOutRow[c] || '').trim().toLowerCase();
    if (label !== 'in') continue; // only anchor on "In" columns; Out is c+1
    dayCols.push({ inCol:c, outCol:c+1, iso:isoDate(d), monthKey:companyMonthKeyOf(d) });
  }
  if (!dayCols.length) return false;

  let cnt = 0;
  const months = new Set();
  const monthMaxIso = {}; // mk -> max iso date seen in this upload
  const lateMonths = new Set(); // mk -> months touched by auto-derived late tracking

  for (let r = 4; r < aoa.length; r++) {
    const row = aoa[r];
    if (!row) continue;
    const name = row[nameCol];
    if (!name || !String(name).trim()) continue;
    const dept = String(row[deptCol] || 'Chưa phân loại').trim();
    if (!window.SITE_HN && !ALLOWED_DEPTS.has(dept)) continue;
    const staffCode = codeCol >= 0 ? String(row[codeCol] || '').trim() : '';

    dayCols.forEach(dc => {
      const wResult = computeDayWorked(row[dc.inCol], row[dc.outCol], dc.iso);
      const quota = getDayQuota(dc.iso);
      const mk = dc.monthKey;
      if (!DB[mk]) DB[mk] = { employees:{}, names:[], depts:{}, snapshots:[] };
      if (!DB[mk].employees[name]) {
        DB[mk].employees[name] = { days:{}, quotaDays:{}, nightDays:{}, dept, staffCode };
        DB[mk].names.push(name);
      }
      if (staffCode) DB[mk].employees[name].staffCode = staffCode;
      if (!DB[mk].employees[name].nightDays) DB[mk].employees[name].nightDays = {};
      if (!DB[mk].employees[name].quotaDays) DB[mk].employees[name].quotaDays = {};
      // days[iso] giờ lưu GIỜ ĐÃ LÀM trong ngày (không phải OT trực tiếp nữa) — OT = tổng giờ làm − tổng quota cả kỳ.
      if (wResult.worked > 0) {
        DB[mk].employees[name].days[dc.iso] = wResult.worked;
        cnt++;
      } else {
        delete DB[mk].employees[name].days[dc.iso];
      }
      // Quota luôn được ghi nhận (kể cả ngày không đi làm) — đúng theo công thức gốc.
      DB[mk].employees[name].quotaDays[dc.iso] = quota;
      ioPut(DB[mk].employees[name], dc.iso, row[dc.inCol], row[dc.outCol]);
      if (wResult.night > 0) {
        DB[mk].employees[name].nightDays[dc.iso] = wResult.night;
      } else {
        delete DB[mk].employees[name].nightDays[dc.iso];
      }
      DB[mk].employees[name].dept = dept;
      if (!DB[mk].depts[dept]) DB[mk].depts[dept] = [];
      if (!DB[mk].depts[dept].includes(name)) DB[mk].depts[dept].push(name);
      months.add(mk);
      if (!monthMaxIso[mk] || dc.iso > monthMaxIso[mk]) monthMaxIso[mk] = dc.iso;

      // Auto-derive "đi trễ" (late arrival) from the same In/Out columns — no separate upload needed.
      // CHỈ áp dụng Thứ 2 - Thứ 6 (Sat/Sun không tính đi trễ, kể cả nếu có giờ chấm công hôm đó).
      const dowForLate = new Date(dc.iso + 'T00:00:00').getDay(); // 0=CN, 6=T7
      const isWeekdayForLate = dowForLate >= 1 && dowForLate <= 5;
      if (typeof LATE_ALLOWED_DEPTS !== 'undefined' && LATE_ALLOWED_DEPTS.has(dept) && isWeekdayForLate) {
        const lateM = computeLateMinutes(row[dc.inCol]);
        if (!LATE_DB[mk]) LATE_DB[mk] = { employees:{}, names:[], depts:{} };
        if (!LATE_DB[mk].employees[name]) {
          LATE_DB[mk].employees[name] = { days:{}, dept, code: staffCode };
          LATE_DB[mk].names.push(name);
        }
        if (lateM > 0) LATE_DB[mk].employees[name].days[dc.iso] = lateM;
        else delete LATE_DB[mk].employees[name].days[dc.iso];
        LATE_DB[mk].employees[name].dept = dept;
        if (staffCode) LATE_DB[mk].employees[name].code = staffCode;
        if (!LATE_DB[mk].depts[dept]) LATE_DB[mk].depts[dept] = [];
        if (!LATE_DB[mk].depts[dept].includes(name)) LATE_DB[mk].depts[dept].push(name);
        lateMonths.add(mk);
      } else if (typeof LATE_ALLOWED_DEPTS !== 'undefined' && LATE_ALLOWED_DEPTS.has(dept) && !isWeekdayForLate) {
        // Đảm bảo dữ liệu cũ (nếu re-upload đè lên) không còn sót ngày cuối tuần bị ghi nhận nhầm trước đây.
        if (LATE_DB[mk] && LATE_DB[mk].employees[name]) delete LATE_DB[mk].employees[name].days[dc.iso];
      }
    });
  }

  if (!months.size) return false;

  // Record a snapshot marker = the latest date covered by this upload, per month
  months.forEach(mk => {
    if (!DB[mk].snapshots) DB[mk].snapshots = [];
    const maxIso = monthMaxIso[mk];
    if (maxIso && !DB[mk].snapshots.includes(maxIso)) {
      DB[mk].snapshots.push(maxIso);
      DB[mk].snapshots.sort();
    }
  });

  return { ok:true, cnt, months, lateMonths };
}

// ============================================================
//  FILE HANDLING
// ============================================================
function readFileAsBinary(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('read error'));
    reader.readAsBinaryString(file);
  });
}

// Fallback parser: simple format with Tên NV / Phòng Ban / Ngày / Giờ OT columns.
// No side effects — just mutates DB and returns a summary, same contract as tryParseCheckinOutFormat.
function tryParseSimpleFormat(ws) {
  const rows = XLSX.utils.sheet_to_json(ws);
  let cnt = 0;
  const months = new Set();
  const monthMaxIso = {};
  rows.forEach(row => {
    const vals = Object.values(row);
    const name = row['Tên NV'] || row['Ho ten'] || row['Name'] || vals[0];
    const dept = String(row['Phòng Ban'] || row['Phong Ban'] || row['Department'] || row['Dept'] || 'Chưa phân loại').trim();
    const date = row['Ngày'] || row['Date'] || vals[2] || vals[1];
    const ot   = parseFloat(row['Giờ OT'] || row['OT'] || row['Hours'] || vals[3]) || 0;
    const sc   = String(row['Staff Code'] || row['StaffCode'] || row['Mã NV'] || row['Mã nhân viên'] || row['Ma nhan vien'] || row['MSNV'] || '').trim();
    if (!name || !date) return;
    const mk = companyMonthKeyOf(date); if (!mk) return;
    const iso = isoDateOf(date); if (!iso) return;
    if (!DB[mk]) DB[mk] = { employees:{}, names:[], depts:{}, snapshots:[] };
    if (!DB[mk].employees[name]) {
      DB[mk].employees[name] = { days:{}, dept, staffCode: sc };
      DB[mk].names.push(name);
    }
    if (sc) DB[mk].employees[name].staffCode = sc;
    DB[mk].employees[name].days[iso] = (DB[mk].employees[name].days[iso] || 0) + ot;
    DB[mk].employees[name].dept = dept;
    if (!DB[mk].depts[dept]) DB[mk].depts[dept] = [];
    if (!DB[mk].depts[dept].includes(name)) DB[mk].depts[dept].push(name);
    cnt++; months.add(mk);
    if (!monthMaxIso[mk] || iso > monthMaxIso[mk]) monthMaxIso[mk] = iso;
  });
  if (!cnt) return false;
  months.forEach(mk => {
    if (!DB[mk].snapshots) DB[mk].snapshots = [];
    const maxIso = monthMaxIso[mk];
    if (maxIso && !DB[mk].snapshots.includes(maxIso)) {
      DB[mk].snapshots.push(maxIso);
      DB[mk].snapshots.sort();
    }
  });
  return { ok:true, cnt, months, lateMonths: new Set() };
}


// ── Định dạng MỚI (hệ thống chấm công mới): "BÁO CÁO CHI TIẾT CHẤM CÔNG" — mỗi dòng = 1 NV × 1 ngày.
// Cột: Mã nhân viên | Họ và tên | Phòng ban (tên tiếng Việt) | Ngày làm việc | Giờ vào | Giờ ra ("dd/mm/yyyy hh:mm").
// Tên phòng ban được quy đổi về mã phòng (HCM-EC, S-ED...) bằng bảng NEW_DEPT_MAP bên dưới.
// Phòng không có trong bảng (Tổng vụ, Tài chính kế toán, Ban điều hành, Quản lý hợp đồng) bị bỏ qua, giống cách lọc phòng cũ.
const NEW_DEPT_MAP = [
  [/quản lý dự án/i, 'HCM-EC'], [/thiết kế và dự toán/i, 'S-ED'], [/hành chính và nhân sự/i, 'S-AD'],
  [/cung ứng/i, 'S-PU'], [/kỹ thuật và chất lượng/i, 'S-QC'], [/phát triển dự án/i, 'S-PD'], [/an toàn,? sức khỏe/i, 'S-AZ']
];
function mapNewDept(v) {
  const t = String(v || '').trim();
  if (window.SITE_HN) return t || null;   // Hà Nội: mã phòng ban theo đúng file chấm công, không quy đổi
  if (/^(HCM-EC|S-EC|S-AD|S-ED|S-QC|S-PU|S-PD|S-AZ)$/.test(t)) return t;
  const m = NEW_DEPT_MAP.find(([re]) => re.test(t)); return m ? m[1] : null;
}
const HCM_ONLY_FILTER = true;
function tryParseLongFormat(ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  let h = -1;
  for (let i = 0; i < Math.min(aoa.length, 15); i++) {
    const t = (aoa[i] || []).map(c => String(c || '').toLowerCase());
    if (t.some(c => /mã nhân viên/.test(c)) && t.some(c => /ngày làm việc/.test(c)) && t.some(c => /giờ vào/.test(c))) { h = i; break; }
  }
  if (h < 0) return false;
  const hdr = aoa[h].map(c => String(c || '').toLowerCase());
  const col = re => hdr.findIndex(c => re.test(c));
  const cCode = col(/mã nhân viên/), cName = col(/họ và tên|họ tên/), cDept = col(/phòng ban/), cDate = col(/ngày làm việc/), cIn = col(/giờ vào/), cOut = col(/giờ ra/);
  if (cName < 0 || cDate < 0 || cIn < 0 || cOut < 0) return false;   // cột Phòng ban có thể không có → lấy phòng ban từ danh sách Nhân viên HCM
  const cPos = col(/chức vụ/);
  try { if (typeof rosterSyncPlan === 'function') rosterSyncPlan(); } catch (e) {}   // NV trong Action Plan đã có trong danh sách trước khi đọc file
  const toIso = v => {
    if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || '').trim()); return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : null;
  };
  const toHM = v => { if (v === null || v === undefined || v === '') return null; if (typeof v === 'number') return v; const m = /(\d{1,2}):(\d{2})/.exec(String(v)); return m ? `${m[1]}:${m[2]}` : null; };
  // ── Lọc NV Hà Nội: công ty quản lý OT cho HCM → chỉ giữ NV HCM.
  // NV HCM = mã nằm trong Action Plan, hoặc từng chấm công ở thiết bị "HCM ..."; NV Hà Nội = chỉ chấm ở thiết bị "HN ..."
  // (hoặc chưa có chấm công nào mà mã bắt đầu bằng H). Đặt HCM_ONLY_FILTER = false để lấy cả Hà Nội.
  const cDevIn = col(/tên thiết bị check in/), cDevOut = col(/tên thiết bị check out/);
  const devs = {};
  for (let r = h + 1; r < aoa.length; r++) {
    const row = aoa[r]; if (!row) continue;
    const c = String(row[cCode] || '').trim(); if (!c) continue;
    (devs[c] = devs[c] || new Set());
    [cDevIn, cDevOut].forEach(ci => { const d = ci >= 0 ? String(row[ci] || '').trim().toUpperCase() : ''; if (d) devs[c].add(/^HN\b/.test(d) ? 'HN' : /^HCM\b/.test(d) ? 'HCM' : 'OTHER'); });
  }
  const projMap = (typeof currentProjectMap === 'function') ? currentProjectMap() : {};
  const isHanoi = c => {
    if (!c) return false;
    if (window.SITE_HN) { const d = devs[c] || new Set(); return d.has('HCM') && !d.has('HN'); }   // miền Hà Nội: chỉ loại NV chỉ chấm ở thiết bị HCM
    if (projMap[c]) return false;
    if (typeof EMP_DB !== 'undefined' && EMP_DB[c] && EMP_DB[c].status !== 'excl') return false;
    const d = devs[c] || new Set();
    if (d.has('HCM')) return false;
    if (d.has('HN')) return true;
    return /^H/i.test(c);
  };
  const hanoiSkipped = new Set(), exclSkipped = new Set(), newEmp = {};
  const devTop = {};   // mã NV → đếm tên thiết bị (hiện trong hộp "NV mới")
  for (let r = h + 1; r < aoa.length; r++) { const row = aoa[r]; if (!row) continue; const c = String(row[cCode] || '').trim(); if (!c) continue; const d = cDevIn >= 0 ? String(row[cDevIn] || '').trim() : ''; if (d) { (devTop[c] = devTop[c] || {})[d] = ((devTop[c] || {})[d] || 0) + 1; } }
  const devAll = {}; let fileMaxIso = '';   // mã NV → {tên thiết bị: số lần chấm} (cả check in + check out) — để gợi ý dự án theo thiết bị
  for (let r = h + 1; r < aoa.length; r++) { const row = aoa[r]; if (!row) continue; const c = String(row[cCode] || '').trim(); if (!c) continue;
    [cDevIn, cDevOut].forEach(ci => { const d = ci >= 0 ? String(row[ci] || '').replace(/\s+/g, ' ').trim() : ''; if (d) { const o = (devAll[c] = devAll[c] || {}); o[d] = (o[d] || 0) + 1; } });
    const iso0 = toIso(row[cDate]); if (iso0 && iso0 > fileMaxIso) fileMaxIso = iso0; }
  const keyOf = {}, codeOfKey = {}; // mã NV → khoá tên trong DB (tránh gộp nhầm 2 người trùng họ tên)
  let cnt = 0; const months = new Set(), lateMonths = new Set(), monthMaxIso = {}, skipped = new Set();
  const rosterOn = !window.SITE_HN && (typeof rosterList === 'function') && rosterList().length > 0;   // đã có danh sách NV HCM → CHỈ tính OT cho người trong danh sách
  for (let r = h + 1; r < aoa.length; r++) {
    const row = aoa[r]; if (!row) continue;
    const name = String(row[cName] || '').trim(); const iso = toIso(row[cDate]);
    if (!name || !iso) continue;
    const staffCode = String(row[cCode] || '').trim();
    const ro = (typeof EMP_DB !== 'undefined') ? EMP_DB[staffCode] : null;
    if (ro && ro.status === 'excl') { exclSkipped.add(staffCode); continue; }   // NV đã đánh dấu "không tính OT"
    let dept;
    if (rosterOn && !(ro && ro.dept)) {
      if (!staffCode) continue;
      if (HCM_ONLY_FILTER && isHanoi(staffCode)) { hanoiSkipped.add(staffCode); continue; }
      const ne = newEmp[staffCode] = newEmp[staffCode] || { code: staffCode, name, days: 0, devs: devAll[staffCode] || {}, devTo: fileMaxIso, dev: Object.entries(devTop[staffCode] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(', ') };
      if (toHM(row[cIn]) !== null) ne.days++;
      continue;
    }
    if (cDept >= 0 && !rosterOn) {
      dept = mapNewDept(row[cDept]);
      if (ro && ro.lock && ro.dept) dept = ro.dept;                                // phòng ban chọn tay → không bị file ghi đè
      if (!dept) { skipped.add(String(row[cDept] || '').trim()); continue; }
    } else if (rosterOn) {
      dept = ro.dept;                                                              // phòng ban lấy từ danh sách NV HCM (Nhân lực)
    } else {
      dept = ro && ro.dept ? ro.dept : null;                                       // file không có Phòng ban → lấy từ danh sách NV HCM
      if (!dept && window.SITE_HN) dept = 'HN';                                    // Hà Nội: file không có cột Phòng ban → gộp 1 nhóm 'HN'
      if (!dept) {
        if (HCM_ONLY_FILTER && isHanoi(staffCode)) { hanoiSkipped.add(staffCode); continue; }
        if (!staffCode) continue;
        const ne = newEmp[staffCode] = newEmp[staffCode] || { code: staffCode, name, days: 0, devs: devAll[staffCode] || {}, devTo: fileMaxIso, dev: Object.entries(devTop[staffCode] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(', ') };
        if (toHM(row[cIn]) !== null) ne.days++;
        continue;
      }
    }
    if (HCM_ONLY_FILTER && isHanoi(staffCode)) { hanoiSkipped.add(staffCode); continue; }
    if (cDept >= 0 && !rosterOn && !window.SITE_HN && staffCode && typeof rosterUpsert === 'function') rosterUpsert(staffCode, { name, dept, pos: cPos >= 0 ? String(row[cPos] || '').trim() : '', src: 'file' });
    const mk = companyMonthKeyOf(new Date(iso + 'T00:00:00'));
    if (!DB[mk]) DB[mk] = { employees: {}, names: [], depts: {}, snapshots: [] };
    let key = keyOf[staffCode];
    if (!key) {
      key = name;
      const ex = DB[mk].employees[key];
      if (ex && ex.staffCode && staffCode && ex.staffCode !== staffCode) key = `${name} (${staffCode})`;
      keyOf[staffCode || name] = key;
    }
    const inV = toHM(row[cIn]), outV = toHM(row[cOut]);
    const w = computeDayWorked(inV, outV, iso), quota = getDayQuota(iso);
    const m = DB[mk];
    if (!m.employees[key]) { m.employees[key] = { days: {}, quotaDays: {}, nightDays: {}, dept, staffCode }; m.names.push(key); }
    const e = m.employees[key];
    if (staffCode) e.staffCode = staffCode;
    e.nightDays = e.nightDays || {}; e.quotaDays = e.quotaDays || {};
    if (w.worked > 0) { e.days[iso] = w.worked; cnt++; } else delete e.days[iso];
    e.quotaDays[iso] = quota;
    ioPut(e, iso, inV, outV);
    if (w.night > 0) e.nightDays[iso] = w.night; else delete e.nightDays[iso];
    e.dept = dept;
    if (!m.depts[dept]) m.depts[dept] = [];
    if (!m.depts[dept].includes(key)) m.depts[dept].push(key);
    months.add(mk);
    if (!monthMaxIso[mk] || iso > monthMaxIso[mk]) monthMaxIso[mk] = iso;
    // Đi trễ (T2–T6, chỉ các phòng trong LATE_ALLOWED_DEPTS)
    const dow = new Date(iso + 'T00:00:00').getDay();
    if (typeof LATE_ALLOWED_DEPTS !== 'undefined' && LATE_ALLOWED_DEPTS.has(dept)) {
      if (!LATE_DB[mk]) LATE_DB[mk] = { employees: {}, names: [], depts: {} };
      const L = LATE_DB[mk];
      if (!L.employees[key]) { L.employees[key] = { days: {}, dept, code: staffCode }; L.names.push(key); }
      if (dow >= 1 && dow <= 5) { const lm = computeLateMinutes(inV); if (lm > 0) L.employees[key].days[iso] = lm; else delete L.employees[key].days[iso]; }
      else delete L.employees[key].days[iso];
      L.employees[key].dept = dept; if (staffCode) L.employees[key].code = staffCode;
      if (!L.depts[dept]) L.depts[dept] = [];
      if (!L.depts[dept].includes(key)) L.depts[dept].push(key);
      lateMonths.add(mk);
    }
  }
  const newEmployees = Object.values(newEmp).sort((a, b) => a.code.localeCompare(b.code));
  if (!months.size && !newEmployees.length) return false;
  months.forEach(mk => {
    if (!DB[mk].snapshots) DB[mk].snapshots = [];
    const mx = monthMaxIso[mk];
    if (mx && !DB[mk].snapshots.includes(mx)) { DB[mk].snapshots.push(mx); DB[mk].snapshots.sort(); }
  });
  return { ok: true, cnt, months, lateMonths, skippedDepts: [...skipped], hanoiSkipped: hanoiSkipped.size, exclSkipped: exclSkipped.size, newEmployees };
}

// Process one file's binary content → returns {fileName, ok, cnt, months, lateMonths, error}
function processOneFile(fileName, binaryStr) {
  try {
    const wb = XLSX.read(binaryStr, {type:'binary'});
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rL = tryParseLongFormat(ws);
    if (rL) return { fileName, ...rL };
    const r1 = tryParseCheckinOutFormat(ws);
    if (r1) return { fileName, ...r1 };
    const r2 = tryParseSimpleFormat(ws);
    if (r2) return { fileName, ...r2 };
    return { fileName, ok:false, error:'Không đọc được dữ liệu — kiểm tra định dạng cột' };
  } catch (err) {
    return { fileName, ok:false, error:'Lỗi đọc file' };
  }
}

// Handle one or many files selected at once. Each file is parsed and merged into DB
// sequentially; UI/storage is saved once at the end with a combined summary.
async function handleFile(inp) {
  const files = Array.from(inp.files || []);
  if (!files.length) return;

  const bins = [];
  for (const file of files) {
    try { bins.push({ name: file.name, bin: await readFileAsBinary(file) }); }
    catch (err) { bins.push({ name: file.name, bin: null }); }
  }
  inp.value = '';
  runUpload(bins, true);
}
// Xử lý các file đã đọc. review=true: nếu có NV HCM mới (file không có cột Phòng ban) → hỏi phòng ban rồi đọc lại.
function runUpload(bins, review) {
  const files = bins;
  const results = bins.map(b => b.bin == null ? { fileName: b.name, ok: false, error: 'Lỗi đọc file' } : processOneFile(b.name, b.bin));

  const okResults = results.filter(r => r.ok);
  const failResults = results.filter(r => !r.ok);

  if (!okResults.length) {
    toast(files.length > 1 ? 'Không file nào đọc được dữ liệu' : 'Lỗi đọc file.');
    document.getElementById('upLog').textContent =
      failResults.map(r => `${r.fileName}: ${r.error}`).join(' · ');
    return;
  }

  const allMonths = new Set();
  const allLateMonths = new Set();
  let totalCnt = 0;
  okResults.forEach(r => {
    r.months.forEach(mk => allMonths.add(mk));
    (r.lateMonths || new Set()).forEach(mk => allLateMonths.add(mk));
    totalCnt += r.cnt;
  });

  const mArr = [...allMonths].sort();
  if (mArr.length) {
    activeMK = mArr[mArr.length-1];
    activePeriod = (DB[activeMK].snapshots||[]).length - 1;
  }
  saveDB(false); rebuildUI();
  // WLB dùng dữ liệu OT để tính → cập nhật luôn khi upload OT mới
  if (document.getElementById('pg-wlb')?.classList.contains('show')) renderWlb();
  else renderWlbSummary();

  if (allLateMonths.size) {
    const lateArr = [...allLateMonths].sort();
    activeLateMK = lateArr[lateArr.length-1];
    saveLateDB(); rebuildLateUI();
  }

  const summaryParts = [
    `Đã xử lý ${okResults.length}/${files.length} file`,
    `${totalCnt} dòng/ngày có OT`,
    `${mArr.length} tháng: ${mArr.map(fmtMK).join(', ')}`
  ];
  const hn = okResults.reduce((a, r) => a + (r.hanoiSkipped || 0), 0);
  if (hn) summaryParts.push(window.SITE_HN ? `Đã bỏ ${hn} NV HCM (chỉ lấy NV Hà Nội)` : `Đã bỏ ${hn} NV Hà Nội (chỉ lấy NV HCM)`);
  if (allLateMonths.size) summaryParts.push('Đã tự động cập nhật dữ liệu Đi trễ');
  if (failResults.length) summaryParts.push(`Lỗi: ${failResults.map(r=>r.fileName).join(', ')}`);
  document.getElementById('upLog').textContent = summaryParts.join(' · ');
  toast(failResults.length ? `Upload xong, ${failResults.length} file lỗi` : 'Upload thành công!');
  if (mArr.length) offerPublish(`${totalCnt} dòng OT (${mArr.length} tháng)`, false);
  if (review && typeof rosterReviewNew === 'function') {
    const nm = {}; okResults.forEach(r => (r.newEmployees || []).forEach(e => { if (!nm[e.code]) nm[e.code] = e; else nm[e.code].days += e.days; }));
    const list = Object.values(nm).filter(e => e.days > 0);
    if (list.length) rosterReviewNew(list, () => runUpload(bins, false));
  }
}

function loadDemo() {
  const now = new Date();
  // month keys ending at current/prev/prev-prev company months
  const months = [-2,-1,0].map(o => {
    const d = new Date(now.getFullYear(), now.getMonth()+o, 1);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  });
  const depts = {
    'Kỹ thuật':  ['Nguyễn Văn An','Trần Thị Bảo','Lê Văn Cường'],
    'Marketing': ['Phạm Thị Dung','Hoàng Minh Em'],
    'Kinh doanh':['Đỗ Thị Phương','Ngô Văn Giang','Vũ Thị Hoa'],
    'Hành chính':['Đặng Văn Inh','Bùi Thị Khánh']
  };
  // approximate weekly totals to spread across each segment's working days
  const base = {
    'Nguyễn Văn An':[18,20,22,15], 'Trần Thị Bảo':[12,14,10,8],  'Lê Văn Cường':[20,22,25,18],
    'Phạm Thị Dung':[16,18,20,14], 'Hoàng Minh Em':[8,10,9,7],
    'Đỗ Thị Phương':[14,16,18,12], 'Ngô Văn Giang':[22,20,24,20], 'Vũ Thị Hoa':[10,12,11,9],
    'Đặng Văn Inh':[6,8,7,5],      'Bùi Thị Khánh':[8,9,8,6]
  };

  months.forEach((mk, mi) => {
    DB[mk] = { employees:{}, names:[], depts:{} };
    // cycle start = 16th of previous calendar month relative to mk's month
    const [y,m] = mk.split('-').map(Number);
    let startMonth = m-1, startYear = y;
    if (startMonth < 1) { startMonth = 12; startYear--; }
    const cycleStart = new Date(startYear, startMonth-1, 16);

    Object.entries(depts).forEach(([dept, nvs]) => {
      DB[mk].depts[dept] = [];
      nvs.forEach(name => {
        const days = {};
        const weekTotals = base[name].map(h => Math.max(0, h + Math.round((Math.random()-.5)*4*(mi+1))));
        // distribute each weekly total across ~5 working days within that 7-day segment
        for (let seg = 0; seg < 4; seg++) {
          const segStart = new Date(cycleStart);
          segStart.setDate(segStart.getDate() + seg*7);
          const wt = weekTotals[seg];
          const perDay = wt / 5;
          for (let d = 0; d < 5; d++) {
            const dt = new Date(segStart);
            dt.setDate(dt.getDate() + d);
            const variance = perDay * (0.6 + Math.random()*0.8);
            if (variance > 0.05) days[isoDate(dt)] = Math.round(variance*10)/10;
          }
        }
        DB[mk].employees[name] = { days, dept };
        DB[mk].names.push(name);
        DB[mk].depts[dept].push(name);
      });
    });
  });
  activeMK = months[months.length-1]; activePeriod = null;
  saveDB(); rebuildUI();
  toast('Đã tải dữ liệu mẫu!');
}

function deleteMonth(mk) {
  if (!requireAdmin('xoá dữ liệu tháng')) return;
  if (!confirm(`Xóa dữ liệu ${fmtMK(mk)}?`)) return;
  delete DB[mk];
  const ks = Object.keys(DB).sort();
  activeMK = ks.length ? ks[ks.length-1] : null;
  saveDB(); rebuildUI(); renderSavedMonths(); renderWlbSummary();
  if (document.getElementById('pg-wlb')?.classList.contains('show')) renderWlb();
  toast(`Đã xóa ${fmtMK(mk)}`);
}

function clearAll() {
  if (!requireAdmin('xoá toàn bộ dữ liệu OT')) return;
  if (!confirm('Xóa TOÀN BỘ dữ liệu OT? Không thể khôi phục!')) return;
  DB = {}; activeMK = null;
  saveDB(); rebuildUI(); renderSavedMonths(); renderWlbSummary();
  document.getElementById('upLog').textContent = 'Đã xóa toàn bộ dữ liệu. / All data cleared.';
  toast('Đã xóa toàn bộ dữ liệu OT');
}

function rebuildUI() { try { if (typeof rosterAfterData === 'function') rosterAfterData(); } catch(e) { console.warn(e); } try { autoAssignUnassigned(); } catch(e) { console.warn(e); } updateSelects(); renderDash(); renderEmployeeList(); }

// ============================================================
//  DASHBOARD
// ============================================================
function renderMonthChips() {
  const keys = Object.keys(DB).sort();
  const el = document.getElementById('monthDashSel');
  if (!keys.length) { el.innerHTML = '<option>Chưa có dữ liệu</option>'; return; }
  if (!activeMK || !DB[activeMK]) activeMK = keys[keys.length-1];
  el.innerHTML = keys.map(mk =>
    `<option value="${mk}" title="${fmtCompanyMK(mk)}" ${mk===activeMK?'selected':''}>${fmtMK(mk)}</option>`
  ).join('');
}
function setActiveMK(mk) { activeMK = mk; activePeriod = null; renderDash(); }

function renderPeriodChips() {
  const el = document.getElementById('periodChips');
  if (!activeMK || !DB[activeMK]) { el.innerHTML = ''; return; }
  const periods = buildPeriods(activeMK);
  if (!periods.length) { el.innerHTML = '<span style="font-size:12px;color:var(--text2)">Chưa có dữ liệu</span>'; return; }
  if (activePeriod === null || activePeriod >= periods.length) activePeriod = periods.length - 1;
  el.innerHTML = periods.map((p,i) => `
    <button class="chip ${i===activePeriod?'active':''}" onclick="setActivePeriod(${i})">${p.label}</button>
  `).join('');
}
function setActivePeriod(i) { activePeriod = i; renderDash(); }

function renderDash() {
  if (dashTab === 'quarter' || dashTab === 'year') { pvRender('dash'); return; }
  pvLeave('dash');
  if (typeof otAlertScan === 'function') setTimeout(() => otAlertScan(activeMK), 600);
  if (typeof annCheck === 'function') setTimeout(annCheck, 900);        // thông báo cập nhật OT (1 lần/người/lần cập nhật)
  if (typeof festFxAuto === 'function') festFxAuto();                    // hiệu ứng Noel / Năm mới / Tết đúng ngày
  renderMonthChips();
  // Show/hide period chips based on tab
  document.getElementById('dashWeekBar').style.display = dashTab==='week' ? 'flex' : 'none';
  document.getElementById('dashTabWeek').classList.toggle('active',  dashTab==='week');
  document.getElementById('dashTabMonth').classList.toggle('active', dashTab==='month');

  if (dashTab === 'week') renderPeriodChips();

  if (!activeMK || !DB[activeMK]) {
    document.getElementById('dashMetrics').innerHTML =
      '<div style="grid-column:1/-1;font-size:13px;color:var(--text2);padding:16px 0">Chưa có dữ liệu. Vào tab <strong>Upload</strong> để bắt đầu.</div>';
    ['cBar','cDashLimitPct'].forEach(killChart);
    document.getElementById('dtHead').innerHTML = '';
    document.getElementById('dtBody').innerHTML = '';
    const dwl = document.getElementById('dashWarnList');
    if (dwl) dwl.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:14px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
    const now0 = new Date();
    document.getElementById('greetTitle').textContent = greetText();
    document.getElementById('greetSub').textContent = 'Chưa có dữ liệu OT — upload file chấm công để bắt đầu. / No OT data yet.';
    const wd0 = ['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
    document.getElementById('greetDate').textContent =
      `📅 ${wd0[now0.getDay()]}, ${String(now0.getDate()).padStart(2,'0')}/${String(now0.getMonth()+1).padStart(2,'0')}/${now0.getFullYear()}`;
    return;
  }
  const df = document.getElementById('deptFilterDash').value;
  const periods = buildPeriods(activeMK);

  // In month mode: always use last period (Week 4) & show CUMULATIVE (luỹ kế đủ tháng).
  // In week mode: show CHỈ RIÊNG tuần đang xem (không cộng dồn từ ngày 16).
  const periodIdx = dashTab==='month' ? periods.length-1 : activePeriod;
  let totals = getTotals(activeMK, df, periodIdx);
  if (dashTab === 'week') totals = applyWeekDelta(totals);
  const tots = totals.map(t => t.total);
  const over = totals.filter(t => t.total > 70).length;
  const nightNV = totals.filter(t => (t.nightTotal||0) > 0).length;
  const nightTotalSum = Math.round(totals.reduce((s,t)=>s+(t.nightTotal||0),0)*60)/60;
  const avg  = tots.length ? Math.round(tots.reduce((a,b)=>a+b,0)/tots.length) : 0;
  const mx   = tots.length ? Math.max(...tots) : 0;
  const mxNV = nvLabel(totals.find(t => t.total === mx)) || '—';
  const lastPeriod = periods[periods.length-1];
  const periodLabel = dashTab==='month'
    ? `${lastPeriod ? lastPeriod.label.split(' · ')[0] : 'Week 4'} — ${fmtMK(activeMK)}`
    : (periods[periodIdx] ? periods[periodIdx].label : '');
  const periodSubLabel = dashTab==='month' ? fmtCompanyMK(activeMK) : periodLabel;

  const isWeek = dashTab === 'week';
  const overKpiWeek = totals.filter(t => t.total > 45).length;
  const EN = s => `<i style="font-weight:400;opacity:.7"> / ${s}</i>`;
  document.getElementById('dashMetrics').innerHTML = isWeek ? `
    <div class="mc"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg></div><div class="ml">Nhân viên${EN('Employees')}</div><div class="mv">${totals.length}</div><div class="ms">đang theo dõi${EN('tracked')}</div></div>
    <div class="mc ${overKpiWeek>0?'amber':''}"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></div><div class="ml">NV OT trong tuần &gt; 45h${EN('NV OT &gt; 45h this week')}</div><div class="mv">${overKpiWeek}</div><div class="ms">vượt giới hạn KPI${EN('over KPI limit')}</div></div>
    <div class="mc ${nightNV>0?'amber':''}"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg></div><div class="ml">OT sau 22h trong tuần${EN('Night OT this week')}</div><div class="mv">${nightNV}</div><div class="ms">NV · tổng ${fmtH(nightTotalSum)}${EN(`NV · total ${fmtH(nightTotalSum)}`)}</div></div>
    <div class="mc"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></div><div class="ml">OT TB trong tuần${EN('Avg OT this week')}</div><div class="mv">${fmtH(avg)}</div><div class="ms">${periodSubLabel}</div></div>
    <div class="mc ${stOf(mx)==='d'?'red':''}"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></div><div class="ml">NV có OT cao nhất trong tuần${EN('Highest OT this week')}</div><div class="mv">${fmtH(mx)}</div><div class="ms">${mxNV}</div></div>` : `
    <div class="mc"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg></div><div class="ml">Nhân viên${EN('Employees')}</div><div class="mv">${totals.length}</div><div class="ms">đang theo dõi${EN('tracked')}</div></div>
    <div class="mc red"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></div><div class="ml">Vượt 70h${EN('Over 70h')}</div><div class="mv">${over}</div><div class="ms">cần xem lại${EN('needs review')}</div></div>
    <div class="mc ${nightNV>0?'amber':''}"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg></div><div class="ml">OT sau 22h${EN('Night OT')}</div><div class="mv">${nightNV}</div><div class="ms">NV · tổng ${fmtH(nightTotalSum)}${EN(`NV · total ${fmtH(nightTotalSum)}`)}</div></div>
    <div class="mc"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></div><div class="ml">OT trung bình${EN('Average OT')}</div><div class="mv">${fmtH(avg)}</div><div class="ms">${periodSubLabel}</div></div>
    <div class="mc ${stOf(mx)==='d'?'red':''}"><div class="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></div><div class="ml">Cao nhất${EN('Highest')}</div><div class="mv">${fmtH(mx)}</div><div class="ms">${mxNV}</div></div>`;

  // Greeting header
  const now = new Date();
  document.getElementById('greetTitle').textContent = greetText();
  document.getElementById('greetSub').innerHTML = isWeek
    ? `${totals.length} NV đang theo dõi · <strong style="color:var(--amber)">${nightNV} NV có OT sau 22h</strong> trong tuần này <span style="color:var(--text3)">/ ${totals.length} tracked · ${nightNV} night OT this week</span>`
    : `<strong style="color:var(--red)">${over} NV vượt mức</strong> · <strong style="color:var(--amber)">${nightNV} NV có OT sau 22h</strong> · ${totals.length} đang theo dõi <span style="color:var(--text3)">/ ${over} over limit · ${nightNV} night OT · ${totals.length} tracked</span>`;
  const weekdayNames = ['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
  document.getElementById('greetDate').textContent =
    `📅 ${weekdayNames[now.getDay()]}, ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;

  document.getElementById('barChartTitle').innerHTML = dashTab === 'month'
    ? `📊 Tổng OT cả tháng — ${fmtMK(activeMK)}${EN(`Total OT this month — ${fmtMK(activeMK)}`)}`
    : `📊 Top 5 NV có OT cao nhất — ${periodLabel}${EN(`Top 5 highest OT — ${periodLabel}`)}`;
  const barLegendEl = document.getElementById('dashBarLegend');
  if (barLegendEl) barLegendEl.style.display = dashTab === 'month' ? 'flex' : 'none';

  if (dashTab === 'month') renderMonthDonut(totals);
  else renderBarChart(totals, true);

  const limitCard = document.getElementById('dashLimitPctCard');
  if (dashTab === 'week') {
    if (limitCard) limitCard.style.display = 'block';
    renderDashLimitPctChart(totals, periodLabel);
  } else {
    if (limitCard) limitCard.style.display = 'none';
    killChart('cDashLimitPct');
  }

  renderDashDeptLineChart();
  renderDashWarnList(totals);
  renderNightOtFreqChart(df, periodIdx);
  renderDashOverBarChart(totals);
  renderDashProjectBarChart(totals);
  try { renderDashPmCard(totals); } catch (e) { console.warn(e); }
}

// Biểu đồ gộp (thay cho "Top 8 NV" cũ) — % Giới hạn KPI (45h) và % Giới hạn Chi trả (70h) trong
// CÙNG 1 biểu đồ (2 cột cạnh nhau mỗi NV), tính trên TỔNG LŨY KẾ từ ngày 16 đến hết tuần đang
// xem (t.cumulativeTotal) — KHÔNG phải chỉ riêng OT phát sinh trong tuần đó — theo đúng yêu cầu.
function renderDashLimitPctChart(totals, periodLabel) {
  const lbl = document.getElementById('dashLimitPctLabel');
  if (lbl) lbl.textContent = periodLabel || '';
  const emptyEl = document.getElementById('cDashLimitPctEmpty');
  const canvasEl = document.getElementById('cDashLimitPct');
  // CHỈ hiện NV đã vượt mức 45h (cả 2 mức "Vượt mức 45" và "Vượt mức") — không còn là biểu đồ
  // "top 15 bất kỳ" như trước, vì mục đích giờ là liệt kê rõ TOÀN BỘ người vượt để dễ theo dõi.
  const rows = totals.filter(t => (t.cumulativeTotal||0) > 45)
    .map(t => ({ name: t.name, cum: t.cumulativeTotal||0 }))
    .sort((a,b) => b.cum - a.cum);

  killChart('cDashLimitPct');
  if (!rows.length) {
    if (emptyEl) emptyEl.style.display = 'block';
    if (canvasEl) canvasEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (canvasEl) canvasEl.style.display = 'block';
  // Biểu đồ CỘT DỌC (không phải nằm ngang nữa) — vì số lượng NV vượt mức có thể rất nhiều, cho
  // canvas rộng theo số lượng + cuộn ngang, thay vì kéo dài mãi xuống dưới như bản nằm ngang cũ.
  const wrapEl = canvasEl.parentElement;
  const scrollWrap = wrapEl.parentElement; // .chart-hscroll
  const barW = Math.max(scrollWrap ? scrollWrap.clientWidth || 700 : 700, rows.length * 46 + 60);
  wrapEl.style.width = barW + 'px';
  wrapEl.style.height = '380px';
  // Hiện đúng SỐ GIỜ luỹ kế (không phải %) — tô màu theo mốc đã vượt: cam (Vượt mức 45, 45-70h),
  // đỏ (Vượt mức, >70h).
  const colorFor = h => h > 70 ? '#C0392B' : '#E8A33D';
  safeMakeChart(CH, killChart, 'cDashLimitPct', canvasEl, {
    type: 'bar',
    data: { labels: rows.map(r=>r.name),
      datasets: [
        { label:'Tổng OT luỹ kế (h)', data: rows.map(r=>r.cum), backgroundColor: rows.map(r=>colorFor(r.cum)), borderWidth:0, borderRadius:4, maxBarThickness:34 }
      ] },
    options: { responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ top:22, right:8, bottom:4, left:4 } },
      plugins:{ legend:{display:false}, barValueLabels:{on:true, suffix:'h' },
        tooltip:{ callbacks:{ label:c=>{
          const h = c.raw;
          const note = h>70 ? ' — vượt mức Chi trả (70h)' : ' — vượt mức KPI (45h)';
          return ` ${fmtH(h)}${note}`;
        } } } },
      scales:{
        x:{ grid:{display:false}, ticks:{font:{size:10.5}, maxRotation:60, minRotation:60, autoSkip:false} },
        y:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}},
            suggestedMax: Math.ceil(Math.max(45,70, ...rows.map(r=>r.cum)) * 1.15) } }
    }
  });
}

// Biểu đồ cột ngang: Nhân viên vượt mức (>70h) — chỉ hiện ở tab Theo tháng (lấy đúng danh sách
// từ khung "Vượt mức" bên cạnh, vẽ dạng cột cho dễ so sánh giữa nhiều người cùng lúc).
function renderDashOverBarChart(totals) {
  const card = document.getElementById('dashOverBarCard');
  const emptyEl = document.getElementById('dashOverBarEmpty');
  const canvasEl = document.getElementById('cDashOverBar');
  if (!card) return;

  if (dashTab !== 'month') {
    card.style.display = 'none';
    killChart('cDashOverBar');
    return;
  }
  card.style.display = 'block';

  const over = totals.filter(t => t.total > 70).sort((a,b) => b.total - a.total);
  killChart('cDashOverBar');

  if (!over.length) {
    if (emptyEl) emptyEl.style.display = 'block';
    if (canvasEl) canvasEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (canvasEl) canvasEl.style.display = 'block';

  const barH = Math.max(340, over.length * 26 + 60);
  canvasEl.parentElement.style.height = barH + 'px';
  CH['cDashOverBar'] = new Chart(canvasEl, {
    type: 'bar',
    data: { labels: over.map(t => nvLabel(t)),
      datasets: [{ data: over.map(t => t.total), backgroundColor: '#C0392B', borderWidth: 0, borderRadius: 3, label: 'Tổng OT (h)' }] },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      layout: { padding: { right: 40, top: 4, bottom: 4, left: 4 } },
      plugins: { legend: { display: false }, barValueLabels: {on:true, suffix: 'h' },
        tooltip: { callbacks: { label: c => ` ${fmtH(c.raw)} · ${over[c.dataIndex]?.name}` } } },
      scales: {
        x: { grid: { color: 'rgba(128,128,128,0.12)' }, ticks: { font: { size: 10 } },
             suggestedMax: Math.ceil(Math.max(...over.map(t=>t.total)) * 1.15) },
        y: { grid: { display: false }, ticks: { font: { size: 10 } } } }
    }
  });
}

// Biểu đồ cột ngang: Tổng OT theo TỪNG DỰ ÁN (HCM-EC) — chỉ hiện ở tab Theo tháng. Dùng lại
// `totals` đã tính sẵn cho Dashboard (không tính lại), chỉ nhóm theo dự án qua PROJECTS_DB.
function renderDashProjectBarChart(totals) {
  const card = document.getElementById('dashProjectBarCard');
  const emptyEl = document.getElementById('dashProjectBarEmpty');
  const canvasEl = document.getElementById('cDashProjectBar');
  if (!card) return;

  if (dashTab !== 'month' || !PROJECTS_DB) {
    card.style.display = 'none';
    killChart('cDashProjectBar');
    return;
  }
  card.style.display = 'block';
  killChart('cDashProjectBar');

  // Gộp OT theo dự án — chỉ tính NV có staffCode đã được gán vào 1 dự án cụ thể trong PROJECTS_DB.
  const projTotals = {}; // "group/proj" -> tổng OT
  const unTip = [];      // NV thuộc "Chưa gán dự án" (hiện trong tooltip)
  totals.forEach(t => {
    if (!t.staffCode) return;
    const info = findEmployeeProject(t.staffCode, activeMK);
    if (!info || info.proj.startsWith('__')) return;
    const key = `${info.group}/${info.proj.replace(/^HCM\s+/i,'')}`;
    if (!projTotals[key]) projTotals[key] = 0;
    projTotals[key] += t.total;
    if (info.proj === UNASSIGNED_PROJ && t.total > 0) unTip.push([t.name || t.staffCode, t.total]);
  });
  unTip.sort((a, b) => b[1] - a[1]);
  const entries = Object.entries(projTotals).map(([k,v]) => ({ key:k, total: Math.round(v*60)/60 }))
    .filter(e => e.total > 0).sort((a,b) => b.total - a.total);

  if (!entries.length) {
    if (emptyEl) emptyEl.style.display = 'block';
    if (canvasEl) canvasEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (canvasEl) canvasEl.style.display = 'block';

  const barH = Math.max(340, entries.length * 26 + 60);
  canvasEl.parentElement.style.height = barH + 'px';
  CH['cDashProjectBar'] = new Chart(canvasEl, {
    type: 'bar',
    data: { labels: entries.map(e => e.key),
      datasets: [{ data: entries.map(e => e.total), backgroundColor: entries.map(e => e.key.endsWith('/' + UNASSIGNED_PROJ) ? '#9AA0A6' : '#2D6CDF'), borderWidth: 0, borderRadius: 3, label: 'Tổng OT (h)' }] },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      layout: { padding: { right: 40, top: 4, bottom: 4, left: 4 } },
      plugins: { legend: { display: false }, barValueLabels: {on:true, suffix: 'h' },
        tooltip: { callbacks: { label: c => ` ${fmtH(c.raw)}`, afterBody: items => entries[items[0].dataIndex].key.endsWith('/' + UNASSIGNED_PROJ) && unTip.length ? ['NV chưa gán dự án (gán ở Danh mục → Dự án):', ...unTip.slice(0, 15).map(r => `• ${r[0]} — ${fmtH(Math.round(r[1] * 60) / 60)}`), ...(unTip.length > 15 ? [`… và ${unTip.length - 15} NV khác`] : [])] : [] } } },
      scales: {
        x: { grid: { color: 'rgba(128,128,128,0.12)' }, ticks: { font: { size: 10 } },
             suggestedMax: Math.ceil(Math.max(...entries.map(e=>e.total)) * 1.15) },
        y: { grid: { display: false }, ticks: { font: { size: 10 } } } },
      onClick: (evt, elements) => { if (elements.length) goPage('action'); }
    }
  });
}

// Đếm SỐ NGÀY mỗi nhân viên có phát sinh OT sau 22h, trong đúng khoảng thời gian (period) đang xem —
// dùng để vẽ biểu đồ tần suất OT khuya, giúp biết ai thường xuyên làm việc sau 22h (không chỉ 1-2 lần).
function getNightOtFrequency(mk, deptFilter, pIdx) {
  const m = DB[mk]; if (!m) return [];
  const periods = buildPeriods(mk);
  if (!periods.length) return [];
  const idx = (pIdx === null || pIdx === undefined || pIdx < 0 || pIdx >= periods.length) ? periods.length-1 : pIdx;
  const period = periods[idx];
  const startIso = isoDate(period.start), endIso = isoDate(period.end);
  return m.names
    .filter(n => deptFilter === '__all__' || m.employees[n]?.dept === deptFilter)
    .map(n => {
      const e = m.employees[n];
      const nightDays = e.nightDays || {};
      let count = 0, hours = 0;
      for (const iso in nightDays) {
        if (iso >= startIso && iso <= endIso) { count++; hours += nightDays[iso]; }
      }
      return { name: n, dept: e.dept, staffCode: e.staffCode || '', count, hours: Math.round(hours*60)/60 };
    })
    .filter(x => x.count > 0);
}

function renderNightOtFreqChart(deptFilter, periodIdx) {
  killChart('cNightOtFreq');
  const emptyEl = document.getElementById('nightOtEmpty');
  const canvasEl = document.getElementById('cNightOtFreq');
  if (!activeMK || !DB[activeMK]) { if (emptyEl) emptyEl.style.display='block'; if (canvasEl) canvasEl.style.display='none'; return; }
  const rows = getNightOtFrequency(activeMK, deptFilter, periodIdx).sort((a,b) => b.count - a.count).slice(0, 15);
  if (!rows.length) {
    if (emptyEl) emptyEl.style.display = 'block';
    if (canvasEl) canvasEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (canvasEl) canvasEl.style.display = 'block';
  CH['cNightOtFreq'] = new Chart(canvasEl, {
    type:'bar',
    data:{ labels: rows.map(r => nvLabel(r)),
           datasets:[{ data: rows.map(r=>r.count), backgroundColor:'#6B4FA0', borderWidth:0, borderRadius:4, label:'Số ngày OT sau 22h' }] },
    options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ right:36, top:4, bottom:4, left:4 } },
      plugins:{ legend:{display:false}, barValueLabels:{on:true,suffix:' ngày'},
        tooltip:{ callbacks:{ label:c => ` ${rows[c.dataIndex].count} ngày · tổng ${fmtH(rows[c.dataIndex].hours)}` } } },
      scales:{
        x:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:11}, stepSize:1},
            suggestedMax: Math.ceil(Math.max(...rows.map(r=>r.count)) * 1.25) },
        y:{ grid:{display:false}, ticks:{font:{size:10}} }
      }}
  });
}

// Theo tháng: danh sách NV vượt mức (>70h). Theo tuần: Top 5 NV có OT cao nhất tuần đó
// (ngưỡng 70h là mốc THÁNG, không có ý nghĩa khi xem riêng 1 tuần).
function renderDashWarnList(totals) {
  const el = document.getElementById('dashWarnList');
  if (!el) return;
  const isWeek = dashTab === 'week';
  const titleEl = document.getElementById('dashWarnListTitle');
  if (titleEl) titleEl.innerHTML = isWeek ? 'Top 5 NV OT cao nhất tuần<i style="font-weight:400;font-size:10.5px;color:var(--text3)"> / Top 5 highest OT this week</i>' : 'Vượt mức (>70h)<i style="font-weight:400;font-size:10.5px;color:var(--text3)"> / Over limit (>70h)</i>';
  const flagged = isWeek
    ? [...totals].filter(t => t.total > 0).sort((a,b) => b.total - a.total).slice(0, 5)
    : totals.filter(t => t.total > 70).sort((a,b) => b.total - a.total);
  el.innerHTML = flagged.map(t => {
    const c = isWeek ? '#2D6CDF' : '#C0392B';
    return `<tr>
      <td style="font-family:var(--font-mono);font-size:11px;color:${c};font-weight:700">${t.staffCode||'—'}</td>
      <td style="font-weight:600;color:${c}">${t.name}${isWeek ? '' : ' <span class="late-dot" title="Vượt 70h OT"></span>'}</td>
      <td style="font-family:var(--font-mono);font-weight:700;color:${c}">${fmtH(t.total)}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="3" style="text-align:center;padding:14px;color:var(--text2)">${isWeek ? 'Chưa có dữ liệu OT trong tuần này' : 'Không có NV vượt mức trong kỳ này 🎉'}</td></tr>`;
}

// Biểu đồ line lên xuống: Tổng OT của từng phòng ban PHÁT SINH MỖI TUẦN (không luỹ kế)
// — để thấy rõ tuần nào tăng, tuần nào giảm, theo từng phòng ban trong tháng đang chọn.
function renderDashDeptLineChart() {
  killChart('cDashDeptLine'); killChart('cDashDeptLineBig');
  if (!activeMK || !DB[activeMK]) return;
  const periods = buildPeriods(activeMK);
  if (!periods.length) return;
  const allDepts = getAllDepts();
  const WK = ['#2D6CDF','#7B5EA7','#17a673','#e0455a','#0e9bb8','#d6559b'];
  const wkLabels = periods.map(p => `W${p.weekNum}`);
  document.getElementById('dashDeptLineLeg').innerHTML =
    periods.map((p,i)=>`<span><span class="ldot" style="background:${WK[i%WK.length]}"></span>${wkLabels[i]}${p.label?' · '+p.label:''}</span>`).join('');
  // OT phát sinh riêng mỗi tuần theo phòng ban (deltaTotal — cùng nguồn với phần còn lại của app)
  const weekly = allDepts.map(d => periods.map((p,pi) => {
    const t = getTotals(activeMK, d, pi).map(x=>x.deltaTotal);
    return Math.round((t.length ? t.reduce((a,b)=>a+b,0) : 0)*100)/100;
  }));
  const bigIdx = allDepts.indexOf('HCM-EC');
  const others = allDepts.map((d,i)=>i).filter(i=>i!==bigIdx);
  const grid = 'rgba(128,128,128,0.12)';
  const lbl = { barValueLabels:{ on:true } };
  const tip = { legend:{display:false}, tooltip:{ callbacks:{ title:i=>i[0].dataset.label, label:c=>` ${fmtH(c.raw)} (tuần này)` } }, ...lbl };
  const ds = (idxs) => periods.map((p,pi)=>({
    label: `W${p.weekNum}` + (p.label ? ' · '+p.label : ''), data: idxs.map(i=>weekly[i][pi]),
    backgroundColor: WK[pi%WK.length], borderRadius:4, maxBarThickness:34 }));
  if (bigIdx >= 0) {
    document.getElementById('dashDeptBigTitle').textContent = 'S-PROJECT (h)';
    CH['cDashDeptLineBig'] = new Chart(document.getElementById('cDashDeptLineBig'), {
      type:'bar', data:{ labels: wkLabels, datasets:[{ label:'S-PROJECT', data: weekly[bigIdx], backgroundColor: wkLabels.map((_,i)=>WK[i%WK.length]), borderRadius:5, maxBarThickness:46 }] },
      options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{display:false}, tooltip:{callbacks:{ title:i=>periods[i[0].dataIndex]?.label||'', label:c=>` ${fmtH(c.raw)} (tuần này)` }}, ...lbl },
        scales:{ x:{grid:{display:false}}, y:{beginAtZero:true, grace:'12%', grid:{color:grid}, ticks:{font:{size:10}}} } }
    });
  }
  CH['cDashDeptLine'] = new Chart(document.getElementById('cDashDeptLine'), {
    type:'bar', data:{ labels: others.map(i=>allDepts[i]), datasets: ds(others) },
    options:{ responsive:true, maintainAspectRatio:false, plugins:tip,
      scales:{ x:{grid:{display:false}, ticks:{font:{size:11}}}, y:{beginAtZero:true, grace:'12%', grid:{color:grid}, ticks:{font:{size:10}}} } }
  });
}

function renderBarChart(totals, showAll = false) {
  killChart('cBar');

  const chartEl = document.getElementById('cBar');
  const emptyEl = document.getElementById('cBarEmpty');

  // Theo tuần: CHỈ hiện Top 5 NV có OT cao nhất tuần đó (không liệt kê hết, tránh vỡ layout).
  const TOP_N = 5;
  const displayList = [...totals].sort((a,b) => b.total - a.total).slice(0, TOP_N);

  // Resize khung chart cho vừa đúng 5 cột (không để trống thừa / không bị bóp chữ).
  const chartWrap = chartEl ? chartEl.parentElement : null;
  if (chartWrap) chartWrap.style.height = '300px';

  if (!displayList.length) {
    if (chartEl) chartEl.style.display = 'none';
    if (!emptyEl) {
      const div = document.createElement('div');
      div.id = 'cBarEmpty';
      div.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;color:#5E7A4F;font-size:13px;font-weight:600;gap:8px;';
      div.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Không có dữ liệu';
      chartEl.parentNode.appendChild(div);
    } else { emptyEl.style.display = 'flex'; }
    return;
  }

  if (emptyEl) emptyEl.style.display = 'none';
  if (chartEl) chartEl.style.display = 'block';

  const cols = displayList.map(t => t.total > 70 ? '#C0392B' : '#7A9468');
  CH['cBar'] = new Chart(chartEl, {
    type:'bar',
    data:{
      labels: displayList.map(t => nvLabel(t)),
      datasets:[{
        data: displayList.map(t => t.total),
        backgroundColor: cols, borderWidth:0, borderRadius:4
      }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ top:24 } },
      plugins:{
        legend:{display:false},
        tooltip:{callbacks:{label:c=>` ${fmtH(c.raw)} · ${displayList[c.dataIndex]?.name}`}},
        barValueLabels:{on:true, suffix:'h' }
      },
      scales:{
        x:{grid:{display:false}, ticks:{font:{size:11},autoSkip:false,maxRotation:20}},
        y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}},
           min:0, max:Math.max(90, maxTot(displayList)+8)}
      }
    }
  });
}

// Donut chart: company-wide OT breakdown by status bucket (month mode).
// Each slice = total OT hours summed across employees in that bucket, with hours + % shown directly.
function renderMonthDonut(totals) {
  killChart('cBar');

  const chartEl = document.getElementById('cBar');
  const emptyEl = document.getElementById('cBarEmpty');
  if (chartEl && chartEl.parentElement) chartEl.parentElement.style.height = '420px';
  if (emptyEl) emptyEl.style.display = 'none';
  if (chartEl) chartEl.style.display = 'block';

  if (!totals.length) {
    if (chartEl) chartEl.style.display = 'none';
    if (!emptyEl) {
      const div = document.createElement('div');
      div.id = 'cBarEmpty';
      div.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;color:var(--text2);font-size:13px;font-weight:600;gap:8px;';
      div.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg> Không có dữ liệu';
      chartEl.parentNode.appendChild(div);
    } else { emptyEl.style.display = 'flex'; }
    return;
  }

  const groups = [
    { key:'o', label:'Bình thường ≤45h', color:'#7A9468' },
    { key:'w45', label:'Vượt mức 45 (45-70h)', color:'#E8A33D' },
    { key:'d', label:'Vượt mức (>70h)',          color:'#C0392B' }
  ];
  groups.forEach(g => { g.hours = 0; g.count = 0; });
  totals.forEach(t => {
    const g = groups.find(g => g.key === stOf(t.total));
    g.hours += t.total; g.count += 1;
  });
  groups.forEach(g => g.hours = Math.round(g.hours*60)/60);
  const grandTotal = Math.round(groups.reduce((a,g)=>a+g.hours,0)*60)/60;

  CH['cBar'] = new Chart(chartEl, {
    type:'doughnut',
    data:{
      labels: groups.map(g=>g.label),
      datasets:[{
        data: groups.map(g=>g.hours),
        backgroundColor: groups.map(g=>g.color),
        borderColor: '#ffffff',
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      cutout:'62%',
      layout:{ padding:{ top:55, bottom:25, left:75, right:75 } },
      plugins:{
        legend:{ display:false },
        tooltip:{ callbacks:{ label:c => {
          const g = groups[c.dataIndex];
          const pct = grandTotal ? Math.round(g.hours/grandTotal*1000)/10 : 0;
          return ` ${g.label}: ${fmtH(g.hours)} (${pct}%) · ${g.count} NV`;
        }}},
        donutCenterText:{ total: grandTotal },
        donutSliceLabels:{ groups, grandTotal }
      }
    },
    plugins:[donutCenterTextPlugin, donutSliceLabelsPlugin]
  });
}

// Draws "Tổng OT" + total hours in the center of the donut
const donutCenterTextPlugin = {
  id:'donutCenterText',
  afterDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.donutCenterText;
    if (!opts) return;
    const { ctx, chartArea:{left,right,top,bottom} } = chart;
    const cx = (left+right)/2, cy = (top+bottom)/2;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#1A1D29';
    ctx.fillText(`${fmtH(opts.total)}`, cx, cy-9);
    ctx.font = '600 10.5px "Inter", sans-serif';
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text2').trim() || '#6B7280';
    ctx.fillText('TỔNG OT CÔNG TY', cx, cy+13);
    ctx.restore();
  }
};

// Draws "Xh (Y%)" labels next to each donut slice
const donutSliceLabelsPlugin = {
  id:'donutSliceLabels',
  afterDraw(chart) {
    const opts = chart.options.plugins && chart.options.plugins.donutSliceLabels;
    if (!opts) return;
    const { ctx, chartArea } = chart;
    const meta = chart.getDatasetMeta(0);
    const { groups, grandTotal } = opts;
    ctx.save();
    meta.data.forEach((arc, i) => {
      const g = groups[i];
      if (!g || g.hours <= 0) return;
      const pct = grandTotal ? Math.round(g.hours/grandTotal*1000)/10 : 0;
      const angle = (arc.startAngle + arc.endAngle) / 2;
      const r = (arc.outerRadius + 20);
      let x = arc.x + Math.cos(angle) * r;
      let y = arc.y + Math.sin(angle) * r;
      x = Math.min(Math.max(x, 36), chart.width - 36);
      y = Math.min(Math.max(y, 16), chart.height - 16);
      ctx.textAlign = x < arc.x ? 'right' : x > arc.x ? 'left' : 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = g.color;
      ctx.fillText(`${fmtH(g.hours)}`, x, y-7);
      ctx.font = '500 10px "Inter", sans-serif';
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text2').trim() || '#6B7280';
      ctx.fillText(`${pct}% · ${g.count} NV`, x, y+7);
    });
    ctx.restore();
  }
};


// Hiển thị Top 8 NV cao nhất CHỈ trong tuần/mốc đang được chọn (không cộng dồn cả 4 tuần).
function renderTrendPeriodChart(deptFilter, periodIdx) {
  killChart('cTrendPeriod');
  if (!activeMK) return;
  const periods = buildPeriods(activeMK);
  if (!periods.length) return;
  if (periodIdx === undefined || periodIdx === null || periodIdx >= periods.length) periodIdx = periods.length - 1;

  const finalTotals = applyWeekDelta(getTotals(activeMK, deptFilter, periodIdx))
    .sort((a,b)=>b.total-a.total).slice(0,8);
  const legend = document.getElementById('trendLegend');
  legend.innerHTML = `<span style="color:var(--text2);font-weight:500">${periods[periodIdx]?.label || ''}</span>`;

  const data = finalTotals.map(t=>t.total);
  const cols = finalTotals.map(t => t.total>70?'#C0392B':'#7A9468');
  const maxVal = data.length ? Math.max(...data) : 80;
  CH['cTrendPeriod'] = new Chart(document.getElementById('cTrendPeriod'), {
    type:'bar',
    data:{ labels: finalTotals.map(t=>nvLabel(t)),
           datasets:[{data, backgroundColor:cols, borderWidth:0, borderRadius:4, label:'OT (h)'}]},
    options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ right:44, top:10, bottom:4, left:4 } },
      plugins:{legend:{display:false}, barValueLabels:{on:true,suffix:'h'},
        tooltip:{callbacks:{label:c=>` ${fmtH(c.raw)}`}}},
      scales:{
        x:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:11}},
            suggestedMax: Math.ceil(maxVal * 1.22) },
        y:{ grid:{display:false}, ticks:{font:{size:10}, padding:6} }
      }}
  });
}

function renderDashTable(totals, periods) {
  const fs = document.getElementById('stFilter')?.value || 'all';
  const q  = (document.getElementById('nvSearch')?.value || '').toLowerCase();
  if (!totals) {
    const df = document.getElementById('deptFilterDash')?.value || '__all__';
    totals = getTotals(activeMK, df, activePeriod);
  }
  if (!periods) periods = activeMK ? buildPeriods(activeMK) : [];
  const rows = totals.filter(t => {
    if (fs !== 'all' && stOf(t.total) !== fs) return false;
    if (q && !t.name.toLowerCase().includes(q) && !String(t.staffCode||'').toLowerCase().includes(q)) return false;
    if (empProjectFilter && !empProjectFilter.codes.includes(t.staffCode)) return false;
    return true;
  });
  // Sắp xếp: Vượt mức (>70h) trên cùng → Vượt mức 45 (45-70h) → Bình thường; trong mỗi nhóm lớn → nhỏ
  const stRank = t => { const k = stOf(t.total); return k === 'd' ? 0 : k === 'w45' ? 1 : 2; };
  rows.sort((a, b) => stRank(a) - stRank(b) || b.total - a.total || String(a.name).localeCompare(String(b.name)));
  document.getElementById('dtHead').innerHTML =
    `<tr><th>Staff Code</th><th>Nhân viên <span style="font-weight:400;color:var(--text3)">/ Employee</span></th><th>Phòng ban <span style="font-weight:400;color:var(--text3)">/ Dept</span></th><th>OT bình thường <span style="font-weight:400;color:var(--text3)">/ Normal OT</span></th><th>OT sau 22h <span style="font-weight:400;color:var(--text3)">/ Night OT</span></th><th>Tổng OT luỹ kế <span style="font-weight:400;color:var(--text3)">/ Total OT</span></th><th>% Giới hạn KPI <span style="font-weight:400;color:var(--text3)">(45h)</span></th><th>% Giới hạn Chi trả <span style="font-weight:400;color:var(--text3)">(70h)</span></th><th>Trạng thái <span style="font-weight:400;color:var(--text3)">/ Status</span></th></tr>`;
  document.getElementById('dtBody').innerHTML = rows.map(t => {
    // % Giới hạn KPI: tính trên mốc 45h/tháng (mục tiêu KPI nội bộ) — % Giới hạn Chi trả: tính
    // trên mốc 70h/tháng (mức trần được công ty chi trả OT theo quy định) — 2 mốc khác nhau,
    // hiển thị riêng để PM/HR phân biệt rõ "vượt KPI" khác với "vượt mức chi trả".
    const pctKpi = Math.min(999, Math.round(t.total/45*100));
    const pctPay = Math.min(999, Math.round(t.total/70*100));
    const fcKpi  = pctKpi>=100 ? '#C0392B' : pctKpi>=80 ? '#E8A33D' : '#7A9468';
    const fcPay  = pctPay>=100 ? '#C0392B' : pctPay>=80 ? '#E8A33D' : '#7A9468';
    const fc  = stOf(t.total)==='d'?'#C0392B':stOf(t.total)==='w45'?'#E8A33D':'#7A9468';
    const over = t.total > 70;
    const rc = over ? 'color:#C0392B;font-weight:700' : '';
    const rawNight = t.nightTotal || 0;
    // OT sau 22h hiển thị KHÔNG được vượt quá Tổng OT chính thức (Tổng = MAX(0, giờ làm − quota) —
    // nếu quota đã "hấp thụ" hết OT tháng đó, phần giờ khuya thô cũng không còn được công nhận riêng).
    // Cách này đảm bảo LUÔN ĐÚNG: OT bình thường + OT sau 22h = Tổng OT luỹ kế (không còn lệch số).
    const night = Math.min(rawNight, t.total);
    const normal = Math.round((t.total - night)*60)/60;
    const projInfo = t.staffCode ? findEmployeeProject(t.staffCode, document.getElementById('pg-employees')?.classList.contains('show') ? empMK : activeMK) : null;
    const projName = projInfo ? projShort(projInfo.proj) : '';
    const mvTxt = t.staffCode ? midCycleMoveText(t.staffCode, document.getElementById('pg-employees')?.classList.contains('show') ? empMK : activeMK) : '';
    const deptDisplay = mvTxt ? `${projInfo ? projInfo.group : t.dept}: ${mvTxt}` : ((projInfo && !projInfo.proj.startsWith('__')) ? `${projInfo.group}/${projName}` : (projInfo ? projInfo.group : t.dept));
    // Tích hợp Chi tiết OT theo ngày NGAY TẠI ĐÂY — bấm tên NV để mở/đóng, thay vì phải xem 1 danh
    // sách tách riêng ở dưới trang. Dùng đúng tháng đang xem của trang hiện tại (Danh sách NV OT
    // dùng empMK, Dashboard dùng activeMK) — tự nhận diện qua trang nào đang hiển thị.
    const detailMk = document.getElementById('pg-employees')?.classList.contains('show') ? empMK : activeMK;
    const rowKey = (t.staffCode || t.name).replace(/[^a-zA-Z0-9]/g,'_');
    const nameEsc = t.name.replace(/'/g,"\\'");
    return `<tr>
      <td style="font-family:var(--font-mono);font-size:11px;${over?'color:#C0392B;font-weight:700':'color:var(--text2)'}">${t.staffCode||'—'}</td>
      <td style="${over?'font-weight:700;color:#C0392B':'font-weight:500'}">
        <span style="cursor:pointer;text-decoration:underline dotted" title="Bấm để xem chi tiết OT theo ngày" onclick="toggleEmpOtDetailRow('${rowKey}','${detailMk}','${nameEsc}')">${t.name}</span>${over ? ' <span class="late-dot" title="Vượt 70h OT"></span>' : (t.total > 45 ? ' <span class="late-dot y" title="Vượt 45h OT"></span>' : '')}
      </td>
      <td style="color:var(--text2)" title="${deptDisplay}">${deptDisplay}</td>
      <td style="color:var(--text2)">${fmtH(normal)}</td>
      <td style="${night>0?'font-weight:600;color:#6B4FA0':'color:var(--text3)'}">${night>0?fmtH(night):'—'}</td>
      <td style="${rc || 'font-weight:700'}">${fmtH(t.total)}</td>
      <td><div style="font-size:10px;color:var(--text2)">${pctKpi}%</div>
          <div class="pb"><div class="pf" style="width:${Math.min(100,pctKpi)}%;background:${fcKpi}"></div></div></td>
      <td><div style="font-size:10px;color:var(--text2)">${pctPay}%</div>
          <div class="pb"><div class="pf" style="width:${Math.min(100,pctPay)}%;background:${fcPay}"></div></div></td>
      <td>${stBadge(t.total)}</td></tr>
    <tr id="empOtDetailRow_${rowKey}" style="display:none"><td colspan="9" style="background:var(--bg2);padding:12px 16px" id="empOtDetailContent_${rowKey}"></td></tr>`;
  }).join('') || `<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--text2)">Không tìm thấy kết quả. <span style="color:var(--text3)">/ No results found.</span></td></tr>`;
}

// ============================================================
//  DANH SÁCH NHÂN VIÊN OT (Employee OT List) — trang riêng, độc lập với Dashboard
//  Có Theo tuần / Theo tháng riêng (empTab/empPeriod/empMK), dùng lại renderDashTable()
//  để vẽ đúng 1 bộ cột giống bản gốc (Staff Code, Tên, Phòng ban, Tổng OT, %, Trạng thái).
// ============================================================
function setEmpMK(mk) { empMK = mk; empPeriod = null; renderEmployeeList(); }

function setEmpTab(tab) {
  empTab = tab;
  document.getElementById('empTabWeek').classList.toggle('active', tab==='week');
  document.getElementById('empTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('empTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('empTabYear').classList.toggle('active', tab==='year');
  document.getElementById('empWeekBar').style.display = tab==='week' ? 'flex' : 'none';
  renderEmployeeList();
}

function setEmpPeriod(i) { empPeriod = i; renderEmployeeList(); }

function renderEmployeeMonthSel() {
  const keys = Object.keys(DB).sort();
  const el = document.getElementById('empMonthSel');
  if (!el) return;
  if (!keys.length) { el.innerHTML = '<option>Chưa có dữ liệu</option>'; return; }
  if (!empMK || !DB[empMK]) empMK = (activeMK && DB[activeMK]) ? activeMK : keys[keys.length-1];
  el.innerHTML = keys.map(mk =>
    `<option value="${mk}" title="${fmtCompanyMK(mk)}" ${mk===empMK?'selected':''}>${fmtMK(mk)}</option>`
  ).join('');
}

function renderEmployeePeriodChips() {
  const el = document.getElementById('empPeriodChips');
  if (!el) return;
  if (!empMK || !DB[empMK]) { el.innerHTML = ''; return; }
  const periods = buildPeriods(empMK);
  if (!periods.length) { el.innerHTML = '<span style="font-size:12px;color:var(--text2)">Chưa có dữ liệu</span>'; return; }
  if (empPeriod === null || empPeriod >= periods.length) empPeriod = periods.length - 1;
  el.innerHTML = periods.map((p,i) => `
    <button class="chip ${i===empPeriod?'active':''}" onclick="setEmpPeriod(${i})">${p.label}</button>
  `).join('');
}

// ── Chi tiết OT theo từng ngày — hiển thị đúng giờ vào/ra trong file chấm công + cách tính từng ngày.
function computeEmployeeDailyOt(mk, name) {
  if (!mk || !DB[mk] || !DB[mk].employees[name]) return null;
  const e = DB[mk].employees[name];
  const days = e.days || {}, quotaDays = e.quotaDays || {}, io = e.io || {};
  const isos = [...new Set([...Object.keys(days), ...Object.keys(quotaDays), ...Object.keys(io)])].sort();
  const rows = isos.map(iso => {
    const p = io[iso] ? io[iso].split('-') : null;
    const inM = p && p[0] !== '' ? +p[0] : null, outM = p && p[1] !== '' ? +p[1] : null;
    const worked = days[iso] || 0, quota = quotaDays[iso] || 0;
    return { iso, inM, outM, hasIo: !!p, worked, quota, ot: dayOtH(worked, quota) };
  });
  const totalOt = Math.round(rows.reduce((s, d) => s + Math.round(d.ot * 60), 0)) / 60;
  const totalWorked = Math.round(rows.reduce((s, d) => s + Math.round(d.worked * 60), 0)) / 60;
  const totalQuota = rows.reduce((s, d) => s + d.quota, 0);
  const otDays = rows.filter(d => d.ot > 0).length;
  return { name, staffCode: e.staffCode || '', dept: e.dept || '', rows, totalOt, totalWorked, totalQuota, otDays, hasIo: rows.some(r => r.hasIo) };
}
const DOW_VI = ['CN','T2','T3','T4','T5','T6','T7'];
function hmStr(m) { return m === null || m === undefined ? '—' : String(Math.floor(m/60)).padStart(2,'0') + ':' + String(m%60).padStart(2,'0'); }
// Giải thích 1 ngày: dòng công thức + ghi chú
function otDayExplain(d) {
  const notes = [];
  const hol = isVNHoliday(d.iso);
  if (hol) notes.push('Ngày lễ: quota 0h');
  if (!d.hasIo && !d.worked) return { calc: '', notes: ['Không có dữ liệu chấm công'] };
  if (d.inM === null || d.outM === null) {
    if (d.hasIo) notes.push(d.inM === null ? 'Thiếu giờ vào → 0 giờ làm' : 'Thiếu giờ ra → 0 giờ làm');
    return { calc: '', notes };
  }
  const inR = Math.max(d.inM, WORKDAY_START);
  if (d.inM < WORKDAY_START) notes.push(`Vào sớm ${hmStr(d.inM)} → tính từ 08:00`);
  const mor = Math.max(0, Math.min(720, d.outM) - inR), aft = Math.max(0, d.outM - Math.max(780, inR));
  const parts = [];
  if (mor > 0) parts.push(`${hmStr(inR)}→12:00 = ${fmtH(mor/60)}`);
  if (aft > 0) parts.push(`13:00→${hmStr(d.outM)} = ${fmtH(aft/60)}`);
  if (d.outM > 22*60) notes.push('Có giờ sau 22:00 (OT đêm)');
  return { calc: parts.join(' + ') + ' = ' + fmtH(d.worked), notes };
}
function toggleEmpOtDetailRow(rowKey, mk, name) {
  const tr = document.getElementById('empOtDetailRow_'+rowKey);
  if (!tr) return;
  const isHidden = tr.style.display === 'none';
  tr.style.display = isHidden ? 'table-row' : 'none';
  if (!isHidden) return;
  const content = document.getElementById('empOtDetailContent_'+rowKey);
  const emp = computeEmployeeDailyOt(mk, name);
  if (!emp || !emp.rows.length) { content.innerHTML = '<div style="padding:10px 4px;color:var(--text2);font-size:12.5px">Chưa có dữ liệu chấm công.</div>'; return; }
  const guide = `<div style="font-size:12px;line-height:1.7;background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:10px 14px;margin-bottom:10px">
      <b>Cách tính OT</b> (áp dụng cho từng ngày, rồi cộng các ngày có OT):<br>
      ① <b>Giờ làm</b> = (giờ ra − giờ vào) trừ nghỉ trưa 12:00–13:00. Vào sớm trước 08:00 vẫn tính từ 08:00. Tính đúng từng phút, không làm tròn.<br>
      ② <b>Quota</b> (giờ tiêu chuẩn): T2–T6 = 8h · T7 = 4h · CN và ngày lễ = 0h.<br>
      ③ <b>OT ngày</b> = Giờ làm − Quota (nếu âm thì = 0, không bù trừ giữa các ngày).<br>
      ④ Thiếu giờ vào hoặc giờ ra → ngày đó 0 giờ làm (không tự giả định giờ).<br>
      ⑤ <b>Tổng OT</b> = cộng OT các ngày. Giờ vào/ra lấy nguyên từ file chấm công đã upload.
    </div>`;
  const warn = emp.hasIo ? '' : `<div style="font-size:12px;color:#B9770E;margin-bottom:8px">⚠ Tháng này được upload trước khi app lưu giờ vào/ra — hãy upload lại file chấm công để hiện đủ giờ vào/ra. Bảng dưới chỉ có giờ làm và quota.</div>`;
  const body = emp.rows.map(d => {
    const dow = new Date(d.iso+'T00:00:00').getDay(), x = otDayExplain(d);
    const bad = d.hasIo && (d.inM === null || d.outM === null);
    return `<tr${d.ot > 0 ? ' style="background:rgba(192,57,43,.06)"' : ''}>
      <td class="num">${d.iso.slice(8,10)}/${d.iso.slice(5,7)}</td><td>${DOW_VI[dow]}</td>
      <td class="num"${d.hasIo && d.inM === null ? ' style="color:#C0392B"' : ''}>${d.hasIo ? hmStr(d.inM) : '—'}</td>
      <td class="num"${d.hasIo && d.outM === null ? ' style="color:#C0392B"' : ''}>${d.hasIo ? hmStr(d.outM) : '—'}</td>
      <td style="font-size:11.5px;color:var(--text2)">${x.calc}${x.notes.length ? `<div style="color:${bad ? '#C0392B' : 'var(--text2)'}">${x.notes.join(' · ')}</div>` : ''}</td>
      <td class="num">${fmtH(d.worked)}</td><td class="num">${fmtH(d.quota)}</td>
      <td class="num" style="${d.ot > 0 ? 'color:#C0392B;font-weight:700' : 'color:var(--text2)'}">${d.worked ? (d.ot > 0 ? '+' + fmtH(d.ot) : '0') : '0'}</td></tr>`;
  }).join('');
  content.innerHTML = '<div style="max-width:860px">' + warn + guide + `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <span style="font-size:11.5px;background:var(--accent-bg);color:var(--accent);padding:3px 10px;border-radius:999px;font-weight:600">Tổng OT: ${fmtH(emp.totalOt)} (${emp.otDays} ngày có OT)</span>
      <span style="font-size:11.5px;background:var(--bg2);padding:3px 10px;border-radius:999px">Tổng giờ làm: ${fmtH(emp.totalWorked)}</span>
      <span style="font-size:11.5px;background:var(--bg2);padding:3px 10px;border-radius:999px">Tổng quota: ${fmtH(emp.totalQuota)}</span>
    </div>
    <div style="overflow-x:auto"><table style="font-size:12px;width:100%;table-layout:auto"><thead><tr><th>Ngày</th><th>Thứ</th><th>Giờ vào</th><th>Giờ ra</th><th>Cách tính giờ làm</th><th>Giờ làm</th><th>Quota</th><th>OT ngày</th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr style="font-weight:700"><td colspan="5">Tổng</td><td class="num">${fmtH(emp.totalWorked)}</td><td class="num">${fmtH(emp.totalQuota)}</td><td class="num" style="color:#C0392B">${fmtH(emp.totalOt)}</td></tr></tfoot></table></div></div>`;
}

function renderEmployeeList() {
  if (empTab === 'quarter' || empTab === 'year') { pvRender('emp'); return; }
  pvLeave('emp');
  renderEmployeeMonthSel();
  const weekBar = document.getElementById('empWeekBar');
  if (weekBar) weekBar.style.display = empTab==='week' ? 'flex' : 'none';
  document.getElementById('empTabWeek')?.classList.toggle('active', empTab==='week');
  document.getElementById('empTabMonth')?.classList.toggle('active', empTab==='month');
  if (empTab === 'week') renderEmployeePeriodChips();

  const banner = document.getElementById('empProjectFilterBanner');
  if (banner) {
    if (empProjectFilter) {
      banner.style.display = 'flex';
      document.getElementById('empProjectFilterText').innerHTML =
        `🔎 Đang lọc theo dự án: <strong>${empProjectFilter.group}/${empProjectFilter.proj}</strong> (${empProjectFilter.codes.length} NV)`;
    } else {
      banner.style.display = 'none';
    }
  }

  if (!empMK || !DB[empMK]) {
    document.getElementById('dtHead').innerHTML = '';
    document.getElementById('dtBody').innerHTML =
      '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text2)">Chưa có dữ liệu. Vào tab Upload để bắt đầu.</td></tr>';
    const tt = document.getElementById('empTableTitle');
    if (tt) tt.textContent = '';
    return;
  }
  const df = document.getElementById('empDeptFilter')?.value || '__all__';
  const periods = buildPeriods(empMK);
  const periodIdx = empTab === 'month' ? periods.length-1 : empPeriod;
  let totals = getTotals(empMK, df, periodIdx);
  if (empTab === 'week') totals = applyWeekDelta(totals);
  const tt = document.getElementById('empTableTitle');
  if (tt) tt.textContent = empTab === 'month' ? fmtMK(empMK) : (periods[periodIdx] ? periods[periodIdx].label : '');
  renderDashTable(totals, periods);
}

// ============================================================
//  PHÒNG BAN
// ============================================================
function renderDept() {
  if (deptTab === 'quarter' || deptTab === 'year') { pvRender('dept'); return; }
  pvLeave('dept');
  const dSel = document.getElementById('deptSel').value;
  const mk   = document.getElementById('deptMonthSel').value || activeMK;
  if (!mk || !DB[mk]) return;

  const allDepts = Object.keys(DB[mk].depts || {}).sort();
  const depts    = dSel === '__all__' ? allDepts : [dSel];
  const periods  = buildPeriods(mk);

  // Render period buttons for week tab
  const pBtns = document.getElementById('deptPeriodBtns');
  if (periods.length) {
    if (deptPeriodIdx === null || deptPeriodIdx >= periods.length) deptPeriodIdx = periods.length - 1;
    pBtns.innerHTML = periods.map((p,i) => `<button class="wbtn ${i===deptPeriodIdx?'active':''}" onclick="deptPeriodIdx=${i};renderDept()">${p.label}</button>`).join('');
  }

  // pIdx for data: week tab = selected period, month tab = last period (full month)
  const pIdx = deptTab === 'week' ? deptPeriodIdx : periods.length - 1;

  const deptStats = depts.map((d,i) => {
    const tots = getTotals(mk, d, pIdx).map(t=>t.total);
    const total = Math.round(tots.reduce((a,b)=>a+b,0)*60)/60;
    const over = tots.filter(t => t > 70).length;
    const ci   = allDepts.indexOf(d);
    return { name:d, nvCount: tots.length, total, over,
             overPct: tots.length ? Math.round(over/tots.length*100) : 0,
             color: DEPT_COLORS[ci % DEPT_COLORS.length] };
  });

  const periodLabel = periods[pIdx]?.label || 'Cả tháng';
  const titleEl = document.getElementById('deptAvgTitle');
  if (titleEl) titleEl.textContent = `Tổng OT luỹ kế theo phòng ban — ${periodLabel}`;

  document.getElementById('deptMetrics').innerHTML = deptStats.map(d => `
    <div class="mc">
      <div class="ml" style="display:flex;align-items:center;gap:5px">
        <span style="width:9px;height:9px;border-radius:2px;background:${d.color};flex-shrink:0"></span>${d.name}
      </div>
      <div class="mv">${fmtH(d.total)}</div>
      <div class="ms">${d.nvCount} NV${deptTab==='week' ? '' : ` &middot; ${d.over} vượt 70h`}</div>
    </div>`).join('');

  document.getElementById('deptLegend').innerHTML =
    deptStats.map(d=>`<span><span class="ldot" style="background:${d.color}"></span>${d.name}</span>`).join('');

  killChart('cDeptAvg');
  const deptAvgMax = Math.max(1, ...deptStats.map(d=>d.total));
  CH['cDeptAvg'] = new Chart(document.getElementById('cDeptAvg'), {
    type:'bar',
    data:{ labels: deptStats.map(d=>d.name),
           datasets:[{data:deptStats.map(d=>d.total), backgroundColor:deptStats.map(d=>d.color), borderWidth:0, borderRadius:5, label:'Tổng giờ OT'}]},
    options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:26,right:10,left:6,bottom:6}},
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${fmtH(c.raw)} tổng luỹ kế`}}, barValueLabels:{on:true,suffix:'h'}},
      scales:{x:{grid:{display:false},ticks:{font:{size:10}}},
              y:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10}}, suggestedMax: Math.ceil(deptAvgMax*1.18)}}}});

  // "% NV vượt 70h" chỉ có ý nghĩa ở tab THÁNG (ngưỡng 70h/tháng) — ẩn hẳn khi đang xem Theo tuần.
  const overCard = document.getElementById('deptOverCard');
  const chartsGrid = document.getElementById('deptChartsGrid');
  if (deptTab === 'week') {
    if (overCard) overCard.style.display = 'none';
    if (chartsGrid) chartsGrid.style.gridTemplateColumns = '1fr';
    killChart('cDeptOver');
  } else {
    if (overCard) overCard.style.display = '';
    if (chartsGrid) chartsGrid.style.gridTemplateColumns = '';
    killChart('cDeptOver');
    CH['cDeptOver'] = new Chart(document.getElementById('cDeptOver'), {
      type:'bar',
      data:{
        labels: deptStats.map(d => d.name),
        datasets:[{
          data: deptStats.map(d => d.overPct),
          backgroundColor: deptStats.map(d => d.overPct > 50 ? '#C0392B' : d.overPct > 20 ? '#E8A33D' : '#7A9468'),
          borderWidth: 0, borderRadius: 4, label:'% vượt 70h'
        }]
      },
      options:{
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        layout:{ padding:{ right:34, top:4, bottom:4, left:4 } },
        plugins:{ legend:{display:false}, tooltip:{callbacks:{label: c => ` ${c.raw}% nhân viên vượt 70h`}}, barValueLabels:{on:true, suffix:'%' }},
        scales:{
          x:{ grid:{color:'rgba(128,128,128,0.1)'}, ticks:{font:{size:10}}, max:100 },
          y:{ grid:{display:false}, ticks:{font:{size:11}} }
        }
      }
    });
  }

  const showDept = dSel === '__all__' ? null : dSel;
  document.getElementById('deptTableTitle').textContent = `${showDept || 'Tất cả phòng ban / All depts'} — ${periodLabel}`;
  // Bảng phòng ban: hiển thị tổng hợp theo phòng ban (không list từng NV), kèm nút Chi tiết
  document.getElementById('deptTHead').innerHTML =
    `<tr><th>Phòng ban</th><th>Số NV</th><th>Tổng OT (h)</th><th>Vượt 70h</th><th></th></tr>`;
  const deptRows = (showDept ? [showDept] : deptStats.map(d=>d.name)).map(dname => {
    const ds = deptStats.find(d=>d.name===dname);
    if (!ds) return '';
    const ci = allDepts.indexOf(dname);
    const col = DEPT_COLORS[ci % DEPT_COLORS.length];
    const isEC = dname === 'HCM-EC';
    const boxIdD = `deptProjBox_${mk.replace(/[^a-zA-Z0-9]/g,'_')}_${deptTab}`;
    let row = `<tr>
      <td><span style="display:inline-flex;align-items:center;gap:6px;font-weight:600">
        <span style="width:10px;height:10px;border-radius:3px;background:${col};flex-shrink:0"></span>${dname}</span>${isEC ? projectExpandButtonHtml(boxIdD) : ''}</td>
      <td>${ds.nvCount}</td>
      <td style="font-weight:700;font-family:var(--font-mono)">${fmtH(ds.total)}</td>
      <td>${ds.over>0?`<span class="badge bd">${ds.over}</span>`:'<span style="color:var(--text3)">—</span>'}</td>
      <td><button class="btn" onclick="goPage('employees','${cJ(dname)}')" style="padding:3px 10px;font-size:11px">Chi tiết →</button></td></tr>`;
    if (isEC) {
      row += `<tr><td colspan="5" style="padding:0;border:none"><div id="${boxIdD}" style="display:none;padding:8px 0 8px 18px"></div></td></tr>`;
      const useDeltaD = deptTab === 'week';
      const projRowsD = projectsInGroup('HCM-EC').sort().map(proj => {
        const s = getProjectOTForPeriod('HCM-EC', proj, mk, pIdx, useDeltaD);
        return { name: (/^HCM[\s-]+RED[\s-]*DRAGON$/i.test(proj) ? projShort(proj) : proj), display: fmtH(s.total), nv: s.nvCount };
      });
      setTimeout(() => fillProjectBox(boxIdD, projRowsD, 'OT (h)'), 0);
    }
    return row;
  }).join('') || `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>`;
  document.getElementById('deptTBody').innerHTML = deptRows;

  // Chart mới: OT theo dự án (HCM-EC) — đúng theo kỳ đang xem (tuần/tháng)
  if (allDepts.includes('HCM-EC')) {
    const useDeltaChart = deptTab === 'week';
    const projEntriesD = projectsInGroup('HCM-EC').sort().map(proj => {
      const s = getProjectOTForPeriod('HCM-EC', proj, mk, pIdx, useDeltaChart);
      return { name: projShort(proj), value: s.total, tip: unassignedTip('HCM-EC', proj, mk, pIdx, useDeltaChart) };
    }).filter(e => e.value > 0);
    const lblD = document.getElementById('deptProjChartLabel');
    if (lblD) lblD.textContent = periodLabel;
    renderGenericProjectBarChart(CH, killChart, 'cDeptProj',
      document.getElementById('cDeptProj'), document.getElementById('cDeptProjEmpty'),
      projEntriesD, 'h', '#6B4FA0');
    const card = document.getElementById('deptProjCard');
    if (card) card.style.display = 'block';
  } else {
    killChart('cDeptProj');
    const card = document.getElementById('deptProjCard');
    if (card) card.style.display = 'none';
  }
}

// ============================================================
//  SO SÁNH
// ============================================================
function renderCompare() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) {
    ['cCmpTrend','cCmpDept','cRisk','cPeriodTrend','cPeriodDept'].forEach(killChart);
    const sel = document.getElementById('cmpMonthSel');
    if (sel) sel.innerHTML = '<option>Chưa có dữ liệu</option>';
    return;
  }

  // Populate month selector without resetting current value
  const cmpMonthSel = document.getElementById('cmpMonthSel');
  const prevVal = cmpMonthSel.value;
  cmpMonthSel.innerHTML = keys.map(mk=>`<option value="${mk}">${fmtMK(mk)}</option>`).join('');
  if (keys.includes(prevVal)) cmpMonthSel.value = prevVal;
  else cmpMonthSel.value = keys[keys.length-1];

  // Chỉ render đúng tab đang active (tránh dựng dư 3 lần biểu đồ cho cả 3 tab mỗi lần vào trang).
  if (cmpTab === 'week') renderCompareWeek();
  else if (cmpTab === 'quarter' || cmpTab === 'year') periodRun(cmpTab, 'cmp-quarter', renderCompareQuarter);
  else renderCompareMonth();
}

// ── Weekly compare: OT per individual week window (incremental, not cumulative) ──
function renderCompareWeek() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) return;
  const allDepts = getAllDepts();

  // Sync month selector
  const cmpMonthSel = document.getElementById('cmpMonthSel');
  const prevVal = cmpMonthSel.value;
  cmpMonthSel.innerHTML = keys.map(mk=>`<option value="${mk}" title="${fmtCompanyMK(mk)}">${fmtMK(mk)}</option>`).join('');
  if (keys.includes(prevVal)) cmpMonthSel.value = prevVal;
  else cmpMonthSel.value = keys[keys.length-1];

  const cmpMk = cmpMonthSel.value;
  const periods = buildPeriods(cmpMk);
  if (!periods.length) {
    ['cPeriodTrend','cPeriodDept'].forEach(killChart);
    document.getElementById('periodTBody').innerHTML =
      '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text2)">Chưa có dữ liệu cho tháng này.</td></tr>';
    return;
  }

  // OT tuần theo phòng ban — giữ 1 chữ số thập phân, không Math.round sớm.
  // Tổng công ty = Σ phòng ban đang hiển thị (cùng nguồn) → cộng tay luôn khớp biểu đồ/bảng.
  function getWeeklySum(mk, dept, pi) {
    const s = getTotals(mk, dept, pi).reduce((a, t) => a + (t.deltaTotal || 0), 0);
    return Math.round(s * 10) / 10;
  }

  // Week labels (short): based on actual weekNum, not array position
  const weekLabels = periods.map((p) => `W${p.weekNum}`);

  // Ma trận [tuần][phòng ban] — chart phòng ban + tổng công ty dùng chung
  const deptWeekMatrix = periods.map((p, pi) => allDepts.map(d => getWeeklySum(cmpMk, d, pi)));
  const companyWeekTotal = deptWeekMatrix.map(row => Math.round(row.reduce((a, b) => a + b, 0) * 10) / 10);

  // Chart 1: Grouped bar — mỗi phòng ban = 1 nhóm sát nhau (W1…Wn), nhóm cách nhau rõ;
  // tuần = 0 vẫn hiện nhãn "0" + minBarLength để không bị tưởng thiếu cột.
  document.getElementById('periodDeptLeg').innerHTML =
    allDepts.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('') +
    `<span style="margin-left:8px;font-size:11px;color:var(--text3)">· Mỗi cụm cột = 1 phòng ban (W1→W${periods.length})</span>`;

  const periodDeptCanvas = document.getElementById('cPeriodDept');
  if (periodDeptCanvas?.parentElement) {
    periodDeptCanvas.parentElement.style.height = Math.max(360, 280 + periods.length * 8) + 'px';
  }

  killChart('cPeriodDept');
  const WEEK_COLORS = ['#2D6CDF','#7B5EA7','#17a673','#e0455a','#0e9bb8','#d6559b'];
  const deptDatasets = periods.map((p,pi) => ({
    label: weekLabels[pi],
    data: deptWeekMatrix[pi],
    backgroundColor: WEEK_COLORS[pi % WEEK_COLORS.length]+'CC',
    borderColor: WEEK_COLORS[pi % WEEK_COLORS.length],
    borderWidth:1, borderRadius:3,
    minBarLength: 3 // cột 0h vẫn có “chân” nhỏ để thấy slot tuần
  }));

  CH['cPeriodDept'] = new Chart(periodDeptCanvas, {
    type:'bar',
    data:{ labels: allDepts, datasets: deptDatasets },
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ top: 18 } },
      datasets:{
        bar:{
          categoryPercentage: 0.72, // khoảng trống giữa các PHÒNG BAN (nhóm)
          barPercentage: 0.92       // cột tuần trong cùng nhóm sát nhau
        }
      },
      plugins:{
        deptGroupBands:{on:true,},
        barValueLabels:{on:true, showZero:true, fontSize:9, suffix:'' },
        legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:10,
          generateLabels: chart => periods.map((p,i)=>({
            text: weekLabels[i], fillStyle: WEEK_COLORS[i%WEEK_COLORS.length],
            strokeStyle: WEEK_COLORS[i%WEEK_COLORS.length], lineWidth:1, hidden:false, index:i
          }))
        }},
        tooltip:{callbacks:{
          title: items => {
            const dept = items[0]?.label || '';
            const week = periods[items[0]?.datasetIndex]?.label || '';
            return dept ? `${dept} · ${week}` : week;
          },
          label:c=>` ${c.dataset.label}: ${fmtH(c.raw)} (phát sinh trong tuần)`
        }}
      },
      scales:{
        x:{grid:{display:false}, ticks:{font:{size:11, weight:'600'}, color: getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#211F1C'}},
        y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}},
           title:{display:true, text:'Tổng OT phát sinh trong tuần (h)', font:{size:10}, color:'#8A8378'},
           beginAtZero:true}
      }
    }
  });

  // Chart 2: Bar — TỔNG OT toàn công ty = Σ phòng ban (cùng deptWeekMatrix)
  killChart('cPeriodTrend');
  const ptShortLabels = periods.map(p => `W${p.weekNum}`);
  CH['cPeriodTrend'] = new Chart(document.getElementById('cPeriodTrend'), {
    type:'bar',
    data:{
      labels: ptShortLabels,
      datasets:[
        { type:'bar', label:'Tổng OT trong tuần (h)', data:companyWeekTotal,
          backgroundColor:'rgba(45,108,223,0.7)', borderColor:'#2D6CDF',
          borderWidth:1, borderRadius:4, yAxisID:'y' }
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{
        legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:10}},
        barValueLabels:{on:true, suffix:'' },
        tooltip:{callbacks:{
          title: items => periods[items[0].dataIndex]?.label || '',
          label:c=>` ${c.dataset.label}: ${fmtH(c.raw)}`
        }}
      },
      scales:{
        x:{grid:{display:false}, ticks:{font:{size:10}}},
        y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}},
           position:'left', title:{display:true, text:'Tổng OT công ty trong tuần (h)', font:{size:10}, color:'#8A8378'}}
      }
    }
  });

  // Table — cùng số liệu với 2 chart
  const weekBoxId = 'cmpProjBox_week';
  document.getElementById('periodTHead').innerHTML =
    `<tr><th>Tuần<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Week</i></th>${allDepts.map(d=>`<th>${d}${d==='HCM-EC'?projectExpandButtonHtml(weekBoxId):''}</th>`).join('')}<th>Tổng công ty</th></tr>`;
  const periodRowsHtml = periods.map((p,pi) => {
    const deptCells = deptWeekMatrix[pi].map(val =>
      `<td style="font-family:var(--font-mono)">${fmtH(val)}</td>`
    ).join('');
    const co = companyWeekTotal[pi];
    return `<tr>
      <td style="font-weight:600;white-space:nowrap">${p.label}</td>
      ${deptCells}
      <td style="font-family:var(--font-mono);font-weight:600;color:var(--accent)">${fmtH(co)}</td>
    </tr>`;
  }).join('');
  document.getElementById('periodTBody').innerHTML = periodRowsHtml
    ? periodRowsHtml + `<tr><td colspan="${allDepts.length+2}" style="padding:0;border:none"><div id="${weekBoxId}" style="display:none;padding:8px 0"></div></td></tr>`
    : '<tr><td colspan="10" style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>';

  // Chart mới: OT theo dự án (HCM-EC) — tuần đang chọn (tuần cuối cùng trong bảng, mới nhất)
  if (allDepts.includes('HCM-EC') && periods.length) {
    const lastPeriodIdx = periods.length - 1;
    const lblW = document.getElementById('cmpProjWeekLabel');
    if (lblW) lblW.textContent = periods[lastPeriodIdx]?.label || '';
    const projEntriesW = projectsInGroup('HCM-EC').sort().map(proj => {
      const s = getProjectOTForPeriod('HCM-EC', proj, activeMK, lastPeriodIdx, true);
      return { name: projShort(proj), value: s.total, tip: unassignedTip('HCM-EC', proj, activeMK, lastPeriodIdx, true) };
    }).filter(e => e.value > 0);
    renderGenericProjectBarChart(CH, killChart, 'cCmpProjWeek',
      document.getElementById('cCmpProjWeek'), document.getElementById('cCmpProjWeekEmpty'),
      projEntriesW, 'h', '#6B4FA0');
    const projRowsW = projectsInGroup('HCM-EC').sort().map(proj => {
      const s = getProjectOTForPeriod('HCM-EC', proj, activeMK, lastPeriodIdx, true);
      return { name: (/^HCM[\s-]+RED[\s-]*DRAGON$/i.test(proj) ? projShort(proj) : proj), display: fmtH(s.total), nv: s.nvCount };
    });
    setTimeout(() => fillProjectBox(weekBoxId, projRowsW, 'OT (h)'), 0);
  }
}

// ── Monthly compare: existing month-over-month charts ──
function renderCompareMonth() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) return;
  const allDepts = getAllDepts();
  const totalByMk = keys.map(mk => {
    const tots = DB[mk].names.map(n => totalOf(DB[mk].employees[n]));
    return Math.round(tots.reduce((a,b)=>a+b,0)*60)/60;
  });
  const monthLabels = keys.map(fmtMK);

  safeMakeChart(CH, killChart, 'cCmpTrend', document.getElementById('cCmpTrend'), {
    type:'line',
    data:{ labels: monthLabels, datasets:[
      { label:'Tổng OT công ty', data:totalByMk, borderColor:'#2D6CDF', backgroundColor:'rgba(45,108,223,0.10)',
        tension:.35, borderWidth:2.5, pointRadius:5, fill:true }]},
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${fmtH(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{size:10}}},
              y:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10}}, min:0,
                 max: Math.max(10, ...totalByMk) * 1.15}}}
  });

  document.getElementById('cmpDeptLeg').innerHTML =
    allDepts.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('');

  // ── Cột ngang: Tổng OT từng phòng ban — theo tháng ĐANG CHỌN ở dropdown (không cứng tháng mới nhất) ──
  const cmpMonthSel = document.getElementById('cmpMonthSel');
  const prevFocus = cmpMonthSel ? cmpMonthSel.value : '';
  if (cmpMonthSel) {
    cmpMonthSel.innerHTML = keys.map(mk=>`<option value="${mk}" title="${fmtCompanyMK(mk)}">${fmtMK(mk)}</option>`).join('');
    if (keys.includes(prevFocus)) cmpMonthSel.value = prevFocus;
    else cmpMonthSel.value = keys[keys.length-1];
  }
  const focusMk = (cmpMonthSel && keys.includes(cmpMonthSel.value)) ? cmpMonthSel.value : keys[keys.length-1];
  const lbl = document.getElementById('cmpProjMonthLabel');
  if (lbl) lbl.textContent = fmtMK(focusMk);
  const projData = allDepts.map(d => {
    const nvs = DB[focusMk].depts?.[d] || [];
    return Math.round(nvs.reduce((s,n)=> s + (DB[focusMk].employees[n] ? totalOf(DB[focusMk].employees[n]) : 0), 0)*60)/60;
  });
  const projCanvas = document.getElementById('cCmpProjPie');
  const projWrap = projCanvas?.parentElement;
  if (projWrap) projWrap.style.height = Math.max(220, allDepts.length * 36 + 48) + 'px';
  const projMax = Math.max(10, ...projData, 0);
  safeMakeChart(CH, killChart, 'cCmpProjPie', projCanvas, {
    type:'bar',
    data:{ labels: allDepts, datasets:[{
      label: 'Tổng OT (h)',
      data: projData,
      backgroundColor: allDepts.map((_,i)=>DEPT_COLORS[i%DEPT_COLORS.length]),
      borderWidth:0, borderRadius:4
    }] },
    options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ right:48, top:4, bottom:4, left:4 } },
      plugins:{ legend:{display:false}, barValueLabels:{on:true, suffix:'h' },
        tooltip:{callbacks:{label:c=>` ${c.label}: ${fmtH(c.raw)}`}} },
      scales:{
        x:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}}, min:0, max: projMax * 1.15 },
        y:{ grid:{display:false}, ticks:{font:{size:11}} }
      }
    }
  });

  // Line theo phòng ban: dùng 0 thay null để tránh Chart.js vẽ trống khi spanGaps + layout 0px
  const deptDatasets = allDepts.map((d,i) => {
    const isBig = d === 'HCM-EC';
    const data = keys.map(mk => {
      const nvs  = DB[mk].depts?.[d] || [];
      const tots = nvs.map(n => (DB[mk].employees[n] ? totalOf(DB[mk].employees[n]) : 0));
      return tots.length ? Math.round(tots.reduce((a,b)=>a+b,0)*60)/60 : 0;
    });
    return {
      label: d, data,
      borderColor: DEPT_COLORS[i%DEPT_COLORS.length], backgroundColor:'transparent',
      tension:.35, borderWidth: isBig?2.5:2, pointRadius: isBig?5:4, spanGaps:true,
      yAxisID: isBig ? 'yBig' : 'ySmall'
    };
  });
  // Tách trục: HCM-EC (số rất lớn) dùng trục trái riêng, các phòng ban còn lại dùng trục phải
  // riêng với thang phóng to theo đúng dữ liệu của nhóm này (xem giải thích ở cDashDeptLine).
  const bigVals = deptDatasets.filter(d=>d.yAxisID==='yBig').flatMap(d=>d.data);
  const smallVals = deptDatasets.filter(d=>d.yAxisID==='ySmall').flatMap(d=>d.data);
  safeMakeChart(CH, killChart, 'cCmpDept', document.getElementById('cCmpDept'), {
    type:'line',
    data:{ labels: monthLabels, datasets: deptDatasets },
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${fmtH(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{size:10}}},
              yBig:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10}}, position:'left', min:0,
                 max: Math.max(10, ...bigVals, 0) * 1.15,
                 title:{display:true, text:'HCM-EC (h)', font:{size:10},
                   color: DEPT_COLORS[allDepts.indexOf('HCM-EC')%DEPT_COLORS.length] || '#2D6CDF'}},
              ySmall:{type:'logarithmic', grid:{display:false}, position:'right', min:1,
                 max: Math.ceil(Math.max(10, ...smallVals, 0) * 1.2),
                 ticks:{font:{size:10}, callback:v=>[1,5,10,25,50,100,250,500,1000,2500].includes(v)?v:null},
                 title:{display:true, text:'Phòng ban khác (h) / Other depts (h)', font:{size:10},
                   color: getComputedStyle(document.documentElement).getPropertyValue('--text2').trim() || '#6B7280'}}}}
  });

  const allNVs = [...new Set(keys.flatMap(mk=>DB[mk].names))];
  const risk = allNVs.map(n => ({
    name: nvLabelByName(n, DB, keys),
    count: keys.filter(mk => DB[mk].employees[n] && totalOf(DB[mk].employees[n])>70).length
  })).filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,8);

  killChart('cRisk');
  const riskEmptyEl = document.getElementById('cRiskEmpty');
  const riskCanvasEl = document.getElementById('cRisk');
  const riskWrap = document.getElementById('cRiskWrap');
  if (!risk.length) {
    if (riskEmptyEl) riskEmptyEl.style.display = 'flex';
    if (riskWrap) riskWrap.style.display = 'none';
    else if (riskCanvasEl) riskCanvasEl.style.display = 'none';
  } else {
    if (riskEmptyEl) riskEmptyEl.style.display = 'none';
    if (riskWrap) riskWrap.style.display = 'block';
    if (riskCanvasEl) riskCanvasEl.style.display = 'block';
    const riskH = Math.max(160, risk.length*36+60);
    if (riskWrap) riskWrap.style.height = riskH+'px';
    else if (riskCanvasEl?.parentElement) riskCanvasEl.parentElement.style.height = riskH+'px';
    const riskMax = Math.max(1, ...risk.map(x=>x.count));
    safeMakeChart(CH, killChart, 'cRisk', riskCanvasEl, {
      type:'bar',
      data:{ labels:risk.map(x=>x.name), datasets:[{data:risk.map(x=>x.count),
        backgroundColor:'#C0392B', borderWidth:0, borderRadius:3, label:'Tháng vượt'}]},
      options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
        layout:{ padding:{ right:34, top:4, bottom:4, left:4 } },
        plugins:{legend:{display:false}, barValueLabels:{on:true,},
          tooltip:{callbacks:{label:c=>` ${c.raw} tháng vượt 70h`}}},
        scales:{x:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10},stepSize:1},
                   min:0, max: Math.ceil(riskMax * 1.25)},
                y:{grid:{display:false},ticks:{font:{size:10}}}}}
    });
  }

  document.getElementById('cmpTHead').innerHTML =
    '<tr><th>Tháng<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Month</i></th><th>Phòng ban</th><th>Tổng NV</th><th>Vượt 70h</th><th>Bình thường</th><th>Tổng OT</th></tr>';
  const cmpRows = [];
  keys.forEach(mk => {
    const allD = Object.keys(DB[mk].depts||{}).sort();
    allD.forEach(dept => {
      const nvs  = DB[mk].depts[dept];
      const tots = nvs.map(n=>totalOf(DB[mk].employees[n]));
      const boxIdM = `cmpProjBox_m_${mk.replace(/[^a-zA-Z0-9]/g,'_')}`;
      const expandBtnM = dept === 'HCM-EC' ? projectExpandButtonHtml(boxIdM) : '';
      cmpRows.push(`<tr>
        <td style="font-weight:500">${fmtMK(mk)}</td>
        <td>${dept}${expandBtnM}</td><td>${nvs.length}</td>
        <td><span class="badge bd">${tots.filter(t=>t>70).length}</span></td>
        <td><span class="badge bo">${tots.filter(t=>t<=70).length}</span></td>
        <td style="font-weight:600;color:var(--accent)">${fmtH(Math.round(tots.reduce((a,b)=>a+b,0)*60)/60)}</td></tr>`);
      if (dept === 'HCM-EC') {
        cmpRows.push(`<tr><td colspan="6" style="padding:0;border:none"><div id="${boxIdM}" style="display:none;padding:8px 0 8px 18px"></div></td></tr>`);
        const periodsM = buildPeriods(mk);
        const pIdxM = periodsM.length ? periodsM.length - 1 : null;
        const projRowsM = projectsInGroup('HCM-EC').sort().map(proj => {
          const s = getProjectOTForPeriod('HCM-EC', proj, mk, pIdxM, false);
          return { name: (/^HCM[\s-]+RED[\s-]*DRAGON$/i.test(proj) ? projShort(proj) : proj), display: fmtH(s.total), nv: s.nvCount };
        });
        setTimeout(() => fillProjectBox(boxIdM, projRowsM, 'OT (h)'), 0);
      }
    });
  });
  document.getElementById('cmpTBody').innerHTML = cmpRows.join('') ||
    '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>';

  // Chart mới: OT theo dự án (HCM-EC) — tháng đang chọn (cmpMonthSel, hoặc tháng cuối)
  const cmpSelMk = document.getElementById('cmpMonthSel')?.value || keys[keys.length-1];
  const lblM2 = document.getElementById('cmpProjMonthLabel2');
  if (lblM2) lblM2.textContent = cmpSelMk ? fmtMK(cmpSelMk) : '';
  if (cmpSelMk && DB[cmpSelMk]) {
    const periodsM2 = buildPeriods(cmpSelMk);
    const pIdxM2 = periodsM2.length ? periodsM2.length - 1 : null;
    const projEntriesM = projectsInGroup('HCM-EC').sort().map(proj => {
      const s = getProjectOTForPeriod('HCM-EC', proj, cmpSelMk, pIdxM2, false);
      return { name: projShort(proj), value: s.total };
    }).filter(e => e.value > 0);
    renderGenericProjectBarChart(CH, killChart, 'cCmpProjMonth',
      document.getElementById('cCmpProjMonth'), document.getElementById('cCmpProjMonthEmpty'),
      projEntriesM, 'h', '#6B4FA0');
  }
}

// ── Quý lịch chuẩn: Q1=T1–T3, Q2=T4–T6, Q3=T7–T9, Q4=T10–T12 ──
// Tab "Theo năm" dùng lại đúng các hàm/biểu đồ của tab Quý, chỉ đổi cách gom kỳ: cả năm thay vì từng quý.
let PERIOD_YEAR = false;
function periodRelabel(id, year) {   // đổi chữ Quý→Năm trong khung dùng chung (và trả lại khi quay về tab Quý)
  const el = document.getElementById(id); if (!el) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    if (n.__o === undefined) n.__o = n.nodeValue;
    n.nodeValue = year ? n.__o.replace(/Quarterly/g, 'Yearly').replace(/Quarter/g, 'Year').replace(/quarter/g, 'year').replace(/Quý/g, 'Năm').replace(/quý/g, 'năm') : n.__o;
  }
}
let PERIOD_YEAR_SEL = '';
function periodYears() { return [...new Set(Object.keys(DB).map(m => m.slice(0, 4)))].sort(); }
function periodKeys(keys) {   // các kỳ để vẽ: Quý → mỗi quý có dữ liệu; Năm → đủ 12 tháng T1–T12 của năm đã chọn
  if (PERIOD_YEAR) return Array.from({ length: 12 }, (_, i) => `${PERIOD_YEAR_SEL}-${String(i + 1).padStart(2, '0')}`);
  return [...new Set(keys.map(quarterKeyOf))].sort();
}
function periodRun(tab, panelId, fn) {
  const ys = periodYears();
  if (!ys.includes(PERIOD_YEAR_SEL)) PERIOD_YEAR_SEL = ys[ys.length - 1] || String(new Date().getFullYear());
  PERIOD_YEAR = tab === 'year';
  try { fn(); } finally { PERIOD_YEAR = false; }
  periodRelabel(panelId, tab === 'year');
  const panel = document.getElementById(panelId); if (!panel) return;
  let bar = panel.querySelector('.py-bar');
  if (tab === 'year') {
    if (!bar) { bar = document.createElement('div'); bar.className = 'py-bar'; bar.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:12px'; panel.insertBefore(bar, panel.firstChild); }
    bar.style.display = 'flex';
    bar.innerHTML = `<span style="font-size:12px;color:var(--text2)">Năm:</span><select onchange="PERIOD_YEAR_SEL=this.value;periodRerender('${panelId}')" style="min-width:110px">${ys.map(y => `<option${y === PERIOD_YEAR_SEL ? ' selected' : ''}>${y}</option>`).join('')}</select><span style="font-size:12px;color:var(--text2)">Tháng 1 → Tháng 12</span>`;
  } else if (bar) bar.style.display = 'none';
}
function periodRerender(panelId) {
  if (panelId === 'cmp-quarter') setCmpTab('year'); else if (panelId === 'late-quarter') setLateTab('year'); else if (panelId === 'wlb-quarter') setWlbTab('year');
}
function quarterKeyOf(mk) {
  const [y, m] = mk.split('-').map(Number);
  return PERIOD_YEAR ? (String(y) === PERIOD_YEAR_SEL ? mk : '') : `${y}-Q${Math.ceil(m/3)}`;
}
function fmtQK(qk) {
  if (/^\d{4}-\d{2}$/.test(qk)) return `T${+qk.slice(5)}/${qk.slice(0, 4)}`;
  if (!/-Q/.test(qk)) return `Năm ${qk} (${MONTH_NAMES_EN[0].slice(0, 3)}–${MONTH_NAMES_EN[11].slice(0, 3)})`;
  const [y, qStr] = qk.split('-Q');
  const q = Number(qStr);
  const startM = (q - 1) * 3; // 0-based index into MONTH_NAMES_EN
  const a = MONTH_NAMES_EN[startM].slice(0, 3);
  const b = MONTH_NAMES_EN[startM + 2].slice(0, 3);
  return `Quý ${q}/${y} (${a}–${b})`;
}
function monthsInQuarterKey(qk) {
  // Trả về 3 month-key YYYY-MM thuộc quý lịch (kể cả tháng chưa có dữ liệu); khoá năm → 12 tháng
  if (/^\d{4}-\d{2}$/.test(qk)) return [qk];
  if (!/-Q/.test(qk)) return Array.from({ length: 12 }, (_, i) => `${qk}-${String(i + 1).padStart(2, '0')}`);
  const [y, qStr] = qk.split('-Q');
  const q = Number(qStr);
  const start = (q - 1) * 3 + 1;
  return [start, start + 1, start + 2].map(m => `${y}-${String(m).padStart(2, '0')}`);
}
function renderCompareQuarter() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) { ['cQtrTrend','cQtrDept','cQtrRisk'].forEach(killChart); return; }
  const allDepts = getAllDepts();
  const qKeys = periodKeys(keys);

  // Tổng OT toàn công ty trong quý = tổng OT của tất cả các tháng thuộc quý đó
  const totalByQ = qKeys.map(qk => {
    const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
    if (!mks.length) return null;
    const monthlyTotals = mks.map(mk => {
      const tots = DB[mk].names.map(n => totalOf(DB[mk].employees[n]));
      return tots.reduce((a,b)=>a+b,0);
    });
    return Math.round(monthlyTotals.reduce((a,b)=>a+b,0)*60)/60;
  });

  killChart('cQtrTrend');
  CH['cQtrTrend'] = new Chart(document.getElementById('cQtrTrend'), {
    type:'line',
    data:{ labels: qKeys.map(fmtQK), datasets:[
      { label:'Tổng OT công ty', data:totalByQ, borderColor:'#2D6CDF', backgroundColor:'rgba(45,108,223,0.10)',
        tension:.35, borderWidth:2.5, pointRadius:5, fill:true }]},
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${fmtH(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{size:10}}},
              y:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10}}}}}});

  document.getElementById('cmpQtrDeptLeg').innerHTML =
    allDepts.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('');

  killChart('cQtrDept');
  const qtrDeptDatasets = allDepts.map((d,i) => {
    const isBig = d === 'HCM-EC';
    return {
      label: d,
      data: qKeys.map(qk => {
        const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
        const monthlyTotals = mks.map(mk => {
          const nvs  = DB[mk].depts?.[d] || [];
          const tots = nvs.map(n => (DB[mk].employees[n] ? totalOf(DB[mk].employees[n]) : 0));
          return tots.length ? tots.reduce((a,b)=>a+b,0) : null;
        }).filter(v => v !== null);
        return monthlyTotals.length ? Math.round(monthlyTotals.reduce((a,b)=>a+b,0)*60)/60 : null;
      }),
      borderColor: DEPT_COLORS[i%DEPT_COLORS.length], backgroundColor:'transparent',
      tension:.35, borderWidth: isBig?2.5:2, pointRadius: isBig?5:4, spanGaps:true,
      yAxisID: isBig ? 'yBig' : 'ySmall'
    };
  });
  // Tách trục HCM-EC / phòng ban khác — cùng lý do như cDashDeptLine và cCmpDept ở trên.
  const qtrBigVals = qtrDeptDatasets.filter(d=>d.yAxisID==='yBig').flatMap(d=>d.data.filter(v=>v!==null));
  const qtrSmallVals = qtrDeptDatasets.filter(d=>d.yAxisID==='ySmall').flatMap(d=>d.data.filter(v=>v!==null));
  CH['cQtrDept'] = new Chart(document.getElementById('cQtrDept'), {
    type:'line',
    data:{ labels: qKeys.map(fmtQK), datasets: qtrDeptDatasets },
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${fmtH(c.raw)}`}}},
      scales:{x:{grid:{display:false},ticks:{font:{size:10}}},
              yBig:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10}}, position:'left', min:0,
                 max: Math.max(10, ...qtrBigVals, 0) * 1.15,
                 title:{display:true, text:'HCM-EC (h)', font:{size:10},
                   color: DEPT_COLORS[allDepts.indexOf('HCM-EC')%DEPT_COLORS.length] || '#2D6CDF'}},
              ySmall:{type:'logarithmic', grid:{display:false}, position:'right', min:1,
                 max: Math.ceil(Math.max(10, ...qtrSmallVals, 0) * 1.2),
                 ticks:{font:{size:10}, callback:v=>[1,5,10,25,50,100,250,500,1000,2500].includes(v)?v:null},
                 title:{display:true, text:'Phòng ban khác (h) / Other depts (h)', font:{size:10},
                   color: getComputedStyle(document.documentElement).getPropertyValue('--text2').trim() || '#6B7280'}}}}});

  // Nhân viên hay vượt mức nhất theo quý (số tháng vượt 70h trong quý đó, gộp các quý)
  const allNVs = [...new Set(keys.flatMap(mk => DB[mk].names))];
  const risk = allNVs.map(n => ({
    name: nvLabelByName(n, DB, keys),
    count: keys.filter(mk => DB[mk].employees[n] && totalOf(DB[mk].employees[n]) > 70).length
  })).filter(x => x.count > 0).sort((a,b) => b.count - a.count).slice(0, 8);

  killChart('cQtrRisk');
  const riskEmptyEl = document.getElementById('cQtrRiskEmpty');
  const riskCanvasEl = document.getElementById('cQtrRisk');
  if (!risk.length) {
    if (riskEmptyEl) riskEmptyEl.style.display = 'flex';
    if (riskCanvasEl) riskCanvasEl.style.display = 'none';
  } else {
    if (riskEmptyEl) riskEmptyEl.style.display = 'none';
    if (riskCanvasEl) riskCanvasEl.style.display = 'block';
    const riskH = Math.max(160, risk.length*36+60);
    riskCanvasEl.parentElement.style.height = riskH+'px';
    CH['cQtrRisk'] = new Chart(riskCanvasEl, {
      type:'bar',
      data:{ labels:risk.map(x=>x.name), datasets:[{data:risk.map(x=>x.count),
        backgroundColor:'#C0392B', borderWidth:0, borderRadius:3, label:'Tháng vượt'}]},
      options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
        layout:{ padding:{ right:34, top:4, bottom:4, left:4 } },
        plugins:{legend:{display:false}, barValueLabels:{on:true,},
          tooltip:{callbacks:{label:c=>` ${c.raw} tháng vượt 70h`}}},
        scales:{x:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10},stepSize:1},
                   suggestedMax: Math.ceil(Math.max(1, ...risk.map(x=>x.count)) * 1.25)},
                y:{grid:{display:false},ticks:{font:{size:10}}}}}});
  }

  // Bảng tổng hợp theo Quý × phòng ban (gộp lượt từng tháng trong quý)
  document.getElementById('cmpQtrTHead').innerHTML =
    '<tr><th>Quý</th><th>Phòng ban</th><th>Tổng NV (lượt)</th><th>Vượt 70h</th><th>Bình thường</th><th>Tổng OT</th></tr>';
  const qRows = [];
  qKeys.forEach(qk => {
    const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
    const allD = [...new Set(mks.flatMap(mk => Object.keys(DB[mk].depts || {})))].sort();
    allD.forEach(dept => {
      let totalSum = 0, entries = 0, overCount = 0, normalCount = 0;
      mks.forEach(mk => {
        const nvs = DB[mk].depts?.[dept] || [];
        nvs.forEach(n => {
          const t = DB[mk].employees[n] ? totalOf(DB[mk].employees[n]) : 0;
          totalSum += t; entries += 1;
          if (t > 70) overCount++; else normalCount++;
        });
      });
      const boxIdQ = `cmpProjBox_q_${qk.replace(/[^a-zA-Z0-9]/g,'_')}`;
      const expandBtnQ = dept === 'HCM-EC' ? projectExpandButtonHtml(boxIdQ) : '';
      qRows.push(`<tr>
        <td style="font-weight:500">${fmtQK(qk)}</td>
        <td>${dept}${expandBtnQ}</td><td>${entries}</td>
        <td><span class="badge bd">${overCount}</span></td>
        <td><span class="badge bo">${normalCount}</span></td>
        <td style="font-weight:600;color:var(--accent)">${fmtH(Math.round(totalSum*60)/60)}</td></tr>`);
      if (dept === 'HCM-EC') {
        qRows.push(`<tr><td colspan="6" style="padding:0;border:none"><div id="${boxIdQ}" style="display:none;padding:8px 0 8px 18px"></div></td></tr>`);
        const projRowsQ = projectsInGroup('HCM-EC').sort().map(proj => {
          let sum = 0, nv = 0;
          mks.forEach(mk => {
            const periodsQ = buildPeriods(mk);
            const pIdxQ = periodsQ.length ? periodsQ.length - 1 : null;
            const s = getProjectOTForPeriod('HCM-EC', proj, mk, pIdxQ, false);
            sum += s.total; nv = Math.max(nv, s.nvCount);
          });
          return { name: (/^HCM[\s-]+RED[\s-]*DRAGON$/i.test(proj) ? projShort(proj) : proj), display: fmtH(Math.round(sum*60)/60), nv };
        });
        setTimeout(() => fillProjectBox(boxIdQ, projRowsQ, 'OT (h)'), 0);
      }
    });
  });
  document.getElementById('cmpQtrTBody').innerHTML = qRows.join('') ||
    '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>';

  // Chart mới: OT theo dự án (HCM-EC) — quý gần nhất có dữ liệu
  const qKeysData = qKeys.filter(qk => keys.some(mk => quarterKeyOf(mk) === qk));
  const lastQk = qKeysData[qKeysData.length-1];
  const lblQ2 = document.getElementById('cmpProjQtrLabel');
  if (lblQ2) lblQ2.textContent = lastQk ? fmtQK(lastQk) : '';
  if (lastQk) {
    const mksLastQ = keys.filter(mk => quarterKeyOf(mk) === lastQk);
    const projEntriesQ = projectsInGroup('HCM-EC').sort().map(proj => {
      let sum = 0;
      mksLastQ.forEach(mk => {
        const periodsQ2 = buildPeriods(mk);
        const pIdxQ2 = periodsQ2.length ? periodsQ2.length - 1 : null;
        sum += getProjectOTForPeriod('HCM-EC', proj, mk, pIdxQ2, false).total;
      });
      return { name: projShort(proj), value: Math.round(sum*60)/60 };
    }).filter(e => e.value > 0);
    renderGenericProjectBarChart(CH, killChart, 'cCmpProjQtr',
      document.getElementById('cCmpProjQtr'), document.getElementById('cCmpProjQtrEmpty'),
      projEntriesQ, 'h', '#6B4FA0');
  }
}

// ============================================================
//  UPLOAD PAGE
// ============================================================
function renderSavedMonths() {
  const keys = Object.keys(DB).sort();
  const el = document.getElementById('savedMonths');
  if (!keys.length) {
    el.innerHTML = '<p style="font-size:12px;color:var(--text2)">Chưa có dữ liệu được lưu.</p>'; return;
  }
  el.innerHTML = '<p style="font-size:12px;color:var(--text2);margin-bottom:8px">Dữ liệu đang lưu trong trình duyệt:</p>' +
    keys.map(mk => {
      const m    = DB[mk];
      const tots = m.names.map(n => totalOf(m.employees[n]));
      const depts = Object.keys(m.depts||{});
      return `<div class="month-list-item">
        <span><strong>${fmtMK(mk)}</strong> &nbsp;—&nbsp; ${m.names.length} NV &middot; ${depts.length} phòng ban &middot; ${fmtH(tots.reduce((a,b)=>a+b,0))} OT tổng</span>
        <button class="btn btn-danger" onclick="deleteMonth('${mk}')" style="padding:4px 10px;font-size:11px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
          Xóa
        </button>
      </div>`;
    }).join('');
}

// ============================================================
//  EXPORT EXCEL
// ============================================================
function exportAll() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) { toast('Không có dữ liệu để xuất'); return; }
  const wb = XLSX.utils.book_new();

  keys.forEach(mk => {
    const periods = buildPeriods(mk);
    const header = ['Nhân viên','Phòng ban', ...periods.map(p=>`OT ${p.label}`), '% Giới hạn (70h)', 'Trạng thái'];
    const rows = [header];
    const names = DB[mk].names;
    names.forEach(n => {
      const e = DB[mk].employees[n];
      const perPeriod = periods.map((p,pi) => getTotals(mk, '__all__', pi).find(x=>x.name===n)?.total ?? 0);
      const finalTotal = perPeriod.length ? perPeriod[perPeriod.length-1] : 0;
      rows.push([n, e.dept, ...perPeriod, Math.round(finalTotal/70*100)+'%',
                 finalTotal>70?'Vượt mức':'Bình thường']);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{wch:22},{wch:16}, ...periods.map(()=>({wch:18})), {wch:14},{wch:11}];
    XLSX.utils.book_append_sheet(wb, ws, fmtMK(mk).replace(/[\/ ]/g,'_').slice(0,30));
  });

  const sumRows = [['Tháng','Phòng ban','Tổng NV','Vượt 70h','Bình thường','Tổng OT (h)']];
  keys.forEach(mk => {
    const allD = Object.keys(DB[mk].depts||{}).sort();
    allD.forEach(dept => {
      const nvs  = DB[mk].depts[dept];
      const tots = nvs.map(n=>Math.round(totalOf(DB[mk].employees[n])*60)/60);
      sumRows.push([fmtMK(mk), dept, nvs.length,
        tots.filter(t=>t>70).length, tots.filter(t=>t<=70).length,
        Math.round(tots.reduce((a,b)=>a+b,0)*60)/60]);
    });
  });
  const wsSum = XLSX.utils.aoa_to_sheet(sumRows);
  wsSum['!cols'] = [{wch:14},{wch:16},{wch:8},{wch:10},{wch:12},{wch:11}];
  XLSX.utils.book_append_sheet(wb, wsSum, 'Tóm_tắt_phòng_ban');

  XLSX.writeFile(wb, `OT_Report_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast('Đã xuất file Excel!');
}

// ============================================================
//  EXPORT HTML REPORT (with charts)
// ============================================================
// Builds the full report HTML string. autoprint=true adds a script that
// triggers the print dialog once all charts have rendered (used for PDF export).
// Điền dropdown Tháng + Quý ở trang Báo cáo — Tháng lấy từ DB (chu kỳ OT 16→15), Quý gộp từ
// các tháng đó theo quarterKeyOf(). Mặc định chọn kỳ MỚI NHẤT mỗi lần vào trang.
function populateReportSelectors() {
  const keys = Object.keys(DB).sort();
  const monthSel = document.getElementById('reportMonthSel');
  if (monthSel) {
    monthSel.innerHTML = keys.map(mk => `<option value="${mk}">${fmtMK(mk)}</option>`).join('') || '<option value="">— Chưa có dữ liệu —</option>';
    monthSel.value = keys[keys.length-1] || '';
  }
  const qKeys = [...new Set(keys.map(quarterKeyOf))].sort();
  const qSel = document.getElementById('reportQuarterSel');
  if (qSel) {
    qSel.innerHTML = qKeys.map(qk => `<option value="${qk}">${fmtQK(qk)}</option>`).join('') || '<option value="">— Chưa có dữ liệu —</option>';
    qSel.value = qKeys[qKeys.length-1] || '';
  }
}

// Vẽ biểu đồ cột ngang bằng SVG THUẦN (không dùng Chart.js) — vẽ ra ngay khi HTML được parse,
// không cần chờ JS chạy hay animation nào cả. Tránh HOÀN TOÀN lỗi "trang trắng" do html2canvas
// chụp quá sớm trước khi thư viện chart kịp vẽ xong (vấn đề đã gặp phải khi dùng Chart.js).
function buildSvgBarChart(entries, opts) {
  opts = opts || {};
  const color = opts.color || '#2D6CDF';
  const unit = opts.unit || 'h';
  const maxLabelChars = 22;
  if (!entries.length) return '<div style="color:#999;font-style:italic;padding:8px 0">Không có dữ liệu để vẽ biểu đồ.</div>';
  const maxVal = Math.max(1, ...entries.map(e => e.value));
  const rowH = 26, gap = 6, labelW = 150, chartW = 420, barMaxW = chartW - labelW - 60;
  const totalH = entries.length * (rowH + gap);
  const rows = entries.map((e, i) => {
    const y = i * (rowH + gap);
    const barW = Math.max(2, (e.value / maxVal) * barMaxW);
    const label = e.name.length > maxLabelChars ? e.name.slice(0, maxLabelChars-1)+'…' : e.name;
    return `
      <text x="0" y="${y + rowH/2 + 4}" font-size="11" fill="#444" font-family="Inter,sans-serif">${label}</text>
      <rect x="${labelW}" y="${y}" width="${barW}" height="${rowH}" rx="3" fill="${color}"/>
      <text x="${labelW + barW + 6}" y="${y + rowH/2 + 4}" font-size="11" fill="#211F1C" font-family="'JetBrains Mono',monospace" font-weight="700">${unit === 'h' ? fmtH(e.value) : e.value + unit}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${chartW} ${totalH}" width="100%" style="max-width:520px;display:block;margin:6px 0 12px">${rows}</svg>`;
}

function buildReportHtml(mode) {
  const keys = Object.keys(DB).sort();
  const selMk = document.getElementById('reportMonthSel')?.value || keys[keys.length-1] || null;
  const selQk = document.getElementById('reportQuarterSel')?.value || null;

  // ═══ MỤC 1: TỔNG QUAN OT (cho tháng selMk) ═══
  const periods = selMk ? buildPeriods(selMk) : [];
  const totals = selMk ? getTotals(selMk, '__all__', periods.length ? periods.length-1 : null).sort((a,b)=>b.total-a.total) : [];
  const overCount = totals.filter(t=>t.total>70).length;
  const avgOt = totals.length ? Math.round(totals.reduce((a,b)=>a+b.total,0)/totals.length*60)/60 : 0;
  const maxOt = totals.length ? totals[0].total : 0;
  const maxNv = totals.length ? totals[0].name : '—';
  const top15 = totals.slice(0, 15);

  // ═══ MỤC 2: OT PHÒNG BAN (cho tháng selMk) ═══
  const allDepts = selMk && DB[selMk] ? Object.keys(DB[selMk].depts||{}).sort() : [];
  const deptStats = allDepts.map(d => {
    const dtotals = getTotals(selMk, d).map(t=>t.total);
    return {
      name: d,
      total: Math.round(dtotals.reduce((a,b)=>a+b,0)*60)/60,
      nv: dtotals.length,
      over: dtotals.filter(t=>t>70).length
    };
  }).sort((a,b)=>b.total-a.total);

  // ═══ MỤC 3: SO SÁNH OT (tháng selMk so với tháng liền trước, nếu có) ═══
  const curIdx = keys.indexOf(selMk);
  const prevMk = curIdx > 0 ? keys[curIdx-1] : null;
  const prevMap = {};
  if (prevMk && DB[prevMk]) {
    Object.keys(DB[prevMk].depts||{}).forEach(d => {
      const dtotals = getTotals(prevMk, d).map(t=>t.total);
      prevMap[d] = Math.round(dtotals.reduce((a,b)=>a+b,0)*60)/60;
    });
  }
  const cmpRows = deptStats.map(d => {
    const prev = prevMap[d.name];
    const diff = (prev !== undefined) ? Math.round((d.total - prev)*60)/60 : null;
    return { ...d, prev: prev ?? null, diff };
  });

  // ═══ MỤC 4: WLB THEO QUÝ (cho quý selQk) ═══
  const qMksArr = selQk ? monthsInQuarterKey(selQk).filter(mk => DB[mk] || OFF_DB[mk] || Object.keys(WLB_XLS.employees||{}).length) : [];
  const wlbAllDepts = [...new Set(qMksArr.flatMap(mk => Object.keys(DB[mk]?.depts||{})))].sort();
  const coOT_q = Math.round(qMksArr.reduce((s,mk)=>s+getWlbCompanyOT(mk),0)*60)/60;
  const coOff_q = Math.round(qMksArr.reduce((s,mk)=>s+getWlbCompanyOff(mk),0)*60)/60;
  const coWlb_q = wlbRatio(coOff_q, coOT_q);
  const deptWlb_q = wlbAllDepts.map(d => {
    const ot = Math.round(qMksArr.reduce((s,mk)=>s+getTotalOT(mk,d),0)*60)/60;
    const off = Math.round(qMksArr.reduce((s,mk)=>s+getOffDays(mk,d),0)*60)/60;
    return { name: d, ot, off, wlb: wlbRatio(off, ot) };
  });

  const fmtDelta = (d) => d===null ? '—' : (d>0?'+':d<0?'':'')+fmtH(d);
  const deltaColor = (d) => d===null ? 'var(--text3)' : d>0 ? '#C0392B' : d<0 ? '#7A9468' : 'var(--text2)';
  // Ngưỡng WLB đúng theo quý đang chọn (dùng tháng CUỐI của quý làm mốc — khớp cách tính ở trang
  // WLB chính) — tránh trường hợp báo cáo xuất cho quý CŨ (trước tháng 9/2026) vẫn hiện sai ngưỡng
  // mới 15% thay vì ngưỡng 10% đúng cho giai đoạn đó.
  const reportWlbThreshold = qMksArr.length ? getWlbThreshold(qMksArr[qMksArr.length-1]) : WLB_THRESHOLD;
  const wlbColorR = (v) => v===null ? '#999' : v>reportWlbThreshold ? '#2E7D32' : '#C0392B';
  const wlbBadgeR = (v) => v===null ? '—' : v>reportWlbThreshold ? '✅ Đạt' : '⚠️ Không đạt';

  const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8">
<title>Báo cáo OT — ${selMk ? fmtMK(selMk) : ''} — ${new Date().toLocaleDateString('vi-VN')}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; font-size:13px; color:#211F1C; background:#fff; padding:24px; -webkit-font-smoothing:antialiased; }
  .num { font-family:'JetBrains Mono', ui-monospace, monospace; font-feature-settings:"tnum" 1; }
  .cover { text-align:center; padding:30px 0 20px; border-bottom:3px solid #2D6CDF; margin-bottom:24px; }
  .cover h1 { font-size:24px; font-weight:800; color:#14181F; }
  .cover p { font-size:13px; color:#666; margin-top:6px; }
  .section { margin-bottom:28px; page-break-inside:avoid; }
  .section-title { font-size:16px; font-weight:800; color:#14181F; margin-bottom:4px; padding-bottom:6px; border-bottom:2px solid #E8EFFC; }
  .section-sub { font-size:11.5px; color:#888; margin-bottom:10px; }
  .kpi-row { display:flex; gap:12px; margin-bottom:14px; flex-wrap:wrap; }
  .kpi { flex:1; min-width:110px; background:#F3F5FA; border-radius:10px; padding:10px 12px; }
  .kpi .l { font-size:10.5px; color:#888; }
  .kpi .v { font-size:19px; font-weight:800; color:#14181F; margin-top:2px; }
  table { width:100%; border-collapse:collapse; font-size:12px; margin-bottom:4px; }
  th { text-align:left; background:#F3F5FA; padding:6px 8px; font-weight:700; color:#444; border-bottom:1px solid #E0E0E0; }
  td { padding:5px 8px; border-bottom:1px solid #F0F0F0; }
  tr:nth-child(even) td { background:#FAFAFA; }
  .badge { display:inline-block; padding:1px 8px; border-radius:999px; font-size:10.5px; font-weight:700; }
  .bd { background:#FCE9E7; color:#C0392B; }
  .bo { background:#E8F3E5; color:#2E7D32; }
  .empty-note { color:#999; font-style:italic; padding:10px 0; }
  @media print { body{padding:12px;} .section{page-break-inside:avoid;} }
</style>
</head>
<body>

  <div class="cover">
    <h1>BÁO CÁO OVERTIME</h1>
    <p>Tháng: <strong>${selMk ? fmtMK(selMk) : 'Chưa chọn'}</strong> &nbsp;·&nbsp; Quý (WLB): <strong>${selQk ? fmtQK(selQk) : 'Chưa chọn'}</strong> &nbsp;·&nbsp; Xuất ngày ${new Date().toLocaleDateString('vi-VN')}</p>
  </div>

  <div class="section">
    <div class="section-title">1. Tổng quan OT</div>
    <div class="section-sub">${selMk ? fmtMK(selMk) : ''}</div>
    ${!selMk || !totals.length ? '<div class="empty-note">Không có dữ liệu OT cho tháng này.</div>' : `
    <div class="kpi-row">
      <div class="kpi"><div class="l">Tổng nhân viên</div><div class="v">${totals.length}</div></div>
      <div class="kpi"><div class="l">NV vượt mức (&gt;70h)</div><div class="v" style="color:#C0392B">${overCount}</div></div>
      <div class="kpi"><div class="l">OT trung bình</div><div class="v">${fmtH(avgOt)}</div></div>
      <div class="kpi"><div class="l">OT cao nhất</div><div class="v">${fmtH(maxOt)}</div><div style="font-size:10px;color:#888">${maxNv}</div></div>
    </div>
    <div style="font-size:12px;font-weight:700;color:#444;margin-bottom:2px">Top ${Math.min(10,top15.length)} nhân viên theo tổng OT</div>
    ${buildSvgBarChart(top15.slice(0,10).map(t=>({name:t.name, value:t.total})), {color:'#2D6CDF'})}
    <table><thead><tr><th>#</th><th>Nhân viên</th><th>Phòng ban</th><th>Tổng OT</th><th>Trạng thái</th></tr></thead>
    <tbody>${top15.map((t,i)=>`<tr><td class="num">${i+1}</td><td>${t.name}</td><td>${t.dept||'—'}</td><td class="num">${fmtH(t.total)}</td><td>${t.total>70?'<span class="badge bd">Vượt mức</span>':t.total>45?'<span class="badge bd" style="background:#FDF1DE;color:#B8790C">Vượt mức 45</span>':'<span class="badge bo">Bình thường</span>'}</td></tr>`).join('')}</tbody></table>
    <div style="font-size:10.5px;color:#999;margin-top:4px">Hiển thị top ${top15.length}/${totals.length} nhân viên theo tổng OT.</div>
    `}
  </div>

  <div class="section">
    <div class="section-title">2. OT phòng ban</div>
    <div class="section-sub">${selMk ? fmtMK(selMk) : ''}</div>
    ${!deptStats.length ? '<div class="empty-note">Không có dữ liệu phòng ban cho tháng này.</div>' : `
    ${buildSvgBarChart(deptStats.map(d=>({name:d.name, value:d.total})), {color:'#7A5FD1'})}
    <table><thead><tr><th>Phòng ban</th><th>Số NV</th><th>Tổng OT</th><th>NV vượt mức</th></tr></thead>
    <tbody>${deptStats.map(d=>`<tr><td><strong>${d.name}</strong></td><td class="num">${d.nv}</td><td class="num">${fmtH(d.total)}</td><td>${d.over>0?`<span class="badge bd">${d.over}</span>`:'—'}</td></tr>`).join('')}</tbody></table>
    `}
  </div>

  <div class="section">
    <div class="section-title">3. So sánh OT</div>
    <div class="section-sub">${selMk?fmtMK(selMk):''} so với ${prevMk?fmtMK(prevMk):'tháng liền trước (không có dữ liệu)'}</div>
    ${!cmpRows.length ? '<div class="empty-note">Không có dữ liệu để so sánh.</div>' : `
    ${buildSvgBarChart(cmpRows.map(d=>({name:d.name, value:d.total})), {color:'#E8A33D'})}
    <table><thead><tr><th>Phòng ban</th><th>OT ${selMk?fmtMK(selMk):''}</th><th>OT ${prevMk?fmtMK(prevMk):'tháng trước'}</th><th>Chênh lệch</th></tr></thead>
    <tbody>${cmpRows.map(d=>`<tr><td><strong>${d.name}</strong></td><td class="num">${fmtH(d.total)}</td><td class="num">${d.prev===null?'—':fmtH(d.prev)}</td><td class="num" style="color:${deltaColor(d.diff)};font-weight:700">${fmtDelta(d.diff)}</td></tr>`).join('')}</tbody></table>
    `}
  </div>

  <div class="section">
    <div class="section-title">4. WLB (Work-Life Balance) — theo quý</div>
    <div class="section-sub">${selQk ? fmtQK(selQk) : 'Chưa chọn quý'}</div>
    ${!selQk || !qMksArr.length ? '<div class="empty-note">Không có dữ liệu WLB cho quý này.</div>' : `
    <div class="kpi-row">
      <div class="kpi"><div class="l">Tổng OT (toàn công ty)</div><div class="v">${fmtH(coOT_q)}</div></div>
      <div class="kpi"><div class="l">Tổng Off (toàn công ty)</div><div class="v">${fmtH(coOff_q)}</div></div>
      <div class="kpi"><div class="l">WLB toàn công ty</div><div class="v" style="color:${wlbColorR(coWlb_q)}">${coWlb_q===null?'—':coWlb_q+'%'}</div></div>
    </div>
    <div style="font-size:12px;font-weight:700;color:#444;margin-bottom:2px">WLB theo phòng ban (%)</div>
    ${buildSvgBarChart(deptWlb_q.filter(d=>d.wlb!==null).map(d=>({name:d.name, value:d.wlb})), {color:'#2E7D32', unit:'%'})}
    <table><thead><tr><th>Phòng ban</th><th>Tổng OT</th><th>Tổng Off</th><th>WLB</th><th>Kết quả</th></tr></thead>
    <tbody>${deptWlb_q.map(d=>`<tr><td><strong>${d.name}</strong></td><td class="num">${fmtH(d.ot)}</td><td class="num">${fmtH(d.off)}</td><td class="num" style="color:${wlbColorR(d.wlb)};font-weight:700">${d.wlb===null?'—':d.wlb+'%'}</td><td>${wlbBadgeR(d.wlb)}</td></tr>`).join('')}</tbody></table>
    <div style="font-size:10.5px;color:#999;margin-top:6px">Ngưỡng: &gt;${reportWlbThreshold} = Đạt, ≤${reportWlbThreshold} = Không đạt. Các tháng trong quý: ${qMksArr.map(fmtMK).join(', ')}.</div>
    `}
  </div>

<script>
  // QUAN TRỌNG: phải chờ font Google Fonts tải xong VÀ layout ổn định trước khi báo "sẵn sàng" —
  // nếu báo ngay lập tức (như trước đây), html2canvas chụp lúc trang CHƯA kịp vẽ xong, ra ảnh
  // trắng trơn (đặc biệt trang đầu, vì đó là ảnh được chụp sớm nhất). Sự cố này KHÔNG xảy ra khi
  // báo cáo còn có chart, vì chart mất vài trăm ms để animate — vô tình che giấu vấn đề thời gian.
  ${mode === 'pdf' ? `
  (function() {
    function signalReady() {
      // Chờ thêm 1 khung hình để chắc chắn trình duyệt đã sơn (paint) xong toàn bộ trang.
      requestAnimationFrame(() => requestAnimationFrame(() => { window.__pdfReady = true; }));
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(signalReady).catch(signalReady);
      setTimeout(signalReady, 1500); // an toàn: nếu font mãi không tải xong, vẫn tiếp tục sau 1.5s
    } else {
      setTimeout(signalReady, 400);
    }
  })();
  ` : ''}
  ${mode === 'print' ? 'setTimeout(() => window.print(), 500);' : ''}
</script>
</body></html>`;

  return html;
}


// ============================================================
//  BÁO CÁO BỔ SUNG: (1) Biểu đồ so sánh phòng ban/dự án theo tháng/quý  (2) Danh sách NV OT (Excel)
// ============================================================
function reportCmpPeriods(scope, selMk, selQk) {
  const keys = Object.keys(DB).sort();
  if (scope === 'quarter') {
    const qKeys = [...new Set(keys.map(quarterKeyOf))].sort();
    let i = qKeys.indexOf(selQk); if (i < 0) i = qKeys.length - 1;
    return qKeys.slice(Math.max(0, i - 3), i + 1).map(qk => ({ label: fmtQK(qk), mks: monthsInQuarterKey(qk).filter(m => DB[m]) }));
  }
  let i = keys.indexOf(selMk); if (i < 0) i = keys.length - 1;
  return keys.slice(Math.max(0, i - 5), i + 1).map(mk => ({ label: fmtMK(mk), mks: [mk] }));
}
function reportOtOfDept(mks, d) { return Math.round(mks.reduce((s, mk) => s + getTotals(mk, d).reduce((a, t) => a + t.total, 0), 0) * 10) / 10; }
function reportOtOfProj(mks, proj) {
  return Math.round(mks.reduce((s, mk) => { const per = buildPeriods(mk); return s + getProjectOTForPeriod('HCM-EC', proj, mk, per.length ? per.length - 1 : null).total; }, 0) * 10) / 10;
}
const REPORT_CSS = `*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Inter',-apple-system,'Segoe UI',sans-serif;font-size:13px;color:#211F1C;background:#fff;padding:24px}
.num{font-family:ui-monospace,monospace}.cover{text-align:center;padding:30px 0 20px;border-bottom:3px solid #2D6CDF;margin-bottom:24px}.cover h1{font-size:24px;font-weight:800}.cover p{font-size:13px;color:#666;margin-top:6px}
.section{margin-bottom:28px;page-break-inside:avoid}.section-title{font-size:16px;font-weight:800;margin-bottom:4px;padding-bottom:6px;border-bottom:2px solid #E8EFFC}.section-sub{font-size:11.5px;color:#888;margin-bottom:10px}
table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:4px}th{text-align:left;background:#F3F5FA;padding:6px 8px;font-weight:700;color:#444;border-bottom:1px solid #E0E0E0}td{padding:5px 8px;border-bottom:1px solid #F0F0F0}.empty-note{color:#999;font-style:italic;padding:10px 0}`;
function buildCompareReportHtml(mode) {
  const scope = document.getElementById('reportCmpScope')?.value || 'month';
  const selMk = document.getElementById('reportMonthSel')?.value || null;
  const selQk = document.getElementById('reportQuarterSel')?.value || null;
  const periods = reportCmpPeriods(scope, selMk, selQk);
  const last = periods[periods.length - 1];
  const depts = [...new Set(periods.flatMap(p => p.mks.flatMap(mk => Object.keys(DB[mk]?.depts || {}))))].sort();
  const projs = projectsInGroup('HCM-EC').filter(p => p !== UNASSIGNED_PROJ).sort();
  const deptRows = depts.map(d => ({ name: d, vals: periods.map(p => reportOtOfDept(p.mks, d)) }));
  const projRows = projs.map(pr => ({ name: projShort(pr), vals: periods.map(p => reportOtOfProj(p.mks, pr)) }));
  const tbl = rows => `<table><thead><tr><th></th>${periods.map(p => `<th style="text-align:right">${p.label}</th>`).join('')}<th style="text-align:right">Chênh (kỳ cuối vs kỳ trước)</th></tr></thead><tbody>` +
    rows.map(r => { const n = r.vals.length, d = n > 1 ? Math.round((r.vals[n-1] - r.vals[n-2]) * 10) / 10 : null;
      return `<tr><td><strong>${r.name}</strong></td>${r.vals.map(v => `<td class="num" style="text-align:right">${fmtH(v)}</td>`).join('')}<td class="num" style="text-align:right;color:${d === null ? '#999' : d > 0 ? '#C0392B' : '#2E7D32'}">${d === null ? '—' : (d > 0 ? '+' : '') + d + 'h'}</td></tr>`; }).join('') + '</tbody></table>';
  const bar = (rows, color) => buildSvgBarChart(rows.map(r => ({ name: r.name, value: r.vals[r.vals.length - 1] })).sort((a, b) => b.value - a.value), { color });
  const what = scope === 'quarter' ? 'quý' : 'tháng';
  const body = !last ? '<div class="empty-note">Chưa có dữ liệu.</div>' : `
  <div class="section"><div class="section-title">1. So sánh OT giữa các phòng ban</div><div class="section-sub">Kỳ cuối: ${last.label} · ${periods.length} ${what} gần nhất</div>${bar(deptRows, '#7A5FD1')}${tbl(deptRows)}</div>
  <div class="section"><div class="section-title">2. So sánh OT giữa các dự án (HCM-EC)</div><div class="section-sub">Kỳ cuối: ${last.label} · ${periods.length} ${what} gần nhất</div>${projRows.length ? bar(projRows, '#2D6CDF') + tbl(projRows) : '<div class="empty-note">Chưa có dự án trong Action Plan.</div>'}</div>`;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>So sánh OT theo ${what}</title><style>${REPORT_CSS}</style></head><body>
  <div class="cover"><h1>SO SÁNH OT PHÒNG BAN / DỰ ÁN</h1><p>Theo ${what} · Xuất ngày ${new Date().toLocaleDateString('vi-VN')}</p></div>${body}
  <script>${mode === 'pdf' ? 'requestAnimationFrame(function(){requestAnimationFrame(function(){window.__pdfReady=true;});});' : ''}</script></body></html>`;
}
function exportCompareHtml() {
  if (!Object.keys(DB).length) { toast('Không có dữ liệu để xuất'); return; }
  const blob = new Blob([buildCompareReportHtml(false)], { type: 'text/html' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `OT_SoSanh_${new Date().toISOString().slice(0,10)}.html`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
  toast('Đã xuất biểu đồ so sánh (HTML)!');
}
function exportCompareExcel() {
  if (!Object.keys(DB).length) { toast('Không có dữ liệu để xuất'); return; }
  const scope = document.getElementById('reportCmpScope')?.value || 'month';
  const periods = reportCmpPeriods(scope, document.getElementById('reportMonthSel')?.value, document.getElementById('reportQuarterSel')?.value);
  const depts = [...new Set(periods.flatMap(p => p.mks.flatMap(mk => Object.keys(DB[mk]?.depts || {}))))].sort();
  const projs = projectsInGroup('HCM-EC').filter(p => p !== UNASSIGNED_PROJ).sort();
  const head = ['', ...periods.map(p => p.label)];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...depts.map(d => [d, ...periods.map(p => reportOtOfDept(p.mks, d))])]), 'Phòng ban');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...projs.map(pr => [pr, ...periods.map(p => reportOtOfProj(p.mks, pr))])]), 'Dự án HCM-EC');
  XLSX.writeFile(wb, `OT_SoSanh_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast('Đã xuất so sánh (Excel)!');
}
// Danh sách NV OT riêng (Excel): tháng đang chọn ở báo cáo, sắp Vượt 70h → 45-70h → Bình thường, lớn → nhỏ
function exportEmployeeOtExcel() {
  const mk = document.getElementById('reportMonthSel')?.value;
  if (!mk || !DB[mk]) { toast('Chưa có dữ liệu OT cho tháng này'); return; }
  const per = buildPeriods(mk);
  const rank = t => { const k = stOf(t.total); return k === 'd' ? 0 : k === 'w45' ? 1 : 2; };
  const rows = getTotals(mk, '__all__', per.length ? per.length - 1 : null).filter(t => t.total > 0)
    .sort((a, b) => rank(a) - rank(b) || b.total - a.total);
  const label = { d: 'Vượt mức >70h', w45: 'Vượt mức 45 (45-70h)', o: 'Bình thường' };
  const aoa = [['Staff Code', 'Nhân viên', 'Phòng ban', 'Dự án', 'OT bình thường (h)', 'OT sau 22h (h)', 'Tổng OT (h)', '% KPI 45h', '% Chi trả 70h', 'Trạng thái']];
  rows.forEach(t => {
    const night = Math.min(t.nightTotal || 0, t.total), pj = t.staffCode ? findEmployeeProject(t.staffCode, mk) : null;
    aoa.push([t.staffCode || '', t.name, t.dept || '', pj && !pj.proj.startsWith('__') ? pj.proj : '', Math.round((t.total - night) * 10) / 10, night, t.total, Math.round(t.total / 45 * 100) + '%', Math.round(t.total / 70 * 100) + '%', label[stOf(t.total)] || '']);
  });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'DS NV OT');
  XLSX.writeFile(wb, `DS_NV_OT_${mk}.xlsx`);
  toast(`Đã xuất ${rows.length} nhân viên OT (${fmtMK(mk)})`);
}

function exportHtmlReport() {
  const keys = Object.keys(DB).sort();
  if (!keys.length) { toast('Không có dữ liệu để xuất'); return; }
  const html = buildReportHtml(false);
  const blob = new Blob([html], {type:'text/html'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `OT_Report_${new Date().toISOString().slice(0,10)}.html`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Đã xuất báo cáo HTML!');
}

async function exportPdfReport(kind) {
  const keys = Object.keys(DB).sort();
  if (!keys.length) { toast('Không có dữ liệu để xuất'); return; }

  // Loading state
  const btn = document.querySelector('.sb-btn.primary');
  const origHTML = btn ? btn.innerHTML : '';
  const setLoading = (msg) => { if (btn) btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="animation:spin 1s linear infinite"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg><span>${msg}</span>`; };
  setLoading('Đang dựng báo cáo...');
  toast('Đang tạo PDF — vui lòng chờ...');
  await new Promise(r => setTimeout(r, 50));

  // PDF được dựng bằng cách chụp lại CHÍNH báo cáo HTML (buildReportHtml) đang chạy trong
  // 1 iframe ẩn — đảm bảo PDF giống 100% bản HTML/bản trên app (đúng font tiếng Việt vì
  // chữ được render thật bởi trình duyệt, không phải vẽ chữ thủ công bằng jsPDF/Helvetica
  // — vốn không có dấu tiếng Việt; và hình/biểu đồ giữ đúng kích thước như khi xem trên web).
  let iframe = null;
  try {
    const html = kind === 'compare' ? buildCompareReportHtml('pdf') : buildReportHtml('pdf');

    iframe = document.createElement('iframe');
    iframe.setAttribute('data-pdf-tmp', '1');
    iframe.style.cssText = 'position:fixed;top:0;left:-99999px;width:1050px;height:800px;border:0;background:#fff;';
    document.body.appendChild(iframe);
    iframe.srcdoc = html;

    await new Promise((resolve, reject) => {
      iframe.onload = resolve;
      iframe.onerror = () => reject(new Error('Không tải được báo cáo'));
      setTimeout(resolve, 4000); // safety fallback
    });

    setLoading('Đang vẽ biểu đồ...');
    // Chờ tất cả chart trong iframe render xong (cờ __pdfReady do buildReportHtml() bật lên)
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    const waitStart = Date.now();
    while (win && !win.__pdfReady && Date.now() - waitStart < 8000) {
      await new Promise(r => setTimeout(r, 120));
    }
    await new Promise(r => setTimeout(r, 200)); // chừa thêm chút cho lần vẽ cuối ổn định

    setLoading('Đang xuất PDF...');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const A4_W = 210, A4_H = 297, MARGIN = 10;
    const contentW = A4_W - MARGIN * 2;
    let pageNum = 0;

    function addFooter() {
      pageNum++;
      pdf.setFontSize(8);
      pdf.setTextColor(180, 174, 163);
      try { pdf.text(`Bao cao OT  ·  ${new Date().toLocaleDateString('vi-VN')}  ·  Trang ${pageNum}`, A4_W/2, A4_H - 5, {align:'center'}); } catch(e) {}
    }

    // Chụp 1 element DOM (trong iframe) thành 1 hoặc nhiều ảnh, mỗi ảnh tự xuống trang PDF
    // mới nếu nội dung dài hơn 1 trang A4 (giữ nguyên độ phân giải, không co nhỏ chart/chữ).
    async function renderElementToPdf(el, isFirstEver) {
      const canvas = await html2canvas(el, {
        scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false,
        windowWidth: 1050
      });
      const mmPerPx = contentW / canvas.width;
      const maxSlicePx = Math.floor((A4_H - MARGIN * 2 - 6) / mmPerPx);
      let y = 0, sliceIdx = 0;
      while (y < canvas.height) {
        const sliceH = Math.min(maxSlicePx, canvas.height - y);
        const sc = document.createElement('canvas');
        sc.width = canvas.width; sc.height = sliceH;
        sc.getContext('2d').drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
        const imgData = sc.toDataURL('image/jpeg', 0.93);
        if (!(isFirstEver && sliceIdx === 0)) { pdf.addPage(); }
        pdf.addImage(imgData, 'JPEG', MARGIN, MARGIN, contentW, sliceH * mmPerPx);
        addFooter();
        y += sliceH;
        sliceIdx++;
      }
    }

    const coverEl = doc.querySelector('.cover');
    const sectionEls = Array.from(doc.querySelectorAll('.section'));
    const elements = coverEl ? [coverEl, ...sectionEls] : sectionEls;

    if (!elements.length) {
      pdf.text('Không có dữ liệu.', MARGIN, MARGIN + 6);
      addFooter();
    } else {
      for (let i = 0; i < elements.length; i++) {
        setLoading(`Đang xuất trang ${i+1}/${elements.length}...`);
        await renderElementToPdf(elements[i], i === 0);
      }
    }

    const dateStr = new Date().toISOString().slice(0,10);
    pdf.save(kind === 'compare' ? `OT_SoSanh_${dateStr}.pdf` : `OT_Report_${dateStr}.pdf`);
    toast('Đã xuất PDF thành công!');

  } catch (err) {
    console.error('PDF export error:', err);
    toast('Lỗi xuất PDF: ' + err.message + ' — Kiểm tra Console (F12) để xem chi tiết');
  } finally {
    if (btn) btn.innerHTML = origHTML;
    if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
    document.querySelectorAll('[data-pdf-tmp]').forEach(el => el.remove());
  }
}

// ============================================================
//  GOOGLE SHEETS SYNC
// ============================================================
const SYNC_URL_KEY = 'ot_manager_sync_url';
const AUTOSYNC_KEY = 'ot_manager_autosync';
const DEFAULT_SYNC_URL = ''; // (cũ) đã gỡ địa chỉ Google Apps Script khỏi mã nguồn công khai — dữ liệu nay chỉ lưu ở Firebase
let SYNC_URL = '';
let AUTO_SYNC = false;
let lastSyncedAt = null;

function loadSyncConfig() {
  try {
    SYNC_URL = localStorage.getItem(SYNC_URL_KEY);
    if (SYNC_URL === null) { SYNC_URL = DEFAULT_SYNC_URL; localStorage.setItem(SYNC_URL_KEY, SYNC_URL); }
    AUTO_SYNC = !window.CLOUD_ON && localStorage.getItem(AUTOSYNC_KEY) === '1';
  } catch(e) { SYNC_URL = DEFAULT_SYNC_URL; }
}

function updateSyncBadge(state, text) {
  const el = document.getElementById('syncStatus');
  const txt = document.getElementById('syncStatusText');
  el.className = 'sync-badge sync-' + state;
  txt.textContent = text;
}

function refreshSyncBadgeIdle() {
  if (!SYNC_URL) { updateSyncBadge('off','Chưa kết nối'); return; }
  updateSyncBadge('ok', AUTO_SYNC ? 'Đã kết nối · Online · Auto' : 'Đã kết nối · Online');
}

function renderSyncPage() {
  document.getElementById('syncUrl').value = SYNC_URL;
  document.getElementById('autoSyncChk').checked = AUTO_SYNC;
  const info = document.getElementById('syncInfo');
  if (!SYNC_URL) {
    info.textContent = 'Chưa cấu hình URL. Dán URL Web App (Apps Script) rồi bấm Lưu URL. / URL not configured. Paste the Web App (Apps Script) URL then click Save URL.';
  } else {
    info.innerHTML = `Đang kết nối tới: <code style="font-size:11px">${SYNC_URL.slice(0,60)}...</code>` +
      (lastSyncedAt ? `<br>Lần đồng bộ gần nhất: ${lastSyncedAt}` : '');
  }
  loadNotifyRecipients();
  updateNotifyPreview();
  renderWlbSummary(); // cập nhật luôn phần Off Day months trong Cài đặt
}

function saveSyncUrl() {
  const url = document.getElementById('syncUrl').value.trim();
  if (url && !url.startsWith('https://script.google.com/')) {
    if (!confirm('URL này không giống Apps Script URL. Vẫn lưu?')) return;
  }
  SYNC_URL = url;
  try { localStorage.setItem(SYNC_URL_KEY, SYNC_URL); } catch(e) {}
  refreshSyncBadgeIdle();
  renderSyncPage();
  toast(url ? 'Đã lưu URL kết nối' : 'Đã xóa URL kết nối');
}

function toggleAutoSync() {
  AUTO_SYNC = document.getElementById('autoSyncChk').checked;
  try { localStorage.setItem(AUTOSYNC_KEY, AUTO_SYNC ? '1' : '0'); } catch(e) {}
  refreshSyncBadgeIdle();
  if (AUTO_SYNC && SYNC_URL) toast('Đã bật tự động tải lên Sheet');
}

// ============================================================
//  GỬI THÔNG BÁO EMAIL CHO QUẢN LÝ — khi update data tuần mới
// ============================================================
const NOTIFY_RECIPIENTS_KEY = 'ot_notify_recipients';
const NOTIFY_SENDER = 'anhtuan@taikisha-vn.com';
const NOTIFY_REPORT_URL = 'https://ot-manager-hcm.netlify.app/';

function loadNotifyRecipients() {
  let val = '';
  try { val = localStorage.getItem(NOTIFY_RECIPIENTS_KEY) || ''; } catch(e) {}
  const el = document.getElementById('notifyRecipients');
  if (el) el.value = val;
}
function saveNotifyRecipients() {
  try { localStorage.setItem(NOTIFY_RECIPIENTS_KEY, document.getElementById('notifyRecipients').value); } catch(e) {}
  updateNotifyPreview();
}

// Tự động lấy "ngày" theo tuần dữ liệu mới nhất đã upload (theo tên/khoảng ngày của lần upload gần nhất)
function buildNotifyEmail() {
  const keys = Object.keys(DB).sort();
  let periodStr = '(chưa có dữ liệu)';
  if (keys.length) {
    const mk = keys[keys.length-1];
    const periods = buildPeriods(mk);
    const last = periods[periods.length-1];
    periodStr = last ? `${last.label} — ${fmtMK(mk)}` : fmtMK(mk);
  }
  const subject = `[OT Weekly Report] Cập nhật báo cáo OT — ${periodStr}`;
  const body =
`Dear Anh/Chị Quản lý,

Phòng AD-HR xin thông báo, báo cáo OT tuần (${periodStr}) đã được cập nhật.

Anh/Chị vui lòng truy cập theo đường link dưới đây để xem chi tiết, nhớ bấm Update Data

OT Weekly Report:
${NOTIFY_REPORT_URL}

Nếu Anh/Chị cần thêm thông tin hoặc có bất kỳ góp ý nào để cải thiện báo cáo, vui lòng phản hồi lại email này.

Cảm ơn Anh/Chị!

Thanks & Best regards,
Anh Tuấn`;
  return { subject, body, periodStr };
}

function updateNotifyPreview() {
  const subEl = document.getElementById('notifySubjectPreview');
  const bodyEl = document.getElementById('notifyBodyPreview');
  if (!subEl || !bodyEl) return;
  const { subject, body } = buildNotifyEmail();
  subEl.textContent = subject;
  bodyEl.textContent = body;
}

function getNotifyRecipientList() {
  const raw = (document.getElementById('notifyRecipients')?.value || '').trim();
  return raw.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean);
}

// Cách 1 (luôn hoạt động, không cần cấu hình gì thêm): mở email nháp trên Outlook/Gmail desktop app của máy,
// admin chỉ cần bấm Gửi. Người gửi hiển thị theo tài khoản mail đang đăng nhập trên máy đó.
function sendNotifyMailto() {
  const to = getNotifyRecipientList();
  if (!to.length) { toast('Vui lòng nhập email người nhận trước'); return; }
  const { subject, body } = buildNotifyEmail();
  const mailto = `mailto:${to.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = mailto;
}

// Cách 2 (tự động, không cần mở app mail): gửi qua Google Apps Script đang dùng để Sync Sheet.
// Cần Apps Script đã có thêm action 'sendNotifyEmail' dùng MailApp.sendEmail() — xem ghi chú trong UI.
async function sendNotifyAuto() {
  const to = getNotifyRecipientList();
  if (!to.length) { toast('Vui lòng nhập email người nhận trước'); return; }
  if (!SYNC_URL) { toast('Chưa cấu hình URL Apps Script (Sync) — không thể gửi tự động'); return; }
  const { subject, body } = buildNotifyEmail();
  toast('Đang gửi email...');
  try {
    const res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'sendNotifyEmail', to, subject, body, from: NOTIFY_SENDER })
    });
    let json;
    try { json = await res.json(); }
    catch(e) { throw new Error('Apps Script chưa hỗ trợ action "sendNotifyEmail" — dùng nút "Soạn email" thay thế, hoặc thêm đoạn code MailApp vào Apps Script.'); }
    if (json.ok) toast(`Đã gửi email tới ${to.length} người nhận!`);
    else throw new Error(json.error || 'unknown');
  } catch (err) {
    toast('Lỗi gửi tự động: ' + err.message);
  }
}

// ── Tiện ích đồng bộ (v2026.60) ──
// Đếm nhanh nội dung từng phần dữ liệu để so sánh Máy ↔ Sheet và báo cho người dùng biết rõ.
function syncCounts(o) {
  o = o || {};
  const ot = o.ot || {}, late = o.late || {}, off = o.off || {}, wlb = (o.wlbXls && o.wlbXls.employees) || {};
  const empOt = Object.values(ot).reduce((n, m) => n + ((m && m.names) ? m.names.length : 0), 0);
  return {
    otMonths: Object.keys(ot).length, otEmp: empOt,
    lateMonths: Object.keys(late).length,
    offMonths: Object.keys(off).length,
    wlbEmp: Object.keys(wlb).length,
    projects: Object.keys(o.projects || {}).length
  };
}
function fmtSyncCounts(c) {
  return `OT ${c.otMonths} tháng/${c.otEmp} dòng NV · Đi trễ ${c.lateMonths} tháng · Off Day ${c.offMonths} tháng · WLB Excel ${c.wlbEmp} NV · Action Plan ${c.projects} bucket`;
}
async function fetchSheetParsed() {
  const r = await fetch(SYNC_URL, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({ action:'load' }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'load failed');
  const p = JSON.parse(j.data || '{}');
  return (p && typeof p === 'object') ? p : {};
}
// Sau khi đăng lên: tải lại từ Sheet và đối chiếu số lượng — phát hiện ngay nếu Sheet cắt/thiếu dữ liệu.
async function verifyPublish(sent) {
  try {
    const back = await fetchSheetParsed();
    const a = syncCounts(sent), b = syncCounts(back);
    const diffs = [];
    if (b.otMonths < a.otMonths || b.otEmp < a.otEmp) diffs.push(`OT (gửi ${a.otMonths} tháng/${a.otEmp} dòng, Sheet có ${b.otMonths}/${b.otEmp})`);
    if (b.lateMonths < a.lateMonths) diffs.push(`Đi trễ (gửi ${a.lateMonths}, Sheet có ${b.lateMonths})`);
    if (b.offMonths < a.offMonths) diffs.push(`Off Day (gửi ${a.offMonths}, Sheet có ${b.offMonths})`);
    if (b.wlbEmp < a.wlbEmp) diffs.push(`WLB Excel (gửi ${a.wlbEmp} NV, Sheet có ${b.wlbEmp})`);
    if (diffs.length) {
      alert('⚠️ Đã đăng lên nhưng Sheet KHÔNG lưu đủ dữ liệu:\n- ' + diffs.join('\n- ') + '\n\nCó thể do giới hạn dung lượng của Google Sheet/Apps Script (1 ô tối đa 50.000 ký tự). Hãy báo người quản trị Apps Script.');
      return false;
    }
    return b;
  } catch(e) { console.warn('verifyPublish skipped:', e); return null; }
}
// Sau mỗi lần Admin upload file: nếu bật Tự động đồng bộ thì đăng luôn, nếu không thì hỏi 1 chạm.
let _publishPending = false;
let pendingDataNotes = [];
async function offerPublish(what, alreadyAuto) {
  if (window.CLOUD_ON) { try { notify('all', { type:'data', k:'data:' + Date.now(), ic:'📥', title:'Dữ liệu mới đã được cập nhật', body: what || '' }); } catch(e) {} return; }
  if (!SYNC_URL) return;
  if (what) pendingDataNotes.push(what);
  if (alreadyAuto && AUTO_SYNC) return;       // saveDB() đã tự gọi syncSave rồi
  if (_publishPending) return;
  _publishPending = true;
  try {
    if (AUTO_SYNC) { await syncSave(); return; }
    if (confirm(`Đã đọc xong ${what}.\n\nDữ liệu mới chỉ nằm trên máy này. Đăng lên Sheet ngay để User bấm "Update data" là thấy đủ?`)) await syncSave();
    else toast('Chưa đăng lên Sheet — User sẽ chưa thấy dữ liệu mới. Vào Cài đặt → "Tải lên Sheet" khi sẵn sàng.');
  } finally { _publishPending = false; }
}

async function syncSave() {
  if (window.CLOUD_ON) { return window.cloudFlushNow ? window.cloudFlushNow(true) : undefined; } // chế độ Cloud: tự lưu, hàm này chỉ ép lưu ngay
  if (!SYNC_URL) { toast('Chưa cấu hình URL Sheet'); goPage('settings'); return; }
  updateSyncBadge('busy','Đang kiểm tra Sheet...');
  try {
    // ── KIỂM TRA AN TOÀN TRƯỚC KHI GHI ĐÈ ──
    // syncSave ghi đè TOÀN BỘ dữ liệu trên Sheet bằng dữ liệu máy đang bấm — nếu máy này có ít
    // tháng hơn Sheet (VD: máy chỉ mới tới tháng 8 nhưng Sheet đã có tháng 9 do người khác upload),
    // bấm Lưu sẽ XOÁ MẤT dữ liệu mới hơn đó mà không cảnh báo gì. Đây là nguyên nhân gây mất dữ
    // liệu thực tế đã xảy ra — nên PHẢI kiểm tra trước, không chỉ ghi đè mù quáng.
    let sheetKeys = [];
    let sheetProjects = null;
    let sheetTombstones = null;
    let sheetOther = { lateKeys: [], offKeys: [], wlbEmp: 0, wlbAt: 0, projMoves: null, notifs: null, hcPlan: null };
    try {
      const checkRes = await fetch(SYNC_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'load' })
      });
      const checkJson = await checkRes.json();
      if (checkJson.ok) {
        const sheetParsed = JSON.parse(checkJson.data || '{}');
        const sheetOt = (sheetParsed && typeof sheetParsed === 'object') ? (sheetParsed.ot || sheetParsed) : {};
        sheetKeys = Object.keys(sheetOt || {}).sort();
        if (sheetParsed && sheetParsed.projects) sheetProjects = sheetParsed.projects;
        if (sheetParsed && sheetParsed.projectsTombstone) sheetTombstones = sheetParsed.projectsTombstone;
        sheetOther.projMoves = (sheetParsed && sheetParsed.projMoves) || null;
        sheetOther.notifs = (sheetParsed && sheetParsed.notifs) || null;
        sheetOther.hcPlan = (sheetParsed && sheetParsed.hcPlan) || null;
        sheetOther.lateKeys = Object.keys((sheetParsed && sheetParsed.late) || {});
        sheetOther.offKeys = Object.keys((sheetParsed && sheetParsed.off) || {});
        sheetOther.wlbEmp = Object.keys(((sheetParsed && sheetParsed.wlbXls) || {}).employees || {}).length;
        sheetOther.wlbAt = ((sheetParsed && sheetParsed.wlbXls) || {}).uploadedAt || 0;
      }
    } catch(e) { /* Sheet trống hoặc lỗi mạng khi kiểm tra — bỏ qua, vẫn cho lưu bình thường */ }

    // Mở rộng kiểm tra: Đi trễ / Off Day / WLB Excel — trước đây chỉ kiểm tra OT nên 3 phần này
    // có thể bị ghi đè mất mà không cảnh báo.
    const lostLate = sheetOther.lateKeys.filter(k => !(k in LATE_DB));
    const lostOff = sheetOther.offKeys.filter(k => !(k in OFF_DB));
    const localWlbEmp = Object.keys((WLB_XLS && WLB_XLS.employees) || {}).length;
    const wlbOlder = sheetOther.wlbEmp > 0 && (localWlbEmp === 0 || ((WLB_XLS.uploadedAt || 0) < sheetOther.wlbAt));
    if (lostLate.length || lostOff.length || wlbOlder) {
      const lines = [];
      if (lostLate.length) lines.push(`Đi trễ tháng ${lostLate.join(', ')} (Sheet có, máy này không)`);
      if (lostOff.length) lines.push(`Off Day tháng ${lostOff.join(', ')} (Sheet có, máy này không)`);
      if (wlbOlder) lines.push(`WLB Excel trên Sheet MỚI HƠN/đầy đủ hơn máy này (${sheetOther.wlbEmp} NV vs ${localWlbEmp} NV)`);
      if (!confirm('⚠️ Tiếp tục sẽ ghi đè mất:\n- ' + lines.join('\n- ') + '\n\nNên Cancel và Update data trước. Vẫn ghi đè?')) {
        toast('Đã huỷ — hãy Update data trước khi đăng lên.'); refreshSyncBadgeIdle(); return;
      }
    }

    const localKeys = Object.keys(DB).sort();
    const missingOnLocal = sheetKeys.filter(k => !localKeys.includes(k));
    if (missingOnLocal.length) {
      updateSyncBadge('err','Tạm dừng');
      const proceed = confirm(
        `⚠️ CẢNH BÁO: Sheet hiện đang có dữ liệu tháng ${missingOnLocal.map(fmtMK).join(', ')} mà MÁY NÀY KHÔNG CÓ.\n\n` +
        `Nếu tiếp tục Lưu & Đồng bộ, dữ liệu ${missingOnLocal.map(fmtMK).join(', ')} trên Sheet sẽ bị XOÁ MẤT VĨNH VIỄN.\n\n` +
        `Nên bấm "Cancel" rồi Update data (Tải xuống) trước để lấy đủ dữ liệu, sau đó mới Lưu lại.\n\n` +
        `Bạn có CHẮC CHẮN muốn tiếp tục ghi đè không?`
      );
      if (!proceed) {
        toast('Đã huỷ — vào Update data để tải dữ liệu mới nhất trước khi lưu.');
        refreshSyncBadgeIdle();
        return;
      }
    }

    // Ghép PROJECTS_DB (Action Plan) với bản trên Sheet TRƯỚC khi đẩy lên — tránh trường hợp máy
    // Admin đang upload OT mới nhưng PROJECTS_DB cục bộ đã cũ (chưa Update data gần đây), khiến
    // Action Plan mà User khác vừa lưu riêng bị ghi đè mất. Đồng thời loại trừ đúng dự án đã bị
    // xoá/đổi tên (qua tombstone) — không để Sheet cũ "hồi sinh" nhầm.
    // Admin vừa upload dữ liệu mới → báo cho mọi người (Quản lý/User) biết để bấm Update data
    if (isAdmin() && pendingDataNotes.length) {
      notify('all', { type:'data', k:'data:' + Date.now(), ic:'📥', title:'Admin đã cập nhật dữ liệu mới', body: pendingDataNotes.join(' · ') + ' — bấm để Update data' });
      pendingDataNotes = [];
    }
    const mergedNotifs = mergeNotifs(NOTIFS_DB, sheetOther.notifs);
    const mergedMoves = mergeProjMoves(PROJ_MOVES, sheetOther.projMoves);
    const mergedHcPlan = mergeHcPlan(HC_PLAN, sheetOther.hcPlan);
    const mergeResult = sheetProjects ? mergeProjectsDb(PROJECTS_DB, sheetProjects, PROJECTS_TOMBSTONES, sheetTombstones, mergedMoves) : { projects: PROJECTS_DB, tombstones: PROJECTS_TOMBSTONES };
    const mergedProjects = mergeResult.projects;
    const mergedTombstones = mergeResult.tombstones;

    updateSyncBadge('busy','Đang tải lên...');
    // Gói chung OT (DB) + Đi trễ (LATE_DB) + Off Day + Dự án/Action Plan (PROJECTS_DB) vào 1
    // payload để Sheet luôn đồng bộ đủ cả — trước đây PROJECTS_DB chỉ lưu localStorage nên
    // máy khác mở lên không thấy được tên PM/lý do/duyệt do người khác đã điền.
    const payload = { ot: DB, late: LATE_DB, off: OFF_DB, projects: mergedProjects, projMoves: mergedMoves, notifs: mergedNotifs, hcPlan: mergedHcPlan, projectsTombstone: mergedTombstones, wlbXls: WLB_XLS };
    const res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'save', data: payload })
    });
    let json;
    try { json = await res.json(); }
    catch(parseErr) {
      const text = await res.text().catch(()=> '');
      throw new Error(`HTTP ${res.status} — phản hồi không phải JSON. ${text.slice(0,150)}`);
    }
    if (json.ok) {
      // Cập nhật lại PROJECTS_DB cục bộ bằng đúng bản đã ghép — Admin vừa upload OT xong cũng
      // thấy đầy đủ mọi dự án/thay đổi mà User khác đã đóng góp trên Sheet, không chỉ dữ liệu cũ.
      PROJECTS_DB = mergedProjects;
      PROJ_MOVES = mergedMoves; saveProjMoves();
      HC_PLAN = mergedHcPlan; saveHcPlan();
      NOTIFS_DB = mergedNotifs; saveNotifs(); notifRefresh();
      saveProjectsDB();
      PROJECTS_TOMBSTONES = mergedTombstones;
      saveProjectsTombstones();
      // Đã đồng bộ thành công lên Sheet — các bucket vừa sửa giờ đã có mặt trên Sheet rồi, xoá
      // đánh dấu dirty để lần đồng bộ SAU quay lại dùng logic ưu tiên nội dung an toàn hơn.
      DIRTY_PLAN_KEYS.clear();
      saveDirtyPlanKeys();
      apUnsynced = false;
      lastSyncedAt = new Date().toLocaleString('vi-VN');
      refreshSyncBadgeIdle();
      renderSyncPage();
      const apSel = document.getElementById('actionPlanMonthSel'); if (apSel) apSel.value = ''; if (document.getElementById('pg-action')?.classList.contains('show')) renderActionPlan();
      updateSyncBadge('busy','Đang kiểm tra lại Sheet...');
      const verified = await verifyPublish(payload);
      refreshSyncBadgeIdle();
      if (verified) toast('✅ Đã đăng & xác nhận trên Sheet: ' + fmtSyncCounts(verified));
      else if (verified === null) toast('Đã đăng lên Sheet (chưa kiểm tra lại được): ' + fmtSyncCounts(syncCounts(payload)));
    } else throw new Error(json.error || 'unknown');
  } catch (err) {
    updateSyncBadge('err','Lỗi sync');
    toast('Lỗi tải lên: ' + err.message);
    console.error('syncSave error:', err);
  }
}

// ── Lưu RIÊNG phần Action Plan (dự án/PM/lý do/duyệt + tài khoản User + mật khẩu Admin) ──
// KHÁC với syncSave() (ghi đè toàn bộ, dùng cho Admin upload OT hàng tháng): hàm này LUÔN tự
// PULL đúng dữ liệu OT/Đi trễ/Off Day MỚI NHẤT từ Sheet trước, rồi mới GHÉP với phần Action Plan
// đang có trên máy này để đẩy lên — nhờ vậy, một PM chỉ định lưu 1 dòng comment sẽ KHÔNG BAO GIỜ
// vô tình ghi đè/xoá mất dữ liệu OT mới hơn mà Admin đã upload, dù máy PM không có đủ dữ liệu đó.
// Không cần sửa gì ở Google Apps Script — vẫn dùng chung 1 kho lưu trữ, chỉ khác cách GHÉP dữ liệu
// phía client trước khi gửi lên.
async function syncSaveActionPlanOnly() {
  if (window.CLOUD_ON) { return window.cloudFlushNow ? window.cloudFlushNow(true) : undefined; }
  if (!SYNC_URL) { toast('Chưa cấu hình URL Sheet'); goPage('settings'); return; }
  updateSyncBadge('busy','Đang lấy dữ liệu mới nhất...');
  try {
    // Bước 1: PULL đúng dữ liệu OT/Đi trễ/Off Day/WLB Excel/Action Plan hiện có trên Sheet.
    let sheetOt = DB, sheetLate = LATE_DB, sheetOff = OFF_DB, sheetWlbXls = WLB_XLS, sheetProjects = null, sheetTombstones = null, sheetMoves = null, sheetNotifs = null, sheetHcPlan = null;
    try {
      const loadRes = await fetch(SYNC_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'load' })
      });
      const loadJson = await loadRes.json();
      if (loadJson.ok) {
        const parsed = JSON.parse(loadJson.data || '{}');
        const isNewFormat = parsed && typeof parsed === 'object' && (parsed.ot || parsed.late || parsed.off || parsed.projects);
        if (isNewFormat) {
          if (parsed.ot && Object.keys(parsed.ot).length) sheetOt = parsed.ot;
          if (parsed.late) sheetLate = parsed.late;
          if (parsed.off) sheetOff = parsed.off;
          if (parsed.wlbXls && Object.keys(parsed.wlbXls.employees||{}).length) {
            // Chỉ lấy WLB của Sheet nếu nó MỚI HƠN bản trên máy (tránh ghi đè bản Admin vừa upload).
            const localHas = Object.keys((WLB_XLS && WLB_XLS.employees) || {}).length > 0;
            if (!localHas || (parsed.wlbXls.uploadedAt || 0) >= (WLB_XLS.uploadedAt || 0)) sheetWlbXls = parsed.wlbXls;
          }
          if (parsed.projects) sheetProjects = parsed.projects;
          if (parsed.projectsTombstone) sheetTombstones = parsed.projectsTombstone;
          if (parsed.projMoves) sheetMoves = parsed.projMoves;
          if (parsed.notifs) sheetNotifs = parsed.notifs;
          if (parsed.hcPlan) sheetHcPlan = parsed.hcPlan;
        }
      }
    } catch(e) { /* Không pull được — vẫn tiếp tục lưu Action Plan, dùng tạm dữ liệu OT local */ }

    // Bước 2: GHÉP — OT/Đi trễ/Off Day/WLB Excel lấy từ Sheet (mới nhất). Action Plan GHÉP (không
    // ghi đè thẳng) với bản trên Sheet — tránh trường hợp 2 người cùng sửa khác dự án gần nhau,
    // người lưu sau vô tình xoá mất phần người lưu trước chưa kịp Update data để thấy. Loại trừ
    // đúng dự án đã xoá/đổi tên (tombstone) — không để Sheet cũ hồi sinh nhầm.
    const mergedHcPlan = mergeHcPlan(HC_PLAN, sheetHcPlan);
    const mergedNotifs = mergeNotifs(NOTIFS_DB, sheetNotifs);
    const mergedMoves = mergeProjMoves(PROJ_MOVES, sheetMoves);
    const mergeResult = sheetProjects ? mergeProjectsDb(PROJECTS_DB, sheetProjects, PROJECTS_TOMBSTONES, sheetTombstones, mergedMoves) : { projects: PROJECTS_DB, tombstones: PROJECTS_TOMBSTONES };
    const mergedProjects = mergeResult.projects;
    const mergedTombstones = mergeResult.tombstones;
    updateSyncBadge('busy','Đang lưu Action Plan...');
    const res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'save', data: { ot: sheetOt, late: sheetLate, off: sheetOff, projects: mergedProjects, projMoves: mergedMoves, notifs: mergedNotifs, hcPlan: mergedHcPlan, projectsTombstone: mergedTombstones, wlbXls: sheetWlbXls } })
    });
    let json;
    try { json = await res.json(); }
    catch(parseErr) {
      const text = await res.text().catch(()=> '');
      throw new Error(`HTTP ${res.status} — phản hồi không phải JSON. ${text.slice(0,150)}`);
    }
    if (json.ok) {
      // QUAN TRỌNG: cập nhật lại PROJECTS_DB CỤC BỘ bằng đúng bản đã ghép (mergedProjects) — nếu
      // không, máy này vẫn chỉ thấy dữ liệu cũ của chính nó, KHÔNG thấy được dự án mới/đổi tên/
      // sửa đổi mà người khác đã làm trên Sheet, dù vừa lưu xong. "Lưu" giờ = lưu + tải về đầy đủ.
      PROJECTS_DB = mergedProjects;
      PROJ_MOVES = mergedMoves; saveProjMoves();
      HC_PLAN = mergedHcPlan; saveHcPlan();
      NOTIFS_DB = mergedNotifs; saveNotifs(); notifRefresh();
      saveProjectsDB();
      PROJECTS_TOMBSTONES = mergedTombstones;
      saveProjectsTombstones();
      // Đã đồng bộ thành công lên Sheet — các bucket vừa sửa giờ đã có mặt trên Sheet rồi, xoá
      // đánh dấu dirty để lần đồng bộ SAU quay lại dùng logic ưu tiên nội dung an toàn hơn.
      DIRTY_PLAN_KEYS.clear();
      saveDirtyPlanKeys();
      apUnsynced = false;
      lastSyncedAt = new Date().toLocaleString('vi-VN');
      refreshSyncBadgeIdle();
      renderSyncPage();
      const apSel = document.getElementById('actionPlanMonthSel'); if (apSel) apSel.value = ''; if (document.getElementById('pg-action')?.classList.contains('show')) renderActionPlan();
      toast('Đã lưu & cập nhật đầy đủ Action Plan! (không ảnh hưởng dữ liệu OT)');
    } else throw new Error(json.error || 'unknown');
  } catch (err) {
    updateSyncBadge('err','Lỗi sync');
    toast('Lỗi lưu Action Plan: ' + err.message);
    console.error('syncSaveActionPlanOnly error:', err);
  }
}

async function syncLoad() {
  if (window.CLOUD_ON) { toast('Dữ liệu tự động cập nhật theo thời gian thực — không cần bấm Update.'); return; }
  if (!SYNC_URL) { toast('Chưa cấu hình URL Sheet'); goPage('settings'); return; }
  const hasData = Object.keys(DB).length || Object.keys(LATE_DB).length || Object.keys(OFF_DB).length;
  if (hasData && !confirm('Dữ liệu hiện tại (OT + Đi trễ + Off Day WLB + Action Plan) sẽ bị thay bằng dữ liệu trên Sheet. Tiếp tục?')) return;
  updateSyncBadge('busy','Đang tải xuống...');
  try {
    const res = await fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'load' })
    });
    let json;
    try { json = await res.json(); }
    catch(parseErr) {
      const text = await res.text().catch(()=> '');
      throw new Error(`HTTP ${res.status} — phản hồi không phải JSON. ${text.slice(0,150)}`);
    }
    if (json.ok) {
      const parsed = JSON.parse(json.data || '{}');
      // Hỗ trợ cả payload mới { ot, late, off } và payload cũ (chỉ OT)
      const isNewFormat = parsed && typeof parsed === 'object' && (parsed.ot || parsed.late || parsed.off || parsed.projects);
      DB = isNewFormat ? (parsed.ot || {}) : (parsed && typeof parsed === 'object' ? parsed : {});
      LATE_DB = isNewFormat ? (parsed.late || {}) : {};
      OFF_DB = isNewFormat ? (parsed.off || {}) : {};
      // Chỉ ghi đè PROJECTS_DB nếu Sheet THỰC SỰ có dữ liệu dự án — tránh trường hợp Sheet cũ
      // chưa từng lưu projects (payload cũ) làm mất sạch dữ liệu Action Plan đang có trên máy này.
      if (isNewFormat && parsed.projects && Object.keys(parsed.projects).length) {
        PROJECTS_DB = parsed.projects;
        saveProjectsDB();
      }
      // Tương tự với danh sách tài khoản User — chỉ ghi đè nếu Sheet THỰC SỰ có dữ liệu, để tài
      // khoản Admin vừa tạo trên máy này không bị mất khi Pull về từ 1 Sheet cũ chưa có mục này.
      if (isNewFormat && parsed.projMoves) { PROJ_MOVES = parsed.projMoves; migrateUnassignedMoves(); saveProjMoves(); }
      if (isNewFormat && parsed.hcPlan) { HC_PLAN = mergeHcPlan(HC_PLAN, parsed.hcPlan); saveHcPlan(); }
      if (isNewFormat && parsed.notifs) { NOTIFS_DB = mergeNotifs(NOTIFS_DB, parsed.notifs); saveNotifs(); notifRefresh(); }
      if (isNewFormat && parsed.users && Object.keys(parsed.users).length) {
        USERS_DB = parsed.users;
        saveUsersDB();
      }
      // Tương tự với mật khẩu Admin — chỉ ghi đè nếu Sheet có sẵn giá trị này (payload mới).
      if (isNewFormat && parsed.adminPw) {
        setAdminPassword(parsed.adminPw);
      }
      // QUAN TRỌNG — sửa lỗi: trước đây WLB_XLS (dữ liệu file Excel "OT List"+"Off-Day List")
      // KHÔNG hề được đưa vào payload đồng bộ, nên khi User "Update data" sẽ KHÔNG BAO GIỜ nhận
      // được WLB Excel mà Admin đã upload — dù OT/Action Plan vẫn đồng bộ đúng bình thường. Đây
      // chính là nguyên nhân báo "Chưa có dữ liệu Excel WLB" dù Admin đã upload đầy đủ.
      if (isNewFormat && parsed.wlbXls && Object.keys(parsed.wlbXls.employees||{}).length) {
        WLB_XLS = parsed.wlbXls;
        saveWlbXls();
      }
      // Khôi phục danh sách tombstone (dự án đã xoá/đổi tên) — để máy này biết đúng dự án nào
      // KHÔNG được hồi sinh nếu sau này chính máy này lại đi Lưu/Đồng bộ Action Plan.
      if (isNewFormat && parsed.projectsTombstone) {
        PROJECTS_TOMBSTONES = parsed.projectsTombstone;
        saveProjectsTombstones();
      }
      migrateOldFormat();
      migrateOffDBKeys();
      const keys = Object.keys(DB).sort();
      activeMK = keys.length ? keys[keys.length-1] : null;
      activePeriod = null;
      const lateKeys = Object.keys(LATE_DB).sort();
      activeLateMK = lateKeys.length ? lateKeys[lateKeys.length-1] : null;
      // Lưu cả 3 DB vào localStorage
      saveDB(false);
      saveLateDB();
      saveOffDB();
      // Cập nhật toàn bộ UI: OT, Đi trễ, WLB, Danh sách NV
      rebuildUI();
      rebuildLateUI();
      renderWlbSummary();
      if (document.getElementById('pg-wlb')?.classList.contains('show')) renderWlb();
      const apSel = document.getElementById('actionPlanMonthSel'); if (apSel) apSel.value = ''; if (document.getElementById('pg-action')?.classList.contains('show')) renderActionPlan();
      lastSyncedAt = new Date().toLocaleString('vi-VN');
      refreshSyncBadgeIdle();
      renderSyncPage();
      scheduleChartResize();
      const parts = [];
      if (Object.keys(DB).length)     parts.push('OT');
      if (Object.keys(LATE_DB).length) parts.push('Đi trễ');
      if (Object.keys(OFF_DB).length)  parts.push('Off Day (WLB)');
      const c = syncCounts({ ot: DB, late: LATE_DB, off: OFF_DB, wlbXls: WLB_XLS, projects: PROJECTS_DB });
      toast(`Đã tải từ Sheet: ${fmtSyncCounts(c)}`);
      if (!c.wlbEmp) setTimeout(() => toast('Lưu ý: Sheet chưa có WLB Excel — nhờ Admin upload lại & đăng lên Sheet.'), 3500);
    } else throw new Error(json.error || 'unknown');
  } catch (err) {
    updateSyncBadge('err','Lỗi sync');
    toast('Lỗi tải xuống: ' + err.message);
    console.error('syncLoad error:', err);
  }
}

// ============================================================
//  ĐI TRỄ (LATE ARRIVAL) MODULE
//  Uses the same company-month cycle (16→15) and parsing approach as OT.
//  Unit: MINUTES (more intuitive for small late durations).
// ============================================================
const LATE_STORAGE_KEY = 'ot_manager_late_db_v1';
const LATE_ALLOWED_DEPTS = window.SITE_HN ? { has: () => true } : new Set(['S-AD','S-AZ','S-PD','S-PU','S-QC','S-ED']);
const LATE_DEPT_LIST = window.SITE_HN ? [] : ['S-AD','S-AZ','S-PD','S-PU','S-QC','S-ED'];
// Hà Nội: danh sách phòng ban Đi trễ = mọi phòng ban có trong dữ liệu OT (cập nhật tại chỗ để các biểu đồ dùng chung)
function syncHnLateDepts() {
  if (!window.SITE_HN) return;
  const s = new Set(); Object.values(DB).forEach(m => Object.keys(m.depts || {}).forEach(d => s.add(d)));
  Object.values(LATE_DB || {}).forEach(m => Object.keys(m.depts || {}).forEach(d => s.add(d)));
  LATE_DEPT_LIST.splice(0, LATE_DEPT_LIST.length, ...[...s].sort());
}
let LATE_DB = {};
let activeLateMK = null;
let activeLateWeekMK = null;
let activeLateWeekIdx = null;
let CHL = {};

// ============================================================
//  WLB — Work-Life Balance
//  OFF_DB: { 'YYYY-M': { employees: { name: { days: Set<iso>, dept, code } }, names:[], depts:{} } }
//  Dữ liệu OT lấy từ DB (đã có sẵn). File Off Day upload riêng.
// ============================================================
let OFF_DB = {};
const OFF_STORAGE_KEY = 'ot_manager_off_db_v1';
const WLB_CH = {};
let wlbTab = 'month';

function killWlbChart(id) { if (WLB_CH[id]) { WLB_CH[id].destroy(); WLB_CH[id] = null; } }

function saveOffDB() { try { localStorage.setItem(OFF_STORAGE_KEY, JSON.stringify(OFF_DB)); } catch(e) {} cloudTouch(); }
function loadOffDB() {
  try { const r = localStorage.getItem(OFF_STORAGE_KEY); if (r) OFF_DB = JSON.parse(r); } catch(e) {}
  migrateOffDBKeys();
}
// Chuẩn hóa khóa tháng của OFF_DB về đúng format "YYYY-MM" (2 chữ số) giống DB (OT) —
// vì có 1 khoảng thời gian trước đây khóa được lưu dạng "YYYY-M" (không đệm số 0),
// khiến 2 tháng giống nhau (vd "2026-1" và "2026-01") bị coi là 2 tháng khác nhau
// → dropdown hiện trùng lặp và biểu đồ WLB tra sai dữ liệu (OT/Off Day lệch khóa).
function migrateOffDBKeys() {
  let changed = false;
  const fixed = {};
  Object.keys(OFF_DB).forEach(mk => {
    const parts = mk.split('-');
    if (parts.length !== 2) { fixed[mk] = OFF_DB[mk]; return; }
    const y = parts[0], mNum = parts[1];
    const properMk = `${y}-${String(parseInt(mNum,10)).padStart(2,'0')}`;
    if (properMk !== mk) changed = true;
    if (!fixed[properMk]) {
      fixed[properMk] = OFF_DB[mk];
    } else {
      // Gộp nếu đã có dữ liệu ở khóa đúng (tránh mất dữ liệu khi có cả 2 khóa trùng nghĩa)
      const existing = fixed[properMk];
      const incoming = OFF_DB[mk];
      incoming.names.forEach(n => {
        if (!existing.employees[n]) { existing.employees[n] = incoming.employees[n]; existing.names.push(n); }
        else if (typeof incoming.employees[n].offTotal === 'number') {
          existing.employees[n].offTotal = (existing.employees[n].offTotal||0) + incoming.employees[n].offTotal;
        }
      });
      Object.keys(incoming.depts||{}).forEach(d => {
        if (!existing.depts[d]) existing.depts[d] = [];
        incoming.depts[d].forEach(n => { if (!existing.depts[d].includes(n)) existing.depts[d].push(n); });
      });
    }
  });
  if (changed) { OFF_DB = fixed; saveOffDB(); }
}

function setWlbTab(tab) {
  wlbTab = tab;
  document.getElementById('wlbTabMonth').classList.toggle('active', tab==='month');
  document.getElementById('wlbTabQuarter').classList.toggle('active', tab==='quarter');
  document.getElementById('wlbTabYear').classList.toggle('active', tab==='year');
  document.getElementById('wlb-month').style.display   = tab==='month'   ? 'block' : 'none';
  document.getElementById('wlb-quarter').style.display = (tab==='quarter'||tab==='year') ? 'block' : 'none';
  renderWlb();
  scheduleChartResize();
}

// Đọc file Off day: mỗi dòng = 1 ngày nghỉ của 1 NV. Cột: Staff Code, Tên, Phòng ban, Ngày nghỉ (dd/mm/yyyy)
async function handleOffDayFile(inp) {
  const files = Array.from(inp.files || []);
  if (!files.length) return;
  let totalCnt = 0; const allMonths = new Set();

  for (const file of files) {
    const bin = await new Promise((res,rej) => {
      const r = new FileReader(); r.onload = e=>res(e.target.result); r.onerror=rej; r.readAsBinaryString(file);
    });
    try {
      const wb = XLSX.read(bin, {type:'binary'});
      // Tìm sheet Off-Day nếu có nhiều sheet
      let sheetName = wb.SheetNames[0];
      for (const sn of wb.SheetNames) {
        if (/off.?day|ngay.?nghi/i.test(sn)) { sheetName = sn; break; }
      }
      const ws = wb.Sheets[sheetName];
      // Đọc 2 bản: raw:true để lấy SỐ chính xác cho dữ liệu ngày nghỉ,
      // raw:false để lấy CHỮ đã định dạng cho dòng tiêu đề — vì nếu ô "Jan/Feb..." trong
      // Excel được nhập dưới dạng ngày tháng (date) thay vì chữ thường, đọc raw:true sẽ
      // trả về số serial ngày (vd 46023) chứ không phải "Jan", khiến không dò được cột tháng.
      const aoa = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:null});
      const aoaText = XLSX.utils.sheet_to_json(ws, {header:1, raw:false, defval:null});

      // ── Bước 1: Lấy năm từ tiêu đề file (vd "LIST OF STAFF UNDER MONITORING 2026") ──
      let year = new Date().getFullYear();
      for (let r = 0; r < Math.min(5, aoaText.length); r++) {
        for (const cell of (aoaText[r]||[])) {
          const m = String(cell||'').match(/20\d{2}/);
          if (m) { year = parseInt(m[0]); break; }
        }
      }

      // ── Bước 2: Tìm header row có tên tháng (Jan, Feb, Mar...) — dò trên bản TEXT đã format ──
      const MONTH_SHORT = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
      let headerRowIdx = -1;
      let monthCols = {};   // colIdx → month number (1–12)
      let codeCol = -1, nameCol = -1, deptCol = -1;

      for (let r = 0; r < Math.min(12, aoaText.length); r++) {
        const row = aoaText[r] || [];
        const monthHits = row.filter(c => MONTH_SHORT.includes(String(c||'').trim().toLowerCase().slice(0,3))).length;
        if (monthHits >= 3) {
          headerRowIdx = r;
          row.forEach((cell, ci) => {
            const s = String(cell||'').trim().toLowerCase();
            const mIdx = MONTH_SHORT.indexOf(s.slice(0,3));
            if (mIdx >= 0) monthCols[ci] = mIdx + 1;
            if (/staff.{0,2}code|mã.{0,2}nv|msnv/i.test(s)) codeCol = ci;
            if (/staff.{0,2}name|họ.{0,2}tên|ho.{0,2}ten/i.test(s)) nameCol = ci;
            if (/dept|phòng|phong/i.test(s)) deptCol = ci;
          });
          // Fallback: tìm cột Staff Code theo pattern S\d+ trong dòng đầu data (dùng bản text)
          if (codeCol < 0 && aoaText[r+1]) {
            aoaText[r+1].forEach((cell, ci) => {
              if (/^S\d{4,6}$/i.test(String(cell||'').trim())) codeCol = ci;
            });
          }
          // Fallback name: cột liền sau Staff Code
          if (nameCol < 0 && codeCol >= 0) nameCol = codeCol + 1;
          break;
        }
      }

      if (headerRowIdx < 0 || Object.keys(monthCols).length === 0) {
        // Thử format cũ (1 dòng = 1 ngày nghỉ)
        const rows = XLSX.utils.sheet_to_json(ws, {defval:''});
        let cnt = 0; const months = new Set();
        rows.forEach(row => {
          const vals = Object.values(row);
          const name = String(row['Họ tên']||row['Ho ten']||row['Name']||vals[1]||'').trim();
          const dept = String(row['Phòng ban']||row['Phong ban']||row['Department']||vals[2]||'Chưa phân loại').trim();
          const code = String(row['Staff Code']||row['Mã NV']||row['MSNV']||vals[0]||'').trim();
          const dateRaw = row['Ngày nghỉ']||row['Ngay nghi']||row['Off Date']||row['Date']||vals[3]||'';
          if (!name || !dateRaw) return;
          const d = parseDDMMYYYY(String(dateRaw).trim());
          if (!d) return;
          const mk = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
          if (!OFF_DB[mk]) OFF_DB[mk] = { employees:{}, names:[], depts:{} };
          if (!OFF_DB[mk].employees[name]) { OFF_DB[mk].employees[name] = {offTotal:0, dept, code}; OFF_DB[mk].names.push(name); }
          OFF_DB[mk].employees[name].offTotal++;
          if (!OFF_DB[mk].depts[dept]) OFF_DB[mk].depts[dept] = [];
          if (!OFF_DB[mk].depts[dept].includes(name)) OFF_DB[mk].depts[dept].push(name);
          cnt++; months.add(mk);
        });
        totalCnt += cnt; months.forEach(m => allMonths.add(m));
        continue;
      }

      // ── Bước 3: Đọc từng dòng nhân viên ──
      let cnt = 0; const months = new Set();
      for (let r = headerRowIdx + 1; r < aoa.length; r++) {
        const rowText = aoaText[r] || [];
        const row = aoa[r] || [];
        const code = codeCol >= 0 ? String(rowText[codeCol]||'').trim() : '';
        const name = nameCol >= 0 ? String(rowText[nameCol]||'').trim() : '';
        if (!name && !code) continue;
        const staffName = name || code;
        const staffCode = code;

        // Tra phòng ban từ DB OT (vì file Off Day thường không có cột phòng ban)
        let dept = deptCol >= 0 ? String(rowText[deptCol]||'').trim() : '';
        if (!dept || dept === '__unknown__') {
          // Tìm trong DB theo staff code hoặc tên
          for (const mk of Object.keys(DB)) {
            const dbEmp = DB[mk].employees[staffName];
            if (dbEmp) { dept = dbEmp.dept || dept; break; }
            if (staffCode) {
              const byCode = DB[mk].names.find(n => DB[mk].employees[n]?.staffCode === staffCode);
              if (byCode) { dept = DB[mk].employees[byCode].dept || dept; break; }
            }
          }
        }
        if (!dept) dept = 'Chưa phân loại';

        // Đọc số ngày nghỉ cho từng tháng
        for (const [colIdxStr, monthNum] of Object.entries(monthCols)) {
          const colIdx = parseInt(colIdxStr);
          const rawVal = row[colIdx];
          if (rawVal === null || rawVal === undefined || rawVal === '') continue;
          const offDays = parseFloat(String(rawVal).replace(/[^\d.]/g,''));
          if (isNaN(offDays) || offDays <= 0) continue;

          const mk = `${year}-${String(monthNum).padStart(2,'0')}`;
          if (!OFF_DB[mk]) OFF_DB[mk] = { employees:{}, names:[], depts:{} };
          if (!OFF_DB[mk].employees[staffName]) {
            OFF_DB[mk].employees[staffName] = { offTotal:0, dept, code:staffCode };
            OFF_DB[mk].names.push(staffName);
          }
          OFF_DB[mk].employees[staffName].offTotal = (OFF_DB[mk].employees[staffName].offTotal||0) + offDays;
          if (dept && dept !== 'Chưa phân loại') {
            if (!OFF_DB[mk].depts[dept]) OFF_DB[mk].depts[dept] = [];
            if (!OFF_DB[mk].depts[dept].includes(staffName)) OFF_DB[mk].depts[dept].push(staffName);
          }
          cnt++; months.add(mk);
        }
      }
      totalCnt += cnt; months.forEach(m => allMonths.add(m));
    } catch(e) { console.error('Off day parse error:', e); toast('Lỗi đọc file: ' + e.message); }
  }

  inp.value = '';
  saveOffDB();
  const mArr = [...allMonths].sort();
  const logEl = document.getElementById('offDayLog');
  if (logEl) logEl.textContent = totalCnt
    ? `✅ Đã đọc ${totalCnt} bản ghi · ${mArr.length} tháng: ${mArr.map(fmtMK).join(', ')}`
    : '❌ Không đọc được — kiểm tra file có sheet "Off-Day List" và cột tháng (Jan, Feb...).';
  renderWlbSummary();
  renderWlb();
  toast(totalCnt ? `Upload Off Day thành công! (${mArr.length} tháng)` : 'Lỗi đọc file Off Day');
  if (totalCnt) offerPublish(`Off Day (${mArr.length} tháng)`, false);
}

// ============================================================
//  WLB — NGUỒN DỮ LIỆU RIÊNG TỪ FILE EXCEL "OT List" + "Off-Day List"
// ============================================================
// QUAN TRỌNG: WLB tính từ CHÍNH file Excel công ty cung cấp (2 sheet: "OT List" và "Off-Day
// List"), theo ĐÚNG THÁNG DƯƠNG LỊCH (Jan, Feb, Mar...) cho CẢ 2 chỉ số OT và Off Day —
// KHÔNG dùng chu kỳ lương 16→15 như OT theo dõi ở các trang khác, và KHÔNG suy ra OT từ dữ liệu
// chấm công hàng ngày. Lý do: nếu OT lấy từ chu kỳ 16-15 (DB) còn Off Day lấy theo tháng dương
// lịch (OFF_DB cũ), 2 số liệu bị LỆCH NGÀY so với nhau, khiến tỷ lệ WLB tính sai. Dùng cùng 1
// file Excel cho cả OT lẫn Off Day đảm bảo 2 số liệu luôn khớp đúng cùng 1 khoảng thời gian.
// ============================================================
//  QUẢN LÝ DỰ ÁN (PROJECTS) — gán nhân viên vào dự án theo địa điểm chấm công
// ============================================================
// Dữ liệu khởi tạo (seed) đọc từ file chấm công chi tiết ("Địa điểm" mỗi ngày) do công ty cung
// cấp — với mỗi NV, chọn dự án được chấm công NHIỀU NHẤT làm dự án chính. Các dự án thuộc
// Murata Đà Nẵng / Mabuchi được gộp chung thành "HCM-CS3" theo đúng yêu cầu công ty.
// Sau khi seed lần đầu, người dùng có thể tự thêm/xoá/đổi tên dự án và di chuyển NV — mọi thay
// đổi được lưu vào localStorage, KHÔNG bị ghi đè lại bởi seed ở những lần mở app sau.
const PROJECTS_SEED = {
  "HCM-EC": {
    "HCM AEON MT": ["S22214","S22639","S21834","S21309","S22035","S20708","S22614","S22235"],
    "HCM CS1": ["S22632","S22529","S21802","S21636","S22610","S22010"],
    "HCM DHG": ["S21910","S22630"],
    "HCM HOUSE FOODS": ["S22625","S20504","S22013"],
    "HCM LOTTE": ["S22629","S22250","S21711","S20502"],
    "HCM MURATA BH": ["JES22402","S22212","S22408","S21304","S22204","S21825","S21202","S21101","S22040","S22623","S22518","S22514","S21714","S22240","S22615","S22507","S21705","S22509","S22612","S22230","S22019","S22229","S22417","S22012","S22220"],
    "HCM NESTLE": ["S22219","S22412","S21317","S21908","S22207","S21833","S22252","S22519","S22249","S21701","S22416"],
    "HCM NIPRO": ["S22407","H21214","S20503"],
    "HCM OFFICE 1": ["S22029"],
    "HCM OLP_SMZ": ["S22633","S21832","S22041","S22621","S22224"],
    "HCM POCARI": ["S21917","S22402","S22401","S22203","S22523","S21819","S21811","S22243","S20604","S22023","S22415"],
    "HCM RED DRAGON": ["S22641","S22602","S22635","S22531","S22631","S21823","S21115","S22042","S22520","S21012","S21754","S22517","S20813","S22618","S22516","S21718","S22510","S22239","S21707","S22025","S22506","S20003","S22608","S22222"],
    "HCM ROKKO": ["S22640","S22638","S21737","S22223","S22003"],
    "HCM SHARP": ["S21922","S22026","S21702"],
    "HCM SMC": ["S21607","S21310","S22107","S22522","S21731","S22617","S22616","S22016","S22609","S20101"],
    "HCM TAKIGAWA": ["S21622","S22530","S22304","S21635"],
    "HCM VSAP DN": ["S22209","S22208","S22627","S22251","S22015","S20809","S22611","S22606"],
    "HCM-CS3": ["S22605","S21615","S22532","S22528","H22335","S22527","S22201","H22313","S22305","S21106","S22624","S22244","S22515","S22024","S22613","S21704","S20411","S21642"],
    "HN AEON HUE": ["H22340"],
    "Japan": ["S22031"],
    "Thai Lan": ["S22233","S22018"],
  },
  "S-ED": {}
};

const PROJECTS_DB_KEY = 'ot_manager_projects_db_v1';
let PROJECTS_DB = null; // groups -> project name -> {employees:[staffCode..], pm, plan, reason, approvedBy, note}

function loadProjectsDB() {
  loadProjMoves(); loadHcPlan();
  try {
    const raw = localStorage.getItem(PROJECTS_DB_KEY);
    if (raw) { PROJECTS_DB = JSON.parse(raw); return; }
  } catch(e) {}
  // Chưa có dữ liệu lưu trước đó — khởi tạo từ seed (chỉ chạy đúng 1 lần duy nhất)
  PROJECTS_DB = {};
  if (window.SITE_HN) return;   // Hà Nội: không dùng dữ liệu dự án mẫu của HCM
  Object.keys(PROJECTS_SEED).forEach(group => {
    PROJECTS_DB[group] = {};
    Object.entries(PROJECTS_SEED[group]).forEach(([proj, codes]) => {
      PROJECTS_DB[group][proj] = { employees: [...codes], pm:'', plan:'', reason:'', approvedBy:'', note:'' };
    });
  });
  saveProjectsDB();
}
function saveProjectsDB() { try { localStorage.setItem(PROJECTS_DB_KEY, JSON.stringify(PROJECTS_DB)); } catch(e) {} cloudTouch(); try { if (typeof rosterSyncPlan === 'function') rosterSyncPlan(); } catch(e) {} }

function projectGroups() { return Object.keys(PROJECTS_DB || {}); }
function projectsInGroup(group) { return Object.keys((PROJECTS_DB && PROJECTS_DB[group]) || {}).filter(n => n.indexOf('__PM_') !== 0); }   // '__PM_<mã>' = Lý do/Kế hoạch theo PM (Action Plan), không phải dự án
// ── Gán NV vào dự án THEO THÁNG HIỆU LỰC (v2026.61) ──
// PROJECTS_DB[g][p].employees = vị trí MỚI NHẤT của NV (đã gồm các lần chuyển sắp có hiệu lực).
// PROJ_MOVES lưu lịch sử chuyển: { staffCode: { "2026-11": {key:"HCM-EC::HCM X", prev:"HCM-EC::HCM Y", at:ts} } }
// Chuyển NV trong chu kỳ đang chạy (VD 12/10, chu kỳ 16/09→15/10 = "2026-10") chỉ có hiệu lực
// từ CHU KỲ SAU ("2026-11", tức 16/10) → số liệu các tháng đã qua giữ nguyên dự án cũ.
const UNASSIGNED_PROJ = 'Chưa gán dự án';
// Tên hiển thị rút gọn của dự án (bỏ tiền tố HCM). MEGA = RED DRAGON (E và M) → hiện kèm ghi chú.
function projShort(name) {
  const n = String(name || '').replace(/^HCM[\s-]+/i, '');
  return /^RED[\s-]*DRAGON$/i.test(n.trim()) ? 'RED DRAGON (MEGA) E+M' : n;
}
// Các phòng ban khác có thể là đích khi chuyển NV ra khỏi dự án HCM-EC
const DEPT_TARGETS = ['S-EC','S-AD','S-ED','S-QC','S-PU','S-PD','S-AZ'];   // S-EC = NV EC làm tại văn phòng (không tính WLB)
function deptEntryKey(d) { return d === 'S-ED' ? '__SED_ALL__' : '__DEPT_ALL__'; }
function ensureDeptEntries() {
  if (!PROJECTS_DB) return;
  DEPT_TARGETS.forEach(d => {
    if (!PROJECTS_DB[d]) PROJECTS_DB[d] = {};
    const k = deptEntryKey(d);
    if (!PROJECTS_DB[d][k]) PROJECTS_DB[d][k] = { employees: [], plans: {} };
  });
}
// Tên hiển thị của 1 key "group::proj"
function labelOfProjKey(key) {
  if (!key) return 'chưa gán';
  const i = key.indexOf('::'); const g = key.slice(0, i), pr = key.slice(i + 2);
  return pr.startsWith('__') ? `phòng ban ${g}` : pr;
}
// ── Manpower: số người THEO KẾ HOẠCH của từng dự án — HC_PLAN['group::proj'][mk] = {n, at}. Giá trị áp dụng
// từ tháng mk trở đi (cho tới khi có mốc mới). Đồng bộ lên Sheet (key hcPlan), ghép theo `at` mới hơn.
const HC_PLAN_KEY = 'ot_manager_hc_plan_v1';
let HC_PLAN = {};
function loadHcPlan() { try { const r = localStorage.getItem(HC_PLAN_KEY); if (r) HC_PLAN = JSON.parse(r) || {}; } catch(e) {} }
function saveHcPlan() { try { localStorage.setItem(HC_PLAN_KEY, JSON.stringify(HC_PLAN)); } catch(e) {} cloudTouch(); }
function mergeHcPlan(local, sheet) {
  const out = JSON.parse(JSON.stringify(local || {}));
  Object.keys(sheet || {}).forEach(k => Object.keys(sheet[k] || {}).forEach(mk => {
    const a = (out[k] || {})[mk], b = sheet[k][mk];
    if (!a || (b.at || 0) > (a.at || 0)) { (out[k] = out[k] || {})[mk] = b; }
  }));
  return out;
}
// ── Khoá module Manpower: true = chỉ Admin thấy. Muốn mở cho mọi người → đổi thành false (1 dòng duy nhất).
const MANPOWER_ADMIN_ONLY = false;
function canSeeManpower() { return !MANPOWER_ADMIN_ONLY || isAdmin(); }
const PROJ_MOVES_KEY = 'ot_manager_proj_moves_v1';
let PROJ_MOVES = {};
function loadProjMoves() { try { const r = localStorage.getItem(PROJ_MOVES_KEY); if (r) PROJ_MOVES = JSON.parse(r) || {}; } catch(e) {} migrateUnassignedMoves(); }
// Các lần gán từ "Chưa gán dự án" đã lưu trước đây với hiệu lực chu kỳ sau → đổi thành hiệu lực ngay chu kỳ hiện tại
function migrateUnassignedMoves() {
  const cur = companyMonthInfo(new Date()).monthKey, unKey = 'HCM-EC::' + UNASSIGNED_PROJ; let ch = false;
  Object.keys(PROJ_MOVES).forEach(code => {
    const mv = PROJ_MOVES[code];
    Object.keys(mv).forEach(mk => {
      const e = mv[mk];
      if (mk > cur && e.prev === unKey && !mv[cur]) { mv[cur] = { ...e, at: Date.now() }; delete mv[mk]; ch = true; }
    });
  });
  if (ch) saveProjMoves();
}
function saveProjMoves() { try { localStorage.setItem(PROJ_MOVES_KEY, JSON.stringify(PROJ_MOVES)); } catch(e) {} cloudTouch(); try { if (typeof rosterSyncPlan === 'function') rosterSyncPlan(); } catch(e) {} }
function nextCycleMk(d) {
  const cur = companyMonthInfo(d || new Date()).monthKey;
  let [y, m] = cur.split('-').map(Number);
  m++; if (m > 12) { m = 1; y++; }
  return `${y}-${String(m).padStart(2,'0')}`;
}
// Ngày bắt đầu chu kỳ của 1 key: "2026-11" → "16/10/2026"
function cycleStartLabel(mk) {
  let [y, m] = mk.split('-').map(Number);
  m--; if (m < 1) { m = 12; y--; }
  return `16/${String(m).padStart(2,'0')}/${y}`;
}
// Xoá NV nghỉ việc khỏi mọi dự án — có hiệu lực từ chu kỳ hiện tại; các tháng trước giữ nguyên
function deleteEmployeeFromProjects(code) { return moveEmployeeToProject(code, null, null, { immediate: true, del: true }); }
function currentProjectMap() {
  const map = {};
  Object.keys(PROJECTS_DB || {}).forEach(g => Object.keys(PROJECTS_DB[g] || {}).forEach(pr => {
    ((PROJECTS_DB[g][pr] || {}).employees || []).forEach(c => { map[c] = g + '::' + pr; });
  }));
  return map;
}
function projKeyForEmp(code, mk, curMap) {
  const mv = PROJ_MOVES[code];
  if (mv && mk) {
    const ks = Object.keys(mv).sort();
    if (ks.length) {
      let hit = null;
      for (const k of ks) if (k <= mk) hit = mv[k];
      return hit ? (hit.key || null) : (mv[ks[0]].prev || null);
    }
  }
  return (curMap || currentProjectMap())[code] || null;
}

// ── CHUYỂN DỰ ÁN GIỮA KỲ (v2026.75): mỗi lần chuyển có thể kèm NGÀY chuyển (PROJ_MOVES[code][mk].date, ISO).
// OT luỹ kế của kỳ được TÁCH theo ngày chuyển: dự án cũ nhận phần OT luỹ kế đến hết ngày trước ngày chuyển,
// dự án mới nhận phần còn lại → tổng các dự án = tổng OT cả kỳ của NV (không mất, không tính đôi).
// Lần chuyển KHÔNG có `date` = hiệu lực từ đầu chu kỳ (như cũ).
function moveEffIso(k, e) { return (e && e.date) || isoDate(cycleStartOf(k)); }
function projKeyAtDate(code, iso, curMap) {
  const mv = PROJ_MOVES[code];
  if (mv) {
    const ents = Object.keys(mv).map(k => ({ d: moveEffIso(k, mv[k]), e: mv[k] })).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    if (ents.length) { let hit = null; for (const x of ents) if (x.d <= iso) hit = x.e; return hit ? (hit.key || null) : (ents[0].e.prev || null); }
  }
  return (curMap || currentProjectMap())[code] || null;
}
const hasDatedMoveInCycle = (code, mk) => !!(PROJ_MOVES[code] && PROJ_MOVES[code][mk] && PROJ_MOVES[code][mk].date);
function dayDiff(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
function addDaysIso(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
// Các đoạn [from,to] (ISO) trong kỳ mk tới ngày endIso, mỗi đoạn 1 dự án
function projSegments(code, mk, endIso, curMap) {
  const start = isoDate(cycleStartOf(mk));
  const mv = PROJ_MOVES[code] || {};
  const cuts = Object.keys(mv).map(k => mv[k].date).filter(d => d && d > start && d <= endIso).sort();
  const pts = [start, ...cuts], segs = [];
  pts.forEach((from, i) => segs.push({ key: projKeyAtDate(code, from, curMap), from, to: i + 1 < pts.length ? addDaysIso(pts[i + 1], -1) : endIso }));
  return segs;
}
// Tìm dữ liệu chấm công của NV (theo staff code) trong kỳ mk
function empRecByCode(mk, code) {
  const m = DB[mk]; if (!m) return null;
  for (const n of m.names) { const e = m.employees[n]; if (e && e.staffCode === code) return e; }
  return null;
}
const cumOtTo = (e, startIso, toIso) => otSumRange(e, startIso, toIso);
// Ngày cuối của kỳ đang xét (hết tuần đang xem / hết kỳ)
function periodEndIso(mk, periodIdx) {
  const per = buildPeriods(mk);
  if (!per.length) return isoDate(cycleEndOf(mk));
  const i = (periodIdx === null || periodIdx === undefined || periodIdx < 0 || periodIdx >= per.length) ? per.length - 1 : periodIdx;
  return isoDate(per[i].end);
}
// Danh sách NV của dự án trong kỳ + tỷ lệ OT (frac) và tỷ lệ ngày (fte) thuộc dự án đó.
// Không chuyển giữa kỳ → frac = fte = 1 (như cũ).
function projectEmployeesWithShare(group, proj, mk, endIso) {
  const key = group + '::' + proj, cur = currentProjectMap();
  const codes = new Set(Object.keys(cur)); Object.keys(PROJ_MOVES).forEach(c => codes.add(c));
  const out = [];
  codes.forEach(code => {
    if (!hasDatedMoveInCycle(code, mk)) { if (projKeyForEmp(code, mk, cur) === key) out.push({ code, frac: 1, fte: 1 }); return; }
    const start = isoDate(cycleStartOf(mk)), end = endIso || isoDate(cycleEndOf(mk));
    const segs = projSegments(code, mk, end, cur), e = empRecByCode(mk, code), total = dayDiff(start, end) + 1;
    const total_ot = e ? cumOtTo(e, start, end) : 0;
    let ot = 0, days = 0;
    segs.forEach(sg => {
      if (sg.key !== key) return;
      days += dayDiff(sg.from, sg.to) + 1;
      if (e) ot += cumOtTo(e, start, sg.to) - (sg.from > start ? cumOtTo(e, start, addDaysIso(sg.from, -1)) : 0);
    });
    if (!days) return;
    const fte = total > 0 ? days / total : 0;
    out.push({ code, fte, frac: total_ot > 0 ? Math.max(0, ot) / total_ot : fte });
  });
  return out;
}
// Chuỗi hiển thị "Dự án B → C (02/10)" cho NV có chuyển giữa kỳ
function midCycleMoveText(code, mk) {
  if (!mk || !hasDatedMoveInCycle(code, mk)) return '';
  const e = PROJ_MOVES[code][mk], lbl = k => k ? (k.split('::').slice(1).join('::') || k).replace(/^HCM\s+/i, '').replace(/^__.*$/, 'phòng khác') : 'chưa gán';
  const d = e.date.split('-');
  return `${lbl(e.prev)} → ${lbl(e.key)} (${d[2]}/${d[1]})`;
}

function findEmployeeProject(staffCode, mk) {
  const key = projKeyForEmp(staffCode, mk);
  if (!key) return null;
  const i = key.indexOf('::');
  const group = key.slice(0, i), proj = key.slice(i + 2);
  return (PROJECTS_DB[group] && PROJECTS_DB[group][proj]) ? { group, proj } : null;
}
// Danh sách NV của 1 dự án TẠI 1 THÁNG (mk=null → vị trí mới nhất)
function projectEmployeesForMonth(group, proj, mk) {
  const key = group + '::' + proj;
  const cur = currentProjectMap();
  const codes = new Set(Object.keys(cur));
  Object.keys(PROJ_MOVES).forEach(c => codes.add(c));
  return [...codes].filter(c => projKeyForEmp(c, mk, cur) === key);
}
// ── Nhân sự theo dự án: ĐANG HIỆU LỰC ở tháng mk + SẮP VÀO / SẮP CHUYỂN ĐI (đã lưu nhưng chưa tới ngày hiệu lực).
// Dùng chung cho Action Plan, Danh mục, Nhân lực để mọi nơi hiện CÙNG một con số.
function projStaffSplit(group, proj, mk) {
  const key = group + '::' + proj, cur = currentProjectMap();
  const act = projectEmployeesForMonth(group, proj, mk), aset = new Set(act);
  const incoming = Object.keys(cur).filter(c => cur[c] === key && !aset.has(c));
  const outgoing = act.filter(c => cur[c] !== key);
  return { act, incoming, outgoing };
}
// NV có lần chuyển chưa tới hiệu lực (so với tháng mk): { from, to, date } hoặc null
function empPendingMove(code, mk) {
  const at = projKeyForEmp(code, mk), nx = currentProjectMap()[code] || null;
  if (at === nx) return null;
  return { from: at, to: nx, date: (typeof incomingMoveDate === 'function' ? incomingMoveDate(code) : '') };
}
// Vẽ lại MỌI nơi đang dùng nhân sự theo dự án (Action Plan, Danh mục, Nhân lực, PU, Tiến độ, Tổng quan)
function refreshStaffViews() {
  const vis = id => { const e = document.getElementById(id); return e && e.classList.contains('show'); };
  try { if (vis('pg-action')) renderActionPlan(); } catch (e) { console.warn(e); }
  try { if (vis('pg-catalog') && typeof renderCatalog === 'function') renderCatalog(); } catch (e) { console.warn(e); }
  try { if (vis('pg-manpower') && typeof renderManpower === 'function') renderManpower(); } catch (e) { console.warn(e); }
  try { if (typeof renderRoster === 'function' && document.getElementById('rosterBody') && document.getElementById('rosterBody').children.length) renderRoster(); } catch (e) { console.warn(e); }
  try { if (typeof pmRefreshOthers === 'function') pmRefreshOthers(); } catch (e) { console.warn(e); }
}
// ── TỰ SỬA LỆCH: "vị trí mới nhất" (PROJECTS_DB — Danh mục / Nhân viên) khác lịch sử chuyển (PROJ_MOVES — Action Plan).
// Khi lệch, Danh mục báo NV đã chuyển nhưng Action Plan vẫn đếm ở dự án cũ, và bấm chuyển lại thì báo "Không có thay đổi".
// Lấy PROJECTS_DB làm chuẩn (đó là nơi NV vừa được chuyển tới) và ghi 1 lần chuyển có hiệu lực từ ĐẦU CHU KỲ HIỆN TẠI;
// các tháng trước giữ nguyên.
function reconcileProjMoves() {
  if (!PROJECTS_DB || !PROJ_MOVES) return 0;
  const cur = currentProjectMap(), eff = companyMonthInfo(new Date()).monthKey; let n = 0;
  Object.keys(PROJ_MOVES).forEach(code => {
    const k = cur[code]; if (!k) return;
    const mv = PROJ_MOVES[code], ks = Object.keys(mv).sort(); if (!ks.length) return;
    const fin = mv[ks[ks.length - 1]].key || null; if (fin === k) return;
    const exist = mv[eff], prev = exist ? exist.prev : projKeyForEmp(code, eff, cur);
    ks.filter(x => x > eff).forEach(x => delete mv[x]);          // lần chuyển "sắp tới" cũ không còn đúng
    mv[eff] = { key: k, prev: prev === k ? null : prev, at: Date.now(), healed: true };
    n++;
  });
  if (n) { saveProjMoves(); apUnsynced = true; }
  return n;
}
// Lần chuyển SẮP có hiệu lực (sau tháng đang xem) của 1 NV, nếu có
function pendingMoveOf(code, mk) {
  const mv = PROJ_MOVES[code]; if (!mv || !mk) return null;
  const ks = Object.keys(mv).sort().filter(k => k > mk);
  return ks.length ? { mk: ks[0], key: mv[ks[0]].key } : null;
}
// NV thuộc HCM-EC (theo dữ liệu OT) mà chưa ở dự án nào → tự gom vào "Chưa gán dự án", chờ PM chuyển đúng.
function autoAssignUnassigned() {
  if (!PROJECTS_DB || !DB) return false;
  try { mergeAliasProjects(); } catch (e) { console.warn(e); }
  if (!PROJECTS_DB['HCM-EC']) PROJECTS_DB['HCM-EC'] = {};
  const cur = currentProjectMap();
  const add = [];
  Object.keys(DB).forEach(mk => {
    const m = DB[mk]; if (!m || !m.employees) return;
    (m.names || []).forEach(n => {
      const e = m.employees[n];
      if (!e || !e.staffCode || e.dept !== 'HCM-EC') return;
      if (cur[e.staffCode] || PROJ_MOVES[e.staffCode]) return;
      cur[e.staffCode] = 'x'; add.push(e.staffCode);
    });
  });
  if (!add.length) return false;
  if (!PROJECTS_DB['HCM-EC'][UNASSIGNED_PROJ]) PROJECTS_DB['HCM-EC'][UNASSIGNED_PROJ] = { employees: [], plans: {} };
  PROJECTS_DB['HCM-EC'][UNASSIGNED_PROJ].employees.push(...add);
  delete PROJECTS_TOMBSTONES['HCM-EC::' + UNASSIGNED_PROJ];
  saveProjectsDB();
  return true;
}
function mergeProjMoves(local, sheet) {
  const out = {};
  [sheet || {}, local || {}].forEach(src => Object.keys(src).forEach(code => {
    Object.keys(src[code] || {}).forEach(mk => {
      if (!out[code]) out[code] = {};
      const a = out[code][mk], b = src[code][mk];
      if (!a || (b.at || 0) >= (a.at || 0)) out[code][mk] = b;
    });
  }));
  return out;
}
// ── Tombstone: đánh dấu dự án đã bị XOÁ hoặc ĐỔI TÊN (khỏi tên cũ) ──
// Đây là gốc rễ để sửa lỗi "xoá/đổi tên dự án không có tác dụng sau khi đồng bộ": nếu chỉ đơn
// giản GHÉP (hợp) danh sách dự án giữa local và Sheet, hệ thống KHÔNG THỂ phân biệt "dự án này
// chưa từng được tạo" với "dự án này VỪA bị xoá/đổi tên" — cả 2 trường hợp đều biểu hiện là "không
// có trong local nhưng có trên Sheet", nên phép hợp luôn "hồi sinh" nhầm dự án đã xoá. Ghi lại các
// key đã xoá vào đây, và LOẠI TRỪ chúng khi ghép — đồng thời đồng bộ danh sách này lên Sheet.
const PROJECTS_TOMBSTONE_KEY = 'ot_manager_projects_tombstone_v1';
let PROJECTS_TOMBSTONES = {}; // { "group::projectName": timestamp }
function loadProjectsTombstones() { try { const raw = localStorage.getItem(PROJECTS_TOMBSTONE_KEY); if (raw) PROJECTS_TOMBSTONES = JSON.parse(raw); } catch(e) {} }
function saveProjectsTombstones() { try { localStorage.setItem(PROJECTS_TOMBSTONE_KEY, JSON.stringify(PROJECTS_TOMBSTONES)); } catch(e) {} }
function addTombstone(group, name) {
  PROJECTS_TOMBSTONES[group+'::'+name] = Date.now();
  saveProjectsTombstones();
}

// MEGA = RED DRAGON (E và M): 2 tên này là MỘT dự án — không cho tạo/đổi tên thành tên tương đương dự án đã có,
// và tự gộp nếu đã tồn tại cả hai.
const projAliasNorm = n => String(n || '').toUpperCase().replace(/^HCM[\s-]+/, '').replace(/[^A-Z0-9]/g, '').replace(/^(MEGA|REDDARGON)/, 'REDDRAGON');
function projAliasExists(group, name, except) {
  const k = projAliasNorm(name);
  return Object.keys(PROJECTS_DB[group] || {}).some(p => p !== except && !p.startsWith('__') && projAliasNorm(p) === k);
}
function mergeAliasProjects() {
  if (!PROJECTS_DB) return false;
  let changed = false;
  Object.keys(PROJECTS_DB).forEach(group => {
    const g = PROJECTS_DB[group], by = {};
    Object.keys(g).filter(p => !p.startsWith('__') && p !== UNASSIGNED_PROJ).forEach(p => { (by[projAliasNorm(p)] = by[projAliasNorm(p)] || []).push(p); });
    Object.values(by).filter(l => l.length > 1).forEach(list => {
      list.sort((a, b) => ((g[b].employees || []).length - (g[a].employees || []).length) || a.length - b.length);
      const keep = list[0], kk = group + '::' + keep;
      list.slice(1).forEach(dup => {
        const d = g[dup], dk = group + '::' + dup, K = g[keep];
        K.employees = [...new Set([...(K.employees || []), ...(d.employees || [])])];
        K.plans = K.plans || {};
        Object.keys(d.plans || {}).forEach(m => { if (!K.plans[m] || !(K.plans[m].reason || K.plans[m].plan || K.plans[m].note)) K.plans[m] = d.plans[m]; });
        Object.values(PROJ_MOVES).forEach(mv => Object.values(mv).forEach(e => { if (e.key === dk) e.key = kk; if (e.prev === dk) e.prev = kk; }));
        try { if (typeof pmOnProjectRename === 'function') pmOnProjectRename(group, dup, keep); } catch (e) {}
        delete g[dup]; addTombstone(group, dup); changed = true;
      });
    });
  });
  if (changed) { saveProjMoves(); saveProjectsDB(); }
  return changed;
}
function addProject(group, name) {
  if (!PROJECTS_DB[group]) PROJECTS_DB[group] = {};
  if (!name || PROJECTS_DB[group][name] || projAliasExists(group, name)) return false;
  PROJECTS_DB[group][name] = { employees:[], plans:{} };
  // Nếu trước đây từng xoá dự án CÙNG TÊN rồi tạo lại — bỏ đánh dấu tombstone, vì giờ NGƯỜI DÙNG
  // đang chủ động muốn dự án này tồn tại trở lại (không phải Sheet cũ hồi sinh nhầm).
  delete PROJECTS_TOMBSTONES[group+'::'+name];
  saveProjectsTombstones();
  saveProjectsDB();
  return true;
}
function renameProject(group, oldName, newName) {
  if (!PROJECTS_DB[group] || !PROJECTS_DB[group][oldName] || !newName || PROJECTS_DB[group][newName] || projAliasExists(group, newName, oldName)) return false;
  PROJECTS_DB[group][newName] = PROJECTS_DB[group][oldName];
  delete PROJECTS_DB[group][oldName];
  { const ok = group + '::' + oldName, nk = group + '::' + newName;
    Object.values(PROJ_MOVES).forEach(mv => Object.values(mv).forEach(e => { if (e.key === ok) e.key = nk; if (e.prev === ok) e.prev = nk; }));
    saveProjMoves(); }
  try { if (typeof pmOnProjectRename === 'function') pmOnProjectRename(group, oldName, newName); } catch (e) {}
  addTombstone(group, oldName); // tên cũ coi như "đã xoá" — tránh Sheet hồi sinh lại tên cũ
  saveProjectsDB();
  return true;
}
// Ghép (merge) PROJECTS_DB giữa bản LOCAL (máy đang bấm) và bản trên SHEET — dùng khi Admin upload
// OT/WLB mới rồi Lưu (syncSave ghi đè toàn bộ): nếu chỉ lấy PROJECTS_DB local, sẽ dễ XOÁ MẤT Action
// Plan mà User khác đã lưu riêng (qua syncSaveActionPlanOnly) mà máy Admin chưa kịp Update data.
// Quy tắc ghép: hợp (union) toàn bộ dự án ở cả 2 bên; với dự án trùng — hợp danh sách NV, còn các ô
// text (PM/Kế hoạch/Lý do/Duyệt/Ghi chú) ưu tiên bên nào ĐANG có nội dung, nếu cả 2 khác nhau đều có
// nội dung thì ưu tiên bản trên SHEET (đại diện cho đóng góp của người khác, tránh đè mất).
// ── Action Plan theo TỪNG THÁNG ──────────────────────────────────────────
// PM/Kế hoạch/Lý do/Duyệt/Ghi chú giờ lưu RIÊNG cho mỗi tháng (project.plans[mk]), KHÔNG còn là
// 1 giá trị chung xuyên suốt — đúng yêu cầu "qua tháng mới thì tạo lại mới, tháng cũ vẫn lưu để
// truy vết". Danh sách nhân viên (employees) vẫn dùng chung, không tách theo tháng.
function blankMonthPlan() { return { pm:'', plan:'', reason:'', approvedBy:'', note:'' }; }
// ── Theo dõi "ô vừa sửa" (dirty) — SỬA LỖI: nếu chỉ dựa vào "có nội dung hay không" để quyết định
// ưu tiên local/sheet khi ghép, sẽ KHÔNG XỬ LÝ ĐÚNG trường hợp XOÁ TRẮNG một ô đã có nội dung (vì
// local rỗng bị hiểu nhầm là "chưa từng nhập gì" nên lại lấy về giá trị cũ trên Sheet). Giờ ghi
// nhớ CHÍNH XÁC bucket (group::proj::mk) nào vừa được sửa trong phiên này — bucket đó khi ghép sẽ
// lấy TOÀN BỘ theo local (kể cả khi để trống), các bucket KHÁC không đụng tới vẫn ưu tiên bên nào
// có nội dung như cũ để tránh đè mất đóng góp của người khác.
let DIRTY_PLAN_KEYS = new Set();
const DIRTY_PLAN_KEYS_STORAGE = 'ot_manager_dirty_plan_keys_v1';
function loadDirtyPlanKeys() { try { const raw = localStorage.getItem(DIRTY_PLAN_KEYS_STORAGE); if (raw) DIRTY_PLAN_KEYS = new Set(JSON.parse(raw)); } catch(e) {} }
function saveDirtyPlanKeys() { try { localStorage.setItem(DIRTY_PLAN_KEYS_STORAGE, JSON.stringify([...DIRTY_PLAN_KEYS])); } catch(e) {} }
function markPlanDirty(group, proj, mk) { DIRTY_PLAN_KEYS.add(group+'::'+proj+'::'+mk); saveDirtyPlanKeys(); }
// Lấy đúng bucket của 1 tháng — tự động MIGRATE dữ liệu kiểu cũ (pm/plan/... nằm thẳng trên
// project, từ trước khi có tính năng theo tháng) vào bucket của THÁNG ĐANG XEM đầu tiên được mở,
// để không mất dữ liệu cũ đã nhập trước đây.
function getMonthPlan(group, proj, mk) {
  const p = PROJECTS_DB[group] && PROJECTS_DB[group][proj];
  if (!p) return blankMonthPlan();
  if (!p.plans) p.plans = {};
  // Migrate 1 lần: nếu project còn field cũ (pm/plan/reason/approvedBy/note nằm thẳng ngoài) và
  // CHƯA có plans nào — chuyển toàn bộ vào bucket của mk hiện tại, giữ nguyên nội dung cũ.
  const hasOldFlatData = ('pm' in p) || ('plan' in p) || ('reason' in p) || ('approvedBy' in p) || ('note' in p);
  if (hasOldFlatData && Object.keys(p.plans).length === 0 && mk) {
    p.plans[mk] = { pm: p.pm||'', plan: p.plan||'', reason: p.reason||'', approvedBy: p.approvedBy||'', note: p.note||'' };
    delete p.pm; delete p.plan; delete p.reason; delete p.approvedBy; delete p.note;
    saveProjectsDB();
  }
  if (!mk) return blankMonthPlan();
  if (!p.plans[mk]) p.plans[mk] = blankMonthPlan();
  return p.plans[mk];
}
function setMonthPlanField(group, proj, mk, field, value) {
  if (!mk) return;
  const plan = getMonthPlan(group, proj, mk); // đảm bảo bucket đã tồn tại (và đã migrate nếu cần)
  plan[field] = value;
  markPlanDirty(group, proj, mk);
  saveProjectsDB();
}

function mergeProjectsDb(local, sheet, localTombstones, sheetTombstones, moves) {
  // ── Gộp tombstone (đánh dấu đã xoá/đổi tên) — hợp cả 2 bên, NHƯNG nếu dự án đó đang THỰC SỰ
  // tồn tại trong local (vừa được tạo lại bằng đúng tên cũ) thì bỏ đánh dấu, ưu tiên sự tồn tại
  // thực tế mới nhất hơn 1 tombstone cũ.
  const mergedTombstones = { ...(sheetTombstones||{}), ...(localTombstones||{}) };
  Object.keys(local||{}).forEach(group => {
    Object.keys((local[group])||{}).forEach(proj => { delete mergedTombstones[group+'::'+proj]; });
  });

  // ── Bước 1: xác định vị trí CUỐI CÙNG của mỗi nhân viên (thuộc dự án nào) ──
  // LỖI CŨ đã sửa: trước đây "hợp" (union) 2 danh sách employees của cùng 1 dự án — nghĩa là nếu
  // Admin CHUYỂN 1 NV từ dự án A sang B, nhưng Sheet chưa kịp cập nhật (vẫn còn NV đó ở A), phép
  // hợp sẽ THÊM NV ĐÓ TRỞ LẠI A — làm thao tác chuyển bị "hoàn tác" ngầm, y hệt lỗi đã gặp phải.
  // Giờ theo dõi vị trí theo TỪNG NHÂN VIÊN (không theo từng dự án): ưu tiên vị trí trên máy ĐANG
  // LƯU (vì đó là ý định mới nhất/vừa chỉnh), chỉ lấy theo Sheet nếu máy này hoàn toàn không biết
  // NV đó (tức Sheet có NV mới hơn mà máy chưa Update data để thấy).
  function buildEmpMap(db) {
    const map = {};
    Object.keys(db||{}).forEach(group => {
      Object.keys((db[group])||{}).forEach(proj => {
        ((db[group][proj]||{}).employees||[]).forEach(code => { map[code] = group+'::'+proj; });
      });
    });
    return map;
  }
  const localEmpMap = buildEmpMap(local), sheetEmpMap = buildEmpMap(sheet);
  const finalEmpMap = {};
  new Set([...Object.keys(localEmpMap), ...Object.keys(sheetEmpMap)]).forEach(code => {
    finalEmpMap[code] = (code in localEmpMap) ? localEmpMap[code] : sheetEmpMap[code];
  });
  // Lịch sử chuyển (đã ghép 2 bên) là nguồn đúng nhất cho "vị trí mới nhất" của NV có chuyển.
  Object.keys(moves || {}).forEach(code => {
    const ks = Object.keys(moves[code] || {}).sort(); if (!ks.length) return;
    const last = moves[code][ks[ks.length - 1]];
    if (last && last.key) finalEmpMap[code] = last.key;
    else if (last && last.del) delete finalEmpMap[code];   // NV nghỉ việc đã xoá — không để Sheet cũ hồi sinh
  });

  const merged = {};
  const allGroups = new Set([...Object.keys(local||{}), ...Object.keys(sheet||{})]);
  // LỖI NGHIÊM TRỌNG đã sửa (2 lần): lần 1 — pickText LUÔN ưu tiên SHEET nếu sheet có nội dung,
  // khiến SỬA LẠI một ô đã có nội dung sẽ luôn bị mất. Lần 2 (mới phát hiện) — đảo ưu tiên sang
  // "local thắng nếu có nội dung" lại làm hỏng trường hợp XOÁ TRẮNG một ô (để rỗng), vì local rỗng
  // bị hiểu nhầm là "chưa từng nhập" nên lại lấy nhầm giá trị cũ trên Sheet. Giờ dùng ĐÚNG danh
  // sách "bucket vừa sửa" (DIRTY_PLAN_KEYS, ghi lại ngay lúc gõ/bấm Duyệt) — bucket nào vừa sửa
  // thì lấy TOÀN BỘ theo local (kể cả rỗng, vì đó chính xác là điều người dùng vừa làm), bucket
  // nào KHÔNG đụng tới thì vẫn ưu tiên bên có nội dung để tránh đè mất đóng góp của người khác.
  const pickText = (a, b) => (a && a.trim()) ? a : (b || ''); // fallback cho bucket KHÔNG dirty
  allGroups.forEach(group => {
    merged[group] = {};
    const localG = (local && local[group]) || {};
    const sheetG = (sheet && sheet[group]) || {};
    const allProjs = new Set([...Object.keys(localG), ...Object.keys(sheetG)]);
    allProjs.forEach(proj => {
      const l = localG[proj], s = sheetG[proj];
      const key = group+'::'+proj;
      // QUAN TRỌNG — sửa lỗi "xoá/đổi tên dự án không có tác dụng": nếu key này đã bị đánh dấu
      // tombstone (xoá/đổi tên) VÀ local KHÔNG có (tức không phải vừa tạo lại) → bỏ qua hẳn, không
      // để phép hợp "hồi sinh" nhầm dự án đã xoá từ bản Sheet cũ.
      if (mergedTombstones[key] && !l) return;
      // Danh sách NV của dự án này = những NV mà finalEmpMap chỉ định thuộc ĐÚNG dự án này —
      // đảm bảo mỗi NV chỉ thuộc 1 dự án duy nhất sau khi ghép (không nhân đôi do union nữa).
      const employees = Object.keys(finalEmpMap).filter(code => finalEmpMap[code] === key);
      if (l && !s) { merged[group][proj] = { ...l, employees }; return; }
      if (s && !l) { merged[group][proj] = { ...s, employees }; return; }
      // Có ở cả 2 bên — ghép plans theo TỪNG THÁNG, TỪNG Ô riêng biệt (employees đã tính ở trên).
      const lPlans = l.plans || {}, sPlans = s.plans || {};
      const allMks = new Set([...Object.keys(lPlans), ...Object.keys(sPlans)]);
      const plans = {};
      allMks.forEach(mk => {
        const lp = lPlans[mk] || {}, sp = sPlans[mk] || {};
        const isDirty = DIRTY_PLAN_KEYS.has(key+'::'+mk);
        plans[mk] = isDirty
          ? { pm: lp.pm||'', plan: lp.plan||'', reason: lp.reason||'', approvedBy: lp.approvedBy||'', note: lp.note||'' }
          : {
          pm: pickText(lp.pm, sp.pm),
          plan: pickText(lp.plan, sp.plan),
          reason: pickText(lp.reason, sp.reason),
          approvedBy: pickText(lp.approvedBy, sp.approvedBy),
          note: pickText(lp.note, sp.note),
        };
      });
      merged[group][proj] = { employees, plans };
    });
  });
  return { projects: merged, tombstones: mergedTombstones };
}

function deleteProject(group, name) {
  if (!PROJECTS_DB[group] || !PROJECTS_DB[group][name]) return false;
  delete PROJECTS_DB[group][name];
  try { if (typeof pmOnProjectDelete === 'function') pmOnProjectDelete(group, name); } catch (e) {}
  addTombstone(group, name);
  saveProjectsDB();
  return true;
}
function moveEmployeeToProject(staffCode, toGroup, toProj, o) {
  const curMap = currentProjectMap();
  const prevKey = curMap[staffCode] || null;
  const newKey = (toGroup && toProj && PROJECTS_DB[toGroup] && PROJECTS_DB[toGroup][toProj]) ? toGroup + '::' + toProj : null;
  if (prevKey === newKey) return false;
  // Cập nhật vị trí mới nhất
  if (prevKey) {
    const [g, ...r] = prevKey.split('::'); const pr = r.join('::');
    const arr = PROJECTS_DB[g][pr].employees; const idx = arr.indexOf(staffCode);
    if (idx >= 0) arr.splice(idx, 1);
  }
  if (newKey) {
    const [g, ...r] = newKey.split('::'); const pr = r.join('::');
    if (!PROJECTS_DB[g][pr].employees.includes(staffCode)) PROJECTS_DB[g][pr].employees.push(staffCode);
  }
  // Ghi lịch sử: hiệu lực từ CHU KỲ SAU. Nếu đã có 1 lần chuyển cùng chu kỳ đó → ghi đè (giữ prev gốc).
  // Có hiệu lực NGAY từ chu kỳ hiện tại nếu: xoá NV nghỉ việc, hoặc NV đang "Chưa gán dự án"/chưa thuộc nhóm nào
  // (đó chỉ là chỗ chờ PM xác nhận, không phải 1 lần chuyển thật). Còn lại: từ chu kỳ sau.
  const immediate = (o && o.immediate) || prevKey === null || prevKey === ('HCM-EC::' + UNASSIGNED_PROJ);
  const mvDate = (o && o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) ? o.date : null;
  const eff = mvDate ? companyMonthKeyOf(new Date(mvDate + 'T00:00:00')) : (immediate ? companyMonthInfo(new Date()).monthKey : nextCycleMk());
  if (!PROJ_MOVES[staffCode]) PROJ_MOVES[staffCode] = {};
  // Chuyển NGAY (sửa nhầm): các lần chuyển CHƯA tới hiệu lực (sau chu kỳ eff) bị thay thế bởi lần chuyển này
  let prevBase = prevKey;
  if (o && o.immediate && !o.del) {
    const later = Object.keys(PROJ_MOVES[staffCode]).filter(k => k > eff).sort();
    if (later.length) { prevBase = PROJ_MOVES[staffCode][later[0]].prev; later.forEach(k => delete PROJ_MOVES[staffCode][k]); }
  }
  const existing = PROJ_MOVES[staffCode][eff];
  const prev = existing ? existing.prev : prevBase;
  if (newKey === prev && existing) delete PROJ_MOVES[staffCode][eff];   // chuyển lại về chỗ cũ → huỷ lần chuyển
  else PROJ_MOVES[staffCode][eff] = { key: newKey, prev, at: Date.now(), ...(mvDate ? { date: mvDate } : {}), ...(o && o.del ? { del: true } : {}) };
  if (!Object.keys(PROJ_MOVES[staffCode]).length) delete PROJ_MOVES[staffCode];
  saveProjectsDB(); saveProjMoves();
  return true;
}
// Lấy tên hiển thị NV theo staff code — dò trong WLB_XLS trước (nguồn nhân sự), sau đó DB (chấm công OT).

// ============================================================
//  ACTION PLAN — OVERTIME (OT) MANAGEMENT (tab con của WLB)
// ============================================================
// Lấy tên hiển thị NV theo staff code — dò trong WLB_XLS trước (nguồn nhân sự), sau đó DB (chấm công OT).
function employeeNameByCode(code) {
  const wx = Object.values(WLB_XLS.employees || {}).find(e => e.code === code);
  if (wx) return wx.name;
  for (const mk in DB) {
    const n = DB[mk].names.find(nm => DB[mk].employees[nm]?.staffCode === code);
    if (n) return n;
  }
  return code;
}

// Bấm "Số NV OT: X người" ở Action Plan → chuyển qua Danh sách NV OT, lọc đúng NV của dự án đó.
function viewProjectEmployees(group, proj, mk) {
  const p = PROJECTS_DB[group] && PROJECTS_DB[group][proj];
  if (!p) return;
  empProjectFilter = { group, proj, codes: projectEmployeesWithShare(group, proj, mk || latestOtMk(), null).map(x => x.code) };
  if (mk) { empMK = mk; empTab = 'month'; empPeriod = null; }
  goPage('employees', null, true);
}
function clearEmpProjectFilter() {
  empProjectFilter = null;
  renderEmployeeList();
}

function renderActionPlan() {
  const sel = document.getElementById('actionPlanMonthSel');
  const allMk = Object.keys(DB).sort();
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = allMk.map(mk => `<option value="${mk}">${fmtMK(mk)}</option>`).join('') || '<option value="">— Chưa có dữ liệu OT —</option>';
    if (allMk.includes(prev)) sel.value = prev;
    else sel.value = allMk[allMk.length-1] || '';
  }
  const mk = sel ? sel.value : latestOtMk();
  const lbl = document.getElementById('wlbActionMonthLabel');
  if (lbl) lbl.textContent = mk ? `Số liệu OT tháng: ${fmtMK(mk)}` : 'Chưa có dữ liệu OT (chấm công hàng ngày) để tính OT thường/OT đêm.';
  try { autoAssignUnassigned(); } catch(e) {}
  try { if (isManager()) { const h = reconcileProjMoves(); if (h) setTimeout(() => toast(`Đã đồng bộ lại vị trí ${h} NV giữa Action Plan và Danh mục (tính từ đầu chu kỳ hiện tại).`), 300); } } catch (e) { console.warn(e); }
  buildActionPlanTable('HCM-EC', 'actionPlanTBodyEC', mk);
  try { if (typeof apBuildMindMap === 'function') apBuildMindMap('HCM-EC', 'actionPlanMindMap', mk); } catch (e) { console.warn(e); }
  buildActionPlanTableSED('actionPlanTBodyED', mk);
  const syncNote = document.getElementById('actionPlanSyncNote');
  if (syncNote) {
    const unsynced = DIRTY_PLAN_KEYS.size > 0 || (typeof apUnsynced !== 'undefined' && apUnsynced);
    if (window.CLOUD_ON) { syncNote.textContent = '✅ Tự động lưu & đồng bộ — mọi người thấy ngay khi bạn bấm Lưu.'; } else
    syncNote.textContent = unsynced ? '⚠️ Có thay đổi mới lưu tạm trên máy này — bấm "Lưu & Đồng bộ lên Sheet" để người khác thấy.' : lastSyncedAt
      ? `Lần đồng bộ gần nhất: ${lastSyncedAt}`
      : SYNC_URL ? '⚠️ Chưa đồng bộ lần nào trong phiên này — nhớ bấm "Lưu & Đồng bộ" sau khi điền xong.' : '⚠️ Chưa cấu hình Google Sheets — vào Cài đặt để bật đồng bộ, nếu không dữ liệu chỉ lưu trên máy này.';
  }
}

// Khung "Duyệt bởi ECM/HODs": 2 nút Duyệt/Từ chối + 1 ô comment riêng — trạng thái + comment lưu
// vào p.approvedBy (dạng "Đạt|Từ chối|" + text comment) để không cần thêm field mới.
function approvalBoxHtml(group, proj, mp, mk) {
  const raw = mp.approvedBy || '';
  const status = raw.startsWith('APPROVED|') ? 'approved' : raw.startsWith('REJECTED|') ? 'rejected' : '';
  const comment = raw.includes('|') ? raw.slice(raw.indexOf('|')+1) : raw;
  const projEsc = proj.replace(/'/g,"\\'");
  const stHtml = `<div style="font-weight:700;font-size:13px;color:${status==='approved'?'var(--green)':status==='rejected'?'#C0392B':'var(--text3)'}">${status==='approved'?'✅ Đã duyệt':status==='rejected'?'❌ Từ chối':'Chưa duyệt'}</div>`;
  const cmHtml = comment ? `<div style="font-size:12.5px;color:var(--text);margin-top:4px;line-height:1.5;white-space:pre-wrap">${comment.replace(/</g,'&lt;')}</div>` : '';
  const whoHtml = (status && mp.approvedByName) ? `<div style="font-size:10.5px;color:var(--text3);margin-top:3px">${String(mp.approvedByName).replace(/</g,'&lt;')}${mp.approvedAt ? ' · ' + new Date(mp.approvedAt).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : ''}</div>` : '';
  if (!isManager()) return `<div>${stHtml}${cmHtml}${whoHtml}</div>`;
  const icon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/><path d="M9 14l2 2 4-4"/></svg>';
  return `<div>
    <button class="btn" style="padding:6px 12px;display:inline-flex;align-items:center;gap:6px;color:var(--accent)" onclick="openApprovalModal('${group}','${projEsc}','${mk}')" title="Duyệt / Từ chối + comment">${icon}</button>
    ${stHtml}${cmHtml}${whoHtml}</div>`;
}

// ── Khung Duyệt / Từ chối + comment (chỉ Quản lý/Admin) ──
let approvalCtx = null, approvalChoice = '';
function openApprovalModal(group, proj, mk) {
  if (!requireManager('duyệt / từ chối Action Plan')) return;
  approvalCtx = { group, proj, mk };
  const mp = getMonthPlan(group, proj, mk) || {};
  const raw = mp.approvedBy || '';
  approvalChoice = raw.startsWith('APPROVED|') ? 'APPROVED' : raw.startsWith('REJECTED|') ? 'REJECTED' : '';
  document.getElementById('approvalProjName').textContent = apDisp(proj);
  document.getElementById('approvalProjMeta').textContent = `Duyệt Action Plan · Tháng: ${mk ? fmtMK(mk) : '—'}`;
  const sum = [(apPmEmp(proj) ? apPmEmp(proj).name : (pmNames(proj, group) || mp.pm)) ? '👤 ' + (apPmEmp(proj) ? apPmEmp(proj).name : (pmNames(proj, group) || mp.pm)) : '', mp.reason ? 'Lý do: ' + mp.reason : '', mp.plan ? 'KH: ' + mp.plan : ''].filter(Boolean).join(' · ');
  const sEl = document.getElementById('approvalSummary'); sEl.textContent = sum; sEl.style.display = sum ? 'block' : 'none';
  document.getElementById('approvalComment').value = raw.includes('|') ? raw.slice(raw.indexOf('|')+1) : '';
  approvalPaint();
  document.getElementById('approvalModal').style.display = 'flex';
}
function approvalPaint() {
  const paint = (el, on, c) => { el.style.background = on ? c : ''; el.style.color = on ? '#fff' : ''; el.style.borderColor = on ? c : ''; };
  paint(document.getElementById('approvalBtnOk'), approvalChoice === 'APPROVED', '#1F9D55');
  paint(document.getElementById('approvalBtnNo'), approvalChoice === 'REJECTED', '#C0392B');
}
function approvalPick(c) { approvalChoice = c; approvalPaint(); }
function closeApprovalModal() { document.getElementById('approvalModal').style.display = 'none'; approvalCtx = null; }
function saveApprovalModal() {
  if (!approvalCtx) return;
  if (!requireManager('duyệt / từ chối Action Plan')) return;
  if (!approvalChoice) { toast('Chọn Duyệt hoặc Từ chối trước khi Lưu.'); return; }
  const { group, proj, mk } = approvalCtx;
  const comment = document.getElementById('approvalComment').value.trim();
  const mp = getMonthPlan(group, proj, mk); if (!mp) return;
  mp.approvedBy = `${approvalChoice}|${comment}`;
  mp.approvedByName = (window.CLOUD_USER && window.CLOUD_USER.name) || sessionStorage.getItem('ot_manager_username') || (isAdmin() ? 'Admin' : 'Quản lý');
  mp.approvedAt = Date.now();
  markPlanDirty(group, proj, mk);
  saveProjectsDB();
  closeApprovalModal();
  renderActionPlan();
  toast(window.CLOUD_ON ? (approvalChoice === 'APPROVED' ? '✅ Đã duyệt — mọi người thấy ngay.' : '❌ Đã từ chối — mọi người thấy ngay.') : (approvalChoice === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'));
  notify('all', { type:'approval', k:`approval:${group}::${proj}::${mk}`, ic: approvalChoice === 'APPROVED' ? '✅' : '❌',
    title: `${approvalChoice === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'} Action Plan — ${apDisp(proj)}`,
    body: `Tháng ${fmtMK(mk)} · ${notifActorLabel()}${comment ? ' · ' + comment.slice(0, 120) : ''}`, mk });
}

// ── Popup nhập PM/Lý do/Kế hoạch — thay cho 3 ô rời trước đây, gộp thành 1 nút "+" duy nhất ──
// Hỗ trợ 2 chế độ: sửa (mặc định) và chỉ xem (viewOnly=true) — dùng chung 1 popup, chỉ khoá input
// + đổi nút Save thành Đóng khi ở chế độ xem, để ECM/HODs xem nhanh mà không lo bấm nhầm sửa.
// ── Khung "Lý do / Kế hoạch" (bản gốc): PM / Lý do / Kế hoạch — Lưu TẠM THỜI trên máy, chưa lên Sheet ──
let apUnsynced = false; // có thay đổi nhân sự lưu tạm chưa đồng bộ
let planEditCtx = null; // {group, proj, mk}
function openPlanEditModal(group, proj, mk, viewOnly) {
  planEditCtx = { group, proj, mk };
  const p = PROJECTS_DB[group] && PROJECTS_DB[group][proj];
  const mp = getMonthPlan(group, proj, mk);
  document.getElementById('planEditProjName').textContent = apDisp(proj);
  document.getElementById('planEditProjMeta').textContent = `Tháng: ${mk ? fmtMK(mk) : '—'}`;
  { const pe = apPmEmp(proj), dn = pe ? pe.name : pmNames(proj, group), el = document.getElementById('planEditPm'); el.value = dn || mp.pm || ''; el.dataset.dir = dn ? '1' : ''; el.title = dn ? 'PM lấy từ Nhân lực → PM (sửa ở đó)' : ''; }
  document.getElementById('planEditReason').value = mp.reason || '';
  document.getElementById('planEditPlan').value = mp.plan || '';
  ['planEditPm','planEditReason','planEditPlan'].forEach(id => document.getElementById(id).disabled = !!viewOnly || (id === 'planEditPm' && document.getElementById(id).dataset.dir === '1'));
  const saveBtn = document.getElementById('planEditSaveBtn');
  const cancelBtn = document.getElementById('planEditCancelBtn');
  if (viewOnly) {
    saveBtn.style.display = 'none';
    cancelBtn.textContent = 'Đóng / Close';
    cancelBtn.style.flex = '1';
  } else {
    saveBtn.style.display = '';
    cancelBtn.textContent = 'Huỷ / Cancel';
    cancelBtn.style.flex = '1';
  }
  document.getElementById('planEditModal').style.display = 'flex';
}
// Mở popup ở chế độ CHỈ XEM — dùng cho nút "👁️ Xem" cạnh "✏️ Sửa".
function openPlanViewModal(group, proj, mk) {
  openPlanEditModal(group, proj, mk, true);
}
function closePlanEditModal() {
  document.getElementById('planEditModal').style.display = 'none';
  planEditCtx = null;
}
// Lưu TẠM THỜI (chỉ trên máy này). Muốn quản lý/User khác thấy → bấm "Lưu & Đồng bộ lên Sheet" ở phía trên.
function savePlanEditModal() {
  if (!planEditCtx) return;
  const { group, proj, mk } = planEditCtx;
  const before = getMonthPlan(group, proj, mk);
  const pmDir = document.getElementById('planEditPm').dataset.dir === '1', pmVal = pmDir ? before.pm : document.getElementById('planEditPm').value;
  const changed = before.pm !== pmVal || before.reason !== document.getElementById('planEditReason').value || before.plan !== document.getElementById('planEditPlan').value;
  if (!pmDir) setMonthPlanField(group, proj, mk, 'pm', pmVal);
  setMonthPlanField(group, proj, mk, 'reason', document.getElementById('planEditReason').value);
  setMonthPlanField(group, proj, mk, 'plan', document.getElementById('planEditPlan').value);
  closePlanEditModal();
  renderActionPlan();
  if (changed) {
    const mpN = getMonthPlan(group, proj, mk);
    notify('mgr', { type:'plan', k:`plan:${group}::${proj}::${mk}`, ic:'📝', title:`${notifActorLabel()} nhập Lý do/Kế hoạch — ${apDisp(proj)}`,
      body: `Tháng ${fmtMK(mk)}${(pmNames(proj, group) || mpN.pm) ? ' · PM: ' + (pmNames(proj, group) || mpN.pm) : ''}${mpN.reason ? ' · Lý do: ' + mpN.reason.slice(0, 100) : ''}`, mk });
  }
  toast(window.CLOUD_ON ? '✅ Đã lưu — mọi người thấy ngay.' : 'Đã lưu tạm thời — nhớ bấm "Lưu & Đồng bộ lên Sheet" ở phía trên để người khác thấy.');
}

// ── Khung "Kế hoạch nhân sự": danh sách NV của dự án, thêm / chuyển dự án / phòng ban — Lưu TẠM THỜI ──
let staffEditCtx = null; // {group, proj, mk, viewOnly}
let staffEditNow = false; // true = "Chuyển ngay" (sửa NV bị gán nhầm): hiệu lực từ ĐẦU CHU KỲ HIỆN TẠI
let staffEditDates = {}; // {staffCode: 'YYYY-MM-DD'} ngày chuyển
let staffEditMoves = {}; // {staffCode: "group|proj"} — chuyển NV đã chọn, chỉ áp dụng khi bấm Lưu tạm thời
let staffEditAdds = [];  // staff code muốn THÊM vào dự án này
let staffEditDeletes = []; // staff code NV nghỉ việc muốn XOÁ khỏi dự án (hiệu lực từ chu kỳ hiện tại)
function openStaffEditModal(group, proj, mk) {
  staffEditCtx = { group, proj, mk, viewOnly: false };
  staffEditMoves = {}; staffEditDates = {}; staffEditAdds = []; staffEditDeletes = []; staffEditNow = false;
  document.getElementById('staffEditProjName').textContent = proj;
  renderStaffEditEmployees();
  document.getElementById('staffEditModal').style.display = 'flex';
}
// Sửa NGÀY hiệu lực của lần chuyển gần nhất (NV đã được chuyển/thêm vào dự án nhưng ngày chưa đúng)
function reDateMove(code, date) {
  const mv = PROJ_MOVES[code]; if (!mv || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
  const ks = Object.keys(mv).sort(); if (!ks.length) return false;
  const k = ks[ks.length - 1], e = mv[k];
  if (moveEffIso(k, e) === date) return false;
  const nk = companyMonthKeyOf(new Date(date + 'T00:00:00'));
  delete mv[k]; mv[nk] = { ...e, date, at: Date.now() };
  saveProjMoves();
  return true;
}
function incomingMoveDate(code) { const mv = PROJ_MOVES[code] || {}; const ks = Object.keys(mv).sort(); if (!ks.length) return ''; const k = ks[ks.length - 1]; return moveEffIso(k, mv[k]); }
const fmtIsoVN = iso => { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : '—'; };
function defaultMoveDate() { return isoDate(cycleStartOf(nextCycleMk())); }
function renderStaffEditEmployees() {
  if (!staffEditCtx) return;
  const { group, proj, mk, viewOnly } = staffEditCtx;
  const wrap = document.getElementById('staffEditEmpWrap');
  const listEl = document.getElementById('staffEditEmpList');
  const meta = document.getElementById('staffEditProjMeta');
  
  wrap.style.display = '';
  const codes = projectEmployeesForMonth(group, proj, mk);
  meta.textContent = `Số NV: ${codes.length} · Tháng: ${mk ? fmtMK(mk) : '—'}`;
  // OT tháng đang xem của từng NV (giúp PM biết nên chuyển ai)
  const otBy = {};
  if (mk && DB[mk]) {
    const periods = buildPeriods(mk);
    getTotals(mk, '__all__', periods.length ? periods.length - 1 : null).forEach(t => { if (t.staffCode) otBy[t.staffCode] = t.total; });
  }
  const eff = nextCycleMk();
  ensureDeptEntries();
  const opts = [], deptOpts = [];
  projectGroups().forEach(g => projectsInGroup(g).forEach(pr => {
    if (pr === UNASSIGNED_PROJ || (g === group && pr === proj)) return;
    if (pr.startsWith('__')) { deptOpts.push({ v: g + '|' + pr, label: `Phòng ban ${g}` }); return; }
    opts.push({ v: g + '|' + pr, label: `${g} / ${pr}` });
  }));
  // NV đã được chuyển VÀO dự án này nhưng chưa tới chu kỳ hiệu lực: vẫn hiện tên (chưa tính OT)
  const activeSet = new Set(codes);
  const curMap = currentProjectMap();
  const key = group + '::' + proj;
  const incoming = Object.keys(curMap).filter(c => curMap[c] === key && !activeSet.has(c));
  const incomingEff = c => { const ks = Object.keys(PROJ_MOVES[c] || {}).sort(); return ks.length ? ks[ks.length - 1] : null; };
  if (incoming.length) meta.textContent += ` (+${incoming.length} NV sắp chuyển vào)`;
  const rowHtml = (code, isAdd, isIn) => {
    const chosen = staffEditMoves[code] || '';
    const pend = pendingMoveOf(code, mk);
    const pendTxt = isIn ? `<span style="color:var(--green);font-size:10.5px;font-weight:600">✔ vào dự án này, tính OT từ ${fmtIsoVN(staffEditDates[code] || incomingMoveDate(code))}</span>` : (pend ? `<span style="color:#B8730F;font-size:10.5px">→ ${labelOfProjKey(pend.key)} từ ${fmtMK(pend.mk)}</span>` : '');
    const ot = (!isIn && otBy[code] != null) ? `${fmtH(Math.round(otBy[code]*60)/60)}` : '—';
    const isDel = staffEditDeletes.includes(code);
    const curMk = companyMonthInfo(new Date()).monthKey;
    const gone = !isAdd && !isIn && !curMap[code] && !!pend && !pend.key;   // đã bị xoá/chưa gán từ chu kỳ sau → chỉ còn hiện ở tháng đang xem
    const sel0 = viewOnly ? '' : (isDel
      ? `<span style="font-size:11px;color:#C0392B;font-weight:600">🗑 sẽ xoá (nghỉ việc) từ ${fmtMK(curMk)}</span> <a href="#" style="font-size:11px;margin-left:6px" onclick="staffEditDeletes=staffEditDeletes.filter(c=>c!=='${code}');renderStaffEditEmployees();return false">↩ huỷ</a>`
      : isIn ? `<label style="font-size:11px;color:var(--text2)" title="Sửa ngày bắt đầu tính OT cho dự án này">Ngày chuyển <input type="date" value="${staffEditDates[code] || incomingMoveDate(code)}" onchange="staffEditDates['${code}']=this.value;renderStaffEditEmployees()" style="font-size:11.5px;padding:2px 4px;border:1px solid var(--border2);border-radius:5px"></label>` : isAdd
      ? `<span style="font-size:11px;color:var(--green);font-weight:600">＋ sẽ thêm vào dự án này</span> <label style="font-size:11px;color:var(--text2)">Ngày chuyển <input type="date" value="${staffEditDates[code] || ''}" onchange="staffEditDates['${code}']=this.value" style="font-size:11.5px;padding:2px 4px;border:1px solid var(--border2);border-radius:5px"></label> <a href="#" style="font-size:11px;margin-left:6px" onclick="staffEditAdds=staffEditAdds.filter(c=>c!=='${code}');renderStaffEditEmployees();return false">↩ huỷ</a>`
      : `<select style="font-size:11.5px;padding:3px 4px;max-width:190px;${chosen?'border-color:var(--accent);font-weight:600':''}" onchange="staffEditMoves['${code}']=this.value;if(!this.value){delete staffEditMoves['${code}'];delete staffEditDates['${code}'];}else if(!staffEditDates['${code}'])staffEditDates['${code}']=defaultMoveDate();renderStaffEditEmployees()">
           <option value="">Chuyển đến… (giữ nguyên)</option>
           <optgroup label="Dự án">${opts.map(o => `<option value="${o.v}" ${chosen===o.v?'selected':''}>${o.label}</option>`).join('')}</optgroup>
           <optgroup label="Phòng ban khác">${deptOpts.map(o => `<option value="${o.v}" ${chosen===o.v?'selected':''}>${o.label}</option>`).join('')}</optgroup>
         </select>${chosen ? ` <label style="font-size:11px;color:var(--text2)" title="Từ ngày này, OT tính cho dự án mới; trước đó vẫn tính dự án cũ">Ngày chuyển <input type="date" value="${staffEditDates[code]||defaultMoveDate()}" onchange="staffEditDates['${code}']=this.value" style="font-size:11.5px;padding:2px 4px;border:1px solid var(--border2);border-radius:5px"></label>` : ''}${(!chosen && !isAdd && !isIn && pend && pend.key) ? ` <label style="font-size:11px;color:var(--text2)" title="Đã ghi nhận chuyển; sửa ngày để đổi thời điểm có hiệu lực">Ngày chuyển <input type="date" value="${staffEditDates[code] || moveEffIso(pend.mk, PROJ_MOVES[code][pend.mk])}" onchange="staffEditDates['${code}']=this.value" style="font-size:11.5px;padding:2px 4px;border:1px solid var(--border2);border-radius:5px"></label>` : ''}${(!isAdd && !isIn) ? ` <button class="btn btn-danger" style="padding:3px 8px;font-size:11px" title="Xoá NV nghỉ việc khỏi dự án" onclick="staffEditDeletes.push('${code}');delete staffEditMoves['${code}'];renderStaffEditEmployees()">🗑 Xoá</button>` : ''}`);
    const sel = (!viewOnly && gone && !isDel)
      ? `<span style="font-size:11px;color:#B8730F;font-weight:600">đã xoá từ ${fmtMK(pend.mk)}</span> <button class="btn btn-danger" style="padding:3px 8px;font-size:11px" title="Gỡ NV khỏi cả tháng đang xem (OT tháng này của NV sẽ không còn tính cho dự án)" onclick="staffPurgeFromMonth('${code}')">🗑 Gỡ khỏi tháng này</button>`
      : sel0;
    return `<div style="display:flex;align-items:center;gap:8px;padding:5px 8px;border-bottom:1px solid var(--border2);${isDel?'background:rgba(192,57,43,.10);text-decoration:line-through;':''}${chosen||isAdd?'background:var(--accent-bg)':''}${isIn?'background:rgba(60,160,90,.10)':''}">
      <span style="font-family:var(--font-mono);font-size:11px;width:68px;color:var(--text2)">${code}</span>
      <span style="flex:1;font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${employeeNameByCode(code)} ${pendTxt}</span>
      <span style="font-family:var(--font-mono);font-size:11px;color:var(--text3);width:46px;text-align:right">${ot}</span>
      ${sel}
    </div>`;
  };
  const sorted = [...codes].sort((a, b) => employeeNameByCode(a).localeCompare(employeeNameByCode(b), 'vi'));
  listEl.innerHTML = (sorted.map(c => rowHtml(c, false, false)).join('') + incoming.map(c => rowHtml(c, false, true)).join('') + staffEditAdds.map(c => rowHtml(c, true, false)).join(''))
    || '<div style="padding:12px;color:var(--text3);font-size:12px">Chưa có nhân viên nào trong dự án này.</div>';
  const nMoves = Object.keys(staffEditMoves).length + staffEditAdds.length + staffEditDeletes.length;
  document.getElementById('staffEditMoveNote').innerHTML = viewOnly ? '' :
    `Chọn <strong>Ngày chuyển</strong> cho từng NV (mặc định: đầu chu kỳ sau, ${cycleStartLabel(eff)}). Từ ngày đó, OT tính cho dự án mới; OT trước ngày chuyển vẫn tính cho dự án cũ (tổng OT của NV không đổi). NV đang ở "Chưa gán dự án" được gán, và NV nghỉ việc bị xoá, có hiệu lực <strong>ngay từ ${fmtMK(companyMonthInfo(new Date()).monthKey)}</strong>. Các tháng trước đó giữ nguyên.${nMoves ? ` <strong style="color:var(--accent)">Đang chờ lưu: ${nMoves} thay đổi.</strong>` : ''}` +
    `<label style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;padding:8px 10px;border:1px dashed #E8A33D;border-radius:8px;background:rgba(232,163,61,.08);cursor:pointer"><input type="checkbox" ${staffEditNow ? 'checked' : ''} onchange="staffEditNow=this.checked;renderStaffEditEmployees()" style="margin-top:2px"><span><strong>⚡ Chuyển ngay — dùng khi NV đang bị gán sai dự án.</strong> Các NV chuyển/thêm trong lần lưu này được tính vào dự án mới <strong>từ đầu chu kỳ hiện tại (${cycleStartLabel(companyMonthInfo(new Date()).monthKey)})</strong>, toàn bộ OT chu kỳ này chuyển sang dự án mới; các tháng trước giữ nguyên. Bỏ chọn = chuyển theo chu kỳ sau như mặc định.</span></label>`;
  document.getElementById('staffEditAddRow').style.display = viewOnly ? 'none' : 'flex';
}
// NV đã bị xoá (nghỉ việc) từ chu kỳ sau nhưng vẫn hiện ở tháng đang xem → dời hiệu lực xoá về đúng tháng đang xem
function staffPurgeFromMonth(code) {
  if (!staffEditCtx) return;
  const mk = staffEditCtx.mk, mv = PROJ_MOVES[code], p = pendingMoveOf(code, mk);
  if (!mv || !p || p.key) { toast('NV này không ở trạng thái "đã xoá".'); return; }
  if (!confirm(`Gỡ ${code} — ${employeeNameByCode(code)} khỏi dự án cả ở ${fmtMK(mk)}?\n\nOT của NV trong ${fmtMK(mk)} sẽ không còn tính cho dự án này (các tháng trước đó giữ nguyên).`)) return;
  const e = mv[p.mk], ex = mv[mk];
  delete mv[p.mk];
  const ne = { ...e, key: null, at: Date.now() }; delete ne.date; if (ex) ne.prev = ex.prev;
  mv[mk] = ne;
  saveProjMoves(); apUnsynced = true;
  renderStaffEditEmployees(); refreshStaffViews();
  toast(`Đã gỡ ${code} khỏi ${fmtMK(mk)}.${window.CLOUD_ON ? ' — mọi người sẽ thấy sau khi lưu Cloud.' : ''}`);
}
function staffEditAddEmp() {
  const inp = document.getElementById('staffEditAddInput');
  const code = (inp.value || '').trim().toUpperCase();
  if (!code || !staffEditCtx) return;
  const cur = currentProjectMap();
  const known = cur[code] || employeeNameByCode(code) !== code;
  if (!known) { toast(`Không tìm thấy Staff Code "${code}"`); return; }
  if (projectEmployeesForMonth(staffEditCtx.group, staffEditCtx.proj, staffEditCtx.mk).includes(code) || staffEditAdds.includes(code)) { toast('NV này đã nằm trong dự án'); return; }
  staffEditAdds.push(code);
  inp.value = '';
  renderStaffEditEmployees();
}
function closeStaffEditModal() {
  document.getElementById('staffEditModal').style.display = 'none';
  staffEditCtx = null; staffEditMoves = {}; staffEditDates = {}; staffEditAdds = []; staffEditDeletes = []; staffEditNow = false;
}
function saveStaffEditModal() {
  if (!staffEditCtx) return;
  const nSel0 = Object.keys(staffEditMoves).length + staffEditAdds.length + staffEditDeletes.length + Object.keys(staffEditDates).length;
  const { group, proj } = staffEditCtx;
  let moved = 0; const lines = []; let deleted = 0;
  if (staffEditDeletes.length) {
    const curMk = companyMonthInfo(new Date()).monthKey;
    if (!confirm(`Xoá ${staffEditDeletes.length} NV nghỉ việc khỏi dự án từ ${fmtMK(curMk)}?\n\n` + staffEditDeletes.map(c => `${c} — ${employeeNameByCode(c)}`).join('\n') + `\n\nCác tháng trước ${fmtMK(curMk)} giữ nguyên.`)) return;
    staffEditDeletes.forEach(code => { if (deleteEmployeeFromProjects(code)) { deleted++; lines.push(`${code} ${employeeNameByCode(code)} → xoá (nghỉ việc)`); delete staffEditMoves[code]; } });
  }
  Object.entries(staffEditMoves).forEach(([code, v]) => { const [g, ...r] = v.split('|'); if (moveEmployeeToProject(code, g, r.join('|'), staffEditNow ? { immediate: true } : { date: staffEditDates[code] })) { moved++; lines.push(`${code} ${employeeNameByCode(code)} → ${labelOfProjKey(g + '::' + r.join('|'))}`); } });
  staffEditAdds.forEach(code => { if (moveEmployeeToProject(code, group, proj, staffEditNow ? { immediate: true } : { date: staffEditDates[code] })) { moved++; lines.push(`${code} ${employeeNameByCode(code)} → ${proj}`); } });
  // NV đã được thêm/chuyển vào dự án này từ trước → chỉ sửa lại NGÀY hiệu lực
  Object.entries(staffEditDates).forEach(([code, d]) => {
    if (staffEditMoves[code] || staffEditAdds.includes(code) || staffEditDeletes.includes(code)) return;
    if (reDateMove(code, d)) { moved++; lines.push(`${code} ${employeeNameByCode(code)} → đổi ngày chuyển ${fmtIsoVN(d)}`); }
  });
  const mvCodes = [...Object.keys(staffEditMoves), ...staffEditAdds, ...Object.keys(staffEditDates)];
  const effIso = mvCodes.length ? incomingMoveDate(mvCodes[0]) : '';
  const effFuture = effIso && effIso > isoDate(new Date());
  if (moved + deleted) notify('mgr', { type:'staff', k:`staff:${group}::${proj}`, ic:'👥', title:`${notifActorLabel()} cập nhật nhân sự — ${proj}`,
    body: `${moved} chuyển${deleted ? `, ${deleted} xoá (nghỉ việc)` : ''}: ${lines.slice(0, 3).join('; ')}${lines.length > 3 ? '…' : ''}`, mk: staffEditCtx.mk });
  moved += deleted;
  if (moved) apUnsynced = true;
  closeStaffEditModal();
  // Đang xem 1 tháng TRƯỚC ngày hiệu lực → NV vẫn hiện ở dự án cũ (đúng lịch sử). Tự chuyển sang tháng có hiệu lực để thấy ngay kết quả.
  let jumped = '';
  try {
    const sel = document.getElementById('actionPlanMonthSel');
    if (moved && effIso && sel && sel.value) {
      const effMk = companyMonthKeyOf(new Date(effIso + 'T00:00:00')), opts = [...sel.options].map(o => o.value).filter(Boolean).sort();
      const target = opts.find(k => k >= effMk);
      if (target && sel.value < target) { sel.value = target; jumped = target; }
    }
  } catch (e) { console.warn(e); }
  refreshStaffViews();
  if (jumped) setTimeout(() => toast(`Đã chuyển sang xem ${fmtMK(jumped)} để thấy kết quả (các tháng trước ${fmtMK(jumped)} giữ nguyên NV ở dự án cũ).`), 400);
  toast(moved ? `Đã lưu ${moved} thay đổi nhân sự${effFuture ? ` — hiệu lực từ ${fmtIsoVN(effIso)} (trước ngày đó NV vẫn hiện ở dự án cũ; muốn đổi sớm hơn: mở lại và sửa "Ngày chuyển")` : ''}${deleted ? ` (${deleted} NV nghỉ việc đã xoá từ ${fmtMK(companyMonthInfo(new Date()).monthKey)})` : ''}${window.CLOUD_ON ? ' — mọi người thấy ngay.' : '. Nhớ bấm "Lưu & Đồng bộ lên Sheet" ở phía trên.'}` : (nSel0 ? 'Không có thay đổi nào để lưu — các NV đã chọn đang ở đúng dự án đích rồi.' : 'Chưa chọn NV nào để chuyển: ở cột "Chuyển đến…" của NV, chọn dự án đích rồi bấm Lưu. (Ô "Chuyển ngay" chỉ đổi NGÀY hiệu lực, không tự chọn NV.)'));
}
// Ô "Kế hoạch nhân sự" trong bảng: tổng số NV + icon 👁️ để xem/sửa việc di chuyển
function staffCellHtml(group, proj, mk) {
  const projEsc = proj.replace(/'/g,"\\'");
  const sp = projStaffSplit(group, proj, mk), n = sp.act.length;
  const inc = sp.incoming.length, out = sp.outgoing.length;
  return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;min-height:90px;gap:6px">
    <div style="font-size:12.5px"><strong style="font-size:16px">${n}</strong> NV${inc ? `<div style="font-size:10.5px;color:var(--green)">+${inc} sắp vào</div>` : ''}${out ? `<div style="font-size:10.5px;color:#B8730F">−${out} sắp chuyển đi</div>` : ''}</div>
    <button class="btn" style="padding:6px 12px;line-height:1;display:inline-flex;align-items:center" onclick="openStaffEditModal('${group}','${projEsc}','${mk}')" title="Xem / chỉnh nhân sự & di chuyển dự án / phòng ban"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 00-3-3.87"/><path d="M17 3.13a4 4 0 010 7.75"/></svg></button>
  </div>`;
}

// Ô hiển thị trong bảng: rỗng thì hiện nút "+", có nội dung thì hiện vài dòng gọn + icon mắt (xem) và bút (sửa).
function planCellHtml(group, proj, mk, mp, legacy) {
  const isPmRow = apIsPmKey(proj);
  const pmDirTxt = isPmRow ? '' : pmNames(proj, group), pmBdg = isPmRow ? '' : pmBadges(proj, group);
  const hasContent = (pmDirTxt||mp.pm||mp.reason||mp.plan||'').trim();
  const g = apJs(group), p = apJs(proj);
  const clamp = 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word';
  const lg = legacy ? `<div style="font-size:11px;color:var(--text3);font-style:italic;${clamp}" title="Nhập theo dự án trước đây — bấm bút để nhập theo PM">${apEsc(legacy)}</div>` : '';
  if (!hasContent) {
    return `<div style="display:flex;flex-direction:column;justify-content:center;min-height:90px;gap:4px">${lg}<div style="display:flex;gap:6px">${legacy ? `<button class="btn" style="padding:5px 9px;line-height:1" onclick="openPlanViewModal('${g}','${p}','${mk}')" title="Xem">${AP_EYE}</button>` : ''}<button class="btn btn-primary" style="padding:6px 16px;font-size:18px;font-weight:800;line-height:1;border-radius:8px" onclick="openPlanEditModal('${g}','${p}','${mk}')" title="Nhập Lý do / Kế hoạch">+</button></div></div>`;
  }
  return `<div style="display:flex;flex-direction:column;justify-content:center;min-height:90px;gap:3px">
    ${(pmDirTxt || mp.pm) ? `<div style="font-weight:600;font-size:12.5px">👤 ${apEsc(pmDirTxt || mp.pm)} ${pmBdg}</div>` : ''}
    ${mp.reason ? `<div style="font-size:11.5px;color:var(--text2);${clamp}"><b>Lý do:</b> ${apEsc(mp.reason)}</div>` : ''}
    ${mp.plan ? `<div style="font-size:11.5px;color:var(--text2);${clamp}"><b>KH:</b> ${apEsc(mp.plan)}</div>` : ''}
    ${apPlanBtns(group, proj, mk, true)}
  </div>`;
}

function projNameCellHtml(group, proj, mk) {
  const projEsc = proj.replace(/'/g,"\\'");
  if (proj === UNASSIGNED_PROJ) {
    return `<div style="font-weight:700;color:#B8730F">⚠️ ${proj}</div>
      <div style="font-size:10.5px;color:var(--text3);margin-top:4px;line-height:1.5">NV mới/chưa có dự án — chờ PM xác nhận: bấm 👁️ ở cột Kế hoạch nhân sự → "Chuyển đến…"</div>`;
  }
  return `<div style="font-weight:600">${proj}</div>
    <div style="margin-top:4px;display:flex;gap:6px">
      <button class="btn" style="padding:2px 8px;font-size:10.5px" onclick="renameProjectPrompt('${group}','${projEsc}')">Đổi tên</button>
      <button class="btn btn-danger" style="padding:2px 8px;font-size:10.5px" onclick="deleteProjectConfirm('${group}','${projEsc}')">Xoá</button>
    </div>`;
}

function buildActionPlanTable(group, tbodyId, mk) {
  if (typeof apBuildPmTable === 'function') return apBuildPmTable(group, tbodyId, mk);
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  let projNames = projectsInGroup(group).sort();
  // "Chưa gán dự án" luôn nằm đầu cho PM thấy; ẩn nếu đang trống ở tháng này
  { const curM = currentProjectMap(); const unKey = group + '::' + UNASSIGNED_PROJ;
    const anyUnassignedNow = Object.keys(curM).some(c => curM[c] === unKey);
    projNames = projNames.filter(pn => pn !== UNASSIGNED_PROJ || (anyUnassignedNow && projectEmployeesForMonth(group, pn, mk).length)); }
  if (projNames.includes(UNASSIGNED_PROJ)) projNames = [UNASSIGNED_PROJ, ...projNames.filter(pn => pn !== UNASSIGNED_PROJ)];
  if (!projNames.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text2)">Chưa có dự án nào trong nhóm ${group}. Bấm "+ Thêm dự án" ở trên để tạo mới.</td></tr>`;
    return;
  }
  tbody.innerHTML = projNames.map((proj, i) => {
    const p = PROJECTS_DB[group][proj];
    const mp = getMonthPlan(group, proj, mk); // bucket riêng của THÁNG ĐANG XEM — tháng khác không ảnh hưởng
    const stats = getProjectOTStats(group, proj, mk);
    const projEsc = proj.replace(/'/g,"\\'");
    const editable = (field, ph) => `<textarea rows="${field==='note'?5:2}" style="width:100%;${field==='note'?'min-height:110px;font-size:13px;line-height:1.5;':'font-size:12px;'}border:1px solid var(--border2);border-radius:6px;padding:6px 8px;font-family:inherit;resize:vertical" placeholder="${ph}" onchange="saveProjectField('${group}','${projEsc}','${field}',this.value,'${mk}')">${(mp[field]||'').replace(/</g,'&lt;')}</textarea>`;
    const isRejected = (mp.approvedBy||'').startsWith('REJECTED|');
    return `<tr class="${isRejected ? 'row-rejected' : ''}">
      <td style="text-align:center;color:var(--text2)">${i+1}</td>
      <td>${projNameCellHtml(group, proj, mk)}</td>
      <td style="font-size:12px;line-height:1.8;white-space:nowrap">
        OT thường: <strong>${fmtH(stats.otNormal)}</strong><br>
        OT đêm: <strong style="color:#C0392B">${fmtH(stats.otNight)}</strong><br>
        Số NV OT: <strong style="cursor:pointer;color:var(--accent);text-decoration:underline" onclick="viewProjectEmployees('${group}','${projEsc}','${mk}')" title="Bấm để xem đúng ${stats.nvCount} NV này ở Danh sách NV OT">${stats.nvCount}</strong> người<br>
        <span style="color:${stats.overKpi>0?'#E8A33D':'var(--text3)'}">Vượt KPI (45h): <strong>${stats.overKpi}</strong> NV</span><br>
        <span style="color:${stats.overPay>0?'#C0392B':'var(--text3)'}">Vượt Chi trả (70h): <strong>${stats.overPay}</strong> NV</span>
      </td>
      <td>${staffCellHtml(group, proj, mk)}</td>
      <td>${planCellHtml(group, proj, mk, mp)}</td>
      <td>${approvalBoxHtml(group, proj, mp, mk)}</td>
      <td>${editable('note','Ghi chú...')}</td>
    </tr>`;
  }).join('');
}

// Phần S-ED: KHÔNG dùng dự án riêng trong PROJECTS_DB — lấy chung toàn bộ NV có dept=S-ED
// trực tiếp từ dữ liệu OT (giống hệt "Danh sách NV OT"), vì S-ED không tách theo site/dự án.
function buildActionPlanTableSED(tbodyId, mk) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  const group = 'S-ED';
  const manualProjs = projectsInGroup(group).sort();

  // Hàng "S-ED (tất cả)" tự động — luôn hiện đầu tiên. Dùng ĐÚNG getTotals() (giống Danh sách NV OT).
  let otNormal = 0, otNight = 0, nvCount = 0, codes = [], overKpiSed = 0, overPaySed = 0;
  if (mk && DB[mk]) {
    const periods = buildPeriods(mk);
    const periodIdx = periods.length ? periods.length - 1 : null;
    const totals = getTotals(mk, 'S-ED', periodIdx);
    totals.forEach(t => {
      const night = Math.min(t.nightTotal || 0, t.total);
      otNormal += (t.total - night); otNight += night;
      if (t.total > 0) nvCount++;
      if (t.staffCode) codes.push(t.staffCode);
      if (t.total > 45) overKpiSed++;
      if (t.total > 70) overPaySed++;
    });
  }
  const sedKey = '__SED_ALL__';
  if (!PROJECTS_DB[group][sedKey]) PROJECTS_DB[group][sedKey] = { employees:[], plans:{} };
  const pAuto = getMonthPlan(group, sedKey, mk);
  const isAutoRejected = (pAuto.approvedBy||'').startsWith('REJECTED|');
  const rowsHtml = [];
  rowsHtml.push(`<tr class="${isAutoRejected ? 'row-rejected' : ''}">
    <td style="text-align:center;color:var(--text2)">1</td>
    <td><div style="font-weight:600">S-ED (tất cả)</div><div style="font-size:10.5px;color:var(--text3);margin-top:2px">Tự động lấy từ Danh sách NV OT</div></td>
    <td style="font-size:12px;line-height:1.8;white-space:nowrap">
      OT thường: <strong>${fmtH(Math.round((otNormal)*60)/60)}</strong><br>
      OT đêm: <strong style="color:#C0392B">${fmtH(Math.round(otNight*60)/60)}</strong><br>
      Số NV OT: <strong style="cursor:pointer;color:var(--accent);text-decoration:underline" onclick="viewProjectEmployeesByCodes('${JSON.stringify(codes).replace(/"/g,'&quot;')}','S-ED','${mk}')">${nvCount}</strong> người<br>
      <span style="color:${overKpiSed>0?'#E8A33D':'var(--text3)'}">Vượt KPI (45h): <strong>${overKpiSed}</strong> NV</span><br>
      <span style="color:${overPaySed>0?'#C0392B':'var(--text3)'}">Vượt Chi trả (70h): <strong>${overPaySed}</strong> NV</span>
    </td>
    <td style="text-align:center;color:var(--text3)">—</td>
    <td>${planCellHtml(group, sedKey, mk, pAuto)}</td>
    <td>${approvalBoxHtml(group, sedKey, pAuto, mk)}</td>
    <td><textarea rows="5" style="width:100%;min-height:110px;line-height:1.5;border:1px solid var(--border2);border-radius:6px;padding:6px 8px;font-family:inherit;font-size:13px;resize:vertical" placeholder="Ghi chú..." onchange="saveProjectField('${group}','${sedKey}','note',this.value,'${mk}')">${(pAuto.note||'').replace(/</g,'&lt;')}</textarea></td>
  </tr>`);

  // Các dự án S-ED được thêm thủ công (nếu có) — hiện tiếp bên dưới, giống HCM-EC
  manualProjs.filter(p => p !== sedKey).forEach((proj, idx) => {
    const p = PROJECTS_DB[group][proj];
    const mp = getMonthPlan(group, proj, mk);
    const stats = getProjectOTStats(group, proj, mk);
    const projEsc = proj.replace(/'/g,"\\'");
    const editable = (field, ph) => `<textarea rows="${field==='note'?5:2}" style="width:100%;${field==='note'?'min-height:110px;font-size:13px;line-height:1.5;':'font-size:12px;'}border:1px solid var(--border2);border-radius:6px;padding:6px 8px;font-family:inherit;resize:vertical" placeholder="${ph}" onchange="saveProjectField('${group}','${projEsc}','${field}',this.value,'${mk}')">${(mp[field]||'').replace(/</g,'&lt;')}</textarea>`;
    const isRejected2 = (mp.approvedBy||'').startsWith('REJECTED|');
    rowsHtml.push(`<tr class="${isRejected2 ? 'row-rejected' : ''}">
      <td style="text-align:center;color:var(--text2)">${idx+2}</td>
      <td>${projNameCellHtml(group, proj, mk)}</td>
      <td style="font-size:12px;line-height:1.8;white-space:nowrap">
        OT thường: <strong>${fmtH(stats.otNormal)}</strong><br>
        OT đêm: <strong style="color:#C0392B">${fmtH(stats.otNight)}</strong><br>
        Số NV OT: <strong style="cursor:pointer;color:var(--accent);text-decoration:underline" onclick="viewProjectEmployees('${group}','${projEsc}','${mk}')">${stats.nvCount}</strong> người<br>
        <span style="color:${stats.overKpi>0?'#E8A33D':'var(--text3)'}">Vượt KPI (45h): <strong>${stats.overKpi}</strong> NV</span><br>
        <span style="color:${stats.overPay>0?'#C0392B':'var(--text3)'}">Vượt Chi trả (70h): <strong>${stats.overPay}</strong> NV</span>
      </td>
      <td>${staffCellHtml(group, proj, mk)}</td>
      <td>${planCellHtml(group, proj, mk, mp)}</td>
      <td>${approvalBoxHtml(group, proj, mp, mk)}</td>
      <td>${editable('note','Ghi chú...')}</td>
    </tr>`);
  });
  tbody.innerHTML = rowsHtml.join('');
}

function setApprovalStatus(group, proj, status, mk) {
  if (!requireManager('duyệt / từ chối Action Plan')) return;
  const mp = getMonthPlan(group, proj, mk); if (!mp) return;
  const comment = (mp.approvedBy||'').includes('|') ? mp.approvedBy.slice(mp.approvedBy.indexOf('|')+1) : (mp.approvedBy||'');
  mp.approvedBy = `${status}|${comment}`;
  markPlanDirty(group, proj, mk);
  saveProjectsDB();
  renderActionPlan();
  toast(status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối');
  notify('all', { type:'approval', k:`approval:${group}::${proj}::${mk}`, ic: status === 'APPROVED' ? '✅' : '❌',
    title: `${status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'} Action Plan — ${proj}`,
    body: `Tháng ${fmtMK(mk)} · ${notifActorLabel()}${comment ? ' · ' + comment.slice(0, 120) : ''}`, mk });
}
function setApprovalComment(group, proj, comment, mk) {
  if (!requireManager('nhập comment duyệt')) { renderActionPlan(); return; }
  const mp = getMonthPlan(group, proj, mk); if (!mp) return;
  const status = (mp.approvedBy||'').startsWith('APPROVED|') ? 'APPROVED' : (mp.approvedBy||'').startsWith('REJECTED|') ? 'REJECTED' : '';
  mp.approvedBy = status ? `${status}|${comment}` : comment;
  markPlanDirty(group, proj, mk);
  saveProjectsDB();
}
// Xem danh sách NV theo 1 mảng staff code cụ thể (dùng cho hàng "S-ED (tất cả)" tự động,
// không nằm trong PROJECTS_DB nên không dùng chung viewProjectEmployees được).
function viewProjectEmployeesByCodes(codesJson, label, mk) {
  let codes = [];
  try { codes = JSON.parse(codesJson); } catch(e) {}
  empProjectFilter = { group: label, proj: '(tất cả)', codes };
  if (mk) { empMK = mk; empTab = 'month'; empPeriod = null; }
  goPage('employees', null, true);
}



function saveProjectField(group, proj, field, value, mk) {
  if (!PROJECTS_DB[group] || !PROJECTS_DB[group][proj]) return;
  setMonthPlanField(group, proj, mk, field, value);
}

function promptAddProject(group) {
  const name = prompt(`Tên dự án mới (nhóm ${group}):`);
  if (!name) return;
  if (addProject(group, name.trim())) {
    toast(`Đã thêm dự án "${name.trim()}"`); renderActionPlan();
    notify('mgr', { type:'project', k:`project:${group}::${name.trim()}`, ic:'🆕', title:`${notifActorLabel()} thêm dự án mới — ${name.trim()}`, body: `Nhóm ${group}` });
  }
  else toast('Tên dự án đã tồn tại (hoặc là tên tương đương, VD MEGA = RED DRAGON) hoặc không hợp lệ');
}
function renameProjectPrompt(group, proj) {
  if (proj === UNASSIGNED_PROJ) { toast('Không đổi tên được nhóm này'); return; }
  const name = prompt('Đổi tên dự án thành:', proj);
  if (!name || name.trim() === proj) return;
  if (renameProject(group, proj, name.trim())) { toast('Đã đổi tên dự án'); renderActionPlan(); }
  else toast('Tên mới đã tồn tại hoặc không hợp lệ');
}
function deleteProjectConfirm(group, proj) {
  if (!requireAdmin('xoá dự án')) return;
  if (proj === UNASSIGNED_PROJ) { toast('Không xoá được nhóm này'); return; }
  const n = (PROJECTS_DB[group]?.[proj]?.employees || []).length;
  if (!confirm(`Xoá dự án "${proj}"? ${n} nhân viên trong dự án này sẽ trở thành "chưa gán dự án".`)) return;
  deleteProject(group, proj);
  toast('Đã xoá dự án');
  renderActionPlan();
}

// Tính OT thường + OT đêm + số NV có OT, cho 1 dự án cụ thể — lấy từ DB chấm công hàng ngày
// (không phải WLB_XLS, vì WLB_XLS không tách riêng OT ngày/đêm). Dùng tháng gần nhất có dữ liệu.
function getProjectOTStats(group, projectName, mk) {
  const proj = PROJECTS_DB[group] && PROJECTS_DB[group][projectName];
  if (!proj || !mk || !DB[mk]) return { otNormal: 0, otNight: 0, nvCount: 0, overKpi: 0, overPay: 0 };
  const periods = buildPeriods(mk);
  const periodIdx = periods.length ? periods.length - 1 : null;
  const share = new Map(projectEmployeesWithShare(group, projectName, mk, periodEndIso(mk, periodIdx)).map(x => [x.code, x]));
  // Dùng ĐÚNG getTotals() — cùng 1 hàm mà trang "Danh sách NV OT" đang dùng để hiển thị — đảm bảo
  // 2 nơi luôn ra cùng 1 con số, không tính lại bằng công thức khác dễ gây lệch.
  const totals = getTotals(mk, '__all__', periodIdx);
  let otNormal = 0, otNight = 0, nvCount = 0, overKpi = 0, overPay = 0;
  totals.forEach(t => {
    const sh = t.staffCode && share.get(t.staffCode); if (!sh) return;
    const night = Math.min(t.nightTotal || 0, t.total);
    otNormal += (t.total - night) * sh.frac;
    otNight += night * sh.frac;
    if (t.total * sh.frac > 0) nvCount++;
    // % Giới hạn KPI = mốc 45h/tháng, % Giới hạn Chi trả = mốc 70h/tháng — xét trên TỔNG OT của NV (cá nhân).
    if (t.total > 45 && sh.frac > 0) overKpi++;
    if (t.total > 70 && sh.frac > 0) overPay++;
  });
  return { otNormal: Math.round(otNormal*60)/60, otNight: Math.round(otNight*60)/60, nvCount, overKpi, overPay };
}
// ============================================================
//  PHÂN TÍCH THEO DỰ ÁN (dùng chung cho WLB / So sánh OT / OT phòng ban)
// ============================================================
// OT của 1 dự án, tổng quát cho MỌI loại kỳ (tuần/tháng): periodIdx=null → luỹ kế (tháng),
// periodIdx=số cụ thể + useDelta=true → đúng riêng tuần đó (không cộng dồn), khớp quy ước
// "Theo tuần" đã dùng khắp app (deltaTotal). Dùng chung 1 nguồn getTotals() để luôn khớp số.
// Danh sách NV (kèm OT) của nhóm "Chưa gán dự án" — để biết đó là ai (hiện trong tooltip biểu đồ)
function unassignedTip(group, proj, mk, periodIdx, useDelta) {
  if (proj !== UNASSIGNED_PROJ || !mk || !DB[mk]) return [];
  const share = new Map(projectEmployeesWithShare(group, proj, mk, periodEndIso(mk, periodIdx)).map(x => [x.code, x]));
  const rows = [];
  getTotals(mk, '__all__', periodIdx).forEach(t => { const sh = t.staffCode && share.get(t.staffCode); if (!sh) return; const v = (useDelta ? (t.deltaTotal || 0) : t.total) * sh.frac; if (v > 0) rows.push([t.name || t.staffCode, v]); });
  rows.sort((a, b) => b[1] - a[1]);
  const out = rows.slice(0, 15).map(r => `• ${r[0]} — ${fmtH(Math.round(r[1] * 60) / 60)}`);
  if (rows.length > 15) out.push(`… và ${rows.length - 15} NV khác`);
  return out;
}
function getProjectOTForPeriod(group, proj, mk, periodIdx, useDelta) {
  const p = PROJECTS_DB[group] && PROJECTS_DB[group][proj];
  if (!p || !mk || !DB[mk]) return { total: 0, nvCount: 0 };
  const share = new Map(projectEmployeesWithShare(group, proj, mk, periodEndIso(mk, periodIdx)).map(x => [x.code, x]));
  const totals = getTotals(mk, '__all__', periodIdx);
  let total = 0, nvCount = 0;
  totals.forEach(t => {
    const sh = t.staffCode && share.get(t.staffCode); if (!sh) return;
    const v = (useDelta ? (t.deltaTotal||0) : t.total) * sh.frac;
    total += v;
    if (v > 0) nvCount++;
  });
  return { total: Math.round(total*60)/60, nvCount };
}
// WLB (off÷OT) của 1 dự án cho ĐÚNG 1 tháng dương lịch (monthNum 1-12) — lấy từ WLB_XLS
// (nguồn nhân sự), vì Off Day chỉ có ở đó, không có trong DB chấm công hàng ngày.
// ── WLB theo dự án: danh sách dự án lấy từ ACTION PLAN (PROJECTS_DB). NV HCM-EC có trong Excel
// nhưng chưa thuộc dự án nào → gom vào dòng "Chưa gán dự án (Excel)" để tổng các dự án = tổng HCM-EC.
// v2026.144: danh sách dự án WLB = đúng cột "Project Name" của Action Plan (cùng PROJECTS_DB). Nhóm
// Không có nhóm "Chưa gán dự án" (khối văn phòng không tính WLB). NV chỉ có trong Excel
// mà chưa thuộc dự án nào KHÔNG tự gom vào dòng nào (gán họ ở Danh mục để tính vào dự án).
const WLB_REMAIN_PROJ = UNASSIGNED_PROJ;
function wlbProjCodes(group, proj, monthNum) {
  const cur = currentProjectMap(), key = group + '::' + proj, codes = new Set(Object.keys(cur));
  Object.keys(PROJ_MOVES).forEach(c => codes.add(c));
  return [...codes].filter(c => wlbProjKeyOf(c, monthNum, cur) === key);
}
function wlbProjectList(monthNums) {
  // WLB chỉ tính cho NV thuộc dự án: bỏ nhóm "Chưa gán dự án" (NV chỉ ghi HCM-EC = khối văn phòng, không thuộc diện tính WLB)
  return projectsInGroup('HCM-EC').filter(p => !p.startsWith('__') && p !== UNASSIGNED_PROJ).sort();
}
function wlbProjNv(proj, monthNum) { return wlbProjCodes('HCM-EC', proj, monthNum).length; }
function getProjectWlbForMonth(group, proj, monthNum) {
  const p = PROJECTS_DB[group] && PROJECTS_DB[group][proj];
  if (!p) return { ot: 0, off: 0, wlb: null };
  let ot = 0, off = 0; const set = new Set(wlbProjCodes(group, proj, monthNum));
  Object.values(WLB_XLS.employees || {}).forEach(e => { if (e.code && set.has(e.code)) { ot += (e.ot[monthNum]||0); off += (e.off[monthNum]||0); } });
  return { ot: Math.round(ot*60)/60, off: Math.round(off*60)/60, wlb: wlbRatio(off, ot) };
}
// WLB của 1 dự án cho 1 NHÓM THÁNG (quý chồng lấp) — cộng dồn OT + Off trước rồi mới chia,
// đúng công thức Excel (không phải trung bình cộng của từng tháng riêng lẻ).
function getProjectWlbForMonths(group, proj, monthNums) {
  let ot = 0, off = 0;
  monthNums.forEach(m => { const r = getProjectWlbForMonth(group, proj, m); ot += r.ot; off += r.off; });
  return { ot: Math.round(ot*60)/60, off: Math.round(off*60)/60, wlb: wlbRatio(off, ot) };
}

// ── UI: nút "▾ Xem theo dự án" — bấm vào hiện bảng mini liệt kê từng dự án HCM-EC + giá trị.
// `valueFn(proj)` trả về {label, value, extra} để hiển thị — dùng chung cho mọi trang.
function projectExpandButtonHtml(boxId) {
  return `<button class="btn" style="padding:3px 10px;font-size:11px;margin-left:8px" onclick="toggleGenericProjectBox('${boxId}')">▾ Xem theo dự án</button>
    <div id="${boxId}" style="display:none;margin-top:8px"></div>`;
}
function toggleGenericProjectBox(boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  box.style.display = box.style.display === 'block' ? 'none' : 'block';
}
// renderFn(box) tự build nội dung — cho phép mỗi trang tự định nghĩa cách tính/hiển thị,
// nhưng dùng chung khung bảng để đồng nhất giao diện.
function fillProjectBox(boxId, rows, valueLabel) {
  const box = document.getElementById(boxId);
  if (!box) return;
  if (!rows.length) { box.innerHTML = '<div style="font-size:11.5px;color:var(--text2);padding:8px">Chưa có dự án nào (HCM-EC).</div>'; return; }
  box.innerHTML = `<div class="tbl-wrap tbl-grid"><table style="font-size:11.5px">
    <thead><tr><th>Dự án</th><th style="text-align:right">${valueLabel}</th><th style="text-align:right">Số NV</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${r.name}</td><td style="text-align:right;font-family:var(--font-mono);font-weight:600">${r.display}</td><td style="text-align:right;font-family:var(--font-mono);color:var(--text2)">${r.nv}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

// ── UI: biểu đồ cột ngang OT/WLB theo dự án — dùng chung, chỉ cần truyền labels+values+màu.
function renderGenericProjectBarChart(store, killFn, chartId, canvasEl, emptyEl, entries, unitSuffix, color) {
  if (!canvasEl) return;
  killFn(chartId);
  if (!entries.length) {
    if (emptyEl) emptyEl.style.display = 'block';
    canvasEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  canvasEl.style.display = 'block';
  const barH = Math.max(220, entries.length * 26 + 60);
  canvasEl.parentElement.style.height = barH + 'px';
  safeMakeChart(store, killFn, chartId, canvasEl, {
    type: 'bar',
    data: { labels: entries.map(e => e.name),
      datasets: [{ data: entries.map(e => e.value), backgroundColor: entries.map(e => e.name === UNASSIGNED_PROJ ? '#9AA0A6' : (color || '#2D6CDF')), borderWidth: 0, borderRadius: 3 }] },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      layout: { padding: { right: 40, top: 4, bottom: 4, left: 4 } },
      plugins: { legend: { display: false }, barValueLabels: {on:true, suffix: unitSuffix || '' },
        tooltip: { callbacks: { label: c => ` ${c.raw}${unitSuffix||''}`, afterBody: items => { const t = entries[items[0].dataIndex].tip; return t && t.length ? ['NV chưa gán dự án (gán ở Danh mục → Dự án → "Chưa gán dự án"):', ...t] : []; } } } },
      scales: {
        x: { grid: { color: 'rgba(128,128,128,0.12)' }, ticks: { font: { size: 10 } },
             suggestedMax: Math.ceil(Math.max(1, ...entries.map(e=>e.value)) * 1.15) },
        y: { grid: { display: false }, ticks: { font: { size: 10 } } } }
    }
  });
}

function latestOtMk() {
  const keys = Object.keys(DB).sort();
  return keys.length ? keys[keys.length-1] : null;
}

const WLB_XLS_KEY = 'ot_manager_wlb_xls_v1';
let WLB_XLS = { year: new Date().getFullYear(), employees: {} }; // employees[staffCode] = {name,dept,position,ot:{1..12},off:{1..12}}

function saveWlbXls() { cloudTouch(); try { localStorage.setItem(WLB_XLS_KEY, JSON.stringify(WLB_XLS)); } catch(e) { toast('⚠️ Không lưu được WLB vào bộ nhớ trình duyệt (đầy?) — hãy đăng lên Sheet ngay.'); } }
function loadWlbXls() {
  try { const raw = localStorage.getItem(WLB_XLS_KEY); if (raw) WLB_XLS = JSON.parse(raw); } catch(e) {}
}

const MONTH_SHORT_EN = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const MONTH_NAMES_VI = ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'];

// Chuẩn hoá tên phòng ban từ file Excel (tên đầy đủ tiếng Việt, có thể viết hoa/thường khác nhau
// giữa các dòng) về đúng MÃ NGẮN đã dùng thống nhất khắp app (S-AD, S-AZ...) — theo đúng bảng
// quy đổi công ty cung cấp. So khớp không phân biệt hoa/thường và khoảng trắng thừa.
const DEPT_NAME_MAP = {
  'phong hanh chinh tong hop': 'S-AD',
  'phong hse': 'S-AZ',
  'phong thiet ke - du toan': 'S-ED',
  'phong thiet ke du toan': 'S-ED',
  'phong kinh doanh': 'S-PD',
  'phong cung ung': 'S-PU',
  'phong qa/qc': 'S-QC',
  'phong qa qc': 'S-QC',
  'phong xay dung': 'HCM-EC',
};
function normalizeDeptName(raw) {
  const s = String(raw||'').trim();
  if (!s) return s;
  // Bỏ dấu tiếng Việt + hạ chữ thường + gộp khoảng trắng, để so khớp không phân biệt hoa/thường/dấu.
  const key = s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/gi,'d').replace(/\s+/g,' ').trim();
  return DEPT_NAME_MAP[key] || s; // không khớp → giữ nguyên tên gốc (phòng ban lạ, không tự đoán)
}

// Dò 1 sheet: tìm dòng header có tên tháng (Jan/Feb/Mar...), rồi cột Staff Code / Name / Dept —
// dùng chung cho cả OT List lẫn Off-Day List vì 2 sheet có cấu trúc rất giống nhau.
function parseMonthlySheet(ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:null});
  const aoaText = XLSX.utils.sheet_to_json(ws, {header:1, raw:false, defval:null});
  let year = new Date().getFullYear();
  for (let r = 0; r < Math.min(5, aoaText.length); r++) {
    for (const cell of (aoaText[r]||[])) {
      const m = String(cell||'').match(/20\d{2}/);
      if (m) { year = parseInt(m[0]); break; }
    }
  }
  let headerRowIdx = -1, monthCols = {}, codeCol = -1, nameCol = -1, deptCol = -1, positionCol = -1;
  for (let r = 0; r < Math.min(12, aoaText.length); r++) {
    const row = aoaText[r] || [];
    const monthHits = row.filter(c => MONTH_SHORT_EN.includes(String(c||'').trim().toLowerCase().slice(0,3))).length;
    if (monthHits >= 3) {
      headerRowIdx = r;
      row.forEach((cell, ci) => {
        const s = String(cell||'').trim().toLowerCase();
        const mIdx = MONTH_SHORT_EN.indexOf(s.slice(0,3));
        if (mIdx >= 0 && !(ci in monthCols)) monthCols[ci] = mIdx + 1;
        if (/staff.{0,2}code|mã.{0,2}nv|msnv/i.test(s)) codeCol = ci;
        if (/staff.{0,2}name|họ.{0,2}tên|ho.{0,2}ten/i.test(s)) nameCol = ci;
        if (/^dept\.?$|phòng ban|phong ban/i.test(s)) deptCol = ci;
        if (/position|chức vụ|chuc vu/i.test(s)) positionCol = ci;
      });
      if (codeCol < 0 && aoaText[r+2]) {
        aoaText[r+2].forEach((cell, ci) => { if (/^[A-Z]?\d{4,6}$|^S\d{4,6}$|^H\d{4,6}$/i.test(String(cell||'').trim())) codeCol = ci; });
      }
      if (nameCol < 0 && codeCol >= 0) nameCol = codeCol + 1;
      break;
    }
  }
  if (headerRowIdx < 0 || !Object.keys(monthCols).length) return null;
  const rows = [];
  for (let r = headerRowIdx + 1; r < aoa.length; r++) {
    const rowText = aoaText[r] || [];
    const row = aoa[r] || [];
    const code = codeCol >= 0 ? String(rowText[codeCol]||'').trim() : '';
    const name = nameCol >= 0 ? String(rowText[nameCol]||'').trim() : '';
    if (!name && !code) continue;
    const dept = normalizeDeptName(deptCol >= 0 ? String(rowText[deptCol]||'').trim() : '');
    const position = positionCol >= 0 ? String(rowText[positionCol]||'').trim() : '';
    const byMonth = {};
    for (const [colIdxStr, monthNum] of Object.entries(monthCols)) {
      const raw = row[parseInt(colIdxStr)];
      if (raw === null || raw === undefined || raw === '') continue;
      const val = parseFloat(String(raw).replace(/[^\d.\-]/g,''));
      if (!isNaN(val)) byMonth[monthNum] = val;
    }
    rows.push({ code, name: name||code, dept, position, byMonth });
  }
  return { year, rows };
}

async function handleWlbMonthlyExcel(inp) {
  const files = Array.from(inp.files || []);
  if (!files.length) return;
  let otRows = null, offRows = null, year = WLB_XLS.year;

  for (const file of files) {
    const bin = await new Promise((res,rej) => {
      const r = new FileReader(); r.onload = e=>res(e.target.result); r.onerror=rej; r.readAsBinaryString(file);
    });
    try {
      const wb = XLSX.read(bin, {type:'binary'});
      let otSheetName = null, offSheetName = null;
      wb.SheetNames.forEach(sn => {
        if (/^ot\s*list$|ot.?list/i.test(sn)) otSheetName = sn;
        if (/off.?day.?list|off.?day/i.test(sn)) offSheetName = sn;
      });
      if (otSheetName) { const parsed = parseMonthlySheet(wb.Sheets[otSheetName]); if (parsed) { otRows = parsed.rows; year = parsed.year; } }
      if (offSheetName) { const parsed = parseMonthlySheet(wb.Sheets[offSheetName]); if (parsed) { offRows = parsed.rows; year = parsed.year; } }
    } catch(e) { console.error('WLB excel parse error:', e); toast('Lỗi đọc file: ' + e.message); }
  }
  inp.value = '';

  if (!otRows && !offRows) {
    document.getElementById('wlbXlsLog').textContent = '❌ Không tìm thấy sheet "OT List" hoặc "Off-Day List" hợp lệ trong file. / Valid "OT List" or "Off-Day List" sheet not found in this file.';
    toast('Không đọc được file — cần đúng 2 sheet "OT List" và "Off-Day List"');
    return;
  }

  // Nếu file chỉ có 1 trong 2 sheet và cùng năm → giữ phần còn lại đã có, tránh xoá mất.
  const prevWlb = (WLB_XLS && WLB_XLS.year === year) ? WLB_XLS : null;
  WLB_XLS = { year, employees: {}, uploadedAt: Date.now() };
  if (prevWlb) {
    Object.entries(prevWlb.employees || {}).forEach(([k, e]) => {
      WLB_XLS.employees[k] = { ...e, ot: otRows ? {} : { ...(e.ot||{}) }, off: offRows ? {} : { ...(e.off||{}) } };
    });
  }
  const ensure = (code, name, dept, position) => {
    const key = code || ('N:'+name);
    if (!WLB_XLS.employees[key]) WLB_XLS.employees[key] = { name, code, dept: dept||'', position: position||'', ot:{}, off:{} };
    if (dept && !WLB_XLS.employees[key].dept) WLB_XLS.employees[key].dept = dept;
    return WLB_XLS.employees[key];
  };
  (otRows||[]).forEach(r => { const e = ensure(r.code, r.name, r.dept, r.position); Object.assign(e.ot, r.byMonth); });
  (offRows||[]).forEach(r => { const e = ensure(r.code, r.name, r.dept, r.position); Object.assign(e.off, r.byMonth); });

  saveWlbXls();
  const empCount = Object.keys(WLB_XLS.employees).length;
  const monthsWithData = new Set();
  Object.values(WLB_XLS.employees).forEach(e => {
    Object.keys(e.ot).forEach(m=>monthsWithData.add(+m));
    Object.keys(e.off).forEach(m=>monthsWithData.add(+m));
  });
  const mArr = [...monthsWithData].sort((a,b)=>a-b);
  // QUAN TRỌNG: file Excel WLB chỉ lưu CỤC BỘ trên máy đang upload — người khác "Update data" sẽ
  // KHÔNG bao giờ thấy dữ liệu mới này cho tới khi có ai đó bấm đồng bộ lên Sheet. Đây là nguyên
  // nhân "Admin đã update đầy đủ nhưng User vẫn báo thiếu tháng" — vì thiếu bước đẩy lên Sheet sau
  // khi upload. Hiện nhắc RÕ RÀNG + nút bấm 1 chạm để đóng gap này ngay tại chỗ.
  const syncReminder = (window.CLOUD_ON ? true : false) ? '<div style="margin-top:8px;font-size:12px;color:var(--green)">✅ Đã tự động lưu lên Cloud — mọi người thấy ngay.</div>' : SYNC_URL
    ? `<div style="margin-top:8px;padding:10px 12px;background:var(--accent-bg);border-radius:8px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
         <span style="font-size:12px;color:var(--text)"><strong>⚠️ Bước cuối, đừng quên:</strong> dữ liệu này mới chỉ lưu trên máy này — bấm nút bên cạnh để người khác cũng thấy được.</span>
         <button class="btn btn-primary" style="padding:6px 14px;font-size:12px" onclick="syncSave()">📤 Đồng bộ ngay lên Sheet</button>
       </div>`
    : `<div style="margin-top:8px;padding:10px 12px;background:var(--red-bg);border-radius:8px;font-size:12px;color:var(--red)">⚠️ Chưa cấu hình Google Sheets — dữ liệu này chỉ có trên máy này, người khác sẽ không thấy được. Vào mục Sync bên dưới để cấu hình.</div>`;
  document.getElementById('wlbXlsLog').innerHTML = empCount
    ? `✅ Đã đọc ${empCount} nhân viên · năm ${year} · ${mArr.length} tháng có dữ liệu: ${mArr.map(m=>MONTH_NAMES_VI[m-1]).join(', ')}${!otRows?' ⚠️ thiếu sheet OT List':''}${!offRows?' ⚠️ thiếu sheet Off-Day List':''}${syncReminder}`
    : '❌ Không đọc được dữ liệu nhân viên nào.';
  renderWlbSummary();
  renderWlb();
  toast(empCount ? `Upload WLB Excel thành công! (${empCount} NV, năm ${year})` : 'Lỗi đọc file WLB Excel');
  if (empCount) offerPublish(`WLB Excel (${empCount} NV)`, false);
}

// ── Hàm tính toán trên WLB_XLS (dùng cho toàn bộ trang WLB) ──
function wlbXlsAllDepts() {
  const set = new Set();
  Object.values(WLB_XLS.employees).forEach(e => { if (e.dept) set.add(e.dept); });
  return [...set].sort();
}
function wlbXlsMonthsWithData() {
  const set = new Set();
  Object.values(WLB_XLS.employees).forEach(e => {
    // Chỉ tính tháng THỰC SỰ có số liệu (>0) — tháng để trống/0 trong Excel (VD T10-12) coi như chưa có data
    Object.keys(e.ot).forEach(m=>{ if ((e.ot[m]||0) > 0) set.add(+m); });
    Object.keys(e.off).forEach(m=>{ if ((e.off[m]||0) > 0) set.add(+m); });
  });
  return [...set].sort((a,b)=>a-b);
}
// WLB chỉ tính NV thuộc dự án: NV HCM-EC chỉ ghi phòng (văn phòng / chưa gán dự án) KHÔNG tính. S-ED giữ nguyên.
// Dự án của NV cho WLB tháng monthNum. Nếu tại tháng đó NV còn "chưa gán" (VD vừa được gán ở chu kỳ hiện tại,
// có hiệu lực từ chu kỳ sau) thì dùng dự án HIỆN TẠI của NV — để dữ liệu WLB tháng trước không bị mất.
function wlbProjKeyOf(code, monthNum, cur) {
  const un = '::' + UNASSIGNED_PROJ;
  let k = projKeyForEmp(code, `${WLB_XLS.year}-${String(monthNum).padStart(2,'0')}`, cur);
  if (!k || k.endsWith(un)) k = cur[code] || null;
  return (!k || k.endsWith(un) || k.indexOf('::__') >= 0) ? null : k;
}
function wlbCounts(e, monthNum, cur) {
  if (e.dept !== 'HCM-EC') return false;   // phòng văn phòng: không tính WLB
  return !!(e.code && wlbProjKeyOf(e.code, monthNum, cur));
}
function wlbXlsTotalOT(monthNum, dept) {
  const cur = currentProjectMap();
  return Object.values(WLB_XLS.employees)
    .filter(e => (!dept || dept==='__all__' || e.dept===dept) && wlbCounts(e, monthNum, cur))
    .reduce((s,e)=> s + (e.ot[monthNum]||0), 0);
}
function wlbXlsTotalOff(monthNum, dept) {
  const cur = currentProjectMap();
  return Object.values(WLB_XLS.employees)
    .filter(e => (!dept || dept==='__all__' || e.dept===dept) && wlbCounts(e, monthNum, cur))
    .reduce((s,e)=> s + (e.off[monthNum]||0), 0);
}
// Nhóm Quý theo QUÝ LỊCH, không chồng lấp: Q1=T1-3, Q2=T4-6, Q3=T7-9, Q4=T10-12.
function wlbXlsQuarterGroups() {
  const months = wlbXlsMonthsWithData();
  const groups = [];
  for (let q = 1; q <= 4; q++) {
    const ms = [3*q-2, 3*q-1, 3*q].filter(m => months.includes(m));
    if (ms.length) groups.push({ key:'Q'+q, label:`Quý ${q} (${MONTH_NAMES_VI[3*q-3]}–${MONTH_NAMES_VI[3*q-1]})`, months: ms });
  }
  return groups;
}
// Trả về danh sách "mk" (định dạng YYYY-MM) tương ứng các tháng có dữ liệu trong WLB_XLS —
// để gộp vào allMks của trang WLB, đảm bảo dropdown tháng vẫn hiện đủ dù người dùng CHỈ
// upload file Excel WLB (chưa có dữ liệu OT/Off Day nào khác).
// Danh sách tháng hiển thị ở trang WLB: nếu đã upload Excel WLB thì CHỈ các tháng có trong file
// (tháng chưa có data như 10-11-12 không hiện); chưa có Excel thì dùng dữ liệu OT/Off cũ.
function wlbAllMks() {
  if (Object.keys(WLB_XLS.employees||{}).length && wlbXlsMks().length) return wlbXlsMks().sort();
  return [...new Set([...Object.keys(OFF_DB),...Object.keys(DB)])].sort();
}
function wlbXlsMks() {
  return wlbXlsMonthsWithData().map(m => `${WLB_XLS.year}-${String(m).padStart(2,'0')}`);
}
// Kiểm tra "đã có dữ liệu Off Day cho tháng này chưa" — tính cả 2 nguồn (OFF_DB cũ hoặc
// WLB_XLS mới) để không báo nhầm "chưa có Off Day" khi dữ liệu thực ra đến từ file Excel WLB.
function hasOffDataForMk(mk) {
  if (OFF_DB[mk]) return true;
  const monthNum = parseInt(String(mk).split('-')[1], 10);
  return Object.keys(WLB_XLS.employees).length > 0 && wlbXlsMonthsWithData().includes(monthNum);
}

// Lấy tổng số ngày Off cho 1 tháng, 1 phòng ban.
// Hỗ trợ cả 2 format: offTotal (monthly summary) và days[] (daily format cũ).
// "Toàn công ty" cho riêng mục WLB = tổng CHỈ 2 phòng HCM-EC + S-ED (không phải '__all__' — vì WLB
// giờ không tính cho các phòng khác nữa, nên "công ty" ở đây nghĩa là tổng của đúng 2 phòng này).
function getWlbCompanyOT(mk) { return WLB_ALLOWED_DEPTS.reduce((s,d) => s + getTotalOT(mk, d), 0); }
function getWlbCompanyOff(mk) { return WLB_ALLOWED_DEPTS.reduce((s,d) => s + getOffDays(mk, d), 0); }

function getOffDays(mk, deptFilter) {
  // Ưu tiên dữ liệu từ file Excel WLB (OT List + Off-Day List) nếu đã upload — vì đây là
  // nguồn ĐÚNG THÁNG DƯƠNG LỊCH khớp chính xác với OT cùng file, tránh lệch ngày so với
  // cách tính cũ (Off Day theo tháng dương lịch nhưng OT theo chu kỳ lương 16→15).
  const monthNum = parseInt(String(mk).split('-')[1], 10);
  if (Object.keys(WLB_XLS.employees).length && wlbXlsMonthsWithData().includes(monthNum)) {
    return Math.round(wlbXlsTotalOff(monthNum, deptFilter)*60)/60;
  }
  const m = OFF_DB[mk]; if (!m) return 0;
  const names = (deptFilter && deptFilter !== '__all__') ? (m.depts[deptFilter] || []) : m.names;
  return names.reduce((s, n) => {
    const e = m.employees[n]; if (!e) return s;
    return s + (typeof e.offTotal === 'number' ? e.offTotal : (Array.isArray(e.days) ? e.days.length : 0));
  }, 0);
}

function getTotalOT(mk, deptFilter) {
  // Ưu tiên OT từ file Excel WLB (cùng nguồn với Off Day, cùng tháng dương lịch) nếu đã upload.
  const monthNum = parseInt(String(mk).split('-')[1], 10);
  if (Object.keys(WLB_XLS.employees).length && wlbXlsMonthsWithData().includes(monthNum)) {
    return Math.round(wlbXlsTotalOT(monthNum, deptFilter)*60)/60;
  }
  if (!DB[mk]) return 0;
  // Ưu tiên getTotals (theo period/snapshot) khi có; nếu tháng chưa có snapshot thì
  // fallback totalOf trực tiếp — tránh WLB Tháng ra 0h dù So sánh OT vẫn hiện số tháng đó.
  const fromPeriods = getTotals(mk, deptFilter === '__all__' ? '__all__' : deptFilter);
  if (fromPeriods.length) {
    return fromPeriods.reduce((a, b) => a + b.total, 0);
  }
  const m = DB[mk];
  const names = (deptFilter && deptFilter !== '__all__')
    ? m.names.filter(n => m.employees[n]?.dept === deptFilter)
    : m.names;
  return names.reduce((s, n) => s + totalOf(m.employees[n] || {}), 0);
}

function clearOffDay() {
  if (!requireAdmin('xoá dữ liệu Off Day')) return;
  if (!confirm('Xóa toàn bộ dữ liệu Off Day? Không thể khôi phục!')) return;
  OFF_DB = {};
  saveOffDB();
  renderWlbSummary();
  if (document.getElementById('pg-wlb')?.classList.contains('show')) renderWlb();
  toast('Đã xóa toàn bộ dữ liệu Off Day');
}

function renderWlbSummary() {
  const keys = Object.keys(OFF_DB).sort();
  // Cập nhật summary ở trang WLB (info-bar nhỏ phía trên)
  const wlbEl = document.getElementById('offDaySummary');
  if (wlbEl) {
    if (!keys.length) {
      wlbEl.innerHTML = `<div style="font-size:12px;color:var(--text2);background:var(--amber-bg);border-radius:var(--radius);padding:10px 14px;border-left:3px solid var(--amber)">
        ⚠️ Chưa có dữ liệu Off Day — vào <button onclick="goPage('settings')" style="background:none;border:none;color:var(--accent);font-weight:600;cursor:pointer;font-size:12px;padding:0;text-decoration:underline">Cài đặt → Upload file Off Day</button> để bắt đầu tính WLB.
      </div>`;
    } else {
      wlbEl.innerHTML = `<div style="font-size:12px;color:var(--text2);background:var(--green-bg);border-radius:var(--radius);padding:10px 14px;border-left:3px solid var(--green)">
        ✅ Dữ liệu Off Day: <strong style="color:var(--text)">${keys.map(fmtMK).join(', ')}</strong>
      </div>`;
    }
  }
  // Cập nhật danh sách tháng ở Cài đặt
  const settEl = document.getElementById('offDayMonths');
  if (settEl) {
    settEl.textContent = keys.length
      ? `Đã có Off Day cho: ${keys.map(fmtMK).join(', ')}`
      : 'Chưa có dữ liệu Off Day nào.';
  }
}

// Ngưỡng đổi từ 10 xuống 0.1 để KHỚP LẠI đúng với công thức mới (đã bỏ nhân ×100 ở wlbRatio) —
// ngưỡng "10%" trước đây thực chất là tỷ lệ 0.10, nên giờ công thức không nhân 100 nữa thì ngưỡng
// ĐỔI LẠI THÀNH % THẬT (nhân ×100) — trước đó dùng tỷ lệ thô (không nhân) để số dễ đọc hơn, nhưng
// lại gây LỆCH PHA khó hiểu: giá trị hiển thị kiểu "0.18%" so với ngưỡng ghi "10%" khiến người đọc
// hiểu NHẦM là Không đạt (vì 0.18 << 10 theo cảm quan %), dù thực chất so sánh nội bộ vẫn đúng.
// Nhân lại ×100 để CẢ giá trị và ngưỡng cùng nằm trên 1 thang đo % thống nhất, tránh hiểu sai kết
// quả. Trường hợp phòng ban có OT quá thấp gây % nhảy vọt bất thường (VD: OT=5h → 1150%) đã được
// xử lý riêng bằng cảnh báo "OT quá thấp" bên dưới (wlbDisplayWithWarn), không cần thu nhỏ thang đo.
// NGƯỠNG THAY ĐỔI THEO THỜI GIAN: từ tháng 10/2026 trở đi (Quý 4: Oct–Dec) áp dụng ngưỡng MỚI 15% —
// 3 quý trước (Q1–Q3, đến hết tháng 9/2026) vẫn giữ ngưỡng CŨ 10%, để không làm thay đổi ngược
// kết quả Đạt/Không đạt đã đánh giá cho các tháng trước đây. Công thức tính % (wlbRatio) giữ
// nguyên không đổi — chỉ đổi mốc so sánh.
const WLB_THRESHOLD_CHANGE_MK = '2026-10'; // từ tháng này (bao gồm) trở đi dùng ngưỡng mới
function getWlbThreshold(mk) {
  if (!mk) return 15; // không rõ tháng nào (VD: hiển thị chung) → mặc định dùng ngưỡng mới nhất
  return mk >= WLB_THRESHOLD_CHANGE_MK ? 15 : 10;
}
const WLB_THRESHOLD = 15; // % thật, ÁP DỤNG CHO THÁNG HIỆN TẠI TRỞ ĐI — dùng getWlbThreshold(mk) ở nơi cần biết đúng theo từng tháng/quý cụ thể
function wlbRatio(off, ot) { return ot ? Math.round((off/ot)*1000)/10 : null; }
function wlbColor(v, mk) { const th = getWlbThreshold(mk); return v===null?'var(--text3)':v>th?'var(--green)':'var(--red)'; }
function wlbBadge(v, mk) { const th = getWlbThreshold(mk); return v===null?'<span style="color:var(--text3)">—</span>':v>th?'<span class="badge bo">✅ Đạt</span>':'<span class="badge bd">⚠️ Không đạt</span>'; }
function wlbDisplay(v) { return (v===null||v===undefined) ? '—' : v+'%'; }
// Ngưỡng OT tối thiểu để WLB% được coi là "đại diện" — dưới mức này, mẫu số (OT) quá nhỏ khiến
// tỷ lệ dễ lệch cao bất thường (VD: OT=5h, Off=57.5h → 11.5, vẫn hợp lý hơn hẳn cách tính cũ
// nhưng vẫn cần lưu ý vì OT quá ít không đủ đại diện) dù công thức tính hoàn toàn đúng.
// KHÔNG ẩn số (vẫn hiện đúng số đã tính) — chỉ thêm cảnh báo để người xem biết số liệu này chưa
// đủ đại diện, tránh hiểu nhầm phòng ban "mất cân bằng nghiêm trọng" khi thực ra chỉ vì họ hầu
// như không phát sinh OT.
const WLB_LOW_OT_THRESHOLD = 10;
function wlbDisplayWithWarn(v, ot) {
  const base = wlbDisplay(v);
  if (ot !== undefined && ot !== null && ot < WLB_LOW_OT_THRESHOLD && v !== null) {
    return `${base} <span title="OT quá thấp (${fmtH(ot)}) — số liệu không đại diện" style="cursor:help;color:var(--amber)">⚠️</span>`;
  }
  return base;
}

// Gộp dữ liệu OT + Off Day theo TỪNG NHÂN VIÊN cho 1 danh sách tháng (mks) — khớp theo Staff Code
// (nếu cả 2 nguồn đều có mã), fallback theo tên nếu thiếu mã. Trả về mảng đã tính WLB, sắp xếp
// NV không đạt (WLB cao nhất) lên đầu để quản lý dễ xem ai cần chú ý trước.
function buildEmployeeWlbRows(mks, deptFilter, searchTerm) {
  const rowsMap = {};
  const hasXls = Object.keys(WLB_XLS.employees).length > 0;
  mks.forEach(mk => {
    const monthNum = parseInt(String(mk).split('-')[1], 10);
    const useXlsForThisMonth = hasXls && wlbXlsMonthsWithData().includes(monthNum);

    if (useXlsForThisMonth) {
      // Nguồn ĐÚNG (Excel WLB) cho tháng này — cả OT và Off Day cùng khớp 1 nguồn, 1 khoảng thời gian.
      const curW = currentProjectMap();
      Object.values(WLB_XLS.employees).forEach(e => {
        if (!wlbCounts(e, monthNum, curW)) return;
        const key = e.code ? ('C:'+e.code) : ('N:'+e.name);
        if (!rowsMap[key]) rowsMap[key] = { name:e.name, code:e.code||'', dept:e.dept||'', ot:0, off:0 };
        rowsMap[key].ot += (e.ot[monthNum]||0);
        rowsMap[key].off += (e.off[monthNum]||0);
        if (!rowsMap[key].dept && e.dept) rowsMap[key].dept = e.dept;
        if (e.code && !rowsMap[key].code) rowsMap[key].code = e.code;
      });
      return;
    }

    // Fallback: nguồn cũ (DB theo chấm công hàng ngày + OFF_DB theo tháng dương lịch riêng).
    if (DB[mk]) {
      DB[mk].names.forEach(n => {
        const e = DB[mk].employees[n]; if (!e) return;
        const key = e.staffCode ? ('C:'+e.staffCode) : ('N:'+n);
        if (!rowsMap[key]) rowsMap[key] = { name:n, code:e.staffCode||'', dept:e.dept||'', ot:0, off:0 };
        rowsMap[key].ot += totalOf(e);
        if (!rowsMap[key].dept && e.dept) rowsMap[key].dept = e.dept;
        if (e.staffCode && !rowsMap[key].code) rowsMap[key].code = e.staffCode;
      });
    }
    if (OFF_DB[mk]) {
      OFF_DB[mk].names.forEach(n => {
        const e = OFF_DB[mk].employees[n]; if (!e) return;
        const key = e.code ? ('C:'+e.code) : ('N:'+n);
        if (!rowsMap[key]) rowsMap[key] = { name:n, code:e.code||'', dept:e.dept||'', ot:0, off:0 };
        rowsMap[key].off += (typeof e.offTotal === 'number' ? e.offTotal : 0);
        if (!rowsMap[key].dept && e.dept) rowsMap[key].dept = e.dept;
        if (e.code && !rowsMap[key].code) rowsMap[key].code = e.code;
      });
    }
  });
  let rows = Object.values(rowsMap);
  if (deptFilter && deptFilter !== '__all__') rows = rows.filter(r => r.dept === deptFilter);
  if (searchTerm) {
    const q = searchTerm.trim().toLowerCase();
    if (q) rows = rows.filter(r => r.name.toLowerCase().includes(q) || (r.code||'').toLowerCase().includes(q));
  }
  rows.forEach(r => { r.wlb = wlbRatio(r.off, r.ot); r.ot = Math.round(r.ot*60)/60; r.off = Math.round(r.off*60)/60; });
  rows.sort((a,b) => {
    if (a.wlb===null && b.wlb===null) return a.name.localeCompare(b.name);
    if (a.wlb===null) return 1;
    if (b.wlb===null) return -1;
    return b.wlb - a.wlb; // WLB cao (không đạt) lên đầu
  });
  return rows;
}

function renderEmployeeWlbTable(theadId, tbodyId, rows, refMk) {
  document.getElementById(theadId).innerHTML =
    `<tr><th>Staff Code</th><th>Nhân viên</th><th>Phòng ban</th><th>Tổng OT (h)</th><th>Off Day (ngày)</th><th>WLB = off÷OT</th><th>Kết quả</th></tr>`;
  document.getElementById(tbodyId).innerHTML = rows.map(r => `<tr>
    <td style="font-family:var(--font-mono);font-size:11px;color:var(--text2)">${r.code||'—'}</td>
    <td style="font-weight:500">${r.name}</td>
    <td style="color:var(--text2)">${r.dept||'—'}</td>
    <td style="font-family:var(--font-mono)">${fmtH(r.ot)}</td>
    <td style="font-family:var(--font-mono)">${r.off}</td>
    <td style="font-family:var(--font-mono);font-weight:700;color:${wlbColor(r.wlb, refMk)}" title="${r.ot===0 ? 'Không có OT trong kỳ này nên không tính được tỷ lệ WLB (chia cho 0)' : ''}">${r.ot===0?'N/A':wlbDisplay(r.wlb)}</td>
    <td>${r.ot===0 ? '<span style="color:var(--text3);font-size:11.5px" title="NV không phát sinh OT trong kỳ này — không có cơ sở để đánh giá WLB">— (không có OT)</span>' : wlbBadge(r.wlb, refMk)}</td></tr>`).join('') ||
    '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text2)">Không tìm thấy nhân viên phù hợp.</td></tr>';
}

// Refresh NHẸ — chỉ cập nhật lại BẢNG nhân viên (không đụng tới biểu đồ) — dùng cho ô tìm kiếm/lọc,
// để gõ tìm kiếm không bị giật/lag do phải phá-dựng lại toàn bộ Chart.js mỗi lần gõ phím.
function refreshWlbEmpTableMonth() {
  const selMk = document.getElementById('wlbMonthSel')?.value;
  if (!selMk) return;
  const df = document.getElementById('wlbEmpMonthDept')?.value || '__all__';
  const q = document.getElementById('wlbEmpMonthSearch')?.value || '';
  renderEmployeeWlbTable('wlbEmpMonthTHead', 'wlbEmpMonthTBody', buildEmployeeWlbRows([selMk], df, q), selMk);
}
function refreshWlbEmpTableQtr() {
  const selQk = document.getElementById('wlbQtrSel')?.value;
  if (!selQk) return;
  const allMks  = wlbAllMks();
  const mks = allMks.filter(mk => quarterKeyOf(mk) === selQk);
  const df = document.getElementById('wlbEmpQtrDept')?.value || '__all__';
  const q = document.getElementById('wlbEmpQtrSearch')?.value || '';
  renderEmployeeWlbTable('wlbEmpQtrTHead', 'wlbEmpQtrTBody', buildEmployeeWlbRows(mks, df, q), mks[mks.length-1]);
}

// Đối soát OT: Excel WLB (tháng dương lịch) vs DB chấm công (chu kỳ 16→15, key = tháng của ngày 15)
function renderWlbRecon(mks) {
  const body = document.getElementById('wlbReconBody'); if (!body) return;
  const rows = [];
  mks.forEach(mk => {
    const mn = parseInt(mk.split('-')[1], 10);
    WLB_ALLOWED_DEPTS.forEach(d => {
      const curR = currentProjectMap();
      const ex = Object.values(WLB_XLS.employees || {}).filter(e => e.dept === d && (e.ot[mn]||0) > 0 && wlbCounts(e, mn, curR));
      const exOt = ex.reduce((s,e) => s + (e.ot[mn]||0), 0);
      const m = DB[mk];
      let dbOt = null, dbCodes = new Set();
      if (m && m.employees) {
        dbOt = 0;
        (m.names || []).forEach(n => { const e = m.employees[n]; if (e && e.dept === d) { const t = totalOf(e); if (t > 0) { dbOt += t; if (e.staffCode) dbCodes.add(String(e.staffCode)); } } });
      }
      const exCodes = new Set(ex.map(e => String(e.code)));
      const onlyEx = [...exCodes].filter(c => !dbCodes.has(c)).length;
      const onlyDb = [...dbCodes].filter(c => !exCodes.has(c)).length;
      const diff = dbOt === null ? null : exOt - dbOt;
      rows.push(`<tr><td>${fmtMK(mk)}</td><td>${d}</td><td style="text-align:right;font-family:var(--font-mono)">${(Math.round(exOt*10)/10).toLocaleString()}</td>
        <td style="text-align:right;font-family:var(--font-mono)">${dbOt === null ? '<span style="color:var(--text3)">chưa có data</span>' : (Math.round(dbOt*10)/10).toLocaleString()}</td>
        <td style="text-align:right;font-family:var(--font-mono);font-weight:600;color:${diff === null ? 'var(--text3)' : (Math.abs(diff) < 0.5 ? 'var(--green,#2e7d32)' : '#C0392B')}">${diff === null ? '—' : (diff > 0 ? '+' : '') + (Math.round(diff*10)/10).toLocaleString()}</td>
        <td style="text-align:right;font-family:var(--font-mono)">${dbOt === null ? '—' : onlyEx}</td><td style="text-align:right;font-family:var(--font-mono)">${dbOt === null ? '—' : onlyDb}</td></tr>`);
    });
  });
  body.innerHTML = rows.join('') || '<tr><td colspan="7" style="text-align:center;padding:16px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
}

function renderWlb() { renderWlbCore(); periodRelabel('wlb-quarter', wlbTab === 'year'); }
function renderWlbCore() {
  try { mergeAliasProjects(); } catch (e) { console.warn(e); }
  const allMks  = wlbAllMks();
  try { renderWlbRecon(allMks); } catch(e) { console.warn('recon', e); }
  const allDepts = getAllDeptsForWlb();
  const THRESHOLD = WLB_THRESHOLD; // dùng cho đường tham chiếu trên biểu đồ (đơn giản hoá — biểu đồ trải nhiều tháng nên dùng 1 mốc chung là ngưỡng mới nhất); bảng chi tiết/KPI dùng đúng ngưỡng theo từng tháng qua getWlbThreshold()
  const EMPTY = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text2)">Chưa có dữ liệu. Upload file OT và Off Day để bắt đầu.</td></tr>';

  // Shared bar chart options (1 tháng/quý đang chọn)
  const barOpts = (yTitle) => ({
    responsive:true, maintainAspectRatio:false, layout:{padding:{top:24,right:12}},
    plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:8}},
      barValueLabels:{on:true,},
      tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${c.raw}`}} },
    scales:{
      x:{grid:{display:false}, ticks:{font:{size:10}}},
      y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}},
         title:{display:true, text:yTitle, font:{size:10}}, min:0} }
  });

  // Shared line chart options (so sánh nhiều kỳ)
  const lineOpts = () => ({
    responsive:true, maintainAspectRatio:false, layout:{padding:{top:6,right:12}},
    plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:8}},
      tooltip:{callbacks:{label:c=>c.raw!==null?` ${c.dataset.label}: ${c.raw}%`:` ${c.dataset.label}: —`}} },
    scales:{
      x:{grid:{display:false}, ticks:{font:{size:10}}},
      // SỬA: nhãn trục cũ "(off÷OT)" không rõ là % khiến dễ hiểu nhầm sang so sánh giờ. Đồng thời
      // bỏ suggestedMax cố định quá thấp (15) — WLB% thực tế thường vượt 50-100%+, giới hạn thấp
      // khiến đường biểu đồ bị cắt/dồn lên đỉnh trông rối mắt. Để Chart.js tự co giãn theo dữ liệu.
      y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}, callback:v=>v+'%'},
         title:{display:true, text:'WLB (%)', font:{size:10}}, min:0} }
  });

  if (wlbTab === 'month') {
    // ── Populate month selector ──
    // Tôn trọng lựa chọn của user (June/July/August...). Chỉ auto-chọn tháng có Off Day
    // khi lần đầu vào / prevMk không còn trong list — KHÔNG được kéo ngược selection khi
    // user chủ động đổi tháng (dù tháng đó chưa có Off Day).
    const sel = document.getElementById('wlbMonthSel');
    const prevMk = sel.value;
    const withOff = allMks.filter(mk => hasOffDataForMk(mk));
    const withBoth = withOff.filter(mk => DB[mk]);
    sel.innerHTML = allMks.map(mk=>`<option value="${mk}">${fmtMK(mk)}${hasOffDataForMk(mk)?'':' ⚠️ (chưa có Off Day / no Off Day yet)'}</option>`).join('') || '<option value="">— Chưa có dữ liệu / No data —</option>';
    if (prevMk && allMks.includes(prevMk)) {
      sel.value = prevMk;
    } else {
      sel.value = (withBoth.length ? withBoth : withOff).slice(-1)[0]
        || allMks[allMks.length - 1]
        || '';
    }
    const selMk = sel.value;
    const labelEl = document.getElementById('wlbMonthSelLabel');
    if (labelEl) labelEl.textContent = selMk ? fmtMK(selMk) : '';

    // ── KPI tháng đang chọn ──
    // Sửa lỗi: trước đây chỉ check OFF_DB (nguồn cũ), bỏ sót hoàn toàn dữ liệu từ file Excel WLB
    // (WLB_XLS) — khiến báo sai "chưa có Off Day" dù đã upload đủ file OT List + Off-Day List.
    const hasOffForMonth = hasOffDataForMk(selMk);
    const totalOff = selMk ? Math.round(getOffDays(selMk,'__all__')) : 0;
    const totalOT  = selMk ? Math.round(getTotalOT(selMk,'__all__')) : 0;
    const ratio = wlbRatio(totalOff, totalOT);
    const ok = ratio !== null && ratio > getWlbThreshold(selMk);
    const otherOffHint = withOff.length
      ? ` · Có Off Day ở: ${withOff.map(fmtMK).join(', ')}`
      : '';
    document.getElementById('wlbMetrics').innerHTML = !selMk ? '' : !hasOffForMonth ? `
      <div class="mc"><div class="ml">Ngày nghỉ (off)</div><div class="mv">—</div><div class="ms">Chưa có Off Day tháng này</div></div>
      <div class="mc"><div class="ml">Tổng OT</div><div class="mv">${fmtH(totalOT)}</div><div class="ms">${fmtMK(selMk)} · toàn công ty</div></div>
      <div class="mc amber"><div class="ml">WLB = off ÷ OT</div><div class="mv">—</div><div class="ms">⚠️ Chưa có Off Day cho ${fmtMK(selMk)}${otherOffHint}</div></div>` : `
      <div class="mc"><div class="ml">Ngày nghỉ (off)</div><div class="mv">${totalOff}</div><div class="ms">${fmtMK(selMk)} · toàn công ty</div></div>
      <div class="mc"><div class="ml">Tổng OT</div><div class="mv">${fmtH(totalOT)}</div><div class="ms">${fmtMK(selMk)} · toàn công ty</div></div>
      <div class="mc ${ok?'green':'red'}"><div class="ml">WLB = off ÷ OT</div><div class="mv">${wlbDisplayWithWarn(ratio, totalOT)}</div><div class="ms">${ok?`✅ Đạt (>${getWlbThreshold(selMk)}%)`:`⚠️ Không đạt (≤${getWlbThreshold(selMk)}%)`}</div></div>`;

    // ── Cột ngang: Tổng OT từng phòng ban — thay doughnut hay bị trắng ──
    const projLbl = document.getElementById('wlbProjMonthLabel');
    if (projLbl) projLbl.textContent = selMk ? fmtMK(selMk) : '';
    if (selMk && allDepts.length) {
      const projData = allDepts.map(d => Math.round(getTotalOT(selMk,d)));
      const projCanvas = document.getElementById('cWlbProjPie');
      const projWrap = projCanvas?.parentElement;
      if (projWrap) projWrap.style.height = Math.max(220, allDepts.length * 36 + 48) + 'px';
      const projMax = Math.max(10, ...projData, 0);
      safeMakeChart(WLB_CH, killWlbChart, 'cWlbProjPie', projCanvas, {
        type:'bar',
        data:{ labels: allDepts, datasets:[{
          label: 'Tổng OT (h)',
          data: projData,
          backgroundColor: allDepts.map((_,i)=>DEPT_COLORS[i%DEPT_COLORS.length]),
          borderWidth:0, borderRadius:4
        }] },
        options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false,
          layout:{ padding:{ right:48, top:4, bottom:4, left:4 } },
          plugins:{ legend:{display:false}, barValueLabels:{on:true, suffix:'h' },
            tooltip:{callbacks:{label:c=>` ${c.label}: ${fmtH(c.raw)}`}} },
          scales:{
            x:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}}, min:0, max: projMax * 1.15 },
            y:{ grid:{display:false}, ticks:{font:{size:11}} }
          }
        }
      });
    } else {
      killWlbChart('cWlbProjPie');
    }

    // ── Biểu đồ 1: WLB tháng đang chọn ──
    // Luôn cho đổi tháng. Tháng chưa có Off Day → empty-state (không reset dropdown).
    // Tháng có Off Day → vẽ chart giống tab Quý.
    killWlbChart('cWlbMonth');
    const wlbMonthEmpty = document.getElementById('cWlbMonthEmpty');
    const wlbMonthCanvas = document.getElementById('cWlbMonth');
    const wlbMonthWrap = document.getElementById('cWlbMonthWrap');
    if (hasOffForMonth && selMk && allDepts.length) {
      if (wlbMonthEmpty) wlbMonthEmpty.style.display = 'none';
      if (wlbMonthWrap) wlbMonthWrap.style.display = 'block';
      if (wlbMonthCanvas) wlbMonthCanvas.style.display = 'block';
      const otData  = allDepts.map(d => Math.round(getTotalOT(selMk,d)));
      const offData = allDepts.map(d => Math.round(getOffDays(selMk,d)));
      const wlbData = allDepts.map((d,i) => wlbRatio(offData[i], otData[i]));
      const otMax  = Math.max(10, ...otData);
      const offMax = Math.max(5, ...offData);
      const wlbMax = Math.max(12, THRESHOLD * 1.5, ...wlbData.filter(v => v !== null && !Number.isNaN(v)));
      safeMakeChart(WLB_CH, killWlbChart, 'cWlbMonth', wlbMonthCanvas, {
        type:'bar',
        data:{ labels: allDepts,
          datasets:[
            { label:'Tổng OT (h)', data:otData, backgroundColor:'rgba(45,108,223,0.7)', borderColor:'#2D6CDF', borderWidth:1, borderRadius:4, yAxisID:'y' },
            { label:'Off Day (ngày)', data:offData, backgroundColor:'rgba(31,157,85,0.7)', borderColor:'#1F9D55', borderWidth:1, borderRadius:4, yAxisID:'yOff' },
            { type:'line', label:'WLB (off÷OT)', data:wlbData, yAxisID:'y2',
              borderColor:'#C0392B', backgroundColor:'transparent', tension:.3, borderWidth:2, pointRadius:5, spanGaps:true }
          ]},
        options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:10,right:12}},
          plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:8}},
            tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${c.raw}${c.datasetIndex<2?'%':'%  ('+((c.raw??'—')>THRESHOLD?'Đạt':'Không đạt')+')'}`}} },
          scales:{
            x:{grid:{display:false}, ticks:{font:{size:10}}},
            y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}}, position:'left', min:0, max: otMax,
               title:{display:true, text:'Tổng OT (giờ)', font:{size:10}, color:'#2D6CDF'}},
            yOff:{grid:{display:false}, ticks:{font:{size:10}}, position:'right', min:0, max: offMax,
               title:{display:true, text:'Off Day (ngày)', font:{size:10}, color:'#1F9D55'}},
            y2:{grid:{display:false}, ticks:{font:{size:10}}, position:'right', offset:true,
               title:{display:true, text:'WLB (off÷OT)', font:{size:10}, color:'#C0392B'}, min:0, max: wlbMax} }}
      });
    } else {
      if (wlbMonthEmpty) {
        wlbMonthEmpty.style.display = 'flex';
        wlbMonthEmpty.innerHTML = withOff.length
          ? `Tháng <strong>${selMk ? fmtMK(selMk) : '—'}</strong> chưa có Off Day. Các tháng có Off Day: <strong>${withOff.map(fmtMK).join(', ')}</strong> — chọn tháng đó trên dropdown, hoặc upload thêm Off Day cho tháng này.`
          : `Chưa có dữ liệu Off Day — vào <button type="button" onclick="goPage('settings')" style="background:none;border:none;color:var(--accent);font-weight:600;cursor:pointer;font-size:13px;padding:0;text-decoration:underline">Cài đặt → Upload Off Day</button>.`;
      }
      if (wlbMonthWrap) wlbMonthWrap.style.display = 'none';
      else if (wlbMonthCanvas) wlbMonthCanvas.style.display = 'none';
    }

    // ── Biểu đồ mới: WLB từng dự án (HCM-EC) — tháng đang chọn ──
    const wlbProjLbl = document.getElementById('wlbProjMonthSelLabel');
    if (wlbProjLbl) wlbProjLbl.textContent = selMk ? fmtMK(selMk) : '';
    if (selMk) {
      const monthNumP = parseInt(selMk.split('-')[1], 10);
      const allEcProjects = wlbProjectList([monthNumP]);
      const projEntries = allEcProjects.map(proj => {
        const w = getProjectWlbForMonth('HCM-EC', proj, monthNumP);
        return { name: projShort(proj) + (w.wlb == null ? ' (chưa có OT)' : ''), value: w.wlb == null ? 0 : w.wlb };
      });
      // Thông báo rõ nguyên nhân khi rỗng — tránh để trắng trơn khiến người dùng tưởng bị lỗi/mất
      // dữ liệu, trong khi thực ra chỉ đơn giản là tháng đang xem chưa có dữ liệu Excel WLB.
      const emptyElP = document.getElementById('cWlbProjMonthEmpty');
      if (emptyElP) {
        if (!allEcProjects.length) {
          emptyElP.textContent = 'Chưa có dự án nào trong nhóm HCM-EC (vào Action Plan để tạo/gán dự án). / No projects in HCM-EC group yet (go to Action Plan to create/assign).';
        } else if (!wlbXlsMonthsWithData().includes(monthNumP)) {
          emptyElP.textContent = `Chưa có dữ liệu Excel WLB cho ${fmtMK(selMk)} — ${isAdmin() ? 'vào Cài đặt upload lại file Excel WLB có đủ tháng này, rồi bấm Đồng bộ.' : 'nhờ Admin upload file Excel WLB có đủ tháng này và bấm Đồng bộ lên Sheet, sau đó bấm Update data lại.'} / No WLB Excel data for ${fmtMK(selMk)} yet.`;
        } else {
          emptyElP.textContent = 'Chưa có dữ liệu dự án đủ để tính WLB cho tháng này. / Not enough project data to calculate WLB for this month.';
        }
      }
      renderGenericProjectBarChart(WLB_CH, killWlbChart, 'cWlbProjMonth',
        document.getElementById('cWlbProjMonth'), emptyElP,
        projEntries, '', '#6B4FA0');
    }

    // ── Biểu đồ 2: Line — WLB các tháng, từng phòng ban ──
    // Chỉ dùng tháng ĐÃ CÓ Off Day (khớp với bảng bên dưới) — tránh vẽ đường WLB=0 giả cho tháng
    // chưa upload Off Day (trước đây dùng allMks khiến đường kẻ bị kéo về 0 sai lệch).
    killWlbChart('cWlbMonthCmp');
    const cmpMks = allMks.filter(mk => hasOffDataForMk(mk));
    document.getElementById('wlbMonthCmpLeg').innerHTML =
      allDepts.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('');
    const cmpEmptyEl = document.getElementById('cWlbMonthCmpEmpty');
    const cmpCanvasEl = document.getElementById('cWlbMonthCmp');
    if (cmpMks.length && allDepts.length) {
      if (cmpEmptyEl) cmpEmptyEl.style.display = 'none';
      if (cmpCanvasEl) cmpCanvasEl.style.display = 'block';
      safeMakeChart(WLB_CH, killWlbChart, 'cWlbMonthCmp', cmpCanvasEl, {
        type:'line',
        data:{ labels: cmpMks.map(fmtMK),
          datasets:[
            ...allDepts.map((d,i)=>({
              label:d,
              data: cmpMks.map(mk=>wlbRatio(getOffDays(mk,d), getTotalOT(mk,d))),
              borderColor:DEPT_COLORS[i%DEPT_COLORS.length], backgroundColor:'transparent',
              tension:.3, borderWidth:2, pointRadius:4, spanGaps:true
            })),
            { label:`Ngưỡng ${THRESHOLD}%`, data:cmpMks.map(()=>THRESHOLD),
              borderColor:'#C0392B', borderDash:[6,4], borderWidth:1.5, pointRadius:0, backgroundColor:'transparent' }
          ]},
        options: lineOpts()
      });
    } else {
      if (cmpEmptyEl) cmpEmptyEl.style.display = 'flex';
      if (cmpCanvasEl) cmpCanvasEl.style.display = 'none';
    }

    // ── Bảng: Tổng OT + Off Day + WLB theo tháng × phòng ban ──
    // Chỉ hiển thị các tháng ĐÃ CÓ ĐỦ dữ liệu Off Day upload (bỏ qua tháng chỉ có OT mà chưa
    // có Off Day, tránh hiện dòng "0 ngày nghỉ / 0 WLB / Đạt" gây hiểu lầm là đã đạt chuẩn).
    document.getElementById('wlbMonthTHead').innerHTML =
      `<tr><th>Tháng<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Month</i></th><th>Phòng ban</th><th>Tổng OT (h)</th><th>Off Day (ngày)</th><th>WLB = off÷OT</th><th>Kết quả</th></tr>`;
    const rows = [];
    // Đảo ngược thứ tự — tháng mới nhất (vừa update) nằm TRÊN CÙNG, theo đúng yêu cầu
    // (VD: Tháng 8 → Tháng 7 → Tháng 6...) thay vì cũ nhất lên đầu như trước.
    const mksWithOff = allMks.filter(mk => hasOffDataForMk(mk)).reverse();
    mksWithOff.forEach(mk => {
      // Dòng tổng công ty
      const coOT = Math.round(getWlbCompanyOT(mk)); const coOff = Math.round(getWlbCompanyOff(mk));
      if (coOT || coOff) {
        const v = wlbRatio(coOff, coOT);
        rows.push(`<tr style="background:var(--bg2)">
          <td style="font-weight:600${mk===selMk?';color:var(--accent)':''}">${fmtMK(mk)}${mk===selMk?' ◀':''}</td>
          <td style="font-weight:600">🏢 Toàn công ty</td>
          <td style="font-family:var(--font-mono);font-weight:700">${fmtH(coOT)}</td>
          <td style="font-family:var(--font-mono);font-weight:700">${coOff}</td>
          <td style="font-family:var(--font-mono);font-weight:700;color:${wlbColor(v,mk)}">${wlbDisplayWithWarn(v, coOT)}</td>
          <td>${wlbBadge(v,mk)}</td></tr>`);
      }
      // Dòng từng phòng ban
      allDepts.forEach(d => {
        const ot = Math.round(getTotalOT(mk,d)); const off = Math.round(getOffDays(mk,d));
        if (!ot && !off) return;
        const v = wlbRatio(off, ot);
        const boxId = `wlbProjBox_m_${mk.replace(/[^a-zA-Z0-9]/g,'_')}`;
        const expandBtn = d === 'HCM-EC' ? projectExpandButtonHtml(boxId) : '';
        rows.push(`<tr>
          <td style="color:var(--text3);font-size:11px;padding-left:18px">${fmtMK(mk)}</td>
          <td>${wlbDeptLabel(d)}${expandBtn}</td>
          <td style="font-family:var(--font-mono)">${fmtH(ot)}</td>
          <td style="font-family:var(--font-mono)">${off}</td>
          <td style="font-family:var(--font-mono);font-weight:700;color:${wlbColor(v,mk)}">${wlbDisplayWithWarn(v, ot)}</td>
          <td>${wlbBadge(v,mk)}</td></tr>`);
        if (d === 'HCM-EC') {
          const monthNum = parseInt(mk.split('-')[1], 10);
          const projRows = wlbProjectList([monthNum]).map(proj => {
            const w = getProjectWlbForMonth('HCM-EC', proj, monthNum);
            return { name: projShort(proj), display: wlbDisplayWithWarn(w.wlb, w.ot) + `<div style="font-size:10px;color:var(--text3);font-weight:400">Off ${w.off} ngày ÷ OT ${fmtH(w.ot)}</div>`, nv: wlbProjNv(proj, monthNum) };
          });
          rows.push(`<tr><td colspan="6" style="padding:0;border:none"><div id="${boxId}" style="display:none;padding:6px 0 10px 18px"></div></td></tr>`);
          // Điền nội dung ngay (ẩn sẵn) — không đợi bấm mới tính, vì dữ liệu WLB theo dự án nhẹ.
          setTimeout(() => fillProjectBox(boxId, projRows, 'WLB'), 0);
        }
      });
    });
    document.getElementById('wlbMonthTBody').innerHTML = rows.join('') || EMPTY;

    // ── Bảng theo TỪNG NHÂN VIÊN — tháng đang chọn ──
    const empDeptSelM = document.getElementById('wlbEmpMonthDept');
    if (empDeptSelM) {
      const prevD = empDeptSelM.value;
      empDeptSelM.innerHTML = '<option value="__all__">Tất cả phòng ban / All depts</option>' + allDepts.map(d=>`<option value="${d}">${d}</option>`).join('');
      if ([...empDeptSelM.options].some(o=>o.value===prevD)) empDeptSelM.value = prevD;
    }
    const empLabelM = document.getElementById('wlbEmpMonthLabel');
    if (empLabelM) empLabelM.textContent = selMk ? `— ${fmtMK(selMk)}` : '';
    const empRowsM = selMk ? buildEmployeeWlbRows([selMk], empDeptSelM?.value, document.getElementById('wlbEmpMonthSearch')?.value) : [];
    renderEmployeeWlbTable('wlbEmpMonthTHead', 'wlbEmpMonthTBody', empRowsM, selMk);

  } else {
    // ── TAB QUARTER — WLB theo QUÝ LỊCH (không chồng lấp): Q1 T1–T3, Q2 T4–T6, Q3 T7–T9, Q4 T10–T12.
    // Ngưỡng: Q4 (từ T10) > 15% là Đạt; Q1–Q3 giữ > 10%.
    const wlbYear = wlbTab === 'year';
    const wlbQGroups = [];
    const qByKey = {};
    allMks.forEach(mk => {
      const [y, m] = mk.split('-').map(Number);
      const q = wlbYear ? 4 : Math.ceil(m/3), key = wlbYear ? String(y) : `${y}-Q${q}`;
      if (!qByKey[key]) { qByKey[key] = { key, label: wlbYear ? `Năm ${y} (${MONTH_NAMES_VI[0]}–${MONTH_NAMES_VI[11]})` : `Quý ${q}/${y} (${MONTH_NAMES_VI[3*q-3]}–${MONTH_NAMES_VI[3*q-1]})`, mks: [], q, y }; wlbQGroups.push(qByKey[key]); }
      qByKey[key].mks.push(mk);
    });
    wlbQGroups.sort((a,b)=> a.key<b.key?-1:1);
    const qThr = (qk) => { const g = qByKey[qk]; return g ? getWlbThreshold(wlbYear ? (g.mks[g.mks.length-1] || `${g.y}-12`) : `${g.y}-${String(3*g.q).padStart(2,'0')}`) : THRESHOLD; };
    const qKeys = wlbQGroups.map(g => g.key);
    const qLabel = {}; wlbQGroups.forEach(g => { qLabel[g.key] = g.label; });
    const qMks = (qk) => (wlbQGroups.find(g => g.key === qk) || {mks:[]}).mks;

    const sel = document.getElementById('wlbQtrSel');
    const prevQk = sel.value;
    sel.innerHTML = qKeys.map(qk =>
      `<option value="${qk}">${qLabel[qk]}</option>`
    ).join('') || '<option value="">— Chưa có dữ liệu (cần tối thiểu 3 tháng dữ liệu) —</option>';
    if (qKeys.includes(prevQk)) sel.value = prevQk;
    else sel.value = qKeys[qKeys.length - 1] || '';
    const selQk = sel.value;
    const labelEl2 = document.getElementById('wlbQtrSelLabel');
    if (labelEl2) labelEl2.textContent = selQk ? qLabel[selQk] : '';

    // ── Biểu đồ 1: Grouped bar — OT + Off quý đang chọn, từng phòng ban ──
    if (selQk && allDepts.length) {
      const mks = qMks(selQk);
      const hasOffInQtr = mks.some(mk => hasOffDataForMk(mk));
      const otData  = allDepts.map(d => Math.round(mks.reduce((s,mk)=>s+getTotalOT(mk,d),0)));
      const offData = allDepts.map(d => Math.round(mks.reduce((s,mk)=>s+getOffDays(mk,d),0)));
      const wlbData = allDepts.map((d,i) => wlbRatio(offData[i], otData[i]));
      if (!hasOffInQtr) {
        killWlbChart('cWlbQuarter');
      } else {
        const otMax  = Math.max(10, ...otData);
        const offMax = Math.max(5, ...offData);
        const wlbMax = Math.max(12, qThr(selQk) * 1.5, ...wlbData.filter(v => v !== null));
        safeMakeChart(WLB_CH, killWlbChart, 'cWlbQuarter', document.getElementById('cWlbQuarter'), {
          type:'bar',
          data:{ labels: allDepts,
            datasets:[
              { label:'Tổng OT (h)', data:otData, backgroundColor:'rgba(45,108,223,0.7)', borderColor:'#2D6CDF', borderWidth:1, borderRadius:4, yAxisID:'y' },
              { label:'Off Day (ngày)', data:offData, backgroundColor:'rgba(31,157,85,0.7)', borderColor:'#1F9D55', borderWidth:1, borderRadius:4, yAxisID:'yOff' },
              { type:'line', label:'WLB (off÷OT)', data:wlbData, yAxisID:'y2',
                borderColor:'#C0392B', backgroundColor:'transparent', tension:.3, borderWidth:2, pointRadius:5, spanGaps:true }
            ]},
          options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:10,right:12}},
            plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:8}},
              tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${c.raw}`}} },
            scales:{
              x:{grid:{display:false}, ticks:{font:{size:10}}},
              y:{grid:{color:'rgba(128,128,128,0.12)'}, ticks:{font:{size:10}}, position:'left', min:0, max: otMax,
                 title:{display:true, text:'Tổng OT (giờ)', font:{size:10}, color:'#2D6CDF'}},
              yOff:{grid:{display:false}, ticks:{font:{size:10}}, position:'right', min:0, max: offMax,
                 title:{display:true, text:'Off Day (ngày)', font:{size:10}, color:'#1F9D55'}},
              y2:{grid:{display:false}, ticks:{font:{size:10}}, position:'right', offset:true,
                 title:{display:true, text:'WLB (off÷OT)', font:{size:10}, color:'#C0392B'}, min:0, max: wlbMax} }}
        });
      }
    } else {
      killWlbChart('cWlbQuarter');
    }

    // ── Biểu đồ mới: WLB từng dự án (HCM-EC) — quý đang chọn ──
    const wlbProjQLbl = document.getElementById('wlbProjQtrSelLabel');
    if (wlbProjQLbl) wlbProjQLbl.textContent = selQk ? qLabel[selQk] : '';
    if (selQk) {
      const monthNumsQ = qMks(selQk).map(mk => parseInt(mk.split('-')[1], 10));
      const allEcProjectsQ = wlbProjectList(monthNumsQ);
      const projEntriesQ = allEcProjectsQ.map(proj => {
        const w = getProjectWlbForMonths('HCM-EC', proj, monthNumsQ);
        return { name: projShort(proj) + (w.wlb == null ? ' (chưa có OT)' : ''), value: w.wlb == null ? 0 : w.wlb };
      });
      const emptyElQ = document.getElementById('cWlbProjQtrEmpty');
      if (emptyElQ) {
        const hasAnyMonth = monthNumsQ.some(m => wlbXlsMonthsWithData().includes(m));
        if (!allEcProjectsQ.length) {
          emptyElQ.textContent = 'Chưa có dự án nào trong nhóm HCM-EC (vào Action Plan để tạo/gán dự án). / No projects in HCM-EC group yet (go to Action Plan to create/assign).';
        } else if (!hasAnyMonth) {
          emptyElQ.textContent = `Chưa có dữ liệu Excel WLB cho quý ${qLabel[selQk]||''} — ${isAdmin() ? 'vào Cài đặt upload lại file Excel WLB có đủ các tháng này, rồi bấm Đồng bộ.' : 'nhờ Admin upload file Excel WLB có đủ các tháng này và bấm Đồng bộ lên Sheet, sau đó bấm Update data lại.'} / No WLB Excel data for this quarter yet.`;
        } else {
          emptyElQ.textContent = 'Chưa có dữ liệu dự án đủ để tính WLB cho quý này. / Not enough project data to calculate WLB for this quarter.';
        }
      }
      renderGenericProjectBarChart(WLB_CH, killWlbChart, 'cWlbProjQtr',
        document.getElementById('cWlbProjQtr'), emptyElQ,
        projEntriesQ, '', '#6B4FA0');
    }

    // ── Biểu đồ 2: Line — WLB các quý, từng phòng ban ──
    document.getElementById('wlbQtrCmpLeg').innerHTML =
      allDepts.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('');
    // Năm: trục T1 → T12 của năm đang chọn; Quý: mỗi quý một điểm
    const cmpKeys = wlbYear ? Array.from({ length: 12 }, (_, i) => `${selQk}-${String(i + 1).padStart(2, '0')}`) : qKeys;
    const cmpMks = ck => wlbYear ? (hasOffDataForMk(ck) ? [ck] : []) : qMks(ck);
    const cmpLbl = ck => wlbYear ? 'T' + (+ck.slice(5)) : qLabel[ck];
    const cmpThr = ck => wlbYear ? getWlbThreshold(ck) : qThr(ck);
    if (qKeys.length && allDepts.length && (!wlbYear || selQk)) {
      safeMakeChart(WLB_CH, killWlbChart, 'cWlbQtrCmp', document.getElementById('cWlbQtrCmp'), {
        type:'line',
        data:{ labels: cmpKeys.map(cmpLbl),
          datasets:[
            ...allDepts.map((d,i)=>({
              label:d,
              data: cmpKeys.map(qk => { const mks=cmpMks(qk); return mks.length ? wlbRatio(mks.reduce((s,mk)=>s+getOffDays(mk,d),0), mks.reduce((s,mk)=>s+getTotalOT(mk,d),0)) : null; }),
              borderColor:DEPT_COLORS[i%DEPT_COLORS.length], backgroundColor:'transparent',
              tension:.3, borderWidth:2, pointRadius:5, spanGaps:true
            })),
            { label: wlbYear ? 'Ngưỡng (10% trước T10, 15% từ T10)' : 'Ngưỡng (Q1–Q3: 10%, Q4: 15%)', data:cmpKeys.map(qk=>cmpThr(qk)),
              borderColor:'#C0392B', borderDash:[6,4], borderWidth:1.5, pointRadius:0, backgroundColor:'transparent' }
          ]},
        options: lineOpts()
      });
    } else {
      killWlbChart('cWlbQtrCmp');
    }

    // ── Bảng: Tổng OT + Off Day + WLB theo quý × phòng ban ──
    // Chỉ tính các tháng trong quý ĐÃ CÓ Off Day (bỏ qua tháng chỉ có OT), và bỏ hẳn quý nào
    // không có tháng nào đủ dữ liệu — tránh hiện dòng "0/0/Đạt" gây hiểu lầm.
    document.getElementById('wlbQtrTHead').innerHTML =
      `<tr><th>Quý</th><th>Phòng ban</th><th>Tổng OT (h)</th><th>Off Day (ngày)</th><th>WLB = off÷OT</th><th>Kết quả</th></tr>`;
    const qRows = [];
    qKeys.forEach(qk => {
      const mks = qMks(qk).filter(mk => hasOffDataForMk(mk));
      if (!mks.length) return; // quý này chưa có tháng nào đủ dữ liệu Off Day
      // Dòng tổng công ty
      const coOT = Math.round(mks.reduce((s,mk)=>s+getWlbCompanyOT(mk),0));
      const coOff= Math.round(mks.reduce((s,mk)=>s+getWlbCompanyOff(mk),0));
      if (coOT || coOff) {
        const v = wlbRatio(coOff, coOT);
        qRows.push(`<tr style="background:var(--bg2)">
          <td style="font-weight:600${qk===selQk?';color:var(--accent)':''}">${qLabel[qk]}${qk===selQk?' ◀':''}</td>
          <td style="font-weight:600">🏢 Toàn công ty</td>
          <td style="font-family:var(--font-mono);font-weight:700">${fmtH(coOT)}</td>
          <td style="font-family:var(--font-mono);font-weight:700">${coOff}</td>
          <td style="font-family:var(--font-mono);font-weight:700;color:${wlbColor(v,mks[mks.length-1])}">${wlbDisplayWithWarn(v, coOT)}</td>
          <td>${wlbBadge(v,mks[mks.length-1])}</td></tr>`);
      }
      // Dòng từng phòng ban
      allDepts.forEach(d => {
        const ot = Math.round(mks.reduce((s,mk)=>s+getTotalOT(mk,d),0));
        const off= Math.round(mks.reduce((s,mk)=>s+getOffDays(mk,d),0));
        if (!ot && !off) return;
        const v = wlbRatio(off, ot);
        const boxId = `wlbProjBox_q_${qk.replace(/[^a-zA-Z0-9]/g,'_')}`;
        const expandBtn = d === 'HCM-EC' ? projectExpandButtonHtml(boxId) : '';
        qRows.push(`<tr>
          <td style="color:var(--text3);font-size:11px;padding-left:18px">${qLabel[qk]}</td>
          <td>${wlbDeptLabel(d)}${expandBtn}</td>
          <td style="font-family:var(--font-mono)">${fmtH(ot)}</td>
          <td style="font-family:var(--font-mono)">${off}</td>
          <td style="font-family:var(--font-mono);font-weight:700;color:${wlbColor(v,mks[mks.length-1])}">${wlbDisplayWithWarn(v, ot)}</td>
          <td>${wlbBadge(v,mks[mks.length-1])}</td></tr>`);
        if (d === 'HCM-EC') {
          const monthNums = mks.map(mk => parseInt(mk.split('-')[1], 10));
          const projRows = wlbProjectList(monthNums).map(proj => {
            const w = getProjectWlbForMonths('HCM-EC', proj, monthNums);
            return { name: projShort(proj), display: wlbDisplayWithWarn(w.wlb, w.ot) + `<div style="font-size:10px;color:var(--text3);font-weight:400">Off ${w.off} ngày ÷ OT ${fmtH(w.ot)}</div>`, nv: wlbProjNv(proj, parseInt(mks[mks.length-1].split('-')[1],10)) };
          });
          qRows.push(`<tr><td colspan="6" style="padding:0;border:none"><div id="${boxId}" style="display:none;padding:6px 0 10px 18px"></div></td></tr>`);
          setTimeout(() => fillProjectBox(boxId, projRows, 'WLB'), 0);
        }
      });
    });
    document.getElementById('wlbQtrTBody').innerHTML = qRows.join('') || EMPTY;

    // ── Bảng theo TỪNG NHÂN VIÊN — quý đang chọn (gộp 3 tháng) ──
    const empDeptSelQ = document.getElementById('wlbEmpQtrDept');
    if (empDeptSelQ) {
      const prevD = empDeptSelQ.value;
      empDeptSelQ.innerHTML = '<option value="__all__">Tất cả phòng ban / All depts</option>' + allDepts.map(d=>`<option value="${d}">${d}</option>`).join('');
      if ([...empDeptSelQ.options].some(o=>o.value===prevD)) empDeptSelQ.value = prevD;
    }
    const empLabelQ = document.getElementById('wlbEmpQtrLabel');
    if (empLabelQ) empLabelQ.textContent = selQk ? `— ${qLabel[selQk]}` : '';
    const empRowsQ = selQk ? buildEmployeeWlbRows(qMks(selQk), empDeptSelQ?.value, document.getElementById('wlbEmpQtrSearch')?.value) : [];
    const qMksArrQ = selQk ? qMks(selQk) : [];
    renderEmployeeWlbTable('wlbEmpQtrTHead', 'wlbEmpQtrTBody', empRowsQ, qMksArrQ[qMksArrQ.length-1]);
  }
}


function killLateChart(id) { if (CHL[id]) { CHL[id].destroy(); CHL[id] = null; } }

function saveLateDB() {
  try { localStorage.setItem(LATE_STORAGE_KEY, JSON.stringify(LATE_DB)); } catch(e) {}
  cloudTouch();
}
function loadLateDB() {
  try {
    const raw = localStorage.getItem(LATE_STORAGE_KEY);
    if (raw) { LATE_DB = JSON.parse(raw); return true; }
  } catch(e) {}
  return false;
}

// Late minutes for one day: counts minutes AFTER 8:00 (giờ vào chuẩn). Arriving 8:01 or later = late.
// Arriving at or before 8:00 = not late (0).
// Đi trễ: có 5 phút ân hạn — chỉ tính trễ từ 8:05 trở đi (8:00-8:05 không bị tính).
function computeLateMinutes(inVal) {
  const m = timeToMinutes(inVal);
  if (m === null) return 0;
  const GRACE_CUTOFF = 8*60 + 5; // 8:05
  return m > GRACE_CUTOFF ? (m - GRACE_CUTOFF) : 0;
}

// Returns per-employee: chia 2 mốc — Mốc 1: <15 phút (đi trễ nhẹ, phổ biến nhất),
// Mốc 2: ≥30 phút (cần xin phép quản lý). Khoảng 15–29 phút không thuộc mốc nào,
// chỉ tính vào Tổng (không hiển thị riêng vì NV ít rơi vào khoảng này).
// dateRange (tuỳ chọn) = {start, end} (Date objects) — nếu truyền vào, CHỈ tính những ngày đi trễ
// nằm trong khoảng đó (dùng cho tab "Theo tuần"). Không truyền = tính cả tháng (như trước giờ).
function getLateTotals(mk, deptFilter, dateRange) {
  const m = LATE_DB[mk]; if (!m) return [];
  return m.names
    .filter(n => deptFilter==='__all__' || m.employees[n].dept === deptFilter)
    .map(n => {
      const e = m.employees[n];
      const fullDaysObj = e.days || {};
      const daysObj = dateRange
        ? Object.fromEntries(Object.entries(fullDaysObj).filter(([iso]) => {
            const d = new Date(iso+'T00:00:00');
            return d >= dateRange.start && d <= dateRange.end;
          }))
        : fullDaysObj;
      const dayVals = Object.values(daysObj);
      const totalMin = dayVals.reduce((a,b)=>a+b,0);
      const count = dayVals.length;
      const t1Vals = dayVals.filter(v => v < 15);           // Mốc 1: dưới 15 phút
      const t2Vals = dayVals.filter(v => v >= 30);          // Mốc 2: từ 30 phút trở lên
      const midVals = dayVals.filter(v => v >= 5 && v < 30); // Trễ 5–29 phút (không cần xin phép) — dùng cho tỷ lệ % phòng ban đi trễ
      const t1Count = t1Vals.length, t1Min = t1Vals.reduce((a,b)=>a+b,0);
      const t2Count = t2Vals.length, t2Min = t2Vals.reduce((a,b)=>a+b,0);
      const midCount = midVals.length, midMin = midVals.reduce((a,b)=>a+b,0);
      const needsNote = t2Count; // ≥30 phút → cần ghi chú xin phép quản lý
      // Danh sách CHÍNH XÁC những ngày bị đi trễ (chỉ liệt kê ngày có đi trễ, không phải cả lịch),
      // sắp xếp theo ngày tăng dần, kèm giờ vào thực tế (suy ngược từ số phút trễ + mốc 8:05).
      const GRACE_CUTOFF = 8*60 + 5; // 8:05
      const lateDates = Object.keys(daysObj).sort().map(iso => {
        const [y,mo,da] = iso.split('-');
        const lateMin = daysObj[iso];
        const checkinMin = GRACE_CUTOFF + lateMin;
        const hh = Math.floor(checkinMin/60), mm = checkinMin%60;
        const timeLabel = `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
        return { iso, label: `${da}/${mo}`, min: lateMin, time: timeLabel };
      });
      return { name:n, dept:e.dept, code:e.code||'', totalMin, count, t1Count, t1Min, t2Count, t2Min, midCount, midMin, needsNote, lateDates };
    });
}

// ============================================================
//  BẢNG LƯỚI LỊCH ĐI TRỄ — kiểu "BẢNG THEO DÕI ĐI TRỄ" (Excel-style), thay cho kiểu liệt kê cũ.
//  Mỗi cột = 1 ngày CÓ ít nhất 1 NV đi trễ (hợp của tất cả ngày trễ trong danh sách NV truyền vào),
//  ô hiển thị GIỜ VÀO thực tế (vd "08:07"), tô màu theo mức độ trễ:
//    · Trễ ≥30 phút (tính từ mốc 8:05) → ĐỎ, cần xin phép
//    · Trễ 5–29 phút → CAM
//    · Trễ <5 phút → màu chữ mặc định (không tô)
// ============================================================
const WEEKDAY_ABBR_EN = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function buildLateDateUnion(empList) {
  const set = new Set();
  empList.forEach(t => (t.lateDates||[]).forEach(d => set.add(d.iso)));
  return [...set].sort();
}

function lateCellColor(min) {
  if (min >= 30) return { color:'#C0392B', weight:'700' };
  if (min >= 5)  return { color:'#E8890C', weight:'700' };
  return { color:'var(--text)', weight:'500' };
}

// Vẽ 1 bảng lưới lịch hoàn chỉnh (thead+tbody) vào 2 element id cho trước.
function renderLateGridTable(theadId, tbodyId, empList) {
  const theadEl = document.getElementById(theadId);
  const tbodyEl = document.getElementById(tbodyId);
  if (!theadEl || !tbodyEl) return;
  const dates = buildLateDateUnion(empList);
  if (!dates.length || !empList.length) {
    theadEl.innerHTML = '';
    tbodyEl.innerHTML = '<tr><td style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>';
    return;
  }
  const dateColsHtml = dates.map(iso => {
    const d = new Date(iso+'T00:00:00');
    const dow = d.getDay();
    const isWeekend = dow===0 || dow===6;
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    return `<th style="text-align:center;min-width:56px;${isWeekend?'background:var(--red-bg)':'background:var(--accent-bg)'}">
      <div style="font-size:9px;color:var(--text2);font-weight:700;text-transform:none">${WEEKDAY_ABBR_EN[dow]}</div>
      <div style="font-size:11px;font-family:var(--font-mono);color:var(--text)">${dd}/${mm}</div>
    </th>`;
  }).join('');
  theadEl.innerHTML = `<tr>
    <th>Staff Code</th><th>Nhân viên</th><th>Phòng ban</th>
    ${dateColsHtml}
    <th style="background:var(--amber-bg);text-align:center">Tổng lượt</th>
    <th style="background:var(--amber-bg);text-align:center">Tổng phút</th>
    <th>Ghi chú</th>
  </tr>`;

  tbodyEl.innerHTML = empList.map(t => {
    const flagged = t.needsNote > 0;
    const byIso = {};
    (t.lateDates||[]).forEach(d => { byIso[d.iso] = d; });
    const cells = dates.map(iso => {
      const rec = byIso[iso];
      if (!rec) return `<td style="text-align:center;color:var(--text3)"></td>`;
      const c = lateCellColor(rec.min);
      return `<td style="text-align:center;font-family:var(--font-mono);color:${c.color};font-weight:${c.weight}" title="Trễ ${rec.min} phút (tính từ 8:05)">${rec.time}</td>`;
    }).join('');
    return `<tr>
      <td style="font-family:var(--font-mono);${flagged?'color:#C0392B;font-weight:700':''}">${t.code||'—'}</td>
      <td style="${flagged?'font-weight:700;color:#C0392B':'font-weight:500'}">${t.name}${flagged ? ' <span class="late-dot" title="Cần xin phép quản lý / evident"></span>' : ''}</td>
      <td style="color:var(--text2)">${t.dept}</td>
      ${cells}
      <td style="font-family:var(--font-mono);text-align:center;${t.count>0?'color:#B5731E;font-weight:600':''}">${t.count}</td>
      <td style="font-family:var(--font-mono);text-align:center;font-weight:600;${flagged?'color:#C0392B':t.totalMin>0?'color:#B5731E':''}">${t.totalMin}p</td>
      <td>${flagged ? `<span class="badge bd">${t.needsNote} lượt — cần xin phép/evident</span>` : '<span style="color:var(--text3)">—</span>'}</td>
    </tr>`;
  }).join('');
}

// Biến thể trả về HTML string (không set trực tiếp vào thead/tbody) — dùng khi cần ghép
// NHIỀU bảng lưới lịch liên tiếp vào 1 container (vd: tab Quý, mỗi tháng 1 bảng riêng vì
// số cột ngày khác nhau giữa các tháng).
function buildLateGridTableHTML(empList) {
  const dates = buildLateDateUnion(empList);
  if (!dates.length || !empList.length) {
    return '<div style="text-align:center;padding:14px;color:var(--text2);font-size:12.5px">Không có dữ liệu.</div>';
  }
  const dateColsHtml = dates.map(iso => {
    const d = new Date(iso+'T00:00:00');
    const dow = d.getDay();
    const isWeekend = dow===0 || dow===6;
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    return `<th style="text-align:center;min-width:56px;${isWeekend?'background:var(--red-bg)':'background:var(--accent-bg)'}">
      <div style="font-size:9px;color:var(--text2);font-weight:700;text-transform:none">${WEEKDAY_ABBR_EN[dow]}</div>
      <div style="font-size:11px;font-family:var(--font-mono);color:var(--text)">${dd}/${mm}</div>
    </th>`;
  }).join('');
  const rowsHtml = empList.map(t => {
    const flagged = t.needsNote > 0;
    const byIso = {};
    (t.lateDates||[]).forEach(d => { byIso[d.iso] = d; });
    const cells = dates.map(iso => {
      const rec = byIso[iso];
      if (!rec) return `<td style="text-align:center;color:var(--text3)"></td>`;
      const c = lateCellColor(rec.min);
      return `<td style="text-align:center;font-family:var(--font-mono);color:${c.color};font-weight:${c.weight}" title="Trễ ${rec.min} phút (tính từ 8:05)">${rec.time}</td>`;
    }).join('');
    return `<tr>
      <td style="font-family:var(--font-mono);${flagged?'color:#C0392B;font-weight:700':''}">${t.code||'—'}</td>
      <td style="${flagged?'font-weight:700;color:#C0392B':'font-weight:500'}">${t.name}${flagged ? ' <span class="late-dot" title="Cần xin phép quản lý / evident"></span>' : ''}</td>
      <td style="color:var(--text2)">${t.dept}</td>
      ${cells}
      <td style="font-family:var(--font-mono);text-align:center;${t.count>0?'color:#B5731E;font-weight:600':''}">${t.count}</td>
      <td style="font-family:var(--font-mono);text-align:center;font-weight:600;${flagged?'color:#C0392B':t.totalMin>0?'color:#B5731E':''}">${t.totalMin}p</td>
      <td>${flagged ? `<span class="badge bd">${t.needsNote} lượt — cần xin phép/evident</span>` : '<span style="color:var(--text3)">—</span>'}</td>
    </tr>`;
  }).join('');
  return `<div class="tbl-wrap tbl-grid"><table><thead><tr>
    <th>Staff Code</th><th>Nhân viên</th><th>Phòng ban</th>
    ${dateColsHtml}
    <th style="background:var(--amber-bg);text-align:center">Tổng lượt</th>
    <th style="background:var(--amber-bg);text-align:center">Tổng phút</th>
    <th>Ghi chú</th>
  </tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
}

function setActiveLateWeekMK(mk) { activeLateWeekMK = mk; activeLateWeekIdx = null; renderLateWeek(); }
function setLateWeekIdx(idx) { activeLateWeekIdx = idx; renderLateWeek(); }

// Tab "Theo tuần" — Đi trễ CHỈ riêng tuần đang chọn (không cộng dồn từ ngày 16), giống kiểu W1-W4 bên OT.
function renderLateWeek() {
  const keys = Object.keys(LATE_DB).sort();
  const sel = document.getElementById('lateWeekMonthSel');
  if (sel) {
    const prevMk = sel.value;
    sel.innerHTML = keys.map(mk=>`<option value="${mk}">${fmtMK(mk)}</option>`).join('') || '<option value="">— Chưa có dữ liệu —</option>';
    if (keys.includes(prevMk) && prevMk) { sel.value = prevMk; activeLateWeekMK = prevMk; }
    else if (!activeLateWeekMK || !keys.includes(activeLateWeekMK)) { activeLateWeekMK = keys[keys.length-1] || null; }
    if (activeLateWeekMK) sel.value = activeLateWeekMK;
  }

  const chipsEl = document.getElementById('lateWeekChips');
  if (!activeLateWeekMK || !LATE_DB[activeLateWeekMK]) {
    if (chipsEl) chipsEl.innerHTML = '<span style="font-size:12px;color:var(--text2)">Chưa có dữ liệu</span>';
    document.getElementById('lateWeekMetrics').innerHTML = '';
    document.getElementById('lateWeekTHead').innerHTML = '';
    document.getElementById('lateWeekTBody').innerHTML = '<tr><td style="text-align:center;padding:20px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
    return;
  }

  const periods = buildPeriods(activeLateWeekMK);
  if (!periods.length) return;
  if (activeLateWeekIdx === null || activeLateWeekIdx >= periods.length) activeLateWeekIdx = periods.length - 1;
  if (chipsEl) {
    chipsEl.innerHTML = periods.map((p,i) => {
      const shortLbl = p.label.split(' · ')[0]; // "W1", "W2"...
      return `<button class="chip ${i===activeLateWeekIdx?'active':''}" onclick="setLateWeekIdx(${i})" title="${p.label}">${shortLbl}</button>`;
    }).join('');
  }

  const range = getWeekOnlyRange(periods, activeLateWeekIdx);
  const df = document.getElementById('lateWeekDeptFilter')?.value || '__all__';
  const totals = getLateTotals(activeLateWeekMK, df, range);
  const sortedByMin = [...totals].sort((a,b)=>b.totalMin-a.totalMin);
  const lateCnt = totals.filter(t=>t.totalMin>0).length;
  const totalOccurrences = totals.reduce((a,b)=>a+b.count,0);
  const t2Total = totals.reduce((a,b)=>a+b.t2Count,0);
  const totalMinAll = totals.reduce((a,b)=>a+b.totalMin,0);

  document.getElementById('lateWeekMetrics').innerHTML = `
    <div class="mc"><div class="ml">NV đi trễ tuần này</div><div class="mv">${lateCnt}</div><div class="ms">/ ${totals.length} NV</div></div>
    <div class="mc"><div class="ml">Tổng số lần</div><div class="mv">${totalOccurrences}</div><div class="ms">${totalMinAll} phút tổng</div></div>
    <div class="mc ${t2Total>0?'red':''}"><div class="ml">Cần xin phép (≥30p)</div><div class="mv">${t2Total}</div><div class="ms">lượt trong tuần này</div></div>`;

  const periodLabel = periods[activeLateWeekIdx]?.label || '';
  document.getElementById('lateWeekTableTitle').textContent = `${periodLabel} — ${fmtMK(activeLateWeekMK)}`;
  const empList = sortedByMin.filter(t => t.totalMin > 0);
  renderLateGridTable('lateWeekTHead', 'lateWeekTBody', empList);
}

function rebuildLateUI() {
  syncHnLateDepts();
  updateLateSelects();
  if (lateTab === 'off') { renderOffDay(); return; }
  if (lateTab === 'quarter' || lateTab === 'year') periodRun(lateTab, 'late-quarter', renderLateQuarter);
  else if (lateTab === 'week') renderLateWeek();
  else renderLate();
}

function updateLateSelects() {
  const keys = Object.keys(LATE_DB).sort();
  const sel = document.getElementById('lateDeptFilter');
  sel.innerHTML = '<option value="__all__">Tất cả phòng ban / All depts</option>' +
    LATE_DEPT_LIST.map(d=>`<option value="${d}">${d}</option>`).join('');
  const wSel = document.getElementById('lateWeekDeptFilter');
  if (wSel) wSel.innerHTML = '<option value="__all__">Tất cả phòng ban / All depts</option>' +
    LATE_DEPT_LIST.map(d=>`<option value="${d}">${d}</option>`).join('');
  const mSel = document.getElementById('lateMonthSel');
  if (!keys.length) { mSel.innerHTML = '<option>Chưa có dữ liệu</option>'; return; }
  if (!activeLateMK || !LATE_DB[activeLateMK]) activeLateMK = keys[keys.length-1];
  mSel.innerHTML = keys.map(mk =>
    `<option value="${mk}" title="${fmtCompanyMK(mk)}" ${mk===activeLateMK?'selected':''}>${fmtMK(mk)}</option>`
  ).join('');
}
function setActiveLateMK(mk) { activeLateMK = mk; renderLate(); }
function deleteLateMonth(mk) {
  if (!requireAdmin('xoá dữ liệu đi trễ')) return;
  if (!mk || !confirm(`Xóa dữ liệu đi trễ tháng ${fmtMK(mk)}?`)) return;
  delete LATE_DB[mk];
  const ks = Object.keys(LATE_DB).sort();
  activeLateMK = ks.length ? ks[ks.length-1] : null;
  saveLateDB(); rebuildLateUI();
}

function renderLate() {
  updateLateSelects();
  if (!activeLateMK || !LATE_DB[activeLateMK]) {
    document.getElementById('lateMetrics').innerHTML =
      '<div style="grid-column:1/-1;font-size:13px;color:var(--text2);padding:8px 0">Chưa có dữ liệu. Upload file chấm công bên dưới để bắt đầu.</div>';
    killLateChart('cLateDeptCombo'); killLateChart('cLateBar'); killLateChart('cLateTrend');
    document.getElementById('lateTHead').innerHTML = '';
    document.getElementById('lateTBody').innerHTML = '';
    const lrt = document.getElementById('lateRateTBody');
    if (lrt) lrt.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:14px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
    return;
  }
  const df = document.getElementById('lateDeptFilter').value;
  const totals = getLateTotals(activeLateMK, df);
  const sortedByMin = [...totals].sort((a,b)=>b.totalMin-a.totalMin);
  const cnt = totals.length;
  const lateCnt = totals.filter(t=>t.totalMin>0).length;
  const t1CountTotal = totals.reduce((a,b)=>a+b.t1Count,0);
  const t1MinTotal   = totals.reduce((a,b)=>a+b.t1Min,0);
  const t2CountTotal = totals.reduce((a,b)=>a+b.t2Count,0);
  const t2MinTotal   = totals.reduce((a,b)=>a+b.t2Min,0);
  const totalOccurrences = totals.reduce((a,b)=>a+b.count,0);
  const totalMinAll = totals.reduce((a,b)=>a+b.totalMin,0);
  const avgMin = cnt ? Math.round(totalMinAll/cnt) : 0;
  const max = sortedByMin.length ? sortedByMin[0].totalMin : 0;
  const maxName = sortedByMin.length ? nvLabel(sortedByMin[0]) : '—';

  document.getElementById('lateMetrics').innerHTML = `
    <div class="mc"><div class="ml">Nhân viên có đi trễ<i style="font-weight:400;font-size:9.5px;color:var(--text3)"> / Employees late</i></div><div class="mv">${lateCnt}</div><div class="ms">/ ${cnt} NV · ${fmtMK(activeLateMK)}</div></div>
    <div class="mc"><div class="ml">Mốc 1: &lt;15p<i style="font-weight:400;font-size:9.5px;color:var(--text3)"> / Tier 1: &lt;15 min</i></div><div class="mv">${t1CountTotal}</div><div class="ms">lượt · ${t1MinTotal} phút</div></div>
    <div class="mc red"><div class="ml">Mốc 2: ≥30p<i style="font-weight:400;font-size:9.5px;color:var(--text3)"> / Tier 2: ≥30 min</i></div><div class="mv">${t2CountTotal}</div><div class="ms">lượt · ${t2MinTotal} phút · cần xin phép</div></div>
    <div class="mc"><div class="ml">Tổng số lần<i style="font-weight:400;font-size:9.5px;color:var(--text3)"> / Total occurrences</i></div><div class="mv">${totalOccurrences}</div><div class="ms">${totalMinAll} phút tổng</div></div>
    <div class="mc"><div class="ml">TB phút trễ<i style="font-weight:400;font-size:9.5px;color:var(--text3)"> / Avg late mins</i></div><div class="mv">${avgMin}</div><div class="ms">mỗi NV / tháng</div></div>
    <div class="mc ${max>120?'red':'amber'}"><div class="ml">Cao nhất</div><div class="mv">${max}</div><div class="ms">${maxName} (phút)</div></div>`;

  // ── Bảng tỷ lệ % phòng ban đi trễ — theo tháng ──
  document.getElementById('lateRateTHead').innerHTML =
    '<tr><th>Phòng ban</th><th>Tổng NV</th><th>NV có đi trễ</th><th>Tỷ lệ %</th></tr>';
  document.getElementById('lateRateTBody').innerHTML = LATE_DEPT_LIST.map(d => {
    const dTotals = getLateTotals(activeLateMK, d);
    const nvCount = dTotals.length;
    const lateNv = dTotals.filter(t=>t.midCount>0).length;
    const pct = nvCount ? Math.round(lateNv/nvCount*100) : 0;
    const pc = pct>=50 ? '#C0392B' : pct>=25 ? '#E8A33D' : '#7A9468';
    return `<tr>
      <td style="font-weight:600">${d}</td>
      <td>${nvCount}</td>
      <td>${lateNv}</td>
      <td><div style="display:flex;align-items:center;gap:8px">
        <span style="font-weight:700;color:${pc};min-width:36px">${pct}%</span>
        <div class="pb" style="flex:1"><div class="pf" style="width:${pct}%;background:${pc}"></div></div>
      </div></td></tr>`;
  }).join('') || `<tr><td colspan="4" style="text-align:center;padding:14px;color:var(--text2)">Không có dữ liệu.</td></tr>`;

  // ── Chart gộp: Tổng số phút đi trễ (cột) + Số lần đi trễ (line) — theo phòng ban, 2 mốc ──
  // Gộp 2 biểu đồ trước đây thành 1: cột = tổng phút, line = số lần — dùng 2 trục Y riêng vì
  // thang đo khác nhau hẳn (phút: hàng trăm, số lần: chỉ vài đơn vị). Màu tách biệt bar/line để
  // dễ phân biệt: cột dùng màu đậm (xanh dương/đỏ), line dùng màu khác hẳn (xanh ngọc/cam).
  killLateChart('cLateDeptCombo');
  const deptStatsCombo = LATE_DEPT_LIST.map(d => {
    const t = getLateTotals(activeLateMK, d);
    return {
      name: d,
      t1Min: t.reduce((a,b)=>a+b.t1Min,0), t2Min: t.reduce((a,b)=>a+b.t2Min,0),
      t1Count: t.reduce((a,b)=>a+b.t1Count,0), t2Count: t.reduce((a,b)=>a+b.t2Count,0)
    };
  });
  const minMax = Math.ceil(Math.max(1, ...deptStatsCombo.map(d=>Math.max(d.t1Min,d.t2Min)))*1.25);
  const countMax = Math.ceil(Math.max(1, ...deptStatsCombo.map(d=>Math.max(d.t1Count,d.t2Count)))*1.3);
  CHL['cLateDeptCombo'] = new Chart(document.getElementById('cLateDeptCombo'), {
    data:{ labels: deptStatsCombo.map(d=>d.name),
      datasets:[
        { type:'bar', label:'Phút — Mốc 1 (<15p) / Late mins – Tier 1', data:deptStatsCombo.map(d=>d.t1Min),
          backgroundColor:'#2D6CDF', borderWidth:0, borderRadius:5, yAxisID:'yMin', order:2 },
        { type:'bar', label:'Phút — Mốc 2 (≥30p) / Late mins – Tier 2', data:deptStatsCombo.map(d=>d.t2Min),
          backgroundColor:'#C0392B', borderWidth:0, borderRadius:5, yAxisID:'yMin', order:2 },
        { type:'line', label:'Số lần — Mốc 1 (<15p) / Late count – Tier 1', data:deptStatsCombo.map(d=>d.t1Count),
          borderColor:'#17A2B8', backgroundColor:'#17A2B8', borderWidth:2.5, pointRadius:5, pointHoverRadius:6,
          tension:.25, yAxisID:'yCount', order:1 },
        { type:'line', label:'Số lần — Mốc 2 (≥30p) / Late count – Tier 2', data:deptStatsCombo.map(d=>d.t2Count),
          borderColor:'#E8890C', backgroundColor:'#E8890C', borderWidth:2.5, pointRadius:5, pointHoverRadius:6,
          tension:.25, yAxisID:'yCount', order:1 }
      ] },
    options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:16,right:14,left:6,bottom:6}},
      plugins:{ legend:{display:true, position:'top', labels:{font:{size:10.5},boxWidth:12,padding:8}},
        tooltip:{ callbacks:{ label:c=> c.dataset.type==='line' ? ` ${c.dataset.label}: ${c.raw} lần` : ` ${c.dataset.label}: ${c.raw} phút` } } },
      scales:{
        x:{ grid:{display:false}, ticks:{ font:{size:11} } },
        yMin:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{ font:{size:10} }, position:'left', min:0, max:minMax,
               title:{display:true, text:'Tổng phút', font:{size:10}, color:'#2D6CDF'} },
        yCount:{ grid:{display:false}, ticks:{ font:{size:10}, stepSize:1 }, position:'right', min:0, max:countMax,
               title:{display:true, text:'Số lần', font:{size:10}, color:'#E8890C'} }
      } }
  });

  // ── Chart 3: Top NV đi trễ nhiều nhất — stacked 2 mốc (chủ yếu là Mốc 1: <15p) ──
  killLateChart('cLateBar');
  const topLate = sortedByMin.filter(t=>(t.t1Count+t.t2Count)>0)
    .sort((a,b)=>(b.t1Count+b.t2Count)-(a.t1Count+a.t2Count)).slice(0,20);
  document.getElementById('lateBarTitle').textContent = topLate.length
    ? `Nhân viên đi trễ nhiều nhất — ${fmtMK(activeLateMK)}`
    : `Không có NV nào đi trễ trong ${fmtMK(activeLateMK)}`;
  if (topLate.length) {
    CHL['cLateBar'] = new Chart(document.getElementById('cLateBar'), {
      type:'bar',
      data:{ labels: topLate.map(t=>nvLabel(t)),
             datasets:[
               { data:topLate.map(t=>t.t1Count), backgroundColor:'#2D6CDF', borderWidth:0, borderRadius:4, label:'Mốc 1: <15p (lượt) / Tier 1 (count)', stack:'s' },
               { data:topLate.map(t=>t.t2Count), backgroundColor:'#C0392B', borderWidth:0, borderRadius:4, label:'Mốc 2: ≥30p (lượt) / Tier 2 (count)', stack:'s' }
             ] },
      options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:8,right:24,left:6,bottom:6}},
        plugins:{ legend:{display:false},
          tooltip:{ callbacks:{ label:c=>` ${c.dataset.label}: ${c.raw} lượt` } } },
        scales:{ x:{ grid:{display:false}, stacked:true, ticks:{ font:{size:9}, autoSkip:true, maxRotation:50 } },
                 y:{ grid:{color:'rgba(128,128,128,0.12)'}, stacked:true, ticks:{ font:{size:10}, stepSize:1 } } } }
    });
  }

  // ── Chart 4: Xu hướng tổng phút đi trễ theo tháng — từng phòng ban ──
  killLateChart('cLateTrend');
  const mKeys = Object.keys(LATE_DB).sort();
  document.getElementById('lateTrendLeg').innerHTML =
    LATE_DEPT_LIST.map((d,i)=>`<span><span class="ldot" style="background:${DEPT_COLORS[i%DEPT_COLORS.length]}"></span>${d}</span>`).join('');
  CHL['cLateTrend'] = new Chart(document.getElementById('cLateTrend'), {
    type:'line',
    data:{ labels: mKeys.map(fmtMK), datasets: LATE_DEPT_LIST.map((d,i) => ({
      label: d,
      data: mKeys.map(mk => {
        const t = getLateTotals(mk, d);
        return t.length ? t.reduce((a,b)=>a+b.totalMin,0) : null;
      }),
      borderColor: DEPT_COLORS[i%DEPT_COLORS.length], backgroundColor:'transparent',
      tension:.3, borderWidth:2, pointRadius:4, spanGaps:true
    })) },
    options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:8,right:14,left:6,bottom:6}},
      plugins:{ legend:{display:false},
        tooltip:{ callbacks:{ label:c=>` ${c.dataset.label}: ${c.raw} phút` } } },
      scales:{ x:{ grid:{display:false}, ticks:{ font:{size:10} } },
               y:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{ font:{size:10} } } } }
  });

  // ── Table — kiểu lưới lịch (Excel-style): mỗi cột 1 ngày trễ, ô hiển thị giờ vào, tô màu theo mức độ ──
  document.getElementById('lateTableTitle').textContent = fmtMK(activeLateMK);
  const lateEmpList = sortedByMin.filter(t => t.totalMin > 0); // bỏ NV không đi trễ lần nào
  renderLateGridTable('lateTHead', 'lateTBody', lateEmpList);
}

// ── Theo Quý: tổng hợp Đi trễ theo quý × phòng ban, 2 mốc ──
function renderLateQuarter() {
  const keys = Object.keys(LATE_DB).sort();
  if (!keys.length) {
    ['cLateQtrCount','cLateQtrMin','cLateQtrRisk'].forEach(killLateChart);
    document.getElementById('lateQtrTBody').innerHTML =
      '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
    const lqet = document.getElementById('lateQtrEmpGrid');
    if (lqet) lqet.innerHTML = '<div style="text-align:center;padding:14px;color:var(--text2);font-size:12.5px">Chưa có dữ liệu.</div>';
    const lqrt = document.getElementById('lateQtrRateTBody');
    if (lqrt) lqrt.innerHTML = '<tr><td style="text-align:center;padding:14px;color:var(--text2)">Chưa có dữ liệu.</td></tr>';
    return;
  }
  const qKeys = periodKeys(keys);

  // ── Bảng tỷ lệ % phòng ban đi trễ — theo quý (mỗi quý 1 cột %) ──
  document.getElementById('lateQtrRateTHead').innerHTML =
    `<tr><th>Phòng ban</th>${qKeys.map(qk=>`<th>${fmtQK(qk)}</th>`).join('')}</tr>`;
  document.getElementById('lateQtrRateTBody').innerHTML = LATE_DEPT_LIST.map(d => {
    const cells = qKeys.map(qk => {
      const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
      // NV tổng trong quý = hợp các NV phòng ban đó xuất hiện trong các tháng thuộc quý
      const nvSet = new Set();
      const lateSet = new Set();
      mks.forEach(mk => {
        getLateTotals(mk, d).forEach(t => {
          nvSet.add(t.name);
          if (t.midCount > 0) lateSet.add(t.name);
        });
      });
      const nvCount = nvSet.size;
      const pct = nvCount ? Math.round(lateSet.size/nvCount*100) : null;
      if (pct === null) return `<td style="color:var(--text3)">—</td>`;
      const pc = pct>=50 ? '#C0392B' : pct>=25 ? '#E8A33D' : '#7A9468';
      return `<td><span style="font-weight:700;color:${pc}">${pct}%</span> <span style="color:var(--text3);font-size:11px">(${lateSet.size}/${nvCount})</span></td>`;
    }).join('');
    return `<tr><td style="font-weight:600">${d}</td>${cells}</tr>`;
  }).join('') || `<tr><td colspan="${qKeys.length+1}" style="text-align:center;padding:14px;color:var(--text2)">Không có dữ liệu.</td></tr>`;

  // Số lần đi trễ theo PB × Quý — 2 mốc (gộp tất cả PB lại theo từng mốc cho dễ nhìn theo Quý)
  killLateChart('cLateQtrCount');
  const qtrCountByDeptTier = LATE_DEPT_LIST.map((d,i) => {
    const t1 = qKeys.map(qk => {
      const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
      return mks.reduce((s,mk)=> s + getLateTotals(mk, d).reduce((a,b)=>a+b.t1Count,0), 0);
    });
    const t2 = qKeys.map(qk => {
      const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
      return mks.reduce((s,mk)=> s + getLateTotals(mk, d).reduce((a,b)=>a+b.t2Count,0), 0);
    });
    return { dept:d, t1, t2 };
  });
  CHL['cLateQtrCount'] = new Chart(document.getElementById('cLateQtrCount'), {
    type:'bar',
    data:{ labels: qKeys.map(fmtQK),
      datasets:[
        { label:'Mốc 1: <15p (tổng các PB) / Tier 1 (all depts)', backgroundColor:'#2D6CDF', borderWidth:0, borderRadius:5,
          data: qKeys.map((_,qi)=> qtrCountByDeptTier.reduce((s,d)=>s+d.t1[qi],0)) },
        { label:'Mốc 2: ≥30p (tổng các PB) / Tier 2 (all depts)', backgroundColor:'#C0392B', borderWidth:0, borderRadius:5,
          data: qKeys.map((_,qi)=> qtrCountByDeptTier.reduce((s,d)=>s+d.t2[qi],0)) }
      ] },
    options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:26,right:14,left:6,bottom:6}},
      plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:10}},
        barValueLabels:{on:true,},
        tooltip:{ callbacks:{ label:c=>` ${c.dataset.label}: ${c.raw} lần` } } },
      scales:{ x:{ grid:{display:false}, ticks:{ font:{size:10} } },
               y:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{ font:{size:10}, stepSize:1 },
                   suggestedMax: Math.ceil(Math.max(1, ...qKeys.map((_,qi)=>qtrCountByDeptTier.reduce((s,d)=>s+d.t1[qi],0)))*1.18) } } }
  });

  // Tổng phút đi trễ theo Quý — 2 mốc
  killLateChart('cLateQtrMin');
  const qtrMinByTier = {
    t1: qKeys.map(qk => {
      const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
      return mks.reduce((s,mk)=> s + getLateTotals(mk,'__all__').reduce((a,b)=>a+b.t1Min,0), 0);
    }),
    t2: qKeys.map(qk => {
      const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
      return mks.reduce((s,mk)=> s + getLateTotals(mk,'__all__').reduce((a,b)=>a+b.t2Min,0), 0);
    })
  };
  CHL['cLateQtrMin'] = new Chart(document.getElementById('cLateQtrMin'), {
    type:'bar',
    data:{ labels: qKeys.map(fmtQK),
      datasets:[
        { label:'Mốc 1: <15p / Tier 1', backgroundColor:'#2D6CDF', borderWidth:0, borderRadius:5, data: qtrMinByTier.t1 },
        { label:'Mốc 2: ≥30p / Tier 2', backgroundColor:'#C0392B', borderWidth:0, borderRadius:5, data: qtrMinByTier.t2 }
      ] },
    options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:26,right:14,left:6,bottom:6}},
      plugins:{ legend:{display:true, position:'top', labels:{font:{size:11},boxWidth:12,padding:10}},
        barValueLabels:{on:true,},
        tooltip:{ callbacks:{ label:c=>` ${c.dataset.label}: ${c.raw} phút` } } },
      scales:{ x:{ grid:{display:false}, ticks:{ font:{size:10} } },
               y:{ grid:{color:'rgba(128,128,128,0.12)'}, ticks:{ font:{size:10} },
                   suggestedMax: Math.ceil(Math.max(1, ...qtrMinByTier.t2)*1.18) } } }
  });

  // NV cần xin phép nhiều nhất (Mốc 2: ≥30p) — gộp toàn bộ các quý
  const allNVs = [...new Set(keys.flatMap(mk => LATE_DB[mk].names))];
  const risk = allNVs.map(n => {
    let t2Sum = 0;
    keys.forEach(mk => {
      const e = LATE_DB[mk].employees[n];
      if (e) t2Sum += Object.values(e.days||{}).filter(v=>v>=30).length;
    });
    return { name: nvLabelByName(n, LATE_DB, keys), count: t2Sum };
  }).filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,8);

  killLateChart('cLateQtrRisk');
  const riskH = Math.max(160, risk.length*36+60);
  document.getElementById('cLateQtrRisk').parentElement.style.height = riskH+'px';
  CHL['cLateQtrRisk'] = new Chart(document.getElementById('cLateQtrRisk'), {
    type:'bar',
    data:{ labels:risk.map(x=>x.name), datasets:[{data:risk.map(x=>x.count),
      backgroundColor:'#C0392B', borderWidth:0, borderRadius:3, label:'Lượt ≥30p'}]},
    options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false, layout:{padding:{top:6,right:38,left:6,bottom:6}},
      plugins:{legend:{display:false}, barValueLabels:{on:true,},
        tooltip:{callbacks:{label:c=>` ${c.raw} lượt ≥30p (cần xin phép)`}}},
      scales:{x:{grid:{color:'rgba(128,128,128,0.12)'},ticks:{font:{size:10},stepSize:1},
                 suggestedMax: Math.ceil(Math.max(1, ...risk.map(x=>x.count))*1.2)},
              y:{grid:{display:false},ticks:{font:{size:10}}}}}});

  // Bảng tổng hợp Quý × phòng ban
  document.getElementById('lateQtrTHead').innerHTML =
    '<tr><th>Quý<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Quarter</i></th><th>Phòng ban<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Dept</i></th><th>Mốc 1: &lt;15p (lượt)</th><th>Mốc 1: &lt;15p (phút)</th>' +
    '<th>Mốc 2: ≥30p (lượt)</th><th>Mốc 2: ≥30p (phút)</th><th>Tổng lượt<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Total count</i></th><th>Tổng phút<br><i style="font-weight:400;font-size:9.5px;opacity:.7">Total mins</i></th></tr>';
  const qRows = [];
  qKeys.forEach(qk => {
    const mks = keys.filter(mk => quarterKeyOf(mk) === qk);
    LATE_DEPT_LIST.forEach(dept => {
      let t1C=0,t1M=0,t2C=0,t2M=0,totC=0,totM=0;
      mks.forEach(mk => {
        getLateTotals(mk, dept).forEach(t => {
          t1C+=t.t1Count; t1M+=t.t1Min; t2C+=t.t2Count; t2M+=t.t2Min; totC+=t.count; totM+=t.totalMin;
        });
      });
      if (totC === 0) return; // bỏ dòng PB không có dữ liệu trong quý đó
      qRows.push(`<tr>
        <td style="font-weight:500">${fmtQK(qk)}</td>
        <td>${dept}</td>
        <td style="font-family:var(--font-mono);color:#2D6CDF;font-weight:600">${t1C}</td>
        <td style="font-family:var(--font-mono);color:#2D6CDF;font-weight:600">${t1M}p</td>
        <td style="font-family:var(--font-mono);color:#C0392B;font-weight:700">${t2C}</td>
        <td style="font-family:var(--font-mono);color:#C0392B;font-weight:700">${t2M}p</td>
        <td style="font-family:var(--font-mono);font-weight:600">${totC}</td>
        <td style="font-family:var(--font-mono);font-weight:600">${totM}p</td></tr>`);
    });
  });
  document.getElementById('lateQtrTBody').innerHTML = qRows.join('') ||
    '<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text2)">Không có dữ liệu.</td></tr>';

  // ── Bảng chi tiết theo TỪNG NHÂN VIÊN — theo quý: 1 bảng lưới lịch riêng cho MỖI THÁNG trong quý
  // (vì mỗi tháng có số cột ngày khác nhau, không gộp chung 1 bảng được) ──
  document.getElementById('lateQtrTableTitle').textContent = qKeys.map(fmtQK).join(', ');
  const gridEl = document.getElementById('lateQtrEmpGrid');
  if (gridEl) {
    const monthsInRange = keys.filter(mk => qKeys.includes(quarterKeyOf(mk)));
    const sectionsHtml = monthsInRange.map(mk => {
      const empList = getLateTotals(mk, '__all__').filter(t => t.totalMin > 0).sort((a,b)=>b.totalMin-a.totalMin);
      if (!empList.length) return '';
      return `<div class="late-grid-month-title">${fmtMK(mk)}</div>${buildLateGridTableHTML(empList)}`;
    }).filter(Boolean).join('');
    gridEl.innerHTML = sectionsHtml || '<div style="text-align:center;padding:14px;color:var(--text2);font-size:12.5px">Không có dữ liệu.</div>';
  }
}

// ============================================================
//  INIT
// ============================================================
function init() {
  try {
    loadSyncConfig();
    refreshSyncBadgeIdle();
    const ok   = loadDB();
    const keys = Object.keys(DB).sort();
    if (keys.length) { activeMK = keys[keys.length-1]; activePeriod = null; }
    loadLateDB();
    const lm = Object.keys(LATE_DB).sort();
    if (lm.length) activeLateMK = lm[lm.length-1];
    loadOffDB();
    loadWlbXls();
    loadProjectsDB();
    loadProjectsTombstones();
    loadDirtyPlanKeys();
    loadUsersDB();
    loadNotifs();
    rebuildLateUI();
    renderWlbSummary();
    document.getElementById('loadingState').style.display = 'none';
    document.getElementById('appBody').style.display = 'block';
    // Nếu phiên này đã chọn vai trò rồi (refresh lại trang cùng tab) thì khỏi hỏi lại — ngược lại
    // vẫn hiện màn hình chọn vai trò (đã hiện sẵn theo mặc định trong HTML).
    if (!window.CLOUD_ON && sessionStorage.getItem(ROLE_KEY)) {
      const gate = document.getElementById('roleGate');
      if (gate) gate.style.display = 'none';
    }
    applyRoleUI();
    notifOnRoleChange();
    if ((!ok || !keys.length) && !window.CLOUD_ON) loadDemo();
    else rebuildUI();
  } catch (err) {
    console.error('init error:', err);
    const ls = document.getElementById('loadingState');
    ls.innerHTML = `<div style="color:#B14B3F;font-size:13px;text-align:left;max-width:500px;margin:0 auto">
      <strong>Lỗi khi tải app:</strong><br>${err.message}<br><br>
      <button class="btn" onclick="localStorage.removeItem('${STORAGE_KEY}');location.reload()">Xóa dữ liệu lỗi & tải lại</button>
    </div>`;
  }
}

// ============================================================
//  THÔNG BÁO (🔔) — chuông + số chưa đọc + khung nhảy ra góc phải + thông báo của Chrome/Windows
// ============================================================
// App OT không có máy chủ realtime như app KPI, nên thông báo đi theo cơ chế đồng bộ Sheet có sẵn:
//  • Sự kiện (User nhập Lý do/Kế hoạch, luân chuyển NV, thêm dự án, Admin up dữ liệu, duyệt/từ chối)
//    tạo 1 thông báo trên máy người thao tác → được đẩy lên Sheet khi bấm "Lưu & Đồng bộ".
//  • Người nhận thấy khi "Update data", và Quản lý/Admin còn được tự kiểm tra mỗi 3 phút + khi quay lại tab.
// to: 'mgr' (Admin + Quản lý/Sub-admin) | 'all' (mọi người). Không báo cho chính người thao tác.
const NOTIFS_KEY = 'ot_manager_notifs_v1';
const NOTIF_DEVICE_KEY = 'ot_manager_device_id_v1';
let NOTIFS_DB = []; // [{id,k,to,type,ic,title,body,mk,fromId,from,at,readBy:[]}]
let notifSeen = null, notifPollTimer = null;
function loadNotifs() { try { const r = localStorage.getItem(NOTIFS_KEY); if (r) NOTIFS_DB = JSON.parse(r) || []; } catch(e) {} }
function saveNotifs() { try { localStorage.setItem(NOTIFS_KEY, JSON.stringify(NOTIFS_DB)); } catch(e) {} cloudTouch(); }
function notifMyId() {
  if (window.CLOUD_USER) return window.CLOUD_USER.uid;
  if (isAdmin()) return 'admin';
  if (isSubAdmin()) return 'sub:' + (sessionStorage.getItem('ot_manager_username') || '');
  let d = ''; try { d = localStorage.getItem(NOTIF_DEVICE_KEY); if (!d) { d = 'dev:' + Math.random().toString(36).slice(2, 10); localStorage.setItem(NOTIF_DEVICE_KEY, d); } } catch(e) { d = 'dev:x'; }
  return d;
}
function notifActorLabel() {
  if (window.CLOUD_USER) return (isAdmin() ? 'Admin ' : isSubAdmin() ? 'Quản lý ' : '') + (window.CLOUD_USER.name || window.CLOUD_USER.email);
  if (isAdmin()) return 'Admin';
  if (isSubAdmin()) return 'Quản lý ' + (sessionStorage.getItem('ot_manager_username') || '');
  return 'User';
}
function notify(to, o) {
  const me = notifMyId();
  const id = o.k ? `${o.k}|${me}` : `n${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const n = { id, k: o.k || '', to, type: o.type || '', ic: o.ic || '🔔', title: String(o.title || '').slice(0, 140), body: String(o.body || '').slice(0, 300),
    mk: o.mk || '', fromId: me, from: notifActorLabel(), at: Date.now(), readBy: [] };
  NOTIFS_DB = NOTIFS_DB.filter(x => x.id !== id); NOTIFS_DB.push(n);
  saveNotifs();
  if (typeof apUnsynced !== 'undefined') apUnsynced = true;
}
// Ghép 2 danh sách theo id: bản có `at` mới hơn thắng; cùng `at` thì gộp readBy. Bỏ thông báo >60 ngày, giữ tối đa 300.
function mergeNotifs(local, sheet) {
  const map = {};
  [...(sheet || []), ...(local || [])].forEach(n => {
    if (!n || !n.id) return;
    const a = map[n.id];
    if (!a || (n.at || 0) > (a.at || 0)) map[n.id] = { ...n, readBy: [...(n.readBy || [])] };
    else if ((n.at || 0) === (a.at || 0)) a.readBy = [...new Set([...(a.readBy || []), ...(n.readBy || [])])];
  });
  const cutoff = Date.now() - 60 * 864e5;
  return Object.values(map).filter(n => (n.at || 0) >= cutoff).sort((a, b) => a.at - b.at).slice(-300);
}
function notifVisible(n) {
  if (n.fromId === notifMyId()) return false;
  if (n.to === 'all') return true;
  if (n.to === 'mgr') return isManager();
  return false;
}
const notifIsUnread = n => !(n.readBy || []).includes(notifMyId());
function notifList() { return NOTIFS_DB.filter(notifVisible).sort((a, b) => b.at - a.at); }
function notifAgo(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.round(m / 60) + ' giờ trước' : new Date(t).toLocaleDateString('vi-VN');
}
const notifEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Cập nhật số trên chuông, hiện khung nhảy ra cho thông báo MỚI, làm mới panel nếu đang mở
function notifRefresh() {
  const list = notifList(), unread = list.filter(notifIsUnread);
  const badge = document.getElementById('notifBadge');
  if (badge) { badge.hidden = !unread.length; badge.textContent = unread.length > 99 ? '99+' : String(unread.length); }
  const tn = document.getElementById('thNotif');
  if (tn) {
    tn.hidden = !unread.length;
    if (unread.length) tn.innerHTML = `<span class="ni">🔔</span><div class="nb"><b>Bạn có ${unread.length} thông báo chưa đọc</b><span>${notifEsc(unread.slice(0, 2).map(n => n.title).join(' · '))}</span></div>`;
  }
  if (notifSeen === null) {
    notifSeen = new Set(list.map(n => n.id + '@' + n.at));
  } else {
    const fresh = list.filter(n => !notifSeen.has(n.id + '@' + n.at));
    fresh.forEach(n => notifSeen.add(n.id + '@' + n.at));
    fresh.filter(notifIsUnread).slice(0, 3).reverse().forEach(n => { notifPop(n); notifSystem(n); });
  }
  if (document.getElementById('notifPanel')) notifPanelRender();
}
function notifPop(n) {
  let box = document.getElementById('notifPop');
  if (!box) { box = document.createElement('div'); box.id = 'notifPop'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const el = document.createElement('div'); el.className = 'notif-pop-card'; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="ni">${notifEsc(n.ic || '🔔')}</span><div class="nb"><b>${notifEsc(n.title)}</b>${n.body ? `<span>${notifEsc(n.body)}</span>` : ''}<small>${n.sum ? 'Bấm để xem' : notifEsc((n.from ? n.from + ' · ' : '') + notifAgo(n.at))}</small></div><button class="x" title="Đóng">×</button>`;
  el.addEventListener('click', ev => { if (ev.target.closest('.x')) { el.remove(); return; } el.remove(); n.sum ? notifTogglePanel(true) : notifOpen(n.id); });
  box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 9000);
}
function notifSystem(n) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const sn = new Notification(n.title, { body: n.body || '', tag: n.id });
    sn.onclick = () => { window.focus(); notifOpen(n.id); sn.close(); };
  } catch(e) {}
}
function notifMarkRead(ids) {
  const me = notifMyId(); let ch = false;
  NOTIFS_DB.forEach(n => { if (ids.includes(n.id) && !(n.readBy || []).includes(me)) { n.readBy = [...(n.readBy || []), me]; ch = true; } });
  if (ch) { saveNotifs(); notifRefresh(); }
}
function notifOpen(id) {
  const n = NOTIFS_DB.find(x => x.id === id); if (!n) return;
  notifMarkRead([id]);
  const p = document.getElementById('notifPanel'); if (p) p.remove();
  if (n.type === 'data') { goPage('dash'); return; }
  goPage('action');
  const sel = document.getElementById('actionPlanMonthSel');
  if (n.mk && sel && [...sel.options].some(o => o.value === n.mk)) { sel.value = n.mk; renderActionPlan(); }
}
function notifPanelRender() {
  const p = document.getElementById('notifPanel'); if (!p) return;
  const list = notifList();
  const sys = 'Notification' in window ? Notification.permission : 'unsupported';
  p.innerHTML = `<div class="nph"><b>Thông báo <span style="font-weight:400;opacity:.7">/ Notifications</span></b>${list.some(notifIsUnread) ? '<button type="button" class="lnk" onclick="notifMarkRead(notifList().map(n=>n.id))">Đánh dấu đã đọc hết</button>' : ''}</div>
    ${sys === 'default' ? '<div class="npsys"><span>Bật thông báo trên máy tính để thấy cả khi đang mở tab khác.</span><button type="button" class="btn" style="padding:3px 10px;font-size:11px" onclick="notifAskPermission()">Bật</button></div>' : ''}
    <div class="npl">${list.length ? list.slice(0, 40).map(n => `<button type="button" class="npi ${notifIsUnread(n) ? 'un' : ''}" onclick="notifOpen('${n.id.replace(/'/g, "\\'")}')"><span class="ni">${notifEsc(n.ic)}</span><span class="nb"><b>${notifEsc(n.title)}</b>${n.body ? `<span>${notifEsc(n.body)}</span>` : ''}<small>${notifEsc(n.from)} · ${notifAgo(n.at)}</small></span></button>`).join('') : '<div class="npe">Chưa có thông báo nào.</div>'}</div>
    <div class="npf">${SYNC_URL ? '<button type="button" class="lnk" onclick="notifPollNow(true)">🔄 Kiểm tra thông báo mới</button>' : ''}</div>`;
}
function notifTogglePanel(forceOpen) {
  let p = document.getElementById('notifPanel');
  if (p) { if (!forceOpen) { p.remove(); return; } else return; }
  const pb = document.getElementById('notifPop'); if (pb) pb.innerHTML = '';
  p = document.createElement('div'); p.id = 'notifPanel'; document.body.appendChild(p); notifPanelRender();
  setTimeout(() => document.addEventListener('click', notifOutside, true), 0);
}
function notifOutside(ev) {
  const p = document.getElementById('notifPanel');
  if (!p) { document.removeEventListener('click', notifOutside, true); return; }
  if (!p.contains(ev.target) && !ev.target.closest('#notifBellBtn')) { p.remove(); document.removeEventListener('click', notifOutside, true); }
}
async function notifAskPermission() {
  try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Đã bật thông báo trên máy tính' : 'Chưa bật được thông báo'); notifPanelRender(); } catch(e) {}
}
// Quản lý/Admin: tự kiểm tra Sheet mỗi 3 phút (chỉ ghép phần thông báo, KHÔNG đụng dữ liệu khác)
async function notifPollNow(manual) {
  if (window.CLOUD_ON) return;
  if (!SYNC_URL) { if (manual) toast('Chưa cấu hình URL Sheet'); return; }
  try {
    const parsed = await fetchSheetParsed();
    if (parsed.notifs) { NOTIFS_DB = mergeNotifs(NOTIFS_DB, parsed.notifs); saveNotifs(); notifRefresh(); }
    if (manual) toast('Đã kiểm tra thông báo mới');
  } catch(e) { if (manual) toast('Không kiểm tra được thông báo: ' + e.message); }
}
function notifOnRoleChange() {
  notifSeen = null;
  notifRefresh();
  if (notifPollTimer) { clearInterval(notifPollTimer); notifPollTimer = null; }
  if (isManager() && SYNC_URL) {
    setTimeout(() => notifPollNow(false), 2500);
    notifPollTimer = setInterval(() => { if (!document.hidden) notifPollNow(false); }, 3 * 60 * 1000);
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && isManager() && SYNC_URL) notifPollNow(false); });

// ============================================================
//  APP INIT (password gate removed)
// ============================================================
document.getElementById('loadingState').style.display = 'block';
init();
