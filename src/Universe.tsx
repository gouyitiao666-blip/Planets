import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PLANETS, ROMAN } from './Planets'
import Scene3D, { type SceneControls } from './Scene3D'
import Cursor from './Cursor'
import DropTransition from './DropTransition'
import PlanetScene from './PlanetScene'


/* -------------------------------- universe ------------------------------- */

export default function Universe() {
  const reduceMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )
  const controlsRef = useRef<SceneControls>({
    cursor: { x: -9999, y: -9999 },
    selected: null,
    reduceMotion,
    paused: false,
  })
  const labelRefs = useRef<(HTMLDivElement | null)[]>([])

  const navigate = useNavigate()
  const markerRef = useRef<HTMLDivElement | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const [frontMode, setFrontMode] = useState(false)
  const [galaxyProgress, setGalaxyProgress] = useState(0)
  // two-stage planet click: first click focuses the world in the orrery,
  // a second click plays the drop-and-bounce, which lands in the immersive
  // scene overlay
  const [focused, setFocused] = useState<number | null>(null)
  const [sceneIdx, setSceneIdx] = useState<number | null>(null)
  // the focused planet queued for the drop-and-bounce → scene transition
  const [drop, setDrop] = useState<
    { index: number; x: number; y: number; r: number } | null
  >(null)

  // smoothed cursor written straight into the shared ref (no re-render)
  useEffect(() => {
    const raw = { x: -9999, y: -9999 }
    const onMove = (e: MouseEvent) => {
      raw.x = e.clientX
      raw.y = e.clientY
    }
    window.addEventListener('mousemove', onMove)
    let raf = 0
    const tick = () => {
      const c = controlsRef.current.cursor
      if (raw.x < -9000) {
        // no move yet
      } else if (c.x < -9000) {
        c.x = raw.x
        c.y = raw.y
      } else {
        c.x += (raw.x - c.x) * 0.15
        c.y += (raw.y - c.y) * 0.15
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      window.removeEventListener('mousemove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section
      className="universe-cursor-none relative w-full overflow-hidden bg-[#050410]"
      style={{ height: '100dvh' }}
    >
      {/* nebula wash behind the 3D canvas */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute -top-1/4 right-[-10%] w-[70%] h-[80%] rounded-full blur-3xl opacity-40 universe-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.45) 0%, rgba(190,24,93,0.28) 45%, transparent 70%)',
          }}
        />
        <div
          className="absolute bottom-[-20%] left-[-5%] w-[60%] h-[70%] rounded-full blur-3xl opacity-35 universe-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(59,130,246,0.35) 0%, rgba(147,51,234,0.22) 50%, transparent 72%)',
            animationDelay: '-6s',
          }}
        />
      </div>

      {/* the three.js scene */}
      <div className="absolute inset-0 z-10">
        <Scene3D
          controlsRef={controlsRef}
          labelRefs={labelRefs}
          markerRef={markerRef}
          onHoverChange={setHovered}
          onFocusChange={setFocused}
          onEnterScene={(i, screen) => {
            setDrop({ index: i, ...screen })
            setHovered(null)
          }}
          onReady={() => {}}
          onSunToggle={setFrontMode}
          onGalaxy={setGalaxyProgress}
        />
      </div>

      {/* planet labels, positioned every frame by the scene */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        {PLANETS.map((p, i) => (
          <div
            key={p.name}
            ref={(el) => {
              labelRefs.current[i] = el
            }}
            className="absolute top-0 left-0 flex flex-col items-center transition-opacity duration-300"
            style={{ opacity: 0 }}
          >
            <span className="gold text-xs tracking-[0.3em]">{ROMAN[i]}</span>
            <span className="font-luxe italic text-base text-white/90 whitespace-nowrap">
              {p.name}
            </span>
          </div>
        ))}
      </div>

      {/* "You are here" marker label — positioned every frame by the scene */}
      <div
        ref={markerRef}
        className="absolute top-0 left-0 z-30 pointer-events-none text-center transition-opacity duration-200"
        style={{ opacity: 0 }}
      >
        <div className="gold text-[9px] tracking-[0.3em] uppercase">
          You are here
        </div>
        <div className="font-luxe italic text-sm text-white/85 whitespace-nowrap">
          The Solar System
        </div>
      </div>

      {/* Big Bang captions — the genesis plays when scrolling up at the atlas */}
      <div
        className="absolute top-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-700"
        style={{
          opacity: galaxyProgress < -0.02 && galaxyProgress > -0.42 ? 1 : 0,
          textShadow: '0 1px 14px rgba(0,0,0,0.9)',
        }}
      >
        <div className="gold text-[11px] tracking-[0.42em] uppercase">
          The Big Bang
        </div>
        <div className="text-white/50 text-[10px] tracking-[0.25em] mt-1">
          From a single point, everything — 13.8 billion years ago
        </div>
      </div>
      <div
        className="absolute top-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-700"
        style={{
          opacity: galaxyProgress <= -0.42 ? 1 : 0,
          textShadow: '0 1px 14px rgba(0,0,0,0.9)',
        }}
      >
        <div className="gold text-[11px] tracking-[0.42em] uppercase">
          The Protoplanetary Disk
        </div>
        <div className="text-white/50 text-[10px] tracking-[0.25em] mt-1">
          A spinning disk of dust accretes into the Sun &amp; eight worlds
        </div>
      </div>

      {/* cosmic-zoom captions — three chapters as you scroll further out */}
      <div
        className="absolute top-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-700"
        style={{
          opacity: galaxyProgress > 0.28 && galaxyProgress < 0.85 ? 1 : 0,
          textShadow: '0 1px 14px rgba(0,0,0,0.9)',
        }}
      >
        <div className="gold text-[11px] tracking-[0.42em] uppercase">
          The Orion Arm
        </div>
        <div className="text-white/50 text-[10px] tracking-[0.25em] mt-1">
          A minor spur of the galaxy — home to our Sun
        </div>
      </div>
      <div
        className="absolute top-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-700"
        style={{
          opacity: galaxyProgress > 0.7 && galaxyProgress < 1.35 ? 1 : 0,
          textShadow: '0 1px 14px rgba(0,0,0,0.9)',
        }}
      >
        <div className="gold text-[11px] tracking-[0.42em] uppercase">
          The Milky Way
        </div>
        <div className="text-white/50 text-[10px] tracking-[0.25em] mt-1">
          A barred spiral · ~100,000 light-years across
        </div>
      </div>
      <div
        className="absolute top-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-700"
        style={{
          opacity: galaxyProgress > 1.2 ? 1 : 0,
          textShadow: '0 1px 14px rgba(0,0,0,0.9)',
        }}
      >
        <div className="gold text-[11px] tracking-[0.42em] uppercase">
          The Local Group
        </div>
        <div className="text-white/50 text-[10px] tracking-[0.25em] mt-1">
          Our galaxy, Andromeda &amp; Triangulum — ~2.5M light-years apart
        </div>
      </div>

      {/* scroll-back hint while zoomed out */}
      <div
        className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-white/45 text-[10px] tracking-[0.3em] uppercase transition-opacity duration-500"
        style={{ opacity: galaxyProgress > 0.3 ? 1 : 0 }}
      >
        Scroll up to return
      </div>

      {/* editorial masthead — tucked top-left so it never blocks the orrery */}
      <div
        className={`absolute top-7 left-7 md:top-10 md:left-12 z-30 max-w-[min(78vw,340px)] pointer-events-none transition-opacity duration-500 ${
          drop != null || frontMode || focused != null || sceneIdx != null || Math.abs(galaxyProgress) > 0.25
            ? 'opacity-0'
            : 'opacity-100'
        }`}
      >
        <div
          className="lux-anim lux-fade gold text-[10px] tracking-[0.42em] uppercase"
          style={{ animationDelay: '0.15s' }}
        >
          The Solar Atlas · MMXXVI
        </div>
        <h1 className="text-white leading-[0.92] mt-3">
          <span
            className="lux-anim lux-reveal block font-luxe italic font-medium text-4xl sm:text-5xl md:text-6xl"
            style={{ letterSpacing: '-0.01em', animationDelay: '0.3s' }}
          >
            Eight worlds,
          </span>
          <span
            className="lux-anim lux-reveal block font-luxe font-normal text-xl sm:text-2xl md:text-3xl text-white/70 mt-1"
            style={{ letterSpacing: '0.22em', animationDelay: '0.45s' }}
          >
            one long orbit
          </span>
        </h1>
        <div
          className="lux-hairline hairline w-28 mt-4"
          style={{ animationDelay: '0.7s' }}
        />
        <p
          className="lux-anim lux-fade mt-4 max-w-[260px] text-[11px] sm:text-xs text-white/50 leading-relaxed tracking-wide"
          style={{ animationDelay: '0.85s' }}
        >
          Drag to orbit · click a world to visit · scroll down to leave the
          system · scroll up for the beginning.
        </p>
      </div>

      {/* cinematic-view hint */}
      <div
        className={`absolute bottom-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center transition-opacity duration-500 ${
          frontMode ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="gold text-[10px] tracking-[0.35em] uppercase">
          Solar Procession
        </div>
        <div className="text-white/55 text-xs tracking-wide mt-1">
          Steer with your cursor · click the sun to return
        </div>
      </div>


      {/* corner metadata */}
      <div
        className={`absolute inset-0 z-30 pointer-events-none transition-opacity duration-700 ${
          drop != null || frontMode || focused != null || sceneIdx != null || Math.abs(galaxyProgress) > 0.25
            ? 'opacity-0'
            : 'opacity-100'
        }`}
      >
        <div
          className="lux-anim lux-fade absolute top-6 right-6 text-right hidden sm:block"
          style={{ animationDelay: '1.1s' }}
        >
          <div className="gold text-[10px] tracking-[0.3em] uppercase">
            Sol System
          </div>
          <div className="text-white/40 text-[10px] tracking-[0.2em] tabular-nums mt-1">
            RA 12h 04m · DEC −00°
          </div>
        </div>
        <div
          className="lux-anim lux-fade absolute bottom-6 left-6 hidden sm:block"
          style={{ animationDelay: '1.2s' }}
        >
          <div className="text-white/40 text-[10px] tracking-[0.25em] uppercase">
            Crafted in WebGL — one long orbit
          </div>
        </div>
      </div>

      {/* drop-and-bounce → immersive planet scene */}
      {drop && (
        <DropTransition
          index={drop.index}
          startX={drop.x}
          startY={drop.y}
          startR={drop.r}
          onDone={() => {
            setSceneIdx(drop.index)
            setDrop(null)
          }}
        />
      )}

      {/* the immersive close-up scene (atlas pauses underneath) */}
      {sceneIdx != null && (
        <PlanetScene
          index={sceneIdx}
          onEntered={() => {
            controlsRef.current.paused = true
          }}
          onExitStart={() => {
            controlsRef.current.paused = false
          }}
          onExited={() => setSceneIdx(null)}
          onDossier={() =>
            navigate('/world/' + PLANETS[sceneIdx].name.toLowerCase())
          }
        />
      )}

      {/* overlays */}
      <div className="grain" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <Cursor active={hovered != null} />
    </section>
  )
}
