import * as THREE from 'three'
import { GLSL_NOISE3, GLSL_PLANET_SURFACE, type PlanetDef } from './Planets'

export const EARTH_TEX =
  'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg'

// shared unit sphere for planet spheres outside the orrery scene
export const SPHERE_GEO = new THREE.SphereGeometry(1, 48, 32)

const VERT = `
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

const FRAG = `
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
${GLSL_NOISE3}
${GLSL_PLANET_SURFACE}
void main(){
  vec3 nObj = normalize(vObjNormal);
  vec3 base = uUseTex > 0.5 ? texture2D(uTex, vUv).rgb : planetColor(nObj);
  float diff = dot(normalize(vWorldNormal), uLightDir);
  float light = 0.2 + 0.9 * smoothstep(-0.25, 0.6, diff);
  // gentle camera-side fill so the far side is never pure black
  light += 0.16 * smoothstep(0.0, 1.0, abs(normalize(vViewNormal).z));
  vec3 col = base * light;
  float fres = pow(1.0 - abs(normalize(vViewNormal).z), 2.6);
  col += uAtmo.rgb * fres * uAtmo.a * (0.3 + 0.8 * max(diff, 0.0));
  gl_FragColor = vec4(col, 1.0);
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

/**
 * Saturn's rings: one procedural shader disc (C/B/A bands, Cassini + Encke
 * gaps, fine Keplerian-sheared grain, the planet's own shadow) — used by both
 * the orrery and the planet page so the close-up view is never a downgrade.
 */
export function makeSaturnRing(radius: number, innerMul = 1.2, outerMul = 1.5) {
  const inner = radius * innerMul
  const outer = radius * outerMul
  const geo = new THREE.RingGeometry(inner, outer, 128, 1)
  const mat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uInner: { value: inner },
      uOuter: { value: outer },
      uTime: { value: 0 },
      uLightLocal: { value: new THREE.Vector2(1, 0) },
      uPlanetR: { value: radius },
      uReveal: { value: 1 },
    },
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.rotation.x = -Math.PI / 2
  return { mesh, mat }
}

/**
 * A standalone planet material matching the atlas surface (same GLSL), lit by
 * a single key light. Used by the drop transition and the planet page.
 * Earth (type 2) streams in the Blue Marble texture.
 */
export function makePlanetMaterial(def: PlanetDef): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uType: { value: def.type },
      uMisc: { value: new THREE.Vector4(...def.misc) },
      uCA: { value: new THREE.Vector3(...def.colorA) },
      uCB: { value: new THREE.Vector3(...def.colorB) },
      uCC: { value: new THREE.Vector3(...def.colorC) },
      uAtmo: { value: new THREE.Vector4(...def.atmo) },
      uUseTex: { value: 0 },
      uTex: { value: null },
      uLightDir: { value: new THREE.Vector3(-0.5, 0.35, 0.8).normalize() },
    },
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

export function planetSlug(def: PlanetDef): string {
  return def.name.toLowerCase()
}
