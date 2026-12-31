// ═══════════════════════════════════════════════════════════════════════════
//  OFF DAY · CHỦ NHẬT  (tab "Đi trễ" → "Off day")
//  Cảnh báo NV làm việc từ 2 Chủ nhật trở lên trong 1 kỳ công (16 → 15). Dữ liệu lấy tự động từ file chấm công OT
//  (DB[mk].employees[name].days: giờ làm từng ngày). Chỉ CẢNH BÁO để quản lý biết — không tự trừ ngày nghỉ bù.
//  Dashboard: Tuần (từng Chủ nhật trong kỳ) / Tháng (các kỳ gần nhất) / Quý.
// ═══════════════════════════════════════════════════════════════════════════
let OD_MODE = 'month', OD_MK = '', OD_Q = '';
const OD_WARN = 2, OD_HIGH = 3;               // ≥2 Chủ nhật: cảnh báo; ≥3: cảnh báo cao
const OD_ES = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function odFmtDM(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
function odQuarterOf(mk) { const [y, m] = mk.split('-').map(Number); return `${y}-Q${Math.ceil(m / 3)}`; }
function odQuarterLabel(qk) { const [y, q] = qk.split('-Q'); return `Quý ${q}/${y}`; }
function odProjOf(code, mk) {
  try {
    if (!code || typeof projKeyForEmp !== 'function') return '';
    const k = projKeyForEmp(code, mk); if (!k) return '';
    const pr = k.split('::')[1] || '';
    return pr.startsWith('__') ? '' : projShort(pr);   // __DEPT_ALL__, __SED_ALL__… là khoá nội bộ, không phải dự án
  } catch (e) { return ''; }
}

// Thống kê Chủ nhật của 1 kỳ: [{name, code, dept, proj, sundays:[iso], hours}]  (chỉ NV có ≥1 Chủ nhật làm việc)
function odStats(mk) {
  const m = DB[mk]; if (!m) return [];
  const out = [];
  Object.keys(m.employees || {}).forEach(name => {
    const e = m.employees[name], d = e.days || {}, q = e.quotaDays || {};
    const sundays = []; let hours = 0;
    Object.keys(d).sort().forEach(iso => {
      if (!(d[iso] > 0)) return;
      if (new Date(iso + 'T00:00:00').getDay() !== 0) return;
      sundays.push(iso); hours += dayOtH(d[iso], q[iso]);
    });
    if (!sundays.length) return;
    // Chủ nhật LIÊN TIẾP không có ngày nghỉ: 2 Chủ nhật cách đúng 7 ngày, cả 6 ngày ở giữa đều có giờ làm
    const addD = (iso, n) => { const x = new Date(iso + 'T00:00:00'); x.setDate(x.getDate() + n); return isoDate(x); };
    const linked = (a, b) => { if (addD(a, 7) !== b) return false; for (let i = 1; i <= 6; i++) if (!(d[addD(a, i)] > 0)) return false; return true; };
    const warnSuns = []; let maxRun = 1, run = [sundays[0]]; const restPairs = [];
    const close = () => { if (run.length >= 2) { warnSuns.push(...run); } maxRun = Math.max(maxRun, run.length); };
    for (let i = 1; i < sundays.length; i++) {
      if (addD(sundays[i - 1], 7) === sundays[i] && !linked(sundays[i - 1], sundays[i])) restPairs.push([sundays[i - 1], sundays[i]]);
      if (linked(sundays[i - 1], sundays[i])) run.push(sundays[i]); else { close(); run = [sundays[i]]; }
    }
    close();
    const code = e.staffCode || e.code || '';
    out.push({ name, code, dept: e.dept || '', proj: odProjOf(code, mk), sundays, hours, warnSuns, maxRun, restPairs });
  });
  return out;
}
// Các Chủ nhật (lịch) nằm trong kỳ công mk: từ 16 tháng trước đến 15 tháng mk
function odSundaysOfCycle(mk) {
  const s = cycleStartOf(mk), [y, mm] = mk.split('-').map(Number), e = new Date(y, mm - 1, 15);
  const res = []; for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) if (d.getDay() === 0) res.push(isoDate(new Date(d)));
  return res;
}

function odKeys() { return yearKeys(DB); }
function odSetMode(m) { OD_MODE = m; renderOffDay(); }
function odSetMK(v) { OD_MK = v; renderOffDay(); }
function odSetQ(v) { OD_Q = v; renderOffDay(); }


function odRow(r, chips, count, hours, high, note, mk) {
  const rid = 'odd_' + (r.code || r.name).replace(/[^a-zA-Z0-9]/g, '_') + '_' + (mk || '').replace('-', '');
  return `<tr style="cursor:pointer" title="Bấm để xem giờ vào/ra từng ngày" onclick="odToggle('${rid}','${mk || ''}','${OD_ES(r.name).replace(/'/g, "\\'")}')"><td><span class="od-dot"></span><strong>${OD_ES(r.code)}</strong> · ${OD_ES(r.name)}</td>
    <td>${OD_ES(r.dept)}${r.proj ? ' · ' + OD_ES(r.proj) : ''}</td>
    <td>${chips.map(c => `<span class="od-chip">${OD_ES(c)}</span>`).join('')}</td>
    <td style="text-align:center"><strong>${count}</strong></td><td>${fmtH(hours)}</td>
    <td><span class="od-pill ${high ? 'hi' : 'lo'}">${high ? 'Cảnh báo cao' : 'Cảnh báo'}</span>${note ? `<div style="font-size:10.5px;color:var(--text3);margin-top:2px">${note}</div>` : ''}</td></tr><tr id="${rid}" style="display:none"><td colspan="6" style="background:var(--bg2)"></td></tr>`;
}

let OD_LAST_ROWS = [];
function renderOffDay() {
  const host = document.getElementById('late-off'); if (!host) return;
  const keys = odKeys();
  const modeBtn = (m, t) => `<button class="wbtn ${OD_MODE === m ? 'active' : ''}" onclick="odSetMode('${m}')" style="font-size:12.5px;padding:6px 16px">${t}</button>`;
  if (!keys.length) { host.innerHTML = '<div class="card"><div style="text-align:center;padding:24px;color:var(--text2)">Chưa có dữ liệu chấm công OT — hãy upload file ở Tổng quan OT.</div></div>'; return; }
  if (!OD_MK || !keys.includes(OD_MK)) OD_MK = keys[keys.length - 1];
  const qKeys = [...new Set(keys.map(odQuarterOf))].sort();
  if (!OD_Q || !qKeys.includes(OD_Q)) OD_Q = odQuarterOf(OD_MK);

  // ── dữ liệu theo chế độ ──
  let kpi, labels = [], s1 = [], s2 = [], rows = [], tableTitle = '', legend = ['1 Chủ nhật', '≥ 2 Chủ nhật (cảnh báo)'], deptMap = {};
  const addDept = r => { const k = (r.dept || '—') + (r.proj ? ' · ' + r.proj : ''); deptMap[k] = (deptMap[k] || 0) + 1; };
  if (OD_MODE === 'quarter') {
    const months = keys.filter(k => odQuarterOf(k) === OD_Q);
    const byEmp = {};   // name → {code,dept,proj, perMonth:{mk:{n,hours}}}
    months.forEach(mk => odStats(mk).forEach(r => { const o = byEmp[r.name] || (byEmp[r.name] = { r, per: {} }); o.per[mk] = { n: r.maxRun, cnt: r.sundays.length, hours: r.hours }; o.r = r; }));
    const all = Object.values(byEmp);
    labels = months.map(mk => fmtMK(mk)); 
    s2 = months.map(mk => all.filter(o => o.per[mk] && o.per[mk].n >= OD_WARN).length);
    s1 = months.map((mk, i) => all.filter(o => o.per[mk]).length - s2[i]);
    legend = ['Có làm Chủ nhật (chưa liên tiếp)', '2 Chủ nhật liên tiếp, không nghỉ (cảnh báo)'];
    const warned = all.filter(o => Object.values(o.per).some(p => p.n >= OD_WARN));
    warned.forEach(o => addDept(o.r));
    rows = warned.map(o => {
      const tot = Object.values(o.per).reduce((a, p) => a + p.cnt, 0), hrs = Object.values(o.per).reduce((a, p) => a + p.hours, 0);
      const wm = months.filter(mk => o.per[mk] && o.per[mk].n >= OD_WARN);
      return { o, tot, hrs, wm, html: odRow(o.r, months.filter(mk => o.per[mk]).map(mk => `T${+mk.slice(5)}: ${o.per[mk].cnt} CN${o.per[mk].n >= 2 ? ' liên tiếp' : ''}`), tot, hrs, wm.length >= 2 || Object.values(o.per).some(p => p.n >= OD_HIGH), `${wm.length} kỳ cảnh báo`, wm[wm.length - 1]), sort: wm.length * 100 + tot };
    }).sort((a, b) => b.sort - a.sort);
    kpi = { workers: all.length, warn: warned.length, trips: all.reduce((a, o) => a + Object.values(o.per).reduce((x, p) => x + p.cnt, 0), 0), hours: all.reduce((a, o) => a + Object.values(o.per).reduce((x, p) => x + p.hours, 0), 0), sub: odQuarterLabel(OD_Q) + ' · ' + months.length + ' kỳ công' };
    tableTitle = `NV bị cảnh báo trong ${odQuarterLabel(OD_Q)} (2 Chủ nhật liên tiếp không nghỉ, trong ít nhất 1 kỳ)`;
  } else {
    const st = odStats(OD_MK), warned = st.filter(r => r.maxRun >= OD_WARN);
    warned.forEach(addDept);
    rows = warned.map(r => ({ html: odRow(r, r.warnSuns.map(odFmtDM), r.maxRun, r.hours, r.maxRun >= OD_HIGH, '', OD_MK), sort: r.maxRun * 1000 + r.hours }))
      .sort((a, b) => b.sort - a.sort);
    kpi = { workers: st.length, warn: warned.length, trips: st.reduce((a, r) => a + r.sundays.length, 0), hours: st.reduce((a, r) => a + r.hours, 0), sub: fmtMK(OD_MK) };
    tableTitle = `NV làm 2 Chủ nhật liên tiếp không có ngày nghỉ — kỳ ${fmtMK(OD_MK)}`;
    if (OD_MODE === 'week') {
      const suns = odSundaysOfCycle(OD_MK);
      labels = suns.map(odFmtDM);
      legend = ['Làm Chủ nhật (chưa liên tiếp)', 'Chủ nhật nằm trong chuỗi liên tiếp (cảnh báo)'];
      suns.forEach((iso, i) => {
        let a = 0, b = 0;
        st.forEach(r => { if (r.sundays.indexOf(iso) < 0) return; if (r.warnSuns.includes(iso)) b++; else a++; });
        s1.push(a); s2.push(b);
      });
    } else {
      const upto = Object.keys(DB).sort().filter(k => k <= OD_MK).slice(-6);
      labels = upto.map(mk => fmtMK(mk));
      upto.forEach(mk => { const x = odStats(mk); const w = x.filter(r => r.maxRun >= OD_WARN).length; s2.push(w); s1.push(x.length - w); });
    }
  }
  OD_LAST_ROWS = rows;
  const deptRows = Object.entries(deptMap).sort((a, b) => b[1] - a[1]);
  const maxD = Math.max(1, ...deptRows.map(x => x[1]));
  const opt = (arr, cur, f) => arr.map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${f(k)}</option>`).join('');
  const hrsTxt = fmtH(kpi.hours);

  host.innerHTML = `
  <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;flex-wrap:wrap">
    <div style="display:flex;gap:3px;background:var(--bg2);padding:3px;border-radius:10px;border:1px solid var(--border)">${modeBtn('week', 'Tuần')}${modeBtn('month', 'Tháng')}${modeBtn('quarter', 'Quý')}</div>
    ${OD_MODE === 'quarter'
      ? `<span style="font-size:12px;color:var(--text2)">Quý:</span><select onchange="odSetQ(this.value)" style="min-width:150px">${opt(qKeys, OD_Q, odQuarterLabel)}</select>`
      : `<span style="font-size:12px;color:var(--text2)">Kỳ công:</span><select onchange="odSetMK(this.value)" style="min-width:150px">${opt(keys, OD_MK, k => fmtMK(k) + ' (16/' + pad2(((+k.slice(5)) + 10) % 12 + 1) + ' – 15/' + k.slice(5) + ')')}</select>`}
    <span style="font-size:11.5px;color:var(--text3)">Kỳ công tính từ 16 đến 15 · lấy tự động từ file chấm công OT</span>
  </div>
  <div class="metrics">
    <div class="mc"><div class="ml">NV làm Chủ nhật<span class="nt-en"> / Worked Sundays</span></div><div class="mv">${kpi.workers}</div><div class="ms">${OD_ES(kpi.sub)}</div></div>
    <div class="mc ${kpi.warn ? 'red' : 'green'}"><div class="ml">NV 2 CN liên tiếp, không nghỉ</div><div class="mv">${kpi.warn}</div><div class="ms">cần bố trí ngày nghỉ</div></div>
    <div class="mc amber"><div class="ml">Tổng lượt làm Chủ nhật</div><div class="mv">${kpi.trips}</div><div class="ms">1 lượt = 1 NV × 1 Chủ nhật</div></div>
    <div class="mc"><div class="ml">Tổng giờ làm Chủ nhật</div><div class="mv">${hrsTxt}</div><div class="ms">${kpi.trips ? 'TB ' + fmtH(kpi.hours / kpi.trips) + ' / lượt' : '—'}</div></div>
  </div>
  <div style="display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;margin-bottom:14px" class="od-grid">
    <div class="card ac-top ac-green"><div class="card-title">Dashboard số NV làm Chủ nhật — ${OD_MODE === 'week' ? 'từng Chủ nhật trong kỳ' : OD_MODE === 'month' ? 'các kỳ gần nhất' : 'các kỳ trong quý'}<i style="font-weight:400;font-size:11px;color:var(--text3)"> / Sunday workers</i></div>
      <div class="legend"><span><span class="ldot" style="background:#2D6CDF"></span>${legend[0]}</span><span><span class="ldot" style="background:#e0455a"></span>${legend[1]}</span></div>
      <div style="position:relative;height:280px"><canvas id="cOffDay"></canvas></div></div>
    <div class="card ac-top ac-purple"><div class="card-title">NV cảnh báo theo phòng ban · dự án</div>
      ${deptRows.length ? deptRows.map(([k, n], i) => `<div style="margin:0 0 12px;font-size:12.5px"><div style="display:flex;justify-content:space-between;margin-bottom:5px"><span>${OD_ES(k)}</span><b>${n}</b></div><div style="height:8px;border-radius:99px;background:var(--bg3);overflow:hidden"><i style="display:block;height:100%;width:${Math.round(n / maxD * 100)}%;border-radius:99px;background:linear-gradient(90deg,${['#e0455a', '#f59e0b', '#7B5EA7', '#2D6CDF', '#17a673'][i % 5]},${['#ff7a8c', '#fbc45a', '#a78bd6', '#5B8DEF', '#4fd1a5'][i % 5]})"></i></div></div>`).join('') : '<div style="color:var(--text2);font-size:13px;padding:14px 0">Không có NV nào bị cảnh báo 🎉</div>'}
    </div>
  </div>
  <div class="card ac-top ac-red"><div class="card-title" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span><span class="od-dot"></span>${OD_ES(tableTitle)}</span>
      <button class="btn" onclick="odExport()" style="padding:6px 12px">⬇ Xuất Excel</button></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Nhân viên</th><th>Phòng · Dự án</th><th>${OD_MODE === 'quarter' ? 'Chủ nhật theo kỳ' : 'Chủ nhật liên tiếp'}</th><th style="text-align:center">Số CN</th><th>Giờ làm CN</th><th>Trạng thái</th></tr></thead>
      <tbody>${rows.length ? rows.map(r => r.html).join('') : '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text2)">Không có NV nào làm 2 Chủ nhật liên tiếp không nghỉ 🎉</td></tr>'}</tbody></table></div>
    <div style="font-size:11.5px;color:var(--text3);margin-top:10px">Quy tắc: NV làm 2 Chủ nhật liên tiếp trong cùng kỳ công (16–15) và cả 6 ngày ở giữa đều có giờ làm (không có ngày nghỉ) thì bị cảnh báo; ≥ 3 Chủ nhật liên tiếp là cảnh báo cao. Nếu giữa 2 Chủ nhật có ngày nghỉ thì không cảnh báo. Chỉ để quản lý theo dõi.</div></div>`;

  killChart('cOffDay');
  const cv = document.getElementById('cOffDay'); if (!cv) return;
  CH['cOffDay'] = new Chart(cv, {
    type: 'bar',
    data: { labels, datasets: [
      { label: legend[0], data: s1, backgroundColor: '#2D6CDF', borderRadius: 4, maxBarThickness: 70 },
      { label: legend[1], data: s2, backgroundColor: '#e0455a', borderRadius: 4, maxBarThickness: 70 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${c.raw} NV` } } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: 'rgba(128,128,128,0.12)' } } } }
  });
}

function odExport() {
  try {
    const head = ['Mã NV', 'Họ tên', 'Phòng', 'Dự án', 'Số Chủ nhật', 'Giờ làm CN', 'Trạng thái'];
    const aoa = [head];
    OD_LAST_ROWS.forEach(r => {
      const tmp = document.createElement('table'); tmp.innerHTML = '<tbody>' + r.html + '</tbody>';
      const td = [...tmp.querySelector('tr').querySelectorAll('td')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
      const first = td[0].split(' · '); aoa.push([first[0], first.slice(1).join(' · '), td[1].split(' · ')[0], td[1].split(' · ').slice(1).join(' · '), td[2] + ' | ' + td[3], td[4], td[5]]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Off day CN');
    XLSX.writeFile(wb, `OffDay_ChuNhat_${OD_MODE === 'quarter' ? OD_Q : OD_MK}.xlsx`);
  } catch (e) { console.warn(e); if (typeof toast === 'function') toast('Không xuất được Excel: ' + e.message); }
}

// ═══ CẢNH BÁO TỰ ĐỘNG (chuông) — OT > 45h / > 70h và 2 Chủ nhật liên tiếp không nghỉ ═══
// Mỗi NV · mỗi kỳ · mỗi mức chỉ báo 1 lần (kiểm tra id đã tồn tại để không báo lại khi tải lại trang). Dùng chung cho HCM và HN.
function otAlertScan(mk) {
  try {
    if (!mk || !DB[mk] || typeof notify !== 'function' || typeof isManager !== 'function' || !isManager()) return;
    if (!window.CLOUD_ON || mk !== Object.keys(DB).sort().pop()) return;   // chỉ kỳ công mới nhất
    const me = notifMyId(), have = new Set(NOTIFS_DB.map(n => n.k));
    const send = (k, ic, title, body) => { if (have.has(k)) return; have.add(k); notify('mgr', { type: 'alert', k, ic, title, body, mk }); };
    const tots = getTotals(mk) || [];
    tots.forEach(t => {
      const id = t.staffCode || t.name;
      if (t.total > 70) send(`otal70:${mk}:${id}`, '🔴', `${id} · ${t.name} vượt 70h OT (${fmtH(t.total)})`, `Kỳ ${fmtMK(mk)} · ${t.dept || ''}`);
      else if (t.total > 45) send(`otal45:${mk}:${id}`, '🟡', `${id} · ${t.name} vượt 45h OT (${fmtH(t.total)})`, `Kỳ ${fmtMK(mk)} · ${t.dept || ''}`);
    });
    odStats(mk).filter(r => r.maxRun >= OD_WARN).forEach(r => send(`odal:${mk}:${r.code || r.name}`, '🔴', `${r.code || ''} · ${r.name} làm ${r.maxRun} Chủ nhật liên tiếp không nghỉ`, `${r.warnSuns.map(odFmtDM).join(', ')} · ${r.dept}${r.proj ? ' · ' + r.proj : ''}`));
  } catch (e) { console.warn('otAlertScan', e); }
}

// Chi tiết từng ngày (giờ vào/ra GỐC từ file chấm công) của chuỗi Chủ nhật liên tiếp — để quản lý đối chiếu ngay trên bảng
function odToggle(rid, mk, name) {
  const tr = document.getElementById(rid); if (!tr) return;
  const show = tr.style.display === 'none'; tr.style.display = show ? 'table-row' : 'none'; if (!show) return;
  const e = (DB[mk] && DB[mk].employees[name]) || null, td = tr.firstElementChild;
  if (!e) { td.innerHTML = 'Không có dữ liệu.'; return; }
  const st = odStats(mk).find(r => r.name === name); if (!st || !st.warnSuns.length) { td.innerHTML = 'Không có chuỗi Chủ nhật liên tiếp.'; return; }
  const a = st.warnSuns[0], z = st.warnSuns[st.warnSuns.length - 1], rows = [];
  for (let d = new Date(a + 'T00:00:00'); isoDate(d) <= z; d.setDate(d.getDate() + 1)) {
    const iso = isoDate(d), dow = d.getDay(), io = (e.io || {})[iso], [i, o] = io ? io.split('-') : ['', ''];
    const t = v => v === '' || v == null ? '—' : (typeof hmStr === 'function' ? hmStr(+v) : v);
    rows.push(`<tr${dow === 0 ? ' style="background:rgba(224,69,90,.08);font-weight:600"' : ''}><td>${odFmtDM(iso)}</td><td>${typeof DOW_VI !== 'undefined' ? DOW_VI[dow] : dow}</td><td>${t(i)}</td><td>${t(o)}</td><td>${(e.days || {})[iso] ? fmtH(e.days[iso]) : '—'}</td></tr>`);
  }
  td.innerHTML = `<div style="padding:6px 4px"><div style="font-size:12px;color:var(--text2);margin-bottom:6px">Giờ vào/ra gốc trong file chấm công (dòng đỏ = Chủ nhật). Nếu số liệu này sai so với thực tế thì lỗi nằm ở file chấm công, không phải ở app.</div>
    <table style="font-size:12px"><thead><tr><th>Ngày</th><th>Thứ</th><th>Giờ vào</th><th>Giờ ra</th><th>Giờ làm</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
