// Small live models: soft arm (hero), shape-space planning, predator-prey control, tissue impedance.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Run step() every frame, but only while el is on screen.
function whileVisible(el, step) {
  let on = false, id = 0;
  const loop = () => { step(); id = on ? requestAnimationFrame(loop) : 0; };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !id) id = requestAnimationFrame(loop); }).observe(el);
}

/* ---------- Hero: planar continuum arm, piecewise constant curvature.
   Closed-loop inverse kinematics with damped least squares; the null space
   relaxes the arm towards a gentle rest shape. ---------- */
{
  const hero = document.querySelector('.hero'), cv = $('arm'), c = cv.getContext('2d'), who = document.querySelector('.who');
  const N = 5, M = 60, PER = M / N;
  const rest = [.55, .2, -.25, -.45, -.5];
  let q = rest.slice(), W, H, L, base, heading, box, target, aim, pointerAt = -1e9, fan = [];

  // q[i] is the total bend (rad) of section i
  const shape = k => {
    let [x, y] = base, th = heading; const d = L / M, p = [[x, y, th]];
    for (let i = 0; i < M; i++) {
      const w = k[Math.floor(i / PER)] / PER;
      th += w / 2; x += d * Math.cos(th); y += d * Math.sin(th); th += w / 2;
      p.push([x, y, th]);
    }
    return p;
  };
  const radius = () => clamp(L * .062, 19, 46), reach = () => radius() * .48 * 1.7;
  const solve = gain => {
    const p = shape(q), [ex, ey, et] = p[M], J = [];
    const tx = ex + reach() * Math.cos(et), ty = ey + reach() * Math.sin(et); // grasp point between the fingers
    for (let i = 0; i < N; i++) {
      let jx = 0, jy = 0;
      for (let s = i * PER; s < (i + 1) * PER; s++) { jx -= (ty - p[s][1]) / PER; jy += (tx - p[s][0]) / PER; }
      J.push([jx, jy]);
    }
    let a = (L * .12) ** 2, b = 0, d = a;
    for (const [x, y] of J) { a += x * x; b += x * y; d += y * y; }
    const det = a * d - b * b, pinv = (ex, ey) => {
      const u = (d * ex - b * ey) / det, v = (a * ey - b * ex) / det;
      return J.map(([x, y]) => x * u + y * v);
    };
    const dq = pinv(gain * (target[0] - tx), gain * (target[1] - ty));
    const z = q.map((v, i) => .03 * (rest[i] - v));
    const back = pinv(z.reduce((s, v, i) => s + v * J[i][0], 0), z.reduce((s, v, i) => s + v * J[i][1], 0));
    q = q.map((v, i) => clamp(v + clamp(dq[i], -.12, .12) + z[i] - back[i], -1.7, 1.7));
  };

  const size = () => {
    const r = hero.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const small = W < 1000, top = who.getBoundingClientRect().bottom - r.top;
    heading = -Math.PI / 2 - .12;
    if (small) { base = [W * .7, H + 12]; L = Math.max(260, (H - top) * 1.15); box = [Math.max(W * .14, base[0] - L * .72), top + 34, Math.min(W * .9, base[0] + L * .6), H - 80]; }
    else { base = [W * .77, H + 20]; L = Math.min(H * .98, W * .62); box = [W * .52, H * .13, W * .95, H * .72]; }
    target = [(box[0] + box[2]) / 2 - (small ? 40 : 60), box[1] + (box[3] - box[1]) * .3]; aim = target.slice();
    fan = []; for (let k = -4; k <= 4; k++) fan.push(shape(Array(N).fill(k * .17)));
    for (let i = 0; i < 200; i++) solve(.2);
    draw();
  };

  const ribbon = (p, w, lo, hi, cap) => {   // strip between lateral offsets lo..hi (-1..1)
    c.beginPath();
    p.forEach(([x, y, t], i) => { const o = w(i) * lo; c.lineTo(x - Math.sin(t) * o, y + Math.cos(t) * o); });
    if (cap) { const [x, y, t] = p[M]; c.arc(x, y, w(M), t + Math.PI / 2, t - Math.PI / 2, true); }
    for (let i = p.length - 1; i >= 0; i--) { const [x, y, t] = p[i], o = w(i) * hi; c.lineTo(x - Math.sin(t) * o, y + Math.cos(t) * o); }
    c.closePath(); c.fill();
  };
  const dot = (x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); };

  function draw() {
    c.clearRect(0, 0, W, H);
    const R = radius(), w = i => R * (1 - .52 * i / M);
    c.lineCap = 'round';
    for (const f of fan) {            // reachable shapes behind the arm
      c.fillStyle = 'rgba(150,164,255,.17)'; ribbon(f, w, -1, 1, true);
    }
    const p = shape(q), [tx, ty, tt] = p[M];
    const [gx, gy] = target;          // the thing it reaches for
    dot(gx, gy, clamp(R * .34, 8, 14), '#fff');
    c.save(); c.translate(tx, ty); c.rotate(tt);   // soft two-finger gripper
    const r = w(M), gap = clamp(Math.hypot(gx - tx - reach() * Math.cos(tt), gy - ty - reach() * Math.sin(tt)) / 60, 0, 1), o = r * (.95 + gap * .5);
    c.lineWidth = r * .62; c.strokeStyle = '#5cc6c4';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, s * r * .5); c.quadraticCurveTo(r * .9, s * o * 1.35, r * 2, s * o * .72); c.stroke(); }
    c.restore();
    c.fillStyle = '#ff927b'; ribbon(p, w, -1, 1);
    c.fillStyle = '#e66a5c'; ribbon(p, w, .3, 1);
    c.fillStyle = '#ffc3b3'; ribbon(p, w, -.78, -.56);
    c.strokeStyle = '#b8443f70'; c.lineWidth = 2;
    for (let i = 2; i < M; i += 2) {   // bellows
      const [x, y, t] = p[i], a = w(i), n = [-Math.sin(t) * a, Math.cos(t) * a], b = [Math.cos(t) * a * .28, Math.sin(t) * a * .28];
      c.beginPath(); c.moveTo(x - n[0], y - n[1]); c.quadraticCurveTo(x + b[0], y + b[1], x + n[0], y + n[1]); c.stroke();
    }
    for (let i = PER; i <= M; i += PER) { // section collars
      const [x, y, t] = p[i], a = w(i) * 1.1;
      c.strokeStyle = '#15183a'; c.lineWidth = Math.max(5, a * .26);
      c.beginPath(); c.moveTo(x + Math.sin(t) * a, y - Math.cos(t) * a); c.lineTo(x - Math.sin(t) * a, y + Math.cos(t) * a); c.stroke();
    }
  }

  const follow = e => {
    const r = hero.getBoundingClientRect(); pointerAt = performance.now();
    aim = [clamp(e.clientX - r.left, box[0], box[2]), clamp(e.clientY - r.top, box[1], box[3])];
  };
  hero.addEventListener('pointermove', follow);
  hero.addEventListener('pointerdown', follow); // a tap on a phone
  let t = 0;
  whileVisible(hero, () => {
    if (!calm && performance.now() - pointerAt > 2500) {
      t += .007;
      aim = [box[0] + (box[2] - box[0]) * (.5 + .42 * Math.sin(t * 1.3 - .6)), box[1] + (box[3] - box[1]) * (.42 + .36 * Math.sin(t * 2.1 + 3.6))];
    }
    target = target.map((v, i) => v + (aim[i] - v) * .12);
    solve(.14); draw();
  });
  const armSize = new ResizeObserver(size); armSize.observe(hero);
  document.fonts?.ready.then(size);
}

/* ---------- Soft robots: path planning as graph search over shapes.
   Each node is one shape (bend of lower half, bend of upper half); nodes that
   touch the obstacle are dropped and Dijkstra finds the way around. ---------- */
{
  const svg = $('shapes'), G = 17, M = 24, B = 3, base = [225, 346], LEN = 230, RAD = 18;
  const bend = i => -B + 2 * B * i / (G - 1), id = (a, b) => a * G + b;
  const curve = (a, b) => {
    let [x, y] = base, t = -Math.PI / 2; const p = [[x, y]];
    for (let i = 0; i < M; i++) { t += (i < M / 2 ? a : b) / (M / 2); x += LEN / M * Math.cos(t); y += LEN / M * Math.sin(t); p.push([x, y]); }
    return p;
  };
  const line = p => 'M' + p.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L');
  const nodes = []; for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) nodes.push(curve(bend(a), bend(b)));
  const ends = [id(5, 6), id(11, 10)], map = n => [16 + (n % G) * 6, 16 + Math.floor(n / G) * 6];
  let ob = [240, 142], free, path = [], at = 0, pos = ends[0], goal = 1, wait = 0;
  svg.innerHTML = `<g id="ghosts" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"></g>
    <path id="softarm" fill="none" stroke="#15183a" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><circle id="softtip" r="12" fill="#5cc6c4"/>
    <g id="obst" tabindex="0" role="button" aria-label="Obstacle, move with the arrow keys" style="cursor:grab;touch-action:none"><circle r="30" fill="transparent"/><circle r="${RAD}" fill="#3b4bd1"/><path d="M-8 0H8M0-8V8" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>
    <g id="graph"></g><path id="route" fill="none" stroke="#15183a" stroke-width="3" stroke-linejoin="round"/><circle id="here" r="5" fill="#5cc6c4" stroke="#15183a" stroke-width="2"/><text x="12" y="138" font-size="17" fill="#15183a">All shapes</text>`;

  const plan = from => {
    free = nodes.map(p => p.every(([x, y]) => y < 350 && Math.hypot(x - ob[0], y - ob[1]) > RAD + 13));
    const near = n => { let best = -1, bd = 1e9; free.forEach((f, i) => { const d = Math.hypot(i % G - n % G, Math.floor(i / G) - Math.floor(n / G)); if (f && d < bd) { bd = d; best = i; } }); return best; };
    const s = near(from), g = near(ends[goal]), D = Array(G * G).fill(1e9), prev = [], open = new Set([s]); D[s] = 0;
    while (open.size) {
      let u = -1; for (const n of open) if (u < 0 || D[n] < D[u]) u = n;
      open.delete(u); if (u === g) break;
      const a = Math.floor(u / G), b = u % G;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const x = a + i, y = b + j, n = id(x, y);
        if (x < 0 || y < 0 || x >= G || y >= G || !free[n]) continue;
        const d = D[u] + Math.hypot(i, j); if (d < D[n]) { D[n] = d; prev[n] = u; open.add(n); }
      }
    }
    path = [s]; if (D[g] < 1e9) { path = []; for (let n = g; n !== undefined; n = prev[n]) path.unshift(n); }
    at = 0; wait = 0;
    $('plan').textContent = path.length > 1 || s === g ? 'Drag the obstacle and the arm finds another way.' : 'No way around here. Try moving the obstacle.';
    $('graph').innerHTML = nodes.map((_, i) => { const [x, y] = map(i); return `<circle cx="${x}" cy="${y}" r="2.2" fill="${free[i] ? '#fff' : '#3b4bd1'}"/>`; }).join('');
    $('route').setAttribute('d', line(path.map(map)));
    $('ghosts').innerHTML = path.filter((_, i) => i % 3 === 0 || i === path.length - 1).map(n => `<path d="${line(nodes[n])}"/>`).join('');
    $('obst').setAttribute('transform', `translate(${ob})`);
  };
  const show = () => {
    const i = Math.min(Math.floor(at), path.length - 1), j = Math.min(i + 1, path.length - 1), f = at - i, mix = (u, v) => u + (v - u) * f;
    const p = curve(mix(bend(Math.floor(path[i] / G)), bend(Math.floor(path[j] / G))), mix(bend(path[i] % G), bend(path[j] % G)));
    pos = f > .5 ? path[j] : path[i];
    $('softarm').setAttribute('d', line(p)); $('softtip').setAttribute('cx', p[M][0]); $('softtip').setAttribute('cy', p[M][1]);
    const a = map(path[i]), b = map(path[j]); $('here').setAttribute('cx', mix(a[0], b[0])); $('here').setAttribute('cy', mix(a[1], b[1]));
  };
  const move = (x, y) => { ob = [clamp(x, 135, 370), clamp(y, 36, 210)]; plan(pos); if (calm) at = (path.length - 1) / 2; show(); };
  const o = $('obst');
  o.onpointerdown = e => { o.setPointerCapture(e.pointerId); e.preventDefault(); };
  o.onpointermove = e => { if (!o.hasPointerCapture(e.pointerId)) return; const r = svg.getBoundingClientRect(); move((e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * 350); };
  o.onkeydown = e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d) { e.preventDefault(); move(ob[0] + d[0], ob[1] + d[1]); } };
  plan(pos); at = (path.length - 1) * .3; show();
  if (!calm) whileVisible(svg, () => {
    if (at < path.length - 1) { at = Math.min(at + .05, path.length - 1); show(); }
    else if (++wait > 50) { goal = 1 - goal; plan(pos); }
  });
}

/* ---------- Predator-prey with one harvest rate u acting on both species.
   x' = x(1.5 - y - u), y' = y(x - 0.5 - u), target (1,1) at u = 0.5, and u >= 0 ---------- */
{
  const svg = $('prey'), btn = $('control'), N = 600, X = i => 62 + i * 236 / N, Y = v => 258 - v * 98, U = v => 336 - v * 46;
  const kicks = [[2.2, .5], [.4, 1.8], [1.9, 1.6]]; let s = [2.1, .8], on = false, log = [], k = 0;
  svg.innerHTML = `<path d="M62 ${Y(1)}H298" stroke="#15183a" stroke-width="2" stroke-dasharray="3 6"/><text x="54" y="${Y(1) + 6}" text-anchor="end">Target</text>
    <path id="harv" fill="#3b4bd1"/><path d="M62 336H298" stroke="#15183a" stroke-width="2"/><text x="308" y="330">Harvesting</text>
    <g fill="none" stroke-width="5" stroke-linejoin="round"><path id="l0" stroke="#fff"/><path id="l1" stroke="#15183a"/></g>
    <circle id="d0" cx="298" r="7" fill="#fff"/><circle id="d1" cx="298" r="7" fill="#15183a"/><text id="n0" x="312">Prey</text><text id="n1" x="312">Predators</text>`;
  const u = ([x, y]) => on ? Math.max(0, .5 + .45 * (x + y - 2)) : .5;
  const f = p => [p[0] * (1.5 - p[1] - u(p)), p[1] * (p[0] - .5 - u(p))];
  const step = h => {
    const a = f(s), b = f([s[0] + h / 2 * a[0], s[1] + h / 2 * a[1]]);
    s = [s[0] + h * b[0], s[1] + h * b[1]]; log.push([...s, u(s)]); if (log.length > N) log.shift();
  };
  const show = () => {
    const l = (j, F) => log.filter((_, i) => i % 5 === 0 || i === log.length - 1).map((p, i, a) => X(i === a.length - 1 ? log.length : i * 5).toFixed(1) + ' ' + F(p[j]).toFixed(1)).join('L');
    const y = [Y(s[0]), Y(s[1])], mid = (y[0] + y[1]) / 2, gap = Math.abs(y[0] - y[1]), up = y[0] <= y[1] ? 1 : -1;
    for (const j of [0, 1]) {
      $('l' + j).setAttribute('d', 'M' + l(j, Y)); $('d' + j).setAttribute('cy', y[j]);
      $('n' + j).setAttribute('y', 6 + (gap < 22 ? mid + (j ? 11 : -11) * up : y[j]));
    }
    $('harv').setAttribute('d', `M62 336L${l(2, U)}L298 336Z`);
  };
  const run = n => { for (let i = 0; i < n; i++) step(.025); show(); };
  btn.onclick = () => { on = !on; btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Control on' : 'Control off'; if (calm) run(450); };
  $('disturb').onclick = () => { s = kicks[k++ % 3].slice(); calm ? run(450) : show(); };
  run(N);
  if (!calm) whileVisible(svg, () => run(1));
}

/* ---------- Tissue: pressing the sensor (spring-damper) drives fluid out, which raises
   the resistances of the circuit: Z = Re || (Ri + membrane). Example values. ---------- */
{
  const svg = $('cole'), btn = $('press'), X = v => 24 + v * 190, Y = v => 318 - v * 250, al = .84;
  const arc = (re, ri) => {
    const inf = re * ri / (re + ri); let d = '';
    for (let i = -5; i <= 5.001; i += .1) { const m = 10 ** (i * al), p = al * Math.PI / 2, a = 1 + m * Math.cos(p), b = m * Math.sin(p), q = a * a + b * b; d += (d ? 'L' : 'M') + X(inf + (re - inf) * a / q).toFixed(1) + ' ' + Y((re - inf) * b / q).toFixed(1); }
    return [d, X((re + inf) / 2)];
  };
  const zig = (x1, y1, x2, y2, w, n = 6) => {
    const L = Math.hypot(x2 - x1, y2 - y1), c = (x2 - x1) / L, s = (y2 - y1) / L, e = L * .14; let d = `M${x1} ${y1}L${x1 + c * e} ${y1 + s * e}`;
    for (let i = 0; i < n; i++) { const t = e + (L - 2 * e) * (i + .5) / n, o = i % 2 ? -w : w; d += `L${x1 + c * t - s * o} ${y1 + s * t + c * o}`; }
    return d + `L${x2 - c * e} ${y2 - s * e}L${x2} ${y2}`;
  };
  const [tum, tx] = arc(1.78, 1.2);
  svg.innerHTML = `<rect id="block" x="14" width="124" fill="#fff" fill-opacity=".5"/><path d="M6 130H146" stroke="#15183a" stroke-width="4" stroke-linecap="round"/>
    <rect id="plate" x="10" width="132" height="9" rx="4" fill="#15183a"/><text x="76" text-anchor="middle" id="sensor">Sensor</text>
    <g id="mech" fill="none" stroke="#15183a" stroke-width="3" stroke-linejoin="round"></g><g id="drops" fill="#3b4bd1"></g>
    <g fill="none" stroke="#15183a" stroke-width="3" stroke-linejoin="round"><path d="M206 76H222M222 42V108M222 42H240M358 42H376M376 42V108M376 76H392M222 108H232M294 108H320M328 108H376M320 95V121M328 95V121"/><path id="re" stroke="#e0523f" stroke-width="4"/><path id="ri"/></g>
    <text x="299" y="20" text-anchor="middle">Around cells</text><text x="262" y="141" text-anchor="middle">Inside</text><text x="344" y="141" text-anchor="middle">Membrane</text>
    <path d="${tum}" fill="none" stroke="#e0523f" stroke-width="6" stroke-linecap="round"/><text x="${tx}" y="192" text-anchor="middle">Tumor</text>
    <path id="healthy" fill="#fff" fill-opacity=".55" stroke="#3b4bd1" stroke-width="6" stroke-linecap="round"/><text id="hl" y="306" text-anchor="middle">Healthy</text>
    <path d="M14 318H390" stroke="#15183a" stroke-width="2"/><text x="390" y="340" text-anchor="end">Resistance</text>`;
  let on = false, p = 0, out = 0;             // p: deformation (fast), out: fluid lost (slow relaxation)
  const show = () => {
    const top = 34 + 26 * p, mid = 80 + 22 * out;
    $('block').setAttribute('y', top); $('block').setAttribute('height', 130 - top); $('plate').setAttribute('y', top - 9); $('sensor').setAttribute('y', top - 15);
    $('mech').innerHTML = `<path d="${zig(46, top, 46, 130, 10)}"/><path d="${zig(106, top, 106, mid, 10, 5)}"/><path d="M106 ${mid}V${mid + 14}M95 ${mid + 14}H117M92 ${mid + 6}V124H120V${mid + 6}M106 124V130"/>`;
    $('drops').innerHTML = [0, 1, 2].map(i => { const t = clamp(out * 1.6 - i * .25, 0, 1); return `<path opacity="${t ? 1 : 0}" transform="translate(${142 + 34 * t} ${80 + i * 20})" d="M0-8C5-1 6 1 6 4A6 6 0 0 1-6 4C-6 1-5-1 0-8Z"/>`; }).join('');
    $('re').setAttribute('d', zig(240, 42, 358, 42, 7 + 6 * out, 8)); $('ri').setAttribute('d', zig(232, 108, 294, 108, 7 + 2 * out, 5));
    const [d, x] = arc(1 + .62 * out, .8 + .3 * out); $('healthy').setAttribute('d', d); $('hl').setAttribute('x', x);
  };
  btn.onclick = () => { on = !on; btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Release' : 'Press on the tissue'; if (calm) { p = out = +on; show(); } };
  show();
  if (!calm) whileVisible(svg, () => { if (Math.abs(on - out) < .001 && Math.abs(on - p) < .001) return; p += (on - p) * .2; out += (on - out) * .02; show(); });
}

/* ---------- Experience: one soft line through every stop ---------- */
{
  const ol = $('stops'), svg = $('line');
  const draw = () => {
    const w = svg.getBoundingClientRect().width, top = ol.getBoundingClientRect().top;
    const p = [...ol.children].map((li, i) => [i % 2 ? w * .78 : w * .24, li.getBoundingClientRect().top - top + 38]);
    let d = `M${p[0]}`; for (let i = 1; i < p.length; i++) { const m = (p[i - 1][1] + p[i][1]) / 2; d += `C${p[i - 1][0]} ${m} ${p[i][0]} ${m} ${p[i]}`; }
    svg.innerHTML = `<path d="${d}" fill="none" stroke="#ff927b" stroke-width="16" stroke-linecap="round"/>` + p.map((a, i) => `<circle cx="${a[0]}" cy="${a[1]}" r="${i ? 7 : 15}" fill="${i ? '#15183a' : '#5cc6c4'}"/>`).join('');
  };
  const lineSize = new ResizeObserver(draw); lineSize.observe(ol);
}

/* ---------- Publications: filter buttons, and a dot per paper (topic lanes over the years).
   Dots, totals and counts are read from the list itself. ---------- */
{
  const bs = [...document.querySelectorAll('.filters button')], lis = [...document.querySelectorAll('.year li')];
  const fits = (li, f) => f === 'all' || (f === 'selected' ? 'selected' in li.dataset : li.dataset.area === f);
  const box = $('dots'), svg = $('lanes'), tip = $('tip');
  const lanes = [['robotics', 'Robotics', '#ff927b'], ['control', 'Control theory', '#5cc6c4'], ['biomedical', 'Biomedical', '#bcc4ff'], ['misc', 'Misc', '#fff']];
  const yearOf = li => +li.closest('.year').querySelector('h3').textContent;
  const years = lis.map(yearOf), y0 = Math.min(...years), ny = Math.max(...years) - y0 + 1;
  let field = 'selected', width = 0;

  const dim = () => { for (const c of svg.querySelectorAll('circle')) c.classList.toggle('off', field !== 'all' && field !== 'selected' && lis[c.dataset.i].dataset.area !== field); };
  const pick = f => {
    field = f;
    for (const x of bs) x.setAttribute('aria-pressed', x.dataset.f === f);
    for (const li of lis) li.hidden = !fits(li, f);
    for (const y of document.querySelectorAll('.year')) y.hidden = !y.querySelector('li:not([hidden])');
    dim();
  };
  const draw = () => {
    const W = svg.clientWidth; if (!W || W === width) return; width = W;
    const wide = W > 520, left = wide ? 118 : 0, col = (W - left) / ny, per = W > 400 ? 4 : 3, d = Math.min(20, (col - 6) / per), top = wide ? 0 : 24, LH = (per > 3 ? 2 : 3) * d + 18 + top;
    const X = t => left + (t - y0) * col;
    let h = '';
    lanes.forEach(([key, name, color], k) => {
      const y = k * LH, mid = y + top + (LH - top - 8) / 2;
      h += `<text class="lane" x="0" y="${wide ? mid + 5 : y + 16}">${name}</text><path d="M0 ${y + LH - 4}H${W}" stroke="#fff" stroke-opacity=".14"/>`;
      for (let n = 0; n < ny; n++) {
        const own = lis.map((li, i) => i).filter(i => years[i] === y0 + n && lis[i].dataset.area === key), rows = Math.ceil(own.length / per);
        own.forEach((i, j) => {
          const r = Math.floor(j / per), inRow = Math.min(per, own.length - r * per);
          h += `<circle data-i="${i}" cx="${X(y0 + n + .5) + (j % per - (inRow - 1) / 2) * d}" cy="${mid + (r - (rows - 1) / 2) * d}" r="${d / 2 - 1.5}" fill="${color}" style="transition-delay:${calm ? 0 : n * 90 + j * 25}ms"/>`;
        });
      }
    });
    const ax = 4 * LH + 16;
    for (let n = 0; n < ny; n++) h += `<text x="${X(y0 + n + .5)}" y="${ax}" text-anchor="middle">${y0 + n}</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${ax + 6}`); svg.style.height = ax + 6 + 'px';
    svg.innerHTML = h; dim();
  };

  svg.onpointerover = e => {
    const i = e.target.dataset.i; if (i === undefined) { tip.hidden = true; return; }
    tip.textContent = years[i] + ': ' + lis[i].querySelector('.ti').textContent; tip.hidden = false;
    const r = box.getBoundingClientRect(), c = e.target.getBoundingClientRect();
    tip.style.left = clamp(c.left + c.width / 2 - r.left - tip.offsetWidth / 2, 8, r.width - tip.offsetWidth - 8) + 'px';
    tip.style.top = c.top - r.top - tip.offsetHeight - 10 + 'px';
  };
  svg.onpointerleave = () => { tip.hidden = true; };
  svg.onclick = e => {
    // Nearest dot within 22 px, so small dots can be tapped with a finger.
    let li, near = 22;
    for (const c of svg.querySelectorAll('circle')) { const r = c.getBoundingClientRect(), m = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (m < near) { near = m; li = lis[c.dataset.i]; } }
    if (!li) return;
    if (li.hidden) pick(li.dataset.area);
    tip.hidden = true; li.classList.remove('found'); li.scrollIntoView({ block: 'center' }); li.classList.add('found');
  };

  for (const b of bs) { b.textContent += ' ' + lis.filter(li => fits(li, b.dataset.f)).length; b.onclick = () => pick(b.dataset.f); }
  const names = new Set(lis.flatMap(li => li.querySelector('.au').textContent.split(',')).map(s => s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
  names.delete('C. Veil'); names.delete('et al.');
  $('npub').textContent = lis.length; $('nco').textContent = Math.floor(names.size / 5) * 5 + '+';
  pick('selected'); draw(); new ResizeObserver(draw).observe(svg);
  if (!calm) { // dots pop in when the graphic is first seen
    box.classList.add('wait');
    new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); box.classList.remove('wait'); setTimeout(() => { for (const c of svg.querySelectorAll('circle')) c.style.transitionDelay = '0ms'; }, 1200); }, { threshold: .3 }).observe(box);
  }
}
