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
    let h = o.hand || [sho[0] + 22, G - 2]; if (o.ball) h = [o.ball[0] + 6 + o.d[0], G - 30 + o.d[1]];
    return { hip, t: 90 + f, feet: [[ax, G - 4], [ax + 3, G - 4]], foot: 10, hands: [h, [h[0] + 3, h[1]]], elbow: 1 }; };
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
  const both = f => J => f(J.arms[1].wr, 0.45) + f(J.arms[0].wr);
  // lying on a flat bench, head to the left (same frame as 'bench')
  const LIE = { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, elbow: -1, foot: 90 };
  // incline bench (about 35 degrees) and decline bench
  const INC = { hip: [116, 142], t: -125, feet: [[152, G - 2], [156, G - 2]], knee: 1, elbow: -1, foot: 90 };
  const incScene = J => S.seat(118, 150, 34) + S.pad(pt(J.sho, J.hip, -14).map((v, i) => v + [5, 7][i]), [J.hip[0] + 6, J.hip[1] + 6]);
  const DEC = { hip: [122, 128], t: -68, feet: [[148, 158], [151, 158]], knee: 1, elbow: -1, foot: 90 };
  const decScene = J => S.pad(pt(J.sho, J.hip, -12).map((v, i) => v + [3, 8][i]), [J.hip[0] + 10, J.hip[1] + 4]) + legsDown(130, 136) + legsDown(86, 158) + `<circle cx="152" cy="166" r="5" fill="${EQ}"/>` + line([140, 136], [152, 166], 4, EQ);
  // push-up family: body as a straight line from the ankles at angle f (degrees above horizontal)
  const plank = (an, f, hand, extra = {}) => { const hip = [an[0] + LEG * Math.cos(rad(f)), an[1] - LEG * Math.sin(rad(f))];
    return { hip, t: 90 + f, feet: [an, [an[0] + 3, an[1]]], hands: [hand, [hand[0] + 3, hand[1]]], foot: 10, elbow: -1, ...extra }; };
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
    machinePress: { kf: [{ hip: [80, 148], t: 184, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[92, 110]], elbow: -1 },
                         { hip: [80, 148], t: 184, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[124, 108]], elbow: -1 }],
      scene: () => S.seat(84, 154, 34) + S.pad([69, 154], [67, 90]), prop: J => Pr.lever(J.arms[0].wr, [104, 26]), behind: true },
    smithBench: { kf: [{ ...LIE, hands: [[86, 94]] }, { ...LIE, hands: [[88, 126]] }], prop: 'bar', scene: () => S.rails(87) + S.flat() },
    cableFly: { kf: [{ ...flyStance, hands: [[102, 84]], elbow: -1 }, { ...flyStance, hands: [[150, 80]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [26, 64]), scene: () => S.tower(26) },
    lowHighFly: { kf: [{ ...flyStance, t: 174, hands: [[106, 128]], elbow: -1 }, { ...flyStance, t: 174, hands: [[130, 46]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [26, 178]), scene: () => S.tower(26) },
    dbFly: { kf: [{ ...LIE, hands: [[70, 92], [73, 92]], elbow: -1 }, { ...LIE, hands: [[70, 150], [73, 150]], elbow: -1 }],
      prop: both(Pr.dbSide), scene: () => S.flat(70, 150) },
    pecDeck: { kf: [{ hip: [86, 146], t: 182, feet: [[128, G - 2], [132, G - 2]], knee: 1, hands: [[82, 76]], elbow: -1 },
                    { hip: [86, 146], t: 182, feet: [[128, G - 2], [132, G - 2]], knee: 1, hands: [[112, 74]], elbow: -1 }],
      scene: () => S.seat(88, 152, 34) + S.pad([74, 152], [72, 76]) + rect(60, 22, 8, 166, EQ), prop: J => line(J.arms[0].el, J.arms[0].wr, 9, PC, 0.35) },
    inclinePushup: { kf: [plank([44, G - 4], 44, [136, 152]), plank([44, G - 4], 31, [136, 152])], scene: () => S.box(132, 176, 152) },
    chestDip: { kf: [{ hip: [92, 100], t: 166, feet: [[62, 138], [65, 140]], knee: 1, hands: [[110, 103]], elbow: -1, foot: 15 },
                     { hip: [77, 124], t: 148, feet: [[44, 158], [47, 160]], knee: 1, hands: [[110, 103]], elbow: -1, foot: 15 }],
      scene: () => S.dipBar(98, 126, 106), noFloor: false },
    floorPress: { kf: [{ hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: [[72, 134]], elbow: -1 },
                       { hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: [[86, 158]], elbow: -1 }], prop: 'bar' },
    dbPullover: { kf: [{ ...LIE, arms: [[180, 186]] }, { ...LIE, arms: [[252, 258]] }], prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.flat(64, 150) },
    singleDbPress: { kf: [{ ...LIE, hands: [[76, 92], [88, 134]] }, { ...LIE, hands: [[90, 132], [88, 134]] }], prop: J => Pr.dbEnd(J.arms[0].wr), scene: () => S.flat() },
    inclineCableFly: { kf: [{ ...INC, hands: [[80, 68], [83, 68]] }, { ...INC, hands: [[72, 150], [75, 150]] }],
      prop: J => Pr.cable(J.arms[0].wr, [58, G - 2]), scene: J => S.tower(30) + incScene(J) },
    declinePushup: { kf: [plank([44, 148], 5, [158, G - 1]), plank([44, 148], -6, [158, G - 1])], scene: () => S.box(22, 60, 152) },
    deficitPushup: { kf: [plank([44, G - 4], 27, [150, 176]), plank([44, G - 4], 13, [150, 176])], scene: () => rect(140, 176, 22, 12, EQ) },
    kneelingPushup: { kf: [kneel([78, G - 4], 35, [150, G - 1]), kneel([78, G - 4], 15, [150, G - 1])] },
    wallPushup: { kf: [plank([90, G - 2], 72, [172, 96], { foot: 70 }), plank([90, G - 2], 60, [172, 96], { foot: 70 })], scene: () => S.wall(174) },
    closePushup: { kf: [plank([44, G - 4], 25, [144, G - 1]), plank([44, G - 4], 8, [144, G - 1])] },
    inclineMachine: { kf: [{ hip: [82, 146], t: 200, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[84, 113]], elbow: -1 },
                           { hip: [82, 146], t: 200, feet: [[126, G - 2], [130, G - 2]], knee: 1, hands: [[103, 68]], elbow: -1 }],
      scene: () => S.seat(84, 152, 34) + S.pad([70, 152], [52, 98]), prop: J => Pr.lever(J.arms[0].wr, [158, 150]), behind: true },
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
    dbRow: { kf: [{ hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], hands: [[126, 168], [130, 151]], elbow: [1, -1] },
                  { hip: [80, 128], t: 100, feet: [[88, G - 2], [44, 147]], knee: [1, 1], foot: [90, 180], hands: [[110, 132], [130, 151]], elbow: [1, -1] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: () => S.flat(34, 140, 152) },
    chestRow: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, hands: [[121, 144], [124, 144]], elbow: 1 },
                     { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, hands: [[106, 110], [109, 110]], elbow: 1 }],
      prop: both(Pr.dbSide), scene: J => S.pad(add(J.hip, [8, 8]), add(J.sho, [6, 9])) + line([J.hip[0] + 10, J.hip[1] + 10], [J.hip[0] + 10, G], 4, EQ) },
    cableRow: { kf: [{ hip: [66, 160], t: 160, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[134, 124]], elbow: -1 },
                     { hip: [66, 160], t: 184, feet: [[130, 168], [134, 168]], knee: 1, foot: 170, hands: [[90, 128]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [162, 150]), scene: () => S.seat(60, 166, 60) + rect(136, 140, 6, 40, EQ) + rect(158, 130, 8, 58, EQ) },
    singleCableRow: { kf: [{ hip: [92, HS + 2], t: 172, feet: [[108, G - 2], [78, G - 2]], hands: [[146, 96], [104, 116]], elbow: -1 },
                           { hip: [92, HS + 2], t: 180, feet: [[108, G - 2], [78, G - 2]], hands: [[100, 108], [104, 116]], elbow: -1 }],
      prop: J => Pr.cable(J.arms[0].wr, [172, 96]), scene: () => S.tower(176) },
    tbarRow: { kf: [{ hip: [84, HS + 10], t: 116, feet: F, hands: [[124, 170]] }, { hip: [84, HS + 10], t: 116, feet: F, hands: [[114, 136]], elbow: 1 }],
      prop: J => line([24, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt([24, G - 1], J.arms[0].wr, 70), 10) },
    invertedRow: { kf: [{ ...plank([44, G - 4], 8, [156, 120]), foot: 175, elbow: -1 }, { ...plank([44, G - 4], 24, [156, 120]), foot: 175, elbow: -1 }],
      scene: () => line([120, 120], [176, 120], 5, EQ) + line([170, 120], [170, G], 4, EQ) },
    straightPulldown: { kf: [{ hip: [92, HS + 4], t: 160, feet: F, arms: [[150, 156]] }, { hip: [92, HS + 4], t: 160, feet: F, arms: [[22, 26]] }],
      prop: J => Pr.cable(J.arms[0].wr, [170, 28]), scene: () => S.tower(174) },
    backExt: { kf: [{ hip: [109, 127], t: 135, feet: [[60, 176], [63, 176]], foot: 30, hands: 'head' }, { hip: [109, 127], t: 30, feet: [[60, 176], [63, 176]], foot: 30, hands: 'head' }],
      scene: () => line([106, 140], [124, 122], 9, EQ) + line([118, 135], [118, G], 4, EQ) + line([54, 186], [70, 176], 5, EQ) + line([70, 176], [118, 140], 3, EQ) },
    trapDeadlift: { kf: [{ ...STAND, hands: 'hang' }, { hip: [80, 146], t: 140, feet: F, hands: [[98, 172]] }],
      prop: J => { const w = J.arms[0].wr; return line([w[0] - 26, w[1] + 3], [w[0] + 26, w[1] + 3], 4, PC) + line([w[0] - 2, w[1] - 3], [w[0] + 2, w[1] + 3], 5, PC) + `<circle cx="${(w[0] - 26).toFixed(1)}" cy="${(w[1] + 3).toFixed(1)}" r="10" fill="none" stroke="${PC}" stroke-width="4"/>`; } },
    rackPull: { kf: [{ ...STAND }, { hip: [86, 126], t: 140, feet: F, hands: [[110, 144]] }], prop: 'bar', scene: () => line([126, 60], [126, G], 4, EQ) + line([110, 156], [134, 156], 5, EQ) },
    pendlayRow: { kf: [{ hip: [76, 128], t: 95, feet: F, hands: [[122, 176]] }, { hip: [76, 128], t: 95, feet: F, hands: [[108, 132]], elbow: 1 }], prop: 'bar' },
    sealRow: { kf: [{ hip: [86, 110], t: 90, feet: [[16, 112], [18, 112]], foot: 0, hands: [[132, 158]], noFloor: false }, { hip: [86, 110], t: 90, feet: [[16, 112], [18, 112]], foot: 0, hands: [[120, 130]], elbow: 1 }],
      prop: 'bar', scene: () => rect(14, 116, 128, 7, EQ) + legsDown(26, 123) + legsDown(130, 123) },
    meadowsRow: { kf: [{ hip: [88, HS + 6], t: 112, feet: [[104, G - 2], [70, G - 2]], hands: [[130, 162], [118, 140]] }, { hip: [88, HS + 6], t: 112, feet: [[104, G - 2], [70, G - 2]], hands: [[118, 126], [118, 140]], elbow: 1 }],
      prop: J => line([176, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt([176, G - 1], J.arms[0].wr, 64), 10) },
    machineRow: { kf: [{ hip: [84, 148], t: 176, feet: [[124, G - 2], [128, G - 2]], knee: 1, hands: [[130, 108]], elbow: -1 },
                       { hip: [84, 148], t: 180, feet: [[124, G - 2], [128, G - 2]], knee: 1, hands: [[96, 112]], elbow: -1 }],
      scene: () => S.seat(84, 154, 34) + line([102, 94], [102, 126], 8, EQ) + line([102, 126], [102, G], 4, EQ), prop: J => Pr.lever(J.arms[0].wr, [150, 172]), behind: true },
    closePulldown: { kf: [{ hip: [88, 146], t: 186, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[100, 48]], elbow: -1 },
                          { hip: [88, 146], t: 200, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 98]], elbow: -1 }],
      prop: J => line([J.arms[0].wr[0] - 5, J.arms[0].wr[1]], [J.arms[0].wr[0] + 5, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [100, 8], 1.5, PC), scene: 'pulldown' },
    cablePullover: { kf: [{ hip: [88, HS + 6], t: 136, feet: F, arms: [[168, 172]] }, { hip: [88, HS + 6], t: 136, feet: F, arms: [[42, 46]] }],
      prop: J => rope(J.arms[0].wr, [170, 30]), scene: () => S.tower(174) },
    chestTbar: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, hands: [[121, 144]], elbow: 1 },
                      { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, hands: [[106, 110]], elbow: 1 }],
      prop: J => line([176, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt([176, G - 1], J.arms[0].wr, 30), 10),
      scene: J => S.pad(add(J.hip, [8, 8]), add(J.sho, [6, 9])) + line([J.hip[0] + 10, J.hip[1] + 10], [J.hip[0] + 10, G], 4, EQ) },
    renegadeRow: { kf: [{ ...plank([40, G - 4], 25, [146, G - 7]), hands: [[146, G - 7], [149, G - 7]] }, { ...plank([40, G - 4], 25, [146, G - 7]), hands: [[128, 150], [149, G - 7]], elbow: [1, -1] }],
      prop: both(Pr.dbSide) },
    scapPullUp: { kf: [{ hip: [98, 128], t: 178, feet: [[86, 180], [89, 182]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]] },
                       { hip: [98, 119], t: 178, feet: [[86, 171], [89, 173]], knee: 1, foot: 30, hands: [[100, 30], [103, 30]] }], scene: () => bar(30) },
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
    machineShoulder: { kf: [{ ...SEAT, hands: [[98, 98]] }, { ...SEAT, hands: [[94, 58]] }], prop: J => Pr.lever(J.arms[0].wr, [140, 152]), scene: seatBack, behind: true },
    landminePress: { kf: [{ hip: [92, HS + 2], t: 172, feet: [[110, G - 2], [76, G - 2]], hands: [[108, 80]] }, { hip: [92, HS + 2], t: 168, feet: [[110, G - 2], [76, G - 2]], hands: [[140, 48]] }],
      prop: J => line([20, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt(J.arms[0].wr, [20, G - 1], 16), 10) },
    lateralRaise: { view: 'front', kf: [{ ...FS, arms: [[-6, -4], [6, 4]] }, { ...FS, arms: [[-86, -80], [86, 80]] }], prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr) },
    cableLateral: { view: 'front', kf: [{ ...FS, arms: [[-10, -6], [-4, -8]] }, { ...FS, arms: [[-10, -6], [84, 80]] }],
      prop: J => Pr.cable(J.arms[1].wr, [30, 180]), scene: () => S.tower(26) },
    frontRaise: { kf: [{ ...STAND, arms: [[8, 10]] }, { ...STAND, arms: [[94, 98]] }], prop: J => Pr.dbSide(J.arms[0].wr) },
    rearDeltFly: { view: 'front', kf: [{ ...FS, hip: [100, 124], tl: 0.45, arms: [[-4, 4], [4, -4]] }, { ...FS, hip: [100, 124], tl: 0.45, arms: [[-88, -84], [88, 84]] }], prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr) },
    reversePecDeck: { view: 'front', kf: [{ ...FSEAT, arms: [[-20, -10, 0.3, 0.3], [20, 10, 0.3, 0.3]] }, { ...FSEAT, arms: [[-90, -88], [90, 88]] }],
      scene: () => S.seat(100, 152, 50) },
    facePull: { kf: [{ hip: [90, HS + 2], t: 186, feet: [[104, G - 2], [80, G - 2]], hands: [[142, 64]], elbow: 1 }, { hip: [90, HS + 2], t: 186, feet: [[104, G - 2], [80, G - 2]], hands: [[94, 56]], elbow: 1 }],
      prop: J => rope(J.arms[0].wr, [174, 62]), scene: () => S.tower(178) },
    uprightRow: { kf: [{ ...STAND }, { ...STAND, hands: [[104, 88]], elbow: 1 }], prop: 'bar' },
    dbShrug: { kf: [{ ...STAND, sho: [97, 73] }, { ...STAND, sho: [97, 65] }], prop: both(Pr.dbSide) },
    pushPress: { kf: [{ ...STAND, hands: [[s0[0] + 12, s0[1] - 8]] }, { hip: [95, HS + 10], t: 180, feet: F, hands: [[s0[0] + 10, s0[1] + 2]] },
                      { ...STAND, hands: [[s0[0] + 1, s0[1] - 49]] }], prop: 'bar' },
    seatedLateral: { view: 'front', kf: [{ ...FSEAT, arms: [[-6, -4], [6, 4]] }, { ...FSEAT, arms: [[-86, -80], [86, 80]] }],
      prop: J => Pr.dbEnd(J.arms[0].wr) + Pr.dbEnd(J.arms[1].wr), scene: () => S.seat(100, 152, 50) },
    leanAwayLateral: { view: 'front', kf: [{ ...FS, hip: [104, 119], t: 166, arms: [[-63, -63], [8, 4]] }, { ...FS, hip: [104, 119], t: 166, arms: [[-63, -63], [84, 78]] }],
      prop: J => Pr.dbEnd(J.arms[1].wr), scene: () => line([46, 20], [46, G], 5, EQ) },
    yRaise: { kf: [{ hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[2, 4]] }, { hip: [88, 126], t: 135, feet: [[62, G - 2], [65, G - 2]], knee: 1, arms: [[150, 152]] }],
      prop: J => Pr.dbSide(J.arms[0].wr), scene: J => S.pad(add(J.hip, [8, 8]), add(J.sho, [6, 9])) + line([J.hip[0] + 10, J.hip[1] + 10], [J.hip[0] + 10, G], 4, EQ) },
    cableRearDelt: { view: 'front', kf: [{ ...FS, arms: [[40, 60, 0.6, 0.5], [-40, -60, 0.6, 0.5]] }, { ...FS, arms: [[-90, -88], [90, 88]] }],
      prop: J => Pr.cable(J.arms[0].wr, [174, 74]) + Pr.cable(J.arms[1].wr, [26, 74]), scene: () => S.tower(22) + S.tower(178) },
    cableER: { view: 'front', kf: [{ ...FS, arms: [[-4, -8], [4, -88, 0.85]] }, { ...FS, arms: [[-4, -8], [4, -30, 0.15]] }, { ...FS, arms: [[-4, -8], [6, 88, 0.85]] }],
      prop: J => Pr.cable(J.arms[1].wr, [26, 140]), scene: () => S.tower(22) },
    bandER: { view: 'front', kf: [{ ...FS, arms: [[2, 60, 0.45], [-2, -60, 0.45]] }, { ...FS, arms: [[4, -60, 0.8], [-4, 60, 0.8]] }],
      prop: J => line(J.arms[0].wr, J.arms[1].wr, 2.5, PC) },
    bandPullApart: { view: 'front', kf: [{ ...FS, arms: [[-30, -20, 0.3, 0.3], [30, 20, 0.3, 0.3]] }, { ...FS, arms: [[-90, -90], [90, 90]] }],
      prop: J => line(J.arms[0].wr, J.arms[1].wr, 2.5, PC) },
    barbellShrug: { kf: [{ ...STAND, sho: [97, 73], hands: [[104, 122]] }, { ...STAND, sho: [97, 65], hands: [[104, 114]] }], prop: 'bar' },
    plateFrontRaise: { kf: [{ ...STAND, arms: [[16, 18]] }, { ...STAND, arms: [[96, 100]] }], prop: J => Pr.plate(J.arms[0].wr, 11) },
    halfKneelLandmine: { kf: [{ hip: [90, 148], t: 176, feet: [[126, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[106, 108]] },
                              { hip: [90, 148], t: 172, feet: [[126, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[136, 76]] }],
      prop: J => line([20, G - 1], J.arms[0].wr, 4, PC) + Pr.plate(pt(J.arms[0].wr, [20, G - 1], 16), 10) },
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
    crossHammer: { view: 'front', kf: [{ ...FS, hands: [[86, 120], [114, 120]], elbow: [-1, 1] }, { ...FS, hands: [[86, 120], [94, 82]], elbow: [-1, 1] }],
      prop: J => Pr.dbEnd(J.arms[1].wr) + Pr.dbEnd(J.arms[0].wr) },
    bandCurl: { kf: [{ ...STAND, arms: [[4, 6]] }, { ...STAND, arms: [[10, 158]] }], prop: J => line([102, G - 2], J.arms[0].wr, 2.5, PC) },
    // ----- triceps -----
    pushdown: { kf: [{ ...STAND, t: 176, arms: [[8, 150]] }, { ...STAND, t: 176, arms: [[8, 8]] }],
      prop: J => line([J.arms[0].wr[0] - 6, J.arms[0].wr[1]], [J.arms[0].wr[0] + 6, J.arms[0].wr[1]], 4, PC) + line(J.arms[0].wr, [150, 30], 1.5, PC), scene: () => S.tower(154) + line([150, 30], [154, 30], 4, EQ) },
    ropePushdown: { kf: [{ ...STAND, t: 172, arms: [[10, 146]] }, { ...STAND, t: 172, arms: [[10, -2]] }],
      prop: J => rope(J.arms[0].wr, [150, 30]), scene: () => S.tower(154) },
    overheadExt: { kf: [{ ...STAND, arms: [[176, 340]] }, { ...STAND, arms: [[176, 178]] }], prop: J => Pr.dbEnd(J.arms[0].wr) },
    skullCrusher: { kf: [{ ...LIE, arms: [[186, 186]] }, { ...LIE, arms: [[192, 262]] }], prop: 'bar', scene: () => S.flat() },
    closeGripBench: { kf: [{ ...LIE, hands: [[80, 90]] }, { ...LIE, hands: [[96, 128]] }], prop: J => line([J.arms[0].wr[0] - 1, J.arms[0].wr[1] - 5], [J.arms[0].wr[0] + 1, J.arms[0].wr[1] + 5], 3, PC) + Pr.plate(J.arms[0].wr, 11), scene: () => S.flat() },
    tricepsDip: { kf: [{ hip: [100, 102], t: 180, feet: [[86, 160], [89, 161]], knee: 1, hands: [[104, 104]], elbow: -1, foot: 30 },
                       { hip: [98, 126], t: 176, feet: [[82, 182], [85, 183]], knee: 1, hands: [[104, 104]], elbow: -1, foot: 30 }], scene: () => S.dipBar(92, 120, 107) },
    benchDip: { kf: [{ hip: [84, 146], t: 184, feet: [[146, G - 3], [149, G - 3]], foot: 180, hands: [[72, 148]], elbow: 1 }, { hip: [84, 170], t: 182, feet: [[146, G - 3], [149, G - 3]], foot: 180, hands: [[72, 148]], elbow: 1 }],
      scene: () => S.flat(28, 76, 150) },
    kickback: { kf: [{ hip: [86, HS + 10], t: 112, feet: F, arms: [[-68, 0]] }, { hip: [86, HS + 10], t: 112, feet: F, arms: [[-68, -68]] }], prop: J => Pr.dbSide(J.arms[0].wr) },
    jmPress: { kf: [{ ...LIE, hands: [[80, 90]] }, { ...LIE, hands: [[78, 118]], elbow: 1 }], prop: 'bar', scene: () => S.flat() },
    singlePushdown: { kf: [{ ...STAND, t: 176, arms: [[8, 152], [4, 4]] }, { ...STAND, t: 176, arms: [[8, 6], [4, 4]] }],
      prop: J => Pr.cable(J.arms[0].wr, [150, 30]), scene: () => S.tower(154) },
    cableOverheadExt: { kf: [{ hip: [92, HS + 2], t: 160, feet: [[108, G - 2], [76, G - 2]], arms: [[160, 330]] }, { hip: [92, HS + 2], t: 160, feet: [[108, G - 2], [76, G - 2]], arms: [[160, 162]] }],
      prop: J => rope(J.arms[0].wr, [28, 120]), scene: () => S.tower(24) },
    diamondPushup: { kf: [plank([44, G - 4], 25, [142, G - 1]), plank([44, G - 4], 10, [142, G - 1])] },
    dbSkullCrusher: { kf: [{ ...LIE, arms: [[184, 182], [188, 186]] }, { ...LIE, arms: [[190, 258], [194, 262]] }], prop: both(Pr.dbEnd), scene: () => S.flat() },
    machineDip: { kf: [{ ...SEAT, hands: [[96, 116]], elbow: -1 }, { ...SEAT, hands: [[92, 150]], elbow: -1 }], prop: J => Pr.lever(J.arms[0].wr, [140, 168]), scene: seatBack, behind: true },
    tatePress: { kf: [{ ...LIE, hands: [[78, 92], [81, 92]] }, { ...LIE, hands: [[92, 134], [95, 134]], elbow: 1 }], prop: both(Pr.dbSide), scene: () => S.flat() },
    // ----- quads -----
    backSquat: { kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [76, 152], t: 140, feet: F, hands: [[101, 122]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-7, -1]), 11) },
    frontSquat: { kf: [{ ...STAND, hands: [[106, 70]], elbow: -1 }, { hip: [80, 150], t: 162, feet: F, hands: [[104, 104]], elbow: -1 }], prop: J => Pr.plate(add(J.sho, [6, -2]), 11) },
    hackSquat: { kf: [{ hip: [84, 116], t: 200, feet: [[118, 176], [121, 176]], foot: 100, hands: [[76, 82]], elbow: 1 }, { hip: [104, 150], t: 196, feet: [[118, 176], [121, 176]], foot: 100, hands: [[98, 114]], elbow: 1 }],
      scene: J => S.pad(add(J.hip, [-7, 4]), add(J.sho, [-8, 0])) + line([100, 182], [140, 172], 6, EQ) + line([40, 40], [112, 182], 3, EQ, 0.6) },
    legPress: { kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 140, hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[110, 128], [113, 128]], knee: 1, foot: 140, hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].ank, [-14, -14]), add(J.legs[0].ank, [14, 14]), 6, EQ) },
    smithSquat: { kf: [{ ...STAND, feet: [[106, G - 2], [110, G - 2]], hands: [[92, 78]], elbow: 1 }, { hip: [72, 150], t: 146, feet: [[106, G - 2], [110, G - 2]], hands: [[94, 116]], elbow: 1 }],
      prop: J => Pr.plate(add(J.sho, [-7, -1]), 11), scene: () => S.rails(95) },
    bulgarian: { kf: [{ hip: [88, 120], t: 178, feet: [[118, G - 2], [48, 147]], foot: [90, 200], hands: 'hang' }, { hip: [86, 150], t: 172, feet: [[118, G - 2], [48, 147]], foot: [90, 200], hands: 'hang' }],
      prop: 'db2', scene: () => S.box(28, 62, 150) },
    walkingLunge: { period: 3200, kf: [{ ...STAND }, { hip: [92, 148], t: 176, feet: [[124, G - 2], [62, G - 3]], foot: [90, 160] }, { ...STAND }, { hip: [92, 148], t: 176, feet: [[62, G - 3], [124, G - 2]], foot: [160, 90] }], prop: 'db2' },
    reverseLunge: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]] }, { hip: [100, 148], t: 176, feet: [[66, G - 3], [128, G - 2]], foot: [160, 90] }] },
    stepUp: { kf: [{ hip: [100, 124], t: 172, feet: [[126, 148], [88, G - 2]], foot: 90 }, { hip: [124, 80], t: 180, feet: [[126, 148], [130, 148]], foot: 90 }], prop: 'db2', scene: () => S.box(108, 160, 150) },
    legExtension: { kf: [{ hip: [84, 148], t: 186, feet: [[118, 182], [121, 182]], knee: 1, foot: 90, hands: [[90, 152]] }, { hip: [84, 148], t: 186, feet: [[152, 146], [155, 146]], knee: 1, foot: 180, hands: [[90, 152]] }],
      scene: () => S.seat(90, 154, 40) + S.pad([72, 154], [70, 100]), prop: J => `<circle cx="${(J.legs[0].ank[0] + 2).toFixed(1)}" cy="${(J.legs[0].ank[1] - 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    wallSit: { period: 3000, kf: [{ hip: [70, 150], sho: [68, 104], feet: [[106, G - 2], [109, G - 2]], knee: 1, hands: [[96, 146]] }, { hip: [70, 150], sho: [68, 103], feet: [[106, G - 2], [109, G - 2]], knee: 1, hands: [[96, 145]] }], scene: () => S.wall(56) },
    bwSquat: { kf: [{ ...STAND, arms: [[60, 70]] }, { hip: [80, 150], t: 155, feet: F, arms: [[96, 94]] }] },
    boxSquat: { kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [72, 146], t: 142, feet: F, hands: [[97, 116]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-7, -1]), 11), scene: () => S.box(46, 80, 152) },
    pauseSquat: { period: 3400, kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [76, 152], t: 140, feet: F, hands: [[101, 122]], elbow: 1 }, { hip: [76, 153], t: 140, feet: F, hands: [[101, 123]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-7, -1]), 11) },
    heelGoblet: { kf: [{ ...STAND, feet: [[100, G - 7], [104, G - 7]], foot: 100, hands: [[s0[0] + 18, s0[1] + 6]] }, { hip: [82, 152], t: 162, feet: [[100, G - 7], [104, G - 7]], foot: 100, hands: [[118, 116]] }],
      prop: 'db1', scene: () => `<polygon points="94,${G} 118,${G} 118,${G - 7} 94,${G - 3}" fill="${EQ}"/>` },
    lateralLunge: { view: 'front', kf: [{ ...FS, feet: [[68, G - 2], [132, G - 2]], hip: [100, 112], hands: [[96, 108], [104, 108]] }, { ...FS, feet: [[68, G - 2], [132, G - 2]], hip: [118, 142], t: 172, hands: [[118, 128], [126, 128]], knee: [-1, 1] }] },
    curtsyLunge: { view: 'front', kf: [{ ...FS, hands: [[94, 108], [106, 108]] }, { ...FS, feet: [[88, G - 2], [74, G - 8]], hip: [96, 146], hands: [[92, 128], [104, 128]], knee: [-1, -1] }] },
    sissySquat: { kf: [{ ...STAND, hands: [[140, 100]] }, { hip: [100, 152], t: 206, feet: [[104, G - 4], [107, G - 4]], foot: 60, hands: [[140, 100]] }], scene: () => line([144, 60], [144, G], 4, EQ) },
    pendulumSquat: { kf: [{ hip: [88, 116], t: 190, feet: [[114, 178], [117, 178]], foot: 96, hands: [[82, 72]], elbow: 1 }, { hip: [96, 152], t: 196, feet: [[114, 178], [117, 178]], foot: 96, hands: [[88, 108]], elbow: 1 }],
      scene: J => S.pad(add(J.hip, [-7, 2]), add(J.sho, [-8, -2])) + line([96, 182], [136, 178], 6, EQ) + line(add(J.sho, [-8, -2]), [60, 20], 3, EQ, 0.6) },
    beltSquat: { kf: [{ ...STAND, hip: [96, 92], feet: [[96, 160], [100, 160]], hands: [[138, 84]] }, { hip: [78, 124], t: 168, feet: [[96, 160], [100, 160]], hands: [[138, 84]] }],
      prop: J => line(J.hip, [J.hip[0] + 4, 176], 2, PC) + Pr.plate([J.hip[0] + 4, 176], 8), scene: () => S.box(70, 92, 162) + S.box(106, 128, 162) + line([142, 76], [142, G], 4, EQ) },
    singleLegPress: { kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [100, 158]], knee: 1, foot: [140, 90], hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[110, 128], [100, 158]], knee: 1, foot: [140, 90], hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].ank, [-14, -14]), add(J.legs[0].ank, [14, 14]), 6, EQ) },
    boxStepDown: { kf: [{ hip: [98, 80], t: 180, feet: [[102, 148], [112, 140]], foot: 90, arms: [[70, 80]] }, { hip: [88, 112], t: 166, feet: [[102, 148], [134, G - 2]], foot: 90, arms: [[96, 94]] }], scene: () => S.box(76, 116, 150) },
    assistedPistol: { kf: [{ ...STAND, feet: [[100, G - 2], [112, 176]], hands: [[150, 70]] }, { hip: [80, 162], t: 158, feet: [[100, G - 2], [148, 160]], foot: [90, 160], hands: [[150, 70]] }],
      prop: J => line([150, 10], J.arms[0].wr, 2, PC), scene: () => line([140, 10], [160, 10], 4, EQ) },
    sitToStand: { kf: [{ hip: [76, 148], t: 168, feet: F, knee: 1, arms: [[70, 80]] }, { ...STAND, arms: [[60, 70]] }], scene: () => S.seat(70, 154, 36) + S.pad([54, 154], [52, 106]) },
    spanishSquat: { kf: [{ ...STAND, arms: [[70, 80]] }, { hip: [84, 150], t: 176, feet: F, arms: [[90, 90]] }], prop: J => line(J.legs[0].knee, [164, 148], 3, PC), scene: () => line([166, 60], [166, G], 5, EQ) },
    // ----- glutes & hamstrings -----
    singleRdl: { kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]] }, { hip: [92, HS + 4], t: 96, feet: [[100, G - 2], [24, 116]], foot: [90, 10] }], prop: 'db2' },
    gluteBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[88, 90]] }, { hip: [94, 150], sho: [48, G - 8], feet: [[126, G - 2], [129, G - 2]], knee: 1, arms: [[86, 90]] }] },
    goodMorning: { kf: [{ ...STAND, hands: [[92, 78]], elbow: 1 }, { hip: [84, HS + 4], t: 100, feet: F, hands: [[124, 116]], elbow: 1 }], prop: J => Pr.plate(add(J.sho, [-4, -6]), 11) },
    lyingLegCurl: { kf: [{ hip: [100, 140], t: -90, feet: [[168, 142], [170, 142]], knee: -1, foot: 90, hands: [[46, 152]] }, { hip: [100, 140], t: -90, feet: [[128, 106], [130, 106]], knee: -1, foot: 180, hands: [[46, 152]] }],
      scene: () => S.flat(40, 140, 146), prop: J => `<circle cx="${(J.legs[0].ank[0] + 1).toFixed(1)}" cy="${(J.legs[0].ank[1] - 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    seatedLegCurl: { kf: [{ hip: [84, 148], t: 186, feet: [[152, 146], [155, 146]], knee: 1, foot: 180, hands: [[90, 152]] }, { hip: [84, 148], t: 186, feet: [[116, 182], [119, 182]], knee: 1, foot: 90, hands: [[90, 152]] }],
      scene: () => S.seat(90, 154, 40) + S.pad([72, 154], [70, 100]) + line([104, 136], [118, 136], 6, EQ), prop: J => `<circle cx="${(J.legs[0].ank[0] - 2).toFixed(1)}" cy="${(J.legs[0].ank[1] + 6).toFixed(1)}" r="5" fill="${PC}"/>` },
    nordicCurl: { period: 3600, kf: [nordic(180), nordic(152), nordic(126), nordic(108)], scene: () => line([46, G - 8], [62, G - 8], 6, EQ) },
    cableKickback: { kf: [{ hip: [96, HS + 2], t: 160, feet: [[96, G - 2], [104, G - 2]], hands: [[146, 96]] }, { hip: [96, HS + 2], t: 156, feet: [[36, 140], [104, G - 2]], foot: [10, 90], hands: [[146, 96]] }],
      prop: J => Pr.cable(J.legs[0].ank, [150, G - 4]), scene: () => S.tower(154) },
    hipAbduction: { view: 'front', kf: [{ ...FSEAT, feet: [[90, G - 2], [110, G - 2]], arms: [[-10, 10], [10, -10]] }, { ...FSEAT, feet: [[56, G - 2], [144, G - 2]], arms: [[-10, 10], [10, -10]] }],
      scene: () => S.seat(100, 152, 50), prop: J => line(add(J.legs[0].knee, [-6, -6]), add(J.legs[0].knee, [-6, 8]), 6, EQ) + line(add(J.legs[1].knee, [6, -6]), add(J.legs[1].knee, [6, 8]), 6, EQ) },
    hipAdduction: { view: 'front', kf: [{ ...FSEAT, feet: [[56, G - 2], [144, G - 2]], arms: [[-10, 10], [10, -10]] }, { ...FSEAT, feet: [[92, G - 2], [108, G - 2]], arms: [[-10, 10], [10, -10]] }],
      scene: () => S.seat(100, 152, 50), prop: J => line(add(J.legs[0].knee, [6, -6]), add(J.legs[0].knee, [6, 8]), 6, EQ) + line(add(J.legs[1].knee, [-6, -6]), add(J.legs[1].knee, [-6, 8]), 6, EQ) },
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
    singleBridge: { kf: [{ hip: [92, G - 6], sho: [48, G - 6], feet: [[126, G - 2], [150, 140]], knee: 1, foot: [90, 180], hands: [[74, G - 2]] }, { hip: [94, 152], sho: [48, G - 8], feet: [[126, G - 2], [160, 124]], knee: 1, foot: [90, 180], hands: [[74, G - 2]] }] },
    frogPump: { kf: [{ hip: [90, G - 6], sho: [46, G - 6], feet: [[108, G - 3], [110, G - 3]], knee: 1, foot: 60, hands: [[70, G - 2]] }, { hip: [92, 164], sho: [46, G - 8], feet: [[108, G - 3], [110, G - 3]], knee: 1, foot: 60, hands: [[70, G - 2]] }] },
    gluteHamRaise: { period: 3400, kf: [ghr(180), ghr(134), ghr(96)], scene: () => rect(84, 144, 30, 7, EQ) + line([99, 151], [99, G], 4, EQ) + line([58, 134], [58, G], 4, EQ) + line([52, 134], [66, 134], 6, EQ) },
    ballCurl: { kf: [{ hip: [98, 168], sho: [50, G - 6], feet: [[154, 160], [157, 160]], knee: 1, foot: 160, hands: [[72, G - 2]] }, { hip: [98, 150], sho: [50, G - 8], feet: [[124, 160], [127, 160]], knee: 1, foot: 160, hands: [[72, G - 2]] }],
      prop: J => `<circle cx="${(J.legs[0].ank[0] + 2).toFixed(1)}" cy="${(J.legs[0].ank[1] + 13).toFixed(1)}" r="14" fill="none" stroke="${PC}" stroke-width="3.5"/>` },
    slidingCurl: { kf: [{ hip: [98, 176], sho: [50, G - 6], feet: [[156, G - 4], [159, G - 4]], knee: 1, foot: 160, hands: [[72, G - 2]] }, { hip: [98, 152], sho: [50, G - 8], feet: [[118, G - 4], [121, G - 4]], knee: 1, foot: 160, hands: [[72, G - 2]] }],
      prop: J => rect(J.legs[0].ank[0] - 6, G - 2, 14, 3, PC) },
    reverseHyper: { kf: [{ hip: [104, 112], t: -90, feet: [[108, 180], [111, 180]], foot: 90, hands: [[50, 128]] }, { hip: [104, 112], t: -90, feet: [[172, 116], [174, 116]], foot: 90, hands: [[50, 128]] }],
      scene: () => rect(44, 118, 64, 7, EQ) + line([76, 125], [76, G], 4, EQ) + line([48, 126], [48, 140], 4, EQ), prop: J => line(J.legs[0].ank, [110, G - 2], 2, PC) },
    hipExt45: { kf: [{ hip: [109, 127], t: 135, feet: [[60, 176], [63, 176]], foot: 30, arms: [[-25, 145]] }, { hip: [109, 127], t: 40, feet: [[60, 176], [63, 176]], foot: 30, arms: [[-120, 50]] }],
      scene: () => line([106, 140], [124, 122], 9, EQ) + line([118, 135], [118, G], 4, EQ) + line([54, 186], [70, 176], 5, EQ) + line([70, 176], [118, 140], 3, EQ) },
    lateralWalk: { view: 'front', kf: [{ ...FS, hip: [96, 126], feet: [[76, G - 2], [116, G - 2]], hands: [[90, 120], [102, 120]] }, { ...FS, hip: [110, 126], feet: [[76, G - 2], [146, G - 2]], hands: [[104, 120], [116, 120]] }],
      prop: J => line(J.legs[0].knee, J.legs[1].knee, 3, PC) },
    clamshell: { draw: u => { const c = 'var(--stk-ink, #1c2030)', y = G - 7, hip = [104, y], sho = [58, y], head = [42, y - 2];
      const kb = [124, y + 2], ank = [104, y + 3], kt = [124 - 12 * u, y - 4 - 34 * u];
      return line(hip, kb, 5, c, 0.4) + line(kb, ank, 5, c, 0.4) + line(hip, sho, 6, c) + `<circle cx="${head[0]}" cy="${head[1]}" r="8" fill="${c}"/>` + line(sho, [72, y - 14], 4.5, c) + line([72, y - 14], [52, y - 12], 4.5, c)
        + line(hip, kt, 5, c) + line(kt, ank, 5, c) + line(add(kt, [-2, -4]), add(kb, [-2, -4]), 3, PC); } },
    fireHydrant: { kf: [{ hip: [80, 140], t: 90, feet: [[50, G - 3], [53, G - 3]], knee: [1, 1], foot: 160, hands: [[128, G - 1]] }, { hip: [80, 140], t: 90, feet: [[60, 150], [53, G - 3]], knee: [-1, 1], foot: [160, 160], hands: [[128, G - 1]] }] },
    donkeyKick: { kf: [{ hip: [80, 140], t: 90, feet: [[50, G - 3], [53, G - 3]], knee: [1, 1], foot: 160, hands: [[128, G - 1]] }, { hip: [80, 138], t: 92, feet: [[44, 96], [53, G - 3]], knee: [-1, 1], foot: [180, 160], hands: [[128, G - 1]] }] },
    cableAbduction: { view: 'front', kf: [{ ...FS, hands: [[46, 92], [118, 120]], elbow: [1, 1] }, { ...FS, feet: [[91, G - 2], [146, 158]], hands: [[46, 92], [118, 120]], elbow: [1, 1] }],
      prop: J => Pr.cable(J.legs[1].ank, [30, G - 4]), scene: () => S.tower(26) },
    // ----- calves -----
    standingCalf: { kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [104, G - 6]], foot: 96 }, { ...STAND, hip: [97, HS - 16], feet: [[100, G - 16], [104, G - 16]], foot: 46 }],
      scene: () => S.box(104, 140, G - 8) },
    seatedCalf: { kf: [{ hip: [80, 150], t: 180, feet: [[118, G - 6], [121, G - 6]], knee: 1, foot: 96, hands: [[110, 146]] }, { hip: [80, 150], t: 180, feet: [[118, G - 14], [121, G - 14]], knee: 1, foot: 48, hands: [[110, 138]] }],
      scene: () => S.seat(78, 156, 34) + S.box(122, 150, G - 8), prop: J => line(add(J.legs[0].knee, [-14, -6]), add(J.legs[0].knee, [8, -6]), 7, PC) },
    singleCalf: { kf: [{ ...STAND, hip: [97, HS - 6], feet: [[100, G - 6], [84, 166]], foot: [96, 170], knee: [1, -1], hands: [[150, 80]] }, { ...STAND, hip: [97, HS - 16], feet: [[100, G - 16], [84, 156]], foot: [46, 170], knee: [1, -1], hands: [[150, 80]] }],
      scene: () => S.box(104, 140, G - 8) + S.wall(152) },
    legPressCalf: { kf: [{ hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 140, hands: [[82, 160]] }, { hip: [70, 160], t: 230, feet: [[134, 104], [137, 104]], knee: 1, foot: 100, hands: [[82, 160]] }],
      scene: J => S.pad([74, 168], [38, 132]) + line([40, 172], [86, 172], 6, EQ) + line([100, 150], [160, 90], 3, EQ, 0.6), prop: J => line(add(J.legs[0].toe, [-14, -14]), add(J.legs[0].toe, [10, 10]), 6, EQ) },
    donkeyCalf: { kf: [{ hip: [82, HS - 2], t: 92, feet: [[96, G - 6], [99, G - 6]], foot: 96, hands: [[130, 120]] }, { hip: [82, HS - 12], t: 92, feet: [[96, G - 16], [99, G - 16]], foot: 46, hands: [[130, 110]] }],
      scene: () => S.box(100, 130, G - 8) + rect(126, 118, 30, 6, EQ) + line([150, 124], [150, G], 4, EQ) },
    tibialisRaise: { kf: [{ hip: [70, 112], t: 178, feet: [[104, G - 2], [107, G - 2]], foot: 92, hands: 'hang' }, { hip: [70, 112], t: 178, feet: [[104, G - 2], [107, G - 2]], foot: 140, hands: 'hang' }], scene: () => S.wall(56) },
    seatedDbCalf: { kf: [{ hip: [80, 150], t: 176, feet: [[118, G - 6], [121, G - 6]], knee: 1, foot: 96, hands: [[116, 140]] }, { hip: [80, 150], t: 176, feet: [[118, G - 14], [121, G - 14]], knee: 1, foot: 48, hands: [[116, 132]] }],
      scene: () => S.seat(78, 156, 34) + S.box(122, 150, G - 8), prop: J => Pr.dbSide(J.arms[0].wr) },
    // ----- core -----
    plank: { period: 3200, kf: [forearmPlank(44, 11), forearmPlank(44, 11.8)] },
    sidePlank: { period: 3200, kf: [{ ...plank([40, G - 3], 13, [136, G - 2]), hands: [[136, G - 2], [138, 102]], elbow: [-1, 1] }, { ...plank([40, G - 3], 15, [136, G - 2]), hands: [[136, G - 2], [138, 98]], elbow: [-1, 1] }] },
    deadBug: { period: 3600, kf: [bug([142, 148], [146, 148], [180, 180], [180, 180]), bug([178, 172], [146, 148], [180, 180], [262, 266]), bug([142, 148], [146, 148], [180, 180], [180, 180]), bug([142, 148], [180, 172], [262, 266], [180, 180])] },
    birdDog: { period: 3600, kf: [quad(), quad({ feet: [[50, G - 3], [8, 138]], foot: [160, 0], arms: [[100, 96], null] }), quad(), quad({ feet: [[8, 138], [53, G - 3]], foot: [0, 160], arms: [null, [100, 96]] })] },
    hangingKneeRaise: { kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[122, 130], [125, 132]], foot: 60 })], scene: () => bar(22) },
    hangingLegRaise: { kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[166, 116], [168, 118]], foot: 170, knee: -1 })], scene: () => bar(22) },
    cableCrunch: { kf: [{ hip: [98, 150], t: 164, feet: [[66, G - 3], [69, G - 3]], knee: 1, foot: 160, hands: 'head' }, { hip: [96, 150], t: 112, feet: [[66, G - 3], [69, G - 3]], knee: 1, foot: 160, hands: 'head' }],
      prop: J => rope(add(J.head, [6, 4]), [128, 20]), scene: () => line([128, 16], [128, 8], 4, EQ) + line([110, 8], [140, 8], 4, EQ) },
    abWheel: { kf: [{ hip: [68, 153], t: 120, feet: [[20, G - 3], [23, G - 3]], knee: 1, foot: 160, hands: [[106, 180]] }, { hip: [84, 172], t: 100, feet: [[20, G - 3], [23, G - 3]], knee: 1, foot: 160, hands: [[176, 180]] }],
      prop: J => `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${(G - 7).toFixed(1)}" r="7" fill="none" stroke="${PC}" stroke-width="4"/>` },
    pallofPress: { view: 'front', kf: [{ ...FS, arms: [[20, 160, 0.9, 0.9], [-20, -160, 0.9, 0.9]] }, { ...FS, arms: [[10, 120, 0.25, 0.4], [-10, -120, 0.25, 0.4]] }],
      prop: J => Pr.cable(lerpP(J.arms[0].wr, J.arms[1].wr, 0.5), [174, 96]), scene: () => S.tower(178) },
    russianTwist: { period: 2600, kf: [rt([100, 182], 204), rt([120, 138], 198), rt([100, 180], 194), rt([120, 138], 198)],
      prop: (J, t) => { const w = J.arms[0].wr, o = 0.7 + 0.3 * Math.cos(2 * Math.PI * t); return `<circle cx="${w[0].toFixed(1)}" cy="${(w[1] - 2).toFixed(1)}" r="7" fill="${PC}" opacity="${o.toFixed(2)}"/>`; } },
    bicycleCrunch: { period: 2400, kf: [{ ...LY, t: -116, feet: [[130, 150], [172, 176]], knee: 1, hands: 'head' }, { ...LY, t: -116, feet: [[172, 176], [130, 150]], knee: 1, hands: 'head' }] },
    hollowHold: { period: 3200, kf: [{ ...LY, t: -100, feet: [[178, 168], [180, 168]], foot: 170, arms: [[262, 264]] }, { ...LY, t: -101, feet: [[178, 166], [180, 166]], foot: 170, arms: [[262, 264]] }] },
    reverseCrunch: { kf: [{ ...LY, feet: [[142, 148], [145, 148]], knee: 1, arms: [[86, 90]] }, { ...LY, hip: [112, 174], feet: [[120, 112], [123, 112]], knee: 1, arms: [[86, 90]] }] },
    declineSitup: { kf: [{ ...DEC, t: -68, hands: 'head' }, { ...DEC, t: -196, hands: 'head' }], scene: decScene },
    vUp: { kf: [{ ...LY, feet: [[178, G - 4], [180, G - 4]], foot: 170, arms: [[268, 270]] }, { ...LY, t: -142, feet: [[158, 132], [160, 132]], foot: 170, arms: [[136, 138]] }] },
    hollowRock: { kf: [{ ...LY, t: -104, feet: [[176, 172], [178, 172]], foot: 170, arms: [[262, 264]] }, { ...LY, hip: [110, G - 8], t: -96, feet: [[172, 150], [174, 150]], foot: 170, arms: [[256, 258]] }] },
    toesToBar: { period: 3600, kf: [hang({ feet: [[94, 184], [97, 186]] }), hang({ feet: [[122, 130], [125, 132]], foot: 60 }), hang({ hip: [102, 110], feet: [[160, 74], [163, 74]], foot: 170 }), hang({ hip: [106, 102], t: 176, feet: [[124, 34], [127, 34]], foot: 170 }), hang({ hip: [102, 110], feet: [[160, 74], [163, 74]], foot: 170 }), hang({ feet: [[122, 130], [125, 132]], foot: 60 })], scene: () => bar(22) },
    shoulderTap: { period: 2800, kf: [plank([44, G - 4], 25, [150, G - 1]), { ...plank([44, G - 4], 25, [150, G - 1]), hands: [[142, 140], [153, G - 1]] }, plank([44, G - 4], 25, [150, G - 1]), { ...plank([44, G - 4], 25, [150, G - 1]), hands: [[150, G - 1], [146, 142]] }] },
    woodchop: { view: 'front', kf: [{ ...FS, t: 186, feet: [[84, G - 2], [116, G - 2]], hands: [[146, 58], [154, 62]], elbow: [1, 1] }, { ...FS, t: 172, hip: [100, 124], feet: [[84, G - 2], [116, G - 2]], hands: [[60, 150], [68, 154]], elbow: [-1, -1] }],
      prop: J => Pr.cable(J.arms[1].wr, [174, 26]), scene: () => S.tower(178) },
    landmineRotation: { view: 'front', period: 3600, kf: [lmr([66, 84]), lmr([100, 40]), lmr([134, 84]), lmr([100, 40])], prop: J => line(lerpP(J.arms[0].wr, J.arms[1].wr, 0.5), [100, G - 1], 4, PC) },
    stirPot: { period: 2400, kf: [forearmPlank(44, 22, { ball: [150, 168], d: [0, 0] }), forearmPlank(44, 22, { ball: [150, 168], d: [6, -3] }), forearmPlank(44, 22, { ball: [150, 168], d: [0, -6] }), forearmPlank(44, 22, { ball: [150, 168], d: [-6, -3] })],
      scene: () => `<circle cx="150" cy="${G - 16}" r="16" fill="none" stroke="${EQ}" stroke-width="4"/>` },
    bodySaw: { kf: [forearmPlank(44, 11), forearmPlank(28, 11, { hand: [178, G - 2] })], scene: () => rect(22, G - 2, 30, 3, PC) },
    abMachine: { kf: [{ ...SEAT, hands: [[104, 82]], elbow: -1 }, { ...SEAT, t: 142, hands: [[128, 118]], elbow: -1 }], scene: () => S.seat(90, 156, 34) },
    copenhagen: { period: 3200, kf: [{ ...plank([46, 140], -2, [150, G - 2]), hands: [[150, G - 2], [140, 120]], elbow: [-1, 1] }, { ...plank([46, 140], -1, [150, G - 2]), hands: [[150, G - 2], [140, 118]], elbow: [-1, 1] }], scene: () => S.box(20, 62, 146) },
    bearHold: { period: 3000, kf: [{ hip: [82, 138], t: 92, feet: [[52, G - 2], [55, G - 2]], knee: 1, foot: 100, hands: [[128, G - 1]] }, { hip: [82, 136], t: 92, feet: [[52, G - 2], [55, G - 2]], knee: 1, foot: 100, hands: [[128, G - 1]] }] },
    flutterKicks: { period: 900, kf: [{ ...LY, t: -96, feet: [[176, 160], [178, 176]], foot: 170, arms: [[86, 90]] }, { ...LY, t: -96, feet: [[178, 176], [176, 160]], foot: 170, arms: [[86, 90]] }] },
    seatedMarch: { period: 2400, kf: [{ ...SEAT, hands: [[96, 150]] }, { ...SEAT, feet: [[118, 160], [134, G - 2]], hands: [[96, 150]] }, { ...SEAT, hands: [[96, 150]] }, { ...SEAT, feet: [[130, G - 2], [122, 160]], hands: [[96, 150]] }], scene: seatBack },
    // ----- grip & carries -----
    deadHang: { period: 3200, kf: [hang({ feet: [[96, 184], [99, 186]], foot: 40 }), hang({ hip: [99, 118], feet: [[98, 184], [101, 186]], foot: 40 })], scene: () => bar(22) },
    farmerCarry: { cycle: ph => carry(ph, { hands: 'hang' }), period: 1300, prop: both(Pr.dbSide) },
    suitcaseCarry: { cycle: ph => carry(ph, { arms: [[2, 2], [-40, -30]], t: 176 }), period: 1300, prop: J => Pr.dbSide(J.arms[0].wr) },
    platePinch: { period: 3000, kf: [{ ...STAND }, { ...STAND, hip: [97, HS + 1] }], prop: J => line([J.arms[0].wr[0] - 1, J.arms[0].wr[1] - 2], [J.arms[0].wr[0] + 1, J.arms[0].wr[1] + 14], 6, PC) + line([J.arms[0].wr[0] + 4, J.arms[0].wr[1] - 2], [J.arms[0].wr[0] + 6, J.arms[0].wr[1] + 14], 6, PC) },
    wristCurl: { kf: [{ hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }, { hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }],
      scene: () => S.seat(80, 156, 34), prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), w = J.arms[0].wr, e = add(w, dir(30 + 120 * u, 9)); return line(w, e, 4, 'var(--stk-ink, #1c2030)') + Pr.dbEnd(e); } },
    reverseWristCurl: { kf: [{ hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }, { hip: [80, 150], t: 168, feet: [[124, G - 2], [127, G - 2]], knee: 1, hands: [[132, 140]] }],
      scene: () => S.seat(80, 156, 34), prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), w = J.arms[0].wr, e = add(w, dir(40 + 100 * u, 9)); return line(w, e, 4, 'var(--stk-ink, #1c2030)') + line([e[0] - 1, e[1] - 6], [e[0] + 1, e[1] + 6], 3, PC); } },
    overheadCarry: { cycle: ph => carry(ph, { arms: [[178, 178], [182, 182]] }), period: 1300, prop: J => Pr.dbSide(J.arms[0].wr) },
    frontRackCarry: { cycle: ph => carry(ph, { hands: [[106, 74], [109, 74]], elbow: -1 }), period: 1300, prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    bottomsUpCarry: { cycle: ph => carry(ph, { arms: [[90, 180], [4, 4]] }), period: 1300, prop: J => `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${(J.arms[0].wr[1] - 12).toFixed(1)}" r="8" fill="${PC}"/>` + line([J.arms[0].wr[0], J.arms[0].wr[1]], [J.arms[0].wr[0], J.arms[0].wr[1] - 5], 3, PC) },
    towelHang: { period: 3200, kf: [hang({ hands: [[100, 44], [103, 44]], hip: [98, 140], feet: [[78, 174], [81, 175]] }), hang({ hands: [[100, 44], [103, 44]], hip: [99, 140], feet: [[80, 174], [83, 175]] })],
      scene: () => bar(22), prop: J => line([98, 22], J.arms[0].wr, 4, PC) + line([106, 22], J.arms[0].wr, 4, PC) },
    // ----- cardio -----
    inclineWalk: { cycle: ph => ({ ...walkPose(ph), t: 170 }), period: 1200, scene: () => `<polygon points="40,${G + 4} 162,${G - 12} 162,${G - 7} 40,${G + 9}" fill="${EQ}"/>` + line([156, G - 10], [168, 120], 4, EQ) },
    treadmillJog: { cycle: ph => runPose(ph, { A: 20, H: 16, lean: 174, arm: 30 }), period: 760, scene: 'belt' },
    treadmillRun: { cycle: ph => runPose(ph, { A: 26, H: 28, lean: 170, arm: 42 }), period: 640, scene: 'belt' },
    treadmillIntervals: { cycle: t => { const k = 0.5 + 0.5 * Math.sin(2 * Math.PI * t); return runPose((t * 5) % 1, { A: 18 + 14 * k, H: 14 + 22 * k, lean: 174 - 8 * k, arm: 28 + 22 * k }); }, period: 3800, scene: 'belt' },
    outdoorWalk: { cycle: ph => walkPose(ph), period: 1100, scene: () => tree(160) },
    outdoorRun: { cycle: ph => runPose(ph, { A: 26, H: 28, lean: 170, arm: 42 }), period: 640, scene: () => tree(160) },
    elliptical: { cycle: ph => { const a = 2 * Math.PI * ph, fp = i => [96 + 18 * Math.cos(a + i * Math.PI), 168 + 7 * Math.sin(a + i * Math.PI)];
        return { hip: [94, 104 + 2 * Math.sin(2 * a)], t: 176, feet: [fp(0), fp(1)], knee: 1, foot: 90, hands: [[130 + 10 * Math.cos(a + Math.PI), 96], [130 + 10 * Math.cos(a), 96]], elbow: -1 }; }, period: 1300,
      scene: () => line([70, 178], [124, 178], 5, EQ) + line([140, 60], [150, G], 4, EQ) + line([124, 178], [150, G], 4, EQ) },
    stairClimber: { cycle: ph => { const a = 2 * Math.PI * ph, fy = i => G - 22 - 18 * Math.max(0, Math.sin(a + i * Math.PI)), fx = i => 104 + 4 * Math.cos(a + i * Math.PI);
        return { hip: [96, HS - 22 - 4 * Math.abs(Math.sin(a))], t: 174, feet: [[fx(0), fy(0)], [fx(1), fy(1)]], knee: 1, foot: 90, hands: [[124, 106], [127, 106]], elbow: -1 }; }, period: 1300,
      scene: () => [0, 1, 2].map(i => rect(70 + i * 26, G - 20 + i * 0 - (i % 2) * 0, 26, 6, EQ)).join('') + rect(60, G - 16, 90, 16, EQ) + line([132, 60], [132, G - 16], 4, EQ) },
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
    rowingMachine: { period: 2000, kf: [{ hip: [90, 168], t: 152, feet: [[132, 176], [135, 176]], knee: 1, foot: 150, hands: [[146, 150]], elbow: -1 }, { hip: [62, 168], t: 204, feet: [[132, 176], [135, 176]], knee: 1, foot: 150, hands: [[86, 150]], elbow: -1 }],
      prop: J => line(J.arms[0].wr, [160, 168], 1.5, PC) + line([J.arms[0].wr[0], J.arms[0].wr[1] - 5], [J.arms[0].wr[0], J.arms[0].wr[1] + 5], 4, PC), scene: J => rect(J.hip[0] - 12, 172, 24, 5, EQ) + line([30, 180], [170, 180], 4, EQ) + rect(160, 150, 14, 34, EQ) },
    skiErg: { period: 1700, kf: [{ ...STAND, arms: [[168, 172]] }, { hip: [86, HS + 10], t: 128, feet: F, arms: [[20, 24]] }], prop: J => Pr.cable(J.arms[0].wr, [146, 22]), scene: () => S.tower(150) },
    verticalClimber: { cycle: ph => { const a = Math.sin(2 * Math.PI * ph); return { hip: [112, 120 - 4 * a], t: 184, feet: [[124, 168 - 16 * a], [124, 168 + 16 * a - 12]], knee: 1, foot: 90, hands: [[132, 56 + 18 * a], [132, 56 - 18 * a + 6]], elbow: 1 }; }, period: 1300,
      scene: () => line([140, 20], [150, G], 5, EQ) },
    outdoorCycling: { cycle: ph => pedal(ph, [104, 168], 12, { hip: [80, 120], t: 142, hands: [[138, 118], [141, 118]], elbow: -1 }), period: 800,
      scene: () => bike(56, 148, 170) + line([80, 126], [104, 168], 3, EQ) + line([104, 168], [148, 170], 3, EQ) + line([138, 118], [148, 170], 3, EQ) + line([80, 126], [56, 170], 3, EQ), noFloor: false },
    swimming: { cycle: ph => { const a = 360 * ph; return { hip: [70, 120], t: 92, feet: [[2, 118 + 6 * Math.sin(2 * Math.PI * ph * 3)], [4, 122 - 6 * Math.sin(2 * Math.PI * ph * 3)]], foot: 0, arms: [[90 + a, 92 + a], [270 + a, 272 + a]] }; }, period: 1800,
      scene: () => `<path d="M0 118 Q25 112 50 118 T100 118 T150 118 T200 118" fill="none" stroke="${PC}" stroke-width="2" opacity="0.5"/>`, noFloor: true },
    hiking: { cycle: ph => ({ ...walkPose(ph), t: 166, feet: walkPose(ph).feet.map(([x, y]) => [x, y - (x - 98) * 0.3]) }), period: 1400,
      scene: () => line([20, G + 22], [180, G - 26], 3, EQ), prop: J => rect(J.sho[0] - 16, J.sho[1] + 4, 10, 22, PC), noFloor: true },
    jumpRope: { view: 'front', cycle: ph => { const h = 7 * Math.max(0, -Math.cos(2 * Math.PI * ph)); return { ...FS, hip: [100, HS - 2 - h], feet: [[93, G - 2 - h], [107, G - 2 - h]], hands: [[72, 126 - h], [128, 126 - h]], elbow: [1, -1] }; }, period: 700,
      prop: (J, t) => { const a = 2 * Math.PI * t, w = J.arms[0].wr, v = J.arms[1].wr, cy = 94 - 148 * Math.cos(a); return `<path d="M${w[0].toFixed(1)} ${w[1].toFixed(1)} Q100 ${cy.toFixed(1)} ${v[0].toFixed(1)} ${v[1].toFixed(1)}" fill="none" stroke="${PC}" stroke-width="2"${Math.sin(a) > 0 ? ' opacity="0.45"' : ''}/>`; } },
    jumpingJacks: { view: 'front', period: 1000, kf: [{ ...FS, arms: [[-6, -4], [6, 4]] }, { ...FS, hip: [100, HS - 6], feet: [[70, G - 2], [130, G - 2]], arms: [[-150, -165], [150, 165]] }] },
    highKnees: { period: 700, kf: [{ ...STAND, feet: [[100, G - 2], [126, 120]], knee: [1, 1], foot: 60, arms: [[-30, 60], [30, 120]] }, { ...STAND, feet: [[126, 120], [100, G - 2]], knee: [1, 1], foot: 60, arms: [[30, 120], [-30, 60]] }] },
    buttKicks: { period: 700, kf: [{ ...STAND, feet: [[100, G - 2], [72, 128]], knee: [1, 1], foot: [90, 170], arms: [[-24, 70], [24, 110]] }, { ...STAND, feet: [[72, 128], [100, G - 2]], knee: [1, 1], foot: [170, 90], arms: [[24, 110], [-24, 70]] }] },
    skaters: { view: 'front', period: 1400, kf: [{ ...FS, hip: [72, 128], t: 168, feet: [[70, G - 2], [96, 176]], knee: [-1, -1], arms: [[40, 60], [40, 20]] }, { ...FS, hip: [128, 128], t: 192, feet: [[104, 176], [130, G - 2]], knee: [1, 1], arms: [[-40, -20], [-40, -60]] }] },
    shadowBoxing: { period: 1600, kf: [box0(), box0({ hands: [[152, 70], [118, 72]] }), box0(), box0({ hands: [[116, 76], [150, 70]] })] },
    heavyBag: { period: 1600, kf: [box0({ hip: [80, HS + 4] }), box0({ hip: [80, HS + 4], hands: [[134, 70], [102, 72]] }), box0({ hip: [80, HS + 4] }), box0({ hip: [80, HS + 4], hands: [[100, 76], [134, 72]] })],
      scene: () => line([146, 0], [146, 40], 2, EQ) + rect(134, 40, 24, 80, EQ) },
    cardioStepUps: { period: 1300, kf: [{ ...STAND, feet: [[100, G - 2], [104, G - 2]], arms: [[-20, 70], [20, 110]] }, { hip: [108, HS - 2], t: 174, feet: [[118, G - 16], [104, G - 2]], arms: [[20, 110], [-20, 70]] }, { hip: [114, HS - 14], t: 180, feet: [[118, G - 16], [122, G - 16]], arms: [[-20, 70], [20, 110]] }, { hip: [108, HS - 2], t: 176, feet: [[118, G - 16], [104, G - 2]], arms: [[20, 110], [-20, 70]] }],
      scene: () => S.box(106, 150, G - 14) },
    danceCardio: { view: 'front', period: 2400, kf: [{ ...FS, hip: [92, HS], feet: [[76, G - 2], [108, G - 2]], arms: [[-120, -160], [30, 120]] }, { ...FS, hip: [100, HS + 6], feet: [[84, G - 2], [116, G - 2]], arms: [[-40, -100], [40, 100]] },
                                                   { ...FS, hip: [108, HS], feet: [[92, G - 2], [124, G - 2]], arms: [[-30, -120], [120, 160]] }, { ...FS, hip: [100, HS + 6], feet: [[84, G - 2], [116, G - 2]], arms: [[-150, -170], [150, 170]] }] },
    sledDrag: { cycle: ph => { const w = walkPose(1 - ph); return { hip: [86, w.hip[1]], t: 196, feet: w.feet.map(([x, y]) => [x - 6, y]), hands: [[118, 120], [121, 120]], elbow: -1 }; }, period: 1500,
      prop: J => line(J.arms[0].wr, [158, G - 10], 2, PC) + rect(150, G - 16, 26, 14, PC) },
    sprints: { cycle: ph => runPose(ph, { A: 32, H: 38, lean: 164, arm: 54 }), period: 520, scene: () => line([20, G - 30], [26, G - 30], 2, EQ) + line([170, G - 30], [176, G - 30], 2, EQ) },
    hillSprints: { cycle: ph => runPose(ph, { A: 28, H: 34, lean: 160, arm: 52, slope: 0.3 }), period: 560, scene: () => line([20, G + 20], [180, G - 28], 3, EQ), noFloor: true },
    shuttleRuns: { cycle: t => { if (t < 0.7) return runPose((t / 0.7 * 3) % 1, { A: 28, H: 30, lean: 166, arm: 46 }); const w = Math.sin(Math.PI * (t - 0.7) / 0.3);
        return mix(runPose(0, { A: 28, H: 30, lean: 166, arm: 46 }), { hip: [86, 150], t: 120, feet: [[118, G - 2], [70, G - 3]], knee: 1, foot: 90, arms: [[10, 0], [-20, -10]] }, w); }, period: 2600, scene: () => line([150, G - 2], [150, G - 12], 3, PC) },
    stairSprints: { cycle: ph => runPose(ph, { A: 22, H: 30, lean: 160, arm: 50, slope: 0.5 }), period: 600, noFloor: true,
      scene: () => Array.from({ length: 11 }, (_, i) => { const x = 18 + i * 16, y = 186 - 0.5 * (x + 8 - 98) + 3; return rect(x, y, 16, G + 10 - y, EQ); }).join('') },
    // ----- plyometrics -----
    squatJump: { period: 1500, kf: [SQ, { ...STAND, arms: [[150, 160]] }, AIR({ arms: [[166, 170]] })] },
    broadJump: { period: 1800, kf: [{ ...SQ, hip: [70, 150], feet: [[92, G - 2], [96, G - 2]], arms: [[-50, -40]] }, AIR({ hip: [96, 106], t: 164, feet: [[124, 150], [127, 150]], foot: 80, arms: [[110, 110]] }), { ...SQ, hip: [104, 150], feet: [[126, G - 2], [130, G - 2]], arms: [[80, 80]] }],
      scene: () => line([60, G - 1], [60, G - 6], 2, PC) + line([130, G - 1], [130, G - 6], 2, PC) },
    splitJump: { period: 1600, kf: [{ hip: [92, 148], t: 176, feet: [[124, G - 2], [62, G - 3]], foot: [90, 160], arms: [[-30, 60], [30, 120]] }, AIR({ hip: [94, 104], feet: [[104, 166], [88, 168]], arms: [[0, 60], [0, 60]] }),
                                    { hip: [92, 148], t: 176, feet: [[62, G - 3], [124, G - 2]], foot: [160, 90], arms: [[30, 120], [-30, 60]] }, AIR({ hip: [94, 104], feet: [[88, 168], [104, 166]], arms: [[0, 60], [0, 60]] })] },
    lateralBound: { view: 'front', period: 1600, kf: [{ ...FS, hip: [68, 130], t: 170, feet: [[64, G - 2], [92, 170]], knee: [-1, -1], arms: [[40, 60], [40, 20]] }, { ...FS, hip: [100, 92], feet: [[86, 156], [114, 156]], arms: [[-100, -120], [100, 120]] },
                                                 { ...FS, hip: [132, 130], t: 190, feet: [[108, 170], [136, G - 2]], knee: [1, 1], arms: [[-40, -20], [-40, -60]] }, { ...FS, hip: [100, 92], feet: [[86, 156], [114, 156]], arms: [[-100, -120], [100, 120]] }] },
    tuckJump: { period: 1400, kf: [SQ, AIR({ hip: [97, 96], feet: [[106, 128], [109, 130]], foot: 60, arms: [[60, 100]] })] },
    depthJump: { period: 2400, kf: [{ ...STAND, hip: [58, HS - 34], feet: [[60, G - 36], [64, G - 36]] }, { ...SQ, hip: [92, 150], feet: [[112, G - 2], [116, G - 2]], arms: [[-50, -40]] }, AIR({ hip: [112, 92], feet: [[114, 160], [118, 160]], arms: [[166, 170]] }), { ...SQ, hip: [92, 150], feet: [[112, G - 2], [116, G - 2]], arms: [[60, 80]] }],
      scene: () => S.box(36, 80, G - 34) },
    pogoHops: { period: 500, kf: [{ ...STAND, foot: 70, arms: [[-10, 40]] }, { ...STAND, hip: [97, HS - 10], feet: [[100, G - 12], [104, G - 12]], foot: 60, arms: [[-10, 40]] }] },
    medBallPass: { period: 1600, kf: [{ hip: [92, HS + 2], t: 176, feet: [[108, G - 2], [78, G - 2]], hands: [[110, 86], [113, 86]], elbow: -1 }, { hip: [96, HS + 2], t: 168, feet: [[108, G - 2], [78, G - 2]], hands: [[146, 82], [149, 82]], elbow: -1 }],
      prop: (J, t) => { const w = J.arms[0].wr, go = t < 0.5 ? Math.max(0, (t - 0.3) * 5) : 0; return `<circle cx="${(w[0] + 8 + 60 * go).toFixed(1)}" cy="${w[1].toFixed(1)}" r="9" fill="${PC}"/>`; } },
    medBallRotate: { view: 'front', period: 1700, kf: [{ ...FS, t: 186, hip: [100, 120], feet: [[78, G - 2], [122, G - 2]], hands: [[124, 136], [132, 136]], elbow: [1, 1] }, { ...FS, t: 172, hip: [100, 118], feet: [[78, G - 2], [122, G - 2]], hands: [[58, 92], [66, 92]], elbow: [-1, -1] }],
      prop: (J, t) => { const m = lerpP(J.arms[0].wr, J.arms[1].wr, 0.5), go = t < 0.5 ? Math.max(0, (t - 0.32) * 5.5) : 0; return `<circle cx="${(m[0] - 50 * go).toFixed(1)}" cy="${(m[1] - 30 * go).toFixed(1)}" r="9" fill="${PC}"/>`; } },
    medBallOverhead: { period: 1700, kf: [{ ...STAND, feet: [[108, G - 2], [80, G - 2]], arms: [[200, 220]] }, { hip: [96, HS + 4], t: 166, feet: [[108, G - 2], [80, G - 2]], arms: [[100, 96]] }],
      prop: (J, t) => { const w = J.arms[0].wr, go = t < 0.5 ? Math.max(0, (t - 0.32) * 5.5) : 0; return `<circle cx="${(w[0] + 60 * go).toFixed(1)}" cy="${(w[1] - 6 + 10 * go).toFixed(1)}" r="9" fill="${PC}"/>`; } },
    // ----- conditioning -----
    battleRopes: { period: 700, kf: [{ hip: [84, HS + 12], t: 166, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[118, 110], [121, 140]], elbow: -1 }, { hip: [84, HS + 12], t: 166, feet: [[104, G - 2], [72, G - 2]], knee: 1, hands: [[118, 140], [121, 110]], elbow: -1 }],
      prop: (J, t) => { const w = J.arms[0].wr, ph = 2 * Math.PI * t; let d = `M${w[0].toFixed(1)} ${w[1].toFixed(1)}`; for (let i = 1; i <= 8; i++) { const x = w[0] + (176 - w[0]) * i / 8, y = w[1] + (G - 6 - w[1]) * i / 8 + 10 * Math.sin(ph * 2 - i) * (1 - i / 9); d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; } return `<path d="${d}" fill="none" stroke="${PC}" stroke-width="3"/>`; },
      scene: () => rect(172, G - 10, 8, 10, EQ) },
    ballSlams: { period: 1300, kf: [{ ...STAND, arms: [[176, 180]] }, { hip: [80, HS + 22], t: 120, feet: F, knee: 1, arms: [[40, 30]] }], prop: J => `<circle cx="${J.arms[0].wr[0].toFixed(1)}" cy="${(J.arms[0].wr[1] - 6).toFixed(1)}" r="9" fill="${PC}"/>` },
    burpees: { period: 2600, kf: [{ ...STAND }, { hip: [82, 152], t: 140, feet: F, knee: 1, hands: [[120, G - 1]] }, plank([46, G - 4], 22, [120, G - 1]), { hip: [82, 152], t: 140, feet: F, knee: 1, hands: [[120, G - 1]] }, AIR({ arms: [[166, 170]] })] },
    boxJump: { period: 2400, kf: [{ ...STAND, hip: [70, HS], feet: [[72, G - 2], [76, G - 2]] }, { ...SQ, hip: [56, 150], feet: [[76, G - 2], [80, G - 2]], arms: [[-50, -40]] }, AIR({ hip: [96, 96], feet: [[110, 150], [113, 150]], foot: 80, arms: [[150, 160]] }), { ...SQ, hip: [108, 116], feet: [[128, G - 38], [132, G - 38]], arms: [[80, 80]] }],
      scene: () => S.box(110, 170, G - 36) },
    sledPush: { cycle: ph => { const r = runPose(ph, { A: 22, H: 14, lean: 128, arm: 0, bob: 2, drop: 14 }); return { ...r, arms: undefined, hands: [[140, 112], [143, 112]], elbow: -1 }; }, period: 1100,
      scene: () => line([142, 108], [150, 108], 4, EQ) + line([146, 108], [150, G - 14], 4, EQ) + rect(144, G - 16, 34, 16, EQ) },
    kbThruster: { period: 1700, kf: [{ hip: [80, 150], t: 162, feet: F, hands: [[106, 102], [109, 102]], elbow: -1 }, { ...STAND, hands: [[98, 24], [101, 24]] }], prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    mountainClimbers: { period: 800, kf: [{ ...plank([44, G - 4], 26, [150, G - 1]), feet: [[44, G - 4], [118, 168]], knee: [1, 1] }, { ...plank([44, G - 4], 26, [150, G - 1]), feet: [[118, 168], [47, G - 4]], knee: [1, 1] }] },
    bearCrawl: { cycle: ph => { const s1 = Math.sin(2 * Math.PI * ph), s2 = -s1; return { hip: [82, 138], t: 92, feet: [[54 + 10 * s1, G - 2 - 6 * Math.max(0, Math.cos(2 * Math.PI * ph))], [54 + 10 * s2, G - 2 - 6 * Math.max(0, -Math.cos(2 * Math.PI * ph))]], knee: 1, foot: 100,
        hands: [[128 + 10 * s2, G - 1 - 5 * Math.max(0, -Math.cos(2 * Math.PI * ph))], [128 + 10 * s1, G - 1 - 5 * Math.max(0, Math.cos(2 * Math.PI * ph))]] }; }, period: 1200 },
    bikeSprint: { cycle: ph => pedal(ph, [112, 168], 14, { hip: [96, 108], t: 140, hands: [[142, 116], [145, 116]], elbow: -1 }), period: 520,
      scene: () => rect(78, 122, 20, 6, EQ) + line([88, 128], [100, 182], 4, EQ) + line([84, G], [150, G], 5, EQ) + line([146, 116], [140, G], 4, EQ) + `<circle cx="112" cy="168" r="10" fill="none" stroke="${EQ}" stroke-width="3"/>` },
    wallBall: { period: 1800, kf: [{ hip: [80, 150], t: 162, feet: F, hands: [[108, 96], [111, 96]], elbow: -1 }, { ...STAND, arms: [[160, 164]] }],
      prop: (J, t) => { const w = J.arms[0].wr, go = t > 0.35 && t < 0.65 ? Math.sin(Math.PI * (t - 0.35) / 0.3) : 0; return `<circle cx="${(w[0] + 4 + 20 * go).toFixed(1)}" cy="${Math.max(14, w[1] - 4 - 40 * go).toFixed(1)}" r="9" fill="${PC}"/>`; },
      scene: () => S.wall(160) + line([150, 20], [158, 20], 4, PC) },
    kbClean: { period: 1600, kf: [{ hip: [82, HS + 8], t: 118, feet: [[98, G - 2], [104, G - 2]], arms: [[-18, -20]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], hands: [[106, 74]], elbow: -1 }], prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    kbSnatch: { period: 1700, kf: [{ hip: [82, HS + 8], t: 118, feet: [[98, G - 2], [104, G - 2]], arms: [[-18, -20]] }, { ...STAND, feet: [[98, G - 2], [104, G - 2]], arms: [[178, 178]] }], prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    turkishGetUp: { period: 7000, kf: [
        { ...LY, hip: [104, G - 6], feet: [[140, G - 2], [176, G - 4]], knee: [1, 1], arms: [[180, 180], [96, 90]] },
        { hip: [100, G - 6], t: 220, feet: [[140, G - 2], [172, G - 4]], knee: [1, 1], arms: [[180, 180], [20, 0]] },
        { hip: [98, 150], t: 200, feet: [[140, G - 2], [154, G - 3]], knee: [1, 1], arms: [[180, 180], [2, 0]] },
        { hip: [104, 146], t: 182, feet: [[138, G - 2], [76, G - 3]], knee: [1, 1], foot: [90, 160], arms: [[180, 180], [0, 0]] },
        { ...STAND, arms: [[180, 180], [0, 0]] }, { hip: [104, 146], t: 182, feet: [[138, G - 2], [76, G - 3]], knee: [1, 1], foot: [90, 160], arms: [[180, 180], [0, 0]] },
        { hip: [98, 150], t: 200, feet: [[140, G - 2], [154, G - 3]], knee: [1, 1], arms: [[180, 180], [2, 0]] }, { hip: [100, G - 6], t: 220, feet: [[140, G - 2], [172, G - 4]], knee: [1, 1], arms: [[180, 180], [20, 0]] }],
      prop: J => kb(add(J.arms[0].wr, [0, -14])) },
    devilPress: { period: 2600, kf: [{ ...plank([46, G - 4], 22, [124, G - 8]), hands: [[124, G - 8], [127, G - 8]] }, { hip: [82, 140], t: 118, feet: F, hands: [[118, G - 8], [121, G - 8]] }, { ...STAND, arms: [[178, 178], [182, 182]] }],
      prop: both(Pr.dbSide) },
    sledPull: { period: 1400, kf: [{ hip: [88, HS + 8], t: 168, feet: [[104, G - 2], [74, G - 2]], knee: 1, hands: [[146, 104], [110, 120]], elbow: -1 }, { hip: [88, HS + 8], t: 172, feet: [[104, G - 2], [74, G - 2]], knee: 1, hands: [[110, 120], [146, 104]], elbow: -1 }],
      prop: J => line([60, 130], J.arms[1].wr, 2, PC) + line(J.arms[0].wr, [178, G - 8], 2, PC) + rect(170, G - 16, 26, 14, PC) },
    tireFlip: { period: 2400, kf: [{ hip: [70, 152], t: 128, feet: [[90, G - 2], [94, G - 2]], knee: 1, hands: [[110, G - 6]] }, { hip: [84, 132], t: 150, feet: [[100, G - 2], [104, G - 2]], knee: 1, hands: [[118, 136]], elbow: -1 }, { hip: [100, HS], t: 176, feet: [[118, G - 2], [96, G - 2]], hands: [[146, 80]], elbow: -1 }],
      prop: J => { const piv = [172, G - 2]; return line(piv, pt(piv, J.arms[0].wr, 66), 12, PC, 0.8); } },
    burpeeBroadJump: { period: 3000, kf: [{ ...STAND, hip: [66, HS], feet: [[70, G - 2], [74, G - 2]] }, { hip: [60, 152], t: 140, feet: [[76, G - 2], [80, G - 2]], knee: 1, hands: [[98, G - 1]] }, plank([24, G - 4], 22, [98, G - 1]), { hip: [60, 152], t: 140, feet: [[76, G - 2], [80, G - 2]], knee: 1, hands: [[98, G - 1]] },
        AIR({ hip: [100, 104], t: 164, feet: [[124, 150], [127, 150]], foot: 80, arms: [[110, 110]] }), { ...SQ, hip: [110, 150], feet: [[132, G - 2], [136, G - 2]], arms: [[80, 80]] }] },
    // ----- mobility & balance -----
    catCow: { period: 3200, kf: [{ ...quad(), hip: [80, 136], headTilt: -40 }, { ...quad(), hip: [80, 140], headTilt: 50 }],
      prop: (J, t) => { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2), m = lerpP(J.hip, J.sho, 0.5); return `<path d="M${J.hip[0].toFixed(1)} ${J.hip[1].toFixed(1)} Q${m[0].toFixed(1)} ${(m[1] + 12 - 26 * u).toFixed(1)} ${J.sho[0].toFixed(1)} ${J.sho[1].toFixed(1)}" fill="none" stroke="var(--stk-ink, #1c2030)" stroke-width="6" stroke-linecap="round"/>`; } },
    worldsGreatest: { period: 3600, kf: [{ hip: [90, 150], t: 120, feet: [[128, G - 2], [40, G - 3]], foot: [90, 160], knee: [1, 1], hands: [[122, G - 1], [126, G - 1]] }, { hip: [90, 150], t: 124, feet: [[128, G - 2], [40, G - 3]], foot: [90, 160], knee: [1, 1], hands: [[122, G - 1], [134, 74]], elbow: [-1, 1] }] },
    hip9090: { period: 3000, draw: u => { const c = 'var(--stk-ink, #1c2030)', hl = [92, 176], hr = [108, 176], neck = [100, 130];
      const kl = lerpP([60, 182], [82, 164], u), kr = lerpP([96, 168], [140, 182], u), al = lerpP([78, 186], [62, 184], u), ar = lerpP([70, 186], [122, 186], u);
      return line(hl, hr, 5, c) + line([86, 130], [114, 130], 5, c) + line([100, 176], neck, 6, c) + `<circle cx="100" cy="115" r="8" fill="${c}"/>` + line([86, 130], [74, 176], 4.5, c) + line([114, 130], [126, 176], 4.5, c)
        + line(hl, kl, 5, c) + line(kl, al, 5, c) + line(hr, kr, 5, c) + line(kr, ar, 5, c); } },
    openBook: { draw: u => { const c = 'var(--stk-ink, #1c2030)', y = 120, sh = [70, y], hp = [118, y], th = Math.PI * u;
      const arm = [sh[0] + 6, sh[1] + 48 * Math.cos(th)], kn = [134, y + 30], an = [112, y + 50];
      return line(hp, kn, 5, c) + line(kn, an, 5, c) + line(hp, sh, 6, c) + `<circle cx="52" cy="${y}" r="8" fill="${c}"/>` + line(sh, [sh[0] + 4, y + 48], 4.5, c, 0.4) + line(sh, arm, 4.5, c); } },
    shoulderDislocate: { view: 'front', period: 3000, kf: [{ ...FS, arms: [[-30, -30], [30, 30]] }, { ...FS, arms: [[-160, -165], [160, 165]] }], prop: J => line(J.arms[0].wr, J.arms[1].wr, 2.5, PC) },
    ankleRocks: { period: 2200, kf: [{ hip: [88, 148], t: 178, feet: [[118, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[112, 150]] }, { hip: [98, 146], t: 174, feet: [[118, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], hands: [[124, 148]] }] },
    hipFlexorStretch: { period: 3400, kf: [{ hip: [88, 148], t: 180, feet: [[126, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], arms: [[176, 178], [4, 4]] }, { hip: [96, 150], t: 186, feet: [[126, G - 2], [52, G - 3]], knee: [1, 1], foot: [90, 160], arms: [[184, 186], [4, 4]] }] },
    couchStretch: { period: 3400, kf: [{ hip: [72, 148], t: 176, feet: [[118, G - 2], [36, 142]], knee: [1, 1], foot: [90, 180], hands: [[110, 150]] }, { hip: [76, 148], t: 182, feet: [[118, G - 2], [36, 142]], knee: [1, 1], foot: [90, 180], hands: [[112, 150]] }], scene: () => S.wall(24) },
    pigeon: { period: 3600, kf: [{ hip: [82, 170], t: 178, feet: [[100, G - 3], [14, G - 4]], knee: [1, 1], foot: [90, 0], hands: [[104, G - 1]] }, { hip: [82, 170], t: 104, feet: [[100, G - 3], [14, G - 4]], knee: [1, 1], foot: [90, 0], arms: [[100, 96]] }] },
    hamstringStretch: { period: 3400, kf: [{ ...STAND, feet: [[96, G - 2], [140, 168]], foot: [90, 160], hands: [[124, 150]] }, { hip: [88, HS + 2], t: 112, feet: [[96, G - 2], [140, 168]], foot: [90, 160], hands: [[140, 160]] }], scene: () => S.box(128, 160, 172) },
    doorwayChest: { period: 3400, kf: [{ hip: [96, HS], t: 176, feet: [[110, G - 2], [80, G - 2]], arms: [[-90, 180], [4, 4]] }, { hip: [104, HS], t: 168, feet: [[110, G - 2], [80, G - 2]], arms: [[-96, 180], [4, 4]] }], scene: () => rect(76, 14, 8, 66, EQ) + rect(76, 14, 60, 6, EQ) },
    childsPose: { period: 3600, kf: [{ hip: [62, 172], t: 100, feet: [[58, G - 2], [61, G - 2]], knee: 1, foot: 170, arms: [[96, 92]] }, { hip: [62, 171], t: 99, feet: [[58, G - 2], [61, G - 2]], knee: 1, foot: 170, arms: [[98, 94]] }] },
    deepSquatHold: { period: 3200, kf: [{ hip: [86, 166], t: 166, feet: F, hands: [[112, 128], [115, 128]] }, { hip: [86, 165], t: 168, feet: F, hands: [[112, 127], [115, 127]] }] },
    foamRolling: { period: 2600, kf: [{ hip: [96, 160], sho: [56, 166], feet: [[132, G - 2], [135, G - 2]], knee: 1, hands: 'head' }, { hip: [108, 166], sho: [68, 164], feet: [[132, G - 2], [135, G - 2]], knee: 1, hands: 'head' }],
      prop: J => `<circle cx="${(J.sho[0] + 8).toFixed(1)}" cy="${G - 10}" r="10" fill="none" stroke="${PC}" stroke-width="4"/>` },
    singleLegBalance: { period: 3200, kf: [{ ...STAND, feet: [[100, G - 2], [118, 148]], knee: [1, 1], foot: [90, 60], arms: [[40, 50], [-40, -30]] }, { ...STAND, hip: [99, HS], t: 178, feet: [[100, G - 2], [118, 146]], knee: [1, 1], foot: [90, 60], arms: [[46, 56], [-34, -24]] }] },
    tandemWalk: { cycle: ph => { const a = 2 * Math.PI * ph, f = i => [98 + 8 * Math.cos(a + i * Math.PI), G - 2 - Math.max(0, -5 * Math.sin(a + i * Math.PI))]; return { hip: [98, HS + 1], t: 178, feet: [f(0), f(1)], arms: [[60, 70], [-60, -50]] }; }, period: 1800 },
    standingAbduction: { view: 'front', period: 2000, kf: [{ ...FS, hands: [[56, 120], [118, 120]], elbow: [1, 1] }, { ...FS, feet: [[91, G - 2], [140, 162]], hands: [[56, 120], [118, 120]], elbow: [1, 1] }],
      scene: () => line([46, 120], [62, 120], 5, EQ) + line([50, 120], [50, G], 4, EQ) },
    standingExtension: { period: 2000, kf: [{ hip: [96, HS], t: 172, feet: [[100, G - 2], [104, G - 2]], hands: [[140, 122]] }, { hip: [96, HS], t: 166, feet: [[48, 158], [104, G - 2]], foot: [20, 90], hands: [[140, 122]] }],
      scene: () => line([134, 122], [150, 122], 5, EQ) + line([146, 122], [146, G], 4, EQ) },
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
      case 'benchFlat': return rect(48, 142, 100, 7, eq) + line([58, 149], [58, G], 4, eq) + line([138, 149], [138, G], 4, eq);
      case 'benchLow': return rect(34, 152, 34, 7, eq) + line([40, 159], [40, G], 4, eq) + line([62, 159], [62, G], 4, eq);
      case 'pulldown': return rect(68, 148, 44, 7, eq) + line([90, 155], [90, G], 4, eq) + rect(112, 130, 22, 7, eq) + line([150, 8], [150, G], 4, eq) + line([100, 8], [150, 8], 4, eq);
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
    return { hip, neck, sh, hp, head, legs, arms, sho: neck };
  }
  function figureFront(J) {
    const c = 'var(--stk-ink, #1c2030)', W = 5; let s = '';
    s += line(J.hp[0], J.hp[1], W, c) + line(J.sh[0], J.sh[1], W, c) + line(J.hip, J.neck, W + 1, c);
    J.legs.forEach((g, i) => { s += line(J.hp[i], g.knee, W, c) + line(g.knee, g.ank, W, c) + line(g.ank, g.toe, W - 1, c); });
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
  function frame(name, t) {                          // t in [0,1): position in the loop
    const pat = P[name]; if (!pat) return '';
    if (pat.draw) { const u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); return line([20, G + 1], [180, G + 1], 2, 'var(--stk-eq, #b8bfcc)') + pat.draw(u, t); }
    let pose;
    if (pat.cycle) pose = typeof pat.cycle === 'function' ? pat.cycle(t) : walkPose(t);
    else if (pat.kf.length === 2) { const k = pat.kf, u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); pose = mix(k[0], k[1], u); }
    else { const k = pat.kf, n = k.length, x = t * n, i = Math.floor(x) % n; pose = mix(k[i], k[(i + 1) % n], ease(x - Math.floor(x))); }
    const J = pat.view === 'front' ? solveFront(pose) : solve(pose);
    const floor = pat.scene === 'belt' || pat.noFloor ? '' : line([20, G + 1], [180, G + 1], 2, 'var(--stk-eq, #b8bfcc)');
    const sc = typeof pat.scene === 'function' ? pat.scene(J, t) : scene(pat.scene);
    const pr = [].concat(pat.prop || []).map(q => typeof q === 'function' ? q(J, t) : prop(q, J)).join('');
    const fig = pat.view === 'front' ? figureFront(J) : figure(J);
    return floor + sc + (pat.behind ? pr + fig : fig + pr);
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
  const BIND = {
    'Barbell Bench Press': 'bench', 'Incline Barbell Bench Press': 'inclineBench', 'Decline Bench Press': 'declineBench', 'DB Bench Press': 'dbBench',
    'Incline DB Press': 'inclineDb', 'Machine Chest Press': 'machinePress', 'Smith Machine Bench Press': 'smithBench', 'Cable Fly': 'cableFly',
    'Low-to-High Cable Fly': 'lowHighFly', 'DB Fly': 'dbFly', 'Pec Deck': 'pecDeck', 'Push-Up': 'pushup', 'Incline Push-Up': 'inclinePushup',
    'Chest Dip': 'chestDip', 'Floor Press': 'floorPress', 'DB Pullover': 'dbPullover', 'Single Arm DB Press': 'singleDbPress',
    'Incline Cable Fly': 'inclineCableFly', 'Decline Push-Up': 'declinePushup', 'Deficit Push-Up': 'deficitPushup', 'Kneeling Push-Up': 'kneelingPushup',
    'Wall Push-Up': 'wallPushup', 'Close Grip Push-Up': 'closePushup', 'Incline Machine Press': 'inclineMachine', 'Svend Press': 'svendPress',
    'Barbell Row': 'row', 'Lat Pulldown': 'pulldown', 'Overhead Press': 'press', 'DB Curl': 'curl', 'Goblet Squat': 'squat', 'Split Squat': 'lunge',
    'Romanian Deadlift': 'hinge', 'Hip Thrust': 'thrust', 'Crunch': 'crunch', 'Treadmill Walk': 'walk',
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
