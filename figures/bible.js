/**
 * Bible: an open Bible lying on its covers, twelve loose leaves fanned over
 * its two page blocks, a ribbon marker running out at the foot of the spine.
 * The leaf under the pointer stands up on the spine; the leaves before it fall
 * to the left, the ones after it to the right, staggered outwards from it on
 * the 700ms lift curve, the nearest leaning in most. The read-out names the
 * book that leaf opens. At rest one leaf is caught mid-turn. The slider is the
 * nearest neighbour's lean, in degrees.
 *
 * The pattern: discrete items, as Riffle. The leaves turn about one axis, so
 * their paint order is the order of their angle from the camera's, kept by
 * moving their groups; the hit test reads the pointer on a fixed plane.
 */
const {
  Cam, clamp, fillet, fit, open, poly, prism, proj, rad, rings, seg, unproj,
  facing, tdone, tset, tval, tween, disposer, mk, pointer, reflect, register,
} = HL;

const N = 12, W = 62, L = 92, M = 4, CT = 2.4, BH = 7, ZS = CT + BH, REST_A = 7, REST_TH = 64;
const BOOKS = ["창세기", "출애굽기", "시편", "잠언", "이사야", "예레미야", "마태복음", "마가복음", "누가복음", "요한복음", "로마서", "요한계시록"];
// the leaf, in its own (u, y) plane: u from the spine out, rounded only at its outer corners
const LEAF = fillet([[1, 0], [W, 0], [W, L], [1, L]], [0.5, 3, 3, 0.5]);
// two columns of text, with a chapter break in the first
const ROWS = [];
for (let y = 9; y <= L - 8; y += 7.5) {
  if (Math.abs(y - 39) > 2) ROWS.push([[7, y], [W / 2 - 2.5, y]]);
  ROWS.push([[W / 2 + 2.5, y], [W - 6, y]]);
}

/** A point (u, y) on a leaf turned th degrees about the spine. */
const onLeaf = (P, th, u, y) => P(u * Math.cos(rad(th)), y, ZS + u * Math.sin(rad(th)));

/** Where leaf i lies when leaf a stands at angle top: the leaves before it to the left, the ones after to the right. */
function angle(i, a, top, fan) {
  if (i === a) return top;
  const d = Math.abs(i - a), lift = 1.6 + 0.9 * Math.max(0, 4 - d) + fan * Math.exp(-(d - 1) * 0.6);
  return i < a ? 180 - clamp(lift, 0, 60) : clamp(lift, 0, 60);
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let fan = value;

  const C = Cam(45, 0.5, 1.58);
  fit(C, [[-W - M, -M, 0], [W + M, L + M, 0], [W + M, -M, 0], [-W - M, L + M, 0], [0, 0, ZS + W], [0, L, ZS + W], [10, L + 18, 0]], 200, 170);
  const P = proj(C), front = facing(C);
  const view = Math.atan2(0.5, Math.cos(Math.asin(0.5)) / Math.SQRT2) * 180 / Math.PI;

  const g = mk("g", {}, svg);
  // the covers, one plate across the spine
  const [cover, coverIn] = rings(-W - M, -M, W + M, L + M, 5, 1.6);
  reflect(svg, g, P, front, cover, 0, 14);
  const cv = mk("g", {}, g);
  const cs = prism(P, front, cover, coverIn, 0, CT);
  mk("path", { d: cs.sil, class: "sil" }, cv); mk("path", { d: cs.crease, class: "nf lo" }, cv);

  // the two page blocks, their near faces lined with page edges
  for (const [x0, x1] of [[-W, -1.2], [1.2, W]]) {
    const [ring, inner] = rings(x0, 0, x1, L, 2.5, 1.2), b = prism(P, front, ring, inner, CT, ZS);
    const bg = mk("g", {}, g);
    mk("path", { d: b.sil, class: "sil" }, bg); mk("path", { d: b.crease, class: "nf lo" }, bg);
    let edges = "";
    for (const z of [CT + 2, CT + 3.8, CT + 5.4]) {
      edges += seg(P(x0 + 3, L, z), P(x1 - 3, L, z));
      if (x1 > 0) edges += seg(P(W, 3, z), P(W, L - 3, z));
    }
    mk("path", { d: edges, class: "nf lo" }, bg);
  }
  mk("path", { d: seg(P(0, 2, ZS), P(0, L - 2, ZS)), class: "nf lo" }, g);

  const lg = mk("g", {}, g);
  const leaves = [];
  for (let i = 0; i < N; i++) {
    const grp = mk("g", {}, lg);
    const face = mk("path", { class: "sil" }, grp), text = mk("path", { class: "nf lo" }, grp);
    const th = angle(i, REST_A, REST_TH, value);
    leaves.push({ grp, face, text, a: tween(th), last: null });
  }
  leaves[REST_A].face.classList.add("hi");

  // the ribbon marker, out of the spine's foot, over the block and the cover, onto the table
  const rib = [[0.6, L, ZS], [1.4, L + 1, ZS - 1], [2.2, L + 1.2, CT], [3, L + M, CT], [4, L + M + 1, 0], [8, L + 17, 0]];
  const ribL = rib.map(([x, y, z]) => P(x, y, z)), ribR = rib.map(([x, y, z]) => P(x + 3.2, y, z));
  const tip = P(6.4 + 1.6, L + 14, 0);
  mk("path", { d: poly([...ribL, tip, ...ribR.slice().reverse()]), class: "" }, g);

  function draw(i, th) {
    const lf = leaves[i];
    if (lf.last === th) return;
    lf.last = th;
    lf.face.setAttribute("d", poly(LEAF.map(([u, y]) => onLeaf(P, th, u, y))));
    lf.text.setAttribute("d", ROWS.map(([p, q]) => seg(onLeaf(P, th, p[0], p[1]), onLeaf(P, th, q[0], q[1]))).join(""));
  }

  /** Paint order: the leaf whose angle is farthest from the camera's goes first. */
  let order = "";
  function sort() {
    const idx = leaves.map((_, i) => i).sort((p, q) => Math.abs(leaves[q].last - view) - Math.abs(leaves[p].last - view));
    const key = idx.join(",");
    if (key === order) return;
    order = key;
    for (const i of idx) lg.appendChild(leaves[i].grp);
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    leaves.forEach((lf, i) => { draw(i, tval(lf.a, now)); if (!tdone(lf.a, now)) moving = true; });
    sort();
    return moving;
  });
  bag.add(B.unregister);

  /** The leaf under the pointer, read on the plane of the spine's top, which never moves; -1 off the book. */
  function hit([sx, sy]) {
    const [x, y] = unproj(C, sx, sy, ZS);
    if (x < -W - M || x > W + M || y < -70 || y > L + 16) return -1;
    return clamp(Math.round(((x + W) / (2 * W)) * (N - 1)), 0, N - 1);
  }

  let act = -1;
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    leaves.forEach((lf, i) => {
      const th = a < 0 ? angle(i, REST_A, REST_TH, fan) : angle(i, a, 90, fan);
      tset(lf.a, th, now, Math.abs(i - from) * 40);
      lf.face.classList.toggle("hi", a < 0 ? i === REST_A : i === a);
    });
    read.textContent = a < 0 ? "rest" : BOOKS[a];
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      fan = v;
      const now = performance.now();
      leaves.forEach((lf, i) => tset(lf.a, act < 0 ? angle(i, REST_A, REST_TH, fan) : angle(i, act, 90, fan), now, 0));
      B.wake();
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "bible",
  means: "An open Bible: the leaf under the pointer stands up on the spine, and the leaves on either side fall away in turn.",
  rules: [1, 2, 5, 6],
  range: [4, 14, 30],
  tour: [[156, 165], [207, 190], [257, 215], null],
  mount,
});
