/* Trainvo stick-figure exercise animations (copy of the version in index.html). */
const STICK = (() => {
  const G = 188;                                   // floor line
  const L = { torso: 46, neck: 7, head: 8, th: 36, sh: 34, ua: 26, fa: 24, foot: 11 };
  const LEG = L.th + L.sh, HS = G - LEG + 1;       // standing hip height
  const rad = d => d * Math.PI / 180;
  const dir = (deg, len) => [Math.sin(rad(deg)) * len, Math.cos(rad(deg)) * len]; // 0 = down, 90 = right, 180 = up
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpP = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const ease = t => 0.5 - 0.5 * Math.cos(Math.PI * t);
  function ik(a, b, l1, l2, bend) {                 // returns the middle joint; bend = +1 / -1 picks the side
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let d = Math.hypot(dx, dy); const max = l1 + l2 - 0.01; if (d > max) d = max; if (d < 1) d = 1;
    const base = Math.atan2(dy, dx), ang = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const t = base - bend * ang;
    return [a[0] + Math.cos(t) * l1, a[1] + Math.sin(t) * l1];
  }
  function reach(a, b, l) { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); return d <= l ? b : [a[0] + dx / d * l, a[1] + dy / d * l]; }

  // Build joint positions for a pose.
  function solve(p) {
    if (!p.hands && !p.arms) p = { ...p, hands: 'hang' };
    const hip = p.hip;
    const sho = p.sho ? p.sho : add(hip, dir(p.t ?? 180, L.torso));
    const tDeg = Math.atan2(sho[0] - hip[0], sho[1] - hip[1]) * 180 / Math.PI; // torso direction
    const head = add(sho, dir(tDeg + (p.headTilt || 0), L.neck + L.head));
    const legs = [0, 1].map(i => {
      const an = p.feet[i];
      const ank = reach(hip, an, LEG - 0.01);
      const knee = ik(hip, ank, L.th, L.sh, Array.isArray(p.knee) ? p.knee[i] : (p.knee ?? 1));
      const toe = add(ank, dir(Array.isArray(p.foot) ? p.foot[i] : (p.foot ?? 90), L.foot));
      return { knee, ank, toe };
    });
    const arms = [0, 1].map(i => {
      let wr;
      if (p.arms) {                                     // angle mode: [upper, fore] in degrees
        const [u, f] = p.arms[i] || p.arms[0];
        const el = add(sho, dir(u, L.ua)); return { el, wr: add(el, dir(f, L.fa)) };
      }
      if (p.hands === 'hang') wr = add(sho, [i ? 1.5 : 0, L.ua + L.fa - 1]);
      else if (p.hands === 'head') wr = add(head, dir(tDeg - 120, L.head + 2));
      else wr = p.hands[i] || p.hands[0];
      wr = reach(sho, wr, L.ua + L.fa - 0.01);
      return { el: ik(sho, wr, L.ua, L.fa, Array.isArray(p.elbow) ? p.elbow[i] : (p.elbow ?? -1)), wr };
    });
    return { hip, sho, head, legs, arms, tDeg };
  }

  // Interpolate two poses (points and angles), then solve.
  function handsOf(p) { if (Array.isArray(p.hands) || p.arms) return p.hands; const J = solve(p); return J.arms.map(x => x.wr); }
  function mix(a, b, t) {
    if (!a.hands && !a.arms) a = { ...a, hands: 'hang' };
    if (!b.hands && !b.arms) b = { ...b, hands: 'hang' };
    if (a.arms && !b.arms) a = { ...a, arms: undefined, hands: (a.view === 'front' ? solveFront(a) : solve(a)).arms.map(x => x.wr) };
    if (b.arms && !a.arms) b = { ...b, arms: undefined, hands: (b.view === 'front' ? solveFront(b) : solve(b)).arms.map(x => x.wr) };
    if (!a.arms && !b.arms && (!Array.isArray(a.hands) || !Array.isArray(b.hands)) && a.hands !== b.hands) { a = { ...a, hands: handsOf(a) }; b = { ...b, hands: handsOf(b) }; }
    else if (typeof a.hands === 'string' && a.hands === b.hands) { /* same mode both ends */ }
    const o = { ...a };
    const P = k => { if (Array.isArray(a[k]) && typeof a[k][0] === 'number') o[k] = lerpP(a[k], b[k] ?? a[k], t); };
    ['hip', 'sho'].forEach(P);
    if (a.t != null || b.t != null) o.t = lerp(a.t ?? 180, b.t ?? a.t ?? 180, t);
    o.feet = [0, 1].map(i => lerpP(a.feet[i], (b.feet || a.feet)[i], t));
    if (Array.isArray(a.hands) && Array.isArray(b.hands)) o.hands = [0, 1].map(i => lerpP(a.hands[i] || a.hands[0], b.hands[i] || b.hands[0], t));
    if (a.arms && b.arms) o.arms = [0, 1].map(i => { const x = a.arms[i] || a.arms[0], y = b.arms[i] || b.arms[0]; return [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2] ?? 1, y[2] ?? 1, t), lerp(x[3] ?? 1, y[3] ?? 1, t)]; });
    ['tl', 'th'].forEach(k => { if (a[k] != null || b[k] != null) o[k] = lerp(a[k] ?? 1, b[k] ?? 1, t); });
    if (typeof a.foot === 'number' && typeof b.foot === 'number') o.foot = lerp(a.foot, b.foot, t);
    if (a.headTilt != null || b.headTilt != null) o.headTilt = lerp(a.headTilt || 0, b.headTilt || 0, t);
    if (a.prop && b.propAt) o.propAt = b.propAt;
    return o;
  }

  // Standard positions
  const F = [[100, G - 2], [104, G - 2]];          // ankles, near and far
  const stand = { hip: [97, HS], t: 180, feet: F, hands: 'hang' };
  const s0 = solve(stand).sho;

  // Pattern library. scene() draws equipment behind the figure; prop() draws what the hands hold.
  const P = {
    squat: { kf: [
      { ...stand, hands: [[s0[0] + 18, s0[1] + 6]], elbow: -1 },
      { hip: [78, 150], t: 150, feet: F, hands: [[120, 116]], elbow: -1 }],
      prop: 'db1' },
    hinge: { kf: [
      { ...stand },
      { hip: [82, HS + 4], t: 102, feet: F, hands: 'hang' }],
      prop: 'bar' },
    lunge: { kf: [
      { hip: [92, HS], t: 180, feet: [[122, G - 2], [64, G - 3]], hands: 'hang', foot: 90 },
      { hip: [92, HS + 30], t: 178, feet: [[122, G - 2], [64, G - 3]], hands: 'hang' }],
      prop: 'db2', footFar: 60 },
    pushup: { kf: (() => {
      const an = [44, G - 4], hand = [150, G - 1];
      const up = 25, dn = 10, hp = f => [an[0] + LEG * Math.cos(rad(f)), an[1] - LEG * Math.sin(rad(f))];
      return [{ hip: hp(up), t: 90 + up, feet: [an, [an[0] + 3, an[1]]], hands: [hand, [hand[0] + 3, hand[1]]], foot: 10, elbow: -1 },
              { hip: hp(dn), t: 90 + dn, feet: [an, [an[0] + 3, an[1]]], hands: [hand, [hand[0] + 3, hand[1]]], foot: 10, elbow: -1 }];
    })() },
    bench: { kf: [
      { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, hands: [[78, 88]], elbow: -1, foot: 90 },
      { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, hands: [[94, 125]], elbow: -1, foot: 90 }],
      prop: 'bar', scene: 'benchFlat' },
    press: { kf: [
      { ...stand, hands: [[s0[0] + 12, s0[1] - 8]], elbow: -1 },
      { ...stand, hands: [[s0[0] + 1, s0[1] - 49]], elbow: -1 }],
      prop: 'bar' },
    row: { kf: [
      { hip: [86, HS + 8], t: 110, feet: F, hands: 'hang' },
      { hip: [86, HS + 8], t: 110, feet: F, hands: [[120, 132]], elbow: 1 }],
      prop: 'bar' },
    pulldown: { kf: [
      { hip: [88, 146], t: 188, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 48]], elbow: -1 },
      { hip: [88, 146], t: 194, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[100, 100]], elbow: -1 }],
      prop: 'handle', scene: 'pulldown' },
    curl: { kf: [
      { ...stand, arms: [[4, 6]] },
      { ...stand, arms: [[10, 160]] }],
      prop: 'db1' },
    thrust: { kf: [
      { hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[100, 164]], elbow: -1 },
      { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[102, 134]], elbow: -1 }],
      prop: 'hipbar', scene: 'benchLow' },
    crunch: { kf: [
      { hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: 'head' },
      { hip: [112, G - 6], t: -125, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: 'head' }] },
    walk: { cycle: true, period: 1100, scene: 'belt' },
  };

  // ---------- more patterns (one per exercise, see dev/README.txt) ----------
  const EQ = 'var(--stk-eq, #b8bfcc)', PC = 'var(--stk-prop, #2346d8)';
  const pt = (a, b, d) => { const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) / L2 * d, a[1] + (b[1] - a[1]) / L2 * d]; };
  const legsDown = (x, y) => line([x, y], [x, G], 4, EQ);
  const S = {                                              // scene pieces (functions of joints)
    flat: (x0 = 48, x1 = 148, y = 142) => rect(x0, y, x1 - x0, 7, EQ) + legsDown(x0 + 10, y + 7) + legsDown(x1 - 10, y + 7),
    pad: (a, b) => line(a, b, 8, EQ),                      // angled bench back pad
    box: (x0, x1, y) => rect(x0, y, x1 - x0, G - y, EQ),
    wall: x => rect(x, 20, 8, G - 20, EQ),
    rails: x => line([x - 3, 18], [x - 3, G], 3, EQ, 0.7) + line([x + 3, 18], [x + 3, G], 3, EQ, 0.7),
    tower: x => rect(x - 4, 22, 8, G - 22, EQ),
    seat: (x, y, w = 36) => rect(x - w / 2, y, w, 7, EQ) + legsDown(x, y + 7),
    dipBar: (x0, x1, y) => line([x0, y], [x1, y], 5, EQ) + line([x1 - 4, y], [x1 - 4, G], 4, EQ),
  };
  const Pr = {                                             // props held in the hands
    dbEnd: (w, o) => `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="6" fill="none" stroke="${PC}" stroke-width="3.5"${o ? ` opacity="${o}"` : ''}/>`,
    dbSide: (w, o) => line([w[0] - 7, w[1]], [w[0] + 7, w[1]], 5, PC, o) + line([w[0] - 7, w[1] - 4], [w[0] - 7, w[1] + 4], 4, PC, o) + line([w[0] + 7, w[1] - 4], [w[0] + 7, w[1] + 4], 4, PC, o),
    plate: (w, r = 9) => `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="${r}" fill="none" stroke="${PC}" stroke-width="4"/>`,
    cable: (w, at) => line(at, w, 1.5, PC) + `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="3" fill="${PC}"/>`,
    lever: (w, piv) => line(w, piv, 5, EQ) + `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="3.5" fill="${PC}"/>`,
  };
  const bar = y => line([66, y], [146, y], 5, EQ) + line([146, y], [146, G], 4, EQ);
  const vHandle = (w, at) => line(at, [w[0], w[1] - 8], 1.5, PC) + line([w[0], w[1] - 8], [w[0] - 5, w[1] + 2], 3, PC) + line([w[0], w[1] - 8], [w[0] + 5, w[1] + 2], 3, PC);
  const rope = (w, at) => line(at, w, 1.5, PC) + line(w, [w[0] - 3, w[1] + 8], 3, PC) + line(w, [w[0] + 3, w[1] + 8], 3, PC);
  const SEAT = { hip: [88, 150], t: 180, feet: [[130, G - 2], [134, G - 2]], knee: 1, elbow: -1 };
  const seatBack = () => S.seat(90, 156, 34) + S.pad([74, 156], [73, 98]);
  const FS = { hip: [100, HS - 2], t: 180, feet: [[91, G - 2], [109, G - 2]] };
  const FSEAT = { hip: [100, 146], t: 180, th: 0.45, feet: [[88, G - 2], [112, G - 2]] };
  const kb = w => `<circle cx="${w[0].toFixed(1)}" cy="${(w[1] + 9).toFixed(1)}" r="8" fill="${PC}"/>` + line([w[0] - 4, w[1] + 2], [w[0] + 4, w[1] + 2], 3, PC);
  const nordic = a => { const kn = [92, G - 4], hip = add(kn, dir(a, L.th)); return { hip, t: a, feet: [[56, G - 4], [59, G - 4]], knee: -1, foot: 170, arms: [[a - 70, a - 60]] }; };
  const ghr = a => { const kn = [96, 140], hip = add(kn, dir(a, L.th)); return { hip, t: a, feet: [[64, 128], [66, 128]], knee: 1, foot: 170, hands: 'head' }; };
  const LY = { hip: [110, G - 6], t: -90, feet: [[176, G - 4], [178, G - 4]], foot: 90 };
  const forearmPlank = (ax, f, o = {}) => { const sho = [ax + 116 * Math.cos(rad(f)), G - 4 - 116 * Math.sin(rad(f))], hip = [ax + LEG * Math.cos(rad(f)), G - 4 - LEG * Math.sin(rad(f))];
    let h = o.hand || [sho[0] + 24, G - 3]; if (o.ball) h = [o.ball[0] + 6 + o.d[0], G - 30 + o.d[1]];
    return { hip, t: 90 + f, feet: [[ax, G - 4], [ax + 3, G - 4]], foot: 66, hands: [h, [h[0] + 3, h[1]]], elbow: 1 }; };
  const bug = (f0, f1, a0, a1) => ({ ...LY, feet: [f0, f1], knee: 1, foot: 90, arms: [a0, a1] });
  const quad = (o = {}) => { const b = { hip: [80, 140], t: 90, feet: [[50, G - 3], [53, G - 3]], knee: [1, 1], foot: [160, 160], arms: [[0, 0], [0, 0]] };
    const r = { ...b, ...o }; r.arms = [0, 1].map(i => (o.arms && o.arms[i]) || [2, 0]); return r; };
  const hang = (o = {}) => ({ hip: [98, 118], t: 178, feet: [[94, 184], [97, 186]], knee: 1, foot: 40, hands: [[100, 22], [103, 22]], elbow: -1, ...o });
  const lmr = h => ({ ...FS, feet: [[84, G - 2], [116, G - 2]], hands: [[h[0] - 4, h[1]], [h[0] + 4, h[1]]], elbow: [-1, 1] });
  // walking pose with the arms held a set way (carries)
  const carry = (ph, o) => { const w = walkPose(ph); const r = { hip: w.hip, t: o.t ?? 178, feet: w.feet }; if (o.arms) r.arms = o.arms; else r.hands = o.hands; if (o.elbow) r.elbow = o.elbow; return r; };
  // running in place: k = { A stride, H heel lift, lean (torso angle), arm swing, bob }
  const runPose = (ph, k = {}) => { const A = k.A ?? 22, H = k.H ?? 22, cx = k.cx ?? 98, gy = k.gy ?? G - 2;
    const f = i => { const a = 2 * Math.PI * (ph + i * 0.5), sn = Math.sin(a); return [cx + A * Math.cos(a) - (sn < 0 ? 6 : 0), gy - (sn < 0 ? -H * sn : 0) - (k.slope || 0) * A * Math.cos(a)]; };
    const sw = i => Math.sin(2 * Math.PI * (ph + i * 0.5)), arm = k.arm ?? 40;
    return { hip: [cx - 2, HS + 4 - (k.drop ?? 0) - (k.bob ?? 3) * Math.abs(Math.cos(2 * Math.PI * ph)) - (k.slope || 0) * 0], t: k.lean ?? 172, feet: [f(0), f(1)], knee: 1, foot: 80,
      arms: [[-arm * sw(0) + 10, -arm * sw(0) + 100], [-arm * sw(1) + 10, -arm * sw(1) + 100]] }; };
  const pedal = (ph, c, r, o) => { const a = 2 * Math.PI * ph; return { ...o, feet: [[c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], [c[0] - r * Math.cos(a), c[1] - r * Math.sin(a)]], knee: 1, foot: 100 }; };
  const bike = (w1, w2, y) => `<circle cx="${w1}" cy="${y}" r="18" fill="none" stroke="${EQ}" stroke-width="3"/><circle cx="${w2}" cy="${y}" r="18" fill="none" stroke="${EQ}" stroke-width="3"/>`;
  const stairs = () => [0, 1, 2, 3].map(i => rect(60 + i * 22, G - 14 - i * 14, 120 - i * 22, 14 + i * 14, EQ)).join('');
  const tree = x => line([x, G], [x, G - 40], 4, EQ) + `<circle cx="${x}" cy="${G - 52}" r="16" fill="${EQ}"/>`;
  const box0 = (o = {}) => ({ hip: [88, HS + 4], t: 172, feet: [[108, G - 2], [76, G - 2]], knee: 1, hands: [[114, 76], [118, 72]], elbow: -1, ...o });
  const SQ = { hip: [80, 150], t: 150, feet: F, arms: [[-40, -30]] };
  const AIR = o => ({ ...STAND, hip: [97, HS - 22], feet: [[100, G - 24], [104, G - 24]], foot: 60, ...o });
  const rt = (h, t) => ({ hip: [86, 178], t, feet: [[140, 164], [143, 166]], knee: 1, foot: 110, hands: [h, [h[0] + 3, h[1]]], elbow: 1 });
  // a machine handle on a short arm that moves with the hand (no long levers)
  const handle = (w, d) => line(w, add(w, d), 5, EQ) + line([w[0], w[1] - 5], [w[0], w[1] + 5], 4, PC);
  const pads = (a, b) => line(a, b, 10, EQ, 0.9);
  const dipBars = (x0, x1, y) => S.dipBar(x0 + 5, x1 + 5, y - 4).replace(/<line /g, '<line opacity="0.45" ') + S.dipBar(x0, x1, y);
  const tireRect = (c, ang) => { const a = rad(ang), u = [Math.cos(a), -Math.sin(a)], v = [Math.sin(a), Math.cos(a)], hw = 34, hh = 10;
    const P2 = (x, y) => [c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y];
    const q = [P2(-hw, -hh), P2(hw, -hh), P2(hw, hh), P2(-hw, hh)];
    return `<polygon points="${q.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${PC}" stroke-width="7" stroke-linejoin="round"/>`; };
  const tgu = (o, sup) => { const J = solve({ ...o, hands: 'hang' }); return { ...o, hands: [[J.sho[0], J.sho[1] - 49], sup || [J.sho[0] + 2, Math.min(G - 2, J.sho[1] + 49)]], elbow: [-1, 1] }; };
  // where the hand ends on a row with the elbow kept by the side (upper arm along the torso)
  const RE = 1, IRE = 1;
  const rowHand = (hip, t) => { const sho = add(hip, dir(t, L.torso)), d = Math.hypot(hip[0] - sho[0], hip[1] - sho[1]);
    const el = [sho[0] + (hip[0] - sho[0]) / d * 25, sho[1] + (hip[1] - sho[1]) / d * 25]; return [el[0] + 3, el[1] + 22]; };
  // hip abduction / adduction machine, seen from the front: knees move apart or together, shins stay vertical
  const seatedHips = (kl, kr, pad) => { const c = 'var(--stk-ink, #1c2030)', y = 150, hl = [92, y], hr = [108, y], neck = [100, 104];
    const KL = [kl, y + 8], KR = [kr, y + 8], AL = [kl, G - 2], AR = [kr, G - 2], o = pad === 'out' ? 7 : -7;
    return rect(70, y + 2, 60, 7, EQ) + line([100, y + 9], [100, G], 4, EQ) + rect(94, 82, 12, 68, EQ)
      + line(hl, hr, 5, c) + line([86, 104], [114, 104], 5, c) + line([100, y], neck, 6, c) + `<circle cx="100" cy="89" r="8" fill="${c}"/>`
      + line([86, 104], [78, 128], 4.5, c) + line([78, 128], [74, 150], 4.5, c) + line([114, 104], [122, 128], 4.5, c) + line([122, 128], [126, 150], 4.5, c)
      + line(hl, KL, 5, c) + line(KL, AL, 5, c) + line(hr, KR, 5, c) + line(KR, AR, 5, c) + line(AL, [kl - 7, G - 1], 4, c) + line(AR, [kr + 7, G - 1], 4, c)
      + pads([kl - o, y + 1], [kl - o, y + 22]) + pads([kr + o, y + 1], [kr + o, y + 22]); };
  const both = f => J => f(J.arms[1].wr, 0.45) + f(J.arms[0].wr);
  // lying on a flat bench, head to the left (same frame as 'bench')
  const LIE = { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, elbow: -1, foot: 90 };
  // incline bench (about 35 degrees) and decline bench
  const INC = { hip: [116, 142], t: -125, feet: [[152, G - 2], [156, G - 2]], knee: 1, elbow: -1, foot: 90 };
  const incScene = J => S.seat(118, 150, 34) + S.pad(pt(J.sho, J.hip, -14).map((v, i) => v + [5, 7][i]), [J.hip[0] + 6, J.hip[1] + 6]);
  const DEC = { hip: [122, 128], t: -68, feet: [[148, 158], [151, 158]], knee: 1, elbow: -1, foot: 90 };
  const decScene = () => S.pad([70, 156], [132, 132]) + legsDown(126, 136) + legsDown(84, 152) + `<circle cx="151" cy="150" r="6" fill="${EQ}"/>` + line([132, 134], [151, 150], 4, EQ);
  // push-up family: body as a straight line from the ankles at angle f (degrees above horizontal)
  const plank = (an, f, hand, extra = {}) => { const hip = [an[0] + LEG * Math.cos(rad(f)), an[1] - LEG * Math.sin(rad(f))];
    return { hip, t: 90 + f, feet: [an, [an[0] + 3, an[1]]], hands: [hand, [hand[0] + 3, hand[1]]], foot: 66, elbow: -1, ...extra }; };
  const kneel = (kn, f, hand) => { const hip = [kn[0] + L.th * Math.cos(rad(f)), kn[1] - L.th * Math.sin(rad(f))];
    return { hip, t: 90 + f, feet: [[48, G - 3], [51, G - 3]], knee: 1, hands: [hand, [hand[0] + 3, hand[1]]], foot: 150, elbow: -1 }; };
  const STAND = { hip: [97, HS], t: 180, feet: F, hands: 'hang' };
  const flyStance = { hip: [96, HS + 2], t: 168, feet: [[114, G - 2], [80, G - 2]], foot: 90 };
  Object.assign(P, {
    // ----- chest -----
    inclineBench: { kf: [{ ...INC, hands: [[80, 68]] }, { ...INC, hands: [[93, 111]] }], prop: 'bar', scene: incScene },
    declineBench: { kf: [{ ...DEC, hands: [[86, 98]] }, { ...DEC, hands: [[88, 129]] }], prop: 'bar', scene: decScene },
    dbBench: { kf: [{ ...LIE, hands: [[76, 92], [79, 92]] }, { ...LIE, hands: [[90, 132], [93, 132]] }], prop: both(Pr.dbEnd), scene: () => S.flat() },
    inclineDb: { kf: [{ ...INC, hands: [[82, 70], [85, 70]] }, { ...INC, hands: [[92, 116], [95, 116]] }], prop: both(Pr.dbEnd), scene: incScene },
    machinePress: { kf: [{ hip: [80, 148], t: 182, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[94, 108]], elbow: -1 },
                         { hip: [80, 148], t: 182, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[124, 106]], elbow: -1 }],
      scene: () => S.seat(84, 154, 34) + S.pad([69, 154], [67, 90]) + line([60, 60], [60, G], 5, EQ), prop: J => handle(J.arms[0].wr, [0, 22]) },
    smithBench: { kf: [{ ...LIE, hands: [[86, 94]] }, { ...LIE, hands: [[88, 126]] }], prop: 'bar', scene: () => S.rails(87) + S.flat() },
    cableFly: { view: 'front', kf: [{ ...FS, feet: [[86, G - 2], [114, G - 2]], arms: [[-84, -70], [84, 70]] }, { ...FS, feet: [[86, G - 2], [114, G - 2]], arms: [[-12, 40, 0.5, 0.35], [12, -40, 0.5, 0.35]] }],
      prop: J => Pr.cable(J.arms[0].wr, [22, 74]) + Pr.cable(J.arms[1].wr, [178, 74]), scene: () => S.tower(18) + S.tower(182) },
    lowHighFly: { view: 'front', kf: [{ ...FS, feet: [[86, G - 2], [114, G - 2]], arms: [[-30, -24], [30, 24]] }, { ...FS, feet: [[86, G - 2], [114, G - 2]], arms: [[-160, -186, 0.6, 0.5], [160, 186, 0.6, 0.5]] }],
      prop: J => Pr.cable(J.arms[0].wr, [22, 182]) + Pr.cable(J.arms[1].wr, [178, 182]), scene: () => S.tower(18) + S.tower(182) },
    dbFly: { kf: [{ ...LIE, hands: [[70, 92], [73, 92]], elbow: -1 }, { ...LIE, hands: [[70, 136], [73, 136]], elbow: -1 }], prop: both(Pr.dbSide), scene: () => S.flat(48, 150) },
    pecDeck: { view: 'front', kf: [{ ...FSEAT, arms: [[-92, 180], [92, 180]] }, { ...FSEAT, arms: [[-30, 172, 1, 0.35], [30, 188, 1, 0.35]] }],
      scene: () => S.seat(100, 152, 50) + rect(94, 60, 12, 92, EQ),
      prop: J => pads(J.arms[0].el, J.arms[0].wr) + pads(J.arms[1].el, J.arms[1].wr) },
    inclinePushup: { kf: [plank([44, G - 4], 44, [136, 152]), plank([44, G - 4], 31, [136, 152])], scene: () => S.box(132, 176, 152) },
    chestDip: { kf: [{ hip: [92, 100], t: 166, feet: [[62, 138], [65, 140]], knee: 1, hands: [[110, 103]], elbow: -1, foot: 15 },
                     { hip: [77, 124], t: 148, feet: [[44, 158], [47, 160]], knee: 1, hands: [[110, 103]], elbow: -1, foot: 15 }], scene: () => dipBars(98, 126, 106) },
    floorPress: { kf: [{ hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: [[72, 134]], elbow: -1 },
                       { hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: [[86, 158]], elbow: -1 }], prop: 'bar' },
    dbPullover: { kf: [{ ...LIE, arms: [[180, 186]] }, { ...LIE, arms: [[252, 258]] }], prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.flat(64, 150) },
    singleDbPress: { kf: [{ ...LIE, hands: [[76, 92], [88, 134]] }, { ...LIE, hands: [[90, 132], [88, 134]] }], prop: J => Pr.dbEnd(J.arms[0].wr), scene: () => S.flat() },
    inclineCableFly: { kf: [{ ...INC, hands: [[90, 122], [93, 122]] }, { ...INC, hands: [[84, 70], [87, 70]] }],
      prop: J => Pr.cable(J.arms[0].wr, [64, G - 2]), scene: J => S.tower(60) + incScene(J) },
    declinePushup: { kf: [plank([44, 148], 5, [158, G - 1]), plank([44, 148], -6, [158, G - 1])], scene: () => S.box(22, 60, 152) },
    deficitPushup: { kf: [plank([44, G - 4], 24, [148, 172]), plank([44, G - 4], 8, [148, 172])], scene: () => rect(141, 172, 18, 16, EQ) + rect(145, 169, 18, 3, EQ).replace('<rect ', '<rect opacity="0.5" ') },
    kneelingPushup: { kf: [kneel([78, G - 4], 35, [150, G - 1]), kneel([78, G - 4], 15, [150, G - 1])] },
    wallPushup: { kf: [plank([90, G - 2], 72, [172, 96], { foot: 70 }), plank([90, G - 2], 60, [172, 96], { foot: 70 })], scene: () => S.wall(174) },
    closePushup: { kf: [plank([44, G - 4], 25, [144, G - 1]), plank([44, G - 4], 8, [144, G - 1])] },
    inclineMachine: { kf: [{ hip: [82, 146], t: 200, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[84, 112]], elbow: -1 },
                           { hip: [82, 146], t: 200, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[103, 70]], elbow: -1 }],
      scene: () => S.seat(84, 152, 34) + S.pad([70, 152], [52, 98]), prop: J => handle(J.arms[0].wr, [14, 20]) },
    svendPress: { kf: [{ ...STAND, hands: [[s0[0] + 12, s0[1] + 12]], elbow: -1 }, { ...STAND, hands: [[s0[0] + 46, s0[1] + 10]], elbow: -1 }],
      prop: J => Pr.plate(J.arms[0].wr) },
    // ----- back -----
    deadlift: { kf: [{ ...STAND }, { hip: [72, 146], t: 118, feet: F, hands: [[106, 176]] }], prop: 'bar' },
    pullUp: { kf: [{ hip: [98, 126], t: 178, feet: [[80, 176], [83, 178]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 },
                   { hip: [97, 90], t: 176, feet: [[79, 140], [82, 142]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 }], scene: () => bar(30) },
    chinUp: { kf: [{ hip: [100, 126], t: 182, feet: [[86, 178], [89, 180]], knee: 1, foot: 30, hands: [[104, 30], [107, 30]], elbow: -1 },
                   { hip: [96, 92], t: 186, feet: [[82, 144], [85, 146]], knee: 1, foot: 30, hands: [[104, 30], [107, 30]], elbow: -1 }], scene: () => bar(30) },
    assistedPullUp: { kf: [{ hip: [98, 126], t: 178, feet: [[64, 162], [67, 162]], knee: 1, foot: 20, hands: [[100, 30], [103, 30]], elbow: -1 },
                           { hip: [97, 92], t: 176, feet: [[63, 128], [66, 128]], knee: 1, foot: 20, hands: [[100, 30], [103, 30]], elbow: -1 }],
      scene: J => bar(30) + line([150, 24], [150, G], 4, EQ) + line([150, J.legs[0].knee[1] + 6], [J.legs[0].ank[0] - 4, J.legs[0].knee[1] + 6], 6, EQ) },
    neutralPulldown: { kf: [{ hip: [88, 146], t: 186, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[98, 48]], elbow: -1 },
                            { hip: [88, 146], t: 194, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[104, 104]], elbow: -1 }],
      prop: J => vHandle(J.arms[0].wr, [100, 8]), scene: 'pulldown' },
    singlePulldown: { kf: [{ hip: [88, 146], t: 184, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 48], [112, 140]], elbow: -1 },
                           { hip: [88, 146], t: 190, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 102], [112, 140]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [100, 8]), scene: 'pulldown' },
    dbRow: { kf: [{ hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], arms: [[0, 0], [60, -15]] },
                  { hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], arms: [[-72, 0], [60, -15]] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.flat(34, 140, 152) },
    chestRow: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[0, 0], [3, 3]] },
                     { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[-36, 0], [-33, 3]] }],
      prop: both(Pr.dbSide), scene: () => line([96, 136], [128, 104], 11, EQ) + line([104, 132], [104, G], 4, EQ) + line([86, G], [122, G], 5, EQ) },
    cableRow: { kf: [{ hip: [66, 160], t: 160, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[134, 124]], elbow: -1 },
                     { hip: [66, 160], t: 178, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[90, 128]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [162, 150]), scene: () => S.seat(60, 166, 60) + rect(136, 140, 6, 40, EQ) + rect(158, 130, 8, 58, EQ) },
    singleCableRow: { kf: [{ hip: [66, 160], t: 164, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[134, 124], [92, 150]] }, { hip: [66, 160], t: 182, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[90, 128], [92, 150]] }],
      prop: J => Pr.cable(J.arms[0].wr, [162, 150]), scene: () => S.seat(60, 166, 60) + rect(136, 140, 6, 40, EQ) + rect(158, 130, 8, 58, EQ) },
    tbarRow: { kf: [{ hip: [84, HS + 10], t: 116, feet: F, arms: [[2, 0]] }, { hip: [84, HS + 10], t: 116, feet: F, arms: [[-56, 0]] }],
      prop: J => line([24, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt([24, G - 1], J.arms[0].wr, 70), 10) },
    invertedRow: { kf: [{ ...plank([44, G - 4], 8, [132, 124]), foot: 175, elbow: IRE }, { ...plank([44, G - 4], 28.9, [132, 124]), foot: 175, elbow: IRE }],
      scene: () => line([104, 124], [176, 124], 5, EQ) + line([170, 124], [170, G], 4, EQ) },
    straightPulldown: { kf: [{ hip: [92, HS + 4], t: 162, feet: F, arms: [[138, 142]] }, { hip: [92, HS + 4], t: 162, feet: F, arms: [[14, 16]] }],
      prop: J => Pr.cable(J.arms[0].wr, [170, 34]), scene: () => S.tower(174) },
    backExt: { kf: [{ hip: [109, 127], t: 135, feet: [[60, 176], [63, 176]], foot: 30, hands: 'head' }, { hip: [109, 127], t: 52, feet: [[60, 176], [63, 176]], foot: 30, hands: 'head' }],
      scene: () => line([106, 140], [124, 122], 9, EQ) + line([118, 135], [118, G], 4, EQ) + line([54, 186], [70, 176], 5, EQ) + line([70, 176], [118, 140], 3, EQ) },
    trapDeadlift: { kf: [{ ...STAND, hands: 'hang' }, { hip: [80, 146], t: 140, feet: F, hands: [[98, 172]] }],
      prop: J => { const w = J.arms[0].wr; return `<polygon points="${w[0] - 30},${w[1] + 2} ${w[0] - 20},${w[1] - 4} ${w[0] + 20},${w[1] - 4} ${w[0] + 30},${w[1] + 2} ${w[0] + 20},${w[1] + 8} ${w[0] - 20},${w[1] + 8}" fill="none" stroke="${PC}" stroke-width="3" opacity="0.5"/>` + line([w[0], w[1] - 5], [w[0], w[1] + 5], 5, PC) + `<circle cx="${(w[0] - 32).toFixed(1)}" cy="${(w[1] + 2).toFixed(1)}" r="10" fill="none" stroke="${PC}" stroke-width="4"/>`; } },
    rackPull: { kf: [{ ...STAND }, { hip: [86, 126], t: 140, feet: F, hands: [[110, 144]] }], prop: 'bar', scene: () => line([126, 60], [126, G], 4, EQ) + line([110, 156], [134, 156], 5, EQ) },
    pendlayRow: { kf: [{ hip: [76, 128], t: 92, feet: F, arms: [[0, 0]] }, { hip: [76, 128], t: 92, feet: F, arms: [[-80, 0]] }], prop: 'bar' },
    sealRow: { kf: [{ hip: [86, 108], t: 90, feet: [[16, 110], [18, 110]], foot: 0, arms: [[0, 0]] }, { hip: [86, 108], t: 90, feet: [[16, 110], [18, 110]], foot: 0, arms: [[-80, 0]] }],
      prop: 'bar', scene: () => rect(12, 117, 130, 7, EQ) + legsDown(26, 124) + legsDown(128, 124) },
    meadowsRow: { kf: [{ hip: [88, HS + 6], t: 112, feet: [[104, G - 2], [70, G - 2]], arms: [[4, 2], [30, 20]] }, { hip: [88, HS + 6], t: 112, feet: [[104, G - 2], [70, G - 2]], arms: [[-60, 0], [30, 20]] }],
      prop: J => line([176, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt([176, G - 1], J.arms[0].wr, 64), 10) },
    machineRow: { kf: [{ hip: [84, 148], t: 176, feet: [[124, G - 2], [128, G - 2]], knee: 1, hands: [[130, 108]], elbow: -1 },
                       { hip: [84, 148], t: 180, feet: [[124, G - 2], [128, G - 2]], knee: 1, hands: [[96, 112]], elbow: -1 }],
      scene: () => S.seat(84, 154, 34) + line([102, 94], [102, 126], 8, EQ) + line([102, 126], [102, G], 4, EQ), prop: J => Pr.lever(J.arms[0].wr, [150, 172]), behind: true },
    closePulldown: { kf: [{ hip: [88, 146], t: 186, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[100, 48]], elbow: -1 },
                          { hip: [88, 146], t: 200, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 98]], elbow: -1 }],
      prop: J => line([J.arms[0].wr[0] - 5, J.arms[0].wr[1]], [J.arms[0].wr[0] + 5, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [100, 8], 1.5, PC), scene: 'pulldown' },
    cablePullover: { kf: [{ hip: [88, HS + 6], t: 136, feet: F, arms: [[168, 172]] }, { hip: [88, HS + 6], t: 136, feet: F, arms: [[42, 46]] }],
      prop: J => rope(J.arms[0].wr, [170, 30]), scene: () => S.tower(174) },
    chestTbar: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[0, 0], [3, 3]] },
                      { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[-36, 0], [-33, 3]] }],
      prop: J => line([176, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt(J.arms[0].wr, [176, G - 1], 18), 10),
      scene: () => line([96, 136], [128, 104], 11, EQ) + line([104, 132], [104, G], 4, EQ) + line([86, G], [122, G], 5, EQ) },
    renegadeRow: { kf: [{ ...plank([40, G - 4], 25, [146, G - 7]), hands: undefined, arms: [[0, 0], [2, 0]] }, { ...plank([40, G - 4], 25, [146, G - 7]), hands: undefined, arms: [[-57, 0], [2, 0]] }],
      prop: both(Pr.dbSide) },
    scapPullUp: { kf: [{ hip: [98, 130], t: 178, feet: [[86, 182], [89, 184]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]] },
                       { hip: [98, 116], t: 178, feet: [[86, 168], [89, 170]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]] }], scene: () => bar(30) },
    negativePullUp: { period: 4000, kf: [
        { hip: [97, 90], t: 176, feet: [[79, 140], [82, 142]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 },
        { hip: [97, 102], t: 177, feet: [[79, 152], [82, 154]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 },
        { hip: [98, 114], t: 178, feet: [[80, 164], [83, 166]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 },
        { hip: [98, 126], t: 178, feet: [[80, 176], [83, 178]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]], elbow: -1 }], scene: () => bar(30) },
    bandRow: { kf: [{ ...STAND, hands: [[146, 104], [149, 104]], elbow: -1 }, { ...STAND, hands: [[102, 112], [105, 112]], elbow: -1 }],
      prop: J => line([176, 104], J.arms[0].wr, 2, PC) + line([176, 104], J.arms[1].wr, 2, PC, 0.45), scene: () => line([176, 20], [176, G], 4, EQ) },
    superman: { kf: [{ hip: [96, G - 6], t: 90, feet: [[26, G - 4], [28, G - 4]], foot: 0, arms: [[94, 92]] }, { hip: [96, G - 6], t: 104, feet: [[28, 172], [30, 172]], foot: 0, arms: [[114, 112]] }] },
    // ----- shoulders -----
    dbShoulderPress: { kf: [{ ...SEAT, hands: [[98, 98], [101, 98]] }, { ...SEAT, hands: [[90, 56], [93, 56]] }], prop: both(Pr.dbSide), scene: seatBack },
    arnoldPress: { kf: [{ ...SEAT, hands: [[106, 96], [109, 96]] }, { ...SEAT, hands: [[96, 80], [99, 80]] }, { ...SEAT, hands: [[90, 56], [93, 56]] }], prop: both(Pr.dbSide), scene: seatBack },
    machineShoulder: { kf: [{ ...SEAT, hands: [[98, 98]] }, { ...SEAT, hands: [[94, 58]] }], prop: J => handle(J.arms[0].wr, [0, 20]), scene: J => seatBack() + line([62, 30], [62, G], 5, EQ) },
    landminePress: { kf: [{ hip: [90, HS + 2], t: 170, feet: [[108, G - 2], [72, G - 2]], hands: [[104, 80]], elbow: -1 }, { hip: [94, HS + 2], t: 166, feet: [[108, G - 2], [72, G - 2]], hands: [[138, 52]], elbow: -1 }],
      prop: J => line([178, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt(J.arms[0].wr, [178, G - 1], 14), 10) },
    lateralRaise: { view: 'front', kf: [{ ...FS, arms: [[-6, -2], [6, 2]] }, { ...FS, arms: [[-86, -72], [86, 72]] }], prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr) },
    cableLateral: { view: 'front', kf: [{ ...FS, arms: [[-10, -6], [-4, -8]] }, { ...FS, arms: [[-10, -6], [84, 80]] }],
      prop: J => Pr.cable(J.arms[1].wr, [30, 180]), scene: () => S.tower(26) },
    frontRaise: { kf: [{ ...STAND, arms: [[8, 10]] }, { ...STAND, arms: [[94, 98]] }], prop: J => Pr.dbSide(J.arms[0].wr) },
    rearDeltFly: { view: 'front', kf: [{ ...FS, hip: [100, 130], tl: 0.32, knee: [-1, 1], arms: [[-4, 4], [4, -4]] }, { ...FS, hip: [100, 130], tl: 0.32, knee: [-1, 1], arms: [[-90, -80], [90, 80]] }],
      prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr) },
    reversePecDeck: { view: 'front', kf: [{ ...FSEAT, arms: [[-20, -10, 0.3, 0.3], [20, 10, 0.3, 0.3]] }, { ...FSEAT, arms: [[-90, -88], [90, 88]] }],
      scene: () => S.seat(100, 152, 50) + rect(93, 50, 14, 102, EQ) + rect(86, 96, 28, 26, EQ),
      prop: J => line([J.arms[0].wr[0], J.arms[0].wr[1] - 5], [J.arms[0].wr[0], J.arms[0].wr[1] + 5], 4, PC) + line([J.arms[1].wr[0], J.arms[1].wr[1] - 5], [J.arms[1].wr[0], J.arms[1].wr[1] + 5], 4, PC) },
    facePull: { kf: [{ hip: [90, HS + 2], t: 184, feet: [[104, G - 2], [80, G - 2]], hands: [[142, 66]], elbow: 1 }, { hip: [90, HS + 2], t: 186, feet: [[104, G - 2], [80, G - 2]], hands: [[100, 62]], elbow: 1 }],
      prop: J => rope(J.arms[0].wr, [174, 64]), scene: () => S.tower(178) },
    uprightRow: { kf: [{ ...STAND }, { ...STAND, hands: [[104, 88]], elbow: 1 }], prop: 'bar' },
    dbShrug: { focus: [97, 100, 1.5], kf: [{ ...STAND, sho: [97, 73] }, { ...STAND, sho: [97, 62] }], prop: both(Pr.dbSide) },
    pushPress: { kf: [{ ...STAND, hands: [[s0[0] + 12, s0[1] - 8]] }, { hip: [95, HS + 10], t: 180, feet: F, hands: [[s0[0] + 10, s0[1] + 2]] },
                      { ...STAND, hands: [[s0[0] + 1, s0[1] - 49]] }], prop: 'bar' },
    seatedLateral: { view: 'front', kf: [{ ...FSEAT, arms: [[-6, -4], [6, 4]] }, { ...FSEAT, arms: [[-86, -80], [86, 80]] }],
      prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr), scene: () => S.seat(100, 152, 50) },
    leanAwayLateral: { view: 'front', kf: [{ ...FS, hip: [104, 119], t: 166, arms: [[-63, -63], [8, 4]] }, { ...FS, hip: [104, 119], t: 166, arms: [[-63, -63], [84, 78]] }],
      prop: J => Pr.dbEnd(J.arms[1].wr), scene: () => line([46, 20], [46, G], 5, EQ) },
    yRaise: { view: 'front', kf: [{ ...FS, hip: [100, 130], tl: 0.4, knee: [-1, 1], arms: [[-4, -2], [4, 2]] }, { ...FS, hip: [100, 130], tl: 0.4, knee: [-1, 1], arms: [[-150, -152], [150, 152]] }],
      prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr) },
    cableRearDelt: { view: 'front', kf: [{ ...FS, arms: [[40, 60, 0.6, 0.5], [-40, -60, 0.6, 0.5]] }, { ...FS, arms: [[-90, -88], [90, 88]] }],
      prop: J => Pr.cable(J.arms[0].wr, [174, 74]) + Pr.cable(J.arms[1].wr, [26, 74]), scene: () => S.tower(22) + S.tower(178) },
    cableER: { view: 'front', focus: [104, 112, 1.6], kf: [{ ...FS, arms: [[-4, -8], [4, -88, 0.9]] }, { ...FS, arms: [[-4, -8], [4, -30, 0.12]] }, { ...FS, arms: [[-4, -8], [6, 88, 0.9]] }],
      prop: J => Pr.cable(J.arms[1].wr, [40, 122]) },
    bandER: { view: 'front', focus: [100, 112, 1.6], kf: [{ ...FS, arms: [[2, 70, 0.5], [-2, -70, 0.5]] }, { ...FS, arms: [[4, -80, 0.9], [-4, 80, 0.9]] }],
      prop: J => line(J.arms[0].wr, J.arms[1].wr, 3, PC) },
    bandPullApart: { view: 'front', kf: [{ ...FS, arms: [[-60, 40, 0.35, 0.5], [60, -40, 0.35, 0.5]] }, { ...FS, arms: [[-90, -90], [90, 90]] }], prop: J => line(J.arms[0].wr, J.arms[1].wr, 2.5, PC) },
    barbellShrug: { focus: [97, 100, 1.5], kf: [{ ...STAND, sho: [97, 73], hands: [[104, 122]] }, { ...STAND, sho: [97, 62], hands: [[104, 111]] }], prop: 'bar' },
    plateFrontRaise: { kf: [{ ...STAND, arms: [[16, 18]] }, { ...STAND, arms: [[96, 100]] }], prop: J => Pr.plate(J.arms[0].wr, 11) },
    halfKneelLandmine: { kf: [{ hip: [86, 148], t: 176, feet: [[118, G - 2], [50, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[98, 108]] },
                              { hip: [88, 148], t: 172, feet: [[118, G - 2], [50, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[130, 82]] }],
      prop: J => line([178, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt(J.arms[0].wr, [178, G - 1], 14), 10) },
    zPress: { kf: [{ hip: [72, G - 6], t: 180, feet: [[140, G - 3], [143, G - 3]], foot: 180, hands: [[84, 128]] }, { hip: [72, G - 6], t: 180, feet: [[140, G - 3], [143, G - 3]], foot: 180, hands: [[73, 88]] }], prop: 'bar' },
    wallSlide: { view: 'front', kf: [{ ...FS, arms: [[-82, 180], [82, 180]] }, { ...FS, arms: [[-150, 200], [150, 160]] }], scene: () => rect(40, 14, 120, G - 14, 'var(--stk-eq, #b8bfcc)" opacity="0.25') },
    // ----- biceps -----
    barbellCurl: { kf: [{ ...STAND, arms: [[6, 8]] }, { ...STAND, arms: [[12, 162]] }], prop: 'bar' },
    hammerCurl: { kf: [{ ...STAND, arms: [[4, 4]] }, { ...STAND, arms: [[8, 156]] }], prop: J => Pr.dbEnd(J.arms[0].wr) + line([J.arms[0].wr[0], J.arms[0].wr[1] - 8], [J.arms[0].wr[0], J.arms[0].wr[1] + 8], 3, PC) },
    inclineCurl: { kf: [{ ...INC, arms: [[0, 2]] }, { ...INC, arms: [[14, 150]] }], prop: J => Pr.dbSide(J.arms[0].wr), scene: incScene },
    preacherCurl: { kf: [{ ...SEAT, hip: [80, 150], t: 168, arms: [[44, 70]] }, { ...SEAT, hip: [80, 150], t: 168, arms: [[44, 172]] }], prop: 'bar',
      scene: J => S.seat(80, 156, 30) + line(add(J.sho, [4, 10]), add(J.arms[0].el, [4, 8]), 8, EQ) + line([110, 130], [110, G], 4, EQ) },
    cableCurl: { kf: [{ ...STAND, arms: [[8, 12]] }, { ...STAND, arms: [[12, 160]] }], prop: J => line(J.arms[0].wr, [150, G - 4], 1.5, PC) + line([J.arms[0].wr[0] - 6, J.arms[0].wr[1]], [J.arms[0].wr[0] + 6, J.arms[0].wr[1]], 4, PC), scene: () => rect(146, 150, 10, 38, EQ) },
    cableHammer: { kf: [{ ...STAND, arms: [[6, 10]] }, { ...STAND, arms: [[10, 154]] }], prop: J => rope(J.arms[0].wr, [150, G - 4]), scene: () => rect(146, 150, 10, 38, EQ) },
    ezCurl: { kf: [{ ...STAND, arms: [[0, 6]] }, { ...STAND, arms: [[18, 166]] }], prop: J => { const w = J.arms[0].wr; return 'bar' && `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="11" fill="none" stroke="${PC}" stroke-width="4"/>` + `<polyline points="${w[0] - 6},${w[1] - 3} ${w[0] - 2},${w[1] + 3} ${w[0] + 2},${w[1] - 3} ${w[0] + 6},${w[1] + 3}" fill="none" stroke="${PC}" stroke-width="2"/>`; } },
    concentrationCurl: { kf: [{ hip: [80, 152], t: 142, feet: [[128, G - 2], [132, G - 2]], knee: 1, arms: [[-4, 4], [70, 30]] }, { hip: [80, 152], t: 142, feet: [[128, G - 2], [132, G - 2]], knee: 1, arms: [[-4, 168], [70, 30]] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.seat(78, 158, 34) },
    spiderCurl: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[0, 2]] }, { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[4, 156]] }],
      prop: 'bar', scene: J => S.pad(add(J.hip, [8, 8]), add(J.sho, [6, 9])) + line([J.hip[0] + 10, J.hip[1] + 10], [J.hip[0] + 10, G], 4, EQ) },
    bayesianCurl: { kf: [{ hip: [96, HS + 2], t: 176, feet: [[112, G - 2], [80, G - 2]], arms: [[-24, -18]] }, { hip: [96, HS + 2], t: 176, feet: [[112, G - 2], [80, G - 2]], arms: [[-24, 130]] }],
      prop: J => Pr.cable(J.arms[0].wr, [28, G - 6]), scene: () => S.tower(24) },
    reverseCurl: { kf: [{ ...STAND, arms: [[4, 8]] }, { ...STAND, arms: [[16, 148]] }], prop: J => line([J.arms[0].wr[0] - 1, J.arms[0].wr[1] - 6], [J.arms[0].wr[0] + 1, J.arms[0].wr[1] + 6], 3, PC) + `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${J.arms[0].wr[1].toFixed(1)}" r="9" fill="none" stroke="${PC}" stroke-width="3.5"/>` },
    zottmanCurl: { kf: [{ ...STAND, arms: [[4, 6]] }, { ...STAND, arms: [[10, 160]] }], prop: (J, t) => t < 0.5 ? Pr.dbSide(J.arms[0].wr) : Pr.dbEnd(J.arms[0].wr) },
    dragCurl: { kf: [{ ...STAND, hands: [[104, 122]], elbow: 1 }, { ...STAND, hands: [[103, 88]], elbow: 1 }], prop: 'bar' },
    machinePreacher: { kf: [{ ...SEAT, hip: [80, 150], t: 168, arms: [[44, 66]] }, { ...SEAT, hip: [80, 150], t: 168, arms: [[44, 170]] }],
      prop: J => line([J.arms[0].wr[0] - 6, J.arms[0].wr[1]], [J.arms[0].wr[0] + 6, J.arms[0].wr[1]], 5, PC), scene: J => S.seat(80, 156, 30) + line(add(J.sho, [4, 10]), add(J.arms[0].el, [4, 8]), 8, EQ) + rect(104, 128, 12, 60, EQ) },
    crossHammer: { view: 'front', kf: [{ ...FS, hands: [[86, 120], [114, 120]], elbow: [-1, 1] }, { ...FS, hands: [[86, 120], [88, 78]], elbow: [-1, 1] }], prop: J => Pr.dbEnd(J.arms[1].wr) + Pr.dbEnd(J.arms[0].wr) },
    bandCurl: { kf: [{ ...STAND, arms: [[4, 6]] }, { ...STAND, arms: [[10, 158]] }], prop: J => line([102, G - 2], J.arms[0].wr, 2.5, PC) },
    // ----- triceps -----
    pushdown: { kf: [{ ...STAND, t: 176, arms: [[8, 150]] }, { ...STAND, t: 176, arms: [[8, 8]] }],
      prop: J => line([J.arms[0].wr[0] - 6, J.arms[0].wr[1]], [J.arms[0].wr[0] + 6, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [150, 30], 1.5, PC), scene: () => S.tower(154) + line([150, 30], [154, 30], 4, EQ) },
    ropePushdown: { kf: [{ ...STAND, t: 172, arms: [[10, 146]] }, { ...STAND, t: 172, arms: [[10, -2]] }],
      prop: J => rope(J.arms[0].wr, [150, 30]), scene: () => S.tower(154) },
    overheadExt: { kf: [{ ...STAND, arms: [[176, 320]] }, { ...STAND, arms: [[176, 178]] }], prop: J => Pr.dbEnd(J.arms[0].wr) },
    skullCrusher: { kf: [{ ...LIE, arms: [[188, 188]] }, { ...LIE, arms: [[196, 276]] }], prop: 'bar', scene: () => S.flat() },
    closeGripBench: { kf: [{ ...LIE, hands: [[80, 90]] }, { ...LIE, hands: [[96, 128]] }], prop: J => line([J.arms[0].wr[0] - 1, J.arms[0].wr[1] - 5], [J.arms[0].wr[0] + 1, J.arms[0].wr[1] + 5], 3, PC) + Pr.plate(J.arms[0].wr, 11), scene: () => S.flat() },
    tricepsDip: { kf: [{ hip: [100, 102], t: 180, feet: [[86, 160], [89, 161]], knee: 1, hands: [[104, 104]], elbow: -1, foot: 30 },
                       { hip: [98, 126], t: 176, feet: [[82, 182], [85, 183]], knee: 1, hands: [[104, 104]], elbow: -1, foot: 30 }], scene: () => dipBars(92, 120, 107) },
    benchDip: { kf: [{ hip: [80, 146], t: 184, feet: [[146, G - 3], [149, G - 3]], foot: 180, hands: [[70, 148]], elbow: 1 }, { hip: [80, 172], t: 182, feet: [[146, G - 3], [149, G - 3]], foot: 180, hands: [[70, 148]], elbow: 1 }],
      scene: () => S.flat(28, 74, 150) },
    kickback: { kf: [{ hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], arms: [[-80, 0], [0, 0]] }, { hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], arms: [[-80, -80], [0, 0]] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.flat(34, 140, 152) },
    jmPress: { kf: [{ ...LIE, hands: [[80, 90]] }, { ...LIE, hands: [[78, 118]], elbow: 1 }], prop: 'bar', scene: () => S.flat() },
    singlePushdown: { kf: [{ ...STAND, t: 176, arms: [[8, 152], [4, 4]] }, { ...STAND, t: 176, arms: [[8, 6], [4, 4]] }],
      prop: J => Pr.cable(J.arms[0].wr, [150, 30]), scene: () => S.tower(154) },
    cableOverheadExt: { kf: [{ hip: [92, HS + 2], t: 160, feet: [[108, G - 2], [76, G - 2]], arms: [[160, 330]] }, { hip: [92, HS + 2], t: 160, feet: [[108, G - 2], [76, G - 2]], arms: [[160, 162]] }],
      prop: J => rope(J.arms[0].wr, [28, 120]), scene: () => S.tower(24) },
    diamondPushup: { kf: [plank([44, G - 4], 25, [142, G - 1]), plank([44, G - 4], 10, [142, G - 1])] },
    dbSkullCrusher: { kf: [{ ...LIE, arms: [[184, 182], [188, 186]] }, { ...LIE, arms: [[190, 258], [194, 262]] }], prop: both(Pr.dbEnd), scene: () => S.flat() },
    machineDip: { kf: [{ ...SEAT, hands: [[94, 112]], elbow: -1 }, { ...SEAT, hands: [[90, 150]], elbow: -1 }], prop: J => handle(J.arms[0].wr, [16, 0]), scene: seatBack },
    tatePress: { kf: [{ ...LIE, hands: [[78, 92], [81, 92]] }, { ...LIE, hands: [[92, 134], [95, 134]], elbow: 1 }], prop: both(Pr.dbSide), scene: () => S.flat() },
    // ----- quads -----
    backSquat: { kf: [{ ...STAND, hands: [[90, 80]], elbow: 1 }, { hip: [76, 152], t: 140, feet: F, hands: [[98, 124]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-9, 0]), 10) },
    frontSquat: { kf: [{ ...STAND, hands: [[108, 74]], elbow: 1 }, { hip: [80, 150], t: 162, feet: F, hands: [[106, 108]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [8, -1]), 10) },
    hackSquat: { kf: [{ hip: [84, 116], t: 200, feet: [[118, 176], [121, 176]], foot: 100, hands: [[76, 82]], elbow: 1 }, { hip: [104, 150], t: 196, feet: [[118, 176], [121, 176]], foot: 100, hands: [[98, 114]], elbow: 1 }],
      scene: J => S.pad(add(J.hip, [-7, 4]), add(J.sho, [-8, 0])) + line([100, 182], [140, 172], 6, EQ) + line([40, 40], [112, 182], 3, EQ, 0.6) },
    legPress: { kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 140, hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[110, 128], [113, 128]], knee: 1, foot: 140, hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].ank, [-14, -14]), add(J.legs[0].ank, [14, 14]), 6, EQ) },
    smithSquat: { kf: [{ ...STAND, feet: [[106, G - 2], [110, G - 2]], hands: [[92, 78]], elbow: 1 }, { hip: [72, 150], t: 146, feet: [[106, G - 2], [110, G - 2]], hands: [[94, 116]], elbow: 1 }],
      prop: J => Pr.plate(add(J.sho, [-7, -1]), 11), scene: () => S.rails(95) },
    bulgarian: { kf: [{ hip: [88, 120], t: 178, feet: [[118, G - 2], [52, 145]], foot: [90, 230], hands: 'hang' }, { hip: [86, 150], t: 172, feet: [[118, G - 2], [52, 145]], foot: [90, 230], hands: 'hang' }],
      prop: 'db2', scene: () => S.box(30, 70, 150) },
    walkingLunge: { period: 3200, kf: [{ ...STAND }, { hip: [92, 148], t: 176, feet: [[124, G - 2], [62, G - 3]], foot: [90, 160] }, { ...STAND }, { hip: [92, 148], t: 176, feet: [[62, G - 3], [124, G - 2]], foot: [160, 90] }], prop: 'db2' },
    reverseLunge: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]] }, { hip: [100, 148], t: 176, feet: [[66, G - 3], [128, G - 2]], foot: [160, 90] }] },
    stepUp: { kf: [{ hip: [100, 124], t: 172, feet: [[126, 148], [88, G - 2]], foot: 90 }, { hip: [124, 80], t: 180, feet: [[126, 148], [136, 116]], knee: [1, 1], foot: 90 }], prop: 'db2', scene: () => S.box(108, 160, 150) },
    legExtension: { kf: [{ hip: [84, 148], t: 186, feet: [[118, 182], [121, 182]], knee: 1, foot: 90, hands: [[90, 152]] }, { hip: [84, 148], t: 186, feet: [[152, 146], [155, 146]], knee: 1, foot: 180, hands: [[90, 152]] }],
      scene: () => S.seat(90, 154, 40) + S.pad([72, 154], [70, 100]), prop: J => `<circle cx="${(J.legs[0].ank[0] + 2).toFixed(1)}" cy="${(J.legs[0].ank[1] - 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    wallSit: { period: 3000, kf: [{ hip: [70, 150], sho: [68, 104], feet: [[106, G - 2], [109, G - 2]], knee: 1, hands: [[96, 146]] }, { hip: [70, 150], sho: [68, 103], feet: [[106, G - 2], [109, G - 2]], knee: 1, hands: [[96, 145]] }], scene: () => S.wall(56) },
    bwSquat: { kf: [{ ...STAND, arms: [[60, 70]] }, { hip: [80, 150], t: 155, feet: F, arms: [[96, 94]] }] },
    boxSquat: { kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [72, 146], t: 142, feet: F, hands: [[97, 116]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-7, -1]), 11), scene: () => S.box(46, 80, 152) },
    pauseSquat: { period: 3400, kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [76, 152], t: 140, feet: F, hands: [[101, 122]], elbow: 1 }, { hip: [76, 153], t: 140, feet: F, hands: [[101, 123]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-7, -1]), 11) },
    heelGoblet: { kf: [{ ...STAND, feet: [[100, G - 7], [104, G - 7]], foot: 100, hands: [[s0[0] + 18, s0[1] + 6]] }, { hip: [82, 152], t: 162, feet: [[100, G - 7], [104, G - 7]], foot: 100, hands: [[118, 116]] }],
      prop: 'db1', scene: () => `<polygon points="94,${G} 118,${G} 118,${G - 7} 94,${G - 3}" fill="${EQ}"/>` },
    lateralLunge: { view: 'front', kf: [{ ...FS, feet: [[68, G - 2], [132, G - 2]], hip: [100, 112], hands: [[96, 108], [104, 108]] }, { ...FS, feet: [[68, G - 2], [132, G - 2]], hip: [118, 142], t: 172, hands: [[118, 128], [126, 128]], knee: [-1, 1] }] },
    curtsyLunge: { view: 'front', kf: [{ ...FS, hands: [[94, 108], [106, 108]], fade: [1] }, { ...FS, feet: [[88, G - 2], [72, G - 6]], hip: [96, 146], hands: [[92, 128], [104, 128]], knee: [-1, -1], fade: [1] }] },
    sissySquat: { kf: [{ ...STAND, hands: [[140, 100]] }, { hip: [100, 152], t: 206, feet: [[104, G - 4], [107, G - 4]], foot: 60, hands: [[140, 100]] }], scene: () => line([144, 60], [144, G], 4, EQ) },
    pendulumSquat: { kf: [{ hip: [88, 116], t: 190, feet: [[114, 178], [117, 178]], foot: 96, hands: [[82, 72]], elbow: 1 }, { hip: [96, 152], t: 196, feet: [[114, 178], [117, 178]], foot: 96, hands: [[88, 108]], elbow: 1 }],
      scene: J => S.pad(add(J.hip, [-7, 2]), add(J.sho, [-8, -2])) + line([96, 182], [136, 178], 6, EQ) + line(add(J.sho, [-8, -2]), [60, 20], 3, EQ, 0.6) },
    beltSquat: { kf: [{ ...STAND, hip: [96, 92], feet: [[96, 160], [100, 160]], hands: [[138, 84]] }, { hip: [78, 124], t: 168, feet: [[96, 160], [100, 160]], hands: [[138, 84]] }],
      prop: J => line(J.hip, [J.hip[0] + 4, 176], 2, PC) + Pr.plate([J.hip[0] + 4, 176], 8), scene: () => S.box(70, 92, 162) + S.box(106, 128, 162) + line([142, 76], [142, G], 4, EQ) },
    singleLegPress: { kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [104, 168]], knee: 1, foot: [140, 90], hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[110, 128], [104, 168]], knee: 1, foot: [140, 90], hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].ank, [-14, -14]), add(J.legs[0].ank, [14, 14]), 6, EQ) },
    boxStepDown: { kf: [{ hip: [98, 80], t: 180, feet: [[102, 148], [112, 140]], foot: 90, arms: [[70, 80]] }, { hip: [88, 112], t: 166, feet: [[102, 148], [134, G - 2]], foot: 90, arms: [[96, 94]] }], scene: () => S.box(76, 116, 150) },
    assistedPistol: { kf: [{ ...STAND, feet: [[100, G - 2], [160, 140]], foot: [90, 160], hands: [[150, 70]] }, { hip: [80, 162], t: 158, feet: [[100, G - 2], [148, 160]], foot: [90, 160], hands: [[150, 70]] }],
      prop: J => line([150, 10], J.arms[0].wr, 2, PC), scene: () => line([140, 10], [160, 10], 4, EQ) },
    sitToStand: { kf: [{ hip: [76, 148], t: 168, feet: F, knee: 1, arms: [[70, 80]] }, { ...STAND, arms: [[60, 70]] }], scene: () => S.seat(70, 154, 36) + S.pad([54, 154], [52, 106]) },
    spanishSquat: { kf: [{ ...STAND, arms: [[70, 80]] }, { hip: [84, 150], t: 176, feet: F, arms: [[90, 90]] }], prop: J => line(J.legs[0].knee, [164, 148], 3, PC), scene: () => line([166, 60], [166, G], 5, EQ) },
    // ----- glutes & hamstrings -----
    singleRdl: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]] }, { hip: [92, HS + 4], t: 96, feet: [[100, G - 2], [24, 116]], foot: [90, 10] }], prop: 'db2' },
    gluteBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[88, 90]] }, { hip: [94, 150], sho: [48, G - 8], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[86, 90]] }] },
    goodMorning: { kf: [{ ...STAND, hands: [[90, 80]], elbow: 1 }, { hip: [84, HS + 4], t: 100, feet: F, hands: [[124, 120]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-8, -4]), 10) },
    lyingLegCurl: { kf: [{ hip: [100, 140], t: -90, feet: [[168, 142], [170, 142]], knee: -1, foot: 90, hands: [[46, 152]] }, { hip: [100, 140], t: -90, feet: [[128, 106], [130, 106]], knee: -1, foot: 180, hands: [[46, 152]] }],
      scene: () => S.flat(40, 140, 146), prop: J => `<circle cx="${(J.legs[0].ank[0] + 1).toFixed(1)}" cy="${(J.legs[0].ank[1] - 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    seatedLegCurl: { kf: [{ hip: [84, 148], t: 186, feet: [[152, 146], [155, 146]], knee: 1, foot: 180, hands: [[90, 152]] }, { hip: [84, 148], t: 186, feet: [[116, 182], [119, 182]], knee: 1, foot: 90, hands: [[90, 152]] }],
      scene: () => S.seat(90, 154, 40) + S.pad([72, 154], [70, 100]) + line([104, 136], [118, 136], 6, EQ), prop: J => `<circle cx="${(J.legs[0].ank[0] - 2).toFixed(1)}" cy="${(J.legs[0].ank[1] + 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    nordicCurl: { period: 3600, kf: [nordic(180), nordic(152), nordic(128), nordic(112)], scene: () => line([50, G - 10], [66, G - 10], 7, EQ) + line([58, G - 10], [58, G], 3, EQ) },
    cableKickback: { kf: [{ hip: [96, HS + 2], t: 160, feet: [[96, G - 2], [104, G - 2]], hands: [[146, 96]] }, { hip: [96, HS + 2], t: 156, feet: [[36, 140], [104, G - 2]], foot: [10, 90], hands: [[146, 96]] }],
      prop: J => Pr.cable(J.legs[0].ank, [150, G - 4]), scene: () => S.tower(154) },
    hipAbduction: { period: 2200, box: [40, 160, 78], draw: u => seatedHips(90 - 26 * u, 110 + 26 * u, 'out') },
    hipAdduction: { period: 2200, box: [40, 160, 78], draw: u => seatedHips(64 + 26 * u, 136 - 26 * u, 'in') },
    kbSwing: { kf: [{ hip: [82, HS + 8], t: 118, feet: [[98, G - 2], [104, G - 2]], arms: [[-22, -24]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[90, 92]] }], prop: J => kb(J.arms[0].wr) },
    pullThrough: { kf: [{ hip: [84, HS + 8], t: 112, feet: [[98, G - 2], [104, G - 2]], arms: [[-16, -18]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[8, 8]] }],
      prop: J => rope(J.arms[0].wr, [24, G - 6]), scene: () => S.tower(20) },
    sumoDeadlift: { view: 'front', kf: [{ ...FS, hip: [100, 114], feet: [[66, G - 2], [134, G - 2]], hands: [[94, 130], [106, 130]], elbow: [1, -1] }, { ...FS, hip: [100, 148], tl: 0.75, feet: [[66, G - 2], [134, G - 2]], hands: [[94, 174], [106, 174]], elbow: [1, -1] }],
      prop: J => { const y = J.arms[0].wr[1]; return line([38, y], [162, y], 4, PC) + `<circle cx="44" cy="${y.toFixed(1)}" r="13" fill="none" stroke="${PC}" stroke-width="4"/><circle cx="156" cy="${y.toFixed(1)}" r="13" fill="none" stroke="${PC}" stroke-width="4"/>`; } },
    bStanceThrust: { kf: [{ hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [124, G - 2]], foot: [90, 140], knee: 1, hands: [[100, 164]] }, { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [124, G - 2]], foot: [90, 140], knee: 1, hands: [[102, 134]] }],
      prop: 'hipbar', scene: 'benchLow' },
    singleThrust: { kf: [{ hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [160, 150]], foot: [90, 180], knee: 1, hands: [[56, 168]] }, { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [172, 136]], foot: [90, 180], knee: 1, hands: [[56, 168]] }], scene: 'benchLow' },
    smithThrust: { kf: [{ hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[100, 164]] }, { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[102, 134]] }],
      prop: 'hipbar', scene: () => scene('benchLow') + S.rails(103) },
    singleBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [150, 140]], knee: 1, foot: [90, 180], arms: [[86, 90]] }, { hip: [94, 152], sho: [48, G - 8], feet: [[126, G - 2], [160, 124]], knee: 1, foot: [90, 180], arms: [[86, 90]] }] },
    frogPump: { kf: [{ hip: [90, G - 6], sho: [46, G - 6], feet: [[108, G - 3], [110, G - 3]], knee: 1, foot: 60, arms: [[86, 90]] }, { hip: [92, 164], sho: [46, G - 8], feet: [[108, G - 3], [110, G - 3]], knee: 1, foot: 60, arms: [[86, 90]] }] },
    gluteHamRaise: { period: 3400, kf: [ghr(180), ghr(134), ghr(96)], scene: () => rect(84, 144, 30, 7, EQ) + line([99, 151], [99, G], 4, EQ) + line([58, 134], [58, G], 4, EQ) + line([52, 134], [66, 134], 6, EQ) },
    ballCurl: { kf: [{ hip: [96, 168], sho: [48, G - 6], feet: [[150, 162], [153, 162]], knee: 1, foot: 160, arms: [[86, 90]] }, { hip: [96, 150], sho: [48, G - 8], feet: [[124, 162], [127, 162]], knee: 1, foot: 160, arms: [[86, 90]] }],
      prop: J => `<circle cx="${J.legs[0].ank[0].toFixed(1)}" cy="${(J.legs[0].ank[1] + 13).toFixed(1)}" r="12" fill="none" stroke="${PC}" stroke-width="4"/>` },
    slidingCurl: { kf: [{ hip: [98, 176], sho: [50, G - 6], feet: [[156, G - 4], [159, G - 4]], knee: 1, foot: 160, arms: [[86, 90]] }, { hip: [98, 152], sho: [50, G - 8], feet: [[118, G - 4], [121, G - 4]], knee: 1, foot: 160, arms: [[86, 90]] }],
      prop: J => rect(J.legs[0].ank[0] - 6, G - 2, 14, 3, PC) },
    reverseHyper: { kf: [{ hip: [104, 112], t: -90, feet: [[108, 180], [111, 180]], foot: 90, hands: [[50, 128]] }, { hip: [104, 112], t: -90, feet: [[172, 116], [174, 116]], foot: 90, hands: [[50, 128]] }],
      scene: () => rect(44, 118, 64, 7, EQ) + line([76, 125], [76, G], 4, EQ) + line([48, 126], [48, 140], 4, EQ) },
    hipExt45: { kf: [{ hip: [109, 127], t: 135, feet: [[60, 176], [63, 176]], foot: 30, arms: [[-25, 145]] }, { hip: [109, 127], t: 58, feet: [[60, 176], [63, 176]], foot: 30, arms: [[-102, 68]] }],
      scene: () => line([106, 140], [124, 122], 9, EQ) + line([118, 135], [118, G], 4, EQ) + line([54, 186], [70, 176], 5, EQ) + line([70, 176], [118, 140], 3, EQ) },
    lateralWalk: { view: 'front', kf: [{ ...FS, hip: [96, 126], feet: [[76, G - 2], [116, G - 2]], hands: [[90, 120], [102, 120]] }, { ...FS, hip: [110, 126], feet: [[76, G - 2], [146, G - 2]], hands: [[104, 120], [116, 120]] }],
      prop: J => line(J.legs[0].knee, J.legs[1].knee, 3, PC) },
    clamshell: { box: [28, 136, 140], draw: u => { const c = 'var(--stk-ink, #1c2030)', y = G - 7, hip = [104, y], sho = [58, y], head = [42, y - 2];
      const kb = [124, y + 2], ank = [104, y + 3], kt = [124 - 12 * u, y - 4 - 34 * u];
      return line(hip, kb, 5, c, 0.4) + line(kb, ank, 5, c, 0.4) + line(hip, sho, 6, c) + `<circle cx="${head[0]}" cy="${head[1]}" r="8" fill="${c}"/>` + line(sho, [72, y - 14], 4.5, c) + line([72, y - 14], [52, y - 12], 4.5, c)
        + line(hip, kt, 5, c) + line(kt, ank, 5, c) + line(add(kt, [-2, -4]), add(kb, [-2, -4]), 3, PC); } },
    fireHydrant: { kf: [{ hip: [80, 140], t: 90, feet: [[50, G - 3], [53, G - 3]], knee: [1, 1], foot: 160, hands: [[128, G - 1]] }, { hip: [80, 140], t: 90, feet: [[60, 150], [53, G - 3]], knee: [-1, 1], foot: [160, 160], hands: [[128, G - 1]] }] },
    donkeyKick: { kf: [{ hip: [80, 140], t: 90, feet: [[50, G - 3], [53, G - 3]], knee: [1, 1], foot: 160, hands: [[128, G - 1]] }, { hip: [80, 138], t: 92, feet: [[44, 96], [53, G - 3]], knee: [-1, 1], foot: [180, 160], hands: [[128, G - 1]] }] },
    cableAbduction: { view: 'front', kf: [{ ...FS, hands: [[46, 92], [118, 120]], elbow: [1, 1] }, { ...FS, feet: [[91, G - 2], [146, 158]], hands: [[46, 92], [118, 120]], elbow: [1, 1] }],
      prop: J => line([30, G - 4], J.legs[1].ank, 1.5, PC, 0.5) + `<circle cx="${J.legs[1].ank[0].toFixed(1)}" cy="${J.legs[1].ank[1].toFixed(1)}" r="3" fill="${PC}"/>`, scene: () => S.tower(26), behind: true },
    // ----- calves -----
    standingCalf: { focus: [104, 160, 1.9], kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [104, G - 6]], foot: 100 }, { ...STAND, hip: [97, HS - 22], feet: [[100, G - 22], [104, G - 22]], foot: 30 }],
      scene: () => S.box(104, 150, G - 8) },
    seatedCalf: { focus: [112, 158, 1.8], kf: [{ hip: [80, 150], t: 180, feet: [[118, G - 6], [121, G - 6]], knee: 1, foot: 100, hands: [[110, 146]] }, { hip: [80, 150], t: 180, feet: [[118, G - 20], [121, G - 20]], knee: 1, foot: 30, hands: [[110, 132]] }],
      scene: () => S.seat(78, 156, 34) + S.box(122, 154, G - 8), prop: J => line(add(J.legs[0].knee, [-14, -6]), add(J.legs[0].knee, [8, -6]), 7, PC) },
    singleCalf: { kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [84, 166]], foot: [96, 170], knee: [1, -1], hands: [[150, 80]] }, { ...STAND, hip: [97, HS - 16], feet: [[100, G - 16], [84, 156]], foot: [46, 170], knee: [1, -1], hands: [[150, 80]] }],
      scene: () => S.box(104, 140, G - 8) + S.wall(152) },
    legPressCalf: { focus: [118, 120, 1.7], kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 150, hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 80, hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].toe, [-14, -14]), add(J.legs[0].toe, [10, 10]), 6, EQ) },
    donkeyCalf: { focus: [100, 150, 1.4], kf: [{ hip: [82, HS - 2], t: 92, feet: [[96, G - 6], [99, G - 6]], foot: 100, hands: [[130, 120]] }, { hip: [82, HS - 18], t: 92, feet: [[96, G - 22], [99, G - 22]], foot: 30, hands: [[130, 104]] }],
      scene: () => S.box(100, 130, G - 8) + rect(126, 118, 30, 6, EQ) + line([150, 124], [150, G], 4, EQ), prop: J => Pr.plate(add(J.hip, [6, -10]), 10) },
    tibialisRaise: { focus: [104, 160, 1.8], kf: [{ hip: [70, 112], t: 178, feet: [[104, G - 2], [107, G - 2]], foot: 92, hands: 'hang' }, { hip: [70, 112], t: 178, feet: [[104, G - 2], [107, G - 2]], foot: 150, hands: 'hang' }], scene: () => S.wall(56) },
    seatedDbCalf: { focus: [112, 156, 1.8], kf: [{ hip: [80, 150], t: 176, feet: [[118, G - 6], [121, G - 6]], knee: 1, foot: 100, hands: [[116, 140]] }, { hip: [80, 150], t: 176, feet: [[118, G - 20], [121, G - 20]], knee: 1, foot: 30, hands: [[116, 126]] }],
      scene: () => S.seat(78, 156, 34) + S.box(122, 154, G - 8), prop: J => Pr.dbSide(J.arms[0].wr) },
    // ----- core -----
    plank: { period: 3200, kf: [forearmPlank(44, 12.4), forearmPlank(44, 13)] },
    sidePlank: { period: 3200, kf: [{ ...forearmPlank(40, 14), hands: [[forearmPlank(40, 14).hands[0][0], G - 2], [112, 150]], elbow: [1, 1] }, { ...forearmPlank(40, 16), hands: [[forearmPlank(40, 16).hands[0][0], G - 2], [112, 146]], elbow: [1, 1] }] },
    deadBug: { period: 5200, kf: [bug([142, 148], [146, 148], [180, 180], [180, 180]), bug([178, 172], [146, 148], [180, 180], [262, 266]), bug([178, 172], [146, 148], [180, 180], [262, 266]), bug([142, 148], [146, 148], [180, 180], [180, 180]), bug([142, 148], [180, 172], [262, 266], [180, 180]), bug([142, 148], [180, 172], [262, 266], [180, 180])] },
    birdDog: { period: 5200, kf: [quad(), quad({ feet: [[50, G - 3], [8, 138]], foot: [160, 0], arms: [[100, 96], null] }), quad({ feet: [[50, G - 3], [8, 138]], foot: [160, 0], arms: [[100, 96], null] }), quad(), quad({ feet: [[8, 138], [53, G - 3]], foot: [0, 160], arms: [null, [100, 96]] }), quad({ feet: [[8, 138], [53, G - 3]], foot: [0, 160], arms: [null, [100, 96]] })] },
    hangingKneeRaise: { kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[122, 130], [125, 132]], foot: 60 })], scene: () => bar(22) },
    hangingLegRaise: { kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[166, 116], [168, 118]], foot: 170, knee: -1 })], scene: () => bar(22) },
    cableCrunch: { kf: [{ hip: [98, 150], t: 164, feet: [[66, G - 3], [69, G - 3]], knee: 1, foot: 160, hands: 'head' }, { hip: [96, 150], t: 112, feet: [[66, G - 3], [69, G - 3]], knee: 1, foot: 160, hands: 'head' }],
      prop: J => rope(add(J.head, [6, 4]), [128, 20]), scene: () => line([128, 16], [128, 8], 4, EQ) + line([110, 8], [140, 8], 4, EQ) },
    abWheel: { kf: [{ hip: [68, 153], t: 120, feet: [[20, G - 3], [23, G - 3]], knee: 1, foot: 160, hands: [[106, 180]] }, { hip: [84, 172], t: 100, feet: [[20, G - 3], [23, G - 3]], knee: 1, foot: 160, hands: [[176, 180]] }],
      prop: J => `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${(G - 7).toFixed(1)}" r="7" fill="none" stroke="${PC}" stroke-width="4"/>` },
    pallofPress: { kf: [{ hip: [96, HS + 2], t: 180, feet: [[108, G - 2], [86, G - 2]], hands: [[110, 88], [113, 88]], elbow: -1 }, { hip: [96, HS + 2], t: 180, feet: [[108, G - 2], [86, G - 2]], hands: [[146, 86], [149, 86]], elbow: -1 }],
      prop: J => line(J.arms[0].wr, [54, 88], 1.5, PC) + `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${J.arms[0].wr[1].toFixed(1)}" r="3.5" fill="${PC}"/>`, scene: () => rect(46, 22, 10, 166, EQ) },
    russianTwist: { period: 2600, kf: [rt([100, 182], 204), rt([120, 138], 198), rt([100, 180], 194), rt([120, 138], 198)],
      prop: (J, t) => { const w = J.arms[0].wr, o = 0.7 + 0.3 * Math.cos(2 * Math.PI * t); return `<circle cx="${w[0].toFixed(1)}" cy="${(w[1] - 2).toFixed(1)}" r="7" fill="${PC}" opacity="${o.toFixed(2)}"/>`; } },
    bicycleCrunch: { period: 2400, kf: [{ ...LY, t: -126, feet: [[122, 140], [174, 176]], knee: 1, hands: 'head' }, { ...LY, t: -126, feet: [[174, 176], [122, 140]], knee: 1, hands: 'head' }] },
    hollowHold: { period: 3200, kf: [{ ...LY, t: -100, feet: [[178, 168], [180, 168]], foot: 170, arms: [[262, 264]] }, { ...LY, t: -101, feet: [[178, 166], [180, 166]], foot: 170, arms: [[262, 264]] }] },
    reverseCrunch: { kf: [{ ...LY, feet: [[142, 148], [145, 148]], knee: 1, arms: [[86, 90]] }, { ...LY, hip: [112, 166], feet: [[116, 104], [119, 104]], knee: 1, arms: [[86, 90]] }] },
    declineSitup: { kf: [{ ...DEC, t: -68, hands: 'head' }, { ...DEC, t: -200, hands: 'head' }], scene: decScene },
    vUp: { kf: [{ ...LY, feet: [[178, G - 4], [180, G - 4]], foot: 170, arms: [[268, 270]] }, { ...LY, t: -142, feet: [[158, 132], [160, 132]], foot: 170, arms: [[136, 138]] }] },
    hollowRock: { kf: [{ ...LY, t: -104, feet: [[176, 172], [178, 172]], foot: 170, arms: [[262, 264]] }, { ...LY, hip: [110, G - 8], t: -96, feet: [[172, 150], [174, 150]], foot: 170, arms: [[256, 258]] }] },
    toesToBar: { period: 3600, kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[122, 130], [125, 132]], foot: 60 }), hang({ hip: [102, 110], feet: [[160, 74], [163, 74]], foot: 170 }), hang({ hip: [106, 102], t: 176, feet: [[124, 34], [127, 34]], foot: 170 }), hang({ hip: [102, 110], feet: [[160, 74], [163, 74]], foot: 170 }), hang({ feet: [[122, 130], [125, 132]], foot: 60 })], scene: () => bar(22) },
    shoulderTap: { period: 2800, kf: [plank([44, G - 4], 25, [150, G - 1]), { ...plank([44, G - 4], 25, [150, G - 1]), hands: [[142, 140], [153, G - 1]] }, plank([44, G - 4], 25, [150, G - 1]), { ...plank([44, G - 4], 25, [150, G - 1]), hands: [[150, G - 1], [146, 142]] }] },
    woodchop: { view: 'front', kf: [{ ...FS, t: 186, feet: [[84, G - 2], [116, G - 2]], hands: [[146, 58], [154, 62]], elbow: [1, 1] }, { ...FS, t: 172, hip: [100, 124], feet: [[84, G - 2], [116, G - 2]], hands: [[60, 150], [68, 154]], elbow: [-1, -1] }],
      prop: J => Pr.cable(J.arms[1].wr, [174, 26]), scene: () => S.tower(178) },
    landmineRotation: { view: 'front', period: 3600, kf: [lmr([66, 84]), lmr([100, 40]), lmr([134, 84]), lmr([100, 40])], prop: J => line(lerpP(J.arms[0].wr, J.arms[1].wr, 0.5), [100, G - 1], 4, PC) },
    stirPot: { period: 2400, kf: [forearmPlank(44, 20, { ball: [152, 172], d: [0, 0] }), forearmPlank(44, 20, { ball: [152, 172], d: [6, -2] }), forearmPlank(44, 20, { ball: [152, 172], d: [0, -4] }), forearmPlank(44, 20, { ball: [152, 172], d: [-6, -2] })],
      scene: () => `<circle cx="154" cy="${G - 12}" r="12" fill="none" stroke="${EQ}" stroke-width="4"/>` },
    bodySaw: { kf: [forearmPlank(40, 11, { hand: [170, G - 2] }), forearmPlank(18, 11, { hand: [170, G - 2] })], scene: () => rect(12, G - 2, 36, 3, PC) },
    abMachine: { kf: [{ ...SEAT, hands: [[100, 80]], elbow: -1 }, { ...SEAT, t: 142, hands: [[126, 116]], elbow: -1 }],
      scene: () => S.seat(90, 156, 34) + rect(60, 40, 8, 148, EQ), prop: J => line([64, 52], J.arms[0].wr, 5, EQ) + line([J.arms[0].wr[0] - 5, J.arms[0].wr[1]], [J.arms[0].wr[0] + 5, J.arms[0].wr[1]], 4, PC) },
    copenhagen: { period: 3200, kf: [{ hip: [110, 156], t: 85, feet: [[40, 150], [43, 150]], foot: 0, hands: [[178, G - 2], [110, 148]], elbow: [1, 1] }, { hip: [110, 153], t: 84, feet: [[40, 150], [43, 150]], foot: 0, hands: [[178, G - 2], [110, 145]], elbow: [1, 1] }], scene: () => S.box(20, 58, 154) },
    bearHold: { period: 3000, kf: [{ hip: [82, 138], t: 92, feet: [[52, G - 2], [55, G - 2]], knee: 1, foot: 100, hands: [[128, G - 1]] }, { hip: [82, 136], t: 92, feet: [[52, G - 2], [55, G - 2]], knee: 1, foot: 100, hands: [[128, G - 1]] }] },
    flutterKicks: { period: 900, kf: [{ ...LY, t: -96, feet: [[176, 160], [178, 176]], foot: 170, arms: [[86, 90]] }, { ...LY, t: -96, feet: [[178, 176], [176, 160]], foot: 170, arms: [[86, 90]] }] },
    seatedMarch: { period: 2400, kf: [{ ...SEAT, hands: [[96, 150]] }, { ...SEAT, feet: [[116, 146], [134, G - 2]], hands: [[96, 150]] }, { ...SEAT, hands: [[96, 150]] }, { ...SEAT, feet: [[130, G - 2], [120, 146]], hands: [[96, 150]] }], scene: seatBack },
    // ----- grip & carries -----
    deadHang: { period: 3200, kf: [hang({ feet: [[96, 184], [99, 186]], foot: 40 }), hang({ hip: [99, 118], feet: [[98, 184], [101, 186]], foot: 40 })], scene: () => bar(22) },
    farmerCarry: { cycle: ph => carry(ph, { hands: 'hang' }), period: 1300, prop: both(w => line([w[0] - 9, w[1]], [w[0] + 9, w[1]], 6, PC) + line([w[0] - 9, w[1] - 6], [w[0] - 9, w[1] + 6], 6, PC) + line([w[0] + 9, w[1] - 6], [w[0] + 9, w[1] + 6], 6, PC)) },
    suitcaseCarry: { cycle: ph => carry(ph, { arms: [[2, 2], [-40, -30]], t: 176 }), period: 1300, prop: J => Pr.dbSide(J.arms[0].wr) },
    platePinch: { focus: [100, 112, 1.35], period: 2400, kf: [{ ...STAND }, { ...STAND, sho: [97, 66] }], prop: J => line([J.arms[0].wr[0] - 2, J.arms[0].wr[1] - 2], [J.arms[0].wr[0] - 2, J.arms[0].wr[1] + 18], 6, PC) + line([J.arms[0].wr[0] + 5, J.arms[0].wr[1] - 2], [J.arms[0].wr[0] + 5, J.arms[0].wr[1] + 18], 6, PC) },
    wristCurl: { focus: [128, 140, 2.2], kf: [{ hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }, { hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }],
      scene: () => S.seat(80, 156, 34), prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), w = J.arms[0].wr, e = add(w, dir(20 + 140 * u, 9)); return line(w, e, 4, 'var(--stk-ink, #1c2030)') + Pr.dbEnd(e); } },
    reverseWristCurl: { focus: [128, 140, 2.2], kf: [{ hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }, { hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }],
      scene: () => S.seat(80, 156, 34), prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), w = J.arms[0].wr, e = add(w, dir(30 + 120 * u, 9)); return line(w, e, 4, 'var(--stk-ink, #1c2030)') + line([e[0] - 1, e[1] - 7], [e[0] + 1, e[1] + 7], 3, PC); } },
    overheadCarry: { cycle: ph => carry(ph, { arms: [[178, 178], [182, 182]] }), period: 1300, prop: J => Pr.dbSide(J.arms[0].wr) },
    frontRackCarry: { cycle: ph => carry(ph, { hands: [[108, 88], [111, 88]], elbow: -1 }), period: 1300, prop: J => `<circle cx="${(J.arms[0].wr[0] + 7).toFixed(1)}" cy="${(J.arms[0].wr[1] - 4).toFixed(1)}" r="8" fill="${PC}"/>` },
    bottomsUpCarry: { cycle: ph => carry(ph, { arms: [[90, 180], [4, 4]] }), period: 1300,
      prop: J => { const w = J.arms[0].wr; return `<path d="M${(w[0] - 5).toFixed(1)} ${(w[1] - 4).toFixed(1)} Q${w[0].toFixed(1)} ${(w[1] + 8).toFixed(1)} ${(w[0] + 5).toFixed(1)} ${(w[1] - 4).toFixed(1)}" fill="none" stroke="${PC}" stroke-width="3"/><circle cx="${w[0].toFixed(1)}" cy="${(w[1] - 13).toFixed(1)}" r="9" fill="${PC}"/>`; } },
    towelHang: { period: 3200, kf: [hang({ hands: [[100, 44], [103, 44]], hip: [98, 140], feet: [[78, 174], [81, 175]] }), hang({ hands: [[100, 44], [103, 44]], hip: [99, 140], feet: [[80, 174], [83, 175]] })],
      scene: () => bar(22), prop: J => line([98, 22], J.arms[0].wr, 4, PC) + line([106, 22], J.arms[0].wr, 4, PC) },
    // ----- cardio -----
    inclineWalk: { cycle: ph => ({ ...walkPose(ph), t: 170 }), period: 1200, scene: () => `<polygon points="40,${G} 162,${G - 14} 162,${G - 8} 40,${G + 5}" fill="${EQ}"/>` + line([156, G - 12], [168, 120], 4, EQ) },
    treadmillJog: { cycle: ph => runPose(ph, { A: 20, H: 16, lean: 174, arm: 30 }), period: 760, scene: 'belt' },
    treadmillRun: { cycle: ph => runPose(ph, { A: 26, H: 28, lean: 170, arm: 42 }), period: 640, scene: 'belt' },
    treadmillIntervals: { cycle: t => { const k = 0.5 + 0.5 * Math.sin(2 * Math.PI * t); return runPose((t * 5) % 1, { A: 18 + 14 * k, H: 14 + 22 * k, lean: 174 - 8 * k, arm: 28 + 22 * k }); }, period: 3800, scene: 'belt' },
    outdoorWalk: { cycle: ph => walkPose(ph), period: 1100, scene: () => tree(160) },
    outdoorRun: { cycle: ph => runPose(ph, { A: 26, H: 28, lean: 170, arm: 42 }), period: 640, scene: () => tree(160) },
    elliptical: { cycle: ph => { const a = 2 * Math.PI * ph, fp = i => [96 + 20 * Math.cos(a + i * Math.PI), 166 + 8 * Math.sin(a + i * Math.PI)];
        return { hip: [94, 102 + 2 * Math.sin(2 * a)], t: 176, feet: [fp(0), fp(1)], knee: 1, foot: 90, hands: [[128 + 12 * Math.cos(a + Math.PI), 92], [128 + 12 * Math.cos(a), 92]], elbow: -1 }; }, period: 1300,
      scene: () => `<ellipse cx="96" cy="170" rx="22" ry="9" fill="none" stroke="${EQ}" stroke-width="2" stroke-dasharray="3 3"/>` + line([150, 60], [150, G], 5, EQ) + line([70, G - 4], [150, G - 4], 5, EQ),
      prop: J => line(J.arms[0].wr, [140, 160], 4, EQ) + line(J.arms[1].wr, [140, 160], 4, EQ, 0.45) + rect(J.legs[0].ank[0] - 2, J.legs[0].ank[1] + 2, 22, 4, PC) },
    stairClimber: { cycle: ph => { const a = 2 * Math.PI * ph, fy = i => G - 26 - 22 * Math.max(0, Math.sin(a + i * Math.PI)), fx = i => 104 + 6 * Math.cos(a + i * Math.PI);
        return { hip: [96, HS - 26 - 4 * Math.abs(Math.sin(a))], t: 174, feet: [[fx(0), fy(0)], [fx(1), fy(1)]], knee: 1, foot: 90, hands: [[126, 104], [129, 104]], elbow: -1 }; }, period: 1300,
      scene: (J, t) => { const o = (t * 18) % 18; let s = ''; for (let i = -1; i < 5; i++) { const y = G - 24 + i * 18 + o; if (y < G) s += rect(84 + i * 0, y, 44, 6, EQ); } return s + line([132, 70], [132, G], 4, EQ) + line([132, 104], [120, 104], 4, EQ); } },
    stationaryBike: { cycle: ph => pedal(ph, [112, 168], 14, { hip: [86, 122], t: 166, hands: [[134, 104], [137, 104]], elbow: -1 }), period: 1000,
      scene: () => rect(76, 124, 20, 6, EQ) + line([86, 130], [100, 182], 4, EQ) + line([84, G], [148, G], 5, EQ) + line([140, 104], [136, G], 4, EQ) + `<circle cx="112" cy="168" r="10" fill="none" stroke="${EQ}" stroke-width="3"/>` },
    spinBike: { cycle: ph => pedal(ph, [112, 168], 14, { hip: [88, 120], t: 140, hands: [[142, 116], [145, 116]], elbow: -1 }), period: 700,
      scene: () => rect(78, 122, 20, 6, EQ) + line([88, 128], [100, 182], 4, EQ) + line([84, G], [150, G], 5, EQ) + line([146, 116], [140, G], 4, EQ) + `<circle cx="112" cy="168" r="10" fill="none" stroke="${EQ}" stroke-width="3"/>` },
    recumbentBike: { cycle: ph => pedal(ph, [146, 152], 12, { hip: [74, 152], t: 196, hands: [[84, 158], [87, 158]], elbow: -1 }), period: 1000,
      scene: () => S.seat(76, 158, 34) + S.pad([62, 158], [50, 110]) + line([76, 165], [146, 160], 4, EQ) + `<circle cx="146" cy="152" r="9" fill="none" stroke="${EQ}" stroke-width="3"/>` },
    airBike: { cycle: ph => { const a = 2 * Math.PI * ph; return pedal(ph, [112, 168], 14, { hip: [86, 122], t: 168, hands: [[128 + 12 * Math.cos(a), 100], [128 - 12 * Math.cos(a), 100]], elbow: -1 }); }, period: 900,
      scene: () => rect(76, 124, 20, 6, EQ) + line([86, 130], [100, 182], 4, EQ) + line([84, G], [156, G], 5, EQ) + `<circle cx="150" cy="160" r="20" fill="none" stroke="${EQ}" stroke-width="3"/>` + line([150, 160], [128, 100], 3, EQ) },
    airBikeIntervals: { cycle: t => { const ph = (t * 6) % 1, a = 2 * Math.PI * ph, k = t < 0.5 ? 1 : 0.4; return pedal(ph, [112, 168], 14, { hip: [86, 122], t: 168 - 10 * k, hands: [[128 + 14 * k * Math.cos(a), 100], [128 - 14 * k * Math.cos(a), 100]], elbow: -1 }); }, period: 4200,
      scene: () => rect(76, 124, 20, 6, EQ) + line([86, 130], [100, 182], 4, EQ) + line([84, G], [156, G], 5, EQ) + `<circle cx="150" cy="160" r="20" fill="none" stroke="${EQ}" stroke-width="3"/>` + line([150, 160], [128, 100], 3, EQ) },
    rowingMachine: { period: 2000, kf: [{ hip: [90, 168], t: 152, feet: [[132, 176], [135, 176]], knee: 1, foot: 150, hands: [[146, 150]], elbow: -1 }, { hip: [62, 168], t: 200, feet: [[132, 176], [135, 176]], knee: 1, foot: 150, hands: [[86, 142]], elbow: -1 }],
      prop: J => line(J.arms[0].wr, [160, 168], 1.5, PC) + line([J.arms[0].wr[0], J.arms[0].wr[1] - 5], [J.arms[0].wr[0], J.arms[0].wr[1] + 5], 4, PC), scene: J => rect(J.hip[0] - 12, 172, 24, 5, EQ) + line([30, 180], [170, 180], 4, EQ) + rect(160, 150, 14, 34, EQ) },
    skiErg: { period: 1700, kf: [{ ...STAND, arms: [[168, 172], [164, 168]] }, { hip: [86, HS + 10], t: 128, feet: F, arms: [[20, 24], [16, 20]] }], prop: J => Pr.cable(J.arms[0].wr, [146, 22]) + Pr.cable(J.arms[1].wr, [148, 22]).replace(/<line /, '<line opacity="0.5" '), scene: () => S.tower(150) },
    verticalClimber: { cycle: ph => { const a = Math.sin(2 * Math.PI * ph); return { hip: [112, 120 - 4 * a], t: 184, feet: [[124, 168 - 16 * a], [124, 168 + 16 * a - 12]], knee: 1, foot: 90, hands: [[132, 56 + 18 * a], [132, 56 - 18 * a + 6]], elbow: 1 }; }, period: 1300,
      scene: () => line([140, 20], [150, G], 5, EQ), prop: J => line([J.arms[0].wr[0], J.arms[0].wr[1]], [142, J.arms[0].wr[1]], 4, PC) + line([J.legs[0].ank[0] - 4, J.legs[0].ank[1] + 3], [146, J.legs[0].ank[1] + 3], 4, PC) },
    outdoorCycling: { cycle: ph => pedal(ph, [104, 168], 12, { hip: [80, 120], t: 142, hands: [[138, 118], [141, 118]], elbow: -1 }), period: 800,
      scene: () => bike(56, 148, 170) + line([80, 126], [104, 168], 3, EQ) + line([104, 168], [148, 170], 3, EQ) + line([138, 118], [148, 170], 3, EQ) + line([80, 126], [56, 170], 3, EQ), noFloor: false },
    swimming: { cycle: ph => { const a = 360 * ph; return { hip: [74, 112], t: 94, feet: [[6, 108 + 10 * Math.sin(2 * Math.PI * ph * 3)], [8, 116 - 10 * Math.sin(2 * Math.PI * ph * 3)]], foot: 0, headTilt: 20, arms: [[90 + a, 92 + a], [270 + a, 272 + a]] }; }, period: 2000,
      scene: () => rect(0, 114, 200, 86, PC).replace('<rect ', '<rect opacity="0.12" ') + `<path d="M0 114 Q25 108 50 114 T100 114 T150 114 T200 114" fill="none" stroke="${PC}" stroke-width="2" opacity="0.6"/>`, noFloor: true, zoom: 1 },
    hiking: { cycle: ph => { const w = walkPose(ph); return { ...w, t: 166, feet: w.feet.map(([x, y]) => [x, y - 6 - (x - 98) * 0.3]), hip: [w.hip[0], w.hip[1] - 6] }; }, period: 1400,
      scene: () => line([20, G + 18], [180, G - 30], 3, EQ), prop: J => `<rect x="${(J.sho[0] - 17).toFixed(1)}" y="${(J.sho[1] + 2).toFixed(1)}" width="11" height="22" rx="4" fill="${PC}"/>`, noFloor: true, zoom: 1 },
    jumpRope: { view: 'front', cycle: ph => { const h = 7 * Math.max(0, -Math.cos(2 * Math.PI * ph)); return { ...FS, hip: [100, HS - 2 - h], feet: [[93, G - 2 - h], [107, G - 2 - h]], hands: [[72, 126 - h], [128, 126 - h]], elbow: [1, -1] }; }, period: 700,
      prop: (J, t) => { const a = 2 * Math.PI * t, w = J.arms[0].wr, v = J.arms[1].wr, cy = 94 - 148 * Math.cos(a); return `<path d="M${w[0].toFixed(1)} ${w[1].toFixed(1)} Q100 ${cy.toFixed(1)} ${v[0].toFixed(1)} ${v[1].toFixed(1)}" fill="none" stroke="${PC}" stroke-width="2"${Math.sin(a) > 0 ? ' opacity="0.45"' : ''}/>`; } },
    jumpingJacks: { view: 'front', period: 1000, kf: [{ ...FS, arms: [[-6, -4], [6, 4]] }, { ...FS, hip: [100, HS - 6], feet: [[70, G - 2], [130, G - 2]], arms: [[-150, -165], [150, 165]] }] },
    highKnees: { period: 700, kf: [{ ...STAND, feet: [[100, G - 2], [128, 118]], knee: [1, 1], foot: 60, arms: [[-36, 54], [36, 126]] }, { ...STAND, feet: [[128, 118], [100, G - 2]], knee: [1, 1], foot: 60, arms: [[36, 126], [-36, 54]] }] },
    buttKicks: { period: 700, kf: [{ ...STAND, feet: [[100, G - 2], [86, 114]], knee: [1, 1], foot: [90, 190], arms: [[-24, 70], [24, 110]] }, { ...STAND, feet: [[86, 114], [100, G - 2]], knee: [1, 1], foot: [190, 90], arms: [[24, 110], [-24, 70]] }] },
    skaters: { view: 'front', period: 1400, kf: [{ ...FS, hip: [72, 128], t: 168, feet: [[70, G - 2], [96, 176]], knee: [-1, -1], arms: [[40, 60], [40, 20]] }, { ...FS, hip: [128, 128], t: 192, feet: [[104, 176], [130, G - 2]], knee: [1, 1], arms: [[-40, -20], [-40, -60]] }] },
    shadowBoxing: { period: 1600, kf: [box0(), box0({ hands: [[152, 70], [118, 72]] }), box0(), box0({ hands: [[116, 76], [150, 70]] })] },
    heavyBag: { period: 1600, kf: [box0({ hip: [80, HS + 4] }), box0({ hip: [80, HS + 4], hands: [[134, 70], [102, 72]] }), box0({ hip: [80, HS + 4] }), box0({ hip: [80, HS + 4], hands: [[100, 76], [134, 72]] })],
      scene: (J, t) => { const sw = 3 * Math.max(0, Math.sin(4 * Math.PI * t)); return line([146, 0], [146 + sw, 40], 2, EQ) + rect(134 + sw * 1.5, 40, 24, 80, EQ); } },
    cardioStepUps: { period: 1400, kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]], arms: [[-24, 66], [24, 114]] }, { hip: [106, HS - 4], t: 172, feet: [[120, G - 30], [104, G - 2]], arms: [[24, 114], [-24, 66]] }, { hip: [118, HS - 28], t: 180, feet: [[120, G - 30], [124, G - 30]], arms: [[-24, 66], [24, 114]] }, { hip: [106, HS - 4], t: 176, feet: [[120, G - 30], [104, G - 2]], arms: [[24, 114], [-24, 66]] }],
      scene: () => S.box(108, 160, G - 28) },
    danceCardio: { view: 'front', period: 2400, kf: [{ ...FS, hip: [92, HS], feet: [[76, G - 2], [108, G - 2]], arms: [[-120, -160], [30, 120]] }, { ...FS, hip: [100, HS + 6], feet: [[84, G - 2], [116, G - 2]], arms: [[-40, -100], [40, 100]] },
                                                   { ...FS, hip: [108, HS], feet: [[92, G - 2], [124, G - 2]], arms: [[-30, -120], [120, 160]] }, { ...FS, hip: [100, HS + 6], feet: [[84, G - 2], [116, G - 2]], arms: [[-150, -170], [150, 170]] }] },
    sledDrag: { cycle: ph => { const w = walkPose(1 - ph); return { hip: [80, w.hip[1]], t: 196, feet: w.feet.map(([x, y]) => [x - 12, y]), hands: [[112, 120], [115, 120]], elbow: -1 }; }, period: 1500,
      prop: J => line(J.arms[0].wr, [150, G - 12], 2, PC) + rect(146, G - 22, 40, 20, PC) },
    sprints: { cycle: ph => runPose(ph, { A: 32, H: 38, lean: 164, arm: 54 }), period: 520, scene: () => line([20, G - 30], [26, G - 30], 2, EQ) + line([170, G - 30], [176, G - 30], 2, EQ) },
    hillSprints: { cycle: ph => { const r = runPose(ph, { A: 28, H: 34, lean: 160, arm: 52, slope: 0.3 }); return { ...r, hip: [r.hip[0], r.hip[1] - 6], feet: r.feet.map(([x, y]) => [x, y - 6]) }; }, period: 560, scene: () => line([20, G + 18], [180, G - 30], 3, EQ), noFloor: true, zoom: 1 },
    shuttleRuns: { cycle: t => { if (t < 0.7) return runPose((t / 0.7 * 3) % 1, { A: 28, H: 30, lean: 166, arm: 46 }); const w = Math.sin(Math.PI * (t - 0.7) / 0.3);
        return mix(runPose(0, { A: 28, H: 30, lean: 166, arm: 46 }), { hip: [86, 150], t: 120, feet: [[118, G - 2], [70, G - 3]], knee: 1, foot: 90, arms: [[10, 0], [-20, -10]] }, w); }, period: 2600, scene: () => line([150, G - 2], [150, G - 12], 3, PC) },
    stairSprints: { cycle: ph => runPose(ph, { A: 22, H: 30, lean: 160, arm: 50, slope: 0.5 }), period: 600, noFloor: true, zoom: 1,
      scene: () => Array.from({ length: 11 }, (_, i) => { const x = 18 + i * 16, y = 186 - 0.5 * (x + 8 - 98) + 3; return y < 196 ? rect(x, y, 16, 200 - y, EQ) : ''; }).join('') },
    // ----- plyometrics -----
    squatJump: { period: 1500, kf: [{ ...SQ, arms: [[-40, -30], [-34, -24]] }, { ...STAND, arms: [[150, 160], [144, 154]] }, AIR({ arms: [[166, 170], [160, 164]] })] },
    broadJump: { period: 2200, kf: [{ ...SQ, hip: [50, 150], feet: [[72, G - 2], [76, G - 2]], arms: [[-50, -40], [-44, -34]] }, AIR({ hip: [92, 104], t: 164, feet: [[120, 150], [123, 150]], foot: 80, arms: [[110, 110], [104, 104]] }), { ...SQ, hip: [118, 150], feet: [[140, G - 2], [144, G - 2]], arms: [[80, 80], [74, 74]] },
        { ...SQ, hip: [118, 150], feet: [[140, G - 2], [144, G - 2]], arms: [[80, 80], [74, 74]] }, { ...SQ, hip: [50, 150], feet: [[72, G - 2], [76, G - 2]], arms: [[-50, -40], [-44, -34]], cut: true }],
      scene: () => line([74, G - 1], [74, G - 6], 2, PC) + line([142, G - 1], [142, G - 6], 2, PC) },
    splitJump: { period: 1600, kf: [{ hip: [92, 148], t: 176, feet: [[124, G - 2], [62, G - 3]], foot: [90, 160], arms: [[-30, 60], [30, 120]] }, AIR({ hip: [94, 104], feet: [[104, 166], [88, 168]], arms: [[0, 60], [0, 60]] }),
                                    { hip: [92, 148], t: 176, feet: [[62, G - 3], [124, G - 2]], foot: [160, 90], arms: [[30, 120], [-30, 60]] }, AIR({ hip: [94, 104], feet: [[88, 168], [104, 166]], arms: [[0, 60], [0, 60]] })] },
    lateralBound: { view: 'front', period: 1600, kf: [{ ...FS, hip: [68, 130], t: 170, feet: [[64, G - 2], [92, 170]], knee: [-1, 1], arms: [[40, 60], [40, 20]] }, { ...FS, hip: [100, 96], feet: [[86, 160], [114, 160]], knee: [-1, 1], arms: [[-100, -120], [100, 120]] },
                                                 { ...FS, hip: [132, 130], t: 190, feet: [[108, 170], [136, G - 2]], knee: [-1, 1], arms: [[-40, -20], [-40, -60]] }, { ...FS, hip: [100, 96], feet: [[86, 160], [114, 160]], knee: [-1, 1], arms: [[-100, -120], [100, 120]] }] },
    tuckJump: { period: 1400, kf: [SQ, AIR({ hip: [97, 96], feet: [[106, 128], [109, 130]], foot: 60, arms: [[20, 30], [14, 24]] })] },
    depthJump: { period: 2600, kf: [{ ...STAND, hip: [58, HS - 34], feet: [[60, G - 36], [64, G - 36]] }, { ...SQ, hip: [92, 150], feet: [[112, G - 2], [116, G - 2]], arms: [[-50, -40]] }, AIR({ hip: [112, 100], feet: [[114, 168], [118, 168]], arms: [[140, 150]] }), { ...SQ, hip: [92, 150], feet: [[112, G - 2], [116, G - 2]], arms: [[60, 80]] },
        { ...STAND, hip: [58, HS - 34], feet: [[60, G - 36], [64, G - 36]], cut: true }], scene: () => S.box(36, 80, G - 34) },
    pogoHops: { period: 560, kf: [{ ...STAND, foot: 70, arms: [[-10, 40], [-4, 46]] }, { ...STAND, hip: [97, HS - 18], feet: [[100, G - 20], [104, G - 20]], foot: 50, arms: [[-10, 40], [-4, 46]] }] },
    medBallPass: { period: 2000, kf: [{ hip: [86, HS + 2], t: 176, feet: [[102, G - 2], [72, G - 2]], hands: [[104, 86], [107, 86]], elbow: -1 }, { hip: [90, HS + 2], t: 170, feet: [[102, G - 2], [72, G - 2]], hands: [[138, 82], [141, 82]], elbow: -1 }],
      prop: (J, t) => { const w = J.arms[0].wr, k = t > 0.3 && t < 0.7 ? Math.sin(Math.PI * (t - 0.3) / 0.4) : 0; return `<circle cx="${(w[0] + 8 + (164 - w[0] - 8) * k).toFixed(1)}" cy="${(w[1] - 4 * k).toFixed(1)}" r="9" fill="${PC}"/>`; }, scene: () => S.wall(176) },
    medBallRotate: { view: 'front', period: 2000, kf: [{ ...FS, t: 186, hip: [100, 120], feet: [[78, G - 2], [122, G - 2]], hands: [[124, 136], [132, 136]], elbow: [1, 1] }, { ...FS, t: 172, hip: [100, 118], feet: [[78, G - 2], [122, G - 2]], hands: [[62, 96], [70, 96]], elbow: [-1, -1] }],
      prop: (J, t) => { const m = lerpP(J.arms[0].wr, J.arms[1].wr, 0.5), k = t > 0.3 && t < 0.7 ? Math.sin(Math.PI * (t - 0.3) / 0.4) : 0; return `<circle cx="${(m[0] + (26 - m[0]) * k).toFixed(1)}" cy="${(m[1] - 10 * k).toFixed(1)}" r="9" fill="${PC}"/>`; }, scene: () => S.wall(8) },
    medBallOverhead: { period: 2000, kf: [{ ...STAND, feet: [[108, G - 2], [80, G - 2]], arms: [[200, 220]] }, { hip: [96, HS + 4], t: 166, feet: [[108, G - 2], [80, G - 2]], arms: [[110, 104]] }],
      prop: (J, t) => { const w = J.arms[0].wr; if (t < 0.4) return `<circle cx="${w[0].toFixed(1)}" cy="${(w[1] - 6).toFixed(1)}" r="9" fill="${PC}"/>`; const k = Math.min(1, (t - 0.4) / 0.35), x = w[0] + (176 - w[0]) * k, y = (w[1] - 6) + (G - 9 - (w[1] - 6)) * k * k - 30 * Math.sin(Math.PI * k);
        return t > 0.85 ? '' : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="${PC}"/>`; } },
    // ----- conditioning -----
    battleRopes: { period: 700, kf: [{ hip: [84, HS + 12], t: 166, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[118, 110], [121, 140]], elbow: -1 }, { hip: [84, HS + 12], t: 166, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[118, 140], [121, 110]], elbow: -1 }],
      prop: (J, t) => [0, 1].map(k => { const w = J.arms[k].wr, ph = 2 * Math.PI * t + k * Math.PI; let d = `M${w[0].toFixed(1)} ${w[1].toFixed(1)}`; for (let i = 1; i <= 8; i++) { const x = w[0] + (176 - w[0]) * i / 8, y = w[1] + (G - 6 - w[1]) * i / 8 + 10 * Math.sin(ph * 2 - i) * (1 - i / 9); d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; } return `<path d="${d}" fill="none" stroke="${PC}" stroke-width="3"${k ? ' opacity="0.45"' : ''}/>`; }).join(''),
      scene: () => rect(172, G - 10, 8, 10, EQ) },
    ballSlams: { period: 1500, kf: [{ ...STAND, arms: [[176, 180]] }, { hip: [80, HS + 22], t: 120, feet: F, knee: 1, arms: [[40, 30]] }],
      prop: (J, t) => { const w = J.arms[0].wr; let x = w[0], y = w[1] - 6; if (t > 0.3 && t < 0.7) { const k = Math.min(1, (t - 0.3) / 0.12); x = w[0] + 6 * k; y = y + (G - 9 - y) * k; } return `<circle cx="${x.toFixed(1)}" cy="${Math.min(G - 9, y).toFixed(1)}" r="9" fill="${PC}"/>`; } },
    burpees: { period: 3000, kf: [{ ...STAND }, { hip: [82, 152], t: 140, feet: F, knee: 1, hands: [[120, G - 1]] }, plank([46, G - 4], 22, [120, G - 1]), plank([46, G - 4], 7, [120, G - 1]), plank([46, G - 4], 22, [120, G - 1]), { hip: [82, 152], t: 140, feet: F, knee: 1, hands: [[120, G - 1]] }, AIR({ arms: [[166, 170], [160, 164]] })] },
    boxJump: { period: 2600, kf: [{ ...STAND, hip: [70, HS], feet: [[72, G - 2], [76, G - 2]] }, { ...SQ, hip: [56, 150], feet: [[76, G - 2], [80, G - 2]], arms: [[-50, -40]] }, AIR({ hip: [96, 96], feet: [[110, 150], [113, 150]], foot: 80, arms: [[150, 160]] }), { ...SQ, hip: [118, 130], t: 160, feet: [[134, G - 38], [138, G - 38]], arms: [[80, 80]] },
        { ...STAND, hip: [130, HS - 36], feet: [[134, G - 38], [138, G - 38]] }, { ...STAND, hip: [70, HS], feet: [[72, G - 2], [76, G - 2]], cut: true }], scene: () => S.box(110, 170, G - 36) },
    sledPush: { cycle: ph => { const r = runPose(ph, { A: 22, H: 14, lean: 128, arm: 0, bob: 2, drop: 14 }); return { ...r, arms: undefined, hands: [[140, 112], [143, 112]], elbow: -1 }; }, period: 1100,
      scene: () => line([142, 108], [150, 108], 4, EQ) + line([146, 108], [150, G - 14], 4, EQ) + rect(144, G - 16, 34, 16, EQ) },
    kbThruster: { period: 1700, kf: [{ hip: [80, 150], t: 162, feet: F, hands: [[106, 102], [109, 102]], elbow: -1 }, { ...STAND, hands: [[98, 24], [101, 24]] }], prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    mountainClimbers: { period: 800, kf: [{ ...plank([44, G - 4], 23, [148, G - 1]), feet: [[44, G - 4], [116, 172]], knee: [1, 1] }, { ...plank([44, G - 4], 23, [148, G - 1]), feet: [[116, 172], [47, G - 4]], knee: [1, 1] }] },
    bearCrawl: { cycle: ph => { const s1 = Math.sin(2 * Math.PI * ph), s2 = -s1; return { hip: [82, 138], t: 92, feet: [[54 + 10 * s1, G - 2 - 6 * Math.max(0, Math.cos(2 * Math.PI * ph))], [54 + 10 * s2, G - 2 - 6 * Math.max(0, -Math.cos(2 * Math.PI * ph))]], knee: 1, foot: 100,
        hands: [[128 + 10 * s2, G - 1 - 5 * Math.max(0, -Math.cos(2 * Math.PI * ph))], [128 + 10 * s1, G - 1 - 5 * Math.max(0, Math.cos(2 * Math.PI * ph))]] }; }, period: 1200 },
    bikeSprint: { cycle: ph => pedal(ph, [112, 168], 14, { hip: [96, 108], t: 140, hands: [[142, 116], [145, 116]], elbow: -1 }), period: 520,
      scene: () => rect(78, 122, 20, 6, EQ) + line([88, 128], [100, 182], 4, EQ) + line([84, G], [150, G], 5, EQ) + line([146, 116], [140, G], 4, EQ) + `<circle cx="112" cy="168" r="10" fill="none" stroke="${EQ}" stroke-width="3"/>` },
    wallBall: { period: 1800, kf: [{ hip: [80, 150], t: 162, feet: F, hands: [[108, 96], [111, 96]], elbow: -1 }, { ...STAND, arms: [[160, 164]] }],
      prop: (J, t) => { const w = J.arms[0].wr, go = t > 0.35 && t < 0.65 ? Math.sin(Math.PI * (t - 0.35) / 0.3) : 0; return `<circle cx="${(w[0] + 4 + (146 - w[0] - 4) * go).toFixed(1)}" cy="${(w[1] - 4 + (30 - w[1] + 4) * go).toFixed(1)}" r="9" fill="${PC}"/>`; },
      scene: () => S.wall(160) + `<circle cx="150" cy="30" r="12" fill="none" stroke="${PC}" stroke-width="3"/>` },
    kbClean: { period: 1700, kf: [{ hip: [82, HS + 8], t: 118, feet: [[98, G - 2], [104, G - 2]], arms: [[-18, -20]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[30, 40]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], hands: [[106, 80]], elbow: -1 }],
      prop: J => `<circle cx="${(J.arms[0].wr[0] + 6).toFixed(1)}" cy="${(J.arms[0].wr[1] + 4).toFixed(1)}" r="8" fill="${PC}"/>` },
    kbSnatch: { period: 1700, kf: [{ hip: [82, HS + 8], t: 118, feet: [[98, G - 2], [104, G - 2]], arms: [[-18, -20]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[100, 150]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[178, 178]] }], prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    turkishGetUp: { period: 7000, kf: [
        tgu({ ...LY, t: 270, hip: [104, G - 6], feet: [[140, G - 2], [176, G - 4]], knee: [1, 1] }, [100, G - 2]),
        tgu({ hip: [100, G - 6], t: 220, feet: [[140, G - 2], [172, G - 4]], knee: [1, 1] }, [78, G - 2]),
        tgu({ hip: [98, 150], t: 200, feet: [[140, G - 2], [154, G - 3]], knee: [1, 1] }, [76, G - 2]),
        tgu({ hip: [104, 146], t: 182, feet: [[138, G - 2], [76, G - 3]], knee: [1, 1], foot: [90, 160] }),
        tgu({ ...STAND }),
        tgu({ hip: [104, 146], t: 182, feet: [[138, G - 2], [76, G - 3]], knee: [1, 1], foot: [90, 160] }),
        tgu({ hip: [98, 150], t: 200, feet: [[140, G - 2], [154, G - 3]], knee: [1, 1] }, [76, G - 2]),
        tgu({ hip: [100, G - 6], t: 220, feet: [[140, G - 2], [172, G - 4]], knee: [1, 1] }, [78, G - 2])],
      prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    devilPress: { period: 3600, kf: [{ ...STAND, arms: [[178, 178], [182, 182]] }, { hip: [82, 140], t: 118, feet: F, hands: [[118, G - 8], [121, G - 8]] }, { ...plank([46, G - 4], 22, [124, G - 8]), hands: [[124, G - 8], [127, G - 8]] }, { ...plank([46, G - 4], 8, [124, G - 8]), hands: [[124, G - 8], [127, G - 8]] }, { ...plank([46, G - 4], 22, [124, G - 8]), hands: [[124, G - 8], [127, G - 8]] }, { hip: [82, 140], t: 118, feet: F, hands: [[118, G - 8], [121, G - 8]] }],
      prop: both(Pr.dbSide) },
    sledPull: { period: 1400, kf: [{ hip: [84, HS + 8], t: 196, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[146, 104], [108, 122]], elbow: -1 }, { hip: [84, HS + 8], t: 196, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[108, 122], [146, 104]], elbow: -1 }],
      prop: J => { const fr = J.arms[0].wr[0] > J.arms[1].wr[0] ? J.arms[0].wr : J.arms[1].wr; return line(fr, [170, G - 10], 2.5, PC) + rect(166, G - 18, 26, 16, PC); } },
    tireFlip: { period: 2600, kf: [{ hip: [66, 152], t: 128, feet: [[86, G - 2], [90, G - 2]], knee: 1, hands: [[106, G - 10]] }, { hip: [82, 132], t: 152, feet: [[98, G - 2], [102, G - 2]], knee: 1, hands: [[120, 134]], elbow: -1 }, { hip: [102, HS], t: 172, feet: [[120, G - 2], [96, G - 2]], hands: [[146, 78]], elbow: -1 }],
      prop: J => { const w = J.arms[0].wr, piv = [176, G - 2], ang = Math.atan2(piv[1] - w[1], piv[0] - w[0]) * 180 / Math.PI, c = lerpP(w, piv, 0.5); return tireRect(c, -ang); } },
    burpeeBroadJump: { period: 3400, kf: [{ ...STAND, hip: [50, HS], feet: [[54, G - 2], [58, G - 2]] }, { hip: [44, 152], t: 140, feet: [[60, G - 2], [64, G - 2]], knee: 1, hands: [[82, G - 1]] }, plank([10, G - 4], 22, [84, G - 1]), { hip: [44, 152], t: 140, feet: [[60, G - 2], [64, G - 2]], knee: 1, hands: [[82, G - 1]] },
        AIR({ hip: [96, 104], t: 164, feet: [[120, 150], [123, 150]], foot: 80, arms: [[110, 110]] }), { ...SQ, hip: [122, 150], feet: [[144, G - 2], [148, G - 2]], arms: [[80, 80]] }, { ...SQ, hip: [122, 150], feet: [[144, G - 2], [148, G - 2]], arms: [[80, 80]] }, { ...STAND, hip: [50, HS], feet: [[54, G - 2], [58, G - 2]], cut: true }] },
    // ----- mobility & balance -----
    catCow: { period: 3400, kf: [{ ...quad(), hip: [80, 134], headTilt: -55 }, { ...quad(), hip: [80, 142], headTilt: 60 }],
      prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), m = lerpP(J.hip, J.sho, 0.5); return `<path d="M${J.hip[0].toFixed(1)} ${J.hip[1].toFixed(1)} Q${m[0].toFixed(1)} ${(m[1] + 22 - 46 * u).toFixed(1)} ${J.sho[0].toFixed(1)} ${J.sho[1].toFixed(1)}" fill="none" stroke="var(--stk-ink, #1c2030)" stroke-width="6" stroke-linecap="round"/>`; } },
    worldsGreatest: { period: 4200, kf: [{ hip: [88, 150], t: 116, feet: [[128, G - 2], [36, G - 3]], foot: [90, 160], knee: [1, 1], hands: [[122, G - 1], [126, G - 1]] }, { hip: [88, 152], t: 112, feet: [[128, G - 2], [36, G - 3]], foot: [90, 160], knee: [1, 1], hands: [[122, G - 1], [118, 172]], elbow: [-1, 1] }, { hip: [88, 150], t: 124, feet: [[128, G - 2], [36, G - 3]], foot: [90, 160], knee: [1, 1], hands: [[122, G - 1], [134, 74]], elbow: [-1, 1] }] },
    hip9090: { period: 3000, box: [54, 146, 104], draw: u => { const c = 'var(--stk-ink, #1c2030)', hl = [92, 176], hr = [108, 176], neck = [100, 130];
      const kl = lerpP([60, 182], [82, 164], u), kr = lerpP([96, 168], [140, 182], u), al = lerpP([78, 186], [62, 184], u), ar = lerpP([70, 186], [122, 186], u);
      return line(hl, hr, 5, c) + line([86, 130], [114, 130], 5, c) + line([100, 176], neck, 6, c) + `<circle cx="100" cy="115" r="8" fill="${c}"/>` + line([86, 130], [74, 176], 4.5, c) + line([114, 130], [126, 176], 4.5, c)
        + line(hl, kl, 5, c) + line(kl, al, 5, c) + line(hr, kr, 5, c) + line(kr, ar, 5, c); } },
    openBook: { box: [36, 150, 112], draw: u => { const c = 'var(--stk-ink, #1c2030)', y = 176, sh = [70, y], hp = [118, y], th = Math.PI * u;
      const arm = [sh[0] + 4, sh[1] - 46 * Math.cos(th) * -1], kn = [140, y - 2], an = [118, y + 6];
      return line(hp, kn, 5, c) + line(kn, an, 5, c) + line(hp, sh, 6, c) + `<circle cx="52" cy="${y - 2}" r="8" fill="${c}"/>` + line(sh, [sh[0] + 36, y + 2], 4.5, c, 0.4) + line(sh, [sh[0] + 46 * Math.cos(th), y - 46 * Math.sin(th)], 4.5, c); } },
    shoulderDislocate: { view: 'front', period: 3000, kf: [{ ...FS, arms: [[-30, -30], [30, 30]] }, { ...FS, arms: [[-160, -165], [160, 165]] }], prop: J => line(J.arms[0].wr, J.arms[1].wr, 2.5, PC) },
    ankleRocks: { period: 2200, kf: [{ hip: [88, 148], t: 178, feet: [[118, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[112, 150]] }, { hip: [98, 146], t: 174, feet: [[118, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[124, 148]] }] },
    hipFlexorStretch: { period: 3400, kf: [{ hip: [86, 148], t: 180, feet: [[126, G - 2], [50, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[94, 146], [97, 146]], elbow: 1 }, { hip: [100, 152], t: 184, feet: [[126, G - 2], [50, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[108, 150], [111, 150]], elbow: 1 }] },
    couchStretch: { period: 3400, kf: [{ hip: [72, 148], t: 176, feet: [[118, G - 2], [36, 142]], knee: [1, 1], foot: [90, 180], hands: [[110, 150]] }, { hip: [76, 148], t: 182, feet: [[118, G - 2], [36, 142]], knee: [1, 1], foot: [90, 180], hands: [[112, 150]] }], scene: () => S.wall(24) },
    pigeon: { period: 3600, kf: [{ hip: [82, 170], t: 178, feet: [[100, G - 3], [14, G - 4]], knee: [1, 1], foot: [90, 0], hands: [[104, G - 1]] }, { hip: [82, 170], t: 104, feet: [[100, G - 3], [14, G - 4]], knee: [1, 1], foot: [90, 0], arms: [[100, 96]] }] },
    hamstringStretch: { period: 3400, kf: [{ ...STAND, feet: [[96, G - 2], [140, 168]], foot: [90, 160], hands: [[124, 150]] }, { hip: [88, HS + 2], t: 112, feet: [[96, G - 2], [140, 168]], foot: [90, 160], hands: [[140, 160]] }], scene: () => S.box(128, 160, 172) },
    doorwayChest: { period: 3400, kf: [{ hip: [96, HS], t: 176, feet: [[110, G - 2], [80, G - 2]], arms: [[-90, 180], [4, 4]] }, { hip: [106, HS], t: 168, feet: [[114, G - 2], [80, G - 2]], arms: [[-98, 180], [4, 4]] }],
      scene: () => rect(76, 14, 8, 174, EQ) + rect(76, 14, 70, 6, EQ) + rect(140, 14, 6, 174, EQ).replace('<rect ', '<rect opacity="0.4" ') },
    childsPose: { period: 3600, kf: [{ hip: [62, 172], t: 100, feet: [[58, G - 2], [61, G - 2]], knee: 1, foot: 170, arms: [[96, 92]] }, { hip: [62, 171], t: 99, feet: [[58, G - 2], [61, G - 2]], knee: 1, foot: 170, arms: [[98, 94]] }] },
    deepSquatHold: { period: 3200, kf: [{ hip: [86, 166], t: 166, feet: F, hands: [[112, 128], [115, 128]] }, { hip: [86, 165], t: 168, feet: F, hands: [[112, 127], [115, 127]] }] },
    foamRolling: { period: 2600, kf: [{ hip: [92, 160], sho: [50, 166], feet: [[132, G - 2], [135, G - 2]], knee: 1, hands: 'head' }, { hip: [106, 164], sho: [66, 164], feet: [[132, G - 2], [135, G - 2]], knee: 1, hands: 'head' }],
      prop: () => `<circle cx="80" cy="${G - 10}" r="10" fill="none" stroke="${PC}" stroke-width="4"/>` },
    singleLegBalance: { period: 3200, kf: [{ ...STAND, feet: [[100, G - 2], [118, 148]], knee: [1, 1], foot: [90, 60], arms: [[40, 50], [-40, -30]] }, { ...STAND, hip: [99, HS], t: 178, feet: [[100, G - 2], [118, 146]], knee: [1, 1], foot: [90, 60], arms: [[46, 56], [-34, -24]] }] },
    tandemWalk: { cycle: ph => { const a = 2 * Math.PI * ph, f = i => [98 + 8 * Math.cos(a + i * Math.PI), G - 2 - Math.max(0, -5 * Math.sin(a + i * Math.PI))]; return { hip: [98, HS + 1], t: 178, feet: [f(0), f(1)], arms: [[60, 70], [-60, -50]] }; }, period: 1800 },
    standingAbduction: { view: 'front', period: 2000, kf: [{ ...FS, hands: [[56, 120], [118, 120]], elbow: [1, 1] }, { ...FS, feet: [[91, G - 2], [140, 162]], hands: [[56, 120], [118, 120]], elbow: [1, 1] }],
      scene: () => line([46, 120], [62, 120], 5, EQ) + line([50, 120], [50, G], 4, EQ) },
    standingExtension: { period: 2000, kf: [{ hip: [96, HS], t: 172, feet: [[100, G - 2], [104, G - 2]], hands: [[140, 122]] }, { hip: [96, HS], t: 166, feet: [[48, 158], [104, G - 2]], foot: [20, 90], hands: [[140, 122]] }],
      scene: () => line([134, 122], [150, 122], 5, EQ) + line([146, 122], [146, G], 4, EQ) },
  });

  // review fixes for the first twelve
  Object.assign(P, {
    row: { kf: [{ hip: [86, HS + 8], t: 110, feet: F, arms: [[0, 0]] }, { hip: [86, HS + 8], t: 110, feet: F, arms: [[-62, 0]] }], prop: 'bar' },
    pushup: { kf: [plank([40, G - 4], 23, [146, G - 1]), plank([40, G - 4], 8, [146, G - 1])] },
    hinge: { kf: [{ ...stand }, { hip: [80, HS + 4], t: 102, feet: F, hands: [[110, 160]] }], prop: 'bar' },
    press: { kf: [{ ...stand, hands: [[s0[0] + 12, s0[1] - 2]], elbow: -1 }, { ...stand, hands: [[s0[0] + 1, s0[1] - 49]], elbow: -1 }], prop: 'bar' },
  });

  // ----- 50 more (most used gym exercises) -----
  Object.assign(P, {
    inclineSmith: { kf: [{ ...INC, hands: [[90, 70]] }, { ...INC, hands: [[92, 110]] }], prop: 'bar', scene: J => S.rails(91) + incScene(J) },
    declineDb: { kf: [{ ...DEC, hands: [[84, 98], [87, 98]] }, { ...DEC, hands: [[90, 132], [93, 132]] }], prop: both(Pr.dbEnd), scene: decScene },
    squeezePress: { kf: [{ ...LIE, hands: [[80, 92], [83, 92]] }, { ...LIE, hands: [[94, 126], [97, 126]] }], prop: J => Pr.dbSide(J.arms[0].wr) + Pr.dbSide(add(J.arms[0].wr, [0, -7])), scene: () => S.flat() },
    cableChestPress: { kf: [{ ...flyStance, t: 172, hands: [[108, 84]], elbow: -1 }, { ...flyStance, t: 168, hands: [[144, 82]], elbow: -1 }], prop: J => Pr.cable(J.arms[0].wr, [26, 84]), scene: () => S.tower(22) },
    wideGripPullUp: { kf: [{ hip: [99, 128], t: 180, feet: [[92, 186], [95, 186]], knee: 1, foot: 40, hands: [[100, 30], [103, 30]], elbow: -1 },
                           { hip: [97, 94], t: 178, feet: [[90, 156], [93, 156]], knee: 1, foot: 40, hands: [[100, 30], [103, 30]], elbow: -1 }],
      scene: () => bar(30), prop: J => line([J.arms[0].wr[0] - 3, 30], [J.arms[0].wr[0] + 9, 30], 4, PC) },
    wideGripPulldown: { kf: [{ hip: [88, 146], t: 188, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[98, 50]], elbow: -1 },
                             { hip: [88, 146], t: 198, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[100, 98]], elbow: -1 }],
      prop: J => line([J.arms[0].wr[0] - 14, J.arms[0].wr[1]], [J.arms[0].wr[0] + 14, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [100, 8], 1.5, PC), scene: 'pulldown' },
    underhandPulldown: { kf: [{ hip: [88, 146], t: 186, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[102, 50]], elbow: -1 },
                              { hip: [88, 146], t: 190, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[104, 104]], elbow: -1 }], prop: 'handle', scene: 'pulldown' },
    wideGripCableRow: { kf: [{ hip: [66, 160], t: 162, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[134, 118]], elbow: -1 },
                             { hip: [66, 160], t: 180, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[96, 116]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [162, 150]) + line([J.arms[0].wr[0], J.arms[0].wr[1] - 8], [J.arms[0].wr[0], J.arms[0].wr[1] + 8], 4, PC), scene: () => S.seat(60, 166, 60) + rect(136, 140, 6, 40, EQ) + rect(158, 130, 8, 58, EQ) },
    deficitDeadlift: { kf: [{ ...STAND, hip: [97, HS - 8], feet: [[100, G - 10], [104, G - 10]] }, { hip: [70, 140], t: 116, feet: [[100, G - 10], [104, G - 10]], hands: [[106, 177]] }],
      prop: 'bar', scene: () => rect(84, G - 8, 40, 8, EQ) },
    singleMachineRow: { kf: [{ hip: [84, 148], t: 178, feet: [[124, G - 2], [128, G - 2]], knee: 1, arms: [[88, 90], [60, 70]] },
                             { hip: [84, 148], t: 180, feet: [[124, G - 2], [128, G - 2]], knee: 1, arms: [[-22, 80], [60, 70]] }],
      scene: () => S.seat(84, 154, 34) + line([108, 92], [108, 124], 8, EQ) + line([108, 124], [108, G], 4, EQ), prop: J => handle(J.arms[0].wr, [0, 22]) },
    seatedBarbellPress: { kf: [{ ...SEAT, hands: [[100, 100]] }, { ...SEAT, hands: [[89, 56]] }], prop: 'bar', scene: seatBack },
    standingDbPress: { kf: [{ ...STAND, hands: [[s0[0] + 10, s0[1] - 4], [s0[0] + 13, s0[1] - 4]], elbow: -1 }, { ...STAND, hands: [[s0[0] + 2, s0[1] - 48], [s0[0] + 5, s0[1] - 48]], elbow: -1 }], prop: both(Pr.dbSide) },
    singleDbShoulderPress: { kf: [{ ...STAND, hands: [[s0[0] + 10, s0[1] - 4], [101, 122]], elbow: -1 }, { ...STAND, hands: [[s0[0] + 2, s0[1] - 48], [101, 122]], elbow: -1 }], prop: J => Pr.dbSide(J.arms[0].wr) },
    machineLateral: { view: 'front', kf: [{ ...FSEAT, arms: [[-12, 60], [12, -60]] }, { ...FSEAT, arms: [[-84, -4], [84, 4]] }],
      scene: () => S.seat(100, 152, 50) + rect(94, 70, 12, 82, EQ), prop: J => pads(J.sh[0].map((v, i) => (v + J.arms[0].el[i]) / 2), J.arms[0].el) + pads(J.sh[1].map((v, i) => (v + J.arms[1].el[i]) / 2), J.arms[1].el) },
    cableFrontRaise: { kf: [{ ...STAND, feet: [[104, G - 2], [86, G - 2]], arms: [[10, 12]] }, { ...STAND, feet: [[104, G - 2], [86, G - 2]], arms: [[92, 96]] }],
      prop: J => Pr.cable(J.arms[0].wr, [54, G - 6]), scene: () => S.tower(50) },
    cableYRaise: { view: 'front', kf: [{ ...FS, arms: [[-12, -8], [12, 8]] }, { ...FS, arms: [[-148, -152], [148, 152]] }],
      prop: J => Pr.cable(J.arms[0].wr, [174, 182]) + Pr.cable(J.arms[1].wr, [26, 182]), scene: () => S.tower(22) + S.tower(178) },
    alternatingCurl: { period: 3000, kf: [{ ...STAND, arms: [[4, 6], [2, 4]] }, { ...STAND, arms: [[10, 160], [2, 4]] }, { ...STAND, arms: [[4, 6], [2, 4]] }, { ...STAND, arms: [[4, 6], [8, 158]] }],
      prop: J => Pr.dbSide(J.arms[1].wr, 0.45) + Pr.dbSide(J.arms[0].wr) },
    seatedDbCurl: { kf: [{ hip: [84, 150], t: 180, feet: [[124, G - 2], [128, G - 2]], knee: 1, arms: [[4, 4]] }, { hip: [84, 150], t: 180, feet: [[124, G - 2], [128, G - 2]], knee: 1, arms: [[10, 158]] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.seat(84, 156, 36) },
    singleCableCurl: { kf: [{ ...STAND, arms: [[10, 14], [2, 2]] }, { ...STAND, arms: [[14, 158], [2, 2]] }],
      prop: J => Pr.cable(J.arms[0].wr, [150, G - 4]), scene: () => rect(146, 150, 10, 38, EQ) },
    reverseGripPushdown: { kf: [{ ...STAND, t: 178, arms: [[6, 140]] }, { ...STAND, t: 178, arms: [[6, 4]] }],
      prop: J => line([J.arms[0].wr[0] - 6, J.arms[0].wr[1]], [J.arms[0].wr[0] + 6, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [150, 30], 1.5, PC), scene: () => S.tower(154) },
    singleDbOverheadExt: { kf: [{ ...STAND, arms: [[178, 318], [2, 2]] }, { ...STAND, arms: [[178, 180], [2, 2]] }], prop: J => line([J.arms[0].wr[0], J.arms[0].wr[1] - 7], [J.arms[0].wr[0], J.arms[0].wr[1] + 7], 5, PC) },
    ezOverheadExt: { kf: [{ ...SEAT, arms: [[178, 322]] }, { ...SEAT, arms: [[180, 182]] }], scene: () => S.seat(90, 156, 34),
      prop: J => { const w = J.arms[0].wr; return `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="10" fill="none" stroke="${PC}" stroke-width="4"/>` + `<polyline points="${w[0] - 6},${w[1] - 3} ${w[0] - 2},${w[1] + 3} ${w[0] + 2},${w[1] - 3} ${w[0] + 6},${w[1] + 3}" fill="none" stroke="${PC}" stroke-width="2"/>`; } },
    cableTricepsKickback: { kf: [{ hip: [86, HS + 10], t: 118, feet: [[104, G - 2], [80, G - 2]], arms: [[-64, 4], [30, 20]] }, { hip: [86, HS + 10], t: 118, feet: [[104, G - 2], [80, G - 2]], arms: [[-64, -64], [30, 20]] }],
      prop: J => Pr.cable(J.arms[0].wr, [160, G - 6]), scene: () => S.tower(164) },
    ffeSplitSquat: { kf: [{ hip: [92, HS - 6], t: 180, feet: [[122, G - 10], [64, G - 3]], foot: [90, 160] }, { hip: [92, HS + 26], t: 178, feet: [[122, G - 10], [64, G - 3]], foot: [90, 160] }],
      prop: 'db2', scene: () => rect(110, G - 8, 30, 8, EQ) },
    smithSplitSquat: { kf: [{ hip: [92, HS], t: 180, feet: [[122, G - 2], [62, G - 3]], foot: [90, 160], hands: [[86, 80]], elbow: 1 }, { hip: [92, HS + 30], t: 180, feet: [[122, G - 2], [62, G - 3]], foot: [90, 160], hands: [[86, 110]], elbow: 1 }],
      prop: J => Pr.plate(add(J.sho, [-7, -1]), 10), scene: () => S.rails(85) },
    barbellReverseLunge: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]], hands: [[90, 80]], elbow: 1 }, { hip: [100, 148], t: 178, feet: [[66, G - 3], [128, G - 2]], foot: [160, 90], hands: [[92, 110]], elbow: 1 }],
      prop: J => Pr.plate(add(J.sho, [-9, 0]), 10) },
    lateralStepUp: { view: 'front', kf: [{ ...FS, hip: [104, 124], feet: [[92, G - 2], [126, G - 32]], knee: [-1, 1], hands: 'hang' in {} ? 0 : [[88, 122], [120, 122]] }, { ...FS, hip: [124, 92], feet: [[116, G - 32], [132, G - 32]], hands: [[110, 90], [138, 90]] }],
      scene: () => S.box(108, 162, G - 30) },
    pistolSquat: { kf: [{ ...STAND, feet: [[100, G - 2], [116, 170]], arms: [[70, 80]] }, { hip: [82, 164], t: 156, feet: [[100, G - 2], [150, 158]], foot: [90, 160], arms: [[96, 94]] }] },
    dbSumoSquat: { view: 'front', kf: [{ ...FS, hip: [100, 114], feet: [[70, G - 2], [130, G - 2]], hands: [[96, 132], [104, 132]], elbow: [1, -1] }, { ...FS, hip: [100, 150], feet: [[70, G - 2], [130, G - 2]], hands: [[96, 166], [104, 166]], elbow: [1, -1] }],
      prop: J => line([100, J.arms[0].wr[1] - 2], [100, J.arms[0].wr[1] + 12], 5, PC) + line([94, J.arms[0].wr[1] + 12], [106, J.arms[0].wr[1] + 12], 5, PC) },
    gobletReverseLunge: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]], hands: [[s0[0] + 18, s0[1] + 6]], elbow: -1 }, { hip: [100, 148], t: 176, feet: [[66, G - 3], [128, G - 2]], foot: [160, 90], hands: [[121, 108]], elbow: -1 }], prop: 'db1' },
    stiffLegDeadlift: { kf: [{ ...STAND, hands: 'hang' }, { hip: [86, HS - 2], t: 96, feet: F, hands: [[124, 170]] }], prop: 'bar' },
    dbRdl: { kf: [{ ...STAND }, { hip: [80, HS + 4], t: 104, feet: F, hands: [[110, 158], [113, 158]] }], prop: both(Pr.dbSide) },
    kbDeadlift: { kf: [{ ...STAND, feet: [[96, G - 2], [104, G - 2]], hands: [[100, 122]] }, { hip: [74, 146], t: 126, feet: [[96, G - 2], [104, G - 2]], hands: [[102, 168]] }], prop: J => kb(J.arms[0].wr) },
    barbellGluteBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [129, G - 2]], knee: 1, hands: [[92, 172]] }, { hip: [94, 150], sho: [48, G - 8], feet: [[126, G - 2], [129, G - 2]], knee: 1, hands: [[94, 136]] }],
      prop: J => Pr.plate([J.hip[0] + 2, J.hip[1] - 10], 11) },
    standingLegCurl: { kf: [{ hip: [96, HS], t: 172, feet: [[100, G - 2], [104, G - 2]], hands: [[132, 104]] }, { hip: [96, HS], t: 172, feet: [[74, 126], [104, G - 2]], knee: [1, 1], foot: [170, 90], hands: [[132, 104]] }],
      scene: () => line([128, 104], [140, 104], 5, EQ) + line([136, 104], [136, G], 4, EQ), prop: J => `<circle cx="${(J.legs[0].ank[0] - 4).toFixed(1)}" cy="${(J.legs[0].ank[1] + 2).toFixed(1)}" r="5" fill="${PC}"/>` },
    hipThrustMachine: { kf: [{ hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[96, 170]] }, { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[98, 140]] }],
      scene: () => rect(36, 150, 34, 8, EQ) + line([46, 158], [46, G], 4, EQ) + line([20, G - 2], [170, G - 2], 4, EQ), prop: J => line([J.hip[0] - 12, J.hip[1] - 8], [J.hip[0] + 12, J.hip[1] - 8], 7, PC) + line([J.hip[0] + 12, J.hip[1] - 8], [150, 120], 3, EQ) },
    gluteKickbackMachine: { kf: [{ hip: [88, 126], t: 128, feet: [[78, 168], [66, G - 2]], knee: [1, 1], foot: [90, 90], hands: [[128, 132], [131, 132]] }, { hip: [88, 126], t: 128, feet: [[22, 108], [66, G - 2]], knee: [1, 1], foot: [10, 90], hands: [[128, 132], [131, 132]] }],
      scene: () => line([96, 136], [126, 106], 11, EQ) + line([108, 126], [108, G], 4, EQ), prop: J => line(add(J.legs[0].ank, [-2, -10]), add(J.legs[0].ank, [-2, 10]), 6, EQ) },
    smithCalf: { focus: [102, 150, 1.4], kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [104, G - 6]], foot: 100, hands: [[90, 80]], elbow: 1 }, { ...STAND, hip: [97, HS - 22], feet: [[100, G - 22], [104, G - 22]], foot: 30, hands: [[90, 64]], elbow: 1 }],
      prop: J => Pr.plate(add(J.sho, [-7, -1]), 10), scene: () => S.rails(90) + S.box(104, 150, G - 8) },
    standingDbCalf: { focus: [102, 150, 1.4], kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [104, G - 6]], foot: 100 }, { ...STAND, hip: [97, HS - 22], feet: [[100, G - 22], [104, G - 22]], foot: 30 }],
      prop: both(Pr.dbSide), scene: () => S.box(104, 150, G - 8) },
    lyingLegRaise: { kf: [{ ...LY, feet: [[178, G - 6], [180, G - 6]], foot: 170, arms: [[86, 90]] }, { ...LY, feet: [[114, 113], [116, 113]], foot: 180, arms: [[86, 90]] }] },
    sitUp: { kf: [{ hip: [112, G - 6], t: -90, feet: [[148, G - 2], [152, G - 2]], knee: 1, hands: 'head' }, { hip: [112, G - 6], t: -198, feet: [[148, G - 2], [152, G - 2]], knee: 1, hands: 'head' }],
      scene: () => line([144, G - 10], [160, G - 10], 6, EQ) },
    heelTaps: { period: 1600, kf: [{ ...LY, t: -108, feet: [[144, G - 2], [148, G - 2]], knee: 1, hands: [[132, G - 4], [116, G - 6]] }, { ...LY, t: -108, feet: [[144, G - 2], [148, G - 2]], knee: 1, hands: [[116, G - 6], [132, G - 4]] }] },
    sidePlankDip: { period: 2400, kf: [{ ...forearmPlank(40, 14), hands: [[forearmPlank(40, 14).hands[0][0], G - 2], [112, 150]], elbow: [1, 1] }, { ...forearmPlank(40, 14), hip: [108, 172], t: 100, hands: [[forearmPlank(40, 14).hands[0][0], G - 2], [110, 166]], elbow: [1, 1] }] },
    dbSideBend: { view: 'front', kf: [{ ...FS, t: 172, arms: [[-150, 60], [2, 2]] }, { ...FS, t: 190, arms: [[-150, 60], [2, 2]] }], prop: J => Pr.dbEnd(J.arms[1].wr) },
    captainsChair: { kf: [{ hip: [96, 120], t: 180, feet: [[94, 184], [97, 186]], knee: 1, foot: 60, arms: [[6, 92]] }, { hip: [98, 120], t: 178, feet: [[124, 132], [127, 134]], knee: 1, foot: 60, arms: [[6, 92]] }],
      scene: () => rect(78, 60, 8, 128, EQ) + line([82, 98], [128, 98], 6, EQ) },
    figure4: { period: 3400, kf: [{ ...LY, feet: [[146, 146], [126, 132]], knee: [1, 1], foot: [150, 120], hands: [[118, 152], [121, 152]], elbow: 1 }, { ...LY, feet: [[140, 136], [120, 124]], knee: [1, 1], foot: [150, 120], hands: [[114, 144], [117, 144]], elbow: 1 }] },
    quadStretch: { period: 3400, kf: [{ ...STAND, feet: [[80, 124], [102, G - 2]], knee: [1, 1], foot: [200, 90], hands: [[80, 126], [130, 96]] }, { ...STAND, hip: [97, HS + 1], feet: [[78, 122], [102, G - 2]], knee: [1, 1], foot: [200, 90], hands: [[78, 124], [132, 96]] }] },
    calfStretch: { period: 3400, kf: [{ hip: [104, HS + 4], t: 162, feet: [[132, G - 2], [64, G - 2]], knee: [1, 1], foot: [90, 90], hands: [[164, 90], [167, 90]] }, { hip: [110, HS + 6], t: 158, feet: [[132, G - 2], [64, G - 2]], knee: [1, 1], foot: [90, 90], hands: [[164, 90], [167, 90]] }],
      scene: () => S.wall(168) },
    crossBodyStretch: { view: 'front', period: 3400, kf: [{ ...FS, hands: [[110, 106], [72, 82]], elbow: [1, 1] }, { ...FS, hands: [[108, 104], [66, 82]], elbow: [1, 1] }] },
    threadNeedle: { period: 3600, kf: [{ ...quad(), arms: [[180, 180], [0, 0]], headTilt: -30 }, { ...quad(), t: 96, arms: [[-30, -86], [0, 0]], headTilt: 40 }] },
  });

  function walkPose(ph) {
    const f = i => { const a = 2 * Math.PI * (ph + i * 0.5); return [98 + 20 * Math.cos(a), G - 2 - Math.max(0, -9 * Math.sin(a))]; };
    const sw = i => Math.sin(2 * Math.PI * (ph + i * 0.5));
    return { hip: [98, HS + 2 + 2 * Math.cos(4 * Math.PI * ph)], t: 176, feet: [f(0), f(1)],
             arms: [[-26 * sw(0), -26 * sw(0) + 28], [-26 * sw(1), -26 * sw(1) + 28]] };
  }

  // ---------- drawing ----------
  const line = (a, b, w, c, o) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${o ? ` opacity="${o}"` : ''}/>`;
  const rect = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/>`;
  function scene(name) {
    const eq = 'var(--stk-eq, #b8bfcc)';
    switch (name) {
      case 'benchFlat': return rect(42, 142, 106, 7, eq) + line([58, 149], [58, G], 4, eq) + line([138, 149], [138, G], 4, eq);
      case 'benchLow': return rect(34, 152, 34, 7, eq) + line([40, 159], [40, G], 4, eq) + line([62, 159], [62, G], 4, eq);
      case 'pulldown': return rect(68, 148, 44, 7, eq) + line([90, 155], [90, G], 4, eq) + rect(108, 137, 24, 7, eq) + line([128, 144], [128, 156], 3, eq) + line([150, 8], [150, G], 4, eq) + line([100, 8], [150, 8], 4, eq);
      case 'belt': return rect(40, G, 120, 5, eq) + line([150, G], [162, 120], 4, eq) + line([162, 120], [150, 116], 4, eq);
      default: return '';
    }
  }
  function prop(name, J) {
    const pc = 'var(--stk-prop, #2346d8)';
    const w = J.arms[0].wr, w2 = J.arms[1].wr;
    switch (name) {
      case 'bar': return line(w2, w, 3, pc) + `<circle cx="${w[0].toFixed(1)}" cy="${w[1].toFixed(1)}" r="11" fill="none" stroke="${pc}" stroke-width="4"/>`;
      case 'db1': return line([w[0] - 7, w[1]], [w[0] + 7, w[1]], 5, pc) + line([w[0] - 7, w[1] - 4], [w[0] - 7, w[1] + 4], 4, pc) + line([w[0] + 7, w[1] - 4], [w[0] + 7, w[1] + 4], 4, pc);
      case 'db2': return [w, w2].map((x, i) => line([x[0] - 6, x[1]], [x[0] + 6, x[1]], 5, pc, i ? 0.45 : 0)).join('');
      case 'handle': return line([w[0] - 9, w[1] - 2], [w[0] + 9, w[1] + 2], 4, pc) + line(w, [100, 8], 1.5, pc);
      case 'hipbar': { const h = J.hip; return `<circle cx="${h[0].toFixed(1)}" cy="${(h[1] - 8).toFixed(1)}" r="11" fill="none" stroke="${pc}" stroke-width="4"/>`; }
      default: return '';
    }
  }
  // Front view (for moves out to the side: lateral raises, jacks, side lunges).
  // Pose: hip [x,y] (pelvis centre), t (torso, 180 = up), feet [[left],[right]] ankles,
  // arms [[upper, fore]] absolute angles per arm, or hands [[x,y],[x,y]] with elbow signs. Screen left = index 0.
  function solveFront(p) {
    const hip = p.hip, t = p.t ?? 180, tl = p.tl ?? 1, neck = add(hip, dir(t, L.torso * tl));
    const px = [Math.cos(rad(t - 180)), -Math.sin(rad(t - 180))];      // across the body
    const sh = [-1, 1].map(k => [neck[0] + px[0] * 14 * k, neck[1] + px[1] * 14 * k]);
    const hp = [-1, 1].map(k => [hip[0] + px[0] * 9 * k, hip[1] + px[1] * 9 * k]);
    const head = add(neck, dir(t + (p.headTilt || 0), (L.neck + L.head) * Math.max(tl, 0.55)));
    const th = L.th * (p.th ?? 1);
    const legs = [0, 1].map(i => { const ank = reach(hp[i], p.feet[i], th + L.sh - 0.01);
      const kb = Array.isArray(p.knee) ? p.knee[i] : (p.knee ?? (i ? 1 : -1));
      const knee = ik(hp[i], ank, th, L.sh, kb);
      return { knee, ank, toe: add(ank, dir(i ? 120 : -120, 8)) }; });
    const arms = [0, 1].map(i => {
      if (p.arms) { const [u, f, fs = 1, us = 1] = p.arms[i]; const el = add(sh[i], dir(u, L.ua * us)); return { el, wr: add(el, dir(f, L.fa * fs)) }; }
      const wr = reach(sh[i], p.hands[i], L.ua + L.fa - 0.01);
      const eb = Array.isArray(p.elbow) ? p.elbow[i] : (p.elbow ?? (i ? 1 : -1));
      return { el: ik(sh[i], wr, L.ua, L.fa, eb), wr }; });
    return { hip, neck, sh, hp, head, legs, arms, sho: neck, fade: p.fade };
  }
  function figureFront(J) {
    const c = 'var(--stk-ink, #1c2030)', W = 5; let s = '';
    s += line(J.hp[0], J.hp[1], W, c) + line(J.sh[0], J.sh[1], W, c) + line(J.hip, J.neck, W + 1, c);
    J.legs.forEach((g, i) => { const o = J.fade && J.fade.includes(i) ? 0.45 : undefined; s += line(J.hp[i], g.knee, W, c, o) + line(g.knee, g.ank, W, c, o) + line(g.ank, g.toe, W - 1, c, o); });
    J.arms.forEach((a, i) => { s += line(J.sh[i], a.el, W - 0.5, c) + line(a.el, a.wr, W - 0.5, c); });
    s += `<circle cx="${J.head[0].toFixed(1)}" cy="${J.head[1].toFixed(1)}" r="${L.head}" fill="${c}"/>`;
    return s;
  }
  function figure(J) {
    const c = 'var(--stk-ink, #1c2030)', far = 0.4, W = 5;
    let s = '';
    // far limbs first
    s += line(J.hip, J.legs[1].knee, W, c, far) + line(J.legs[1].knee, J.legs[1].ank, W, c, far) + line(J.legs[1].ank, J.legs[1].toe, W - 1, c, far);
    s += line(J.sho, J.arms[1].el, W - 0.5, c, far) + line(J.arms[1].el, J.arms[1].wr, W - 0.5, c, far);
    // torso, head
    s += line(J.hip, J.sho, W + 1, c);
    s += `<circle cx="${J.head[0].toFixed(1)}" cy="${J.head[1].toFixed(1)}" r="${L.head}" fill="${c}"/>`;
    // near limbs
    s += line(J.hip, J.legs[0].knee, W, c) + line(J.legs[0].knee, J.legs[0].ank, W, c) + line(J.legs[0].ank, J.legs[0].toe, W - 1, c);
    s += line(J.sho, J.arms[0].el, W - 0.5, c) + line(J.arms[0].el, J.arms[0].wr, W - 0.5, c);
    return s;
  }
  function poseAt(pat, t) {
    if (pat.cycle) return typeof pat.cycle === 'function' ? pat.cycle(t) : walkPose(t);
    if (pat.kf.length === 2) { const k = pat.kf, u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); return mix(k[0], k[1], u); }
    const k = pat.kf, n = k.length, x = t * n, i = Math.floor(x) % n, nx = k[(i + 1) % n];
    return nx.cut ? mix(k[i], k[i], 0) : mix(k[i], nx, ease(x - Math.floor(x)));
  }
  // Zoom in on figures that only use a small part of the frame (floor work, calves, wrists).
  // The floor stays at the bottom; the figure is centred and scaled up to 1.7x.
  const FIT = {};
  function fitOf(name, pat) {
    if (FIT[name]) return FIT[name];
    if (pat.focus) { const [cx, cy, sc] = pat.focus; return (FIT[name] = { s: sc, x: 100 - cx * sc, y: 100 - cy * sc }); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9;
    const walk = o => { if (Array.isArray(o) && o.length === 2 && typeof o[0] === 'number') { x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); }
      else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
    if (!pat.draw) for (let i = 0; i < 16; i++) { const p = poseAt(pat, i / 16); walk(pat.view === 'front' ? solveFront(p) : solve(p)); }
    (pat.extent || []).forEach(walk);
    if (pat.draw) { if (!pat.box) return (FIT[name] = { s: 1, x: 0, y: 0 }); x0 = pat.box[0]; x1 = pat.box[1]; y0 = pat.box[2]; }
    y0 -= L.head + 8; x0 -= 12; x1 += 12;
    const h = G + 2 - y0, w = x1 - x0, sc = pat.zoom ?? Math.max(1, Math.min(1.7, 150 / h, 176 / w));
    return (FIT[name] = { s: sc, x: 100 - (x0 + x1) / 2 * sc, y: 191 - (G + 1) * sc });
  }
  function frame(name, t) {                          // t in [0,1): position in the loop
    const pat = P[name]; if (!pat) return '';
    const f = fitOf(name, pat), wrap = s => f.s > 1.02 ? `<g transform="translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${f.s.toFixed(3)})">${s}</g>` : s;
    if (pat.draw) { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); return wrap(line([0, G + 1], [200, G + 1], 2, 'var(--stk-eq, #b8bfcc)') + pat.draw(u, t)); }
    const pose = poseAt(pat, t);
    const J = pat.view === 'front' ? solveFront(pose) : solve(pose);
    const floor = pat.scene === 'belt' || pat.noFloor ? '' : line([0, G + 1], [200, G + 1], 2, 'var(--stk-eq, #b8bfcc)');
    const sc = typeof pat.scene === 'function' ? pat.scene(J, t) : scene(pat.scene);
    const pr = [].concat(pat.prop || []).map(q => typeof q === 'function' ? q(J, t) : prop(q, J)).join('');
    const fig = pat.view === 'front' ? figureFront(J) : figure(J);
    return wrap(floor + sc + (pat.behind ? pr + fig : fig + pr));
  }
  // Mount a looping animation into an element. Returns a stop function.
  function play(el, name, opts = {}) {
    const pat = P[name]; if (!pat) return () => {};
    const period = opts.period || pat.period || 2600;
    el.innerHTML = `<svg viewBox="0 0 200 200" role="img" aria-label="${opts.label || name} animation" style="width:100%;height:auto;display:block"></svg>`;
    const svg = el.firstChild; let raf = 0, t0 = 0, stopped = false;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = now => { if (stopped) return; svg.innerHTML = frame(name, ((now - t0) % period) / period); if (!reduce) raf = requestAnimationFrame(tick); };
    tick(performance.now());
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }
  // ---------- which animation belongs to which exercise ----------
  // Keyed by the exact library name. An exercise only gets the animation drawn for it.

  // ----- 25 more: suspension, warmup and activation, landmine, sandbag -----
  const strap = (w, at) => line(at, w, 2, PC) + `<circle cx="${at[0]}" cy="${at[1]}" r="3.5" fill="${EQ}"/>` + line([w[0] - 4, w[1]], [w[0] + 4, w[1]], 4, PC);
  const footStrap = (a, at) => line(at, a, 2, PC) + `<circle cx="${at[0]}" cy="${at[1]}" r="3.5" fill="${EQ}"/>` + `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="4" fill="none" stroke="${PC}" stroke-width="2.5"/>`;
  const kneeBand = J => { const k = J.legs[0].knee, k2 = J.legs[1].knee; return line(k, k2, 4, PC) + `<circle cx="${k[0].toFixed(1)}" cy="${k[1].toFixed(1)}" r="5" fill="none" stroke="${PC}" stroke-width="3"/>`; };
  const bag = w => `<rect x="${(w[0] - 13).toFixed(1)}" y="${(w[1] - 6).toFixed(1)}" width="26" height="16" rx="7" fill="${PC}"/>`;
  const lmBar = (at, extra) => J => { const w = J.arms[0].wr, d = Math.hypot(w[0] - at[0], w[1] - at[1]); return line(at, pt(at, w, d + (extra ?? 10)), 4, PC) + `<circle cx="${at[0]}" cy="${at[1]}" r="4" fill="${EQ}"/>` + Pr.plate(pt(at, w, d + (extra ?? 10) - 2), 8); };
  const trxLean = (f, hands, o = {}) => ({ ...plank([126, G - 2], f, hands), foot: 150, ...o });
  const trxRowEnd = (() => { const b = trxLean(104, [0, 0]); const J = solve({ ...b, hands: 'hang' }); return [J.sho[0] + 14, J.sho[1] + 16]; })();
  Object.assign(P, {
    trxRow: { kf: [trxLean(122, [168, 40]), { ...trxLean(104, trxRowEnd), elbow: IRE }], prop: J => strap(J.arms[0].wr, [176, 10]) },
    trxPushUp: { kf: [{ ...plank([42, G - 26], 4, [146, G - 1]) }, { ...plank([42, G - 26], -8, [146, G - 1]) }], prop: J => footStrap(J.legs[0].ank, [34, 10]) },
    trxHamCurl: { kf: [{ hip: [92, 158], sho: [48, G - 6], feet: [[148, G - 24], [151, G - 24]], knee: 1, foot: 130, arms: [[88, 90]] },
                       { hip: [94, 146], sho: [48, G - 6], feet: [[116, G - 30], [119, G - 30]], knee: 1, foot: 130, arms: [[86, 90]] }],
      prop: J => footStrap(J.legs[0].ank, [150, 10]) },
    trxPike: { kf: [{ ...plank([46, G - 26], 6, [146, G - 1]) }, { hip: [98, 104], t: 34, feet: [[56, G - 30], [59, G - 30]], knee: 1, foot: 80, hands: [[140, G - 1], [143, G - 1]], elbow: -1 }],
      prop: J => footStrap(J.legs[0].ank, [44, 10]) },
    trxYRaise: { kf: [{ ...trxLean(118, [0, 0]), hands: undefined, arms: [[128, 128]] }, { ...trxLean(106, [0, 0]), hands: undefined, arms: [[166, 166]] }],
      prop: J => strap(J.arms[0].wr, [186, 6]) + strap(J.arms[1].wr, [186, 6]) },
    scapPushUp: { focus: [128, 150, 1.5], kf: [plank([40, G - 4], 21.5, [146, G - 1]), plank([40, G - 4], 24.5, [146, G - 1])] },
    landmineRow: { kf: [{ hip: [82, HS + 8], t: 118, feet: [[100, G - 2], [104, G - 2]], knee: 1, hands: [[112, 170]] },
                        { hip: [82, HS + 8], t: 118, feet: [[100, G - 2], [104, G - 2]], knee: 1, hands: [rowHand([82, HS + 8], 118)], elbow: RE }], prop: lmBar([24, G - 3]) },
    landmineSquat: { kf: [{ ...STAND, hands: [[s0[0] + 16, s0[1] + 6]], elbow: -1 }, { hip: [80, 150], t: 162, feet: F, hands: [[108, 112]], elbow: -1 }], prop: lmBar([182, G - 3], 4) },
    overheadSquat: { kf: [{ ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[182, 182]] }, { hip: [80, 152], t: 156, feet: [[98, G - 2], [104, G - 2]], arms: [[190, 190]] }], prop: 'bar' },
    zercherSquat: { kf: [{ ...STAND, arms: [[24, 160]] }, { hip: [82, 150], t: 166, feet: F, arms: [[34, 168]] }], prop: J => Pr.plate(add(J.arms[0].el, [6, -3]), 9) },
    smithRdl: { kf: [{ ...STAND, hands: [[104, 146]] }, { hip: [76, HS + 2], t: 108, feet: F, hands: [[106, 172]] }], prop: 'bar', scene: () => S.rails(105) },
    kickstandRdl: { kf: [{ ...STAND, feet: [[102, G - 2], [82, G - 5]], foot: [90, 40] }, { hip: [86, HS + 4], t: 102, feet: [[102, G - 2], [74, G - 8]], foot: [90, 40], hands: [[112, 166], [115, 166]] }], prop: 'db2' },
    bandedGluteBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[88, 90]] }, { hip: [94, 150], sho: [48, G - 8], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[86, 90]] }], prop: kneeBand },
    toeTouches: { kf: [{ ...LY, t: -92, feet: [[112, 114], [114, 114]], foot: 180, arms: [[148, 150]] }, { ...LY, t: -118, feet: [[112, 114], [114, 114]], foot: 180, arms: [[132, 134]] }] },
    sandbagCarry: { cycle: ph => carry(ph, { hands: [[s0[0] + 16, s0[1] + 12], [s0[0] + 19, s0[1] + 12]] }), period: 1300, prop: J => bag(J.arms[0].wr) },
    sandbagClean: { kf: [{ hip: [76, 150], t: 122, feet: F, knee: 1, hands: [[112, G - 10]] }, { ...STAND, hands: [[s0[0] + 16, s0[1] + 12]] }], prop: J => bag(J.arms[0].wr) },
    skiErg: { period: 1500, kf: [{ ...STAND, t: 176, hands: [[118, 34], [121, 34]] }, { hip: [88, HS + 8], t: 132, feet: F, knee: 1, hands: [[114, 156], [117, 156]] }],
      prop: J => Pr.cable(J.arms[0].wr, [150, 26]) + Pr.cable(J.arms[1].wr, [150, 26]), scene: () => S.tower(154) },
    monsterWalk: { period: 2400, kf: [{ hip: [96, 146], t: 168, feet: [[118, G - 2], [80, G - 2]], knee: 1, hands: [[102, 140], [105, 140]] }, { hip: [102, 146], t: 168, feet: [[104, G - 2], [104, G - 2]], knee: 1, hands: [[108, 140], [111, 140]] },
                           { hip: [96, 146], t: 168, feet: [[80, G - 2], [118, G - 2]], knee: 1, hands: [[102, 140], [105, 140]] }, { hip: [92, 146], t: 168, feet: [[96, G - 2], [96, G - 2]], knee: 1, hands: [[98, 140], [101, 140]] }], prop: kneeBand },
    legSwings: { period: 1600, cycle: ph => { const a = 8 + 52 * Math.sin(2 * Math.PI * ph); return { ...STAND, feet: [[100, G - 2], add([97, HS], dir(a, LEG - 1))], knee: [1, 1], foot: [90, a + 90], hands: [[104, 138], [107, 138]] }; } },
    armCircles: { view: 'front', period: 1400, kf: [{ ...FS, arms: [[-76, -76], [76, 76]] }, { ...FS, arms: [[-90, -90], [90, 90]] }, { ...FS, arms: [[-104, -104], [104, 104]] }, { ...FS, arms: [[-90, -90], [90, 90]] }] },
    inchworm: { period: 6000, kf: [{ ...STAND, hip: [57, HS], feet: [[60, G - 2], [64, G - 2]] }, { hip: [60, HS - 2], t: 14, feet: [[60, G - 2], [64, G - 2]], knee: 1, hands: [[84, G - 1], [87, G - 1]] },
                        { hip: [84, 120], t: 31, feet: [[60, G - 2], [64, G - 2]], knee: 1, foot: 70, hands: [[124, G - 1], [127, G - 1]] }, { ...plank([60, G - 4], 23, [166, G - 1]) },
                        { hip: [84, 120], t: 31, feet: [[60, G - 2], [64, G - 2]], knee: 1, foot: 70, hands: [[124, G - 1], [127, G - 1]] }, { hip: [60, HS - 2], t: 14, feet: [[60, G - 2], [64, G - 2]], knee: 1, hands: [[84, G - 1], [87, G - 1]] }] },
    spidermanLunge: { period: 3200, cycle: ph => { const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * ph); const b = plank([44, G - 4], 23 - 8 * u, [148, G - 1]);
      const f = [47 + 87 * u, G - 4 - 34 * Math.sin(Math.PI * u) + u]; const up = ik(b.hip, f, L.th, L.sh, 1)[1] < ik(b.hip, f, L.th, L.sh, -1)[1] ? 1 : -1;
      return { ...b, feet: [[44, G - 4], f], knee: [1, up], foot: [66, 66 + 24 * u] }; } },
    cossackSquat: { view: 'front', period: 3600, kf: [{ ...FS, feet: [[62, G - 2], [138, G - 2]], hip: [100, 120], hands: [[96, 104], [104, 104]] }, { ...FS, feet: [[62, G - 2], [138, G - 2]], hip: [78, 156], t: 174, knee: [1, 1], hands: [[82, 132], [90, 132]] },
                            { ...FS, feet: [[62, G - 2], [138, G - 2]], hip: [100, 120], hands: [[96, 104], [104, 104]] }, { ...FS, feet: [[62, G - 2], [138, G - 2]], hip: [122, 156], t: 186, knee: [-1, -1], hands: [[110, 132], [118, 132]] }] },
    proneYRaise: { kf: [{ hip: [96, G - 6], t: 90, feet: [[26, G - 4], [28, G - 4]], foot: 0, arms: [[96, 94]] }, { hip: [96, G - 6], t: 95, feet: [[26, G - 4], [28, G - 4]], foot: 0, arms: [[116, 114]] }] },
    hipCARs: { period: 4400, kf: [{ ...STAND, hands: [[104, 138], [107, 138]] }, { ...STAND, feet: [[100, G - 2], [133, 154]], knee: [1, 1], foot: [90, 90], hands: [[104, 138], [107, 138]] },
                       { ...STAND, feet: [[100, G - 2], [106, 148]], knee: [1, 1], foot: [90, 60], hands: [[104, 138], [107, 138]] }, { ...STAND, t: 184, feet: [[100, G - 2], [56, 140]], knee: [1, -1], foot: [90, 200], hands: [[104, 138], [107, 138]] }] },
  });
  const BIND = {
    'Barbell Bench Press': 'bench', 'Incline Barbell Bench Press': 'inclineBench', 'Decline Bench Press': 'declineBench', 'DB Bench Press': 'dbBench',
    'Incline DB Press': 'inclineDb', 'Machine Chest Press': 'machinePress', 'Smith Machine Bench Press': 'smithBench', 'Cable Fly': 'cableFly',
    'Low-to-High Cable Fly': 'lowHighFly', 'DB Fly': 'dbFly', 'Pec Deck': 'pecDeck', 'Push-Up': 'pushup', 'Incline Push-Up': 'inclinePushup',
    'Chest Dip': 'chestDip', 'Floor Press': 'floorPress', 'DB Pullover': 'dbPullover', 'Single Arm DB Press': 'singleDbPress',
    'Incline Cable Fly': 'inclineCableFly', 'Decline Push-Up': 'declinePushup', 'Deficit Push-Up': 'deficitPushup', 'Kneeling Push-Up': 'kneelingPushup',
    'Wall Push-Up': 'wallPushup', 'Close Grip Push-Up': 'closePushup', 'Incline Machine Press': 'inclineMachine', 'Svend Press': 'svendPress',
    'Barbell Row': 'row', 'Lat Pulldown': 'pulldown', 'Overhead Press': 'press', 'DB Curl': 'curl', 'Goblet Squat': 'squat', 'Split Squat': 'lunge',
    'Romanian Deadlift': 'hinge', 'Hip Thrust': 'thrust', 'Crunch': 'crunch', 'Treadmill Walk': 'walk', 'Treadmill': 'walk',
    'TRX Row': 'trxRow',
    'Landmine Row': 'landmineRow',
    'TRX Push-Up': 'trxPushUp',
    'TRX Y-Raise': 'trxYRaise',
    'Scap Push-Up': 'scapPushUp',
    'Landmine Squat': 'landmineSquat',
    'Overhead Squat': 'overheadSquat',
    'Zercher Squat': 'zercherSquat',
    'TRX Hamstring Curl': 'trxHamCurl',
    'Smith Machine RDL': 'smithRdl',
    'Kickstand RDL': 'kickstandRdl',
    'Banded Glute Bridge': 'bandedGluteBridge',
    'TRX Pike': 'trxPike',
    'Toe Touches': 'toeTouches',
    'Sandbag Carry': 'sandbagCarry',
    'Sandbag Clean': 'sandbagClean',
    'Ski Erg': 'skiErg',
    'Monster Walk': 'monsterWalk',
    'Leg Swings': 'legSwings',
    'Arm Circles': 'armCircles',
    'Inchworm': 'inchworm',
    'Spiderman Lunge': 'spidermanLunge',
    'Cossack Squat': 'cossackSquat',
    'Prone Y Raise': 'proneYRaise',
    'Hip CARs': 'hipCARs',
    'Incline Smith Machine Press': 'inclineSmith',
    'Decline DB Press': 'declineDb',
    'DB Squeeze Press': 'squeezePress',
    'Cable Chest Press': 'cableChestPress',
    'Wide Grip Pull-Up': 'wideGripPullUp',
    'Wide Grip Lat Pulldown': 'wideGripPulldown',
    'Underhand Lat Pulldown': 'underhandPulldown',
    'Wide Grip Cable Row': 'wideGripCableRow',
    'Deficit Deadlift': 'deficitDeadlift',
    'Single Arm Machine Row': 'singleMachineRow',
    'Seated Barbell Press': 'seatedBarbellPress',
    'Standing DB Shoulder Press': 'standingDbPress',
    'Single Arm DB Shoulder Press': 'singleDbShoulderPress',
    'Machine Lateral Raise': 'machineLateral',
    'Cable Front Raise': 'cableFrontRaise',
    'Cable Y-Raise': 'cableYRaise',
    'Alternating DB Curl': 'alternatingCurl',
    'Seated DB Curl': 'seatedDbCurl',
    'Single Arm Cable Curl': 'singleCableCurl',
    'Reverse Grip Pushdown': 'reverseGripPushdown',
    'Single Arm DB Overhead Extension': 'singleDbOverheadExt',
    'EZ Bar Overhead Extension': 'ezOverheadExt',
    'Cable Triceps Kickback': 'cableTricepsKickback',
    'Front Foot Elevated Split Squat': 'ffeSplitSquat',
    'Smith Machine Split Squat': 'smithSplitSquat',
    'Barbell Reverse Lunge': 'barbellReverseLunge',
    'Lateral Step-Up': 'lateralStepUp',
    'Pistol Squat': 'pistolSquat',
    'DB Sumo Squat': 'dbSumoSquat',
    'Goblet Reverse Lunge': 'gobletReverseLunge',
    'Stiff-Leg Deadlift': 'stiffLegDeadlift',
    'DB Romanian Deadlift': 'dbRdl',
    'KB Deadlift': 'kbDeadlift',
    'Barbell Glute Bridge': 'barbellGluteBridge',
    'Standing Leg Curl': 'standingLegCurl',
    'Hip Thrust Machine': 'hipThrustMachine',
    'Glute Kickback Machine': 'gluteKickbackMachine',
    'Smith Machine Calf Raise': 'smithCalf',
    'Standing DB Calf Raise': 'standingDbCalf',
    'Lying Leg Raise': 'lyingLegRaise',
    'Sit-Up': 'sitUp',
    'Heel Taps': 'heelTaps',
    'Side Plank Hip Dip': 'sidePlankDip',
    'DB Side Bend': 'dbSideBend',
    'Captain\'s Chair Knee Raise': 'captainsChair',
    'Figure-4 Glute Stretch': 'figure4',
    'Standing Quad Stretch': 'quadStretch',
    'Calf Stretch': 'calfStretch',
    'Cross-Body Shoulder Stretch': 'crossBodyStretch',
    'Thread the Needle': 'threadNeedle',
    'Cat-Cow': 'catCow',
    'World\'s Greatest Stretch': 'worldsGreatest',
    '90/90 Hip Switch': 'hip9090',
    'Thoracic Open Book': 'openBook',
    'Band Shoulder Dislocate': 'shoulderDislocate',
    'Ankle Rocks': 'ankleRocks',
    'Hip Flexor Stretch': 'hipFlexorStretch',
    'Couch Stretch': 'couchStretch',
    'Pigeon Stretch': 'pigeon',
    'Hamstring Stretch': 'hamstringStretch',
    'Doorway Chest Stretch': 'doorwayChest',
    'Child\'s Pose': 'childsPose',
    'Deep Squat Hold': 'deepSquatHold',
    'Foam Rolling': 'foamRolling',
    'Single Leg Balance': 'singleLegBalance',
    'Tandem Walk': 'tandemWalk',
    'Standing Hip Abduction': 'standingAbduction',
    'Standing Hip Extension': 'standingExtension',
    'Squat Jump': 'squatJump',
    'Broad Jump': 'broadJump',
    'Split Jump': 'splitJump',
    'Lateral Bound': 'lateralBound',
    'Tuck Jump': 'tuckJump',
    'Depth Jump': 'depthJump',
    'Pogo Hops': 'pogoHops',
    'Med Ball Chest Pass': 'medBallPass',
    'Med Ball Rotational Throw': 'medBallRotate',
    'Med Ball Overhead Throw': 'medBallOverhead',
    'Battle Ropes': 'battleRopes',
    'Ball Slams': 'ballSlams',
    'Burpees': 'burpees',
    'Box Jump': 'boxJump',
    'Sled Push': 'sledPush',
    'KB Thruster': 'kbThruster',
    'Mountain Climbers': 'mountainClimbers',
    'Bear Crawl': 'bearCrawl',
    'Bike': 'bikeSprint',
    'Wall Ball': 'wallBall',
    'KB Clean': 'kbClean',
    'KB Snatch': 'kbSnatch',
    'Turkish Get-Up': 'turkishGetUp',
    'Devil Press': 'devilPress',
    'Sled Pull': 'sledPull',
    'Tire Flip': 'tireFlip',
    'Burpee Broad Jump': 'burpeeBroadJump',
    'Incline Treadmill Walk': 'inclineWalk',
    'Treadmill Jog': 'treadmillJog',
    'Treadmill Run': 'treadmillRun',
    'Treadmill Intervals': 'treadmillIntervals',
    'Outdoor Walk': 'outdoorWalk',
    'Outdoor Run': 'outdoorRun',
    'Elliptical': 'elliptical',
    'Stair Climber': 'stairClimber',
    'Stationary Bike': 'stationaryBike',
    'Spin Bike': 'spinBike',
    'Recumbent Bike': 'recumbentBike',
    'Air Bike': 'airBike',
    'Air Bike Intervals': 'airBikeIntervals',
    'Rowing Machine': 'rowingMachine',
    'Ski Machine': 'skiErg',
    'Vertical Climber': 'verticalClimber',
    'Outdoor Cycling': 'outdoorCycling',
    'Swimming': 'swimming',
    'Hiking': 'hiking',
    'Jump Rope': 'jumpRope',
    'Jumping Jacks': 'jumpingJacks',
    'High Knees': 'highKnees',
    'Butt Kicks': 'buttKicks',
    'Skaters': 'skaters',
    'Shadow Boxing': 'shadowBoxing',
    'Heavy Bag': 'heavyBag',
    'Step-Ups for Cardio': 'cardioStepUps',
    'Dance Cardio': 'danceCardio',
    'Sled Drag': 'sledDrag',
    'Sprints': 'sprints',
    'Hill Sprints': 'hillSprints',
    'Shuttle Runs': 'shuttleRuns',
    'Stair Sprints': 'stairSprints',
    'Dead Hang': 'deadHang',
    'Farmer Carry': 'farmerCarry',
    'Suitcase Carry': 'suitcaseCarry',
    'Plate Pinch': 'platePinch',
    'Wrist Curl': 'wristCurl',
    'Reverse Wrist Curl': 'reverseWristCurl',
    'Overhead Carry': 'overheadCarry',
    'Front Rack Carry': 'frontRackCarry',
    'Bottoms-Up KB Carry': 'bottomsUpCarry',
    'Towel Hang': 'towelHang',
    'Plank': 'plank',
    'Side Plank': 'sidePlank',
    'Dead Bug': 'deadBug',
    'Bird Dog': 'birdDog',
    'Hanging Knee Raise': 'hangingKneeRaise',
    'Hanging Leg Raise': 'hangingLegRaise',
    'Cable Crunch': 'cableCrunch',
    'Ab Wheel Rollout': 'abWheel',
    'Pallof Press': 'pallofPress',
    'Russian Twist': 'russianTwist',
    'Bicycle Crunch': 'bicycleCrunch',
    'Hollow Hold': 'hollowHold',
    'Reverse Crunch': 'reverseCrunch',
    'Decline Sit-Up': 'declineSitup',
    'V-Up': 'vUp',
    'Hollow Rock': 'hollowRock',
    'Toes to Bar': 'toesToBar',
    'Plank Shoulder Tap': 'shoulderTap',
    'Cable Woodchop': 'woodchop',
    'Landmine Rotation': 'landmineRotation',
    'Stir the Pot': 'stirPot',
    'Body Saw': 'bodySaw',
    'Ab Crunch Machine': 'abMachine',
    'Copenhagen Plank': 'copenhagen',
    'Bear Hold': 'bearHold',
    'Flutter Kicks': 'flutterKicks',
    'Seated March': 'seatedMarch',
    'Standing Calf Raise': 'standingCalf',
    'Seated Calf Raise': 'seatedCalf',
    'Single Leg Calf Raise': 'singleCalf',
    'Leg Press Calf Raise': 'legPressCalf',
    'Donkey Calf Raise': 'donkeyCalf',
    'Tibialis Raise': 'tibialisRaise',
    'Seated DB Calf Raise': 'seatedDbCalf',
    'Single Leg RDL': 'singleRdl',
    'Glute Bridge': 'gluteBridge',
    'Good Morning': 'goodMorning',
    'Lying Leg Curl': 'lyingLegCurl',
    'Seated Leg Curl': 'seatedLegCurl',
    'Nordic Curl': 'nordicCurl',
    'Cable Kickback': 'cableKickback',
    'Hip Abduction': 'hipAbduction',
    'Hip Adduction': 'hipAdduction',
    'KB Swing': 'kbSwing',
    'Cable Pull-Through': 'pullThrough',
    'Sumo Deadlift': 'sumoDeadlift',
    'B-Stance Hip Thrust': 'bStanceThrust',
    'Single Leg Hip Thrust': 'singleThrust',
    'Smith Machine Hip Thrust': 'smithThrust',
    'Single Leg Glute Bridge': 'singleBridge',
    'Frog Pump': 'frogPump',
    'Glute Ham Raise': 'gluteHamRaise',
    'Stability Ball Leg Curl': 'ballCurl',
    'Sliding Leg Curl': 'slidingCurl',
    'Reverse Hyper': 'reverseHyper',
    '45-Degree Hip Extension': 'hipExt45',
    'Banded Lateral Walk': 'lateralWalk',
    'Clamshell': 'clamshell',
    'Fire Hydrant': 'fireHydrant',
    'Donkey Kick': 'donkeyKick',
    'Cable Hip Abduction': 'cableAbduction',
    'Back Squat': 'backSquat',
    'Front Squat': 'frontSquat',
    'Hack Squat': 'hackSquat',
    'Leg Press': 'legPress',
    'Smith Machine Squat': 'smithSquat',
    'Bulgarian Split Squat': 'bulgarian',
    'Walking Lunge': 'walkingLunge',
    'Reverse Lunge': 'reverseLunge',
    'Step-Up': 'stepUp',
    'Leg Extension': 'legExtension',
    'Wall Sit': 'wallSit',
    'Bodyweight Squat': 'bwSquat',
    'Box Squat': 'boxSquat',
    'Pause Squat': 'pauseSquat',
    'Heel-Elevated Goblet Squat': 'heelGoblet',
    'Lateral Lunge': 'lateralLunge',
    'Curtsy Lunge': 'curtsyLunge',
    'Sissy Squat': 'sissySquat',
    'Pendulum Squat': 'pendulumSquat',
    'Belt Squat': 'beltSquat',
    'Single Leg Press': 'singleLegPress',
    'Box Step-Down': 'boxStepDown',
    'Assisted Pistol Squat': 'assistedPistol',
    'Sit-to-Stand': 'sitToStand',
    'Spanish Squat': 'spanishSquat',
    'Triceps Pushdown': 'pushdown',
    'Rope Pushdown': 'ropePushdown',
    'Overhead Triceps Extension': 'overheadExt',
    'Skull Crusher': 'skullCrusher',
    'Close Grip Bench Press': 'closeGripBench',
    'Triceps Dip': 'tricepsDip',
    'Bench Dip': 'benchDip',
    'DB Kickback': 'kickback',
    'JM Press': 'jmPress',
    'Single Arm Cable Pushdown': 'singlePushdown',
    'Cable Overhead Triceps Extension': 'cableOverheadExt',
    'Diamond Push-Up': 'diamondPushup',
    'DB Skull Crusher': 'dbSkullCrusher',
    'Machine Dip': 'machineDip',
    'Tate Press': 'tatePress',
    'Barbell Curl': 'barbellCurl',
    'Hammer Curl': 'hammerCurl',
    'Incline DB Curl': 'inclineCurl',
    'Preacher Curl': 'preacherCurl',
    'Cable Curl': 'cableCurl',
    'Cable Hammer Curl': 'cableHammer',
    'EZ Bar Curl': 'ezCurl',
    'Concentration Curl': 'concentrationCurl',
    'Spider Curl': 'spiderCurl',
    'Bayesian Cable Curl': 'bayesianCurl',
    'Reverse Curl': 'reverseCurl',
    'Zottman Curl': 'zottmanCurl',
    'Drag Curl': 'dragCurl',
    'Machine Preacher Curl': 'machinePreacher',
    'Cross-Body Hammer Curl': 'crossHammer',
    'Band Curl': 'bandCurl',
    'DB Shoulder Press': 'dbShoulderPress',
    'Arnold Press': 'arnoldPress',
    'Machine Shoulder Press': 'machineShoulder',
    'Landmine Press': 'landminePress',
    'Lateral Raise': 'lateralRaise',
    'Cable Lateral Raise': 'cableLateral',
    'Front Raise': 'frontRaise',
    'Rear Delt Fly': 'rearDeltFly',
    'Reverse Pec Deck': 'reversePecDeck',
    'Face Pull': 'facePull',
    'Upright Row': 'uprightRow',
    'DB Shrug': 'dbShrug',
    'Push Press': 'pushPress',
    'Seated DB Lateral Raise': 'seatedLateral',
    'Lean-Away Lateral Raise': 'leanAwayLateral',
    'Y-Raise': 'yRaise',
    'Cable Rear Delt Fly': 'cableRearDelt',
    'Cable External Rotation': 'cableER',
    'Band External Rotation': 'bandER',
    'Band Pull-Apart': 'bandPullApart',
    'Barbell Shrug': 'barbellShrug',
    'Plate Front Raise': 'plateFrontRaise',
    'Half-Kneeling Landmine Press': 'halfKneelLandmine',
    'Z Press': 'zPress',
    'Wall Slide': 'wallSlide',
    'Deadlift': 'deadlift',
    'Pull-Up': 'pullUp',
    'Chin-Up': 'chinUp',
    'Assisted Pull-Up': 'assistedPullUp',
    'Neutral Grip Pulldown': 'neutralPulldown',
    'Single Arm Lat Pulldown': 'singlePulldown',
    'DB Row': 'dbRow',
    'Chest-Supported Row': 'chestRow',
    'Seated Cable Row': 'cableRow',
    'Single Arm Cable Row': 'singleCableRow',
    'T-Bar Row': 'tbarRow',
    'Inverted Row': 'invertedRow',
    'Straight Arm Pulldown': 'straightPulldown',
    'Back Extension': 'backExt',
    'Trap Bar Deadlift': 'trapDeadlift',
    'Rack Pull': 'rackPull',
    'Pendlay Row': 'pendlayRow',
    'Seal Row': 'sealRow',
    'Meadows Row': 'meadowsRow',
    'Machine Row': 'machineRow',
    'Close Grip Pulldown': 'closePulldown',
    'Cable Pullover': 'cablePullover',
    'Chest-Supported T-Bar Row': 'chestTbar',
    'Renegade Row': 'renegadeRow',
    'Scap Pull-Up': 'scapPullUp',
    'Negative Pull-Up': 'negativePullUp',
    'Band Row': 'bandRow',
    'Superman': 'superman',
  };
  // Other names people type for the same exercise.
  const ALIAS = {
    'bench press': 'Barbell Bench Press', 'flat bench press': 'Barbell Bench Press', 'flat bench': 'Barbell Bench Press',
    'incline bench press': 'Incline Barbell Bench Press', 'incline bench': 'Incline Barbell Bench Press', 'decline bench': 'Decline Bench Press',
    'db press': 'DB Bench Press', 'db chest press': 'DB Bench Press', 'incline db bench press': 'Incline DB Press', 'chest press': 'Machine Chest Press',
    'smith bench press': 'Smith Machine Bench Press', 'cable crossover': 'Cable Fly', 'cable chest fly': 'Cable Fly', 'pec fly': 'Pec Deck', 'machine fly': 'Pec Deck',
    'push up': 'Push-Up', 'pushup': 'Push-Up', 'dip': 'Chest Dip', 'dips': 'Chest Dip', 'pullover': 'DB Pullover', 'knee push-up': 'Kneeling Push-Up',
    'rdl': 'Romanian Deadlift', 'lat pull down': 'Lat Pulldown', 'db bicep curl': 'DB Curl', 'bicep curl': 'DB Curl',
    'bent over row': 'Barbell Row', 'barbell bent over row': 'Barbell Row', 'military press': 'Overhead Press', 'barbell overhead press': 'Overhead Press',
    'ohp': 'Overhead Press', 'barbell hip thrust': 'Hip Thrust', 'db goblet squat': 'Goblet Squat', 'db split squat': 'Split Squat',
  };
  const norm = s => String(s || '').toLowerCase().replace(/dumbbells?/g, 'db').replace(/kettlebells?/g, 'kb').replace(/[^a-z0-9]/g, '');
  const NB = {}; Object.entries(BIND).forEach(([n, k]) => { NB[norm(n)] = k; });
  Object.entries(ALIAS).forEach(([a, n]) => { if (BIND[n]) NB[norm(a)] = BIND[n]; });
  const figOf = name => NB[norm(name)] || null;
  return { play, frame, figOf, patterns: Object.keys(P), bound: BIND };
})();
