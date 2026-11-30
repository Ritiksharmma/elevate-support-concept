// Liquid water: a small height-field simulation (ping-pong render targets) that the water shader reads as a normal
// perturbation, so the cursor, a touch drag or a click leaves real, spreading ripples and the mirrored sun and mark bend with them.
// The simulation window is a square of water that follows the camera; it scrolls in whole texels, so ripples stay where they were made.
// Also here: splash rings, thin glowing rings that expand on the water when an object is clicked.
import * as THREE from 'three';

const FULL_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const STEP_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tPrev;
  uniform vec2 uTexel;
  uniform vec2 uShift;
  uniform vec4 uSeg;      // cursor segment, uv: p0.xy p1.xy
  uniform vec2 uSegP;     // radius (uv), strength
  uniform vec4 uImp[4];   // point impulses: xy (uv), radius (uv), strength
  uniform float uDamp;
  uniform float uK;
  varying vec2 vUv;
  float bump(float d, float r){ return 0.5 + 0.5 * cos(3.14159265 * min(d / r, 1.0)); }
  void main(){
    vec2 uv = vUv + uShift;
    vec2 c = texture2D(tPrev, uv).rg;
    float l = texture2D(tPrev, uv - vec2(uTexel.x, 0.0)).r;
    float r = texture2D(tPrev, uv + vec2(uTexel.x, 0.0)).r;
    float d = texture2D(tPrev, uv - vec2(0.0, uTexel.y)).r;
    float u = texture2D(tPrev, uv + vec2(0.0, uTexel.y)).r;
    float avg = (l + r + d + u) * 0.25;
    c.g += (avg - c.r) * uK;
    c.g *= uDamp;
    c.r += c.g;
    // the window's edge soaks waves up, so nothing reflects back
    vec2 e = min(vUv, 1.0 - vUv);
    c *= mix(0.86, 1.0, smoothstep(0.0, 0.07, min(e.x, e.y)));
    if (uSegP.y != 0.0) {
      vec2 pa = vUv - uSeg.xy, ba = uSeg.zw - uSeg.xy;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
      c.r += uSegP.y * bump(length(pa - ba * h), uSegP.x);
    }
    for (int i = 0; i < 4; i++) {
      if (uImp[i].w != 0.0) c.r += uImp[i].w * bump(length(vUv - uImp[i].xy), uImp[i].z);
    }
    gl_FragColor = vec4(c, 0.0, 1.0);
  }`;

export function createRipples(renderer, { size = 256, span = 36 } = {}) {
  const mk = () =>
    new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    });
  let a = mk(),
    b = mk();
  const uniforms = {
    tPrev: { value: null },
    uTexel: { value: new THREE.Vector2(1 / size, 1 / size) },
    uShift: { value: new THREE.Vector2() },
    uSeg: { value: new THREE.Vector4() },
    uSegP: { value: new THREE.Vector2() },
    uImp: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uDamp: { value: 0.9965 },
    uK: { value: 0.62 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FULL_VERT,
    fragmentShader: STEP_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scn = new THREE.Scene();
  scn.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const texel = span / size;
  const center = new THREE.Vector2(1e9, 1e9);
  const queue = [];
  const tmp = new THREE.Vector2();

  function toUv(x, z, out) {
    return out.set((x - center.x) / span + 0.5, (z - center.y) / span + 0.5);
  }

  function clear() {
    const prev = renderer.getRenderTarget();
    const c = new THREE.Color();
    renderer.getClearColor(c);
    const ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    for (const t of [a, b]) {
      renderer.setRenderTarget(t);
      renderer.clear(true, false, false);
    }
    renderer.setClearColor(c, ca);
    renderer.setRenderTarget(prev);
  }

  const api = {
    span,
    size,
    texel,
    get texture() {
      return a.texture;
    },
    get center() {
      return center;
    },
    /** a ripple at a world position (x, z); radius in metres; delay in seconds */
    splash(x, z, strength = 0.2, radius = 0.5, delay = 0) {
      queue.push({ x, z, s: strength, r: radius, delay });
    },
    /** advance the field one step. seg = [x0, z0, x1, z1] or null, in world metres */
    step(dt, focusX, focusZ, seg, segRadius, segStrength) {
      // slide the window, in whole texels
      const nx = Math.round(focusX / texel) * texel,
        nz = Math.round(focusZ / texel) * texel;
      const far = Math.abs(nx - center.x) > span * 0.6 || Math.abs(nz - center.y) > span * 0.6;
      if (far) {
        center.set(nx, nz);
        clear();
        uniforms.uShift.value.set(0, 0);
      } else {
        // only re-centre once the focus has wandered a little, so tiny camera moves do not churn
        const dx = nx - center.x,
          dz = nz - center.y;
        if (Math.abs(dx) > texel * 3 || Math.abs(dz) > texel * 3) {
          uniforms.uShift.value.set(dx / span, dz / span);
          center.set(nx, nz);
        } else uniforms.uShift.value.set(0, 0);
      }
      const imp = uniforms.uImp.value;
      imp.forEach((v) => v.set(0, 0, 0.01, 0));
      let n = 0;
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i];
        q.delay -= dt;
        if (q.delay > 0) continue;
        if (n < 4) {
          toUv(q.x, q.z, tmp);
          imp[n++].set(tmp.x, tmp.y, q.r / span, q.s);
          queue.splice(i, 1);
        }
      }
      if (seg) {
        toUv(seg[0], seg[1], tmp);
        const x0 = tmp.x,
          y0 = tmp.y;
        toUv(seg[2], seg[3], tmp);
        uniforms.uSeg.value.set(x0, y0, tmp.x, tmp.y);
        uniforms.uSegP.value.set(segRadius / span, segStrength);
      } else uniforms.uSegP.value.set(0.01, 0);

      uniforms.tPrev.value = a.texture;
      const prev = renderer.getRenderTarget();
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      renderer.setRenderTarget(b);
      renderer.render(scn, cam);
      renderer.setRenderTarget(prev);
      renderer.xr.enabled = xr;
      [a, b] = [b, a];
    },
    idle() {
      /* keep the field alive but cheap: nothing to do while the water is out of view */
    },
    dispose() {
      a.dispose();
      b.dispose();
      mat.dispose();
    },
  };
  return api;
}

// Splash rings: a pool of flat quads on the water; each draws two expanding glowing rings and fades.
export function createSplashes(scene, { max = 5, maxRadius = 3.4 } = {}) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const pool = [];
  for (let i = 0; i < max; i++) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uAge: { value: 1 } },
      vertexShader:
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        precision highp float; uniform float uAge; varying vec2 vUv;
        float ring(float r, float c, float w){ float x = (r - c) / w; return exp(-x * x); }
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float p = 1.0 - pow(1.0 - uAge, 2.2);
          float a = ring(r, p, 0.028 + 0.02 * uAge) + 0.5 * ring(r, p * 0.66, 0.032) ;
          float fade = pow(1.0 - uAge, 1.6) * smoothstep(1.0, 0.85, r);
          gl_FragColor = vec4(vec3(1.0, 0.55, 0.25) * 2.0 * a * fade, 1.0);
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.renderOrder = 3;
    m.frustumCulled = false;
    m.layers.set(1);
    m.userData.age = 1;
    m.userData.dur = 1.3;
    scene.add(m);
    pool.push(m);
  }
  let next = 0;
  return {
    pool,
    add(x, z, radius = maxRadius) {
      const m = pool[next++ % max];
      m.position.set(x, 0.035, z);
      m.scale.setScalar(radius);
      m.userData.age = 0;
      m.visible = true;
    },
    update(dt) {
      for (const m of pool) {
        if (!m.visible) continue;
        m.userData.age += dt / m.userData.dur;
        if (m.userData.age >= 1) {
          m.visible = false;
          continue;
        }
        m.material.uniforms.uAge.value = m.userData.age;
      }
    },
  };
}
