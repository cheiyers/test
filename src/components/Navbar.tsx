import { useEffect, useRef, useState } from 'react'

const links = [{ label: '制作台', href: '#desk' }]

const lineEase = { transitionTimingFunction: 'cubic-bezier(0.77, 0, 0.175, 1)' }

export function Navbar() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointer)
    }
  }, [open])

  return (
    <nav ref={rootRef} className="absolute top-6 left-1/2 z-50 -translate-x-1/2">
      <div className="flex items-center gap-4 rounded-full bg-white px-5 py-2.5 shadow-lg">
        <span
          className="text-[26px] leading-none text-black"
          style={{ fontFamily: "'Instrument Serif', serif", fontStyle: 'italic', letterSpacing: '0.12em' }}
        >
          BUILDER
        </span>
        <button
          type="button"
          className="relative h-4 w-5"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span
            className={`absolute left-0 h-[2px] w-5 origin-center bg-black transition-transform duration-300 ${
              open ? 'top-1/2 -translate-y-1/2 rotate-45' : 'top-0'
            }`}
            style={lineEase}
          />
          <span
            className={`absolute left-0 h-[2px] w-5 origin-center bg-black transition-transform duration-300 ${
              open ? 'top-1/2 -translate-y-1/2 -rotate-45' : 'bottom-0'
            }`}
            style={lineEase}
          />
        </button>
      </div>

      <div
        className={`absolute top-full left-1/2 mt-3 w-44 -translate-x-1/2 rounded-2xl bg-white p-2 shadow-lg transition duration-200 ease-out ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 animate-fade-in-down opacity-100'
            : 'pointer-events-none -translate-y-2 scale-95 opacity-0'
        }`}
      >
        {links.map((link) => (
          <a
            key={link.label}
            href={link.href}
            className="block rounded-xl px-4 py-2.5 text-sm font-medium text-black hover:bg-black/5"
            onClick={() => setOpen(false)}
          >
            {link.label}
          </a>
        ))}
      </div>
    </nav>
  )
}
