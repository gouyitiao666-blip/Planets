import {
  Sparkles,
  Download,
  Wand2,
  BookOpen,
  ArrowRight,
  Twitter,
  Linkedin,
  Instagram,
  Menu,
} from 'lucide-react'
import heroFlowers from '@/assets/hero-flowers.png'

const VIDEO_SRC =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260315_073750_51473149-4350-4920-ae24-c8214286f323.mp4'

const PILLS = ['Artistic Gallery', 'AI Generation', '3D Structures']

const SOCIALS = [
  { icon: Twitter, label: 'Twitter' },
  { icon: Linkedin, label: 'LinkedIn' },
  { icon: Instagram, label: 'Instagram' },
]

export default function Bloom() {
  return (
    <div className="relative min-h-screen overflow-hidden font-display text-white">
      <video
        className="absolute inset-0 z-0 w-full h-full object-cover"
        src={VIDEO_SRC}
        autoPlay
        loop
        muted
        playsInline
      />

      <div className="relative z-10 flex min-h-screen">
        {/* ------------------------------ left panel ------------------------------ */}
        <div className="relative w-full lg:w-[52%] flex flex-col">
          <div className="liquid-glass-strong absolute inset-4 lg:inset-6 rounded-3xl" />

          <div className="relative flex flex-col flex-1 p-10 lg:p-14">
            {/* nav */}
            <nav className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/logo.png" alt="Bloom logo" width={32} height={32} />
                <span className="text-2xl font-semibold tracking-tighter text-white">
                  bloom
                </span>
              </div>
              <button className="liquid-glass rounded-full px-5 py-2.5 flex items-center gap-2 text-sm text-white hover:scale-105 transition-transform">
                <Menu size={16} />
                Menu
              </button>
            </nav>

            {/* hero */}
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-8">
              <img src="/logo.png" alt="" width={80} height={80} />
              <h1 className="font-medium text-6xl lg:text-7xl tracking-[-0.05em] text-white leading-[1.02]">
                Innovating the
                <br />
                <em className="font-serif italic text-white/80">
                  spirit of bloom
                </em>{' '}
                AI
              </h1>
              <button className="liquid-glass-strong rounded-full pl-7 pr-2.5 py-2.5 flex items-center gap-3 text-sm font-medium text-white hover:scale-105 active:scale-95 transition-transform">
                Explore Now
                <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                  <Download size={13} />
                </span>
              </button>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {PILLS.map((pill) => (
                  <span
                    key={pill}
                    className="liquid-glass rounded-full px-4 py-2 text-xs text-white/80"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </div>

            {/* bottom quote */}
            <div className="flex flex-col items-center text-center gap-3">
              <span className="text-xs tracking-widest uppercase text-white/50">
                Visionary Design
              </span>
              <p className="text-xl lg:text-2xl font-medium text-white">
                We imagined a{' '}
                <em className="font-serif italic text-white/80">realm</em> with
                no <em className="font-serif italic text-white/80">ending</em>.
              </p>
              <div className="flex items-center gap-4">
                <span className="h-px w-10 bg-white/30" />
                <span className="text-xs tracking-widest uppercase text-white/60">
                  Marcus Aurelio
                </span>
                <span className="h-px w-10 bg-white/30" />
              </div>
            </div>
          </div>
        </div>

        {/* ------------------------------ right panel ----------------------------- */}
        <div className="hidden lg:flex w-[48%] flex-col p-6 pl-2">
          {/* top bar */}
          <div className="flex items-center justify-between">
            <div className="liquid-glass rounded-full px-5 py-3 flex items-center gap-4">
              {SOCIALS.map(({ icon: Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="text-white hover:text-white/80 transition-colors"
                >
                  <Icon size={16} />
                </a>
              ))}
              <ArrowRight size={16} className="text-white/60" />
            </div>
            <div className="flex items-center gap-3">
              <button className="liquid-glass rounded-full px-5 py-2.5 text-sm text-white hover:scale-105 transition-transform">
                Account
              </button>
              <button
                aria-label="AI assistant"
                className="liquid-glass rounded-full w-10 h-10 flex items-center justify-center text-white hover:scale-105 transition-transform"
              >
                <Sparkles size={16} />
              </button>
            </div>
          </div>

          {/* community card */}
          <div className="liquid-glass rounded-3xl w-56 ml-auto mt-8 p-5">
            <h3 className="font-medium text-sm text-white">
              Enter our ecosystem
            </h3>
            <p className="mt-2 text-xs text-white/60 leading-relaxed">
              Join a community of designers growing living art with AI.
            </p>
          </div>

          {/* bottom feature section */}
          <div className="liquid-glass mt-auto rounded-[2.5rem] p-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="liquid-glass rounded-3xl p-5">
                <span className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                  <Wand2 size={15} />
                </span>
                <h3 className="mt-4 font-medium text-sm text-white">
                  Processing
                </h3>
                <p className="mt-1 text-xs text-white/60 leading-relaxed">
                  Neural pipelines shape petals, stems, and light in seconds.
                </p>
              </div>
              <div className="liquid-glass rounded-3xl p-5">
                <span className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                  <BookOpen size={15} />
                </span>
                <h3 className="mt-4 font-medium text-sm text-white">
                  Growth Archive
                </h3>
                <p className="mt-1 text-xs text-white/60 leading-relaxed">
                  Every bloom is versioned — replay a design's whole life.
                </p>
              </div>
            </div>
            <div className="liquid-glass rounded-3xl p-4 flex items-center gap-4">
              <img
                src={heroFlowers}
                alt="Sculpted flowers"
                width={96}
                height={64}
                className="w-24 h-16 rounded-2xl object-cover"
              />
              <div>
                <h3 className="font-medium text-sm text-white">
                  Advanced Plant Sculpting
                </h3>
                <p className="mt-1 text-xs text-white/60 leading-relaxed">
                  Mold botanical forms in true 3D space.
                </p>
              </div>
              <button
                aria-label="Open Advanced Plant Sculpting"
                className="ml-auto w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-lg leading-none text-white hover:scale-105 transition-transform"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
