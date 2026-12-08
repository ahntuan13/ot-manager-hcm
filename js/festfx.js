// ============================================================
//  HIỆU ỨNG NGÀY LỄ (chạy ~7 giây, 1 lần/ngày/thiết bị, không chặn thao tác):
//  Giáng Sinh 25/12 → ông già Noel cưỡi xe tuần lộc bay ngang màn hình
//  Năm mới 01/01    → pháo hoa + chữ "Happy New Year"
//  Tết Nguyên Đán   → linh vật (2027: con Dê) + cành hoa đào · hoa mai + bánh chưng · bánh tét
//  Dùng chung bảng ngày Tết FEST_LUNAR của festive.js. Gọi festFxAuto() khi vào app; festFxPlay(kind) để xem thử.
// ============================================================
const FX_MS = 7000;
function fxEl(html, cls) { const d = document.createElement('div'); d.id = 'festFx'; d.className = 'fx-wrap ' + (cls || ''); d.innerHTML = html; return d; }
function fxClose() { const e = document.getElementById('festFx'); if (!e) return; e.classList.add('out'); setTimeout(() => e.remove(), 600); if (window._fxRaf) cancelAnimationFrame(window._fxRaf); window._fxRaf = 0; }

// ── SVG: tuần lộc + xe + ông già Noel ──
function fxDeer(nose) {
  return `<g><ellipse cx="40" cy="42" rx="26" ry="14" fill="#9b6a3c"/><ellipse cx="62" cy="30" rx="11" ry="9" fill="#9b6a3c"/>
  <circle cx="71" cy="32" r="${nose ? 4.5 : 2.6}" fill="${nose ? '#ff2a2a' : '#4a2f18'}"><animate attributeName="opacity" values="1;.55;1" dur=".7s" repeatCount="indefinite"/></circle>
  <circle cx="64" cy="27" r="1.6" fill="#222"/>
  <path d="M60 22 q-4-14 4-18 M64 22 q2-10 10-12 M58 22 q-8-8-4-16" stroke="#6b4423" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  <g stroke="#7a5230" stroke-width="4.5" stroke-linecap="round"><line x1="22" y1="50" x2="14" y2="68"><animate attributeName="x2" values="14;28;14" dur=".5s" repeatCount="indefinite"/></line>
  <line x1="30" y1="52" x2="38" y2="68"><animate attributeName="x2" values="38;24;38" dur=".5s" repeatCount="indefinite"/></line>
  <line x1="50" y1="52" x2="44" y2="68"><animate attributeName="x2" values="44;58;44" dur=".5s" begin=".15s" repeatCount="indefinite"/></line>
  <line x1="56" y1="50" x2="64" y2="66"><animate attributeName="x2" values="64;50;64" dur=".5s" begin=".15s" repeatCount="indefinite"/></line></g></g>`;
}
function fxSanta() {
  return `<svg class="fx-santa" viewBox="0 0 640 150" width="640" height="150" aria-hidden="true">
  <g transform="translate(0,34)">${fxDeer(true)}</g><g transform="translate(88,36)">${fxDeer(false)}</g><g transform="translate(176,38)">${fxDeer(false)}</g>
  <path d="M120 70 L300 98 M208 74 L300 98 M32 70 L300 98" stroke="#d4af37" stroke-width="1.5" fill="none" opacity=".8"/>
  <g transform="translate(290,40)"><path d="M0 40 Q0 70 40 72 L150 72 Q170 70 176 38 Z" fill="#c8102e"/><path d="M-6 78 Q40 86 160 82 Q184 80 190 62" stroke="#d4af37" stroke-width="5" fill="none" stroke-linecap="round"/>
  <rect x="30" y="62" width="110" height="5" fill="#d4af37"/>
  <g transform="translate(70,-6)"><ellipse cx="22" cy="36" rx="26" ry="28" fill="#c8102e"/><circle cx="24" cy="10" r="14" fill="#ffd9b8"/><path d="M10 18 Q24 44 40 18 Q38 36 24 42 Q12 36 10 18Z" fill="#fff"/>
  <path d="M8 8 Q12 -12 30 -10 Q38 -8 36 8 Z" fill="#c8102e"/><rect x="6" y="4" width="32" height="7" rx="3" fill="#fff"/><circle cx="36" cy="-12" r="5" fill="#fff"/><circle cx="29" cy="9" r="1.7" fill="#222"/></g>
  <g transform="translate(120,20)"><rect x="0" y="12" width="34" height="30" rx="4" fill="#2e9e4f"/><rect x="0" y="12" width="34" height="8" fill="#1e7a3a"/><path d="M17 12 V42 M0 28 H34" stroke="#d4af37" stroke-width="3"/></g></g></svg>`;
}
function fxStars(n) { let h = ''; for (let i = 0; i < n; i++) h += `<i class="fx-star" style="left:${Math.random() * 100}%;top:${Math.random() * 70}%;animation-delay:${(Math.random() * 3).toFixed(2)}s;width:${2 + Math.random() * 3}px;height:${2 + Math.random() * 3}px"></i>`; return h; }

// ── SVG: dê, hoa đào/mai, bánh chưng/tét ──
function fxGoat() {
  return `<svg class="fx-goat" viewBox="0 0 260 240" width="260" height="240" aria-hidden="true">
  <ellipse cx="135" cy="228" rx="78" ry="8" fill="#0003"/>
  <path d="M196 124 q16-16 8-34 q-6 14-14 22z" fill="#fbf3e4"/>
  <g stroke="#f1e4cf" stroke-width="9" stroke-linecap="round"><line x1="168" y1="168" x2="172" y2="216"/><line x1="188" y1="164" x2="196" y2="214"/><line x1="96" y1="168" x2="92" y2="216"/><line x1="116" y1="170" x2="118" y2="216"/></g>
  <g fill="#4a3a2c"><rect x="165" y="212" width="12" height="9" rx="3"/><rect x="190" y="210" width="12" height="9" rx="3"/><rect x="86" y="212" width="12" height="9" rx="3"/><rect x="112" y="212" width="12" height="9" rx="3"/></g>
  <ellipse cx="144" cy="140" rx="66" ry="36" fill="#fbf3e4"/><path d="M92 118 L112 86 L130 100 L124 152 L88 150 Z" fill="#fbf3e4"/>
  <g class="fx-goat-head"><path d="M112 96 L96 64 L70 70 L66 96 L84 118 L112 128 Z" fill="#fbf3e4"/>
  <ellipse cx="82" cy="94" rx="30" ry="19" fill="#fbf3e4" transform="rotate(-24 82 94)"/>
  <ellipse cx="52" cy="108" rx="17" ry="12" fill="#ffd9c9" transform="rotate(-24 52 108)"/><circle cx="42" cy="108" r="2.4" fill="#a8584a"/><path d="M48 118 q8 4 16-2" stroke="#a8584a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <path d="M52 122 q-4 14-2 24 q8-6 10-22z" fill="#f1dfc5"/>
  <path d="M92 74 q-4-26 26-34 q-16 8-14 36z" fill="#c99a4b"/><path d="M80 72 q-6-30 24-40 q-18 10-14 42z" fill="#e8c98a"/>
  <ellipse cx="104" cy="92" rx="20" ry="7" fill="#f1dfc5" transform="rotate(18 104 92)"/><ellipse cx="104" cy="92" rx="13" ry="3.6" fill="#ffc9c2" transform="rotate(18 104 92)"/>
  <circle cx="76" cy="90" r="4.4" fill="#222"/><circle cx="77.4" cy="88.6" r="1.5" fill="#fff"/><ellipse cx="68" cy="104" rx="5" ry="3" fill="#ffb3b3" opacity=".7"/>
  <path d="M82 124 Q108 140 132 118 L136 130 Q108 152 84 138Z" fill="#d7263d"/><circle cx="104" cy="140" r="5" fill="#f4c542"/></g></svg>`;
}
function fxBranch(kind, flip) {
  const pink = kind === 'dao', c1 = pink ? '#ff8fb1' : '#ffd23f', c2 = pink ? '#ffc2d4' : '#ffe680', ctr = pink ? '#e0457b' : '#e8a000';
  const pts = [[60, 150], [105, 128], [150, 118], [200, 92], [250, 80], [290, 52], [330, 40], [120, 100], [175, 70], [230, 50], [275, 100], [315, 85], [80, 110], [140, 150]];
  const flower = ([x, y], i) => { const s = 11 + (i % 3) * 3; let p = ''; for (let k = 0; k < 5; k++) p += `<ellipse cx="0" cy="${-s * .55}" rx="${s * .42}" ry="${s * .6}" fill="${k % 2 ? c1 : c2}" transform="rotate(${k * 72})"/>`; return `<g transform="translate(${x},${y})"><g class="fx-fl" style="animation-delay:${(i * .13).toFixed(2)}s">${p}<circle r="${s * .2}" fill="${ctr}"/></g></g>`; };
  return `<svg class="fx-branch ${flip ? 'r' : 'l'}" viewBox="0 0 360 200" width="360" height="200" aria-hidden="true">
  <path d="M0 190 Q70 160 120 130 T250 82 T345 36 M105 128 Q120 100 150 84 M200 92 Q215 70 245 58 M150 118 Q150 140 170 156" stroke="#5a3a1e" stroke-width="7" fill="none" stroke-linecap="round"/>
  ${pts.map(flower).join('')}</svg>`;
}
function fxBanhChung() { return `<svg class="fx-banh" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true"><g transform="rotate(45 60 60)"><rect x="18" y="18" width="84" height="84" rx="9" fill="#2e8b3d"/><rect x="18" y="18" width="84" height="84" rx="9" fill="none" stroke="#1d6b2b" stroke-width="3"/>
  <path d="M60 18 V102 M18 60 H102 M39 18 V102 M81 18 V102 M18 39 H102 M18 81 H102" stroke="#e8e0a8" stroke-width="2.6"/></g></svg>`; }
function fxBanhTet() { return `<svg class="fx-banh" viewBox="0 0 180 90" width="180" height="90" aria-hidden="true"><rect x="12" y="20" width="156" height="52" rx="26" fill="#2e8b3d"/><ellipse cx="22" cy="46" rx="12" ry="26" fill="#bfe08a"/><ellipse cx="158" cy="46" rx="12" ry="26" fill="#bfe08a"/>
  <g stroke="#e8e0a8" stroke-width="3.4" fill="none"><path d="M44 21 Q40 46 44 72 M70 20 Q66 46 70 72 M96 20 Q92 46 96 72 M122 20 Q118 46 122 72 M146 22 Q142 46 146 70"/></g><path d="M8 20 q-6-10-2-16 M172 20 q6-10 2-16" stroke="#d7263d" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`; }
function fxPetals(n) { let h = ''; for (let i = 0; i < n; i++) { const pk = i % 2; h += `<i class="fx-pet" style="left:${Math.random() * 100}%;animation-duration:${(3.2 + Math.random() * 3).toFixed(1)}s;animation-delay:${(Math.random() * 3).toFixed(1)}s;background:${pk ? '#ff8fb1' : '#ffd23f'};width:${8 + Math.random() * 8}px;height:${8 + Math.random() * 8}px"></i>`; } return h; }

// ── pháo hoa (canvas) ──
function fxFireworks(cv) {
  const ctx = cv.getContext('2d'), DPR = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0, rockets = [], sparks = [], last = performance.now(), next = 0;
  const size = () => { W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }; size();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const burst = (x, y) => { const hue = rnd(0, 360), n = 70, big = Math.random() < .35; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, v = rnd(70, big ? 260 : 190); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, h: hue + rnd(-25, 25) }); } };
  (function frame(now) {
    if (!cv.isConnected) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    next -= dt; if (next <= 0) { rockets.push({ x: rnd(W * .1, W * .9), y: H, ty: rnd(H * .12, H * .5), vy: -rnd(420, 560) }); next = rnd(.18, .5); }
    rockets = rockets.filter(r => { r.y += r.vy * dt; ctx.fillStyle = '#fff'; ctx.fillRect(r.x - 1.5, r.y, 3, 10); if (r.y <= r.ty) { burst(r.x, r.y); return false; } return true; });
    sparks = sparks.filter(s => { s.vy += 90 * dt; s.vx *= .985; s.vy *= .985; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * .7; if (s.life <= 0) return false; ctx.fillStyle = `hsla(${s.h},100%,${55 + 25 * s.life}%,${s.life})`; ctx.beginPath(); ctx.arc(s.x, s.y, 2.4, 0, 6.2832); ctx.fill(); return true; });
    window._fxRaf = requestAnimationFrame(frame);
  })(performance.now());
}

function fxScale() { const k = Math.min(innerWidth / 1100, innerHeight / 620); document.getElementById('festFx')?.style.setProperty('--fxs', Math.max(.35, k)); }
function festFxPlay(kind, year) {
  fxClose(); document.getElementById('festFx')?.remove();
  const y = year || new Date().getFullYear(); let el;
  if (kind === 'xmas') el = fxEl(`<div class="fx-sky">${fxStars(40)}</div>${fxSanta()}<div class="fx-stage"><div class="fx-msg" style="top:400px">🎄 Merry Christmas! 🎄<small>Chúc cả nhà một mùa Giáng Sinh an lành</small></div></div>`, 'xmas');
  else if (kind === 'ny') { el = fxEl(`<canvas class="fx-cv"></canvas><div class="fx-stage"><div class="fx-hny">Happy New Year<b>${y}</b><small>Chúc mừng năm mới</small></div></div>`, 'ny'); }
  else {
    const goat = y === 2027;   // linh vật theo năm: 2027 = Đinh Mùi (Dê)
    el = fxEl(`<div class="fx-sky">${fxPetals(26)}</div><div class="fx-stage">${fxBranch('dao', 0)}${fxBranch('mai', 1)}
      <div class="fx-msg tet">Chúc Mừng Năm Mới<small>${goat ? 'Xuân Đinh Mùi 2027 · Vạn sự như ý' : 'Vạn sự như ý · An khang thịnh vượng'}</small></div>
      ${goat ? fxGoat() : ''}<div class="fx-food l"><span>${fxBanhChung()}</span><span>${fxBanhTet()}</span></div><div class="fx-food r"><span>${fxBanhTet()}</span><span>${fxBanhChung()}</span></div></div>`, 'tet');
  }
  document.body.appendChild(el); fxScale(); addEventListener('resize', fxScale);
  if (kind === 'ny') fxFireworks(el.querySelector('canvas'));
  setTimeout(fxClose, FX_MS);
}

// Tự chạy đúng ngày lễ: 25/12 · 01/01 · mùng 1 Tết. Mỗi ngày mỗi thiết bị chỉ 1 lần.
function festFxToday(now) {
  const t = now || new Date(), iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  if (iso.slice(5) === '12-25') return { kind: 'xmas', iso, year: t.getFullYear() };
  if (iso.slice(5) === '01-01') return { kind: 'ny', iso, year: t.getFullYear() };
  if (typeof FEST_LUNAR !== 'undefined' && FEST_LUNAR[t.getFullYear()] === iso) return { kind: 'tet', iso, year: t.getFullYear() };
  return null;
}
function festFxAuto() {
  try {
    const f = festFxToday(); if (!f) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const key = `ot_fx_${f.kind}_${f.iso}`; if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1'); setTimeout(() => festFxPlay(f.kind, f.year), 1200);
  } catch (e) { console.warn('festFx', e); }
}
