// ============================================================
//  THÔNG BÁO CẬP NHẬT OT — hiện 1 lần cho mỗi người dùng khi vào app sau mỗi lần OT được cập nhật (hàng tuần).
//  Nhận biết "bản cập nhật mới" bằng (kỳ công mới nhất + ngày chấm công cuối cùng trong dữ liệu): tuần sau upload thêm
//  dữ liệu thì mã này đổi → thông báo hiện lại. Người dùng bấm OK mới đóng; mỗi người (mỗi trình duyệt) chỉ thấy 1 lần/lần cập nhật.
// ============================================================
function annInfo() {
  const keys = Object.keys(DB || {}).sort(); if (!keys.length) return null;
  const mk = keys[keys.length - 1], emps = (DB[mk] && DB[mk].employees) || {};
  let last = '';
  Object.values(emps).forEach(e => { Object.keys(e.quotaDays || e.days || {}).forEach(i => { if (i > last) last = i; }); });
  if (!last) return null;
  const tot = (typeof getTotals === 'function' ? getTotals(mk) : []) || [];
  let seq = 0; try { seq = typeof odStats === 'function' ? odStats(mk).filter(r => r.maxRun >= 2).length : 0; } catch (e) { }
  return { id: `${mk}|${last}`, mk, last, over45: tot.filter(t => t.total > 45 && t.total <= 70).length, over70: tot.filter(t => t.total > 70).length, seq, n: tot.length };
}
function annUserKey() { try { return 'ot_ann_seen_' + ((window.CLOUD_USER && window.CLOUD_USER.uid) || 'local'); } catch (e) { return 'ot_ann_seen_local'; } }
function annClose() {
  const i = window._annCur; try { if (i) localStorage.setItem(annUserKey(), i.id); } catch (e) { }
  const e = document.getElementById('annModal'); if (e) { e.classList.add('out'); setTimeout(() => e.remove(), 250); }
}
function annShow(info, force) {
  info = info || annInfo(); if (!info) return;
  if (document.getElementById('annModal')) return;
  window._annCur = force ? null : info;
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const line = (dot, txt) => `<li><i class="ann-d ${dot}"></i><span>${txt}</span></li>`;
  const m = document.createElement('div'); m.id = 'annModal'; m.className = 'ann-ov'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="ann-box"><div class="ann-ic">📣</div><h2>Dữ liệu OT đã được cập nhật</h2>
    <p class="ann-sub">Dữ liệu chấm công đến hết ngày <b>${dm(info.last)}</b> · Kỳ công ${typeof fmtMK === 'function' ? fmtMK(info.mk) : info.mk} (16 → 15)</p>
    <ul>${line('y', `<b>${info.over45}</b> NV đang vượt <b>45h</b> OT (vàng)`)}${line('r', `<b>${info.over70}</b> NV đã vượt <b>70h</b> OT (đỏ)`)}${line('r', `<b>${info.seq}</b> NV làm <b>2 Chủ nhật liên tiếp</b> không có ngày nghỉ`)}</ul>
    <p class="ann-note">Vui lòng xem mục <b>Tổng quan OT</b> và <b>Late &amp; Off-day</b> để biết chi tiết và có kế hoạch điều chỉnh OT/ngày nghỉ.</p>
    <button class="ann-ok" id="annOk" type="button">OK, đã đọc</button></div>`;
  document.body.appendChild(m);
  const ok = document.getElementById('annOk'); ok.onclick = annClose; ok.focus();
}
// Gọi sau khi dữ liệu đã tải xong (và mỗi khi dữ liệu cloud đổi): chỉ hiện nếu người này chưa xem bản cập nhật hiện tại
function annCheck() {
  try {
    const ab = document.getElementById('appBody'); if (!ab || !ab.offsetParent) return;   // chưa đăng nhập xong thì chưa hiện
    const info = annInfo(); if (!info) return;
    if (localStorage.getItem(annUserKey()) === info.id) return;
    annShow(info);
  } catch (e) { console.warn('ann', e); }
}
