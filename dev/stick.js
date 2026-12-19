/* Trainvo stick-figure exercise animations.
   Side view, facing right. Each pattern is a list of keyframe poses; the figure eases between them.
   A pose gives the hip position, the torso direction (or the shoulder position), and targets for the
   ankles and wrists; two-bone IK places the knees and elbows. */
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
      const knee = ik(hip, ank, L.th, L.sh, p.knee ?? 1);
      const toe = add(ank, dir(p.foot ?? 90, L.foot));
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
      return { el: ik(sho, wr, L.ua, L.fa, p.elbow ?? -1), wr };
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
    if (a.foot != null && b.foot != null) o.foot = lerp(a.foot, b.foot, t);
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
      { ...stand, hands: [[s0[0] + 13, s0[1] + 12]] },
      { hip: [78, 150], t: 150, feet: F, hands: [[118, 120]] }],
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
      { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, hands: [[70, 92]], elbow: 1, foot: 90 },
      { hip: [114, 140], t: -90, feet: [[152, G - 2], [156, G - 2]], knee: 1, hands: [[74, 132]], elbow: 1, foot: 90 }],
      prop: 'bar', scene: 'benchFlat' },
    press: { kf: [
      { ...stand, hands: [[s0[0] + 9, s0[1] + 2]], elbow: -1 },
      { ...stand, hands: [[s0[0] + 1, s0[1] - 49]], elbow: -1 }],
      prop: 'bar' },
    row: { kf: [
      { hip: [86, HS + 8], t: 110, feet: F, hands: 'hang' },
      { hip: [86, HS + 8], t: 110, feet: F, hands: [[120, 132]], elbow: 1 }],
      prop: 'db1' },
    pulldown: { kf: [
      { hip: [88, 146], t: 188, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[96, 48]], elbow: -1 },
      { hip: [88, 146], t: 194, feet: [[132, G - 2], [136, G - 2]], knee: 1, hands: [[100, 100]], elbow: -1 }],
      prop: 'handle', scene: 'pulldown' },
    curl: { kf: [
      { ...stand, arms: [[4, 6]] },
      { ...stand, arms: [[10, 160]] }],
      prop: 'db1' },
    thrust: { kf: [
      { hip: [102, 176], sho: [64, 150], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[100, 164]], elbow: 1 },
      { hip: [104, 146], sho: [64, 148], feet: [[142, G - 2], [146, G - 2]], knee: 1, hands: [[102, 134]], elbow: 1 }],
      prop: 'hipbar', scene: 'benchLow' },
    crunch: { kf: [
      { hip: [112, G - 6], t: -90, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: 'head' },
      { hip: [112, G - 6], t: -125, feet: [[150, G - 2], [154, G - 2]], knee: 1, hands: 'head' }] },
    walk: { cycle: true, period: 1100, scene: 'belt' },
  };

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
    else { const k = pat.kf, u = t < 0.5 ? ease(t * 2) : ease(2 - t * 2); pose = mix(k[0], k[1], u); }
    const J = solve(pose);
    const floor = pat.scene === 'belt' ? '' : line([20, G + 1], [180, G + 1], 2, 'var(--stk-eq, #b8bfcc)');
    return floor + scene(pat.scene) + figure(J) + prop(pat.prop, J);
  }
  // Mount a looping animation into an element. Returns a stop function.
  function play(el, name, opts = {}) {
    const pat = P[name]; if (!pat) return () => {};
    const period = opts.period || pat.period || 2600;
    el.innerHTML = `<svg viewBox="0 0 200 200" role="img" aria-label="${opts.label || name} animation" style="width:100%;height:auto;display:block"></svg>`;
    const svg = el.firstChild; let raf = 0, t0 = performance.now(), stopped = false;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = now => { if (stopped) return; svg.innerHTML = frame(name, ((now - t0) % period) / period); if (!reduce) raf = requestAnimationFrame(tick); };
    tick(t0);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }
  return { play, frame, patterns: Object.keys(P) };
})();
