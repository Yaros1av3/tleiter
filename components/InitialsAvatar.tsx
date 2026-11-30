/* Аватар с инициалами и цветным кольцом. Цвет стабильный: зависит от имени. */

const RINGS: [string, string, string][] = [
  ["#ffc93c", "#ff9d3c", "#fff4d1"], // жёлтый-оранжевый
  ["#1b2431", "#4a5a78", "#e8ecf3"], // navy
  ["#6fbf8e", "#3f9d6a", "#e3f4ea"], // зелёный
  ["#ff7a6b", "#e5483a", "#ffe9e6"], // коралловый
  ["#6fa8dc", "#3f7fc0", "#e4f0fb"], // голубой
  ["#b58be0", "#8b5cc0", "#f0e8fa"], // сиреневый
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export default function Avatar({
  first,
  last,
  src,
  size = 48,
  className = "",
}: {
  first?: string | null;
  last?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const f = (first ?? "").trim();
  const l = (last ?? "").trim();
  const [c1, c2, bg] = RINGS[hash(`${f} ${l}`) % RINGS.length];
  const initials = `${f.charAt(0)}${l.charAt(0)}`.toUpperCase() || "?";
  const ring = Math.max(2, Math.round(size / 18));

  return (
    <span
      className={`avatar-ring inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: size, height: size, padding: ring, background: `linear-gradient(135deg, ${c1}, ${c2})` }}
    >
      <span
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-white font-extrabold"
        style={{ background: bg, color: c2 === "#4a5a78" ? "#1b2431" : c2, fontSize: size * 0.34 }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          initials
        )}
      </span>
    </span>
  );
}