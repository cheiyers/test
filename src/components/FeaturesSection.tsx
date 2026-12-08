import { useEffect, useRef, useState } from 'react'

const features = [
  {
    title: 'Built for ease, not urgency',
    description:
      'Drift strips away the noise that makes organizing feel draining. Every surface is made to be soft, quiet, and intuitive so you can move forward, not get stuck decoding.',
    video: 'https://r2.motionsites.dev/motionsites/assets/7d15c4a1e6be.mp4',
  },
  {
    title: 'The gentlest way to start',
    description:
      'Beginning your day should feel natural, not daunting. Drift eases you into motion with subtle cues and a quiet view of what deserves your energy right now.',
    video: 'https://r2.motionsites.dev/motionsites/assets/64f44b8d0615.mp4',
  },
  {
    title: 'Deep, undivided focus',
    description:
      'No interruptions, no clutter. Drift holds you in the present task with a stripped-back layout that softens all else until you are truly ready to shift.',
    video: 'https://r2.motionsites.dev/motionsites/assets/4ad0621c3e47.mp4',
  },
]

function Logo() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="40"
      height="40"
      viewBox="0 0 256 256"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 256 256 L 178 256 C 150.386 256 128 233.614 128 206 L 128 256 L 0 256 L 0 192 C 0 156.654 28.654 128 64 128 C 99.346 128 128 156.654 128 192 L 128 128 L 256 128 Z M 78 0 C 105.614 0 128 22.386 128 50 L 128 0 L 256 0 L 256 64 C 256 99.346 227.346 128 192 128 C 156.654 128 128 99.346 128 64 L 128 128 L 0 128 L 0 0 Z"
        fill="rgba(255,255,255,0.8)"
      />
    </svg>
  )
}

export function FeaturesSection() {
  const cardRefs = useRef<Array<HTMLElement | null>>([])
  const [active, setActive] = useState(0)
  const [revealed, setRevealed] = useState<boolean[]>(() => features.map(() => false))

  useEffect(() => {
    const cards = cardRefs.current.filter((card): card is HTMLElement => card !== null)

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (!visible) return
        setActive(Number((visible.target as HTMLElement).dataset.index))
      },
      { threshold: 0.6 },
    )

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const index = Number((entry.target as HTMLElement).dataset.index)
          setRevealed((current) => {
            if (current[index]) return current
            const next = [...current]
            next[index] = true
            return next
          })
          revealObserver.unobserve(entry.target)
        })
      },
      { threshold: 0.15 },
    )

    cards.forEach((card) => {
      activeObserver.observe(card)
      revealObserver.observe(card)
    })

    return () => {
      activeObserver.disconnect()
      revealObserver.disconnect()
    }
  }, [])

  const scrollToCard = (index: number) => {
    cardRefs.current[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <section id="features" className="relative px-5 py-20 md:px-10 md:py-40 lg:px-16 lg:py-48">
      <img
        src="https://r2.motionsites.dev/motionsites/assets/6d946368c80a.webp"
        alt=""
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
      />

      <div className="mx-auto grid gap-16 lg:grid-cols-[400px_1fr] lg:gap-24 xl:grid-cols-[460px_1fr] xl:gap-48">
        <div className="lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:py-32">
          <h2 className="text-2xl leading-[1.2] font-normal text-white sm:text-3xl lg:text-[46px]">
            Software that flows with your mind, not over it
          </h2>

          <div className="mt-8 hidden flex-col gap-2 lg:flex">
            {features.map((feature, index) => (
              <button
                key={feature.title}
                type="button"
                onClick={() => scrollToCard(index)}
                className={`rounded-full px-4 py-2 text-left text-sm font-medium ${
                  active === index ? 'bg-black/20 text-white' : 'bg-black/20 text-white/40'
                }`}
              >
                {feature.title}
              </button>
            ))}
          </div>

          <div className="mt-8 hidden items-center gap-4 rounded-xl bg-black/25 py-1 pr-1 pl-6 backdrop-blur-md lg:flex">
            <p className="text-sm font-medium text-white">
              No noise. No complicated systems. Just your day, gently sorted.
            </p>
            <button
              type="button"
              className="shrink-0 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-white/90"
            >
              Start for free
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-8 overflow-x-clip lg:gap-32 lg:py-[12vh]">
          {features.map((feature, index) => (
            <article
              key={feature.title}
              data-index={index}
              ref={(node) => {
                cardRefs.current[index] = node
              }}
              className={`rounded-3xl bg-black/20 p-6 backdrop-blur-sm transition-all duration-700 ease-out md:p-10 ${
                revealed[index] ? 'translate-x-0 opacity-100' : 'translate-x-16 opacity-0'
              }`}
            >
              <Logo />
              <h3 className="mt-6 text-xl font-medium text-white md:text-2xl">{feature.title}</h3>
              <div className="mt-6 aspect-video overflow-hidden rounded-2xl bg-black/30">
                <video
                  className="h-full w-full object-cover"
                  src={feature.video}
                  autoPlay
                  muted
                  loop
                  playsInline
                />
              </div>
              <p className="mt-6 text-sm leading-relaxed font-medium text-white/60 md:text-base">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
