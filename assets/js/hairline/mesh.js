{
/**
 * Mesh: a bulkhead drawn as an FEA mesh, held at its rim. The pointer is the
 * load: a pin follows it and the mesh sinks under it, less and less toward the
 * fixed edge. The cells that move most take the bright stroke.
 */
const { Cam, circ, clamp, disposer, facing, fit, mk, pointer, poly, prism, proj, put, register, rings, solid, spring, stepS, unproj } = HL;

const R = 66, TOP = 16, RINGS = 7, SECT = 28, PIN = 4.2, HOME = [-16, 14];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.72);
  fit(C, [[-R, -R, 0], [R, R, 0], [R, -R, 0], [-R, R, 0], [0, 0, TOP + 62]], 200, 176);
  const P = proj(C), front = facing(C);
  let max = value;
  const px = spring(HOME[0]), py = spring(HOME[1]), deep = spring(value * 0.6);

  const g = mk("g", {}, svg);
  put(solid(g), prism(P, front, circ(R + 5, 72), circ(R + 3, 72), 0, TOP));

  // Cells from the far side to the near side, so a nearer one covers a farther one.
  const cells = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SECT; j++) {
    const r0 = (R * i) / RINGS, r1 = (R * (i + 1)) / RINGS, a0 = (2 * Math.PI * j) / SECT, a1 = (2 * Math.PI * (j + 1)) / SECT;
    const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    const pts = i ? [at(r0, a0), at(r1, a0), at(r1, a1), at(r0, a1)] : [[0, 0], at(r1, a0), at(r1, a1)];
    const m = at((r0 + r1) / 2, (a0 + a1) / 2);
    cells.push({ pts, m, key: m[0] + m[1] });
  }
  cells.sort((a, b) => a.key - b.key);
  for (const c of cells) c.el = mk("path", { class: "sil" }, g);
  const pin = solid(g);

  const sag = (x, y) => {
    const e = clamp(1 - (x * x + y * y) / (R * R), 0, 1), d = Math.hypot(x - px.x, y - py.x);
    return deep.x * e * Math.exp(-(d * d) / 1500);
  };
  function draw() {
    const peak = sag(px.x, py.x);
    for (const c of cells) {
      c.el.setAttribute("d", poly(c.pts.map(([x, y]) => P(x, y, TOP - sag(x, y)))));
      c.el.classList.toggle("hi", sag(c.m[0], c.m[1]) > peak * 0.72 && peak > 3);
    }
    const z = TOP - peak, [a, b] = rings(px.x - PIN, py.x - PIN, px.x + PIN, py.x + PIN, PIN, 1.2);
    put(pin, prism(P, front, a, b, z, z + 46));
  }
  const B = register(stage, (dt) => {
    const m = [stepS(px, dt), stepS(py, dt), stepS(deep, dt)].some(Boolean);
    draw(); return m;
  });
  bag.add(B.unregister);

  bag.add(pointer(stage, {
    move: (p) => {
      let [x, y] = unproj(C, p[0], p[1], TOP);
      const d = Math.hypot(x, y), far = R * 0.8;
      if (d > far) { x *= far / d; y *= far / d; }
      px.t = x; py.t = y; deep.t = max; read.textContent = Math.hypot(x, y) > R * 0.55 ? "near the edge" : "near the middle"; B.wake();
    },
    leave: () => { px.t = HOME[0]; py.t = HOME[1]; deep.t = max * 0.6; read.textContent = "rest"; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  draw(); read.textContent = "rest";
  return { set: (v) => { max = v; deep.t = v; B.wake(); }, destroy: bag.dispose };
}

hairline({ name: "mesh", means: "A meshed bulkhead held at its rim sinks under the pointer, least near the edge.", rules: [1, 3, 5, 6], range: [14, 22, 28], tour: [[200, 170], [270, 190], [130, 175], null], mount });
}
