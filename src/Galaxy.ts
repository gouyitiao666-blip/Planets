import * as THREE from 'three'

export const GALAXY_R = 60
// world offset for the galaxy so the solar system (world origin) sits ~0.58·R
// out along the disk — i.e. in a spiral arm, not at the core
export const GALAXY_CENTER = new THREE.Vector3(-34, 0, -6)

const ARMS = 3
const WIND = 0.11 // radians of spiral winding per unit radius
// rotates the whole arm pattern so arm #0 threads the solar system's
// galaxy-local position (r≈34.5, θ≈0.166): the "you are here" marker must sit
// INSIDE a band of stars, not in an inter-arm gap.
// θ_solar − r_solar·WIND = 0.166 − 34.47·0.11 (mod 2π)
const ARM_PHASE = 2.657

const gauss = () =>
  (Math.random() + Math.random() + Math.random() - 1.5) / 1.5

const STAR_VERT = `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
varying vec3 vColor;
varying float vTw;
uniform float uTime;
uniform float uPx;
void main(){
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.75 + 0.25 * sin(aPhase + uTime * 1.2);
  vTw = tw;
  // clamp so a point that happens to pass very close to the camera (e.g.
  // mid cosmic-zoom) never blows up into a screen-filling blob
  gl_PointSize = min(aSize * uPx * tw / max(-mv.z, 0.1), 24.0);
}
`
const STAR_FRAG = `
precision highp float;
varying vec3 vColor; varying float vTw;
uniform float uOpacity;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  // tight core + fast falloff: overlapping stars build colour gradually
  // instead of instantly saturating to white under additive blending
  float a = pow(smoothstep(0.5, 0.0, length(d)), 1.7);
  gl_FragColor = vec4(vColor, a * vTw * uOpacity);
}
`

const WARM = new THREE.Color(1.0, 0.87, 0.62) // champagne
const CORE = new THREE.Color(1.0, 0.78, 0.46) // deep amber bulge
const ARM = new THREE.Color(0.5, 0.65, 1.0) // young blue arms
const VIOLET = new THREE.Color(0.58, 0.48, 0.95) // outer-fringe violet
const KNOT = new THREE.Color(1.0, 0.5, 0.72) // pink HII nurseries
const AMBER = new THREE.Color(1.0, 0.62, 0.3) // rare warm giants
const DUST = new THREE.Color(0.3, 0.19, 0.12) // brown dust lanes
const CYAN = new THREE.Color(0.5, 0.88, 1.0) // the Orion spur highlight

export interface GalaxyOpts {
  radius?: number
  diskN?: number
  coreN?: number
  arms?: number
  /** >1 smears the arms together into a smooth disk (distant galaxies) */
  scatterMul?: number
  tiltX?: number
  center?: THREE.Vector3
  warm?: THREE.Color
  arm?: THREE.Color
  core?: THREE.Color
  knot?: THREE.Color
}

/**
 * A realistic-ish spiral galaxy as one additive point cloud: log-spiral arms in
 * a thin disk, a warm spherical core bulge, bluish arms with pink HII knots and
 * a few dust-dimmed stars. Built centred at the origin, then positioned at
 * `opts.center` (defaults to GALAXY_CENTER, so the world origin/solar system
 * lands in a spiral arm). Options let the same generator double as Andromeda,
 * Triangulum, etc. for the Local Group, further out along the zoom.
 */
export function makeGalaxy(opts: GalaxyOpts = {}) {
  const R = opts.radius ?? GALAXY_R
  const DISK_N = opts.diskN ?? 90000
  const CORE_N = opts.coreN ?? 14000
  const ARM_COUNT = opts.arms ?? ARMS
  const warmC = opts.warm ?? WARM
  const armC = opts.arm ?? ARM
  const coreC = opts.core ?? CORE
  const knotC = opts.knot ?? KNOT
  // only the Milky Way (default placement) gets the violet fringe and the
  // cyan Orion-spur highlight around the solar system's local position
  const isMilkyWay = !opts.center
  const tilt = opts.tiltX ?? 0.32
  const solarLocal = GALAXY_CENTER.clone()
    .multiplyScalar(-1)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt)
  const N = DISK_N + CORE_N
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const size = new Float32Array(N)
  const phase = new Float32Array(N)
  const c = new THREE.Color()

  for (let i = 0; i < DISK_N; i++) {
    const r = Math.pow(Math.random(), 1.7) * R
    const arm = Math.floor(Math.random() * ARM_COUNT)
    const base = (arm * Math.PI * 2) / ARM_COUNT
    const scatterG = gauss()
    const scatter = scatterG * (0.18 + 0.5 * (1 - r / R)) * (opts.scatterMul ?? 1)
    const ang = base + ARM_PHASE + (r / R) * WIND * GALAXY_R + scatter
    const thick = (0.6 + 4.0 * Math.exp(-r / (R * 0.133))) * (R / GALAXY_R)
    pos[i * 3] = Math.cos(ang) * r
    pos[i * 3 + 1] = gauss() * thick
    pos[i * 3 + 2] = Math.sin(ang) * r
    // colour: warm champagne core → blue arms → violet outer fringe
    c.copy(warmC).lerp(armC, THREE.MathUtils.smoothstep(r, R * 0.12, R * 0.55))
    if (isMilkyWay) c.lerp(VIOLET, THREE.MathUtils.smoothstep(r, R * 0.62, R) * 0.7)
    let dim = Math.random() < 0.16 ? 0.35 : 1
    size[i] = 0.28 + Math.pow(Math.random(), 2.8) * 2.0
    // dust lane: a brown, dimmed channel hugging one flank of each arm
    if (scatterG > 0.35 && scatterG < 0.85 && r > R * 0.14 && Math.random() < 0.8) {
      c.copy(DUST)
      dim = 0.45
    } else if (Math.random() < 0.035) {
      c.copy(knotC) // pink HII nursery
      size[i] *= 1.5
    } else if (Math.random() < 0.012) {
      c.copy(AMBER) // rare warm giant
      size[i] *= 1.8
    }
    // the Orion spur: a cyan-lit stretch of arm around the solar system
    if (isMilkyWay) {
      const dx = pos[i * 3] - solarLocal.x
      const dy = pos[i * 3 + 1] - solarLocal.y
      const dz = pos[i * 3 + 2] - solarLocal.z
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (d < 13) {
        const k = 1 - d / 13
        c.lerp(CYAN, k * 0.85)
        dim = Math.min(1.1, dim + k * 0.5)
        size[i] *= 1 + k * 0.6
      }
    }
    col[i * 3] = c.r * dim
    col[i * 3 + 1] = c.g * dim
    col[i * 3 + 2] = c.b * dim
    phase[i] = Math.random() * Math.PI * 2
  }

  for (let i = DISK_N; i < N; i++) {
    // spherical warm core bulge
    const u = Math.random() * 2 - 1
    const th = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const rr = Math.pow(Math.random(), 2.0) * (R * 0.15)
    pos[i * 3] = s * Math.cos(th) * rr
    pos[i * 3 + 1] = u * rr * 0.7
    pos[i * 3 + 2] = s * Math.sin(th) * rr
    c.copy(coreC).lerp(warmC, Math.random())
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
    size[i] = 0.45 + Math.pow(Math.random(), 2) * 1.6
    phase[i] = Math.random() * Math.PI * 2
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  const mat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uOpacity: { value: 0 } },
  })
  const points = new THREE.Points(geo, mat)
  points.position.copy(opts.center ?? GALAXY_CENTER)
  points.rotation.x = opts.tiltX ?? 0.32 // slight tilt for a 3/4 view of the disk
  points.frustumCulled = false
  return { points, mat, radius: R }
}

/* --------------------- the Local Group (further zoom) ------------------- */
// Real separations, scaled down to the same world units as GALAXY_R (60 units
// ≈ 100,000 ly across) — Andromeda sits ~2.5M ly away, Triangulum ~2.7M ly.
export const ANDROMEDA_CENTER = GALAXY_CENTER.clone().add(
  new THREE.Vector3(1500, 130, -420),
)
export const TRIANGULUM_CENTER = GALAXY_CENTER.clone().add(
  new THREE.Vector3(980, -90, 640),
)
export const ANDROMEDA_R = 46
export const TRIANGULUM_R = 18

export function makeAndromeda() {
  return makeGalaxy({
    radius: ANDROMEDA_R,
    diskN: 30000,
    coreN: 7000,
    // several overlapping, heavily smeared arms → a smooth warm oval from
    // afar (crisp arms seen inclined read as an artificial "ring")
    arms: 5,
    scatterMul: 2.4,
    tiltX: 1.12, // steeply inclined, near edge-on — M31's real orientation
    center: ANDROMEDA_CENTER,
    warm: new THREE.Color(1.0, 0.88, 0.64),
    arm: new THREE.Color(0.88, 0.76, 0.6),
    core: new THREE.Color(1.0, 0.84, 0.54),
    knot: new THREE.Color(0.75, 0.82, 1.0),
  })
}

export function makeTriangulum() {
  return makeGalaxy({
    radius: TRIANGULUM_R,
    diskN: 9000,
    coreN: 1600,
    arms: 2,
    tiltX: 0.18,
    center: TRIANGULUM_CENTER,
    warm: new THREE.Color(0.78, 0.84, 1.0),
    arm: new THREE.Color(0.62, 0.76, 1.0),
    core: new THREE.Color(0.92, 0.88, 0.72),
    knot: new THREE.Color(1.0, 0.6, 0.8),
  })
}

/**
 * The rest of the Local Group as one point cloud (positions local to the
 * Milky Way's centre): the two Magellanic Clouds as irregular grainy clumps
 * just below our disk, plus ~26 dwarf companions — most clustered as
 * satellites around the Milky Way and Andromeda (as in reality), a few
 * drifting in the field between.
 */
export function makeDwarfGalaxies() {
  const pts: number[] = []
  const cols: number[] = []
  const sizes: number[] = []
  const c = new THREE.Color()

  const blob = (
    cx: number,
    cy: number,
    cz: number,
    r: number,
    n: number,
    baseHue: number,
    knots: boolean,
    lum = 0.6,
    sizeMul = 1,
  ) => {
    for (let i = 0; i < n; i++) {
      pts.push(cx + gauss() * r, cy + gauss() * r * 0.55, cz + gauss() * r)
      if (knots && Math.random() < 0.06) c.copy(KNOT)
      else c.setHSL(baseHue + (Math.random() - 0.5) * 0.05, 0.25 + Math.random() * 0.25, lum + Math.random() * 0.25)
      cols.push(c.r, c.g, c.b)
      sizes.push((1.2 + Math.pow(Math.random(), 2) * 3.2) * sizeMul)
    }
  }

  // the Magellanic Clouds — irregular, blue-white, pink star-forming knots
  blob(150, -110, 85, 22, 1500, 0.58, true)
  blob(205, -140, 45, 14, 900, 0.6, true)

  const A = ANDROMEDA_CENTER.clone().sub(GALAXY_CENTER)

  // brighter mid-size members, placed roughly as in the reference chart:
  // M32 hugging Andromeda, the NGC 147/185 pair above it, starburst IC 10,
  // and NGC 6822 / IC 1613 adrift in the field between the two spirals
  blob(A.x - 60, A.y + 40, A.z + 30, 8, 260, 0.09, false) // M32
  blob(A.x + 90, A.y + 150, A.z - 60, 9, 240, 0.1, false) // NGC 185
  blob(A.x + 130, A.y + 175, A.z - 30, 8, 220, 0.09, false) // NGC 147
  blob(A.x - 40, A.y + 205, A.z + 90, 10, 280, 0.58, true) // IC 10
  blob(A.x * 0.45, -140, A.z * 0.45 + 160, 11, 300, 0.57, true) // NGC 6822
  blob(A.x * 0.55, 120, A.z * 0.55 - 140, 9, 240, 0.56, false) // IC 1613

  // dwarf satellites: Milky Way halo, Andromeda halo, and a few field dwarfs
  for (let i = 0; i < 44; i++) {
    const roll = Math.random()
    let cx: number, cy: number, cz: number
    if (roll < 0.5) {
      // Milky Way companion (Draco, Ursa Minor, Sculptor, Leo I/II …)
      const d = 160 + Math.random() * 320
      const a = Math.random() * Math.PI * 2
      cx = Math.cos(a) * d
      cy = (Math.random() - 0.5) * 260
      cz = Math.sin(a) * d
    } else if (roll < 0.85) {
      // Andromeda companion (M32, NGC 147/185, Andromeda I–V …)
      const d = 120 + Math.random() * 300
      const a = Math.random() * Math.PI * 2
      cx = A.x + Math.cos(a) * d
      cy = A.y + (Math.random() - 0.5) * 240
      cz = A.z + Math.sin(a) * d
    } else {
      // field dwarf between the spirals (NGC 6822, IC 10 …)
      const t = 0.2 + Math.random() * 0.6
      cx = A.x * t + (Math.random() - 0.5) * 380
      cy = A.y * t + (Math.random() - 0.5) * 300
      cz = A.z * t + (Math.random() - 0.5) * 380
    }
    // warm dwarf ellipticals vs cool dwarf irregulars
    const hue = Math.random() < 0.5 ? 0.09 + Math.random() * 0.05 : 0.55 + Math.random() * 0.08
    blob(cx, cy, cz, 5 + Math.random() * 9, 45 + Math.floor(Math.random() * 45), hue, false)
  }

  // the wider cosmic web: hundreds of faint galaxies, dozens of dim
  // neighbouring groups and a few larger fuzzy neighbours filling the whole
  // frame — kept quiet (low luminance, champagne-and-slate-blue tints) so
  // the Local Group trio still leads
  for (let i = 0; i < 900; i++) {
    const u = Math.random() * 2 - 1
    const th = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const d = 550 + Math.pow(Math.random(), 0.7) * 2200
    pts.push(
      A.x * 0.5 + s * Math.cos(th) * d,
      A.y * 0.5 + u * d * 0.7,
      A.z * 0.5 + s * Math.sin(th) * d,
    )
    c.setHSL(Math.random() < 0.45 ? 0.09 : 0.6, 0.2 + Math.random() * 0.15, 0.28 + Math.random() * 0.17)
    cols.push(c.r, c.g, c.b)
    sizes.push(5 + Math.random() * 9)
  }
  for (let i = 0; i < 64; i++) {
    // distant galaxy groups — loose dim clusters strewn across the frame
    const u = Math.random() * 2 - 1
    const th = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const d = 700 + Math.random() * 1900
    blob(
      A.x * 0.5 + s * Math.cos(th) * d,
      A.y * 0.5 + u * d * 0.65,
      A.z * 0.5 + s * Math.sin(th) * d,
      16 + Math.random() * 18,
      26 + Math.floor(Math.random() * 24),
      Math.random() < 0.5 ? 0.09 + Math.random() * 0.04 : 0.56 + Math.random() * 0.08,
      false,
      0.3,
      3.2, // larger points so these read at Local-Group camera range
    )
  }
  for (let i = 0; i < 10; i++) {
    // a few larger fuzzy neighbours (Maffei/IC 342-like) — soft glowing
    // patches a step brighter than the web behind them
    const u = Math.random() * 2 - 1
    const th = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const d = 850 + Math.random() * 1500
    blob(
      A.x * 0.5 + s * Math.cos(th) * d,
      A.y * 0.5 + u * d * 0.6,
      A.z * 0.5 + s * Math.sin(th) * d,
      30 + Math.random() * 18,
      70 + Math.floor(Math.random() * 40),
      Math.random() < 0.5 ? 0.08 + Math.random() * 0.04 : 0.58 + Math.random() * 0.06,
      false,
      0.38,
      4.2,
    )
  }

  const N = sizes.length
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(cols), 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(sizes), 1))
  const phase = new Float32Array(N)
  for (let i = 0; i < N; i++) phase[i] = Math.random() * Math.PI * 2
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  const mat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uOpacity: { value: 0 } },
  })
  const points = new THREE.Points(geo, mat)
  points.position.copy(GALAXY_CENTER)
  points.frustumCulled = false
  return { points, mat }
}

/**
 * Soft luxe glows for the Milky Way, in galaxy-local space (add the group as
 * a child of the galaxy's Points): a golden core glow, a wide champagne disk
 * halo, and a handful of blue/violet/pink nebula wisps along the Orion spur.
 * Sprite opacity = userData.base × the galaxy's current fade, set per frame.
 */
export function makeGalaxyGlows() {
  const mkTex = (r: number, g: number, b: number) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 128
    const ctx = cv.getContext('2d')!
    const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, `rgba(${r},${g},${b},1)`)
    gr.addColorStop(0.35, `rgba(${r},${g},${b},0.4)`)
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`)
    ctx.fillStyle = gr
    ctx.fillRect(0, 0, 128, 128)
    return new THREE.CanvasTexture(cv)
  }
  const group = new THREE.Group()
  const mats: THREE.SpriteMaterial[] = []
  const add = (x: number, y: number, z: number, scale: number, tex: THREE.CanvasTexture, base: number) => {
    const m = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    m.userData.base = base
    const s = new THREE.Sprite(m)
    s.position.set(x, y, z)
    s.scale.setScalar(scale)
    group.add(s)
    mats.push(m)
  }
  add(0, 0, 0, GALAXY_R * 0.85, mkTex(255, 192, 100), 0.32) // golden core
  add(0, 0, 0, GALAXY_R * 2.6, mkTex(255, 228, 180), 0.05) // champagne halo
  // nebula wisps along the Orion spur, near the solar system's local spot
  const solarLocal = GALAXY_CENTER.clone()
    .multiplyScalar(-1)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.32)
  const wispTex = [mkTex(110, 180, 255), mkTex(140, 150, 255), mkTex(255, 130, 190)]
  for (let i = 0; i < 9; i++) {
    add(
      solarLocal.x + gauss() * 9,
      solarLocal.y + gauss() * 1.6,
      solarLocal.z + gauss() * 9,
      4 + Math.random() * 9,
      wispTex[i % 3],
      0.05 + Math.random() * 0.09,
    )
  }
  return { group, mats }
}
