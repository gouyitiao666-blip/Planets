import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { PLANETS } from './Planets'
import { SPHERE_GEO, makePlanetMaterial } from './planetMaterial'

const G = 2600 // px/s² gravity
const REST = 0.55 // restitution (energy kept per bounce)

/**
 * Full-screen overlay: the clicked planet drops from its on-screen spot, bounces
 * on a floor a few times with real physics, then "jumps" (zooms) into the next
 * page. Rendered in an orthographic pixel-space scene so the sphere starts at the
 * exact clicked position/size.
 */
export default function DropTransition({
  index,
  startX,
  startY,
  startR,
  onDone,
}: {
  index: number
  startX: number
  startY: number
  startR: number
  onDone: () => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const bgRef = useRef<HTMLDivElement>(null)
  const veilRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // fade the dark backdrop in so the orrery disappears behind the drop
    if (bgRef.current) {
      requestAnimationFrame(() => {
        if (bgRef.current) bgRef.current.style.opacity = '1'
      })
    }

    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      if (veilRef.current) veilRef.current.style.opacity = '1'
      window.setTimeout(() => doneRef.current(), 380)
    }

    if (reduce) {
      finish()
      return
    }

    let W = window.innerWidth
    let H = window.innerHeight
    const floorY = H * 0.84

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(W, H)
    mount.appendChild(renderer.domElement)
    renderer.domElement.style.position = 'absolute'
    renderer.domElement.style.inset = '0'
    renderer.domElement.style.zIndex = '10'

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(0, W, 0, H, 0.1, 100)
    camera.position.z = 10

    // floor
    const floorMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uFloorY: { value: floorY }, uH: { value: H } },
      vertexShader: `
        varying float vWorldY;
        void main(){
          vWorldY = (modelMatrix * vec4(position, 1.0)).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        precision highp float; varying float vWorldY;
        uniform float uFloorY; uniform float uH;
        void main(){
          float d = clamp((vWorldY - uFloorY) / max(uH - uFloorY, 1.0), 0.0, 1.0);
          float body = pow(1.0 - d, 1.6) * 0.13;
          float surf = smoothstep(0.03, 0.0, d) * 0.35;
          vec3 col = vec3(0.09,0.11,0.17) * body + vec3(0.55,0.66,0.85) * surf;
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, H - floorY + 4), floorMat)
    floor.position.set(W / 2, (floorY + H) / 2, -2)
    scene.add(floor)

    // soft contact shadow (dark ellipse that darkens the floor)
    const shCanvas = document.createElement('canvas')
    shCanvas.width = shCanvas.height = 64
    const sctx = shCanvas.getContext('2d')!
    const sg = sctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    sg.addColorStop(0, 'rgba(0,0,0,0.9)')
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    sctx.fillStyle = sg
    sctx.fillRect(0, 0, 64, 64)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shCanvas),
      transparent: true,
      depthWrite: false,
      opacity: 0,
    })
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat)
    shadow.position.set(startX, floorY, -1)
    scene.add(shadow)

    // key light + the planet sphere
    const mat = makePlanetMaterial(PLANETS[index])
    const planet = new THREE.Mesh(SPHERE_GEO, mat)
    planet.position.set(startX, startY, 0)
    scene.add(planet)

    const resize = () => {
      W = window.innerWidth
      H = window.innerHeight
      renderer.setSize(W, H)
      camera.right = W
      camera.bottom = H
      camera.updateProjectionMatrix()
    }
    window.addEventListener('resize', resize)

    // physics state
    let y = startY
    let vy = 0
    let scaleUp = startR // grows during the final "jump"
    let bounces = 0
    let elapsed = 0
    let restTimer = 0
    let phase: 'drop' | 'settle' | 'jump' = 'drop'

    const clock = new THREE.Clock()
    let raf = 0
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.033)
      elapsed += dt

      if (phase === 'drop' || phase === 'settle') {
        vy += G * dt
        y += vy * dt
        const rest = floorY - startR // sphere-centre rest height (top of floor)
        if (y >= rest) {
          y = rest
          if (Math.abs(vy) > 120) {
            vy = -vy * REST
            bounces += 1
          } else {
            vy = 0
            phase = 'settle'
          }
        }
        if (bounces >= 4 || elapsed > 2.8) phase = 'settle'
        if (phase === 'settle') {
          restTimer += dt
          if (restTimer > 0.28) {
            phase = 'jump'
            vy = -1500 // final hop up into the next page
          }
        }
      } else {
        // jump / zoom into the next page
        vy += G * 0.5 * dt
        y += vy * dt
        scaleUp += (Math.max(W, H) * 1.1 - scaleUp) * Math.min(1, dt * 3.2)
        if (veilRef.current) {
          const o = Math.min(1, (scaleUp - startR) / (Math.max(W, H) * 0.6))
          veilRef.current.style.opacity = String(o)
        }
        if (scaleUp > Math.max(W, H) * 0.7) finish()
      }

      planet.position.y = y
      planet.rotation.y += dt * 0.9
      planet.rotation.x = 0.2
      planet.scale.setScalar(scaleUp) // stays a round sphere — no squash

      // shadow tracks proximity to the floor
      const gap = Math.max(0, floorY - (y + startR))
      const prox = Math.max(0, 1 - gap / (H * 0.4))
      shadowMat.opacity = (0.15 + prox * 0.55) * (phase === 'jump' ? 0.2 : 1)
      const ss = startR * (1.4 + prox * 0.5)
      shadow.scale.set(ss, ss * 0.32, 1)

      renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(raf)
      mat.dispose()
      floorMat.dispose()
      shadowMat.dispose()
      renderer.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
    }
  }, [index, startX, startY, startR])

  return (
    <div ref={mountRef} className="fixed inset-0 z-[120]">
      <div
        ref={bgRef}
        className="absolute inset-0 bg-[#050410]"
        style={{ opacity: 0, transition: 'opacity 200ms ease-out', zIndex: 0 }}
      />
      <div
        ref={veilRef}
        className="absolute inset-0 bg-black pointer-events-none"
        style={{ opacity: 0, zIndex: 20 }}
      />
    </div>
  )
}
