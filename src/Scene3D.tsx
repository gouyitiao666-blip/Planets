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

const EARTH_TEX = 'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg'
const SUN_R = 1.7

// orrery: sun at the origin, planets revolve on these orbit radii in the xz
// plane, seen from an overhead angle so the rings read as gold ellipses
// wide outer spacing so Saturn's rings never reach Jupiter/Uranus
const ORBIT_R = [3.0, 4.0, 5.0, 6.0, 8.5, 12.7, 16.2, 18.4]
const ORBIT_SPEED = ORBIT_R.map((r) => 0.2 * Math.pow(3.0 / r, 1.5))
const THETA0 = [0.4, 1.3, 2.2, 3.1, 4.2, 5.3, 0.8, 2.7]
const OVERVIEW = new THREE.Vector3(0, 15, 27)
const OVERVIEW_LOOK = new THREE.Vector3(0, 0, 0)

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

const RING_VERT = `
varying vec2 vLocal;
void main(){
  vLocal = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const RING_FRAG = `
precision highp float;
varying vec2 vLocal;
uniform float uInner;
uniform float uOuter;
uniform float uTime;
uniform vec2 uLightLocal;
uniform float uPlanetR;
uniform float uReveal;
${GLSL_NOISE3}
void main(){
  float e = length(vLocal);
  if (e < uInner || e > uOuter) discard;
  float x = (e - uInner) / (uOuter - uInner);
  // C / B / (Cassini gap) / A ring architecture
  float cR = 0.22 * smoothstep(0.02,0.10,x) * (1.0 - smoothstep(0.18,0.26,x));
  float bR = 0.95 * smoothstep(0.27,0.33,x) * (1.0 - smoothstep(0.54,0.585,x));
  float aR = 0.60 * smoothstep(0.65,0.69,x) * (1.0 - smoothstep(0.90,0.97,x));
  float density = cR + bR + aR;
  density *= 1.0 - 0.85 * smoothstep(0.795,0.805,x) * (1.0 - smoothstep(0.825,0.835,x)); // Encke gap
  density *= 0.72 + 0.28 * fbm3(vec3(e*8.0, 0.0, 0.0));                                   // ringlets
  float ang = atan(vLocal.y, vLocal.x);
  float orbit = uTime * 0.25 / pow(max(e,0.5),1.5);                                       // Keplerian
  float grain = vnoise(vec3(e*30.0, (ang - orbit)*8.0, 0.0));
  density *= 0.6 + 0.5 * grain;
  // planet shadow across the far side
  float t = dot(vLocal, uLightLocal);
  float perp = length(vLocal - uLightLocal * t);
  float shadow = (t < 0.0 && perp < uPlanetR) ? smoothstep(uPlanetR, uPlanetR*0.5, perp) : 0.0;
  vec3 icy = mix(vec3(0.72,0.63,0.50), vec3(0.92,0.89,0.82), smoothstep(0.27,0.585,x));
  icy = mix(icy, vec3(0.80,0.78,0.74), smoothstep(0.65,0.9,x));
  float a = clamp(density,0.0,1.0) * (1.0 - 0.85*shadow) * uReveal;
  gl_FragColor = vec4(icy * (1.0 - 0.6*shadow), a);
}
`

const SUN_FRAG = `
precision highp float;
varying vec3 vObjNormal;
uniform float uTime;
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
  gl_FragColor=vec4(col,1.0);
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
}

export interface Scene3DHandle {
  onHoverChange: (i: number | null) => void
  onSelect: (i: number | null) => void
  onEarthPick: (p: { lat: number; lng: number }) => void
  onReady: () => void
}

export default function Scene3D({
  controlsRef,
  labelRefs,
  onHoverChange,
  onSelect,
  onEarthPick,
  onReady,
}: {
  controlsRef: React.MutableRefObject<SceneControls>
  labelRefs: React.MutableRefObject<(HTMLDivElement | null)[]>
  onHoverChange: (i: number | null) => void
  onSelect: (i: number | null) => void
  onEarthPick: (p: { lat: number; lng: number }) => void
  onReady: () => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  // keep latest callbacks without re-running the effect
  const cbs = useRef({ onHoverChange, onSelect, onEarthPick, onReady })
  cbs.current = { onHoverChange, onSelect, onEarthPick, onReady }

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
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
      group.position.set(
        Math.cos(THETA0[i]) * ORBIT_R[i],
        0,
        Math.sin(THETA0[i]) * ORBIT_R[i],
      )
      group.rotation.z = (p.tilt * Math.PI) / 180
      scene.add(group)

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

      // Saturn's rings
      if (p.type === 4) {
        const inner = p.radius * 1.2
        const outer = p.radius * 1.5
        const ringGeo = new THREE.RingGeometry(inner, outer, 128, 1)
        const lightLocal = new THREE.Vector2(lightDir.x, -lightDir.z).normalize()
        const ringMat = new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          uniforms: {
            uInner: { value: inner },
            uOuter: { value: outer },
            uTime: { value: 0 },
            uLightLocal: { value: lightLocal },
            uPlanetR: { value: p.radius },
            uReveal: { value: 1 },
          },
        })
        const ring = new THREE.Mesh(ringGeo, ringMat)
        ring.rotation.x = -Math.PI / 2
        group.add(ring)
        mesh.userData.ringMat = ringMat

        // discrete ring "rocks" that visibly revolve around Saturn
        const ROCK_N = 320
        const rp = new Float32Array(ROCK_N * 3)
        for (let k = 0; k < ROCK_N; k++) {
          const rr = inner + Math.random() * (outer - inner)
          const a = Math.random() * Math.PI * 2
          rp[k * 3] = Math.cos(a) * rr
          rp[k * 3 + 1] = Math.sin(a) * rr
          rp[k * 3 + 2] = (Math.random() - 0.5) * 0.04 * p.radius
        }
        const rockGeo = new THREE.BufferGeometry()
        rockGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3))
        const rockMat = new THREE.PointsMaterial({
          color: 0xe8d8b4,
          size: 0.05,
          transparent: true,
          opacity: 0.9,
          sizeAttenuation: true,
          depthWrite: false,
        })
        const rocks = new THREE.Points(rockGeo, rockMat)
        rocks.rotation.x = -Math.PI / 2
        group.add(rocks)
        mesh.userData.rocks = rocks
      }

      planetGroups.push(group)
      planetMeshes.push(mesh)
      planetMats.push(mat)
    })

    // luxury orbit lines: thin gold ellipses centred on the sun, each
    // threading its planet, lying in the orbital (xz) plane → seen nearly
    // edge-on they read as elegant gold arcs sweeping behind the worlds
    const orbitGroup = new THREE.Group()
    scene.add(orbitGroup)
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
        color: 0xc9a24b,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      orbitGroup.add(new THREE.Line(g, m))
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
    moon.scale.setScalar(0.16)
    scene.add(moon)
    const moonR = PLANETS[earthIndex].radius * 2.0 + 0.35
    let moonAngle = 0

    /* --------------------------------- sun --------------------------------- */
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: SUN_VERT,
      fragmentShader: SUN_FRAG,
      uniforms: { uTime: { value: 0 } },
    })
    const sun = new THREE.Mesh(sphereGeo, sunMat)
    sun.scale.setScalar(SUN_R)
    sun.position.copy(sunPos)
    scene.add(sun)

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
    scene.add(glow)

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
    scene.add(embers)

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
    }
    resize()
    window.addEventListener('resize', resize)

    /* --------------------------- movable camera ---------------------------- */
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = false
    controls.rotateSpeed = 0.5
    controls.zoomSpeed = 0.7
    controls.minDistance = 8
    controls.maxDistance = 60
    controls.minPolarAngle = 0.18
    controls.maxPolarAngle = Math.PI * 0.5 - 0.04 // stay above the orbital plane
    controls.target.copy(OVERVIEW_LOOK)
    controls.update()

    /* ----------------------------- interaction ----------------------------- */
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let hovered: number | null = null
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
      if (drag.moved < 6) {
        setNDC(e)
        const sel = controlsRef.current.selected
        const hit = pickPlanet()
        if (sel != null && PLANETS[sel].type === 2 && hit === sel) {
          // Earth in focus: pick lat/lng from the sphere UV
          raycaster.setFromCamera(ndc, camera)
          const inter = raycaster.intersectObject(planetMeshes[sel], false)[0]
          if (inter && inter.uv) {
            const lng = inter.uv.x * 360 - 180
            const lat = inter.uv.y * 180 - 90
            cbs.current.onEarthPick({ lat, lng })
          }
        } else if (sel == null && hit != null) {
          cbs.current.onSelect(hit)
        }
      }
    }
    const el = renderer.domElement
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerUp)
    el.addEventListener('pointercancel', onPointerUp)

    /* ------------------------------- loop ---------------------------------- */
    const camPos = new THREE.Vector3().copy(OVERVIEW)
    const desiredPos = new THREE.Vector3()
    const tmp = new THREE.Vector3()
    const proj = new THREE.Vector3()
    const smoothCursor = new THREE.Vector2(-9999, -9999)

    let ready = false
    // labels appear at rest after a real-time beat (robust to clock stalls)
    const readyTimer = window.setTimeout(() => {
      ready = true
      cbs.current.onReady()
    }, 1300)
    const clock = new THREE.Clock()
    let raf = 0

    const render = () => {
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
        // orbital revolution about the sun (focused planet nearly pauses)
        orbitAngle[i] += ORBIT_SPEED[i] * (sel ? 0.12 : 1) * (rm ? 0 : 1) * dt
        const g = planetGroups[i]
        g.position.set(
          Math.cos(orbitAngle[i]) * ORBIT_R[i],
          0,
          Math.sin(orbitAngle[i]) * ORBIT_R[i],
        )
        // sunlight direction (from the central sun to this world)
        m.uniforms.uLightDir.value.copy(g.position).multiplyScalar(-1).normalize()
        // hover zoom: gently scale the whole world (mesh + rings) up
        const hz = hovered === i ? 1.28 : 1.0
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
        const rocks = planetMeshes[i].userData.rocks as THREE.Points | undefined
        if (rocks && !rm) rocks.rotation.z += dt * 0.18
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

      // camera: fly-to focused planet (controls off), else free orbit
      if (selected != null) {
        if (controls.enabled) {
          controls.enabled = false
          camPos.copy(camera.position)
        }
        const g = planetGroups[selected]
        const r = PLANETS[selected].radius
        const dir = tmp.copy(g.position).normalize() // outward from the sun
        desiredPos.set(
          g.position.x + dir.x * (r * 3.2 + 1.6),
          g.position.y + r * 1.5 + 1.2,
          g.position.z + dir.z * (r * 3.2 + 1.6),
        )
        camPos.lerp(desiredPos, 1 - Math.pow(0.004, dt))
        camera.position.copy(camPos)
        camera.lookAt(g.position)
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
          (hovered === i || ready)
        const strong = hovered === i
        el2.style.opacity = show ? (strong ? '1' : '0.55') : '0'
      })

      if (composer) composer.render()
      else renderer.render(scene, camera)
      raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    return () => {
      window.removeEventListener('resize', resize)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointercancel', onPointerUp)
      cancelAnimationFrame(raf)
      window.clearTimeout(readyTimer)
      controls.dispose()
      renderer.dispose()
      sphereGeo.dispose()
      planetMats.forEach((m) => m.dispose())
      starGeo.dispose()
      starMat.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
      // deliberately no loseContext(): StrictMode remounts on the same node
    }
  }, [controlsRef, labelRefs])

  return <div ref={mountRef} className="absolute inset-0" />
}
