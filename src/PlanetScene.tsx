import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { PLANETS, ROMAN } from './Planets'
import { SPHERE_GEO, makeSaturnRing } from './planetMaterial'
import {
  HERO,
  makeHeroPlanetMaterial,
  makeCloudLayer,
  makeAtmoShell,
  makeMoonMaterial,
  makeBackGlow,
  makeSceneStars,
  makeInnerLayers,
} from './heroDressing'

type EarthLayer = 'none' | 'atmo' | 'land' | 'core'

// subsequent clicks on the globe journey inward, then back out whole
const LAYER_CYCLE: EarthLayer[] = ['none', 'atmo', 'land', 'core']

const LAYER_CAPTIONS: Record<Exclude<EarthLayer, 'none'>, [string, string]> = {
  atmo: ['Atmosphere', 'A 100 km veil of nitrogen & oxygen — the blue glow on the limb'],
  land: ['The Lands', 'Seven continents adrift on tectonic plates — the clouds part for a clear view'],
  core: ['The Core', 'Crust → mantle → liquid iron → a solid iron heart at ~5,400 °C'],
}

/**
 * The immersive close-up scene a second planet-click lands in. Mounts already
 * covered by a black veil (the drop transition ends at black), pauses the
 * atlas underneath, then reveals. Exiting fades back through black while the
 * atlas resumes invisibly behind the veil.
 */
export default function PlanetScene({
  index,
  onEntered,
  onExitStart,
  onExited,
  onDossier,
}: {
  index: number
  onEntered: () => void
  onExitStart: () => void
  onExited: () => void
  onDossier: () => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [veil, setVeil] = useState(1)
  const [veilDur, setVeilDur] = useState(rm ? 120 : 450)
  const [canvasHidden, setCanvasHidden] = useState(false)
  const phaseRef = useRef<'reveal' | 'idle' | 'leaving'>('reveal')
  const timers = useRef<number[]>([])
  // Earth's clickable layers: atmosphere / the lands / the core (cutaway)
  const [layer, setLayer] = useState<EarthLayer>('none')
  const layerRef = useRef<EarthLayer>('none')
  layerRef.current = layer

  const p = PLANETS[index]
  const d = HERO[p.name]

  /* ------------------------------ transitions ----------------------------- */
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }

  useEffect(() => {
    // arrive: the atlas freezes behind the (already black) veil, then reveal
    onEntered()
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setVeilDur(rm ? 120 : 450)
        setVeil(0)
        later(() => {
          phaseRef.current = 'idle'
        }, rm ? 140 : 480)
      }),
    )
    const ts = timers.current
    return () => {
      cancelAnimationFrame(raf)
      ts.forEach(clearTimeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const exit = () => {
    if (phaseRef.current !== 'idle') return
    phaseRef.current = 'leaving'
    const cover = rm ? 120 : 280
    setVeilDur(cover)
    setVeil(1)
    later(() => {
      // at full black: hide the scene, resume the atlas, reveal it
      setCanvasHidden(true)
      onExitStart()
      setVeilDur(rm ? 120 : 380)
      setVeil(0)
      later(() => onExited(), rm ? 140 : 400)
    }, cover + 30)
  }

  const dossier = () => {
    if (phaseRef.current !== 'idle') return
    phaseRef.current = 'leaving'
    setVeilDur(rm ? 120 : 230)
    setVeil(1)
    later(() => onDossier(), rm ? 140 : 260)
  }

  const exitRef = useRef(exit)
  exitRef.current = exit
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ------------------------------- 3D scene ------------------------------- */
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }
    // opaque background: the bloom composer mishandles canvas alpha and
    // paints a dark "black hole" halo around bright planets otherwise
    renderer.setClearColor(0x050410, 1)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x050410)
    // near plane tight enough for the low-orbit layer close-ups
    const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 200)
    camera.position.z = d.camDist

    const R = 1.3
    const lightDir = new THREE.Vector3(...d.lightDir).normalize()
    const holder = new THREE.Group()
    holder.position.set(-0.5, 0.15, 0)
    scene.add(holder)

    const disposables: { dispose: () => void }[] = []

    // the world itself
    const heroMat = makeHeroPlanetMaterial(p, d)
    disposables.push(heroMat)
    const planet = new THREE.Mesh(SPHERE_GEO, heroMat)
    planet.scale.setScalar(R)
    planet.rotation.x = (p.tilt * Math.PI) / 180
    holder.add(planet)

    // drifting cloud deck, rotating independently of the surface
    let cloudMat: THREE.ShaderMaterial | undefined
    let cloudMesh: THREE.Mesh | undefined
    if (d.clouds) {
      cloudMat = makeCloudLayer(d.clouds)
      cloudMat.uniforms.uLightDir.value.copy(lightDir)
      disposables.push(cloudMat)
      cloudMesh = new THREE.Mesh(SPHERE_GEO, cloudMat)
      cloudMesh.scale.setScalar(R * 1.008) // skin-tight: no rim overhang
      cloudMesh.rotation.x = (p.tilt * Math.PI) / 180
      holder.add(cloudMesh)
    }

    // atmosphere (or dust-haze) shell
    let shellMat: THREE.ShaderMaterial | undefined
    if (d.shell) {
      shellMat = makeAtmoShell(d.shell)
      shellMat.uniforms.uLightDir.value.copy(lightDir)
      disposables.push(shellMat)
      const shell = new THREE.Mesh(SPHERE_GEO, shellMat)
      shell.scale.setScalar(R * d.shell.radiusMul)
      holder.add(shell)
    }

    // Earth's interior — mantle and cores wait inside the opaque crust for
    // the Core cutaway to slice the globe open
    heroMat.uniforms.uCenter.value.copy(holder.position)
    const inner: { mat: THREE.ShaderMaterial }[] = []
    if (p.type === 2) {
      for (const { mat: iMat, radius } of makeInnerLayers(R)) {
        iMat.uniforms.uCenter.value.copy(holder.position)
        disposables.push(iMat)
        const mesh = new THREE.Mesh(SPHERE_GEO, iMat)
        mesh.scale.setScalar(radius)
        holder.add(mesh)
        inner.push({ mat: iMat })
      }
    }

    // Earth's stacked atmosphere bands (troposphere → exosphere) — thin
    // luminous shells that rise above the horizon in the Atmosphere close-up
    const bands: THREE.ShaderMaterial[] = []
    if (p.type === 2) {
      const BAND_SPECS: {
        mul: number
        color: [number, number, number]
        power: number
        intensity: number
      }[] = [
        { mul: 1.05, color: [0.5, 0.75, 1.0], power: 6, intensity: 0.55 },
        { mul: 1.1, color: [0.4, 0.65, 1.0], power: 6.5, intensity: 0.42 },
        { mul: 1.16, color: [0.35, 0.55, 0.95], power: 7, intensity: 0.34 },
        { mul: 1.23, color: [0.95, 0.75, 0.4], power: 7.5, intensity: 0.3 }, // thermo, gold hairline
        { mul: 1.32, color: [1.0, 0.82, 0.5], power: 6, intensity: 0.26 }, // exosphere fringe
      ]
      for (const spec of BAND_SPECS) {
        const bMat = makeAtmoShell({
          color: spec.color,
          power: spec.power,
          intensity: spec.intensity,
          radiusMul: spec.mul,
        })
        bMat.uniforms.uLightDir.value.copy(lightDir)
        bMat.uniforms.uIntensity.value = 0 // revealed by the Atmosphere view
        disposables.push(bMat)
        const mesh = new THREE.Mesh(SPHERE_GEO, bMat)
        mesh.scale.setScalar(R * spec.mul)
        holder.add(mesh)
        bands.push(bMat)
      }
      // remember each band's resting intensity
      bands.forEach((b, i) => (b.userData = { base: BAND_SPECS[i].intensity }))
    }

    // a low sun flaring over the horizon in the close-up views
    const { sprite: flare, mat: flareMat } = makeBackGlow({
      color: [1.0, 0.82, 0.45],
      strength: 0.7,
      scale: 3.2,
    })
    flare.position.set(-2.2 * R, 0.55 * R, 0.3 * R).add(holder.position)
    flareMat.opacity = 0
    disposables.push(flareMat)
    if (flareMat.map) disposables.push(flareMat.map)
    scene.add(flare)

    // rings (Saturn hero shot; whisper-faint for the ice giants)
    let ringMat: THREE.ShaderMaterial | undefined
    if (d.rings) {
      const { mesh: ring, mat: rMat } = makeSaturnRing(R, d.rings.innerMul, d.rings.outerMul)
      ringMat = rMat
      ring.rotation.set(...d.rings.rot)
      rMat.uniforms.uReveal.value = d.rings.reveal
      // project the key light into the ring's local disc plane so the planet
      // shadow falls on the correct side
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...d.rings.rot))
      const localLight = lightDir.clone().applyQuaternion(q.clone().invert())
      rMat.uniforms.uLightLocal.value.set(localLight.x, localLight.y).normalize()
      disposables.push(rMat, ring.geometry)
      holder.add(ring)
    }

    // moons
    const moons: { mesh: THREE.Mesh; angle: number; cfg: NonNullable<typeof d.moons>[number] }[] =
      []
    for (const cfg of d.moons ?? []) {
      const mMat = makeMoonMaterial(cfg.color)
      mMat.uniforms.uLightDir.value.copy(lightDir)
      disposables.push(mMat)
      const mesh = new THREE.Mesh(SPHERE_GEO, mMat)
      mesh.scale.setScalar(R * cfg.size)
      holder.add(mesh)
      moons.push({ mesh, angle: cfg.phase, cfg })
    }

    // soft back glow (ice giants)
    if (d.glow) {
      const { sprite, mat } = makeBackGlow(d.glow)
      sprite.position.set(0.3, 0, -3)
      disposables.push(mat)
      if (mat.map) disposables.push(mat.map)
      holder.add(sprite)
    }

    // starfield
    const stars = makeSceneStars()
    disposables.push(stars.geo, stars.mat)
    scene.add(stars.points)

    // bloom makes the additive shells and glints sing; fall back silently
    let composer: EffectComposer | null = null
    try {
      composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, camera))
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.17, 0.5, 0.92))
    } catch {
      composer = null
    }

    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      renderer.setSize(w, h)
      composer?.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      stars.mat.uniforms.uPx.value = h * Math.min(window.devicePixelRatio || 1, 2) * 0.5
    }
    resize()
    window.addEventListener('resize', resize)

    // the planet is grabbable: drag to spin and tilt it, fling it to change
    // the direction — momentum eases back to a gentle drift. A clean CLICK
    // on Earth's globe (no drag) steps through the layer journey:
    // whole → atmosphere → the lands → the core → whole again.
    const baseTilt = (p.tilt * Math.PI) / 180
    const spin = { down: false, moved: 0, lx: 0, ly: 0, vy: 0.05, tilt: 0 }
    const clickRay = new THREE.Raycaster()
    const clickNdc = new THREE.Vector2()
    const cv = renderer.domElement
    cv.style.cursor = 'grab'
    cv.style.touchAction = 'none'
    const onDown = (e: PointerEvent) => {
      spin.down = true
      spin.moved = 0
      spin.lx = e.clientX
      spin.ly = e.clientY
      cv.setPointerCapture(e.pointerId)
      cv.style.cursor = 'grabbing'
    }
    const onMove = (e: PointerEvent) => {
      if (!spin.down) return
      const dx = e.clientX - spin.lx
      const dy = e.clientY - spin.ly
      spin.moved += Math.abs(dx) + Math.abs(dy)
      spin.lx = e.clientX
      spin.ly = e.clientY
      planet.rotation.y += dx * 0.006
      spin.vy = dx * 0.25 // flung velocity, carried after release
      spin.tilt = THREE.MathUtils.clamp(spin.tilt + dy * 0.004, -0.7, 0.7)
    }
    const onUp = (e: PointerEvent) => {
      spin.down = false
      cv.style.cursor = 'grab'
      if (p.type !== 2 || spin.moved >= 6) return
      const r = cv.getBoundingClientRect()
      clickNdc.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      )
      clickRay.setFromCamera(clickNdc, camera)
      if (clickRay.intersectObject(planet, false).length > 0) {
        setLayer((prev) => LAYER_CYCLE[(LAYER_CYCLE.indexOf(prev) + 1) % LAYER_CYCLE.length])
      }
    }
    cv.addEventListener('pointerdown', onDown)
    cv.addEventListener('pointermove', onMove)
    cv.addEventListener('pointerup', onUp)
    cv.addEventListener('pointercancel', onUp)

    const clock = new THREE.Clock()
    let t = 0
    let raf = 0
    // eased weights for the Earth-layer views
    let atmoT = 0
    let landT = 0
    let cutT = 0
    let zoomT = 0 // any active layer pushes the camera in — full-screen view
    const shellBase = d.shell?.intensity ?? 0
    const cloudBase = d.clouds?.opacity ?? 0
    // camera rig: per-layer pose targets, eased smoothly between views
    const rigP = new THREE.Vector3()
    const rigL = new THREE.Vector3()
    const camP = new THREE.Vector3(0, 0, d.camDist)
    const camL = new THREE.Vector3(0, 0, 0)
    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05)
      if (!rm) {
        t += dt
        if (!spin.down) {
          // carried momentum from a fling, easing back to the idle drift
          planet.rotation.y += spin.vy * dt
          spin.vy += (0.05 - spin.vy) * Math.min(1, dt * 0.4)
        }
        if (cloudMesh) cloudMesh.rotation.y += dt * 0.016
      }
      // drag-tilt rides on top of the world's natural axial tilt; the cloud
      // deck leans with it
      planet.rotation.x = baseTilt + spin.tilt
      if (cloudMesh) cloudMesh.rotation.x = baseTilt + spin.tilt
      // layer views: each gets its own camera rig, zoomed all the way in —
      // the atmosphere limb shot, the low-orbit flyover, the core cutaway
      const L = layerRef.current
      const k = Math.min(1, dt * (rm ? 12 : 3.2))
      atmoT += ((L === 'atmo' ? 1 : 0) - atmoT) * k
      landT += ((L === 'land' ? 1 : 0) - landT) * k
      cutT += ((L === 'core' ? 1 : 0) - cutT) * k
      zoomT += ((L === 'none' ? 0 : 1) - zoomT) * k
      const HP = holder.position
      if (L === 'atmo') {
        // hovering near the terminator: the horizon drops low, the banded
        // sky owns the frame, sunrise glow at the left limb
        rigP.set(HP.x + 0.7 * R, HP.y - 0.45 * R, HP.z + 1.35 * R)
        rigL.set(HP.x - 0.3 * R, HP.y + 1.25 * R, HP.z - 0.25 * R)
      } else if (L === 'land') {
        // low orbit, looking obliquely across the surface to the horizon
        rigP.set(HP.x + 0.55 * R, HP.y + 0.02 * R, HP.z + 1.3 * R)
        rigL.set(HP.x - 0.8 * R, HP.y + 0.9 * R, HP.z + 0.05 * R)
      } else if (L === 'core') {
        // deep in: the cutaway fills the frame
        rigP.set(HP.x + 0.32, HP.y + 0.08, HP.z + 1.78 * R)
        rigL.copy(HP)
      } else {
        rigP.set(0, 0, d.camDist)
        rigL.set(0, 0, 0)
      }
      const k2 = Math.min(1, dt * (rm ? 12 : 2.2))
      camP.lerp(rigP, k2)
      camL.lerp(rigL, k2)
      // cinematic float shrinks as we close in
      const driftAmp = 1 - 0.85 * zoomT
      camera.position.set(
        camP.x + Math.sin(t * 0.07) * 0.15 * driftAmp,
        camP.y + Math.sin(t * 0.05 + 1.7) * 0.1 * driftAmp,
        camP.z + Math.sin(t * 0.03) * 0.18 * driftAmp,
      )
      camera.lookAt(camL)
      heroMat.uniforms.uCamPos.value.copy(camera.position)
      // dress the views: stacked bands + horizon flare + brighter cities
      for (const b of bands)
        b.uniforms.uIntensity.value = (b.userData.base as number) * atmoT
      flareMat.opacity = Math.min(1, atmoT * 0.65 + landT * 0.5)
      if (p.type === 2)
        heroMat.uniforms.uNightBoost.value = 1 + 1.4 * Math.max(atmoT, landT)
      const cutOff = R * (1.55 - 1.6 * cutT)
      heroMat.uniforms.uCutOff.value = cutOff
      for (const il of inner) il.mat.uniforms.uCutOff.value = cutOff
      if (shellMat)
        shellMat.uniforms.uIntensity.value =
          shellBase * (1 + 1.6 * atmoT) * (1 - 0.55 * landT) * (1 - cutT)
      if (cloudMat)
        cloudMat.uniforms.uOpacity.value = cloudBase * (1 - landT) * (1 - cutT)
      if (cloudMat) cloudMat.uniforms.uTime.value = t
      if (ringMat) ringMat.uniforms.uTime.value = t
      stars.mat.uniforms.uTime.value = t
      for (const m of moons) {
        if (!rm) m.angle += m.cfg.speed * dt
        // inclined, z-compressed orbit: moons arc around the planet instead
        // of ballooning toward the camera or crossing the disc
        m.mesh.position.set(
          Math.cos(m.angle) * m.cfg.dist * R,
          Math.sin(m.angle) * m.cfg.dist * R * 0.3,
          Math.sin(m.angle) * m.cfg.dist * R * 0.22,
        )
        // moons step aside for the zoomed-in layer views
        m.mesh.visible = zoomT < 0.45
      }
      if (composer) composer.render()
      else renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      window.removeEventListener('resize', resize)
      cv.removeEventListener('pointerdown', onDown)
      cv.removeEventListener('pointermove', onMove)
      cv.removeEventListener('pointerup', onUp)
      cv.removeEventListener('pointercancel', onUp)
      cancelAnimationFrame(raf)
      for (const x of disposables) x.dispose()
      renderer.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  /* --------------------------------- UI ----------------------------------- */
  return (
    <div className="fixed inset-0 z-40">
      {/* the scene */}
      <div
        className="absolute inset-0 bg-[#050410]"
        style={{ visibility: canvasHidden ? 'hidden' : 'visible' }}
      >
        <div ref={mountRef} className="absolute inset-0" />

        {/* back */}
        <button
          onClick={exit}
          className="lux-anim lux-fade absolute top-7 left-7 md:top-10 md:left-12 z-10 gold text-[11px] tracking-[0.35em] uppercase hover:text-white transition-colors"
          style={{ animationDelay: '0.3s' }}
        >
          ← Back to the atlas
        </button>

        {/* Atmosphere view: the five bands stacked above the horizon */}
        {p.type === 2 && (
          <div
            className="absolute inset-x-0 top-[7%] z-10 pointer-events-none text-center transition-opacity duration-700"
            style={{ opacity: layer === 'atmo' ? 1 : 0 }}
          >
            {(
              [
                ['Exosphere', '700 – 10,000 km'],
                ['Thermosphere', '80 – 700 km'],
                ['Mesosphere', '50 – 80 km'],
                ['Stratosphere', '12 – 50 km'],
                ['Troposphere', '0 – 12 km'],
              ] as [string, string][]
            ).map(([name, range], i) => (
              <div key={name} style={{ marginTop: i === 0 ? 0 : '4.6vh' }}>
                <div
                  className="text-[13px] tracking-[0.42em] uppercase"
                  style={{
                    color: i < 2 ? 'rgba(232,198,128,0.95)' : 'rgba(255,255,255,0.85)',
                    textShadow: '0 1px 12px rgba(0,0,0,0.85)',
                  }}
                >
                  {name}
                </div>
                <div
                  className="text-[11px] tracking-[0.2em] mt-1"
                  style={{
                    color: 'rgba(255,255,255,0.55)',
                    textShadow: '0 1px 10px rgba(0,0,0,0.85)',
                  }}
                >
                  {range}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Core view: the interior legend */}
        {p.type === 2 && (
          <div
            className="absolute right-7 md:right-12 top-[16%] z-10 pointer-events-none text-right max-w-[300px] transition-opacity duration-700"
            style={{ opacity: layer === 'core' ? 1 : 0 }}
          >
            {(
              [
                ['Crust', 'Thin, solid outer layer · 5 – 70 km'],
                ['Mantle', 'Hot, dense rock · ≈ 2,900 km thick'],
                ['Outer core', 'Liquid iron & nickel · 4,000 – 5,500 °C'],
                ['Inner core', 'A solid iron heart · 5,000 – 6,000 °C'],
              ] as [string, string][]
            ).map(([name, desc]) => (
              <div key={name} className="mb-5">
                <div
                  className="gold text-[12px] tracking-[0.35em] uppercase"
                  style={{ textShadow: '0 1px 12px rgba(0,0,0,0.85)' }}
                >
                  {name}
                </div>
                <div
                  className="text-white/55 text-[11px] tracking-wide mt-1"
                  style={{ textShadow: '0 1px 10px rgba(0,0,0,0.85)' }}
                >
                  {desc}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Earth's layers — click to explore atmosphere, lands, core */}
        {p.type === 2 && (
          <div className="absolute bottom-10 left-7 md:left-12 z-10 max-w-[min(80vw,360px)]">
            <div
              className="lux-anim lux-fade gold text-[10px] tracking-[0.35em] uppercase"
              style={{ animationDelay: '0.55s' }}
            >
              The Layers
            </div>
            <div
              className="mt-3 text-xs leading-relaxed transition-opacity duration-500"
              style={{ minHeight: '2.5em' }}
            >
              {layer === 'none' ? (
                <span className="text-white/40">
                  Click the globe to journey inward — atmosphere → lands → core
                </span>
              ) : (
                <span className="text-white/55">
                  <span className="gold">{LAYER_CAPTIONS[layer][0]}</span>
                  <span> — {LAYER_CAPTIONS[layer][1]}</span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* identity + dossier */}
        <div className="absolute bottom-10 right-7 md:right-12 z-10 text-right max-w-[min(80vw,380px)]">
          <div
            className="lux-anim lux-fade gold text-[11px] tracking-[0.35em] uppercase"
            style={{ animationDelay: '0.4s' }}
          >
            {ROMAN[index]} · {p.epithet}
          </div>
          <div
            className="lux-anim lux-reveal font-luxe italic text-5xl sm:text-6xl text-white mt-1"
            style={{ animationDelay: '0.5s' }}
          >
            {p.name}
          </div>
          <p
            className="lux-anim lux-fade text-xs text-white/55 leading-relaxed mt-3"
            style={{ animationDelay: '0.65s' }}
          >
            {p.blurb}
          </p>
          <button
            onClick={dossier}
            className="lux-anim lux-fade liquid-glass mt-5 inline-block text-white/90 hover:text-white text-sm font-medium px-6 py-2.5 rounded-full hover:bg-white/15 transition-colors"
            style={{ animationDelay: '0.8s' }}
          >
            Dossier →
          </button>
        </div>
      </div>

      {/* the veil — both fades pass through near-black */}
      <div
        className="absolute inset-0 bg-[#050410]"
        style={{
          opacity: veil,
          transition: `opacity ${veilDur}ms ease`,
          pointerEvents: veil > 0.01 ? 'auto' : 'none',
        }}
      />
    </div>
  )
}
