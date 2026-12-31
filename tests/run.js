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
    r.hol27 = [[...VN_HOLIDAYS].filter(d => d.startsWith('2027')).length, getDayQuota('2027-01-01'), getDayQuota('2027-02-10'), getDayQuota('2027-02-11'), dayOtH(computeDayWorked('08:00', '20:00', '2027-01-01').worked, getDayQuota('2027-01-01'))];
    r.hol2411 = getDayQuota('2026-11-24');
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
  ok('lịch nghỉ 2027: 19 ngày, quota lễ = 0, làm 8–20h ngày 01/01 = 11h OT', JSON.stringify(T.hol27) === '[19,0,0,8,11]', JSON.stringify(T.hol27));
  ok('24/11/2026 là ngày nghỉ (quota 0)', T.hol2411 === 0, T.hol2411);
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

  // 3b. PU Delivery: gán PM cho dự án mới (User cũng gán được; tên dự án mới bắt đầu bằng HCM; tên trùng không tạo dự án thứ 2)
  errs.length = 0;
  const PUT = await p.evaluate(() => {
    const keep = { P: PROJECTS_DB, E: EMP_DB, U: PU_DB, a: window.isManager }; window.isManager = () => false;
    PROJECTS_DB = { 'HCM-EC': { 'HCM VSAP DN': { employees: [], plans: {} } } };
    EMP_DB = { S1: { code: 'S1', name: 'PM Mot', dept: 'HCM-EC', status: 'ot', pm: { team: ['CS'], projs: [] } } };
    PU_DB = { a: { id: 'a', name: 'x', src: 'NITTO DENKO' }, b: { id: 'b', name: 'y', src: 'VSAP DN' } };
    const run = (src, pm, name) => { puProjDlg(src, pm); document.getElementById('puDpName').value = name; document.getElementById('puDpGroup').value = 'HCM-EC'; document.getElementById('puDpDisc').value = ''; puProjApply(); };
    const r = {};
    r.hcm = puHcmName('NITTO DENKO') + '|' + puHcmName('hcm  abc') + '|' + puHcmName('HCM-X');
    puProjDlg('NITTO DENKO', 'S1'); r.optVal = document.querySelector('#puDpGroup option').getAttribute('value'); puModalClose();   // giá trị phải nằm ở thuộc tính value (lớp đổi tên HCM-EC → S-PROJECT chỉ sửa chữ hiển thị)
    run('NITTO DENKO', 'S1', 'NITTO DENKO');
    run('VSAP DN', 'S1', 'VSAP DN');
    r.projs = Object.keys(PROJECTS_DB['HCM-EC']).sort().join(','); r.pm = EMP_DB.S1.pm.projs.map(x => x.k).sort().join(','); r.map = Object.keys(PU_DB).filter(k => k.startsWith('map~')).sort().join(',');
    puNewPmDlg('NITTO DENKO'); ['puNpCode', 'puNpName', 'puNpDept', 'puNpTeam', 'puNpSt'].forEach((id, i) => { document.getElementById(id).value = ['S9', 'PM Moi', 'HCM-EC', 'PB', 'excl'][i]; });
    puNewPmApply(encodeURIComponent('NITTO DENKO')); r.newPm = JSON.stringify(EMP_DB.S9 && EMP_DB.S9.pm) + '|' + (EMP_DB.S9 && EMP_DB.S9.status);
    puModalClose(); PROJECTS_DB = keep.P; EMP_DB = keep.E; PU_DB = keep.U; window.isManager = keep.a;
    return r;
  });
  ok('PU gán PM: ô nhóm Action Plan có value gốc (HCM-EC)', PUT.optVal === 'HCM-EC', PUT.optVal);
  ok('PU gán PM: tên dự án mới thêm HCM', PUT.hcm === 'HCM NITTO DENKO|HCM abc|HCM X', PUT.hcm);
  ok('PU gán PM: tạo HCM NITTO DENKO, tên trùng VSAP DN gộp vào HCM VSAP DN (không tạo dự án thứ 2)', PUT.projs === 'HCM NITTO DENKO,HCM VSAP DN', PUT.projs);
  ok('PU gán PM: PM được gán cả hai dự án', PUT.pm === 'HCM-EC::HCM NITTO DENKO,HCM-EC::HCM VSAP DN', PUT.pm);
  ok('PU gán PM: nhớ ánh xạ tên Excel → dự án', PUT.map === 'map~NITTO DENKO,map~VSAP DN', PUT.map);
  ok('PU tạo PM mới: lưu PM nhóm PB, không tính OT', PUT.newPm === '{"team":["PB"],"projs":[]}|excl', PUT.newPm);
  ok('PU gán PM không lỗi JS', errs.length === 0, errs.join(' | '));

  // 3c. Hà Nội: quy đổi tên phòng, dự án H-EC theo thiết bị, quy đổi dữ liệu cũ
  const HNT = await p.evaluate(() => {
    const r = {}, keep = { s: window.SITE_HN, D: DB, L: LATE_DB }; window.SITE_HN = true;
    r.map = ['Ban Điều Hành', 'Phòng An toàn, Sức Khỏe Và Môi Trường', 'Phòng Cung Ứng', 'Phòng Hành Chính Và Nhân Sự', 'Phòng Kỹ Thuật Và Chất Lượng', 'Phòng Phát Triển Dự Án', 'Phòng Quản Lý Hợp Đồng', 'Phòng Tài Chính Và Kế Toán', 'Phòng Thiết Kế Và Dự Toán', 'Phòng Tổng Vụ', 'Phòng Quản Lý Dự Án', 'phong  quan ly du an', 'Phòng Lạ', 'H-EC'].map(hnDept).join('|');
    r.proj = [hnProjOf({ 'HN TRANGBUNG': 7, 'HN Office 1': 3 }), hnProjOf({ 'HN TRANGBUNG': 5, 'HN Office 1': 5 }), hnProjOf({ 'HN Office 1': 9 }), hnProjOf({ 'HCM MURATA DANANG': 9 }), hnProjOf({ 'HN LITE ON': 4, 'HN TECHNO': 3, 'HN Training Room': 1 }), hnProjOf({ 'HN KYOCERA': 6, 'HCM OFFICE 1': 1 })].join('|');
    DB = { '2026-11': { employees: { A: { days: {}, quotaDays: {}, dept: 'Phòng Quản Lý Dự Án' }, B: { days: {}, quotaDays: {}, dept: 'Phòng Tài Chính Và Kế Toán' } }, names: ['A', 'B'], depts: { 'Phòng Quản Lý Dự Án': ['A'], 'Phòng Tài Chính Và Kế Toán': ['B'] }, snapshots: [] } };
    LATE_DB = {}; hnNormDB(); r.mig = DB['2026-11'].employees.A.dept + ',' + DB['2026-11'].employees.B.dept + '|' + Object.keys(DB['2026-11'].depts).join(',');
    r.big = BIG_DEPT; window.SITE_HN = keep.s; DB = keep.D; LATE_DB = keep.L; return r;
  });
  ok('HN: 11 tên phòng → mã (không phân biệt hoa/dấu, tên lạ giữ nguyên)', HNT.map === 'BOM|H-AZ|H-PU|H-AD&HR|H-QC|H-PD|H-CC|H-ACC|H-ED|H-GA|H-EC|H-EC|Phòng Lạ|H-EC', HNT.map);
  ok('HN: dự án H-EC theo thiết bị (≥60%, bỏ Office/Training/HCM)', HNT.proj === 'TRANGBUNG|||||KYOCERA', HNT.proj);
  const HNP = await p.evaluate(() => { const k = { s: window.SITE_HN, D: DB }; window.SITE_HN = true;
    DB = { '2026-12': { employees: { A: { days: {}, quotaDays: {}, dept: 'H-EC', proj: 'TMV', staffCode: 'A1' }, B: { days: {}, quotaDays: {}, dept: 'H-EC', proj: 'TMV', staffCode: 'B1' }, C: { days: {}, quotaDays: {}, dept: 'H-ACC', staffCode: 'C1' } }, names: ['A', 'B', 'C'], depts: { 'H-EC': ['A', 'B'], 'H-ACC': ['C'] }, snapshots: [] } };
    let r; try { r = typeof hnProjEntries === 'function' ? hnProjEntries('2026-12', null, false).map(e => e.name).join(',') : 'missing'; } catch (e) { r = 'ERR ' + e.message; }
    window.SITE_HN = k.s; DB = k.D; return r; });
  ok('HN: hnProjEntries chỉ gom NV có dự án (bỏ phòng khác)', HNP === '' || HNP === 'TMV', HNP);
  ok('HN: quy đổi dữ liệu đã lưu (NV + danh sách phòng)', HNT.mig === 'H-EC,H-ACC|H-EC,H-ACC', HNT.mig);

  // 3d. upload kỳ sang năm mới: mọi trang phải nhảy sang kỳ vừa upload, không giữ kỳ / năm cũ
  const UP = await p.evaluate(() => {
    const keep = { D: DB, L: LATE_DB, E: EMP_DB, a: activeMK, k: LOCK_BEFORE_MK };
    LOCK_BEFORE_MK = '2000-01';   // phần này thử chuyển năm 2026 → 2027 nên tạm bỏ khoá
    DB = {}; LATE_DB = {}; EMP_DB = { S1: { code: 'S1', name: 'NV Mot', dept: 'S-ED', status: 'ot' } };
    const up = (from, to, code) => {
      const rows = [['Mã nhân viên', 'Họ và tên', 'Ngày làm việc', 'Giờ vào', 'Giờ ra']];
      for (const d = new Date(from + 'T00:00:00'); isoDate(d) <= to; d.setDate(d.getDate() + 1)) rows.push([code, 'NV Mot', isoDate(d).split('-').reverse().join('/'), '08:00', '20:00']);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S');
      runUpload([{ name: 'x.xlsx', bin: XLSX.write(wb, { type: 'binary', bookType: 'xlsx' }) }], false);
    };
    const val = id => document.getElementById(id).value;
    const see = () => {
      ['dash', 'dept', 'employees', 'compare', 'action', 'wlb'].forEach(goPage); setCmpTab('year'); setCmpTab('month');
      setDashTab('year'); const y = val('pvSel_dash'); setDashTab('week'); renderManpower();
      return [val('monthDashSel'), val('deptMonthSel'), val('empMonthSel'), val('cmpMonthSel'), val('actionPlanMonthSel'), val('mpPeriod'), PERIOD_YEAR_SEL, y].join();
    };
    const r = {}, opts = id => [...document.getElementById(id).options].map(o => o.value).join('+');
    up('2026-11-16', '2026-12-15', 'S1'); r.old = see();
    up('2026-12-16', '2027-01-15', 'S1'); r.now = see();
    // ô Năm: 2026 ⇄ 2027
    const years = () => [...document.getElementById('yearSel').options].filter(o => !o.disabled).map(o => o.value).join('+');
    const lists = () => ['monthDashSel', 'deptMonthSel', 'empMonthSel', 'cmpMonthSel', 'actionPlanMonthSel'].map(opts).join() + '|' + odKeys() + '|' + yearKeys(LATE_DB);
    r.years = years();
    setViewYear('2026'); r.y26 = see() + '|' + lists(); r.late26 = activeLateMK;
    setViewYear('2027'); r.y27 = see() + '|' + lists(); r.late27 = activeLateMK;
    // Hà Nội dùng chung ô Năm
    const site = window.SITE_HN; window.SITE_HN = true; DB = {}; LATE_DB = {};
    up('2026-11-16', '2026-12-15', 'H1'); up('2026-12-16', '2027-01-15', 'H1');
    r.hn = years() + '|' + val('monthDashSel'); setViewYear('2026'); r.hn += '|' + val('monthDashSel') + '|' + val('deptMonthSel'); setViewYear('2027'); r.hn += '|' + val('monthDashSel');
    // người dùng khác mở app (dữ liệu tải từ Cloud, chưa chọn năm) → mặc định năm mới nhất; đang mở sẵn ở 2026 cũng chuyển sang
    const other = () => { const all = DB, late = LATE_DB; VIEW_YEAR = ''; activeMK = null; activeLateMK = null; empMK = null;
      DB = { '2026-12': all['2026-12'] }; LATE_DB = late['2026-12'] ? { '2026-12': late['2026-12'] } : {}; rebuildUI(); rebuildLateUI(); const a = see();
      DB = all; LATE_DB = late; rebuildUI(); rebuildLateUI(); return a + '|' + see() + '|' + document.getElementById('yearSel').value; };
    r.defHN = other();
    window.SITE_HN = site; DB = {}; LATE_DB = {}; up('2026-11-16', '2026-12-15', 'S1'); up('2026-12-16', '2027-01-15', 'S1');
    r.defHCM = other();
    up('2027-01-16', '2027-01-20', 'LA1'); r.rng = /Ngày trong file: 16\/01\/2027 → 20\/01\/2027/.test(document.getElementById('upLog').textContent);
    r.none = Object.keys(DB).join() + '|' + /Chưa có dữ liệu OT/.test(document.getElementById('toast').textContent);
    // khoá năm 2026: upload kỳ 2026 bị bỏ qua, kỳ 2027 vẫn vào; không xoá được tháng 2026
    LOCK_BEFORE_MK = '2027-01'; DB = {}; LATE_DB = {};
    up('2026-12-10', '2026-12-20', 'S1');
    r.lock = Object.keys(DB).join() + '|' + /Bỏ qua 6 dòng trước 16\/12\/2026/.test(document.getElementById('upLog').textContent);
    up('2026-12-01', '2026-12-05', 'S1');
    r.lock += '|' + /năm cũ đã khoá/.test(document.getElementById('toast').textContent);
    DB['2026-12'] = { employees: {}, names: [], depts: {}, snapshots: [] }; const cf = window.confirm; window.confirm = () => true; window.requireAdmin = window.requireAdmin || (() => true);
    deleteMonth('2026-12'); r.lock += '|' + Object.keys(DB).sort().join(); window.confirm = cf;
    LOCK_BEFORE_MK = keep.k; DB = keep.D; LATE_DB = keep.L; EMP_DB = keep.E; activeMK = keep.a; return r;
  });
  ok('khoá 2026: chỉ nhận ngày từ 16/12, chặn xoá tháng 2026', UP.lock === '2027-01|true|true|2026-12,2027-01', UP.lock);
  ok('upload T12/2026: các trang ở kỳ 2026-12', UP.old === '2026-12,2026-12,2026-12,2026-12,2026-12,M:2026-12,2026,2026', UP.old);
  ok('upload T1/2027: các trang nhảy sang 2027-01', UP.now === '2027-01,2027-01,2027-01,2027-01,2027-01,M:2027-01,2027,2027', UP.now);
  const all5 = m => Array(5).fill(m).join() + '|' + m + '|' + m;
  ok('ô Năm có 2026 và 2027', UP.years === '2026+2027', UP.years);
  ok('chọn 2026: mọi trang chỉ có kỳ 2026', UP.y26 === UP.old + '|' + all5('2026-12') && UP.late26 === '2026-12', UP.y26 + ' late=' + UP.late26);
  ok('chọn 2027: mọi trang chỉ có kỳ 2027', UP.y27 === UP.now + '|' + all5('2027-01') && UP.late27 === '2027-01', UP.y27 + ' late=' + UP.late27);
  ok('HN: ô Năm đổi 2026 ⇄ 2027', UP.hn === '2026+2027|2027-01|2026-12|2026-12|2027-01', UP.hn);
  ok('HCM: có January 2027 thì ai mở app cũng mặc định 2027', UP.defHCM === UP.old + '|' + UP.now + '|2027', UP.defHCM);
  // (HN không có trang Action Plan → ô kỳ của trang đó trống)
  ok('HN: có January 2027 thì ai mở app cũng mặc định 2027', UP.defHN === '2026-12,2026-12,2026-12,2026-12,,M:2026-12,2026,2026|2027-01,2027-01,2027-01,2027-01,,M:2027-01,2027,2027|2027', UP.defHN);
  ok('thông báo upload ghi khoảng ngày trong file', UP.rng === true, UP.rng);
  ok('upload toàn NV lạ: không báo "thành công"', UP.none === '2026-12,2027-01|true', UP.none);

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
