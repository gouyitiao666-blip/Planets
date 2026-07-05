import { useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMapEvents,
} from 'react-leaflet'
import type { LatLng } from 'leaflet'
import 'leaflet/dist/leaflet.css'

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

export default function MapOverlay({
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
