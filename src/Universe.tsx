import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMapEvents,
} from 'react-leaflet'
import type { LatLng } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PLANETS, PlanetsGL } from './Planets'
import { EarthGlobe } from './Globe'

const SPOTLIGHT_R = 260

/* ------------------------------- starfield ------------------------------- */

// stellar temperature classes, hot blue-white through cool orange
const STAR_COLORS = [
  '#aabfff', '#cad7ff', '#f8f7ff', '#fff4ea', '#fff4ea', '#ffe9c8', '#ffd2a1',
]

interface Star {
  x: number
  y: number
  vx: number
  vy: number
  depth: number
  phase: number
  speed: number
  mag: number // 0 faint .. 1 brilliant
  color: string
}

interface Meteor {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
}

function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mouse = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    let stars: Star[] = []
    let raf = 0

    const gauss = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1

    const resize = () => {
      canvas.width = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
      const w = canvas.width
      const h = canvas.height
      const count = Math.min(420, Math.round((w * h) / 3600))
      stars = Array.from({ length: count }, (_, i) => {
        // a share of the stars cluster along a faint diagonal "milky way" band
        const inBand = i % 5 < 2
        const x = Math.random() * w
        const bandY = h * 0.72 - (x / w) * h * 0.38
        const y = inBand
          ? Math.min(h, Math.max(0, bandY + gauss() * h * 0.13))
          : Math.random() * h
        const depth = Math.random() * 0.8 + 0.2
        return {
          x,
          y,
          // slow drift, parallax-consistent: nearer stars travel faster
          vx: -(3 + Math.random() * 5) * depth,
          vy: (Math.random() - 0.5) * 2 * depth,
          depth,
          phase: Math.random() * Math.PI * 2,
          speed: Math.random() * 1.2 + 0.3,
          // cubic distribution: most stars faint, a rare few brilliant
          mag: Math.pow(Math.random(), 3),
          color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
        }
      })
    }

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouse.current.x = (e.clientX - rect.left) / rect.width - 0.5
      mouse.current.y = (e.clientY - rect.top) / rect.height - 0.5
    }

    const meteors: Meteor[] = []
    let nextMeteor = 3 + Math.random() * 4
    let last = performance.now()

    const draw = (t: number) => {
      const dt = Math.min((t - last) / 1000, 0.05)
      last = t
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const w = canvas.width
      const h = canvas.height

      for (const s of stars) {
        // slow drift across the sky, wrapping at the edges
        if (!reduceMotion) {
          s.x += s.vx * dt
          s.y += s.vy * dt
          if (s.x < -30) s.x += w + 60
          else if (s.x > w + 30) s.x -= w + 60
          if (s.y < -30) s.y += h + 60
          else if (s.y > h + 30) s.y -= h + 60
        }
        // bright stars barely twinkle; faint ones shimmer
        const amp = reduceMotion ? 0 : 0.45 - 0.35 * s.mag
        const tw = 1 - amp + amp * Math.sin(s.phase + (t / 1000) * s.speed)
        const px = s.x - mouse.current.x * s.depth * 30
        const py = s.y - mouse.current.y * s.depth * 30
        const r = 0.4 + s.mag * 1.7
        const alpha = (0.25 + 0.75 * s.mag) * s.depth * tw

        if (s.mag > 0.82) {
          // brilliant star: soft halo + diffraction spikes
          const glow = ctx.createRadialGradient(px, py, 0, px, py, r * 7)
          glow.addColorStop(0, s.color)
          glow.addColorStop(0.25, s.color + '55')
          glow.addColorStop(1, 'transparent')
          ctx.globalAlpha = alpha * 0.55
          ctx.fillStyle = glow
          ctx.fillRect(px - r * 7, py - r * 7, r * 14, r * 14)

          ctx.globalAlpha = alpha * 0.5
          ctx.strokeStyle = s.color
          ctx.lineWidth = 0.6
          const spike = r * 6
          ctx.beginPath()
          ctx.moveTo(px - spike, py)
          ctx.lineTo(px + spike, py)
          ctx.moveTo(px, py - spike)
          ctx.lineTo(px, py + spike)
          ctx.stroke()
        }

        ctx.globalAlpha = alpha
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fill()
      }

      // shooting stars
      if (!reduceMotion) {
        nextMeteor -= dt
        if (nextMeteor <= 0) {
          nextMeteor = 4 + Math.random() * 6
          meteors.push({
            x: w * (0.3 + Math.random() * 0.7),
            y: -20,
            vx: -(250 + Math.random() * 300),
            vy: 150 + Math.random() * 200,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.6,
          })
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i]
          m.life += dt
          if (m.life >= m.maxLife || m.y > h + 40) {
            meteors.splice(i, 1)
            continue
          }
          m.x += m.vx * dt
          m.y += m.vy * dt
          const a = Math.sin(Math.PI * (m.life / m.maxLife)) * 0.9
          const tail = 0.14
          const tx = m.x - m.vx * tail
          const ty = m.y - m.vy * tail
          const grad = ctx.createLinearGradient(m.x, m.y, tx, ty)
          grad.addColorStop(0, `rgba(255,255,255,${a})`)
          grad.addColorStop(0.3, `rgba(200,215,255,${a * 0.5})`)
          grad.addColorStop(1, 'rgba(200,215,255,0)')
          ctx.globalAlpha = 1
          ctx.strokeStyle = grad
          ctx.lineWidth = 1.6
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(m.x, m.y)
          ctx.lineTo(tx, ty)
          ctx.stroke()
        }
      }

      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove)
    raf = requestAnimationFrame(draw)

    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  )
}

/* ------------------------------ WebGL sun -------------------------------- */

const SUN_VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const SUN_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;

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
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}
vec3 ramp(float x) {
  vec3 c1 = vec3(0.35, 0.04, 0.0);
  vec3 c2 = vec3(0.95, 0.30, 0.02);
  vec3 c3 = vec3(1.00, 0.65, 0.10);
  vec3 c4 = vec3(1.00, 0.93, 0.62);
  x = clamp(x, 0.0, 1.0);
  if (x < 0.33) return mix(c1, c2, x / 0.33);
  if (x < 0.66) return mix(c2, c3, (x - 0.33) / 0.33);
  return mix(c3, c4, (x - 0.66) / 0.34);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float R = 0.225; // disc radius; canvas is 1.6x the disc container so the corona has room

  // wobbling limb so the edge is never a perfect circle
  float wob = (fbm(vec2(ang * 3.0 + 10.0, uTime * 0.15)) - 0.5) * 0.012;
  float Re = R + wob;
  float disc = 1.0 - smoothstep(Re - 0.008, Re, r);

  // churning granulation: domain-warped fbm
  float t = uTime * 0.055;
  vec2 sp = uv * 12.0;
  float warp = fbm(sp + vec2(t, -t));
  float n = fbm(sp + warp * 1.7 + vec2(t * 2.0, 0.0));
  float cells = pow(max(n, 0.0), 2.1) * 1.9;

  // limb darkening like a real photosphere
  float mu = sqrt(max(0.0, 1.0 - (r * r) / (R * R)));
  float brightness = mix(0.45, 1.25, mu);
  vec3 surface = ramp(cells * brightness + 0.12);

  // thin bright chromosphere ring at the limb
  float ring = exp(-abs(r - Re) * 90.0);

  // corona: noisy rays streaming outward, faded out before the canvas edge
  float rays = 0.5 + 0.5 * fbm(vec2(ang * 2.5 + warp * 1.4, r * 7.0 - uTime * 0.3));
  float cor = exp(-max(r - Re, 0.0) * 7.0) * rays;
  cor *= step(Re, r) * (1.0 - smoothstep(0.4, 0.5, r));
  vec3 corona = vec3(1.0, 0.55, 0.16) * cor + vec3(1.0, 0.30, 0.05) * cor * cor;

  vec3 col = surface * disc + corona + vec3(1.0, 0.80, 0.45) * ring * 0.9;
  float alpha = clamp(max(max(col.r, col.g), col.b), 0.0, 1.0);
  // premultiplied output: rgb kept as-is composites as a soft additive glow
  gl_FragColor = vec4(min(col, vec3(1.0)), alpha);
}
`

function SunGL() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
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
        console.error(gl.getShaderInfoLog(shader))
      }
      return shader
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, SUN_VERT))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, SUN_FRAG))
    gl.linkProgram(program)
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    )
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(program, 'uRes')
    const uTime = gl.getUniformLocation(program, 'uTime')

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = canvas.offsetWidth * dpr
      canvas.height = canvas.offsetHeight * dpr
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
    }

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    let raf = 0
    const frame = (t: number) => {
      gl.uniform1f(uTime, t / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!reduceMotion) raf = requestAnimationFrame(frame)
    }

    resize()
    window.addEventListener('resize', resize)
    raf = requestAnimationFrame(frame)

    return () => {
      // no loseContext() here: StrictMode remounts the effect on the same
      // canvas, and a lost context can't be reacquired via getContext()
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(raf)
    }
  }, [])

  if (glFailed) {
    // no WebGL: fall back to the static extracted sun photo + CSS glow
    return (
      <div className="relative w-full h-full p-[18.75%]">
        <div className="absolute inset-[30%] rounded-full universe-sun" />
        <img
          src="/planets/sun.png"
          alt="The Sun"
          draggable={false}
          className="relative w-full h-full select-none"
        />
      </div>
    )
  }

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full"
      role="img"
      aria-label="The Sun"
    />
  )
}

/* ------------------------------ sun embers ------------------------------- */

interface Ember {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
  curl: number
}

const EMBER_COLORS = ['#ffd34d', '#ff9520', '#ffb347', '#fff2c9', '#ff7a1a']

function SunEmbers() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let raf = 0
    let last = performance.now()
    const embers: Ember[] = []
    const sun = { cx: 0, cy: 0, r: 0 }

    const resize = () => {
      canvas.width = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
      const w = Math.min(Math.max(200, window.innerWidth * 0.32), 460)
      sun.cx = 0.05 * w
      sun.cy = canvas.height / 2
      sun.r = w * 0.36
    }

    const spawn = () => {
      const a = Math.random() * Math.PI * 2
      const speed = 12 + Math.random() * 34
      const maxLife = 1.8 + Math.random() * 3.2
      embers.push({
        x: sun.cx + Math.cos(a) * sun.r * (0.92 + Math.random() * 0.18),
        y: sun.cy + Math.sin(a) * sun.r * (0.92 + Math.random() * 0.18),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 6,
        life: 0,
        maxLife,
        size: 0.8 + Math.random() * 1.9,
        color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
        curl: (Math.random() - 0.5) * 2.4,
      })
    }

    const draw = (t: number) => {
      const dt = Math.min((t - last) / 1000, 0.05)
      last = t
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      while (embers.length < 110) spawn()

      ctx.globalCompositeOperation = 'lighter'
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i]
        e.life += dt
        if (e.life >= e.maxLife) {
          embers.splice(i, 1)
          continue
        }
        const p = e.life / e.maxLife
        e.x += (e.vx + Math.sin(e.life * 3 + e.curl * 10) * 9 * e.curl) * dt
        e.y += e.vy * dt
        const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85
        ctx.beginPath()
        ctx.arc(e.x, e.y, e.size * (1 - p * 0.4), 0, Math.PI * 2)
        ctx.fillStyle = e.color
        ctx.globalAlpha = alpha * 0.9
        ctx.shadowColor = e.color
        ctx.shadowBlur = 6
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0
      ctx.globalCompositeOperation = 'source-over'
      raf = requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize)
    raf = requestAnimationFrame(draw)
    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  )
}

/* ---------------------------- planet hit row ------------------------------ */

interface ZoomRect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Invisible slots the shader planets are measured from. They also carry the
 * pointer interactions: hover name labels and the Earth click.
 */
function PlanetRow({
  slotsRef,
  onEarthClick,
}: {
  slotsRef: React.MutableRefObject<(HTMLDivElement | null)[]>
  onEarthClick: (rect: ZoomRect) => void
}) {
  return (
    <div className="absolute top-[58%] -translate-y-1/2 left-0 right-0 z-30 flex items-center justify-center gap-[2vw] sm:gap-[2.5vw] pl-[18vw] pr-[8vw] sm:pl-[20vw] sm:pr-[10vw]">
      {PLANETS.map((planet, i) => (
        <div
          key={planet.name}
          ref={(el) => {
            slotsRef.current[i] = el
          }}
          className={`group relative flex-none rounded-full ${
            planet.name === 'Earth' ? 'cursor-pointer' : 'cursor-default'
          }`}
          style={{ width: planet.size, height: planet.size }}
          onClick={
            planet.name === 'Earth'
              ? (e) => {
                  // the globe's disc fills ~96% of its canvas, so a small
                  // inflation keeps the apparent size equal to the slot disc
                  const r = e.currentTarget.getBoundingClientRect()
                  const w = r.width * 1.04
                  onEarthClick({
                    left: r.left + r.width / 2 - w / 2,
                    top: r.top + r.height / 2 - w / 2,
                    width: w,
                    height: w,
                  })
                }
              : undefined
          }
        >
          <span className="sr-only">{planet.name}</span>
          <span className="absolute left-1/2 -translate-x-1/2 -bottom-8 font-luxe italic text-sm sm:text-base text-white/85 tracking-wide opacity-0 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0 pointer-events-none whitespace-nowrap">
            {planet.name}
          </span>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ earth zoom ------------------------------- */

function MapClicks({ initial }: { initial: { lat: number; lng: number } | null }) {
  const [pos, setPos] = useState<LatLng | { lat: number; lng: number } | null>(
    initial,
  )
  useMapEvents({
    click(e) {
      setPos(e.latlng)
    },
  })
  if (!pos) return null
  return (
    <CircleMarker
      center={pos}
      radius={8}
      pathOptions={{ color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.5 }}
    >
      <Popup>
        {pos.lat.toFixed(3)}°, {pos.lng.toFixed(3)}°
      </Popup>
    </CircleMarker>
  )
}


/**
 * FLIP-style zoom: the overlay Earth mounts at the clicked slot's screen
 * rect, then transitions transform to the viewport center. From there the
 * sphere can flip into a live, pressable OpenStreetMap view.
 */
function EarthZoom({ rect, onClose }: { rect: ZoomRect; onClose: () => void }) {
  const [active, setActive] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [mapTarget, setMapTarget] = useState<{ lat: number; lng: number } | null>(
    null,
  )

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => setActive(true)),
    )
    return () => cancelAnimationFrame(id)
  }, [])

  const close = useCallback(() => {
    setMapOpen(false)
    setLeaving(true)
    setActive(false)
    setTimeout(onClose, 700)
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  const target = Math.min(window.innerWidth, window.innerHeight) * 0.62
  const scale = target / rect.width
  const dx = window.innerWidth / 2 - (rect.left + rect.width / 2)
  const dy = window.innerHeight / 2 - (rect.top + rect.height / 2)

  return (
    <div className="fixed inset-0 z-[200]">
      <div
        className={`absolute inset-0 bg-black/85 backdrop-blur-sm transition-opacity duration-700 ${
          active ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={close}
      />

      {/* the globe: drag to spin, tap a place to open the map there */}
      <div
        className="absolute"
        style={{
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          transform: active
            ? `translate(${dx}px, ${dy}px) scale(${scale})`
            : 'none',
          transition: 'transform 0.7s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s',
          opacity: mapOpen ? 0 : 1,
          pointerEvents: mapOpen || !active || leaving ? 'none' : 'auto',
        }}
      >
        <EarthGlobe
          onPick={(p) => {
            setMapTarget(p)
            setMapOpen(true)
          }}
        />
      </div>

      {/* live map view */}
      {mapOpen && (
        <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-8">
          <div
            className="relative w-[min(94vw,960px)] h-[min(72vh,600px)] rounded-3xl overflow-hidden ring-1 ring-white/25 shadow-2xl shadow-blue-500/10"
            style={{ animation: 'mapIn 0.5s cubic-bezier(0.16,1,0.3,1)' }}
          >
            <MapContainer
              center={mapTarget ? [mapTarget.lat, mapTarget.lng] : [20, 10]}
              zoom={mapTarget ? 5 : 2}
              minZoom={2}
              scrollWheelZoom
              zoomControl={false}
              worldCopyJump
              className="w-full h-full"
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              <MapClicks initial={mapTarget} />
            </MapContainer>
            <div className="absolute top-0 left-0 right-0 z-[1000] flex items-center justify-between px-4 py-3 bg-black/50 backdrop-blur-md">
              <button
                onClick={() => {
                  setMapOpen(false)
                  setMapTarget(null)
                }}
                className="text-white/80 hover:text-white text-sm transition-colors"
              >
                ← Back to orbit
              </button>
              <span className="font-luxe italic text-white text-lg">
                Earth — live map
              </span>
              <button
                onClick={close}
                aria-label="Close"
                className="text-white/70 hover:text-white transition-colors text-xl leading-none"
              >
                ×
              </button>
            </div>
            <p className="absolute bottom-2 left-1/2 -translate-x-1/2 z-[1000] text-[11px] text-white/70 bg-black/40 backdrop-blur px-3 py-1 rounded-full pointer-events-none">
              Press anywhere on the map to drop a pin
            </p>
          </div>
        </div>
      )}

      {/* info card */}
      {!mapOpen && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 bottom-10 w-[min(90vw,420px)] rounded-2xl bg-white/10 backdrop-blur-md p-5 transition-all duration-500 ${
            active && !leaving
              ? 'opacity-100 translate-y-0 delay-300'
              : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-white text-3xl font-luxe italic">Earth</h2>
              <p className="text-white/60 text-xs tracking-widest uppercase mt-0.5">
                The Blue Marble
              </p>
            </div>
            <button
              onClick={close}
              aria-label="Close"
              className="text-white/70 hover:text-white transition-colors text-xl leading-none"
            >
              ×
            </button>
          </div>
          <p className="mt-3 text-sm text-white/80 leading-relaxed">
            Third from the Sun and the only world known to hold life.{' '}
            <span className="text-white">
              Drag the globe to spin it, tap a place to fly straight there
            </span>{' '}
            — or browse the whole map below.
          </p>
          <button
            onClick={() => {
              setMapTarget(null)
              setMapOpen(true)
            }}
            className="mt-4 w-full bg-white/15 hover:bg-white/25 text-white text-sm font-medium px-5 py-2.5 rounded-full transition-colors"
          >
            Open the live map →
          </button>
        </div>
      )}
    </div>
  )
}

/* -------------------------------- universe ------------------------------- */

export default function Universe() {
  const mouse = useRef({ x: -999, y: -999 })
  const smooth = useRef({ x: -999, y: -999 })
  const rafRef = useRef<number>(0)
  const [cursorPos, setCursorPos] = useState({ x: -999, y: -999 })
  const [earthRect, setEarthRect] = useState<ZoomRect | null>(null)
  const slotsRef = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      mouse.current.x = e.clientX
      mouse.current.y = e.clientY
    }
    window.addEventListener('mousemove', onMouseMove)

    const tick = () => {
      smooth.current.x += (mouse.current.x - smooth.current.x) * 0.1
      smooth.current.y += (mouse.current.y - smooth.current.y) * 0.1
      setCursorPos({ x: smooth.current.x, y: smooth.current.y })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return (
    <section
      className="relative w-full overflow-hidden bg-[#04030f]"
      style={{ height: '100dvh' }}
    >
      {/* nebula bands */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute -top-1/4 right-[-10%] w-[70%] h-[80%] rounded-full blur-3xl opacity-40 universe-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.5) 0%, rgba(190,24,93,0.3) 45%, transparent 70%)',
          }}
        />
        <div
          className="absolute bottom-[-20%] left-[-5%] w-[60%] h-[70%] rounded-full blur-3xl opacity-35 universe-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(59,130,246,0.4) 0%, rgba(147,51,234,0.25) 50%, transparent 72%)',
            animationDelay: '-6s',
          }}
        />
        <Starfield />
      </div>

      {/* all eight planets, one shader pass; spotlight mix happens in-shader */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        <PlanetsGL slotsRef={slotsRef} cursor={cursorPos} spotR={SPOTLIGHT_R} />
      </div>

      {/* the sun: procedural WebGL shader + ember corona, always lit */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-[46.875%]"
          style={{
            width: 'calc(clamp(200px, 32vw, 460px) * 1.6)',
            height: 'calc(clamp(200px, 32vw, 460px) * 1.6)',
          }}
        >
          <SunGL />
        </div>
        <SunEmbers />
      </div>

      {/* interaction slots for the shader planets */}
      <PlanetRow slotsRef={slotsRef} onEarthClick={setEarthRect} />

      {/* heading */}
      <div className="absolute top-[12%] left-0 right-0 z-50 flex flex-col items-center text-center px-5 pointer-events-none">
        <h1 className="text-white leading-[0.98]">
          <span
            className="block font-luxe italic font-medium text-5xl sm:text-7xl md:text-8xl"
            style={{ letterSpacing: '-0.02em' }}
          >
            Eight worlds,
          </span>
          <span
            className="block font-luxe font-normal text-4xl sm:text-6xl md:text-7xl -mt-1"
            style={{ letterSpacing: '0.04em' }}
          >
            one long orbit
          </span>
        </h1>
        <p className="mt-5 max-w-md text-xs sm:text-sm text-white/70 leading-relaxed tracking-wide">
          Sweep the light across the dark to wake the neighbours — and click
          the Earth to fly in closer.
        </p>
      </div>

      {earthRect && (
        <EarthZoom rect={earthRect} onClose={() => setEarthRect(null)} />
      )}
    </section>
  )
}
