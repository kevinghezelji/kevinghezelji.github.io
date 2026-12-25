{
/**
 * Sun: the solar tracker. The pointer moves the sun along its arc and the panel
 * turns on its axle to face it. At rest it is mid-morning and the sun is bright.
 */
const { Cam, clamp, disposer, facing, fit, hull, mk, open, pointer, poly, prism, proj, put, rad, register, rings, seg, solid, spring, stepS } = HL;

const A = 46, D = 33, AXLE = 50, T = 2.6, ARC = 84, REST = 58;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.5);
  fit(C, [[-60, -44, 0], [60, 44, 0], [60, -44, 0], [-60, 44, 0], [0, 0, AXLE + ARC]], 200, 172);
  const P = proj(C), front = facing(C);
  let reach = value;
  const day = spring(REST);

  const g = mk("g", {}, svg);
  const arc = [];
  const spot = (deg) => [0, ARC * Math.cos(rad(deg)), AXLE + ARC * Math.sin(rad(deg))];
  for (let d = 20; d <= 135; d += 3) arc.push(P(...spot(d)));
  mk("path", { class: "dash nf", d: open(arc) }, g);

  // The frame on the ground: far rails first, then near ones.
  const box = (x0, y0, x1, y1, z0, z1, r) => { const s = solid(g), [a, b] = rings(x0, y0, x1, y1, r, 0.9); put(s, prism(P, front, a, b, z0, z1)); return s; };
  box(-58, -40, 58, -30, 0, 8, 2.4);
  box(-58, -30, -48, 30, 0, 8, 2.4);
  box(-55, -5, -49, 5, 8, AXLE + 5, 2);
  box(48, -30, 58, 30, 0, 8, 2.4);
  box(-58, 30, 58, 40, 0, 8, 2.4);

  const panel = mk("path", { class: "sil" }, g), face = mk("path", { class: "nf" }, g), cells = mk("path", { class: "lo nf" }, g);
  box(49, -5, 55, 5, 8, AXLE + 5, 2);
  const sun = mk("ellipse", { class: "sil hi", rx: 9, ry: 9 }, g);

  function draw() {
    const t = rad(day.x - 90), c = Math.cos(t), s = Math.sin(t);
    const at = (x, v, n) => P(x, v * c - n * s, AXLE + v * s + n * c);
    const rim = (n) => { const o = []; for (const p of rings(-A, -D, A, D, 4, 1)[0]) o.push(at(p.u, p.v, n)); return o; };
    panel.setAttribute("d", poly(hull(rim(-T).concat(rim(T)))));
    face.setAttribute("d", poly(rim(T)));
    let d = "";
    for (let i = 1; i < 6; i++) { const x = -A + (2 * A * i) / 6; d += seg(at(x, -D + 3, T), at(x, D - 3, T)); }
    for (let j = 1; j < 4; j++) { const v = -D + (2 * D * j) / 4; d += seg(at(-A + 3, v, T), at(A - 3, v, T)); }
    cells.setAttribute("d", d);
    const [x, y] = P(...spot(day.x));
    sun.setAttribute("cx", x); sun.setAttribute("cy", y);
  }
  const B = register(stage, (dt) => { const m = stepS(day, dt); draw(); return m; });
  bag.add(B.unregister);
  bag.add(pointer(stage, {
    move: (p) => {
      const u = clamp((p[0] - 90) / 220, 0, 1);
      day.t = 78 + (u - 0.5) * 2 * reach;
      read.textContent = u < 0.36 ? "morning" : u < 0.64 ? "midday" : "afternoon"; B.wake();
    },
    leave: () => { day.t = REST; read.textContent = "rest"; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  draw(); read.textContent = "rest";
  return { set: (v) => { reach = v; }, destroy: bag.dispose };
}

hairline({ name: "sun", means: "A solar panel turns on its axle to face the sun as the pointer moves it.", rules: [1, 3, 5, 8], range: [26, 40, 46], tour: [[100, 120], [200, 80], [300, 120], null], mount });
}
