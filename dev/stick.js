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
    if (pat.cycle) pose = walkPose(t);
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
