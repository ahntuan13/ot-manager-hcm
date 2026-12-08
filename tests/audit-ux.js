// Chạy: node tests/audit-ux.js [file-backup.json]  — rà UX/khả năng tiếp cận cơ bản ở màn hình lớn và điện thoại, chụp ảnh vào tests/shots/
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), BACKUP = process.argv[2], SH = path.join(__dirname, 'shots'); fs.mkdirSync(SH, { recursive: true });
(async () => {
  const b = await chromium.launch(), res = [];
  for (const [label, vw, vh] of [['desktop', 1400, 900], ['mobile', 390, 800]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh } }), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(700);
    const raw = BACKUP && fs.existsSync(BACKUP) ? JSON.parse(fs.readFileSync(BACKUP, 'utf8')) : null;
    await p.evaluate(d => { document.querySelectorAll('#loginGate,#roleGate,.lg-wrap').forEach(e => e.style.display = 'none'); document.getElementById('appBody').style.display = 'block'; window.isManager = () => true; if (d) { DB = d.ot; LATE_DB = d.late || {}; activeMK = Object.keys(DB).sort().pop(); } }, raw);
    for (const pg of ['dash', 'employees', 'late', 'compare']) {
      await p.evaluate(pg => { goPage(pg); if (pg === 'late') setLateTab('off'); }, pg); await p.waitForTimeout(900);
      const r = await p.evaluate(() => {
        const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const lum = c => { const a = c.match(/[\d.]+/g).map(Number), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(a[0]) + .7152 * f(a[1]) + .0722 * f(a[2]); };
        const bg = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > .9)) return c; } return 'rgb(255,255,255)'; };
        const out = { overflowX: document.documentElement.scrollWidth > innerWidth + 2, noName: [], noAlt: 0, noLabel: 0, lowContrast: [], tiny: 0, small: 0 };
        document.querySelectorAll('button,a[href],[role=button]').forEach(e => { if (vis(e) && !(e.textContent || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title')) out.noName.push((e.id || e.className || e.tagName).toString().slice(0, 30)); });
        document.querySelectorAll('img').forEach(e => { if (vis(e) && e.getAttribute('alt') === null) out.noAlt++; });
        document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(e => { if (vis(e) && !e.getAttribute('aria-label') && !e.getAttribute('title') && !(e.id && document.querySelector('label[for="' + e.id + '"]')) && !e.closest('label')) out.noLabel++; });
        let n = 0; document.querySelectorAll('body *').forEach(e => { if (n > 600 || !vis(e) || ![...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return; n++;
          const s = getComputedStyle(e), fs = parseFloat(s.fontSize); if (fs < 11) out.tiny++;
          const f = lum(s.color), g = lum(bg(e)), ratio = (Math.max(f, g) + .05) / (Math.min(f, g) + .05); if (ratio < 3 && out.lowContrast.length < 6) out.lowContrast.push(((e.textContent || '').trim().slice(0, 24)) + ' (' + ratio.toFixed(1) + ')'); });
        return out;
      });
      await p.screenshot({ path: path.join(SH, `${label}-${pg}.png`) });
      res.push({ label, pg, ...r, jsErrors: errs.length });
    }
    await p.close();
  }
  await b.close();
  res.forEach(r => console.log(`${r.label.padEnd(8)} ${r.pg.padEnd(9)} tràn ngang:${r.overflowX ? 'CÓ' : 'không'} · nút không tên:${r.noName.length} · ảnh thiếu alt:${r.noAlt} · ô nhập thiếu nhãn:${r.noLabel} · chữ <11px:${r.tiny} · tương phản thấp:${r.lowContrast.length ? r.lowContrast.join('; ') : '0'} · lỗi JS:${r.jsErrors}`));
})();
