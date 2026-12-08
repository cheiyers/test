const LOGOS = [
  "https://polo-pecan-73837341.figma.site/_assets/v11/1e7b0e6fcc016cd28aec5c68990118b8c54c35a5.svg",
  "https://polo-pecan-73837341.figma.site/_assets/v11/3eac03c183db2ae080d910159211c14843398b61.svg",
  "https://polo-pecan-73837341.figma.site/_assets/v11/17705a4c0023a0e5a99154dfb10582adbbf4260b.svg",
  "https://polo-pecan-73837341.figma.site/_assets/v11/0e5f442b09dc5c248e3e60d40a65505fb1887228.svg",
  "https://polo-pecan-73837341.figma.site/_assets/v11/63f99030ceb459e3c9ab9e429cfa2353491d3816.svg",
];

export function LogoTicker() {
  const strip = Array.from({ length: 4 }, () => LOGOS).flat();

  return (
    <section className="logo-ticker anim-fade-up-delayed" aria-label="Partners">
      <div className="ticker-track">
        <div className="ticker-row">
          {strip.map((src, i) => (
            <img key={`a-${i}`} src={src} alt="" width={137} height={40} />
          ))}
        </div>
        <div className="ticker-row" aria-hidden="true">
          {strip.map((src, i) => (
            <img key={`b-${i}`} src={src} alt="" width={137} height={40} />
          ))}
        </div>
      </div>
    </section>
  );
}
