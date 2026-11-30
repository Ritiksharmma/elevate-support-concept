// Ember transition between the five solutions. Scroll scrubs it:
//  - the outgoing object dissolves (a noise threshold discards its surface, a hot edge glows) and each lost piece becomes an ember
//    that lifts off, skims the water and flies to a point on the next object;
//  - the next object forms where the embers land.
// The dissolve is added to the shared materials once; a small uniform array gives each object's centre and amount.
// The embers are points sampled from the real meshes (area weighted) at the moment each object freezes for the dissolve.
import * as THREE from 'three';
import { materials } from './mark.js';
import { SERVICE_X, SERVICE_Z } from './artifacts.js';

const DISSOLVE_GLSL = /* glsl */ `
  float dh_(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dn_(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dh_(i), dh_(i + vec3(1,0,0)), f.x), mix(dh_(i + vec3(0,1,0)), dh_(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(dh_(i + vec3(0,0,1)), dh_(i + vec3(1,0,1)), f.x), mix(dh_(i + vec3(0,1,1)), dh_(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float dissolveN(vec3 p){ float n = dn_(p * 3.0) * 0.65 + dn_(p * 7.0) * 0.35; return smoothstep(0.25, 0.75, n); }
`;

const dissolve = {
  uDis: { value: SERVICE_X.map((x) => new THREE.Vector4(x, 2.3, SERVICE_Z, 0)) },
  uDisOn: { value: 0 },
};
let patched = false;

function patchMaterials() {
  if (patched) return;
  patched = true;
  const m = materials();
  for (const key of Object.keys(m)) {
    const mat = m[key];
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDis = dissolve.uDis;
      shader.uniforms.uDisOn = dissolve.uDisOn;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vDW;\nvoid main() {').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
          vec4 dwp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            dwp = instanceMatrix * dwp;
          #endif
          vDW = (modelMatrix * dwp).xyz;`,
      );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          `varying vec3 vDW;\nuniform vec4 uDis[5];\nuniform float uDisOn;\n${DISSOLVE_GLSL}\nvoid main() {`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          float dEdge = 0.0;
          if (uDisOn > 0.5) {
            float dAmt = 0.0;
            for (int i = 0; i < 5; i++) { vec3 dd = vDW - uDis[i].xyz; if (dot(dd, dd) < 4.84) dAmt = uDis[i].w; }
            if (dAmt > 0.001) {
              float dnv = dissolveN(vDW);
              float dk = dAmt * 1.2 - 0.08;
              if (dnv < dk) discard;
              dEdge = 1.0 - smoothstep(0.0, 0.05, dnv - dk);
            }
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          gl_FragColor.rgb += vec3(1.0, 0.36, 0.1) * dEdge * 2.4;`,
        );
    };
    mat.customProgramCacheKey = () => 'elv-dissolve';
    mat.needsUpdate = true;
  }
}

// area-weighted surface sampler over every plain mesh in an object
function prepare(it) {
  if (it.sampler) return it.sampler;
  const meshes = [];
  it.rig.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position) meshes.push(o);
  });
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const list = [];
  let total = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry,
      pos = g.attributes.position,
      idx = g.index;
    const n = (idx ? idx.count : pos.count) / 3;
    const cum = new Float32Array(n);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3,
        i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1,
        i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      acc += b.sub(a).cross(c.sub(a)).length() * 0.5;
      cum[i] = acc;
    }
    if (acc <= 0) continue;
    total += acc;
    list.push({ mesh, cum, area: acc, cumMesh: total });
  }
  it.sampler = { list, total };
  return it.sampler;
}
function search(arr, v, n = arr.length) {
  let lo = 0,
    hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function sampleObject(it, count) {
  const { list, total } = prepare(it);
  it.rig.updateWorldMatrix(true, true);
  const out = new Float32Array(count * 3);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const cm = list.map((l) => l.cumMesh);
  for (let k = 0; k < count; k++) {
    const l = list[search(cm, Math.random() * total)];
    const g = l.mesh.geometry,
      pos = g.attributes.position,
      idx = g.index;
    const tri = search(l.cum, Math.random() * l.area);
    const i0 = idx ? idx.getX(tri * 3) : tri * 3,
      i1 = idx ? idx.getX(tri * 3 + 1) : tri * 3 + 1,
      i2 = idx ? idx.getX(tri * 3 + 2) : tri * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    let r1 = Math.random(),
      r2 = Math.random();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    // barycentric point: A + r1 (B - A) + r2 (C - A)
    const A = a.clone().addScaledVector(b.sub(a), r1).addScaledVector(c.sub(a), r2);
    A.applyMatrix4(l.mesh.matrixWorld);
    out[k * 3] = A.x;
    out[k * 3 + 1] = A.y;
    out[k * 3 + 2] = A.z;
  }
  return out;
}

const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// amounts along one transition u in (0, 1): the outgoing object, and the incoming one
export const outRaw = (u) => sstep(0.12, 0.46, u);
export const outMesh = (u) => outRaw(u) * (1 - sstep(0.56, 0.64, u));
export const inMesh = (u) => sstep(0.0, 0.1, u) * (1 - sstep(0.5, 0.9, u));

export function createEmbers({ artifacts, count = 2600, reduced = false }) {
  patchMaterials();
  const geo = new THREE.BufferGeometry();
  const A = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const B = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const R = new Float32Array(count * 4);
  for (let i = 0; i < R.length; i++) R[i] = Math.random();
  A.setUsage(THREE.DynamicDrawUsage);
  B.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', A);
  geo.setAttribute('aB', B);
  geo.setAttribute('aR', new THREE.BufferAttribute(R, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uU: { value: 0 }, uOut: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aB; attribute vec4 aR;
      uniform float uU, uOut, uT, uPx;
      varying float vA; varying float vHeat;
      ${DISSOLVE_GLSL}
      void main(){
        vec3 A = position, B = aB;
        float nA = dissolveN(A), nB = dissolveN(B);
        float released = step(nA, uOut * 1.2 - 0.08);
        float Ls = 0.14 + 0.38 * nA;
        float Ae = 0.5 + 0.38 * (1.0 - nB);
        float tau = clamp((uU - Ls) / max(Ae - Ls, 0.16), 0.0, 1.0);
        float e = tau * tau * (3.0 - 2.0 * tau);
        float arc = sin(3.14159 * tau);
        vec3 p = mix(A, B, e);
        // lift off, skim the water, rise into the new shape
        float skim = 0.45 + aR.w * 1.1;
        p.y = mix(p.y, skim, arc * 0.62) + arc * (0.35 + aR.x * 0.9);
        float sw = tau * 6.0 + aR.y * 6.2832;
        float wob = arc * (0.25 + aR.z * 0.5);
        p.x += sin(sw + uT * 0.6) * wob;
        p.z += cos(sw * 0.8 + uT * 0.5) * wob;
        // a little shimmer while waiting on the object
        p += (aR.xyz - 0.5) * 0.04 * (1.0 - arc) * sin(uT * 3.0 + aR.w * 40.0);
        p.y = max(p.y, 0.1);
        float alive = released * (1.0 - smoothstep(Ae, Ae + 0.07, uU)) * smoothstep(0.0, 0.015, uU) * (1.0 - smoothstep(0.985, 1.0, uU));
        float flick = 0.75 + 0.25 * sin(uT * 9.0 + aR.x * 50.0);
        vA = alive * flick;
        vHeat = 1.0 - 0.65 * arc;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_PointSize = alive > 0.0 ? clamp(uPx * 46.0 * (0.55 + aR.x * 0.9) * (0.7 + 0.5 * arc) / max(d, 0.1), 1.5, 30.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision mediump float; varying float vA; varying float vHeat;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, r);
        vec3 col = mix(vec3(1.0, 0.2, 0.05), vec3(1.0, 0.72, 0.36), vHeat) * 3.2;
        gl_FragColor = vec4(col * a * a * vA, 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;

  const shapes = [null, null, null, null, null];
  let pairKey = '';
  const stamp = shapes.map(() => 0);
  let stampN = 1;
  const amounts = [0, 0, 0, 0, 0];

  return {
    points,
    dissolve,
    /** svcF: the scroll float measured in solutions (0 = first solution station, 4 = last) */
    update(svcF, t, px) {
      amounts.fill(0);
      let wi = -1,
        u = 0;
      if (!reduced)
        for (let k = 0; k < 4; k++) {
          const uk = svcF - k;
          if (uk > 0.001 && uk < 0.999) {
            wi = k;
            u = uk;
          }
        }
      if (wi >= 0) {
        amounts[wi] = outMesh(u);
        amounts[wi + 1] = Math.max(amounts[wi + 1], inMesh(u));
      }
      let any = 0;
      for (let j = 0; j < 5; j++) {
        dissolve.uDis.value[j].w = amounts[j];
        artifacts.items[j].amt = amounts[j];
        if (amounts[j] > 0) any = 1;
        if (amounts[j] < 0.001) shapes[j] = null;
        else if (amounts[j] >= 0.05 && !shapes[j]) {
          shapes[j] = sampleObject(artifacts.items[j], count);
          stamp[j] = stampN++;
        }
      }
      dissolve.uDisOn.value = any;
      const ready = wi >= 0 && shapes[wi] && shapes[wi + 1];
      points.visible = !!ready;
      if (ready) {
        const key = `${wi}:${stamp[wi]}:${stamp[wi + 1]}`;
        if (key !== pairKey) {
          pairKey = key;
          A.array.set(shapes[wi]);
          B.array.set(shapes[wi + 1]);
          A.needsUpdate = true;
          B.needsUpdate = true;
        }
        mat.uniforms.uU.value = u;
        mat.uniforms.uOut.value = outRaw(u);
        mat.uniforms.uT.value = t;
        mat.uniforms.uPx.value = px;
      }
    },
  };
}
