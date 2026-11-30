// Five objects, one per transformation solution, each floating over a titanium landing ring on the water.
// Process Automation: meshing gears. AI & Data Intelligence: a lattice of glass nodes with signals running along it.
// Technology & Platform: plates stacked on posts. Enterprise Operations: a six-sector hub.
// Training & Documentation: pages rising as steps.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { materials } from './mark.js';

function gearShape(teeth, ro, rr, hole) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [a, rr],
      [a + step * 0.18, ro],
      [a + step * 0.48, ro],
      [a + step * 0.66, rr],
    ];
    pts.forEach(([ang, r], j) => {
      const x = Math.cos(ang) * r,
        y = Math.sin(ang) * r;
      if (i === 0 && j === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
    s.absarc(0, 0, rr, a + step * 0.66, a + step, false);
  }
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(h);
  // lightening holes
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const c = new THREE.Path();
    c.absarc(
      (Math.cos(a) * (hole + rr)) / 2,
      (Math.sin(a) * (hole + rr)) / 2,
      (rr - hole) * 0.22,
      0,
      Math.PI * 2,
      true,
    );
    s.holes.push(c);
  }
  return s;
}

function landing(m) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.03, 12, 160), m.titanium);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const glowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1, 0.42, 0.14).multiplyScalar(2.2),
    transparent: true,
    opacity: 0.0,
  });
  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.012, 8, 160), glowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.035;
  g.add(glow);
  // radial ticks around the ring
  const tick = new THREE.BoxGeometry(0.02, 0.012, 0.12);
  const inst = new THREE.InstancedMesh(tick, m.titanium, 72);
  const d = new THREE.Object3D();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = 1.38 + (i % 6 === 0 ? 0.04 : 0);
    d.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    d.rotation.set(0, -a + Math.PI / 2, 0);
    d.scale.set(1, 1, i % 6 === 0 ? 1.8 : 1);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
  }
  g.add(inst);
  g.position.y = 0.04;
  return { g, glowMat };
}

function gears(m) {
  const g = new THREE.Group();
  const ext = {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 10,
  };
  const big = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(18, 0.78, 0.68, 0.14), ext).center(), m.titanium);
  const mid = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(11, 0.5, 0.4, 0.1), ext).center(), m.orange);
  const small = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(8, 0.36, 0.27, 0.07), ext).center(), m.glass);
  big.position.set(-0.32, 0.12, 0);
  mid.position.set(0.82, 0.32, 0.02);
  small.position.set(0.205, -0.79, 0.05);
  const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.3, 24);
  for (const gear of [big, mid, small]) {
    const hub = new THREE.Mesh(hubGeo, m.graphite);
    hub.rotation.x = Math.PI / 2;
    hub.position.copy(gear.position);
    g.add(hub);
  }
  g.add(big, mid, small);
  return {
    g,
    update(t) {
      big.rotation.z = t * 0.35;
      mid.rotation.z = -t * 0.35 * (18 / 11) + 0.14;
      small.rotation.z = -t * 0.35 * (18 / 8) + 0.2;
      g.rotation.y = Math.sin(t * 0.25) * 0.5;
    },
  };
}

function bar(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8, 1), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function lattice(m) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  // four layers of nodes, a small network seen as a crystal: 3, 4, 4, 3
  const counts = [3, 4, 4, 3];
  const layers = counts.map((n, li) => {
    const x = -0.95 + li * (1.9 / 3);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + li * 0.7 + 0.4;
      const r = 0.52 + (li === 1 || li === 2 ? 0.2 : 0);
      return new THREE.Vector3(x, Math.sin(a) * r, Math.cos(a) * r);
    });
  });
  const beadGlass = new THREE.SphereGeometry(0.15, 40, 20);
  const beadMetal = new THREE.SphereGeometry(0.1, 32, 16);
  const coreGeo = new THREE.SphereGeometry(0.052, 16, 10);
  const edges = [];
  layers.forEach((layer, li) => {
    layer.forEach((p, i) => {
      const edge = li === 0 || li === layers.length - 1;
      if (edge) {
        const b = new THREE.Mesh(beadMetal, li === 0 ? m.orange : m.titanium);
        b.position.copy(p);
        spin.add(b);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.014, 10, 40), m.titanium);
        halo.position.copy(p);
        halo.rotation.y = Math.PI / 2;
        spin.add(halo);
      } else {
        const b = new THREE.Mesh(beadGlass, m.glass);
        const c = new THREE.Mesh(coreGeo, i % 2 ? m.core : m.coreSoft);
        b.position.copy(p);
        c.position.copy(p);
        spin.add(b, c);
      }
      if (li < layers.length - 1) {
        // each node reaches its two nearest neighbours in the next layer
        const next = layers[li + 1]
          .map((q) => ({ q, d: p.distanceToSquared(q) }))
          .sort((u, v) => u.d - v.d)
          .slice(0, 2);
        next.forEach(({ q }) => {
          spin.add(bar(p, q, 0.011, m.titanium));
          edges.push([p, q]);
        });
      }
    });
  });
  // signals: hot beads that run along the edges
  const pulses = Array.from({ length: 9 }, (_, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), m.core);
    spin.add(mesh);
    return { mesh, e: edges[(i * 7) % edges.length], o: i / 9, sp: 0.22 + (i % 3) * 0.06 };
  });
  // an orbit around the cluster, in the mark's language
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.018, 12, 128), m.orange);
  orbit.rotation.set(Math.PI / 2.3, 0.4, 0);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 12), m.glass);
  g.add(orbit, bead);
  const tmp = new THREE.Vector3();
  return {
    g,
    update(t) {
      spin.rotation.set(t * 0.12, t * 0.3, 0);
      for (const p of pulses) {
        const f = (t * p.sp + p.o) % 1;
        p.mesh.position.lerpVectors(p.e[0], p.e[1], f);
        p.mesh.scale.setScalar(0.6 + Math.sin(f * Math.PI) * 0.8);
      }
      tmp.set(Math.cos(t * 0.5) * 1.2, 0, Math.sin(t * 0.5) * 1.2).applyEuler(orbit.rotation);
      bead.position.copy(tmp);
    },
  };
}

function platform(m) {
  const g = new THREE.Group();
  const turn = new THREE.Group();
  g.add(turn);
  g.rotation.x = 0.34;
  const plateGeo = new RoundedBoxGeometry(1.7, 0.1, 1.15, 3, 0.04);
  const mats = [m.graphite, m.titanium, m.ceramic, m.orange];
  const ys = [-0.9, -0.3, 0.3, 0.9];
  const plates = ys.map((y, i) => {
    const plate = new THREE.Group();
    plate.position.y = y;
    plate.add(new THREE.Mesh(plateGeo, mats[i]));
    // an inset row of ports and a lit strip along the front edge
    const slotGeo = new THREE.BoxGeometry(0.1, 0.012, 0.05);
    for (let k = 0; k < 6; k++) {
      const sl = new THREE.Mesh(slotGeo, m.graphite);
      sl.position.set(-0.55 + k * 0.17, 0.052, -0.34);
      plate.add(sl);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.014, 0.014), i === 3 ? m.core : m.coreSoft);
    strip.position.set(-0.2, 0.0, 0.58);
    plate.add(strip);
    turn.add(plate);
    return plate;
  });
  // four posts the plates are threaded onto, with titanium collars between the plates
  const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.3, 16);
  const collarGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20);
  for (const [x, z] of [
    [-0.72, -0.44],
    [0.72, -0.44],
    [-0.72, 0.44],
    [0.72, 0.44],
  ]) {
    const post = new THREE.Mesh(postGeo, m.titanium);
    post.position.set(x, 0, z);
    turn.add(post);
    for (const y of ys) {
      const c = new THREE.Mesh(collarGeo, m.graphite);
      c.position.set(x, y + 0.075, z);
      turn.add(c);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 10), m.core);
    cap.position.set(x, 1.17, z);
    turn.add(cap);
  }
  // a glass block riding on the top plate, a node of light inside
  const slab = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.36, 0.5, 3, 0.05), m.glass);
  slab.position.set(0.2, 1.15, 0);
  const lit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), m.coreSoft);
  lit.position.copy(slab.position);
  turn.add(slab, lit);
  return {
    g,
    update(t) {
      // the layers slide a little against each other and settle: integration, in motion
      plates.forEach((p, i) => {
        p.position.x = Math.sin(t * 0.5 + i * 1.3) * 0.05;
        p.position.y = ys[i] + Math.sin(t * 0.9 + i) * 0.012;
      });
      lit.rotation.set(t, t * 1.3, 0);
      turn.rotation.y = Math.sin(t * 0.25) * 0.4 + 0.5;
    },
  };
}

function hub(m) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  g.add(spin);
  const R = 1.0,
    band = 0.24,
    depth = 0.14,
    gap = 0.1;
  const seg = (a0, a1) => {
    const sh = new THREE.Shape();
    const ro = R + band / 2,
      ri = R - band / 2;
    sh.absarc(0, 0, ro, a0, a1, false);
    sh.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
    sh.absarc(0, 0, ri, a1, a0, true);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 40,
    }).translate(0, 0, -depth / 2);
  };
  const segMats = [m.orange, m.titanium, m.ceramic, m.orange, m.titanium, m.ceramic];
  const n = 6;
  const nodes = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + gap / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - gap / 2;
    spin.add(new THREE.Mesh(seg(a0, a1), segMats[i]));
    const mid = (a0 + a1) / 2;
    // a glass bead set into the middle of each sector, and a spoke to the hub
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), m.glass);
    bead.position.set(Math.cos(mid) * R, Math.sin(mid) * R, depth / 2 + 0.05);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), i % 2 ? m.coreSoft : m.core);
    core.position.copy(bead.position);
    spin.add(bead, core);
    nodes.push(core);
    const spoke = bar(
      new THREE.Vector3(Math.cos(mid) * 0.34, Math.sin(mid) * 0.34, 0),
      new THREE.Vector3(Math.cos(mid) * (R - band / 2 + 0.01), Math.sin(mid) * (R - band / 2 + 0.01), 0),
      0.018,
      m.titanium,
    );
    spin.add(spoke);
  }
  // the hub: a hexagonal graphite plate with a glass heart and a collar
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 6), m.graphite);
  plate.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.02, 12, 6), m.titanium);
  rim.rotation.z = Math.PI / 6;
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.2, 40, 20), m.glass);
  const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), m.core);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 12, 48), m.titanium);
  spin.add(plate, rim, heart, spark, collar);
  // outer tick ring, as on the landing pad
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + band / 2 + 0.14, 0.012, 8, 120), m.titanium);
  spin.add(ring);
  return {
    g,
    update(t) {
      spin.rotation.z = t * 0.18;
      spark.rotation.set(t, t * 1.3, 0);
      g.rotation.set(Math.sin(t * 0.3) * 0.12, Math.sin(t * 0.22) * 0.6, 0);
    },
  };
}

function pages(m) {
  const g = new THREE.Group();
  const n = 6;
  const treadGeo = new RoundedBoxGeometry(0.5, 0.12, 0.8, 3, 0.04);
  const items = [];
  for (let i = 0; i < n; i++) {
    const step = new THREE.Group();
    step.position.set(-0.95 + i * 0.38, -0.95 + i * 0.2, 0);
    step.add(new THREE.Mesh(treadGeo, i % 2 ? m.titanium : m.ceramic));
    // a document standing at the back of each tread, taller with every step
    const h = 0.42 + i * 0.13;
    const last = i === n - 1;
    const page = new THREE.Mesh(new RoundedBoxGeometry(0.4, h, 0.03, 2, 0.012), last ? m.orange : m.frost);
    page.position.set(0, 0.06 + h / 2, -0.28);
    step.add(page);
    // lines of text on the page
    const lines = Math.max(2, Math.floor(h / 0.14) - 1);
    for (let k = 0; k < lines; k++) {
      const ln = new THREE.Mesh(
        new THREE.BoxGeometry(k === 0 ? 0.2 : 0.28, 0.018, 0.006),
        last ? m.graphite : m.titanium,
      );
      ln.position.set(k === 0 ? -0.07 : 0, 0.06 + h - 0.1 - k * 0.1, -0.28 + 0.019);
      step.add(ln);
    }
    if (last) {
      const star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 1), m.core);
      star.position.set(0, 0.06 + h + 0.2, -0.28);
      step.add(star);
      items.push(star);
    }
    g.add(step);
  }
  g.children.forEach((c) => {
    c.position.y -= 0.12;
  });
  return {
    g,
    update(t) {
      items.forEach((s) => {
        s.rotation.set(t, t * 1.3, 0);
      });
      g.rotation.y = -0.5 + Math.sin(t * 0.25) * 0.35;
    },
  };
}

export const SERVICE_X = [-10, -5, 0, 5, 10];
export const SERVICE_Z = -58;

export function createArtifacts() {
  const m = materials();
  const root = new THREE.Group();
  const makers = [gears, lattice, platform, hub, pages];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const items = makers.map((make, i) => {
    const holder = new THREE.Group();
    holder.position.set(SERVICE_X[i], 0, SERVICE_Z);
    const obj = make(m);
    // the rig carries the object: it bobs on the swell and takes the click impulse and the scroll spin
    const rig = new THREE.Group();
    rig.position.y = 2.3;
    rig.add(obj.g);
    holder.add(rig);
    const pad = landing(m);
    holder.add(pad.g);
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 3.5, 0);
    holder.add(anchor);
    root.add(holder);
    return { holder, rig, obj, pad, anchor, lit: 0, want: 0, ot: 0, ang: 0, vel: 0, ly: 0, lv: 0, flash: 0, amt: 0 };
  });
  return {
    root,
    items,
    highlight(i) {
      items.forEach((it, j) => {
        it.want = j === i ? 1 : 0;
      });
    },
    /** click impulse: a spin and a lift, damped back to rest */
    kick(i, strength = 1) {
      const it = items[i];
      if (!it) return;
      it.vel += (it.vel >= 0 ? 1 : -1) * 8.5 * strength;
      it.lv += 2.4 * strength;
      it.flash = 1;
    },
    update(t, dt, scrollVel = 0, motion = true) {
      const spin = motion ? clamp(scrollVel / 1300, -2.5, 2.5) * 2.4 : 0;
      items.forEach((it, i) => {
        // an object that is dissolving into embers holds still
        const rate = 1 - clamp(it.amt * 20, 0, 1);
        it.ot += dt * rate;
        it.obj.update(it.ot + i * 3);
        it.vel *= Math.exp(-1.45 * dt);
        const sv = (it.vel + spin * (0.2 + 0.8 * it.lit)) * rate;
        it.ang += sv * dt;
        // once the spin dies down the object eases back to face the camera again
        const calm = 1 - clamp(Math.abs(sv) / 1.1, 0, 1);
        it.ang += (Math.round(it.ang / (Math.PI * 2)) * Math.PI * 2 - it.ang) * (1 - Math.exp(-1.1 * dt * calm)) * rate;
        // lift: a damped spring
        it.lv += (-30 * it.ly - 3.4 * it.lv) * dt;
        it.ly += it.lv * dt;
        it.flash *= Math.exp(-2.2 * dt);
        it.rig.position.y = 2.3 + Math.sin(it.ot * 0.6 + i) * 0.06 + it.ly;
        it.rig.rotation.set(Math.sin(it.ot * 0.43 + i * 0.9) * 0.022, it.ang, Math.sin(it.ot * 0.5 + i * 1.7) * 0.026);
        it.lit += (it.want - it.lit) * (1 - Math.pow(0.02, dt));
        it.pad.glowMat.opacity = 0.15 + it.lit * 0.85 + it.flash * 0.9;
      });
    },
  };
}
