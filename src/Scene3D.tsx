import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  PLANETS,
  GLSL_NOISE3,
  GLSL_PLANET_SURFACE,
} from './Planets'
import { makeSaturnRing } from './planetMaterial'
import {
  makeGalaxy,
  makeGalaxyGlows,
  makeAndromeda,
  makeTriangulum,
  makeDwarfGalaxies,
  GALAXY_R,
  GALAXY_CENTER,
  ANDROMEDA_CENTER,
} from './Galaxy'

const EARTH_TEX = 'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg'
const SUN_R = 1.7

// orrery: sun at the origin, planets revolve on these orbit radii in the xz
// plane, seen from an overhead angle so the rings read as gold ellipses
// wide outer spacing so Saturn's rings never reach Jupiter/Uranus;
// extra gap opened between Venus (4.0) and Earth (5.5)
const ORBIT_R = [3.0, 4.0, 5.5, 6.6, 8.9, 12.9, 16.3, 18.5]
const ORBIT_SPEED = ORBIT_R.map((r) => 0.2 * Math.pow(3.0 / r, 1.5))
const THETA0 = [0.4, 1.3, 2.2, 3.1, 4.2, 5.3, 0.8, 2.7]
const OVERVIEW = new THREE.Vector3(0, 15, 27)
const OVERVIEW_LOOK = new THREE.Vector3(0, 0, 0)
// cinematic "front" pose: sun pushed to the left, planets/orbits swept out
// to the right, viewed low along the orbital plane (reference composition)
const FRONT_POS = new THREE.Vector3(1, 9, 38)
const FRONT_LOOK = new THREE.Vector3(3, -1, 0)
const ORBIT_GOLD = new THREE.Color(0xc9a24b)
const ORBIT_BLUE = new THREE.Color(0x2e8bff)
// per-planet orbital inclination (radians) + tilt-axis azimuth → tilted 3D
// orbits during the procession (unchanged geometry)
const ORBIT_INCL = [0.06, 0.13, 0.04, 0.18, 0.09, 0.24, 0.4, 0.3]
const ORBIT_AZI = [0.6, 2.1, 1.1, 3.6, 0.7, 4.3, 1.4, 5.1]
const ORBIT_QUAT = ORBIT_INCL.map((inc, i) =>
  new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(Math.cos(ORBIT_AZI[i]), 0, Math.sin(ORBIT_AZI[i])),
    inc,
  ),
)
const IDENTITY_QUAT = new THREE.Quaternion()
const PROCESSION_SPEED = 4.0 // world units/sec — cursor-steerable flight
// the camera is locked to the sun (full follow) so the travelling system
// never drifts off screen; the speed is read from the sun's spin, the dust
// speed-streaks and the streaming stars
const TRAIL_LEN = 480 // points per planet helical trail

const STAR_COLORS = [
  [0.67, 0.75, 1.0], [0.79, 0.84, 1.0], [0.97, 0.97, 1.0], [1.0, 0.96, 0.92],
  [1.0, 0.96, 0.92], [1.0, 0.91, 0.78], [1.0, 0.82, 0.63],
]

const PLANET_VERT = `
varying vec2 vUv;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
void main() {
  vUv = uv;
  vObjNormal = normal;
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const PLANET_FRAG = `
precision highp float;
varying vec2 vUv;
varying vec3 vObjNormal;
varying vec3 vViewNormal;
varying vec3 vWorldNormal;
uniform float uType;
uniform vec4 uMisc;
uniform vec3 uCA, uCB, uCC;
uniform vec4 uAtmo;
uniform float uUseTex;
uniform sampler2D uTex;
uniform vec3 uLightDir;
uniform vec2 uResolution;
uniform vec2 uCursor;
uniform float uSpotR;
uniform float uReveal;
${GLSL_NOISE3}
${GLSL_PLANET_SURFACE}
float spotlight(vec2 px){
  float d = distance(px, uCursor) / uSpotR;
  if (d >= 1.0) return 0.0;
  if (d < 0.4) return 1.0;
  if (d < 0.6) return mix(1.0, 0.75, (d-0.4)/0.2);
  if (d < 0.75) return mix(0.75, 0.4, (d-0.6)/0.15);
  if (d < 0.88) return mix(0.4, 0.12, (d-0.75)/0.13);
  return mix(0.12, 0.0, (d-0.88)/0.12);
}
vec3 dimmed(vec3 c){ float l = dot(c, vec3(0.299,0.587,0.114)); return mix(vec3(l), c, 0.96) * 0.9; }
void main(){
  vec3 nObj = normalize(vObjNormal);
  vec3 base = uUseTex > 0.5 ? texture2D(uTex, vUv).rgb : planetColor(nObj);
  float diff = dot(normalize(vWorldNormal), uLightDir);
  float light = 0.18 + 0.85 * smoothstep(-0.25, 0.55, diff);
  // gentle camera-side fill so worlds stay legible before the spotlight hits
  light += 0.12 * smoothstep(0.0, 1.0, abs(normalize(vViewNormal).z));
  vec3 col = base * light;
  float fres = pow(1.0 - abs(normalize(vViewNormal).z), 2.6);
  col += uAtmo.rgb * fres * uAtmo.a * (0.25 + 0.85 * max(diff, 0.0));
  float spot = spotlight(gl_FragCoord.xy);
  col = mix(dimmed(col), col, spot);
  gl_FragColor = vec4(col * uReveal, uReveal);
}
`

const SUN_FRAG = `
precision highp float;
varying vec3 vObjNormal;
uniform float uTime;
uniform float uBright;
${GLSL_NOISE3}
vec3 ramp(float x){
  vec3 c1=vec3(0.35,0.04,0.0), c2=vec3(0.95,0.30,0.02), c3=vec3(1.0,0.65,0.10), c4=vec3(1.0,0.93,0.62);
  x=clamp(x,0.0,1.0);
  if(x<0.33) return mix(c1,c2,x/0.33);
  if(x<0.66) return mix(c2,c3,(x-0.33)/0.33);
  return mix(c3,c4,(x-0.66)/0.34);
}
void main(){
  vec3 n=normalize(vObjNormal); vec3 p=n*4.0; float t=uTime*0.05;
  float warp=fbm3(p+vec3(t,-t,t*0.5));
  float nch=fbm3(p+warp*1.7+vec3(t*2.0,0.0,0.0));
  float cells=pow(max(nch,0.0),1.9)*2.2;
  vec3 col=ramp(cells+0.17);
  // gentle, slow-drifting bright plage (no sudden flashes)
  float flare=pow(fbm3(p*2.0+vec3(0.0,0.0,uTime*0.18)),3.0)*0.9;
  col+=vec3(1.0,0.82,0.42)*flare;
  // uBright dims the sun in the procession so it reads as a rich warm star
  // instead of a blown-out white glare
  gl_FragColor=vec4(col*uBright,1.0);
}
`
const SUN_VERT = `
varying vec3 vObjNormal;
void main(){ vObjNormal=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`

const STAR_VERT = `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
varying vec3 vColor;
varying float vTw;
uniform float uTime;
uniform float uPx;
void main(){
  vColor=aColor;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  gl_Position=projectionMatrix*mv;
  float tw=0.7+0.3*sin(aPhase+uTime*1.5);
  vTw=tw;
  gl_PointSize=aSize*uPx*tw/max(-mv.z,0.1);
}
`
const STAR_FRAG = `
precision highp float;
varying vec3 vColor; varying float vTw;
void main(){
  vec2 d=gl_PointCoord-0.5; float r=length(d);
  float a=smoothstep(0.5,0.0,r);
  gl_FragColor=vec4(vColor, a*vTw);
}
`

export interface SceneControls {
  cursor: { x: number; y: number }
  selected: number | null
  reduceMotion: boolean
  // true while the immersive PlanetScene overlay is open: the atlas loop
  // idles (no per-frame work, no GPU) but keeps its RAF alive for resume
  paused: boolean
}

export interface PlanetScreen {
  x: number
  y: number
  r: number
}

export default function Scene3D({
  controlsRef,
  labelRefs,
  markerRef,
  onHoverChange,
  onFocusChange,
  onEnterScene,
  onReady,
  onSunToggle,
  onGalaxy,
}: {
  controlsRef: React.MutableRefObject<SceneControls>
  labelRefs: React.MutableRefObject<(HTMLDivElement | null)[]>
  markerRef: React.MutableRefObject<HTMLDivElement | null>
  onHoverChange: (i: number | null) => void
  onFocusChange: (i: number | null) => void
  onEnterScene: (i: number, screen: PlanetScreen) => void
  onReady: () => void
  onSunToggle: (active: boolean) => void
  onGalaxy: (progress: number) => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  // keep latest callbacks without re-running the effect
  const cbs = useRef({ onHoverChange, onFocusChange, onEnterScene, onReady, onSunToggle, onGalaxy })
  cbs.current = { onHoverChange, onFocusChange, onEnterScene, onReady, onSunToggle, onGalaxy }

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    // everything that travels together in the procession (sun, planets, orbits,
    // moon, embers) lives in this group; stars/meteors stay in world space so
    // they stream past as the group moves left (the helical-model motion cue)
    const systemGroup = new THREE.Group()
    scene.add(systemGroup)
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 6000)
    camera.position.copy(OVERVIEW)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }
    if (!renderer.getContext()) return
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    const reduce = () => controlsRef.current.reduceMotion

    /* ------------------------------- planets ------------------------------- */
    const planetMeshes: THREE.Mesh[] = []
    const planetMats: THREE.ShaderMaterial[] = []
    const planetGroups: THREE.Group[] = []
    const sunPos = new THREE.Vector3(0, 0, 0)
    const orbitAngle = THETA0.slice()

    const sphereGeo = new THREE.SphereGeometry(1, 48, 32)

    PLANETS.forEach((p, i) => {
      const group = new THREE.Group()
      // starts flat; the orbital tilt eases in only during the procession
      group.position.set(
        Math.cos(THETA0[i]) * ORBIT_R[i],
        0,
        Math.sin(THETA0[i]) * ORBIT_R[i],
      )
      group.rotation.z = (p.tilt * Math.PI) / 180
      systemGroup.add(group)

      // lit by the central sun; direction refreshed each frame as it orbits
      const lightDir = new THREE.Vector3(-1, 0, 0).normalize()

      const mat = new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: PLANET_FRAG,
        transparent: true,
        uniforms: {
          uType: { value: p.type },
          uMisc: { value: new THREE.Vector4(...p.misc) },
          uCA: { value: new THREE.Vector3(...p.colorA) },
          uCB: { value: new THREE.Vector3(...p.colorB) },
          uCC: { value: new THREE.Vector3(...p.colorC) },
          uAtmo: { value: new THREE.Vector4(...p.atmo) },
          uUseTex: { value: 0 },
          uTex: { value: null },
          uLightDir: { value: lightDir },
          uResolution: { value: new THREE.Vector2(1, 1) },
          uCursor: { value: new THREE.Vector2(-9999, -9999) },
          uSpotR: { value: 260 },
          uReveal: { value: 1 },
        },
      })
      const mesh = new THREE.Mesh(sphereGeo, mat)
      mesh.scale.setScalar(p.radius)
      mesh.userData.index = i
      group.add(mesh)

      // Saturn's rings — banded C/B/A shader disc; its own procedural grain
      // already carries a fine Keplerian shear, so no separate rock particles
      if (p.type === 4) {
        const { mesh: ring, mat: ringMat } = makeSaturnRing(p.radius)
        ringMat.uniforms.uLightLocal.value.set(lightDir.x, -lightDir.z).normalize()
        group.add(ring)
        mesh.userData.ringMat = ringMat
      }

      planetGroups.push(group)
      planetMeshes.push(mesh)
      planetMats.push(mat)
    })

    // luxury orbit lines: thin gold ellipses centred on the sun, each
    // threading its planet, lying in the orbital (xz) plane → seen nearly
    // edge-on they read as elegant gold arcs sweeping behind the worlds
    const orbitGroup = new THREE.Group()
    systemGroup.add(orbitGroup)
    const orbitMats: THREE.LineBasicMaterial[] = []
    const orbitLines: THREE.Line[] = []
    ORBIT_R.forEach((r) => {
      const seg = 320
      const pts = new Float32Array((seg + 1) * 3)
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2
        pts[s * 3] = Math.cos(a) * r
        pts[s * 3 + 1] = 0
        pts[s * 3 + 2] = Math.sin(a) * r
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pts, 3))
      const m = new THREE.LineBasicMaterial({
        color: ORBIT_GOLD.clone(),
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      orbitMats.push(m)
      const line = new THREE.Line(g, m) // flat; tilt eases in during procession
      orbitLines.push(line)
      orbitGroup.add(line)
    })

    // Earth texture (progressive)
    const earthIndex = PLANETS.findIndex((p) => p.type === 2)
    new THREE.TextureLoader().load(EARTH_TEX, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      const m = planetMats[earthIndex]
      m.uniforms.uTex.value = tex
      m.uniforms.uUseTex.value = 1
    })

    // the Moon: a small rocky world revolving around Earth
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      transparent: true,
      uniforms: {
        uType: { value: 0 },
        uMisc: { value: new THREE.Vector4(0, 0, 0.1, 0) },
        uCA: { value: new THREE.Vector3(0.6, 0.6, 0.62) },
        uCB: { value: new THREE.Vector3(0.32, 0.32, 0.34) },
        uCC: { value: new THREE.Vector3(0.8, 0.8, 0.82) },
        uAtmo: { value: new THREE.Vector4(0, 0, 0, 0) },
        uUseTex: { value: 0 },
        uTex: { value: null },
        uLightDir: { value: new THREE.Vector3(-1, 0, 0) },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uCursor: { value: new THREE.Vector2(-9999, -9999) },
        uSpotR: { value: 260 },
        uReveal: { value: 1 },
      },
    })
    const moon = new THREE.Mesh(sphereGeo, moonMat)
    moon.scale.setScalar(0.14)
    systemGroup.add(moon)
    // sit the Moon close to Earth
    const moonR = PLANETS[earthIndex].radius * 1.25 + 0.12
    let moonAngle = 0

    /* --------------------------------- sun --------------------------------- */
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: SUN_VERT,
      fragmentShader: SUN_FRAG,
      uniforms: { uTime: { value: 0 }, uBright: { value: 1 } },
    })
    const sun = new THREE.Mesh(sphereGeo, sunMat)
    sun.scale.setScalar(SUN_R)
    sun.position.copy(sunPos)
    systemGroup.add(sun)

    // soft ambient glow halo behind the sun (billboard, no hard edge)
    const glowMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        precision highp float; varying vec2 vUv;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = pow(max(1.0 - r, 0.0), 2.6);
          vec3 col = mix(vec3(1.0,0.5,0.12), vec3(1.0,0.8,0.35), a);
          gl_FragColor = vec4(col * a, a * 0.55);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(SUN_R * 6, SUN_R * 6), glowMat)
    glow.position.copy(sunPos)
    systemGroup.add(glow)

    // horizontal lens-flare beam (only visible in the cinematic "front" view)
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        precision highp float; varying vec2 vUv; uniform float uT; uniform float uTime;
        float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
        float n1(float x){ float i = floor(x); float f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(h21(vec2(i, 7.0)), h21(vec2(i+1.0, 7.0)), f); }
        void main(){
          float x = vUv.x - 0.5, y = vUv.y - 0.5;
          // living wake: organic solar flicker, breathing tail, interference
          // ripples of energy streaming back along it, and slowly rotating
          // flare rays around the pulsing core
          float flick = 0.85 + 0.5 * (n1(uTime * 3.0) - 0.5) + 0.2 * (n1(uTime * 11.0) - 0.5);
          float tail = 2.6 - 1.1 * sin(uTime * 0.9);
          float xf = x < 0.0 ? x * x * tail : x * x * 24.0;
          float flow = 0.65
            + 0.4 * sin(x * 26.0 + uTime * 6.5)
            + 0.22 * sin(x * 55.0 - uTime * 9.5);
          flow = max(flow, 0.0) * (x < 0.0 ? 1.0 : 0.4) + (x < 0.0 ? 0.0 : 0.5);
          float streak = exp(-y*y*(300.0 + 90.0 * sin(uTime * 1.3))) * exp(-xf) * flow;
          float pulse = 1.0 + 0.18 * sin(uTime * 2.1) + 0.1 * sin(uTime * 5.3 + 1.7);
          float core = exp(-(x*x*(46.0 - 12.0 * sin(uTime * 1.7)) + y*y*230.0)) * pulse;
          float halo = exp(-(x*x*6.0 + y*y*85.0)) * (0.4 + 0.12 * sin(uTime * 3.2 + 0.8));
          // rotating lens-flare rays around the sun
          float ang = atan(y * 4.2, x);
          float rays = pow(abs(sin(ang * 3.0 + uTime * 0.75)), 10.0)
            * exp(-(x*x*30.0 + y*y*150.0)) * 0.9;
          float a = (streak * 0.5 + core * 0.9 + halo * 0.4 + rays) * uT * flick;
          vec3 gold = vec3(1.0, 0.75, 0.4);
          vec3 amber = vec3(1.0, 0.88, 0.6);
          vec3 warmWhite = vec3(1.0, 0.97, 0.9);
          vec3 col = mix(gold, amber, clamp(streak * 1.2, 0.0, 1.0));
          col = mix(col, warmWhite, clamp((core + rays) * 1.2, 0.0, 1.0));
          gl_FragColor = vec4(col * a, a);
        }`,
      uniforms: { uT: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    // scene-level (not in systemGroup): repositioned every frame at the sun,
    // trailing slightly behind the travel direction so the wake reads as a
    // heading indicator
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(34, 8), beamMat)
    beam.position.copy(sunPos)
    scene.add(beam)

    // Spline-style ember cloud: a dense churn of warm glowing particles,
    // thickest at the surface and thinning outward, per-particle size/alpha
    const randUnit = () => {
      const u = Math.random() * 2 - 1
      const th = Math.random() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      return new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th))
    }
    const EMBER_PALETTE = [
      [1.0, 0.95, 0.72], [1.0, 0.82, 0.4], [1.0, 0.62, 0.2],
      [1.0, 0.45, 0.12], [1.0, 0.33, 0.07],
    ]
    interface Ember {
      pos: THREE.Vector3
      vel: THREE.Vector3
      life: number
      max: number
      base: number
      curl: number
      col: number[]
    }
    const EMBER_N = 620
    const emberPos = new Float32Array(EMBER_N * 3)
    const emberSize = new Float32Array(EMBER_N)
    const emberAlpha = new Float32Array(EMBER_N)
    const emberCol = new Float32Array(EMBER_N * 3)
    const embersArr: Ember[] = []
    const spawnEmber = (e: Ember, stagger: boolean) => {
      const dir = randUnit()
      const r0 = SUN_R * (0.88 + Math.random() * 0.22)
      e.pos.copy(sunPos).addScaledVector(dir, r0)
      e.vel.copy(dir).multiplyScalar(0.12 + Math.random() * 0.55)
      e.max = 1.2 + Math.random() * 2.8
      e.life = stagger ? Math.random() * e.max : 0
      e.base = 0.05 + Math.random() * Math.random() * 0.42
      e.curl = (Math.random() - 0.5) * 2
      e.col = EMBER_PALETTE[(Math.random() * EMBER_PALETTE.length) | 0]
    }
    for (let i = 0; i < EMBER_N; i++) {
      const e: Ember = {
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        max: 1,
        base: 0.1,
        curl: 0,
        col: EMBER_PALETTE[0],
      }
      spawnEmber(e, true)
      embersArr.push(e)
    }
    const emberGeo = new THREE.BufferGeometry()
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1))
    emberGeo.setAttribute('aAlpha', new THREE.BufferAttribute(emberAlpha, 1))
    emberGeo.setAttribute('aColor', new THREE.BufferAttribute(emberCol, 3))
    const emberMat = new THREE.ShaderMaterial({
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
        varying float vA; varying vec3 vC; uniform float uPx;
        void main(){
          vA = aAlpha; vC = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPx / max(-mv.z, 0.1);
        }`,
      fragmentShader: `
        precision highp float; varying float vA; varying vec3 vC;
        void main(){
          vec2 d = gl_PointCoord - 0.5; float r = length(d);
          float a = smoothstep(0.5, 0.0, r);
          gl_FragColor = vec4(vC, a * vA);
        }`,
      uniforms: { uPx: { value: 1 } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const embers = new THREE.Points(emberGeo, emberMat)
    systemGroup.add(embers)

    /* ------------------------------- starfield ----------------------------- */
    const STAR_N = 2400
    const sPos = new Float32Array(STAR_N * 3)
    const sCol = new Float32Array(STAR_N * 3)
    const sSize = new Float32Array(STAR_N)
    const sPhase = new Float32Array(STAR_N)
    for (let i = 0; i < STAR_N; i++) {
      // full surrounding shell so stars fill the whole sky (not just behind);
      // a share cluster near the equatorial plane as a faint milky-way band
      const band = i % 5 < 2
      const phi = Math.random() * Math.PI * 2
      const u = band ? (Math.random() - 0.5) * 0.28 : Math.random() * 2 - 1
      const s = Math.sqrt(Math.max(0, 1 - u * u))
      const radius = 48 + Math.random() * 48 // beyond the camera so none sit in front
      sPos[i * 3] = radius * s * Math.cos(phi)
      sPos[i * 3 + 1] = radius * u
      sPos[i * 3 + 2] = radius * s * Math.sin(phi)
      const c = STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0]
      const mag = Math.pow(Math.random(), 3)
      // lift dim stars slightly so the sky reads fuller/brighter
      const lift = 0.4 + 0.6 * mag
      sCol[i * 3] = c[0] * lift
      sCol[i * 3 + 1] = c[1] * lift
      sCol[i * 3 + 2] = c[2] * lift
      // world-unit size; scaled by projection in the shader (attenuation)
      sSize[i] = 0.045 + mag * 0.2
      sPhase[i] = Math.random() * Math.PI * 2
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3))
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3))
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1))
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1))
    const starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    })
    const stars = new THREE.Points(starGeo, starMat)
    scene.add(stars)

    // shooting stars: pool of additive line streaks
    const METEOR_N = 5
    const meteors: {
      line: THREE.Line
      mat: THREE.LineBasicMaterial
      pos: THREE.Vector3
      vel: THREE.Vector3
      life: number
      max: number
    }[] = []
    for (let i = 0; i < METEOR_N; i++) {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ])
      const m = new THREE.LineBasicMaterial({
        color: 0xcfe0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
      const line = new THREE.Line(g, m)
      scene.add(line)
      meteors.push({
        line,
        mat: m,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        max: 0,
      })
    }
    let nextMeteor = 2 + Math.random() * 3

    // planet helical trails — world-space fading lines, only during procession
    const trails: {
      line: THREE.Line
      pos: Float32Array
      geo: THREE.BufferGeometry
      mat: THREE.LineBasicMaterial
    }[] = []
    for (let i = 0; i < PLANETS.length; i++) {
      const pos = new Float32Array(TRAIL_LEN * 3)
      const col = new Float32Array(TRAIL_LEN * 3)
      for (let k = 0; k < TRAIL_LEN; k++) {
        const f = k / (TRAIL_LEN - 1) // 0 oldest (dark) → 1 newest (bright)
        const g = f * f // sharper fade toward the tail
        col[k * 3] = 0.55 * g
        col[k * 3 + 1] = 0.85 * g
        col[k * 3 + 2] = 1.0 * f
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const line = new THREE.Line(geo, mat)
      line.frustumCulled = false
      scene.add(line) // world space — trails stay put as the system moves on
      trails.push({ line, pos, geo, mat })
    }
    let trailsPrimed = false

    // motion dust — near world-space motes that stream past the locked camera
    // during the procession, selling the sensation of travel
    const DUST_N = 340
    const DUST_AHEAD = 44
    const DUST_BEHIND = 22
    const DUST_SPAN = DUST_AHEAD + DUST_BEHIND
    const dustPos = new Float32Array(DUST_N * 3)
    for (let i = 0; i < DUST_N; i++) {
      dustPos[i * 3] = -DUST_BEHIND + Math.random() * DUST_SPAN
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 22
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 36
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    // horizontal streak sprite → each mote renders as a speed-line
    const dustCanvas = document.createElement('canvas')
    dustCanvas.width = 96
    dustCanvas.height = 32
    const dctx = dustCanvas.getContext('2d')!
    dctx.translate(48, 16)
    dctx.scale(1, 0.16)
    const dgrad = dctx.createRadialGradient(0, 0, 0, 0, 0, 46)
    dgrad.addColorStop(0, 'rgba(255,255,255,1)')
    dgrad.addColorStop(0.5, 'rgba(210,225,255,0.5)')
    dgrad.addColorStop(1, 'rgba(170,205,255,0)')
    dctx.fillStyle = dgrad
    dctx.beginPath()
    dctx.arc(0, 0, 46, 0, Math.PI * 2)
    dctx.fill()
    const dustMat = new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(dustCanvas),
      size: 0.5,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
    const dust = new THREE.Points(dustGeo, dustMat)
    dust.frustumCulled = false
    scene.add(dust) // world space — streams past as the camera travels

    /* ------------------ galaxy (revealed by scrolling out) ----------------- */
    const galaxy = makeGalaxy()
    scene.add(galaxy.points)
    // luxe glows: golden core, champagne disk halo, Orion-spur nebula wisps —
    // children of the galaxy points so they share its placement and tilt
    const glows = makeGalaxyGlows()
    galaxy.points.add(glows.group)

    // further out still: the Local Group — Andromeda, Triangulum, and a
    // scatter of dwarf companions. Real perspective size-attenuation means
    // these (and eventually the Milky Way itself) shrink to faint smudges
    // as the camera pulls back — no manual scale hacks needed.
    const andromeda = makeAndromeda()
    const triangulum = makeTriangulum()
    const dwarfs = makeDwarfGalaxies()
    scene.add(andromeda.points, triangulum.points, dwarfs.points)

    // "You are here" gold glow marker at the world origin (the solar system)
    const markCanvas = document.createElement('canvas')
    markCanvas.width = markCanvas.height = 64
    const mctx = markCanvas.getContext('2d')!
    const mg = mctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    mg.addColorStop(0, 'rgba(255,240,200,1)')
    mg.addColorStop(0.4, 'rgba(201,162,75,0.7)')
    mg.addColorStop(1, 'rgba(201,162,75,0)')
    mctx.fillStyle = mg
    mctx.fillRect(0, 0, 64, 64)
    const markerSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(markCanvas),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    markerSprite.scale.setScalar(6)
    scene.add(markerSprite)

    /* ----------- the Big Bang (scroll up: genesis of the system) ----------- */
    // one particle cloud plays all five acts: singularity flash → swirling
    // expansion → cooling into a spinning protoplanetary disk → ring-by-ring
    // accretion into the sun + 8 planets → today's orrery fades back in
    const BANG_N = 9000
    const BANG_D = 8 // seconds
    const bangDir = new Float32Array(BANG_N * 3)
    const bangSpeed = new Float32Array(BANG_N)
    const bangPhi = new Float32Array(BANG_N)
    const bangRing = new Float32Array(BANG_N)
    const bangYJit = new Float32Array(BANG_N)
    const bangBody = new Uint8Array(BANG_N)
    const bangOff = new Float32Array(BANG_N * 3)
    const bangPosArr = new Float32Array(BANG_N * 3)
    const bangCol = new Float32Array(BANG_N * 3)
    const bangSize = new Float32Array(BANG_N)
    // body pick: the proto-sun takes ~28%, planets share the rest by mass-ish
    const bodyRad = [SUN_R * 0.75, ...PLANETS.map((p) => p.radius * 0.85)]
    const wRaw = PLANETS.map((p) => Math.pow(p.radius, 1.5))
    const wSum = wRaw.reduce((a, b) => a + b, 0)
    for (let i = 0; i < BANG_N; i++) {
      const u = Math.random() * 2 - 1
      const th = Math.random() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      bangDir[i * 3] = s * Math.cos(th)
      bangDir[i * 3 + 1] = u
      bangDir[i * 3 + 2] = s * Math.sin(th)
      // slow enough that the fireball grows in front of the camera (at ~31
      // units away) instead of engulfing it
      bangSpeed[i] = 5 + Math.random() * 12
      bangPhi[i] = Math.random() * Math.PI * 2
      bangYJit[i] = (Math.random() - 0.5) * 1.2
      // assign a destination body
      let b = 0
      if (Math.random() > 0.28) {
        let r = Math.random() * wSum
        b = 1
        for (let k = 0; k < wRaw.length; k++) {
          r -= wRaw[k]
          if (r <= 0) {
            b = k + 1
            break
          }
        }
      }
      bangBody[i] = b
      bangRing[i] = b === 0 ? 0.3 + Math.random() * 1.1 : ORBIT_R[b - 1] + (Math.random() - 0.5) * 1.6
      // resting spot inside the body
      const u2 = Math.random() * 2 - 1
      const t2 = Math.random() * Math.PI * 2
      const s2 = Math.sqrt(1 - u2 * u2) * Math.cbrt(Math.random())
      bangOff[i * 3] = s2 * Math.cos(t2)
      bangOff[i * 3 + 1] = u2 * Math.cbrt(Math.random())
      bangOff[i * 3 + 2] = s2 * Math.sin(t2)
      const col = b === 0 ? [1.0, 0.8, 0.45] : PLANETS[b - 1].colorA
      bangCol[i * 3] = col[0]
      bangCol[i * 3 + 1] = col[1]
      bangCol[i * 3 + 2] = col[2]
      bangSize[i] = 0.35 + Math.pow(Math.random(), 2) * 1.5
    }
    const bangGeo = new THREE.BufferGeometry()
    bangGeo.setAttribute('position', new THREE.BufferAttribute(bangPosArr, 3))
    bangGeo.setAttribute('aColor', new THREE.BufferAttribute(bangCol, 3))
    bangGeo.setAttribute('aSize', new THREE.BufferAttribute(bangSize, 1))
    const bangMat = new THREE.ShaderMaterial({
      vertexShader: `
        attribute float aSize; attribute vec3 aColor; varying vec3 vColor;
        uniform float uPx; uniform float uMix;
        void main(){
          vColor = mix(vec3(1.0, 0.93, 0.78), aColor, uMix);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aSize * uPx / max(-mv.z, 0.1), 9.0);
        }`,
      fragmentShader: `
        precision highp float; varying vec3 vColor; uniform float uOpacity;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = pow(smoothstep(0.5, 0.0, length(d)), 1.6);
          gl_FragColor = vec4(vColor, a * uOpacity);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: { uPx: { value: 1 }, uMix: { value: 0 }, uOpacity: { value: 0 } },
    })
    const bangPoints = new THREE.Points(bangGeo, bangMat)
    bangPoints.frustumCulled = false
    bangPoints.visible = false
    scene.add(bangPoints)
    // the blinding birth flash + an expanding shock ring
    const mkRadialTex = (stops: [number, string][]) => {
      const cv = document.createElement('canvas')
      cv.width = cv.height = 128
      const ctx = cv.getContext('2d')!
      const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      stops.forEach(([o, c]) => gr.addColorStop(o, c))
      ctx.fillStyle = gr
      ctx.fillRect(0, 0, 128, 128)
      return new THREE.CanvasTexture(cv)
    }
    const flashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mkRadialTex([
          [0, 'rgba(255,252,240,1)'],
          [0.3, 'rgba(255,230,180,0.8)'],
          [1, 'rgba(255,200,120,0)'],
        ]),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    scene.add(flashSprite)
    const shockSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mkRadialTex([
          [0, 'rgba(255,220,160,0)'],
          [0.82, 'rgba(255,225,170,0)'],
          [0.9, 'rgba(255,235,195,0.85)'],
          [1, 'rgba(255,220,160,0)'],
        ]),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    scene.add(shockSprite)

    /* ------------------------------- bloom --------------------------------- */
    let composer: EffectComposer | null = null
    try {
      composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, camera))
      const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.6, 0.85)
      composer.addPass(bloom)
    } catch {
      composer = null
    }

    /* ------------------------------- sizing -------------------------------- */
    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      renderer.setSize(w, h)
      composer?.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      planetMats.forEach((m) => m.uniforms.uResolution.value.set(w * dpr, h * dpr))
      moonMat.uniforms.uResolution.value.set(w * dpr, h * dpr)
      starMat.uniforms.uPx.value = h * dpr * 0.5
      emberMat.uniforms.uPx.value = h * dpr * 0.5
      galaxy.mat.uniforms.uPx.value = h * dpr * 0.5
      andromeda.mat.uniforms.uPx.value = h * dpr * 0.5
      triangulum.mat.uniforms.uPx.value = h * dpr * 0.5
      dwarfs.mat.uniforms.uPx.value = h * dpr * 0.5
      bangMat.uniforms.uPx.value = h * dpr * 0.5
    }
    resize()
    window.addEventListener('resize', resize)

    /* --------------------------- movable camera ---------------------------- */
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = false
    controls.enableZoom = false // wheel drives the cosmic zoom instead
    controls.rotateSpeed = 0.5
    // on touch devices a one-finger drag mirrors the desktop scroll-wheel
    // (vertical swipe → cosmic zoom, see onTouchMove below) instead of
    // orbiting the view; two fingers still orbit
    controls.touches.ONE = undefined as unknown as THREE.TOUCH
    controls.touches.TWO = THREE.TOUCH.ROTATE
    controls.minDistance = 8
    controls.maxDistance = 60
    controls.minPolarAngle = 0.18
    controls.maxPolarAngle = Math.PI * 0.5 - 0.04 // stay above the orbital plane
    controls.target.copy(OVERVIEW_LOOK)
    controls.update()

    /* -------------------- cosmic zoom (scroll → galaxy) -------------------- */
    // galaxyTarget accumulates from the wheel; galaxyT eases toward it.
    // Three chapters share the 0..2 range: 0→1 solar system → the Orion Arm
    // → the whole Milky Way; 1→2 Milky Way → the Local Group.
    let galaxyTarget = 0
    let galaxyT = 0
    let lastGalaxy = -1
    // the Big Bang cinematic: charged by scrolling up at the overview, then
    // plays start-to-finish on its own clock
    let bangPhase: 'idle' | 'run' = 'idle'
    let bangT = 0
    let bangCharge = 0
    let lastBangRep = 0
    // stage 1: dropped INSIDE the galaxy, hovering over our own arm (the arm
    // pattern is phase-aligned in Galaxy.ts so a band genuinely threads the
    // solar position) and looking down its length — one stretch of the Milky
    // Way recedes through the frame, core well off-screen, and the gold
    // marker sits embedded in the star river saying "you are here".
    const ORION_POS = new THREE.Vector3(2, 20, -18)
    const ORION_LOOK = new THREE.Vector3(1, -5, 15)
    // stage 2: pulled back far enough to see the whole spiral, 3/4 view
    const GALAXY_POS = GALAXY_CENTER.clone().add(
      new THREE.Vector3(0, GALAXY_R * 1.15, GALAXY_R * 1.6),
    )
    // stage 3: pulled back far enough to frame the Milky Way + Andromeda —
    // retreat perpendicular to the line between them (plus some lift) so
    // both endpoints actually land inside the camera frustum, rather than an
    // arbitrary offset that might point the camera away from either galaxy
    const LG_MID = GALAXY_CENTER.clone().add(ANDROMEDA_CENTER).multiplyScalar(0.5)
    const LG_SEP = ANDROMEDA_CENTER.clone().sub(GALAXY_CENTER)
    const LG_PERP = new THREE.Vector3()
      .crossVectors(LG_SEP, new THREE.Vector3(0, 1, 0))
      .normalize()
    const LG_POS = LG_MID.clone()
      .addScaledVector(LG_PERP, 2700)
      .add(new THREE.Vector3(0, 780, 0))
    const LG_LOOK = LG_MID.clone()
    // shared by the desktop wheel and the mobile one-finger swipe below —
    // both feed the same deltaY-shaped signal into the cosmic zoom / genesis charge
    const applyScrollDelta = (deltaY: number) => {
      if (bangPhase === 'run') return // the genesis plays out uninterrupted
      if (deltaY < 0 && galaxyTarget <= 0.001 && galaxyT < 0.02) {
        // scrolling up at the overview charges a rewind to the beginning
        bangCharge += -deltaY
        if (bangCharge > 130 && !reduce()) {
          bangCharge = 0
          bangPhase = 'run'
          bangT = 0
          bangPoints.visible = true
        }
        return
      }
      galaxyTarget = Math.max(0, Math.min(2, galaxyTarget + deltaY * 0.0008))
    }
    const onWheel = (e: WheelEvent) => {
      // overview only — never fight the procession or a focused planet
      if (controlsRef.current.selected != null) return
      if (frontMode) return
      e.preventDefault()
      applyScrollDelta(e.deltaY)
    }
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false })

    // mobile: a one-finger vertical swipe drives the same cosmic zoom as a
    // desktop scroll wheel (swipe up the screen ≈ scroll down the page)
    const touchScroll = { active: false, lastY: 0 }
    const scrollGestureBlocked = () => controlsRef.current.selected != null || frontMode
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || scrollGestureBlocked()) return
      touchScroll.active = true
      touchScroll.lastY = e.touches[0].clientY
    }
    const onTouchMove = (e: TouchEvent) => {
      if (!touchScroll.active || e.touches.length !== 1) return
      if (scrollGestureBlocked()) {
        touchScroll.active = false
        return
      }
      e.preventDefault()
      const y = e.touches[0].clientY
      const dy = touchScroll.lastY - y // finger moving up ≈ wheel scrolling down
      touchScroll.lastY = y
      applyScrollDelta(dy * 2.4)
    }
    const onTouchEnd = () => {
      touchScroll.active = false
    }
    renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: true })
    renderer.domElement.addEventListener('touchmove', onTouchMove, { passive: false })
    renderer.domElement.addEventListener('touchend', onTouchEnd, { passive: true })
    renderer.domElement.addEventListener('touchcancel', onTouchEnd, { passive: true })

    /* ----------------------------- interaction ----------------------------- */
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let hovered: number | null = null
    // cinematic "planets to the front" view (deep-linkable via ?front=1)
    let frontMode = new URLSearchParams(window.location.search).get('front') === '1'
    if (frontMode) setTimeout(() => cbs.current.onSunToggle(true), 0)
    const drag = { down: false, moved: 0, x: 0, y: 0, vx: 0, vy: 0 }

    const setNDC = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect()
      ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1
      ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1
    }
    const pickPlanet = () => {
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects(planetMeshes, false)[0]
      return hit ? (hit.object.userData.index as number) : null
    }

    const onPointerDown = (e: PointerEvent) => {
      drag.down = true
      drag.moved = 0
      drag.x = e.clientX
      drag.y = e.clientY
      drag.vx = 0
      // only capture when focused on a planet (drag-to-spin); in overview,
      // let OrbitControls own the drag to rotate the perspective
      if (controlsRef.current.selected != null) {
        renderer.domElement.setPointerCapture(e.pointerId)
      }
    }
    const onPointerMove = (e: PointerEvent) => {
      setNDC(e)
      if (drag.down) {
        const dx = e.clientX - drag.x
        const dy = e.clientY - drag.y
        drag.moved += Math.abs(dx) + Math.abs(dy)
        const sel = controlsRef.current.selected
        if (sel != null) {
          planetGroups[sel].rotation.y += dx * 0.01
          drag.vx = dx * 0.01
        } else if (frontMode) {
          // drag orbits the view around the travelling system
          viewYaw -= dx * 0.005
          viewPitch = THREE.MathUtils.clamp(viewPitch + dy * 0.004, -0.4, 0.9)
        }
        drag.x = e.clientX
        drag.y = e.clientY
      } else {
        const h = pickPlanet()
        if (h !== hovered) {
          hovered = h
          renderer.domElement.style.cursor = h != null ? 'pointer' : 'default'
          cbs.current.onHoverChange(h)
        }
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (!drag.down) return
      drag.down = false
      if (galaxyT > 0.15) return // zoomed out to the galaxy — ignore clicks
      if (bangPhase !== 'idle') return // genesis in progress — ignore clicks
      if (drag.moved < 6) {
        setNDC(e)
        const sel = controlsRef.current.selected
        // clicking the sun toggles the cinematic front view
        raycaster.setFromCamera(ndc, camera)
        const sunHit = raycaster.intersectObject(sun, false)[0]
        if (sunHit && sel == null) {
          frontMode = !frontMode
          cbs.current.onSunToggle(frontMode)
          return
        }
        if (frontMode) return // ignore planet clicks in the cinematic view
        // one click, one gesture: the world drops from where it sits,
        // bounces, and lands in its immersive scene (with its dossier text)
        const hit = pickPlanet()
        if (hit != null) {
          // report the planet's on-screen position + radius so the drop
          // transition can start exactly where it sits
          const rect = renderer.domElement.getBoundingClientRect()
          const g = planetGroups[hit]
          const wp = g.getWorldPosition(new THREE.Vector3())
          const pj = wp.clone().project(camera)
          const sx = rect.left + (pj.x * 0.5 + 0.5) * rect.width
          const sy = rect.top + (-pj.y * 0.5 + 0.5) * rect.height
          // world-radius → screen px via an offset point one radius up
          const edge = wp
            .clone()
            .add(camera.up.clone().multiplyScalar(PLANETS[hit].radius))
            .project(camera)
          const ey = rect.top + (-edge.y * 0.5 + 0.5) * rect.height
          const sr = Math.max(18, Math.abs(sy - ey))
          cbs.current.onEnterScene(hit, { x: sx, y: sy, r: sr })
        }
      }
    }
    const onKey = (e: KeyboardEvent) => {
      // Esc backs out of focus — but the PlanetScene owns Esc while open
      if (e.key !== 'Escape' || controlsRef.current.paused) return
      if (controlsRef.current.selected != null) {
        controlsRef.current.selected = null
        cbs.current.onFocusChange(null)
      }
    }
    window.addEventListener('keydown', onKey)
    const el = renderer.domElement
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerUp)
    el.addEventListener('pointercancel', onPointerUp)

    /* ------------------------------- loop ---------------------------------- */
    const camPos = new THREE.Vector3().copy(OVERVIEW)
    const camLook = new THREE.Vector3().copy(OVERVIEW_LOOK)
    const desiredPos = new THREE.Vector3()
    const desiredLook = new THREE.Vector3()
    const drift = new THREE.Vector3()
    // procession heading, steered by the cursor while the sun-click
    // cinematic is active; drag orbits the view offset around the fleet
    const processionDir = new THREE.Vector3(1, 0, 0)
    const steerAxis = new THREE.Vector3()
    const WORLD_UP = new THREE.Vector3(0, 1, 0)
    let viewYaw = 0
    let viewPitch = 0
    const viewOff = new THREE.Vector3()
    const lookOff = new THREE.Vector3()
    const orbitAxis = new THREE.Vector3()
    const beamDir = new THREE.Vector3()
    const tmp = new THREE.Vector3()
    const tmpOrbit = new THREE.Vector3()
    const tmpQuat = new THREE.Quaternion()
    const proj = new THREE.Vector3()
    const smoothCursor = new THREE.Vector2(-9999, -9999)
    let frontT = 0 // 0 orrery … 1 cinematic front view
    let focusT = 0 // 0 overview … 1 focused close-up (fades the orbit rings)

    let ready = false
    // labels appear at rest after a real-time beat (robust to clock stalls)
    const readyTimer = window.setTimeout(() => {
      ready = true
      cbs.current.onReady()
    }, 1300)
    const clock = new THREE.Clock()
    let raf = 0

    const render = () => {
      // idle while the immersive PlanetScene covers the atlas — keep the RAF
      // alive so resume is instant, but do zero scene/GPU work
      if (controlsRef.current.paused) {
        raf = requestAnimationFrame(render)
        return
      }
      const dt = Math.min(clock.getDelta(), 0.05)
      const t = clock.elapsedTime
      const rm = reduce()
      const { cursor, selected } = controlsRef.current
      const w = mount.clientWidth
      const h = mount.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)

      // spotlight cursor (device px, y-down → y-up for gl_FragCoord)
      smoothCursor.x = cursor.x * dpr
      smoothCursor.y = (h - cursor.y) * dpr

      planetMats.forEach((m, i) => {
        m.uniforms.uCursor.value.copy(smoothCursor)
        const sel = selected === i
        // orbital revolution; spun up hard during the procession so the planets
        // whip around and trace pronounced corkscrew coils behind the sun
        const procSpin = 1 + frontT * 4
        orbitAngle[i] += ORBIT_SPEED[i] * (sel ? 0.12 : procSpin) * (rm ? 0 : 1) * dt
        const g = planetGroups[i]
        // orbital plane tilt eases in with the procession (flat in the atlas)
        tmpQuat.slerpQuaternions(IDENTITY_QUAT, ORBIT_QUAT[i], frontT)
        tmpOrbit
          .set(
            Math.cos(orbitAngle[i]) * ORBIT_R[i],
            0,
            Math.sin(orbitAngle[i]) * ORBIT_R[i],
          )
          .applyQuaternion(tmpQuat)
        g.position.copy(tmpOrbit)
        // sunlight direction (from the central sun to this world)
        m.uniforms.uLightDir.value.copy(g.position).multiplyScalar(-1).normalize()
        // hover zoom: gently scale the whole world (mesh + rings) up — but
        // not while focused on it (no pulsing under the cursor up close)
        const hz = hovered === i && !sel ? 1.28 : 1.0
        const cs = g.scale.x
        g.scale.setScalar(cs + (hz - cs) * Math.min(1, dt * 9))
        // self-rotation (unless the focused planet is being dragged)
        if (!(sel && drag.down)) {
          g.rotation.y += PLANETS[i].misc[2] * dt * (rm ? 0 : 1)
        }
        if (sel && !drag.down && !rm) {
          g.rotation.y += drag.vx
          drag.vx *= Math.pow(0.05, dt)
        }
        const ringMat = planetMeshes[i].userData.ringMat as
          | THREE.ShaderMaterial
          | undefined
        if (ringMat) {
          ringMat.uniforms.uTime.value = t
          ringMat.uniforms.uLightLocal.value.set(-g.position.x, g.position.z).normalize()
        }
      })

      // the Moon revolves around Earth
      moonAngle += rm ? 0 : dt * 0.6
      const ePos = planetGroups[earthIndex].position
      const mx = ePos.x + Math.cos(moonAngle) * moonR
      const mz = ePos.z + Math.sin(moonAngle) * moonR
      const my = ePos.y + Math.sin(moonAngle * 1.3) * 0.18
      moon.position.set(mx, my, mz)
      moon.rotation.y += rm ? 0 : dt * 0.25
      moonMat.uniforms.uCursor.value.copy(smoothCursor)
      moonMat.uniforms.uLightDir.value.set(-mx, -my, -mz).normalize()

      sunMat.uniforms.uTime.value = rm ? 0 : t
      // the sun rotates on its own axis (real physics)
      sun.rotation.y += (rm ? 0 : dt) * 0.14
      // sun keeps its normal (atlas) brightness in the procession
      sunMat.uniforms.uBright.value = 1
      glow.lookAt(camera.position)
      starMat.uniforms.uTime.value = rm ? 0 : t
      if (!rm) stars.rotation.y += dt * 0.006

      // ember cloud: churn near the sun, thinning outward, then respawn
      const ep = emberGeo.attributes.position.array as Float32Array
      for (let i = 0; i < EMBER_N; i++) {
        const e = embersArr[i]
        e.life += rm ? 0 : dt
        if (e.life > e.max) spawnEmber(e, false)
        if (!rm) {
          e.pos.x += (e.vel.x + Math.sin(t * 1.5 + e.curl * 6) * 0.16 * e.curl) * dt
          e.pos.y += (e.vel.y + Math.cos(t * 1.3 + e.curl * 5) * 0.16 * e.curl) * dt
          e.pos.z += e.vel.z * dt
        }
        ep[i * 3] = e.pos.x
        ep[i * 3 + 1] = e.pos.y
        ep[i * 3 + 2] = e.pos.z
        const dist = e.pos.distanceTo(sunPos)
        const f = e.life / e.max
        const fade = f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85
        const distFade = Math.max(0, Math.min(1, 1 - (dist - SUN_R) / (SUN_R * 2.2)))
        emberAlpha[i] = fade * (0.35 + 0.65 * distFade) * 0.95
        emberSize[i] = e.base * (0.55 + 0.7 * distFade)
        emberCol[i * 3] = e.col[0]
        emberCol[i * 3 + 1] = e.col[1]
        emberCol[i * 3 + 2] = e.col[2]
      }
      emberGeo.attributes.position.needsUpdate = true
      emberGeo.attributes.aSize.needsUpdate = true
      emberGeo.attributes.aAlpha.needsUpdate = true
      emberGeo.attributes.aColor.needsUpdate = true

      // meteors
      if (!rm) {
        nextMeteor -= dt
        if (nextMeteor <= 0) {
          nextMeteor = 7 + Math.random() * 9
          const m = meteors.find((x) => x.life >= x.max || x.max === 0)
          if (m) {
            m.pos.set(10 + Math.random() * 10, 10 + Math.random() * 8, -8 - Math.random() * 10)
            m.vel.set(-14 - Math.random() * 8, -8 - Math.random() * 5, 0)
            m.life = 0
            m.max = 0.8 + Math.random() * 0.5
          }
        }
        meteors.forEach((m) => {
          if (m.max === 0) return
          m.life += dt
          if (m.life >= m.max) {
            m.mat.opacity = 0
            m.max = 0
            return
          }
          m.pos.addScaledVector(m.vel, dt)
          const tail = tmp.copy(m.vel).multiplyScalar(-0.08).add(m.pos)
          const arr = (m.line.geometry.attributes.position as THREE.BufferAttribute)
          arr.setXYZ(0, m.pos.x, m.pos.y, m.pos.z)
          arr.setXYZ(1, tail.x, tail.y, tail.z)
          arr.needsUpdate = true
          m.mat.opacity = Math.sin((m.life / m.max) * Math.PI) * 0.5
        })
      }

      // ease the cinematic transition + drive its visuals
      frontT += ((frontMode ? 1 : 0) - frontT) * Math.min(1, dt * 2.2)
      // the "middle light" beam kept low & elegant (the sun itself stays
      // bright). It trails a touch behind the sun and its long axis is
      // aligned with the on-screen projection of the heading, so the wake
      // itself tells you which way the fleet is flying.
      const beamOn = frontT < 0.001 ? 0 : frontT * 0.33
      beamMat.uniforms.uT.value = beamOn
      const bt = rm ? 0 : t
      beamMat.uniforms.uTime.value = bt
      // the whole flare breathes too — geometric pulse on top of the shader
      beam.scale.set(1 + 0.08 * Math.sin(bt * 1.3), 1 + 0.14 * Math.sin(bt * 2.4 + 1), 1)
      beam.position.copy(systemGroup.position).addScaledVector(processionDir, -3 * frontT)
      beam.lookAt(camera.position)
      beamDir.copy(processionDir).transformDirection(camera.matrixWorldInverse)
      beam.rotateZ(Math.atan2(beamDir.y, beamDir.x))
      // tilt the whole system as the procession engages so the orbital plane
      // is steeply inclined to the travel direction → planets spiral behind the
      // sun in pronounced corkscrew helices (the DjSadhu helical-model look)
      systemGroup.rotation.z = frontT * 0.7
      // orbits shift gold → glowing blue and brighten in the front view;
      // they fade away entirely in the focused close-up so no stray curves
      // slice through the planet portrait
      focusT += ((selected != null ? 1 : 0) - focusT) * Math.min(1, dt * 5)
      for (let oi = 0; oi < orbitMats.length; oi++) {
        orbitMats[oi].color.copy(ORBIT_GOLD).lerp(ORBIT_BLUE, frontT)
        orbitMats[oi].opacity = (0.14 + frontT * 0.45) * (1 - focusT)
        orbitLines[oi].quaternion.slerpQuaternions(IDENTITY_QUAT, ORBIT_QUAT[oi], frontT)
      }

      // the Big Bang cinematic: five acts on a fixed clock. bangScale
      // collapses the orrery into the singularity, then regrows it as the
      // newly-accreted worlds take over from the particles.
      let bangScale = 1
      if (bangPhase === 'run') {
        bangT += dt
        const p = Math.min(bangT / BANG_D, 1)
        if (Math.abs(-p - lastBangRep) > 0.008) {
          lastBangRep = -p
          cbs.current.onGalaxy(-p)
        }
        bangScale = Math.max(
          0.0001,
          Math.max(
            1 - THREE.MathUtils.smoothstep(p, 0.005, 0.045),
            THREE.MathUtils.smoothstep(p, 0.8, 0.97),
          ),
        )
        // act weights: explosion reach, flatten-to-disk, accrete-to-body
        const q = THREE.MathUtils.clamp((p - 0.06) / 0.42, 0, 1)
        const ex = 1 - Math.pow(1 - q, 2.5)
        const fl = THREE.MathUtils.smoothstep(p, 0.34, 0.62)
        const ac = THREE.MathUtils.smoothstep(p, 0.6, 0.88)
        const swirl = p * 1.2
        const cw = Math.cos(swirl)
        const sw = Math.sin(swirl)
        const diskSpin = p * 2.2
        for (let i = 0; i < BANG_N; i++) {
          // act 2: swirling expansion from the singularity
          const rx = bangDir[i * 3] * bangSpeed[i] * ex
          const ry = bangDir[i * 3 + 1] * bangSpeed[i] * ex
          const rz = bangDir[i * 3 + 2] * bangSpeed[i] * ex
          let x = rx * cw - rz * sw
          let y = ry
          let z = rx * sw + rz * cw
          // act 3: cooling into a thin spinning protoplanetary disk
          const ang = bangPhi[i] + diskSpin
          const dx = Math.cos(ang) * bangRing[i]
          const dz = Math.sin(ang) * bangRing[i]
          const dy = bangYJit[i] * (1 - ac)
          x += (dx - x) * fl
          y += (dy - y) * fl
          z += (dz - z) * fl
          // act 4: the rings accrete into the sun and eight worlds
          const b = bangBody[i]
          const base = b === 0 ? sunPos : planetGroups[b - 1].position
          const r = bodyRad[b]
          x += (base.x + bangOff[i * 3] * r - x) * ac
          y += (base.y + bangOff[i * 3 + 1] * r - y) * ac
          z += (base.z + bangOff[i * 3 + 2] * r - z) * ac
          bangPosArr[i * 3] = x
          bangPosArr[i * 3 + 1] = y
          bangPosArr[i * 3 + 2] = z
        }
        bangGeo.attributes.position.needsUpdate = true
        // white-hot at birth, cooling to each body's own colour
        bangMat.uniforms.uMix.value = THREE.MathUtils.smoothstep(p, 0.3, 0.75)
        bangMat.uniforms.uOpacity.value =
          THREE.MathUtils.smoothstep(p, 0.045, 0.08) *
          (1 - THREE.MathUtils.smoothstep(p, 0.86, 0.985)) *
          0.85
        // act 1: the blinding flash + expanding shock ring
        const fo = Math.exp(-Math.pow(p - 0.055, 2) * 2600)
        flashSprite.material.opacity = fo
        flashSprite.scale.setScalar(3 + p * 30)
        shockSprite.material.opacity =
          THREE.MathUtils.smoothstep(p, 0.05, 0.09) *
          (1 - THREE.MathUtils.smoothstep(p, 0.2, 0.62)) *
          0.3
        shockSprite.scale.setScalar(1 + THREE.MathUtils.smoothstep(p, 0.05, 0.6) * 85)
        if (p >= 1) {
          bangPhase = 'idle'
          bangPoints.visible = false
          bangMat.uniforms.uOpacity.value = 0
          flashSprite.material.opacity = 0
          shockSprite.material.opacity = 0
          lastBangRep = 0
          cbs.current.onGalaxy(0)
        }
      }
      bangCharge *= Math.pow(0.3, dt)

      // cosmic zoom: ease galaxyT (0..2) across three chapters — solar system
      // → the Orion Arm → the whole Milky Way → the Local Group
      galaxyT += (galaxyTarget - galaxyT) * Math.min(1, dt * (rm ? 1 : 3))
      if (Math.abs(galaxyT - lastGalaxy) > 0.008) {
        lastGalaxy = galaxyT
        cbs.current.onGalaxy(galaxyT)
      }
      galaxy.mat.uniforms.uTime.value = rm ? 0 : t
      const gOp = THREE.MathUtils.smoothstep(galaxyT, 0.08, 0.42)
      // the close-up Orion pass stays dim and quiet — full radiance is saved
      // for the pulled-back Milky Way vista
      const orionDim = 0.45 + 0.55 * THREE.MathUtils.smoothstep(galaxyT, 0.5, 0.95)
      galaxy.mat.uniforms.uOpacity.value = gOp * orionDim
      for (const gm of glows.mats)
        gm.opacity = (gm.userData.base as number) * gOp * orionDim
      // no disk rotation: the Sun co-rotates with its arm, so the cyan Orion
      // spur must stay put under the world-origin "You are here" marker
      // the solar system shrinks away almost immediately — by the time the
      // Orion Arm framing settles only the quiet gold marker points at it,
      // rather than a bright attention-grabbing orrery
      systemGroup.scale.setScalar(
        (1 - THREE.MathUtils.smoothstep(galaxyT, 0.05, 0.25) * 0.9985) * bangScale,
      )
      // gentle at the Orion close-up (a soft ember, not a lamp), fuller for
      // the wide Milky Way view where it must read from far away
      markerSprite.material.opacity =
        THREE.MathUtils.smoothstep(galaxyT, 0.1, 0.3) *
        (0.4 + 0.5 * THREE.MathUtils.smoothstep(galaxyT, 0.45, 1)) *
        (1 - THREE.MathUtils.smoothstep(galaxyT, 1.1, 1.7))
      // small and discreet up close at the Orion stage (it only needs to
      // point, not glow like a lamp); grows for the wide galaxy view
      markerSprite.scale.setScalar(2.6 + THREE.MathUtils.smoothstep(galaxyT, 0.45, 1) * 3.4)
      // the Local Group fades in only once we're well past the wide galaxy shot
      const lgOpacity = THREE.MathUtils.smoothstep(galaxyT, 1.05, 1.75)
      andromeda.mat.uniforms.uTime.value = rm ? 0 : t
      andromeda.mat.uniforms.uOpacity.value = lgOpacity
      triangulum.mat.uniforms.uTime.value = rm ? 0 : t
      triangulum.mat.uniforms.uOpacity.value = lgOpacity
      dwarfs.mat.uniforms.uTime.value = rm ? 0 : t
      dwarfs.mat.uniforms.uOpacity.value = lgOpacity

      // camera: cosmic zoom > cinematic procession > planet fly-to > free orbit
      if (galaxyT > 0.02) {
        if (controls.enabled) {
          controls.enabled = false
          camPos.copy(camera.position)
        }
        if (galaxyT <= 1) {
          if (galaxyT < 0.45) {
            const k = THREE.MathUtils.smoothstep(galaxyT, 0, 0.45)
            desiredPos.copy(OVERVIEW).lerp(ORION_POS, k)
            desiredLook.copy(OVERVIEW_LOOK).lerp(ORION_LOOK, k)
          } else {
            const k = THREE.MathUtils.smoothstep(galaxyT, 0.45, 1)
            desiredPos.copy(ORION_POS).lerp(GALAXY_POS, k)
            desiredLook.copy(ORION_LOOK).lerp(GALAXY_CENTER, k)
          }
        } else {
          const k = THREE.MathUtils.smoothstep(galaxyT, 1, 2)
          desiredPos.copy(GALAXY_POS).lerp(LG_POS, k)
          desiredLook.copy(GALAXY_CENTER).lerp(LG_LOOK, k)
        }
        // slow cinematic float — the vista drifts gently (parallax against
        // the distant stars) since the disk itself can't rotate without the
        // Orion spur sliding out from under the "You are here" marker
        const driftAmp = rm
          ? 0
          : THREE.MathUtils.smoothstep(galaxyT, 0.15, 0.5) * (1 + galaxyT * 1.5)
        drift
          .set(
            Math.sin(t * 0.11) * 1.6,
            Math.sin(t * 0.07 + 1.7) * 0.9,
            Math.cos(t * 0.09) * 1.6,
          )
          .multiplyScalar(driftAmp)
        desiredPos.add(drift)
        camPos.lerp(desiredPos, 1 - Math.pow(0.02, dt))
        camLook.lerp(desiredLook, 1 - Math.pow(0.02, dt))
        camera.position.copy(camPos)
        camera.lookAt(camLook)
      } else if (frontMode || frontT > 0.01) {
        if (controls.enabled) {
          controls.enabled = false
          camPos.copy(camera.position)
          camLook.copy(OVERVIEW_LOOK)
        }
        if (frontMode) {
          // the whole system travels through space carrying its orbiting
          // planets, and the cursor steers the heading (a centre dead-zone
          // keeps it flying straight). The camera is locked to the sun so
          // the fleet never leaves the frame — the sense of speed comes
          // from the dust streaks, streaming stars and helical trails.
          if (!rm) {
            // cursor steers the heading — but not while the user is dragging
            // to orbit the view
            if (!drag.down) {
              const cur = controlsRef.current.cursor
              const nx = cur.x > -9000 ? THREE.MathUtils.clamp((cur.x / w - 0.5) * 2, -1, 1) : 0
              const ny = cur.y > -9000 ? THREE.MathUtils.clamp((cur.y / h - 0.5) * 2, -1, 1) : 0
              const yaw = Math.abs(nx) > 0.18 ? -(nx - Math.sign(nx) * 0.18) * 0.55 : 0
              const pitch = Math.abs(ny) > 0.22 ? (ny - Math.sign(ny) * 0.22) * 0.3 : 0
              processionDir.applyAxisAngle(WORLD_UP, yaw * dt)
              steerAxis.crossVectors(WORLD_UP, processionDir).normalize()
              processionDir.applyAxisAngle(steerAxis, pitch * dt)
              processionDir.y = THREE.MathUtils.clamp(processionDir.y, -0.4, 0.4)
              processionDir.normalize()
            }
            systemGroup.position.addScaledVector(processionDir, PROCESSION_SPEED * frontT * dt)
          }
          // drag-adjustable viewpoint: the follow offset swings around the sun
          viewOff.copy(FRONT_POS).applyAxisAngle(WORLD_UP, viewYaw)
          orbitAxis.crossVectors(WORLD_UP, viewOff).normalize()
          viewOff.applyAxisAngle(orbitAxis, -viewPitch)
          lookOff.copy(FRONT_LOOK).applyAxisAngle(WORLD_UP, viewYaw)
          desiredPos.copy(systemGroup.position).add(viewOff)
          desiredLook.copy(systemGroup.position).add(lookOff)
        } else {
          // returning: glide the system home and the camera back to overview
          systemGroup.position.multiplyScalar(Math.max(0, 1 - dt * 2))
          processionDir.set(1, 0, 0)
          viewYaw *= Math.pow(0.1, dt)
          viewPitch *= Math.pow(0.1, dt)
          desiredPos.copy(OVERVIEW)
          desiredLook.copy(OVERVIEW_LOOK)
        }
        camPos.lerp(desiredPos, 1 - Math.pow(0.02, dt))
        camLook.lerp(desiredLook, 1 - Math.pow(0.02, dt))
        camera.position.copy(camPos)
        camera.lookAt(camLook)
        if (!frontMode && frontT <= 0.01 && camPos.distanceTo(OVERVIEW) < 0.6) {
          systemGroup.position.set(0, 0, 0)
          camera.position.copy(OVERVIEW)
          controls.target.copy(OVERVIEW_LOOK)
          controls.enabled = true
          controls.update()
        }
      } else if (selected != null) {
        if (controls.enabled) {
          controls.enabled = false
          camPos.copy(camera.position)
        }
        const g = planetGroups[selected]
        const r = PLANETS[selected].radius
        const dir = tmp.copy(g.position).normalize() // outward from the sun
        // swing past the planet's side (outward + perpendicular) so the sun
        // and its ember cloud stay out of frame — the world floats against
        // dark space with a clean lit crescent
        desiredPos.set(
          g.position.x + dir.x * (r * 2.9 + 1.4) - dir.z * (r * 2.3 + 1.1),
          g.position.y + r * 1.0 + 0.55,
          g.position.z + dir.z * (r * 2.9 + 1.4) + dir.x * (r * 2.3 + 1.1),
        )
        camPos.lerp(desiredPos, 1 - Math.pow(0.004, dt))
        camera.position.copy(camPos)
        // aim a touch beyond the planet, away from the sun, so the sun and
        // its ember cloud slip out of frame
        desiredLook.copy(g.position).addScaledVector(dir, r * 1.3 + 0.7)
        camera.lookAt(desiredLook)
      } else if (!controls.enabled) {
        // gliding back to the overview before handing control back
        camPos.lerp(OVERVIEW, 1 - Math.pow(0.03, dt))
        camera.position.copy(camPos)
        camera.lookAt(OVERVIEW_LOOK)
        if (camPos.distanceTo(OVERVIEW) < 0.5) {
          camera.position.copy(OVERVIEW)
          controls.target.copy(OVERVIEW_LOOK)
          controls.enabled = true
          controls.update()
        }
      } else {
        controls.update()
      }

      // helical trails: record each planet's world path during the procession
      if (frontT > 0.5 && !rm) {
        if (!trailsPrimed) {
          for (let i = 0; i < trails.length; i++) {
            planetGroups[i].getWorldPosition(tmp)
            const p = trails[i].pos
            for (let k = 0; k < TRAIL_LEN; k++) {
              p[k * 3] = tmp.x
              p[k * 3 + 1] = tmp.y
              p[k * 3 + 2] = tmp.z
            }
            trails[i].geo.attributes.position.needsUpdate = true
          }
          trailsPrimed = true
        }
        for (let i = 0; i < trails.length; i++) {
          const p = trails[i].pos
          p.copyWithin(0, 3) // drop the oldest point
          planetGroups[i].getWorldPosition(tmp)
          p[(TRAIL_LEN - 1) * 3] = tmp.x
          p[(TRAIL_LEN - 1) * 3 + 1] = tmp.y
          p[(TRAIL_LEN - 1) * 3 + 2] = tmp.z
          trails[i].geo.attributes.position.needsUpdate = true
          trails[i].mat.opacity = Math.min(1, (frontT - 0.5) * 2) * 0.85
        }
      } else {
        trailsPrimed = false
        for (let i = 0; i < trails.length; i++) {
          if (trails[i].mat.opacity > 0.001) {
            trails[i].mat.opacity *= Math.pow(0.02, dt)
          }
        }
      }

      // motion dust: world-fixed motes wrap in a box around the travelling
      // sun so they keep streaming past the locked camera whatever the
      // heading — their relative flow is what reads as our motion
      if (frontT > 0.02) {
        dustMat.opacity = frontT * 0.6
        const dp = dustGeo.attributes.position.array as Float32Array
        const sp = systemGroup.position
        for (let i = 0; i < DUST_N; i++) {
          const x = dp[i * 3]
          const y = dp[i * 3 + 1]
          const z = dp[i * 3 + 2]
          if (x < sp.x - DUST_BEHIND) dp[i * 3] = x + DUST_SPAN
          else if (x > sp.x + DUST_AHEAD) dp[i * 3] = x - DUST_SPAN
          if (y < sp.y - 14) dp[i * 3 + 1] = y + 28
          else if (y > sp.y + 14) dp[i * 3 + 1] = y - 28
          if (z < sp.z - 22) dp[i * 3 + 2] = z + 44
          else if (z > sp.z + 22) dp[i * 3 + 2] = z - 44
        }
        dustGeo.attributes.position.needsUpdate = true
      } else if (dustMat.opacity > 0) {
        dustMat.opacity = 0
      }

      // position HTML labels
      const labels = labelRefs.current
      planetGroups.forEach((g, i) => {
        const el2 = labels[i]
        if (!el2) return
        proj.copy(g.position)
        proj.y -= PLANETS[i].radius + 0.25
        proj.project(camera)
        const behind = proj.z > 1
        const sx = (proj.x * 0.5 + 0.5) * w
        const sy = (-proj.y * 0.5 + 0.5) * h
        el2.style.transform = `translate(-50%, 0) translate(${sx}px, ${sy}px)`
        const show =
          !behind &&
          selected == null &&
          frontT < 0.2 &&
          galaxyT < 0.2 &&
          bangPhase === 'idle' &&
          (hovered === i || ready)
        const strong = hovered === i
        el2.style.opacity = show ? (strong ? '1' : '0.55') : '0'
      })

      // "You are here" marker label at the world origin (the solar system)
      if (markerRef.current) {
        proj.set(0, 0, 0).project(camera)
        const mx = (proj.x * 0.5 + 0.5) * w
        const my = (-proj.y * 0.5 + 0.5) * h
        markerRef.current.style.transform = `translate(-50%, -150%) translate(${mx}px, ${my}px)`
        markerRef.current.style.opacity =
          proj.z > 1
            ? '0'
            : String(
                THREE.MathUtils.smoothstep(galaxyT, 0.12, 0.3) *
                  (1 - THREE.MathUtils.smoothstep(galaxyT, 1.1, 1.7)),
              )
      }

      if (composer) composer.render()
      else renderer.render(scene, camera)
      raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', onKey)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointercancel', onPointerUp)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
      cancelAnimationFrame(raf)
      window.clearTimeout(readyTimer)
      controls.dispose()
      renderer.dispose()
      sphereGeo.dispose()
      planetMats.forEach((m) => m.dispose())
      starGeo.dispose()
      starMat.dispose()
      galaxy.points.geometry.dispose()
      galaxy.mat.dispose()
      glows.mats.forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
      andromeda.points.geometry.dispose()
      andromeda.mat.dispose()
      triangulum.points.geometry.dispose()
      triangulum.mat.dispose()
      dwarfs.points.geometry.dispose()
      dwarfs.mat.dispose()
      bangGeo.dispose()
      bangMat.dispose()
      flashSprite.material.map?.dispose()
      flashSprite.material.dispose()
      shockSprite.material.map?.dispose()
      shockSprite.material.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
      // deliberately no loseContext(): StrictMode remounts on the same node
    }
  }, [controlsRef, labelRefs, markerRef])

  return <div ref={mountRef} className="absolute inset-0" />
}
