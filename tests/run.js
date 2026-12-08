// Chạy: node tests/run.js [đường-dẫn-file-backup.json]
// 1) cú pháp mọi file JS  2) test các phép tính (OT, quota, kỳ công, ngưỡng, Chủ nhật liên tiếp, tổng OT)
// 3) mở từng trang, không được có lỗi JS  4) nếu có file backup: kiểm tra dữ liệu thật + báo dữ liệu bất thường
// Không sửa dữ liệu, không gọi Firebase; thoát mã 1 nếu có test hỏng.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), BACKUP = process.argv[2];
let pass = 0, fail = 0; const fails = [];
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; fails.push(name + (extra !== undefined ? '  → ' + extra : '')); } };

(async () => {
  // 1. cú pháp
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'))) {
    try { new Function(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')); ok('cú pháp js/' + f, true); } catch (e) { ok('cú pháp js/' + f, false, e.message); }
  }
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(700);
  await p.evaluate(() => { document.querySelectorAll('#loginGate,#roleGate,.lg-wrap').forEach(e => e.style.display = 'none'); document.getElementById('appBody').style.display = 'block'; window.isManager = () => true; });

  // 2. phép tính
  const T = await p.evaluate(() => {
    const r = {}, near = (a, b) => Math.abs(a - b) < 1e-3;
    const w = (i, o) => computeDayWorked(i, o, '2026-11-02');
    r.worked_8_17 = w('08:00', '17:00').worked;          // 9h trừ nghỉ trưa 1h = 8
    r.worked_early = w('06:30', '17:00').worked;         // vào sớm tính từ 8:00
    r.worked_half = w('08:00', '12:00').worked;
    r.worked_noout = w('08:00', null).worked;            // thiếu giờ ra → 0
    r.night_23 = near(w('08:00', '23:00').night, 1);
    r.quota = [getDayQuota('2026-11-02'), getDayQuota('2026-11-07'), getDayQuota('2026-11-08'), getDayQuota('2026-01-01')];   // T2, T7, CN, lễ
    r.dayOt = [dayOtH(9.5, 8), dayOtH(7, 8), dayOtH(4, 0)];
    r.mk = ['2026-09-15', '2026-09-16', '2026-12-15', '2026-12-16', '2026-01-15'].map(s => companyMonthKeyOf(new Date(s + 'T00:00:00')));
    r.cycleStart = isoDate(cycleStartOf('2026-10'));
    r.st = [45, 45.01, 70, 70.01].map(stOf);
    r.sundaysCycle = odSundaysOfCycle('2026-12');
    // chuỗi Chủ nhật liên tiếp
    const rng = (a, b, skip) => { const o = {}; for (let d = new Date(a + 'T00:00:00'); d <= new Date(b + 'T00:00:00'); d.setDate(d.getDate() + 1)) { const i = isoDate(new Date(d)); if (!(skip || []).includes(i)) o[i] = 8; } return o; };
    DB = { '2026-12': { employees: {
      A: { dept: 'S-ED', staffCode: 'E1', days: rng('2026-11-22', '2026-12-06'), quotaDays: {} },                              // 3 CN liền
      B: { dept: 'S-AD', staffCode: 'E2', days: rng('2026-11-22', '2026-11-29', ['2026-11-25']), quotaDays: {} },             // có ngày nghỉ giữa 2 CN
      C: { dept: 'S-ED', staffCode: 'E3', days: rng('2026-11-29', '2026-12-06'), quotaDays: {} },                              // 2 CN liền
      D: { dept: 'S-ED', staffCode: 'E4', days: { '2026-11-22': 8, '2026-12-06': 8 }, quotaDays: {} },                         // 2 CN không liền
      F: { dept: 'S-QC', staffCode: 'E5', days: rng('2026-11-23', '2026-11-27'), quotaDays: {} } }, names: [], depts: {}, snapshots: [] } };
    const st = odStats('2026-12'), by = {}; st.forEach(x => by[x.code] = x.maxRun);
    r.runs = by;
    // OT kỳ = cộng OT từng ngày, mỗi ngày MAX(0, giờ làm − quota), không bù trừ giữa các ngày (đúng như trang Công thức)
    const q = {}; ['2026-11-23', '2026-11-24', '2026-11-25'].forEach(i => q[i] = 8);
    DB = { '2026-12': { employees: { X: { dept: 'S-ED', staffCode: 'X1', days: { '2026-11-23': 10, '2026-11-24': 9, '2026-11-25': 7 }, quotaDays: q }, Y: { dept: 'S-ED', staffCode: 'Y1', days: { '2026-11-23': 6 }, quotaDays: { '2026-11-23': 8 } } }, names: ['X', 'Y'], depts: { 'S-ED': ['X', 'Y'] }, snapshots: [] } };
    activeMK = '2026-12';
    const tot = getTotals('2026-12'); r.totX = (tot.find(t => t.name === 'X') || {}).total; r.totY = (tot.find(t => t.name === 'Y') || {}).total;
    r.otSum = otSumRange(DB['2026-12'].employees.X);
    return r;
  });
  ok('giờ làm 08:00–17:00 = 8h', T.worked_8_17 === 8, T.worked_8_17);
  ok('vào sớm trước 8h vẫn tính từ 8:00', T.worked_early === 8, T.worked_early);
  ok('08:00–12:00 = 4h', T.worked_half === 4, T.worked_half);
  ok('thiếu giờ ra → 0h', T.worked_noout === 0);
  ok('OT sau 22h tính đúng', T.night_23);
  ok('quota T2=8 · T7=4 · CN=0 · lễ=0', JSON.stringify(T.quota) === '[8,4,0,0]', JSON.stringify(T.quota));
  ok('OT ngày = giờ làm − quota (không âm)', JSON.stringify(T.dayOt) === '[1.5,0,4]', JSON.stringify(T.dayOt));
  ok('khoá kỳ công: 15→cùng tháng, 16→tháng sau', JSON.stringify(T.mk) === '["2026-09","2026-10","2026-12","2027-01","2026-01"]', JSON.stringify(T.mk));
  ok('kỳ 2026-10 bắt đầu 16/09', T.cycleStart === '2026-09-16', T.cycleStart);
  ok('ngưỡng 45h/70h: ≤45 xanh, >45 vàng, >70 đỏ', JSON.stringify(T.st) === '["o","w45","w45","d"]', JSON.stringify(T.st));
  ok('Chủ nhật trong kỳ 12/2026', JSON.stringify(T.sundaysCycle) === '["2026-11-22","2026-11-29","2026-12-06","2026-12-13"]', JSON.stringify(T.sundaysCycle));
  ok('3 CN liền → chuỗi 3', T.runs.E1 === 3, JSON.stringify(T.runs));
  ok('2 CN có ngày nghỉ giữa → không cảnh báo', T.runs.E2 === 1, JSON.stringify(T.runs));
  ok('2 CN liền → chuỗi 2', T.runs.E3 === 2, JSON.stringify(T.runs));
  ok('2 CN không sát nhau → không cảnh báo', T.runs.E4 === 1, JSON.stringify(T.runs));
  ok('NV chỉ làm T2–T6 không vào danh sách CN', T.runs.E5 === undefined, JSON.stringify(T.runs));
  ok('tổng OT kỳ = cộng OT từng ngày (X: 2+1+0=3)', Math.abs(T.totX - 3) < 1e-3, T.totX);
  ok('getTotals khớp otSumRange', Math.abs(T.totX - T.otSum) < 1e-3, T.totX + ' vs ' + T.otSum);
  ok('tổng OT kỳ không âm (Y)', T.totY === 0, T.totY);

  // 3. mở từng trang với dữ liệu giả
  const pages = ['dash', 'dept', 'employees', 'compare', 'late', 'wlb', 'action', 'formula'];
  for (const pg of pages) {
    errs.length = 0;
    await p.evaluate(pg => { try { goPage(pg); } catch (e) { window.__e = e.message; } }, pg); await p.waitForTimeout(500);
    ok('mở trang ' + pg + ' không lỗi', errs.length === 0, errs.join(' | '));
  }
  for (const t of ['week', 'month', 'quarter', 'year', 'off']) { errs.length = 0; await p.evaluate(t => { goPage('late'); setLateTab(t); }, t); await p.waitForTimeout(500); ok('Late & Off-day tab ' + t + ' không lỗi', errs.length === 0, errs.join(' | ')); }
  errs.length = 0; await p.evaluate(() => { festFxPlay('xmas', 2026); festFxPlay('ny', 2027); festFxPlay('tet', 2027); annShow(annInfo() || { id: 'x', mk: '2026-12', last: '2026-12-06', over45: 0, over70: 0, seq: 0 }, true); }); await p.waitForTimeout(600);
  ok('hiệu ứng ngày lễ + thông báo không lỗi', errs.length === 0, errs.join(' | '));
  ok('hiệu ứng đúng ngày: 25/12, 01/01, mùng 1 Tết', await p.evaluate(() => [festFxToday(new Date(2026, 11, 25)).kind, festFxToday(new Date(2027, 0, 1)).kind, festFxToday(new Date(2027, 1, 6)).kind, String(festFxToday(new Date(2026, 11, 8)))].join()) === 'xmas,ny,tet,null');

  // 4. dữ liệu thật
  let audit = null;
  if (BACKUP && fs.existsSync(BACKUP)) {
    const raw = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
    await p.evaluate(() => { document.getElementById('festFx')?.remove(); document.getElementById('annModal')?.remove(); });
    errs.length = 0;
    audit = await p.evaluate(d => {
      DB = d.ot; LATE_DB = d.late || {}; activeMK = Object.keys(DB).sort().pop();
      const out = { cycles: {}, errors: [] };
      Object.keys(DB).sort().forEach(mk => {
        let sun = 0, sat = 0, satH = 0, n = 0, days = 0;
        Object.values(DB[mk].employees).forEach(e => { n++; Object.keys(e.days || {}).forEach(i => { const h = e.days[i]; if (!(h > 0)) return; days++; const w = new Date(i + 'T00:00:00').getDay(); if (w === 0) sun++; if (w === 6) { sat++; satH += h; } }); });
        out.cycles[mk] = { nv: n, days, sunday: sun, saturday: sat, satAvg: sat ? +(satH / sat).toFixed(1) : 0 };
      });
      ['dash', 'dept', 'employees', 'compare', 'late', 'wlb'].forEach(pg => { try { goPage(pg); } catch (e) { out.errors.push(pg + ': ' + e.message); } });
      ['week', 'month', 'quarter', 'year', 'off'].forEach(t => { try { setLateTab(t); } catch (e) { out.errors.push('late-' + t + ': ' + e.message); } });
      return out;
    }, raw);
    await p.waitForTimeout(1500);
    ok('trang chạy với dữ liệu THẬT không lỗi', audit.errors.length === 0 && errs.length === 0, audit.errors.concat(errs).slice(0, 3).join(' | '));
    // kỳ bất thường: số lượt làm Chủ nhật > 2× trung vị các kỳ
    const sundays = Object.values(audit.cycles).map(c => c.sunday).sort((a, b) => a - b), med = sundays[Math.floor(sundays.length / 2)];
    audit.suspect = Object.entries(audit.cycles).filter(([, c]) => c.sunday > 2 * med).map(([k, c]) => `${k}: ${c.sunday} lượt CN (trung vị ${med}), thứ Bảy TB ${c.satAvg}h`);
  }
  await p.screenshot({ path: path.join(__dirname, 'last-run.png') });
  await b.close();
  console.log(`\nĐẠT ${pass} · HỎNG ${fail}`);
  fails.forEach(f => console.log('  ✗ ' + f));
  if (audit) { console.log('\nDữ liệu thật — các kỳ có dấu hiệu bất thường:'); (audit.suspect.length ? audit.suspect : ['không có']).forEach(s => console.log('  ! ' + s)); }
  process.exit(fail ? 1 : 0);
})();
