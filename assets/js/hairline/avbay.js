{
/**
 * Avbay: the Ante Incendium avionics bay, two stepped bulkheads joined by four
 * struts, with the recovery U-bolt on top. Moving across lifts the top bulkhead
 * off its struts; moving down picks a part, which takes the bright stroke.
 * At rest it stands slightly open with the top bulkhead bright.
 */
const { Cam, circ, clamp, disposer, facing, fit, mk, pointer, poly, prism, proj, put, register, rings, seg, solid, spring, stepS } = HL;

const R = 33, STEP = 4, H = 11, LIP = 5, LEN = 74, OFF = 17, W = 3.8, REST = 9;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.8);
  const top = H + LEN + H + 52;
  fit(C, [[-R, -R, 0], [R, R, 0], [R, -R, 0], [-R, R, 0], [0, 0, top], [0, 0, 0]], 200, 166);
  const P = proj(C), front = facing(C);
  let max = value, over = null, drawn = NaN;
  const gap = spring(REST);

  const g = mk("g", {}, svg);
  const disc = (r) => [circ(r, 72), circ(r - 1.8, 72)];
  const [wide, wideIn] = disc(R), [neck, neckIn] = disc(R - STEP);

  // The lower bulkhead stands on its neck, with the lip the bay rests on above it.
  const low = [solid(g), solid(g)];
  put(low[0], prism(P, front, neck, neckIn, 0, H - LIP));
  put(low[1], prism(P, front, wide, wideIn, H - LIP, H));

  // Back strut, the two side struts, then the front one.
  const spots = [[-OFF, -OFF], [OFF, -OFF], [-OFF, OFF], [OFF, OFF]];
  const struts = spots.map(([x, y]) => {
    const s = solid(g), [a, b] = rings(x - W, y - W, x + W, y + W, 1.6, 0.8);
    put(s, prism(P, front, a, b, H, H + LEN));
    return s;
  });
  const guides = spots.map(() => mk("path", { class: "dash nf" }, g));

  const up = [solid(g), solid(g)];
  const bolt = mk("path", { class: "sil" }, g);
  const feet = [solid(g), solid(g)];

  // The U-bolt stands across the view: a bent bar, outer edge then inner edge.
  function arch(z) {
    const q = Math.SQRT1_2, at = (d, h) => P(d * q, -d * q, z + h), a = [], b = [];
    const half = 10, bar = 1.9, leg = 9;
    a.push(at(-half - bar, 0)); b.push(at(-half + bar, 0));
    for (let i = 0; i <= 20; i++) {
      const t = Math.PI - (Math.PI * i) / 20;
      a.push(at(Math.cos(t) * (half + bar), leg + Math.sin(t) * (half + bar)));
      b.push(at(Math.cos(t) * (half - bar), leg + Math.sin(t) * (half - bar)));
    }
    a.push(at(half + bar, 0)); b.push(at(half - bar, 0));
    return poly(a.concat(b.reverse()));
  }

  function draw() {
    const z = H + LEN + Math.max(0, gap.x);
    if (z === drawn) return;
    drawn = z;
    put(up[0], prism(P, front, wide, wideIn, z, z + LIP));
    put(up[1], prism(P, front, neck, neckIn, z + LIP, z + H));
    bolt.setAttribute("d", arch(z + H));
    const q = Math.SQRT1_2 * 10;
    [[-q, q], [q, -q]].forEach(([x, y], i) => {
      const [a, b] = rings(x - 3.4, y - 3.4, x + 3.4, y + 3.4, 3.4, 1);
      put(feet[i], prism(P, front, a, b, z + H, z + H + 2.4));
    });
    spots.forEach(([x, y], i) => guides[i].setAttribute("d", seg(P(x, y, H + LEN), P(x, y, z))));
  }

  const parts = { "top bulkhead": up.map((s) => s.sil).concat(bolt, feet.map((s) => s.sil)), "four struts": struts.map((s) => s.sil), "lower bulkhead": low.map((s) => s.sil) };
  function light(name) {
    for (const k in parts) parts[k].forEach((el) => el.classList.toggle("hi", k === name));
  }

  const B = register(stage, (dt) => { const m = stepS(gap, dt); draw(); return m; });
  bag.add(B.unregister);

  // Bands from the rest pose: they never move, so nothing flickers.
  const yTop = P(R, R, H + LEN + REST)[1], yLow = P(-R, R, H)[1] - 4;
  function retarget() {
    if (!over) { gap.t = REST; light("top bulkhead"); read.textContent = "rest"; }
    else {
      gap.t = clamp((over[0] - 70) / 260, 0, 1) * max;
      const name = over[1] < yTop ? "top bulkhead" : over[1] < yLow ? "four struts" : "lower bulkhead";
      light(name); read.textContent = name;
    }
    B.wake();
  }
  bag.add(pointer(stage, { move: (p) => { over = p; retarget(); }, leave: () => { over = null; retarget(); } }));
  bag.add(() => svg.replaceChildren());
  draw(); retarget();

  return { set: (v) => { max = v; if (over) retarget(); }, destroy: bag.dispose };
}

hairline({
  name: "avbay",
  means: "An avionics bay: the pointer lifts the top bulkhead off its four struts.",
  rules: [3, 5, 6, 9],
  range: [16, 28, 40],
  tour: [[300, 70], [220, 170], [110, 260], null],
  mount,
});
}
