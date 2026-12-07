/** Abstract preview of a theme palette (decorative). */
export function ThemeSwatch({ colors }: { colors: string[] }) {
  const [bg, ink, accent, soft] = colors;
  return (
    <div className="aspect-[16/10] p-5" style={{ background: bg }} aria-hidden>
      <div className="flex h-full flex-col gap-3 rounded-lg p-3 shadow-sm" style={{ background: soft }}>
        <div className="flex items-center justify-between">
          <div className="h-2.5 w-16 rounded-full" style={{ background: ink }} />
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-2 w-6 rounded-full opacity-40" style={{ background: ink }} />
            ))}
          </div>
        </div>
        <div className="flex flex-1 items-end rounded-md p-3" style={{ background: accent }}>
          <div className="h-2.5 w-24 rounded-full bg-white/80" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-[3/4] rounded" style={{ background: bg }} />
          ))}
        </div>
      </div>
    </div>
  );
}
