import { useEffect, useRef, useState, type RefObject } from 'react'

export interface PlanetDef {
  name: string
  /** placeholder width (= disc diameter) as CSS clamp() */
  size: string
  /** 0 rocky, 1 venus swirl, 2 earth, 3 gas, 4 gas+rings, 5 ice */
  type: number
  /** [bandFreq, turbulence, rotSpeed, storm] */
  misc: [number, number, number, number]
  colorA: [number, number, number]
  colorB: [number, number, number]
  colorC: [number, number, number]
  /** rgb + strength */
  atmo: [number, number, number, number]
  epithet: string
  blurb: string
  /** [label, value] pairs shown as stat chips */
  stats: [string, string][]
}

export const PLANETS: PlanetDef[] = [
  {
    name: 'Mercury',
    size: 'clamp(14px, 2.6vw, 34px)',
    type: 0,
    misc: [0, 0, 0.05, 0],
    colorA: [0.55, 0.52, 0.48],
    colorB: [0.3, 0.28, 0.26],
    colorC: [0.75, 0.72, 0.68],
    atmo: [0, 0, 0, 0],
  },
  {
    name: 'Venus',
    size: 'clamp(22px, 4vw, 56px)',
    type: 1,
    misc: [0, 1.4, 0.04, 0],
    colorA: [0.85, 0.65, 0.35],
    colorB: [0.55, 0.35, 0.15],
    colorC: [0.95, 0.85, 0.65],
    atmo: [0.9, 0.8, 0.6, 0.35],
  },
  {
    name: 'Earth',
    size: 'clamp(26px, 4.8vw, 68px)',
    type: 2,
    misc: [0, 1.0, 0.09, 0],
    colorA: [0.05, 0.22, 0.45],
    colorB: [0.2, 0.42, 0.18],
    colorC: [1, 1, 1],
    atmo: [0.35, 0.6, 1.0, 0.9],
  },
  {
    name: 'Mars',
    size: 'clamp(22px, 4.1vw, 58px)',
    type: 0,
    misc: [0, 0, 0.08, 0],
    colorA: [0.75, 0.38, 0.2],
    colorB: [0.45, 0.18, 0.08],
    colorC: [0.85, 0.55, 0.35],
    atmo: [0.9, 0.5, 0.3, 0.2],
  },
  {
    name: 'Jupiter',
    size: 'clamp(48px, 9.4vw, 128px)',
    type: 3,
    misc: [11, 1.6, 0.14, 1],
    colorA: [0.85, 0.76, 0.62],
    colorB: [0.62, 0.42, 0.26],
    colorC: [0.93, 0.88, 0.78],
    atmo: [0.85, 0.7, 0.5, 0.25],
  },
  {
    name: 'Saturn',
    size: 'clamp(38px, 7vw, 96px)',
    type: 4,
    misc: [9, 1.0, 0.12, 0],
    colorA: [0.82, 0.72, 0.52],
    colorB: [0.62, 0.52, 0.36],
    colorC: [0.9, 0.83, 0.66],
    atmo: [0.85, 0.75, 0.55, 0.2],
  },
  {
    name: 'Uranus',
    size: 'clamp(25px, 4.7vw, 66px)',
    type: 5,
    misc: [4, 0.4, 0.07, 0],
    colorA: [0.62, 0.83, 0.85],
    colorB: [0.42, 0.65, 0.7],
    colorC: [0.8, 0.93, 0.94],
    atmo: [0.6, 0.85, 0.9, 0.35],
  },
  {
    name: 'Neptune',
    size: 'clamp(27px, 5vw, 72px)',
    type: 5,
    misc: [5, 0.7, 0.08, 0],
    colorA: [0.2, 0.35, 0.8],
    colorB: [0.1, 0.18, 0.55],
    colorC: [0.55, 0.7, 0.95],
    atmo: [0.3, 0.45, 1.0, 0.6],
  },
]

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uCursor;
uniform float uSpotR;
uniform float uBob;
uniform vec4 uP[8];      // cx, cy, radius, phase (device px, GL y-up)
uniform float uType[8];  // 0 rocky, 1 venus, 2 earth, 3 gas, 4 gas+rings, 5 ice
uniform vec4 uMisc[8];   // bandFreq, turbulence, rotSpeed, storm
uniform vec3 uCA[8];
uniform vec3 uCB[8];
uniform vec3 uCC[8];
uniform vec4 uAtmo[8];   // rgb, strength

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

// spotlight falloff matching the CSS mask stops:
// 0->1, 0.4->1, 0.6->0.75, 0.75->0.4, 0.88->0.12, 1->0
float spotlight(vec2 px) {
  float d = distance(px, uCursor) / uSpotR;
  if (d >= 1.0) return 0.0;
  if (d < 0.4) return 1.0;
  if (d < 0.6) return mix(1.0, 0.75, (d - 0.4) / 0.2);
  if (d < 0.75) return mix(0.75, 0.4, (d - 0.6) / 0.15);
  if (d < 0.88) return mix(0.4, 0.12, (d - 0.75) / 0.13);
  return mix(0.12, 0.0, (d - 0.88) / 0.12);
}

vec3 dimmed(vec3 c) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  return mix(vec3(lum), c, 0.7) * 0.35;
}

void main() {
  vec3 outCol = vec3(0.0);
  float outA = 0.0;
  float spot = spotlight(gl_FragCoord.xy);

  for (int i = 0; i < 8; i++) {
    vec4 P = uP[i];
    if (P.z <= 0.0) continue;
    vec2 pc = vec2(P.x, P.y + sin(uTime * 1.047 + P.w) * uBob);
    float pr = P.z;
    vec2 dpx = gl_FragCoord.xy - pc;
    float rpx = length(dpx);
    float T = uType[i];
    bool hasRings = T > 3.5 && T < 4.5;
    float reach = hasRings ? 2.2 : 1.6;
    if (rpx > pr * reach) continue;

    vec4 M = uMisc[i];
    vec2 d = dpx / pr;
    float r2 = dot(d, d);

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    if (r2 < 1.0) {
      // fake sphere normal + spherical texture coords
      vec3 n = vec3(d.x, d.y, sqrt(max(1.0 - r2, 0.0)));
      float lon = atan(n.x, n.z) + uTime * M.z;
      float lat = n.y;
      vec2 sc = vec2(lon * 1.6, lat * 2.2) + P.w;

      // domain-warped fbm, same technique as the sun's churning surface
      vec3 surf;
      if (T < 0.5) {
        // rocky: marbled terrain with ridged crater highlights
        float w1 = fbm(sc * 2.2);
        float m = fbm(sc * 2.6 + w1 * 1.7);
        float ridge = 1.0 - abs(2.0 * fbm(sc * 5.0 + w1) - 1.0);
        surf = mix(uCB[i], uCA[i], pow(clamp(m * 1.5, 0.0, 1.0), 1.3));
        surf += uCC[i] * pow(ridge, 4.0) * 0.45;
      } else if (T < 1.5) {
        // venus: double-warped dragged sulfur clouds
        float w1 = fbm(sc * 1.8 + uTime * 0.01);
        float sw = fbm(sc * 1.6 + vec2(w1 * M.y * 1.6, w1 * 0.4));
        surf = mix(uCB[i], uCA[i], smoothstep(0.15, 0.85, sw));
        surf += uCC[i] * pow(sw, 3.0) * 0.6;
      } else if (T < 2.5) {
        // earth: warped continents, oceans, drifting clouds
        float w1 = fbm(sc * 2.1);
        float cont = fbm(sc * 2.1 + w1 * 0.8 + 3.7);
        float land = smoothstep(0.5, 0.56, cont);
        vec3 landCol = mix(uCB[i], vec3(0.55, 0.45, 0.25), fbm(sc * 5.0 + cont));
        surf = mix(uCA[i], landCol, land);
        float cl = fbm(vec2(lon * 1.3 - uTime * 0.02, lat * 2.0) * 2.4 + 9.1);
        surf = mix(surf, uCC[i], smoothstep(0.55, 0.75, cl) * 0.85);
      } else if (T < 4.5) {
        // gas giant: bands churned by double-warped turbulence
        float w1 = fbm(vec2(lon * 2.0, lat * 4.0) + P.w);
        float w2 = fbm(vec2(lon * 3.0, lat * 7.0) + w1 * 2.0);
        float band = 0.5 + 0.5 * sin(lat * M.x + (w1 * 1.4 + w2 * 0.8) * M.y * 1.6);
        band = pow(band, 1.2);
        surf = mix(uCB[i], uCA[i], band);
        surf += uCC[i] * pow(w2, 2.2) * 0.5;
        if (M.w > 0.5) {
          // great red spot
          vec2 sp = vec2(lon - 0.9, (lat + 0.32) * 2.4);
          float storm = exp(-dot(sp, sp) * 14.0);
          surf = mix(surf, vec3(0.72, 0.26, 0.14), storm * 0.85);
        }
      } else {
        // ice giant: soft warped bands and wisps
        float w1 = fbm(sc * 1.5);
        float band = 0.5 + 0.5 * sin(lat * M.x + (fbm(sc + w1) - 0.5) * M.y * 3.0);
        surf = mix(uCB[i], uCA[i], 0.3 + band * 0.55);
        surf += uCC[i] * pow(fbm(sc * 2.2 + w1), 2.0) * 0.35;
      }

      // sunlight from the left, soft terminator, slight ambient
      vec3 L = normalize(vec3(-0.75, 0.18, 0.45));
      float diff = dot(n, L);
      float light = 0.1 + 0.9 * smoothstep(-0.25, 0.55, diff);
      col = surf * light;

      // atmosphere rim on the lit side
      vec4 A = uAtmo[i];
      float fres = pow(1.0 - n.z, 2.4);
      col += A.rgb * fres * A.a * (0.25 + 0.75 * max(diff, 0.0));

      alpha = 1.0 - smoothstep(pr - 1.5, pr + 0.5, rpx);
    } else {
      // atmosphere halo just past the limb
      vec4 A = uAtmo[i];
      float halo = exp(-(rpx / pr - 1.0) * 9.0) * A.a * 0.5;
      col = A.rgb * halo;
      alpha = halo;
    }

    if (hasRings) {
      // tilted ring system: front half passes over the disc
      float ct = 0.970, st = -0.242;
      vec2 dr = vec2(d.x * ct - d.y * st, d.x * st + d.y * ct);
      float e = length(vec2(dr.x, dr.y / 0.35));
      if (e > 1.25 && e < 2.2) {
        float x = (e - 1.25) / 0.95; // 0..1 across the ring system

        // real ring architecture: faint C, dense bright B, Cassini gap, A
        float cRing = 0.22 * smoothstep(0.02, 0.10, x) * (1.0 - smoothstep(0.18, 0.26, x));
        float bRing = 0.95 * smoothstep(0.27, 0.33, x) * (1.0 - smoothstep(0.54, 0.585, x));
        float aRing = 0.6 * smoothstep(0.65, 0.69, x) * (1.0 - smoothstep(0.90, 0.97, x));
        float density = cRing + bRing + aRing;
        // Encke gap: thin dark lane near the A ring's outer edge
        density *= 1.0 - 0.85 * smoothstep(0.795, 0.805, x) * (1.0 - smoothstep(0.825, 0.835, x));
        // thousands of fine ringlets
        density *= 0.72 + 0.28 * fbm(vec2(e * 60.0, P.w));

        // granular rock sparkle, orbiting Keplerian-fast on the inside
        float ang = atan(dr.y, dr.x);
        float orbit = uTime * 0.25 / pow(max(e, 0.5), 1.5);
        float grain = noise(vec2(e * 220.0, (ang - orbit) * 50.0));
        float grain2 = noise(vec2(e * 90.0, (ang - orbit * 0.7) * 24.0));
        density *= (0.6 + 0.45 * grain) * (0.75 + 0.35 * grain2);

        // the planet's shadow sweeping across the far-side ring
        vec2 sdir = normalize(vec2(0.75, -0.18));
        float along = dot(d, sdir);
        float perp = abs(dot(d, vec2(-sdir.y, sdir.x)));
        float shadow = smoothstep(1.05, 0.85, perp) * smoothstep(0.2, 0.5, along);

        // icy color drift across the bands, brighter toward the sun side
        vec3 icy = mix(vec3(0.72, 0.63, 0.50), vec3(0.92, 0.89, 0.82), smoothstep(0.27, 0.585, x));
        icy = mix(icy, vec3(0.80, 0.78, 0.74), smoothstep(0.65, 0.9, x));
        float lit = 0.7 + 0.4 * smoothstep(0.6, -0.6, d.x);

        float ringA = clamp(density, 0.0, 1.0) * (1.0 - 0.85 * shadow);
        bool front = dr.y < 0.0;
        if (r2 < 1.0 && !front) ringA = 0.0;
        vec3 ringCol = icy * lit * (1.0 - 0.7 * shadow);
        col = mix(col, ringCol, ringA);
        alpha = max(alpha, ringA);
      }
    }

    // spotlight: fully lit inside the beam, dim outside
    col = mix(dimmed(col), col, spot);

    // composite this planet over what's already there
    outCol = outCol * (1.0 - alpha) + col * alpha;
    outA = outA + alpha * (1.0 - outA);
  }

  gl_FragColor = vec4(outCol * outA, outA);
}
`

/**
 * All eight planets in a single WebGL pass. Placeholder divs (measured on
 * resize) give each planet its screen rect; the shader does sphere shading,
 * per-type surfaces, ring occlusion, the float bob, and the spotlight
 * dim/lit mix — so no second scene copy or mask layer is needed.
 */
export function PlanetsGL({
  slotsRef,
  cursor,
  spotR,
}: {
  slotsRef: RefObject<(HTMLDivElement | null)[]>
  cursor: { x: number; y: number }
  spotR: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cursorRef = useRef(cursor)
  cursorRef.current = cursor
  const [glFailed, setGlFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true })
    if (!gl || gl.isContextLost()) {
      setGlFailed(true)
      return
    }

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('[PlanetsGL]', gl.getShaderInfoLog(shader))
      }
      return shader
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(program)
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const loc = (name: string) => gl.getUniformLocation(program, name)
    const uRes = loc('uRes')
    const uTime = loc('uTime')
    const uCursor = loc('uCursor')
    const uSpotR = loc('uSpotR')
    const uBob = loc('uBob')

    // static per-planet uniforms
    gl.uniform1fv(loc('uType[0]'), new Float32Array(PLANETS.map((p) => p.type)))
    gl.uniform4fv(loc('uMisc[0]'), new Float32Array(PLANETS.flatMap((p) => p.misc)))
    gl.uniform3fv(loc('uCA[0]'), new Float32Array(PLANETS.flatMap((p) => p.colorA)))
    gl.uniform3fv(loc('uCB[0]'), new Float32Array(PLANETS.flatMap((p) => p.colorB)))
    gl.uniform3fv(loc('uCC[0]'), new Float32Array(PLANETS.flatMap((p) => p.colorC)))
    gl.uniform4fv(loc('uAtmo[0]'), new Float32Array(PLANETS.flatMap((p) => p.atmo)))

    const uP = loc('uP[0]')
    const dprOf = () => Math.min(window.devicePixelRatio || 1, 2)

    const measure = () => {
      const dpr = dprOf()
      canvas.width = canvas.offsetWidth * dpr
      canvas.height = canvas.offsetHeight * dpr
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uSpotR, spotR * dpr)
      gl.uniform1f(uBob, 10 * dpr)

      const data = new Float32Array(32)
      const slots = slotsRef.current ?? []
      for (let i = 0; i < 8; i++) {
        const el = slots[i]
        if (!el) continue
        const r = el.getBoundingClientRect()
        data[i * 4] = (r.left + r.width / 2) * dpr
        data[i * 4 + 1] = canvas.height - (r.top + r.height / 2) * dpr
        data[i * 4 + 2] = (r.width / 2) * dpr
        data[i * 4 + 3] = i * 1.7
      }
      gl.uniform4fv(uP, data)
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const frame = (t: number) => {
      const dpr = dprOf()
      gl.uniform1f(uTime, reduceMotion ? 0 : t / 1000)
      gl.uniform2f(
        uCursor,
        cursorRef.current.x * dpr,
        canvas.height - cursorRef.current.y * dpr,
      )
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      raf = requestAnimationFrame(frame)
    }

    // measure after layout settles, then on every resize
    measure()
    const settle = window.setTimeout(measure, 120)
    window.addEventListener('resize', measure)
    raf = requestAnimationFrame(frame)

    return () => {
      window.clearTimeout(settle)
      window.removeEventListener('resize', measure)
      cancelAnimationFrame(raf)
    }
  }, [slotsRef, spotR])

  if (glFailed) return null

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  )
}
