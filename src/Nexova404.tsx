import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Menu,
  X,
  Facebook,
  Twitter,
  Dribbble,
  Youtube,
  Linkedin,
  Instagram,
} from 'lucide-react'

const VIDEO_SRC =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260613_180732_a54afbf6-b30d-470e-861f-669871f09f67.mp4'

const NAV_LINKS = ['Domain', 'Servers', 'Cloud', 'Managed', 'Email', 'Privacy']

const FOOTER_COLUMNS = [
  {
    title: 'SERVERS',
    links: ['Web Servers', 'VPS Servers', 'Cloud Servers', 'Managed Instances', 'Bare Metal'],
  },
  {
    title: 'DOMAINS',
    links: ['Find Domain', 'Move Domains', 'DNS Manager', 'Domain Costs'],
  },
  {
    title: 'HELP US',
    links: ['Open a Ticket', 'FAQs', 'Docs', 'Tutorials', 'Forum'],
  },
  {
    title: 'ABOUT',
    links: ['Our Story', 'Leadership Team', 'Press Room', 'We Hire', 'Alliance', 'Blog'],
  },
]

const SOCIALS = [
  { icon: Facebook, label: 'Facebook' },
  { icon: Twitter, label: 'Twitter' },
  { icon: Dribbble, label: 'Dribbble' },
  { icon: Youtube, label: 'YouTube' },
  { icon: Linkedin, label: 'LinkedIn' },
  { icon: Instagram, label: 'Instagram' },
]

function Logo() {
  return (
    <a href="/" className="flex items-center gap-2.5">
      <svg viewBox="0 0 480 480" className="w-8 h-8" fill="#ffffff" aria-hidden="true">
        <path d="M480 240a240 240 0 0 0-240 240 240 240 0 0 0 240-240Z" />
        <path d="M240 0A240 240 0 0 0 0 240 240 240 0 0 0 240 0Z" />
        <path d="M480 240A240 240 0 0 0 240 0a240 240 0 0 0 240 240Z" />
        <path d="M240 480A240 240 0 0 0 0 240a240 240 0 0 0 240 240Z" />
      </svg>
      <span className="text-white text-xl font-bold tracking-wider">NEXOVA</span>
    </a>
  )
}

function LoginButton({ className = '' }: { className?: string }) {
  return (
    <button
      className={`bg-gradient-to-r from-emerald-400 to-cyan-500 text-white text-sm font-semibold px-6 py-2.5 rounded-full flex items-center gap-2 ${className}`}
    >
      LOG IN
      <ArrowRight className="w-4 h-4" />
    </button>
  )
}

export default function Nexova404() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [menuVisible, setMenuVisible] = useState(false)
  const closeTimer = useRef<number>(0)

  useEffect(() => {
    if (!mobileMenuOpen) return
    const id = requestAnimationFrame(() => setMenuVisible(true))
    return () => cancelAnimationFrame(id)
  }, [mobileMenuOpen])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const closeMenu = () => {
    setMenuVisible(false)
    closeTimer.current = window.setTimeout(() => setMobileMenuOpen(false), 500)
  }
  const toggleMenu = () => {
    if (mobileMenuOpen) closeMenu()
    else {
      window.clearTimeout(closeTimer.current)
      setMobileMenuOpen(true)
    }
  }

  return (
    <div
      className="relative min-h-screen flex flex-col"
      style={{ fontFamily: '"Helvetica Now Var", Helvetica, Arial, sans-serif' }}
    >
      <video
        className="absolute inset-0 w-full h-full object-cover"
        src={VIDEO_SRC}
        autoPlay
        muted
        loop
        playsInline
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* ------------------------------- navigation ------------------------------ */}
        <nav className="flex items-center justify-between px-6 md:px-12 lg:px-16 py-5">
          <Logo />

          <div className="hidden lg:flex items-center gap-8">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href="#"
                className="text-white/80 hover:text-white text-sm tracking-wide transition-colors duration-200"
              >
                {link}
              </a>
            ))}
          </div>

          <LoginButton className="hidden lg:flex" />

          <button
            className="lg:hidden relative z-[60] w-6 h-6 text-white"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={toggleMenu}
          >
            <Menu
              className={`absolute inset-0 w-6 h-6 transition-all duration-300 ${
                menuVisible ? 'opacity-0 -rotate-90 scale-75' : 'opacity-100 rotate-0 scale-100'
              }`}
            />
            <X
              className={`absolute inset-0 w-6 h-6 transition-all duration-300 ${
                menuVisible ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 rotate-90 scale-75'
              }`}
            />
          </button>
        </nav>

        {/* ------------------------------- mobile menu ----------------------------- */}
        {mobileMenuOpen && (
          <>
            <div
              className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-md transition-opacity duration-[400ms] ${
                menuVisible ? 'opacity-100' : 'opacity-0'
              }`}
              onClick={closeMenu}
            />
            <div className="absolute left-0 right-0 top-[68px] z-50">
              <div className="absolute inset-0 backdrop-blur-xl rounded-b-2xl" />
              <div className="relative z-10 flex flex-col items-center gap-6 py-10">
                {NAV_LINKS.map((link, i) => (
                  <a
                    key={link}
                    href="#"
                    onClick={closeMenu}
                    className={`text-lg sm:text-xl font-light tracking-[0.08em] text-white/80 hover:text-white transition-[opacity,transform] duration-[400ms] ease-out ${
                      menuVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                    }`}
                    style={{ transitionDelay: menuVisible ? `${350 + i * 50}ms` : '0ms' }}
                  >
                    {link}
                  </a>
                ))}
                <div
                  className={`transition-[opacity,transform] duration-[400ms] ease-out ${
                    menuVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                  }`}
                  style={{
                    transitionDelay: menuVisible ? `${350 + NAV_LINKS.length * 50}ms` : '0ms',
                  }}
                >
                  <LoginButton />
                </div>
              </div>
            </div>
          </>
        )}

        {/* ------------------------------- hero / 404 ------------------------------ */}
        <main className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-6 py-12 sm:py-16 md:py-0">
          <h1 className="text-white/80 text-lg xs:text-2xl sm:text-3xl md:text-5xl font-light leading-snug tracking-tight mb-1 sm:mb-2">
            This page seems to have
          </h1>
          <h1 className="text-white/80 text-lg xs:text-2xl sm:text-3xl md:text-5xl font-light leading-snug tracking-tight mb-8 sm:mb-12">
            slipped beyond our reach :/
          </h1>

          <div className="relative mb-8 sm:mb-12 w-full flex justify-center overflow-visible">
            <span className="four-oh-four text-[80px] xs:text-[100px] sm:text-[140px] md:text-[200px] lg:text-[260px] font-black text-white leading-none tracking-tighter select-none">
              404
            </span>
          </div>

          <a
            href="/"
            className="liquid-glass text-white text-[10px] xs:text-xs sm:text-sm tracking-[0.15em] sm:tracking-[0.2em] font-medium px-6 sm:px-8 py-3 sm:py-3.5 rounded-full uppercase"
          >
            Return to Main Page
          </a>
        </main>

        {/* --------------------------------- footer -------------------------------- */}
        <footer className="relative z-10 px-4 sm:px-6 md:px-12 lg:px-16 pb-8 sm:pb-10 pt-10 sm:pt-16">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6 sm:gap-8 lg:gap-6">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h3 className="text-white text-[10px] sm:text-xs font-bold tracking-[0.15em] mb-3 sm:mb-4">
                  {column.title}
                </h3>
                <ul className="space-y-2 sm:space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link}>
                      <a
                        href="#"
                        className="text-white/50 hover:text-white/80 text-[10px] sm:text-xs transition-colors duration-200"
                      >
                        {link}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="col-span-2 lg:col-span-2">
              <h3 className="text-white text-[10px] sm:text-xs font-bold tracking-[0.15em] mb-3 sm:mb-4">
                JOIN FOR EXCLUSIVE DEALS
              </h3>
              <form
                className="flex max-w-sm"
                onSubmit={(e) => e.preventDefault()}
              >
                <input
                  type="email"
                  placeholder="Type your email to sign up"
                  className="min-w-0 flex-1 bg-white text-gray-900 text-[10px] sm:text-xs px-3 sm:px-4 py-2.5 rounded-l-md placeholder:text-gray-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="bg-gradient-to-r from-emerald-400 to-cyan-500 text-white text-[10px] sm:text-xs font-bold tracking-wider px-4 sm:px-5 py-2.5 rounded-r-md"
                >
                  SEND IT
                </button>
              </form>

              <h3 className="text-white text-[10px] sm:text-xs font-bold tracking-[0.15em] mt-5 sm:mt-6 mb-3">
                CONNECT
              </h3>
              <div className="flex items-center gap-3">
                {SOCIALS.map(({ icon: Icon, label }) => (
                  <a
                    key={label}
                    href="#"
                    aria-label={label}
                    className="text-white/50 hover:text-white transition-colors duration-200"
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
