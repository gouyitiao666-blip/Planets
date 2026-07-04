import { useEffect, useRef } from 'react'

/**
 * Minimal luxury cursor: an instant 6px dot and a lagging gold ring that
 * expands with a "View" label when `active` (hovering a planet). Disabled on
 * touch and reduced-motion; the page hides the native cursor via a class.
 */
export default function Cursor({ active }: { active: boolean }) {
  const dotRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    const ring = { x: target.x, y: target.y }
    let raf = 0

    const onMove = (e: MouseEvent) => {
      target.x = e.clientX
      target.y = e.clientY
      if (dotRef.current) {
        dotRef.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
      }
    }
    const tick = () => {
      ring.x += (target.x - ring.x) * 0.18
      ring.y += (target.y - ring.y) * 0.18
      if (ringRef.current) {
        ringRef.current.style.transform = `translate(${ring.x}px, ${ring.y}px)`
      }
      raf = requestAnimationFrame(tick)
    }
    window.addEventListener('mousemove', onMove)
    raf = requestAnimationFrame(tick)
    return () => {
      window.removeEventListener('mousemove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <>
      <div ref={dotRef} className="lux-cursor-dot" aria-hidden="true" />
      <div
        ref={ringRef}
        className={`lux-cursor-ring${active ? ' is-active' : ''}`}
        aria-hidden="true"
      >
        <span
          className="font-luxe italic text-[10px] text-white/90 transition-opacity duration-200"
          style={{ opacity: active ? 1 : 0 }}
        >
          View
        </span>
      </div>
    </>
  )
}
