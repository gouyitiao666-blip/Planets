import * as THREE from 'three'
import { GLSL_NOISE3, GLSL_PLANET_SURFACE, type PlanetDef } from './Planets'
import { EARTH_TEX } from './planetMaterial'

/* ---------------------------------------------------------------------------
 * Immersive planet-scene dressing: one config table + shared builders.
 * Each planet's close-up is assembled from the same parts — hero surface
 * material, cloud layer, atmosphere/dust shell, moons, back glow, rings —
 * driven entirely by the HERO table below.
 * ------------------------------------------------------------------------- */

export interface HeroDressing {
  camDist: number
  lightDir: [number, number, number]
  clouds?: {
    tint: [number, number, number]
    coverage: number // lower = denser cover
    scale: number
    speed: number
    opacity: number
  }
  nightLights?: boolean
  oceanGlint?: boolean
  shell?: {
    color: [number, number, number]
    power: number
    intensity: number
    radiusMul: number
  }
  rings?: {
    innerMul: number
    outerMul: number
    reveal: number
    rot: [number, number, number]
  }
  moons?: {
    dist: number // in planet radii
    size: number // in planet radii
    color: [number, number, number]
    speed: number
    phase: number
  }[]
  glow?: { color: [number, number, number]; strength: number; scale: number }
}

export const HERO: Record<string, HeroDressing> = {
  Mercury: {
    camDist: 4.1,
    lightDir: [-0.95, 0.12, 0.35], // near side-on: a hard, cratered terminator
    shell: { color: [0.75, 0.68, 0.6], power: 3.0, intensity: 0.16, radiusMul: 1.05 },
  },
  Venus: {
    camDist: 4.4,
    lightDir: [-0.7, 0.25, 0.6],
    clouds: { tint: [0.95, 0.85, 0.6], coverage: 0.18, scale: 2.6, speed: 2.2, opacity: 0.95 },
    // tight rim: a wide shell band read as a detached "ghost curve"
    shell: { color: [0.95, 0.85, 0.55], power: 3.4, intensity: 0.5, radiusMul: 1.05 },
  },
  Earth: {
    camDist: 4.6,
    // side-on: a real terminator, with the night half showing city lights
    lightDir: [-0.85, 0.16, 0.5],
    clouds: { tint: [1, 1, 1], coverage: 0.48, scale: 3.2, speed: 1, opacity: 0.85 },
    nightLights: true,
    oceanGlint: true,
    // tight rim: a wide shell band read as a detached "ghost curve"
    shell: { color: [0.35, 0.6, 1.0], power: 3.2, intensity: 0.9, radiusMul: 1.07 },
    moons: [{ dist: 3.1, size: 0.24, color: [0.76, 0.75, 0.73], speed: 0.05, phase: 2.2 }],
  },
  Mars: {
    camDist: 4.2,
    lightDir: [-0.9, 0.16, 0.42],
    shell: { color: [0.85, 0.6, 0.42], power: 2.6, intensity: 0.22, radiusMul: 1.06 },
    moons: [
      { dist: 2.0, size: 0.04, color: [0.6, 0.55, 0.5], speed: 0.5, phase: 0.6 },
      { dist: 2.8, size: 0.03, color: [0.55, 0.5, 0.46], speed: 0.3, phase: 3.6 },
    ],
  },
  Jupiter: {
    camDist: 5.3,
    lightDir: [-0.6, 0.3, 0.72],
    shell: { color: [0.9, 0.75, 0.55], power: 2.6, intensity: 0.28, radiusMul: 1.07 },
    moons: [
      { dist: 2.3, size: 0.07, color: [0.9, 0.8, 0.45], speed: 0.3, phase: 0.8 }, // Io
      { dist: 2.9, size: 0.06, color: [0.85, 0.82, 0.78], speed: 0.22, phase: 2.9 }, // Europa
      { dist: 3.6, size: 0.1, color: [0.7, 0.66, 0.6], speed: 0.15, phase: 4.6 }, // Ganymede
      { dist: 4.4, size: 0.09, color: [0.55, 0.5, 0.46], speed: 0.1, phase: 1.9 }, // Callisto
    ],
  },
  Saturn: {
    camDist: 6.6,
    lightDir: [-0.85, 0.25, 0.5],
    shell: { color: [0.9, 0.85, 0.65], power: 2.8, intensity: 0.2, radiusMul: 1.06 },
    rings: { innerMul: 1.3, outerMul: 2.2, reveal: 1, rot: [Math.PI / 2 - 0.42, 0, 0.12] },
  },
  Uranus: {
    camDist: 4.8,
    lightDir: [-0.6, 0.28, 0.72],
    shell: { color: [0.55, 0.85, 0.85], power: 2.4, intensity: 0.4, radiusMul: 1.08 },
    // no faint ring: at whisper opacity it read as a stray curve behind the
    // planet rather than a ring — the soft glow carries the ice-giant mood
    glow: { color: [0.45, 0.8, 0.8], strength: 0.4, scale: 7 },
  },
  Neptune: {
    camDist: 4.8,
    lightDir: [-0.66, 0.3, 0.66],
    shell: { color: [0.4, 0.55, 1.0], power: 2.3, intensity: 0.5, radiusMul: 1.09 },
    glow: { color: [0.35, 0.5, 1.0], strength: 0.5, scale: 7 },
  },
}

/* ------------------------------ hero surface ----------------------------- */

const HERO_VERT = `
varying vec2 vUv;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vObjNormal = normal;
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const HERO_FRAG = `
precision highp float;
varying vec2 vUv;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
uniform float uType;
uniform vec4 uMisc;
uniform vec3 uCA, uCB, uCC;
uniform vec4 uAtmo;
uniform float uUseTex;
uniform sampler2D uTex;
uniform vec3 uLightDir;
uniform vec3 uCamPos;
uniform float uNight;
uniform float uNightBoost;
uniform float uGlint;
uniform vec3 uCutDir;
uniform float uCutOff;
uniform vec3 uCenter;
${GLSL_NOISE3}
${GLSL_PLANET_SURFACE}
void main(){
  // layer cutaway: slice the globe open along uCutDir (uCutOff huge = off)
  if (dot(vWorldPos - uCenter, uCutDir) > uCutOff) discard;
  vec3 nObj = normalize(vObjNormal);
  vec4 texc = texture2D(uTex, vUv);
  vec3 base = uUseTex > 0.5 ? texc.rgb : planetColor(nObj);
  float diff = dot(normalize(vWorldNormal), uLightDir);
  float light = 0.16 + 0.95 * smoothstep(-0.25, 0.6, diff);
  light += 0.1 * smoothstep(0.0, 1.0, abs(normalize(vViewNormal).z));
  vec3 col = base * light;
  // ocean mask straight from the blue-marble pixels: blue-dominant = water,
  // with a luminance cutoff so polar ice doesn't count
  float lum = dot(texc.rgb, vec3(0.333));
  float ocean = smoothstep(0.02, 0.12, texc.b - max(texc.r, texc.g))
    * (1.0 - smoothstep(0.55, 0.75, lum)) * uUseTex;
  if (uGlint > 0.5) {
    // sun glint on open water, day side only
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 Rl = reflect(-uLightDir, normalize(vWorldNormal));
    col += vec3(1.0, 0.9, 0.7) * pow(max(dot(Rl, V), 0.0), 90.0)
      * ocean * max(diff, 0.0) * 0.9;
  }
  if (uNight > 0.5) {
    // warm city lights sprinkled on night-side land, clustered by low-freq
    // fbm; uNightBoost turns them up for the zoomed layer views
    float landDark = (1.0 - ocean) * smoothstep(0.05, -0.25, diff);
    float sprinkle = pow(fbm3(nObj * 28.0), 3.0)
      * smoothstep(0.45, 0.8, fbm3(nObj * 6.0 + 3.7));
    col += vec3(1.0, 0.72, 0.38) * landDark * sprinkle * 2.6 * uNightBoost;
  }
  float fres = pow(1.0 - abs(normalize(vViewNormal).z), 2.6);
  col += uAtmo.rgb * fres * uAtmo.a * (0.3 + 0.8 * max(diff, 0.0));
  gl_FragColor = vec4(col, 1.0);
}
`

export function makeHeroPlanetMaterial(def: PlanetDef, d: HeroDressing) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: HERO_VERT,
    fragmentShader: HERO_FRAG,
    uniforms: {
      uType: { value: def.type },
      uMisc: { value: new THREE.Vector4(...def.misc) },
      uCA: { value: new THREE.Vector3(...def.colorA) },
      uCB: { value: new THREE.Vector3(...def.colorB) },
      uCC: { value: new THREE.Vector3(...def.colorC) },
      uAtmo: { value: new THREE.Vector4(...def.atmo) },
      uUseTex: { value: 0 },
      uTex: { value: null },
      uLightDir: { value: new THREE.Vector3(...d.lightDir).normalize() },
      uCamPos: { value: new THREE.Vector3() },
      uNight: { value: d.nightLights ? 1 : 0 },
      uNightBoost: { value: 1 },
      uGlint: { value: d.oceanGlint ? 1 : 0 },
      uCutDir: { value: new THREE.Vector3(0.85, 0.15, 0.5).normalize() },
      uCutOff: { value: 999 },
      uCenter: { value: new THREE.Vector3() },
    },
    // DoubleSide only where the cutaway needs the bowl interior (Earth) —
    // everywhere else front faces only, so no backface fringe at the limb
    side: def.type === 2 ? THREE.DoubleSide : THREE.FrontSide,
  })
  if (def.type === 2) {
    new THREE.TextureLoader().load(EARTH_TEX, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      mat.uniforms.uTex.value = tex
      mat.uniforms.uUseTex.value = 1
    })
  }
  return mat
}

/* ------------------------------ cloud layer ------------------------------ */

const CLOUD_VERT = `
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
void main() {
  vObjNormal = normal;
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const CLOUD_FRAG = `
precision highp float;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
uniform float uTime;
uniform vec3 uLightDir;
uniform vec3 uTint;
uniform float uCoverage;
uniform float uScale;
uniform float uOpacity;
${GLSL_NOISE3}
void main(){
  vec3 n = normalize(vObjNormal);
  vec3 p = n * uScale;
  // domain-warped, slowly drifting cover
  float w1 = fbm3(p * 0.7 + vec3(uTime * 0.02, 0.0, 0.0));
  float w2 = fbm3(p * 0.7 + vec3(7.3, 3.1, 0.0));
  float c = fbm3(p + vec3(w1, w2, 0.0) * 1.3 + vec3(uTime * 0.028, 0.0, uTime * 0.015));
  float a = smoothstep(uCoverage, uCoverage + 0.28, c) * uOpacity;
  float diff = dot(normalize(vWorldNormal), uLightDir);
  float light = 0.06 + 1.0 * smoothstep(-0.2, 0.55, diff);
  // clouds dissolve into the night side instead of smearing it brown
  a *= 0.25 + 0.75 * smoothstep(-0.25, 0.3, diff);
  gl_FragColor = vec4(uTint * light, a);
}
`

export function makeCloudLayer(cfg: NonNullable<HeroDressing['clouds']>) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: new THREE.Vector3(0, 0, 1) },
      uTint: { value: new THREE.Vector3(...cfg.tint) },
      uCoverage: { value: cfg.coverage },
      uScale: { value: cfg.scale },
      uOpacity: { value: cfg.opacity },
    },
  })
  return mat
}

/* --------------------------- atmosphere shell ---------------------------- */

const SHELL_VERT = `
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
void main() {
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const SHELL_FRAG = `
precision highp float;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
uniform vec3 uColor;
uniform float uPower;
uniform float uIntensity;
uniform vec3 uLightDir;
void main(){
  // BackSide shell: glow rises from the outer silhouette toward the limb
  float az = abs(normalize(vViewNormal).z);
  float glow = pow(smoothstep(0.0, 0.5, az), uPower) * uIntensity;
  // brighter on the sunlit limb, never fully dark on the night side
  float sun = 0.35 + 0.65 * smoothstep(-0.3, 0.6, dot(normalize(vWorldNormal), uLightDir));
  gl_FragColor = vec4(uColor * glow * sun, glow * sun);
}
`

export function makeAtmoShell(cfg: NonNullable<HeroDressing['shell']>) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SHELL_VERT,
    fragmentShader: SHELL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Vector3(...cfg.color) },
      uPower: { value: cfg.power },
      uIntensity: { value: cfg.intensity },
      uLightDir: { value: new THREE.Vector3(0, 0, 1) },
    },
  })
  return mat
}

/* --------------------------------- moons --------------------------------- */

const MOON_VERT = `
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
void main() {
  vObjNormal = normal;
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const MOON_FRAG = `
precision highp float;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
uniform vec3 uColor;
uniform vec3 uLightDir;
${GLSL_NOISE3}
void main(){
  vec3 n = normalize(vObjNormal);
  float tex = 0.72 + 0.38 * fbm3(n * 7.0);
  float crater = smoothstep(0.62, 0.78, vnoise(n * 12.0));
  vec3 base = uColor * tex * (1.0 - 0.28 * crater);
  float diff = dot(normalize(vWorldNormal), uLightDir);
  // generous ambient + camera fill: a moon crossing the bright disc must
  // never read as a black hole punched in the planet
  float light = 0.3 + 0.85 * smoothstep(-0.2, 0.6, diff);
  light += 0.18 * smoothstep(0.0, 1.0, abs(normalize(vViewNormal).z));
  gl_FragColor = vec4(base * light, 1.0);
}
`

export function makeMoonMaterial(color: [number, number, number]) {
  return new THREE.ShaderMaterial({
    vertexShader: MOON_VERT,
    fragmentShader: MOON_FRAG,
    uniforms: {
      uColor: { value: new THREE.Vector3(...color) },
      uLightDir: { value: new THREE.Vector3(0, 0, 1) },
    },
  })
}

/* ------------------------- interior layers (Earth) ------------------------ */

const INNER_VERT = `
varying vec3 vObjNormal;
varying vec3 vWorldPos;
void main() {
  vObjNormal = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const INNER_FRAG = `
precision highp float;
varying vec3 vObjNormal;
varying vec3 vWorldPos;
uniform vec3 uColor;
uniform float uEmis;
uniform vec3 uCutDir;
uniform float uCutOff;
uniform vec3 uCenter;
${GLSL_NOISE3}
void main(){
  // sliced by the same plane as the crust, so the layers read as nested rings
  if (dot(vWorldPos - uCenter, uCutDir) > uCutOff) discard;
  vec3 n = normalize(vObjNormal);
  float tex = 0.7 + 0.5 * fbm3(n * 5.0);
  vec3 col = uColor * tex * (0.55 + uEmis * 0.85);
  gl_FragColor = vec4(col, 1.0);
}
`

/**
 * The molten interior revealed by the Core cutaway: mantle, liquid outer
 * core, and the white-hot solid inner core. They live inside the planet
 * permanently — the opaque crust hides them until the slice opens.
 */
export function makeInnerLayers(R: number) {
  const spec: { r: number; color: [number, number, number]; emis: number }[] = [
    { r: 0.84, color: [0.85, 0.3, 0.12], emis: 0.5 }, // mantle
    { r: 0.5, color: [1.0, 0.55, 0.15], emis: 0.95 }, // outer core (liquid iron)
    { r: 0.24, color: [1.0, 0.92, 0.7], emis: 1.55 }, // inner core (solid iron)
  ]
  return spec.map(({ r, color, emis }) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: INNER_VERT,
      fragmentShader: INNER_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Vector3(...color) },
        uEmis: { value: emis },
        uCutDir: { value: new THREE.Vector3(0.85, 0.15, 0.5).normalize() },
        uCutOff: { value: 999 },
        uCenter: { value: new THREE.Vector3() },
      },
    })
    return { mat, radius: R * r }
  })
}

/* ------------------------------- back glow ------------------------------- */

export function makeBackGlow(cfg: NonNullable<HeroDressing['glow']>) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const ctx = cv.getContext('2d')!
  const [r, g, b] = cfg.color.map((c) => Math.round(c * 255))
  const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, `rgba(${r},${g},${b},${cfg.strength})`)
  gr.addColorStop(0.55, `rgba(${r},${g},${b},${cfg.strength * 0.3})`)
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
  ctx.fillStyle = gr
  ctx.fillRect(0, 0, 128, 128)
  const mat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(cv),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.setScalar(cfg.scale)
  return { sprite, mat }
}

/* ------------------------------ scene stars ------------------------------ */

const SCENE_STAR_VERT = `
attribute float aSize;
attribute float aPhase;
uniform float uPx;
uniform float uTime;
varying float vTw;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vTw = 0.62 + 0.38 * sin(uTime * 1.4 + aPhase);
  gl_PointSize = min(aSize * uPx * vTw / max(-mv.z, 0.1), 5.0);
}
`

const SCENE_STAR_FRAG = `
precision highp float;
varying float vTw;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float a = pow(smoothstep(0.5, 0.0, length(d)), 1.8);
  gl_FragColor = vec4(vec3(0.85, 0.9, 1.0), a * vTw * 0.8);
}
`

export function makeSceneStars(n = 900) {
  const pos = new Float32Array(n * 3)
  const size = new Float32Array(n)
  const phase = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1
    const th = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const d = 30 + Math.random() * 20
    pos[i * 3] = s * Math.cos(th) * d
    pos[i * 3 + 1] = u * d
    pos[i * 3 + 2] = s * Math.sin(th) * d
    size[i] = 0.35 + Math.pow(Math.random(), 2.2) * 1.1
    phase[i] = Math.random() * Math.PI * 2
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  const mat = new THREE.ShaderMaterial({
    vertexShader: SCENE_STAR_VERT,
    fragmentShader: SCENE_STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 400 }, uTime: { value: 0 } },
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  return { points, geo, mat }
}
