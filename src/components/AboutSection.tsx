import { Mail, Plus } from 'lucide-react'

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
        fill="#321C04"
      />
    </svg>
  )
}

export function AboutSection() {
  return (
    <section className="relative z-10 rounded-t-[25px] bg-[#F6E4CF] px-6 py-20 md:py-32">
      <div className="mx-auto flex max-w-3xl flex-col items-center">
        <p className="max-w-lg text-center text-base leading-relaxed text-[#321C04] md:text-lg">
          We craft tools that move with your rhythm, not over it. Designed for ease, presence, and flow.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            className="inline-flex items-center gap-3 rounded-full bg-[#321C04] py-1.5 pr-6 pl-1.5 text-[#FFF9F2] transition-colors hover:bg-[#1F1003]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white">
              <Mail size={16} className="text-[#321C04]" />
            </span>
            <span className="text-xs font-medium tracking-wide uppercase">Say hello</span>
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-3 rounded-full bg-[#D9C4AA] py-1.5 pr-6 pl-1.5 text-[#321C04] transition-colors hover:bg-[#CEBA9E]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white">
              <Plus size={16} />
            </span>
            <span className="text-xs font-medium tracking-wide uppercase">Stay informed</span>
          </button>
        </div>
      </div>

      <div className="mx-auto my-16 flex w-full max-w-6xl items-center gap-[2px]" aria-hidden="true">
        <span className="h-2 w-2 rounded-full bg-[#D9C4AA]" />
        <span className="h-[2px] flex-1 bg-[#D9C4AA]" />
        <span className="h-2 w-2 rounded-full bg-[#D9C4AA]" />
      </div>

      <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-start md:gap-16">
        <div className="flex shrink-0 items-center gap-3">
          <Logo />
          <p className="text-xs font-semibold tracking-widest text-[#321C04] uppercase">
            Calm /
            <br />
            Amplified
          </p>
        </div>
        <p className="text-2xl leading-[1.3] font-normal text-[#321C04] sm:text-3xl md:text-4xl lg:text-[42px]">
          We make AI tools and assistants. But, most importantly, we help you remember what gentle
          productivity looks like when software moves with you, not over you. We create systems that carry
          the cognitive weight, so you can attend to what truly counts.
        </p>
      </div>
    </section>
  )
}
