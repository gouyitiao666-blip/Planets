import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMapEvents,
} from 'react-leaflet'
import type { LatLng } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PLANETS, ROMAN } from './Planets'
import Scene3D, { type SceneControls } from './Scene3D'
import Cursor from './Cursor'

/* ------------------------------ Leaflet map ------------------------------ */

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
      pathOptions={{ color: '#c9a24b', fillColor: '#c9a24b', fillOpacity: 0.5 }}
    >
      <Popup>
        {pos.lat.toFixed(3)}°, {pos.lng.toFixed(3)}°
      </Popup>
    </CircleMarker>
  )
}

function MapOverlay({
  target,
  onClose,
}: {
  target: { lat: number; lng: number } | null
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-8">
      <div
        className="absolute inset-0 bg-black/85 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative w-[min(94vw,980px)] h-[min(74vh,620px)] rounded-3xl overflow-hidden ring-1 ring-white/20 shadow-2xl"
        style={{ animation: 'mapIn 0.5s cubic-bezier(0.16,1,0.3,1)' }}
      >
        <MapContainer
          center={target ? [target.lat, target.lng] : [20, 10]}
          zoom={target ? 5 : 2}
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
          <MapClicks initial={target} />
        </MapContainer>
        <div className="absolute top-0 left-0 right-0 z-[1000] flex items-center justify-between px-4 py-3 bg-black/50 backdrop-blur-md">
          <span className="font-luxe italic text-white text-lg">
            Earth — live map
          </span>
          <button
            onClick={onClose}
            aria-label="Close map"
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
  )
}

/* ------------------------------ detail panel ----------------------------- */

function DetailPanel({
  index,
  onClose,
  onOpenMap,
}: {
  index: number
  onClose: () => void
  onOpenMap: () => void
}) {
  const p = PLANETS[index]
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center px-5 pb-10 sm:pb-14">
      {/* ghosted name behind */}
      <span
        className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-luxe italic text-white/[0.05] leading-none select-none"
        style={{ fontSize: '22vw' }}
        aria-hidden="true"
      >
        {p.name}
      </span>

      <div className="liquid-glass-strong pointer-events-auto w-[min(92vw,440px)] rounded-3xl p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div
              className="lux-panel-item gold text-[11px] tracking-[0.35em] uppercase"
              style={{ animationDelay: '0.05s' }}
            >
              {ROMAN[index]} · {p.epithet}
            </div>
            <h2
              className="lux-panel-item font-luxe italic text-4xl sm:text-5xl text-white mt-1"
              style={{ animationDelay: '0.1s' }}
            >
              {p.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-white/60 hover:text-white transition-colors text-2xl leading-none -mt-1"
          >
            ×
          </button>
        </div>

        <div
          className="hairline lux-panel-item mt-4"
          style={{ animationDelay: '0.16s' }}
        />

        <p
          className="lux-panel-item text-sm text-white/75 leading-relaxed mt-4"
          style={{ animationDelay: '0.22s' }}
        >
          {p.blurb}
        </p>

        <div
          className="lux-panel-item mt-5 grid grid-cols-3 gap-3"
          style={{ animationDelay: '0.28s' }}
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
          <>
            <p
              className="lux-panel-item text-xs text-white/55 mt-5"
              style={{ animationDelay: '0.34s' }}
            >
              Drag the globe to spin it, or tap a place to fly straight there.
            </p>
            <button
              onClick={onOpenMap}
              className="lux-panel-item mt-3 w-full bg-white/12 hover:bg-white/20 text-white text-sm font-medium px-5 py-2.5 rounded-full transition-colors"
              style={{ animationDelay: '0.4s' }}
            >
              Open the live map →
            </button>
          </>
        )}
      </div>
    </div>
  )
}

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
  })
  const labelRefs = useRef<(HTMLDivElement | null)[]>([])

  const [hovered, setHovered] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [mapTarget, setMapTarget] = useState<{ lat: number; lng: number } | null>(
    null,
  )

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

  useEffect(() => {
    controlsRef.current.selected = selected
  }, [selected])

  const closeDetail = useCallback(() => setSelected(null), [])
  const onEarthPick = useCallback((p: { lat: number; lng: number }) => {
    setMapTarget(p)
    setMapOpen(true)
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
          onHoverChange={setHovered}
          onSelect={setSelected}
          onEarthPick={onEarthPick}
          onReady={() => {}}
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

      {/* editorial masthead — tucked top-left so it never blocks the orrery */}
      <div
        className={`absolute top-7 left-7 md:top-10 md:left-12 z-30 max-w-[min(78vw,340px)] pointer-events-none transition-opacity duration-500 ${
          selected != null ? 'opacity-0' : 'opacity-100'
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
          Drag to orbit the view · scroll to draw near · choose a world to
          begin.
        </p>
      </div>

      {/* corner metadata */}
      <div
        className={`absolute inset-0 z-30 pointer-events-none transition-opacity duration-700 ${
          selected != null ? 'opacity-0' : 'opacity-100'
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

      {/* detail panel */}
      {selected != null && (
        <DetailPanel
          index={selected}
          onClose={closeDetail}
          onOpenMap={() => {
            setMapTarget(null)
            setMapOpen(true)
          }}
        />
      )}

      {/* Earth live map */}
      {mapOpen && (
        <MapOverlay target={mapTarget} onClose={() => setMapOpen(false)} />
      )}

      {/* overlays */}
      <div className="grain" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <Cursor active={hovered != null} />
    </section>
  )
}
