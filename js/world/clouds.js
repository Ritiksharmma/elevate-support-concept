// A sea of cloud at y = 22: three layered sheets. From below they are a dim, warm ceiling;
// passing through them the screen whites out; from above they are lit gold by the low sun.
import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';

export const CLOUD_Y = 22;

export function createClouds(sunDir, { mobile = false } = {}) {
  const root = new THREE.Group();
  const sheets = [];
  const uniforms = { uTime: { value: 0 }, uSunDir: { value: sunDir } };
  const LAYERS = [
    [0.0, 0.97],
    [2.0, 0.97],
    [1.0, 0.3],
    [3.2, 0.28],
  ];
  for (let i = 0; i < LAYERS.length; i++) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { ...uniforms, uLayer: { value: i }, uAlpha: { value: LAYERS[i][1] } },
      vertexShader: /* glsl */ `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime; uniform vec3 uSunDir; uniform float uLayer; uniform float uAlpha;
        varying vec3 vWorld;
        ${NOISE_GLSL}
        void main(){
          vec2 p = vWorld.xz * 0.018 + vec2(uTime * (0.004 + uLayer * 0.0012) + uLayer * 3.7, uLayer * 1.3);
          float n = fbm(p) * 0.68 + vnoise(p * 3.1 + 7.0) * 0.32;
          float d = smoothstep(0.38 - min(uLayer, 1.0) * 0.03, 0.75, n);
          float dist = length(cameraPosition.xz - vWorld.xz);
          d *= 1.0 - smoothstep(260.0, 520.0, dist);
          bool above = cameraPosition.y > vWorld.y;
          vec3 V = normalize(cameraPosition - vWorld);
          float sunSide = pow(max(dot(-V, uSunDir), 0.0), 6.0);
          vec3 top = mix(vec3(0.16, 0.11, 0.12), vec3(0.62, 0.32, 0.19), smoothstep(0.4, 0.95, n));
          top += vec3(1.0, 0.42, 0.14) * sunSide * 0.55 * smoothstep(0.45, 0.9, n);
          vec3 under = mix(vec3(0.06, 0.05, 0.07), vec3(0.32, 0.17, 0.11), smoothstep(0.4, 0.95, n));
          vec3 col = above ? top : under;
          // near the sheet, fade so the camera can pass through softly
          float near = smoothstep(0.0, 4.0, abs(cameraPosition.y - vWorld.y));
          gl_FragColor = vec4(col, d * (0.55 + 0.45 * near) * uAlpha);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100, 1, 1).rotateX(-Math.PI / 2), mat);
    mesh.position.y = CLOUD_Y + LAYERS[i][0];
    mesh.renderOrder = 2;
    root.add(mesh);
    sheets.push(mesh);
  }

  // puffs: soft camera-facing clouds scattered through the layer, so passing through it has depth and parallax
  const PUFFS = mobile ? 34 : 72;
  const pGeo = new THREE.PlaneGeometry(1, 1);
  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uSunDir: { value: sunDir }, uFade: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vD; varying vec3 vC; varying float vSeed;
      void main(){
        vUv = uv;
        vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vC = c.xyz;
        float sc = length(instanceMatrix[0].xyz);
        vSeed = fract(c.x * 0.137 + c.z * 0.071);
        vec4 mv = viewMatrix * c;
        vD = -mv.z;
        mv.xy += position.xy * sc;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir; uniform float uFade; varying vec2 vUv; varying float vD; varying vec3 vC; varying float vSeed;
      ${NOISE_GLSL}
      void main(){
        vec2 q = vUv - 0.5;
        float r = length(q) * 2.0;
        float n = fbm(q * 3.2 + vSeed * 40.0);
        float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.7);
        a *= a;
        // near fade: the camera slides through a puff without a pop
        a *= smoothstep(2.0, 11.0, vD) * (1.0 - smoothstep(170.0, 320.0, vD));
        bool above = cameraPosition.y > vC.y;
        vec3 V = normalize(vC - cameraPosition);
        float sunSide = pow(max(dot(V, uSunDir), 0.0), 6.0);
        vec3 top = mix(vec3(0.34, 0.17, 0.11), vec3(0.78, 0.42, 0.24), smoothstep(0.3, 0.8, n)) + vec3(1.0, 0.42, 0.14) * sunSide * 0.5;
        vec3 under = mix(vec3(0.07, 0.055, 0.07), vec3(0.3, 0.16, 0.1), smoothstep(0.3, 0.8, n));
        gl_FragColor = vec4(above ? top : under, a * 0.3 * uFade);
      }`,
  });
  const puffs = new THREE.InstancedMesh(pGeo, pMat, PUFFS);
  puffs.frustumCulled = false;
  puffs.renderOrder = 3;
  puffs.layers.set(1);
  const d = new THREE.Object3D();
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.6;
  for (let i = 0; i < PUFFS; i++) {
    d.position.set(-4 + gauss() * 38, CLOUD_Y - 1.2 + rnd() * 5.6, -78 + gauss() * 38);
    d.scale.setScalar(12 + rnd() * 18);
    d.updateMatrix();
    puffs.setMatrixAt(i, d.matrix);
  }
  root.add(puffs);
  return {
    root,
    uniforms,
    sheets,
    puffs,
    // the extra wisps and puffs only matter close to the layer: they fade in as the camera climbs toward it
    setAltitude(y) {
      const f = Math.min(1, Math.max(0, (y - (CLOUD_Y - 13)) / 7));
      pMat.uniforms.uFade.value = f;
      puffs.visible = f > 0.001;
      sheets.forEach((m, i) => {
        if (i > 1) {
          m.material.uniforms.uAlpha.value = LAYERS[i][1] * f;
          m.visible = f > 0.001;
        }
      });
    },
  };
}
