import { useEffect, useState } from 'react'
import { AboutSection } from './components/AboutSection.tsx'
import { FeaturesSection } from './components/FeaturesSection.tsx'
import { Navbar } from './components/Navbar.tsx'
import { ProductionDesk } from './components/ProductionDesk.tsx'

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export default function App() {
  const hash = useHash()
  if (hash === '#desk') return <ProductionDesk />

  return (
    <main>
      <section id="landing" className="relative mb-[-25px] h-screen overflow-hidden">
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src="https://r2.motionsites.dev/motionsites/assets/73dbfd8ef105.mp4"
          autoPlay
          muted
          loop
          playsInline
        />
        <div className="absolute inset-0 bg-black/20" />
        <Navbar />
        <div className="relative z-10 flex h-full flex-col items-center justify-end px-6 pb-12 text-center md:pb-16">
          <h1 className="text-5xl leading-[1.1] font-normal tracking-tight text-white sm:text-7xl md:text-8xl lg:text-[96px]">
            <span className="block">从一个想法</span>
            <span className="block">
              走到
              <em
                className="not-italic"
                style={{ fontFamily: "'Instrument Serif', serif", fontStyle: 'italic' }}
              >
                成片
              </em>
            </span>
          </h1>
          <p className="mt-6 max-w-[420px] text-sm font-medium text-white/80 md:text-base">
            在一个项目里走完选题、文案、分镜、关键帧、镜头、配音和字幕。
          </p>
          <div className="mt-8 flex items-center rounded-xl bg-black/25 py-1 pr-1 pl-6 backdrop-blur-md">
            <p className="hidden text-sm font-medium text-white sm:block">
              每一步确认后再继续，已生成的镜头不会自动重跑。
            </p>
            <p className="text-sm font-medium text-white sm:hidden">一个项目，走到成片。</p>
            <a
              href="#desk"
              className="ml-4 shrink-0 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-white/90"
            >
              开始创作
            </a>
          </div>
        </div>
      </section>
      <AboutSection />
      <FeaturesSection />
    </main>
  )
}
