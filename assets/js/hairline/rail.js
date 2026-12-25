{
/**
 * Rail: a rocket standing on its launch rail. The pointer's height sends it up
 * the rail; it follows on a spring and settles back on the pad when left.
 */
const { Cam, circ, clamp, disposer, extremes, facing, fit, hull, mk, open, pointer, poly, prism, proj, put, register, ringAt, rings, run, seg, solid, spring, stepS } = HL;

const R = 9.5, LEN = 108, NOSE = 40, PAD = 10, RAIL = 176, REST = 5;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.34);
  fit(C, [[-40, -40, 0], [40, 40, 0], [40, -40, 0], [-40, 40, 0], [0, 0, PAD + LEN + NOSE + 46]], 200, 166);
  const P = proj(C), front = facing(C);
  let max = value, drawn = NaN;
  const up = spring(REST);

  const g = mk("g", {}, svg);
  const box = (x0, y0, x1, y1, z0, z1, r, b) => { const s = solid(g), [a, i] = rings(x0, y0, x1, y1, r, b); put(s, prism(P, front, a, i, z0, z1)); return s; };
  box(-38, -38, 38, 38, 0, PAD - 4, 6, 1.8);
  box(-20, -20, -13, -13, PAD - 4, PAD + RAIL, 1.4, 0.8);
  const ticks = mk("path", { class: "lo nf" }, g);
  let t = "";
  for (let z = PAD + 16; z < PAD + RAIL - 6; z += 16) t += seg(P(-13, -19, z), P(-13, -14, z));
  ticks.setAttribute("d", t);
  const shade = mk("path", { class: "dash nf" }, g);

  const back = [mk("path", { class: "sil" }, g), mk("path", { class: "sil" }, g)];
  const body = mk("path", { class: "sil" }, g), seams = mk("path", { class: "nf" }, g), band = mk("path", { class: "nf" }, g);
  const near = [mk("path", { class: "sil" }, g), mk("path", { class: "sil" }, g)];

  // The nosecone's radius at a height above its base: full at the base, a point at the tip.
  const cone = (h) => R * Math.sqrt(Math.max(0, (Math.acos(2 * h / NOSE - 1) - Math.sin(2 * Math.acos(2 * h / NOSE - 1)) / 2) / Math.PI));
  const fin = (dx, dy, z) => {
    const at = (r, h) => P(dx * r, dy * r, z + h);
    return poly([at(R, 34), at(R + 17, 12), at(R + 17, 0), at(R, 2)]);
  };
  function draw() {
    const z = PAD + Math.max(0, up.x);
    if (z === drawn) return;
    drawn = z;
    const ring = circ(R, 40), pts = ringAt(P, ring, z).concat(ringAt(P, ring, z + LEN));
    for (let i = 1; i <= 12; i++) { const h = (NOSE * i) / 12; pts.push(...ringAt(P, circ(Math.max(0.2, cone(h)), 28), z + LEN + h)); }
    body.setAttribute("d", poly(hull(pts)));
    const line = (h) => open(ringAt(P, run(ring, front), z + h));
    seams.setAttribute("d", line(LEN) + line(40));
    band.setAttribute("d", line(LEN - 26));
    back[0].setAttribute("d", fin(-1, 0, z)); back[1].setAttribute("d", fin(0, -1, z));
    near[0].setAttribute("d", fin(1, 0, z)); near[1].setAttribute("d", fin(0, 1, z));
    const [l, r] = extremes(P, ring);
    shade.setAttribute("d", [l, r].map((s) => seg(P(s.u, s.v, PAD - 4), P(s.u, s.v, z))).join(""));
  }
  const lit = [body, ...back, ...near];
  lit.forEach((el) => el.classList.add("hi"));
  const B = register(stage, (dt) => { const m = stepS(up, dt); draw(); return m; });
  bag.add(B.unregister);
  bag.add(pointer(stage, {
    move: (p) => {
      const u = clamp((270 - p[1]) / 210, 0, 1);
      up.t = u * max; read.textContent = u < 0.3 ? "on the pad" : u < 0.8 ? "on the rail" : "clear of the pad"; B.wake();
    },
    leave: () => { up.t = REST; read.textContent = "rest"; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  draw(); read.textContent = "rest";
  return { set: (v) => { max = v; }, destroy: bag.dispose };
}

hairline({ name: "rail", means: "A rocket climbs its launch rail with the height of the pointer.", rules: [1, 3, 5, 9], range: [24, 38, 46], tour: [[200, 240], [200, 150], [200, 70], null], mount });
}
