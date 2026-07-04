import { useEffect, useRef } from 'react'

const TEX_URL = 'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg'

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uYaw;
uniform float uPitch;
uniform float uReady;
uniform sampler2D uTex;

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

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float R = 0.48;
  vec2 d = uv / R;
  float rr = dot(d, d);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (rr < 1.0) {
    vec3 n0 = vec3(d.x, d.y, sqrt(1.0 - rr));
    float cp = cos(uPitch), sp = sin(uPitch);
    vec3 n = vec3(n0.x, n0.y * cp - n0.z * sp, n0.y * sp + n0.z * cp);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.x, n.z) + uYaw;
    vec2 tuv = vec2(fract(lon / 6.28318530718 + 0.5), clamp(0.5 - lat / 3.14159265359, 0.0, 1.0));

    vec3 surf;
    if (uReady > 0.5) {
      surf = texture2D(uTex, tuv).rgb;
    } else {
      // procedural stand-in while the texture streams
      float c = fbm(vec2(lon * 1.5, lat * 2.2) + 3.7);
      float land = smoothstep(0.5, 0.56, c);
      surf = mix(vec3(0.05, 0.22, 0.45), vec3(0.2, 0.42, 0.18), land);
    }

    // light fixed in view space, matching the scene's sun on the left
    vec3 L = normalize(vec3(-0.55, 0.25, 0.75));
    float diff = dot(n0, L);
    float light = 0.15 + 0.85 * smoothstep(-0.3, 0.5, diff);
    col = surf * light;

    // atmosphere rim
    float fres = pow(1.0 - n0.z, 2.2);
    col += vec3(0.35, 0.6, 1.0) * fres * 0.5 * (0.3 + 0.7 * max(diff, 0.0));
    alpha = 1.0 - smoothstep(0.985, 1.0, rr);
  } else {
    // atmosphere halo just past the limb
    float rl = length(uv) / R;
    float halo = exp(-(rl - 1.0) * 10.0) * 0.4;
    col = vec3(0.35, 0.6, 1.0) * halo;
    alpha = halo;
  }

  gl_FragColor = vec4(min(col, vec3(1.0)) * alpha, alpha);
}
`

interface GlobeState {
  yaw: number
  pitch: number
  vyaw: number
  dragging: boolean
  lastX: number
  lastY: number
  moved: number
  downAt: number
  lastMoveT: number
}

/**
 * Real spinnable Earth: a fragment-shader globe sampling an equirectangular
 * Blue Marble texture. Drag to spin (with momentum), idle auto-rotation,
 * and precise tap-to-pick — the shader math and the pick math are mirrors,
 * so a tap returns the exact lat/lng under the cursor.
 */
export function EarthGlobe({
  onPick,
}: {
  onPick?: (p: { lat: number; lng: number }) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true })
    if (!gl || gl.isContextLost()) return

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('[EarthGlobe]', gl.getShaderInfoLog(shader))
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

    const uRes = gl.getUniformLocation(program, 'uRes')
    const uYaw = gl.getUniformLocation(program, 'uYaw')
    const uPitch = gl.getUniformLocation(program, 'uPitch')
    const uReady = gl.getUniformLocation(program, 'uReady')
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0)
    gl.uniform1f(uReady, 0)

    // start on the Americas, like the old photo
    const s: GlobeState = {
      yaw: (-78 * Math.PI) / 180,
      pitch: (-10 * Math.PI) / 180,
      vyaw: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      moved: 0,
      downAt: 0,
      lastMoveT: 0,
    }

    // stream the Blue Marble texture
    const tex = gl.createTexture()
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.uniform1f(uReady, 1)
    }
    img.src = TEX_URL

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const pick = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect()
      const dx = ((clientX - rect.left) / rect.width - 0.5) / 0.48
      const dy = (0.5 - (clientY - rect.top) / rect.height) / 0.48
      const rr = dx * dx + dy * dy
      if (rr > 1) return null
      const n0 = { x: dx, y: dy, z: Math.sqrt(1 - rr) }
      const cp = Math.cos(s.pitch)
      const sp = Math.sin(s.pitch)
      const ny = n0.y * cp - n0.z * sp
      const nz = n0.y * sp + n0.z * cp
      const lat = (Math.asin(Math.max(-1, Math.min(1, ny))) * 180) / Math.PI
      const lon = ((Math.atan2(n0.x, nz) + s.yaw) * 180) / Math.PI
      return { lat, lng: ((lon + 540) % 360) - 180 }
    }

    const onDown = (e: PointerEvent) => {
      s.dragging = true
      s.lastX = e.clientX
      s.lastY = e.clientY
      s.moved = 0
      s.downAt = performance.now()
      s.vyaw = 0
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    const onMove = (e: PointerEvent) => {
      if (!s.dragging) return
      const rect = canvas.getBoundingClientRect()
      const dx = e.clientX - s.lastX
      const dy = e.clientY - s.lastY
      s.moved += Math.abs(dx) + Math.abs(dy)
      const now = performance.now()
      const dt = Math.max(now - s.lastMoveT, 1) / 1000
      const dyaw = (dx / rect.width) * -3.5
      s.yaw += dyaw
      s.vyaw = dyaw / dt
      s.pitch = Math.max(-1.1, Math.min(1.1, s.pitch - (dy / rect.height) * 2.0))
      s.lastX = e.clientX
      s.lastY = e.clientY
      s.lastMoveT = now
    }
    const onUp = (e: PointerEvent) => {
      if (!s.dragging) return
      s.dragging = false
      canvas.style.cursor = 'grab'
      const quick = performance.now() - s.downAt < 400
      if (s.moved < 6 && quick) {
        s.vyaw = 0
        const p = pick(e.clientX, e.clientY)
        if (p) onPickRef.current?.(p)
      }
    }

    canvas.style.cursor = 'grab'
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)

    let raf = 0
    let lastT = performance.now()
    let lastW = 0
    const frame = (t: number) => {
      const dt = Math.min((t - lastT) / 1000, 0.05)
      lastT = t

      // backing store follows the on-screen (post-transform) size
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(rect.width * dpr)
      if (w > 0 && Math.abs(w - lastW) > 2) {
        lastW = w
        canvas.width = w
        canvas.height = Math.round(rect.height * dpr)
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform2f(uRes, canvas.width, canvas.height)
      }

      if (!s.dragging) {
        s.yaw += s.vyaw * dt
        s.vyaw *= Math.pow(0.06, dt) // momentum decay
        if (!reduceMotion && Math.abs(s.vyaw) < 0.02) s.yaw += 0.06 * dt // idle spin
      }

      gl.uniform1f(uYaw, s.yaw)
      gl.uniform1f(uPitch, s.pitch)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full"
      role="img"
      aria-label="Interactive Earth globe — drag to spin, tap a place to open the map there"
    />
  )
}
