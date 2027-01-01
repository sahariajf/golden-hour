import { Banknote, Landmark, UserRound } from "lucide-react";

const stops = [
  { x: 60, y: 200, name: "Victim", icon: UserRound },
  { x: 190, y: 90, name: "Bank", icon: Landmark },
  { x: 320, y: 200, name: "Bank", icon: Landmark },
  { x: 450, y: 90, name: "Cash", icon: Banknote },
];

/** The idea of the product: a gold coin moves from bank to bank, and a freeze stops it before the cash. */
export function ChasePicture() {
  return (
    <svg
      viewBox="0 0 510 260"
      className="mx-auto w-full max-w-64 sm:max-w-sm lg:max-w-md"
      role="img"
      aria-label="Stolen money moves from the victim through two banks, and a freeze stops it before it becomes cash."
    >
      <path
        d={`M${stops.map((s) => `${s.x} ${s.y}`).join("L")}`}
        fill="none" stroke="white" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="6 8"
      />
      {stops.map(({ x, y, name, icon: Icon }) => (
        <g key={x}>
          <circle cx={x} cy={y} r="30" fill="var(--color-dusk-raised)" stroke="white" strokeOpacity="0.4" strokeWidth="2" />
          <Icon x={x - 13} y={y - 13} size={26} color="white" aria-hidden />
          <text x={x} y={y + 54} textAnchor="middle" fill="white" fontSize="17" fontWeight="500">{name}</text>
        </g>
      ))}
      <circle className="travel" r="13" fill="var(--color-gold)" />
      {/* The bar stands across the last line. The inner group moves, so the turn stays. */}
      <g transform="translate(401 131) rotate(-40)">
        <g className="snap">
          <rect x="-5" y="-34" width="10" height="68" rx="5" fill="var(--color-frozen-line)" />
        </g>
      </g>
      <text className="snap" x="372" y="72" textAnchor="middle" fill="var(--color-frozen-soft)" fontSize="17" fontWeight="600">Frozen</text>
    </svg>
  );
}
