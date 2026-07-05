import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import * as THREE from 'three'
import { PLANETS, ROMAN } from './Planets'
import { SPHERE_GEO, makePlanetMaterial, makeSaturnRing } from './planetMaterial'
import MapOverlay from './MapOverlay'

function PlanetStage({ index }: { index: number }) {
  const mountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
    camera.position.z = 4.6

    const p = PLANETS[index]
    const R = 1.15
    const mat = makePlanetMaterial(p)
    // light from the side so there's a terminator and the surface detail reads
    mat.uniforms.uLightDir.value.set(-0.78, 0.28, 0.42).normalize()
    const holder = new THREE.Group()
    holder.position.y = 0.4 // raise so the facts panel sits over dark space
    scene.add(holder)
    const planet = new THREE.Mesh(SPHERE_GEO, mat)
    planet.scale.setScalar(R)
    planet.rotation.x = (p.tilt * Math.PI) / 180
    holder.add(planet)

    // Saturn ring — same procedural shader as the atlas: banded C/B/A
    // architecture, Cassini gap, fine Keplerian-sheared grain, planet shadow
    let ringMat: THREE.ShaderMaterial | undefined
    if (p.type === 4) {
      const { mesh: ring, mat: rMat } = makeSaturnRing(R, 1.3, 2.05)
      ringMat = rMat
      const tilt = Math.PI / 2 - 0.35
      ring.rotation.x = tilt
      // project the key light into the ring's own local disc plane (inverse
      // of the mesh's X-axis tilt) so the shadow band falls on the right side
      const localLight = mat.uniforms.uLightDir.value
        .clone()
        .applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt)
      rMat.uniforms.uLightLocal.value.set(localLight.x, localLight.y).normalize()
      holder.add(ring)
    }

    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    const clock = new THREE.Clock()
    let t = 0
    let raf = 0
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05)
      if (!reduce) {
        planet.rotation.y += dt * 0.12
        t += dt
        if (ringMat) ringMat.uniforms.uTime.value = t
      }
      renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(raf)
      mat.dispose()
      ringMat?.dispose()
      renderer.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
    }
  }, [index])

  return <div ref={mountRef} className="absolute inset-0" />
}

export default function PlanetPage() {
  const { name } = useParams()
  const navigate = useNavigate()
  const [mapOpen, setMapOpen] = useState(false)

  const index = PLANETS.findIndex((p) => p.name.toLowerCase() === name?.toLowerCase())
  if (index === -1) return <Navigate to="/" replace />
  const p = PLANETS[index]

  return (
    <section
      className="relative w-full overflow-hidden bg-[#050410]"
      style={{ height: '100dvh', fontFamily: "'Inter', sans-serif" }}
    >
      {/* nebula wash */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute -top-1/4 right-[-10%] w-[70%] h-[80%] rounded-full blur-3xl opacity-40 universe-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.4) 0%, rgba(190,24,93,0.24) 45%, transparent 70%)',
          }}
        />
      </div>

      {/* the planet */}
      <div className="absolute inset-0 z-10">
        <PlanetStage index={index} />
      </div>

      {/* back link */}
      <button
        onClick={() => navigate('/')}
        className="lux-anim lux-fade absolute top-7 left-7 md:top-10 md:left-12 z-30 gold text-[11px] tracking-[0.35em] uppercase hover:text-white transition-colors"
        style={{ animationDelay: '0.1s' }}
      >
        ← Back to the atlas
      </button>

      {/* facts panel */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center px-5 pb-10 sm:pb-14 pointer-events-none">
        <div className="liquid-glass-strong pointer-events-auto w-[min(92vw,460px)] rounded-3xl p-6 sm:p-7">
          <div
            className="lux-anim lux-fade gold text-[11px] tracking-[0.35em] uppercase"
            style={{ animationDelay: '0.15s' }}
          >
            {ROMAN[index]} · {p.epithet}
          </div>
          <h1
            className="lux-anim lux-reveal font-luxe italic text-5xl sm:text-6xl text-white mt-1"
            style={{ animationDelay: '0.25s' }}
          >
            {p.name}
          </h1>
          <div
            className="hairline lux-hairline w-28 mt-4"
            style={{ animationDelay: '0.5s' }}
          />
          <p
            className="lux-anim lux-fade text-sm text-white/75 leading-relaxed mt-4"
            style={{ animationDelay: '0.6s' }}
          >
            {p.blurb}
          </p>
          <div
            className="lux-anim lux-fade mt-5 grid grid-cols-3 gap-3"
            style={{ animationDelay: '0.7s' }}
          >
            {p.stats.map(([label, value]) => (
              <div key={label} className="liquid-glass rounded-2xl px-3 py-3 text-center">
                <div className="text-white text-sm font-medium tabular-nums">
                  {value}
                </div>
                <div className="text-white/45 text-[10px] tracking-[0.15em] uppercase mt-1">
                  {label}
                </div>
              </div>
            ))}
          </div>
          {p.type === 2 && (
            <button
              onClick={() => setMapOpen(true)}
              className="lux-anim lux-fade mt-4 w-full bg-white/12 hover:bg-white/20 text-white text-sm font-medium px-5 py-2.5 rounded-full transition-colors"
              style={{ animationDelay: '0.8s' }}
            >
              Open the live map →
            </button>
          )}
        </div>
      </div>

      {mapOpen && <MapOverlay target={null} onClose={() => setMapOpen(false)} />}
    </section>
  )
}
