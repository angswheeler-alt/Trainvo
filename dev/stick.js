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
    if (!a.arms && !b.arms && (!Array.isArray(a.hands) || !Array.isArray(b.hands)) && a.hands !== b.hands) { a = { ...a, hands: handsOf(a) }; b = { ...b, hands: handsOf(b) }; }
    else if (typeof a.hands === 'string' && a.hands === b.hands) { /* same mode both ends */ }
    const o = { ...a };
    const P = k => { if (Array.isArray(a[k]) && typeof a[k][0] === 'number') o[k] = lerpP(a[k], b[k] ?? a[k], t); };
    ['hip', 'sho'].forEach(P);
    if (a.t != null || b.t != null) o.t = lerp(a.t ?? 180, b.t ?? a.t ?? 180, t);
    o.feet = [0, 1].map(i => lerpP(a.feet[i], (b.feet || a.feet)[i], t));
    if (Array.isArray(a.hands) && Array.isArray(b.hands)) o.hands = [0, 1].map(i => lerpP(a.hands[i] || a.hands[0], b.hands[i] || b.hands[0], t));
    if (a.arms && b.arms) o.arms = [0, 1].map(i => { const x = a.arms[i] || a.arms[0], y = b.arms[i] || b.arms[0]; return [lerp(x[0], y[0], t), lerp(x[1], y[1], t)]; });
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
  const STAND = { hip: [97, HS], t: 180, feet: F };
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
    let pose;
    if (pat.cycle) pose = walkPose(t);
    else if (pat.kf.length === 2) { const k = pat.kf, u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); pose = mix(k[0], k[1], u); }
    else { const k = pat.kf, n = k.length, x = t * n, i = Math.floor(x) % n; pose = mix(k[i], k[(i + 1) % n], ease(x - Math.floor(x))); }
    const J = solve(pose);
    const floor = pat.scene === 'belt' || pat.noFloor ? '' : line([20, G + 1], [180, G + 1], 2, 'var(--stk-eq, #b8bfcc)');
    const sc = typeof pat.scene === 'function' ? pat.scene(J, t) : scene(pat.scene);
    const pr = [].concat(pat.prop || []).map(q => typeof q === 'function' ? q(J, t) : prop(q, J)).join('');
    return floor + sc + (pat.behind ? pr + figure(J) : figure(J) + pr);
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
