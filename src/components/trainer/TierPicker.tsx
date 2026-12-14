import { TIERS, type TierId } from "@/lib/chess/tiers";

export function TierPicker({ value, onChange }: { value: TierId; onChange: (id: TierId) => void }) {
  return (
    <div role="radiogroup" aria-label="Your level" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {TIERS.map((tier) => {
        const active = tier.id === value;
        return (
          <button
            key={tier.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(tier.id)}
            className={`min-w-0 rounded-xl border px-4 py-3 text-left transition-all duration-200 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${
              active
                ? "border-transparent bg-brand text-primary-foreground shadow-glow"
                : "border-border bg-card hover:-translate-y-0.5 hover:border-sky hover:shadow-card"
            }`}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-bold">{tier.name}</span>
              <span className={`shrink-0 font-mono text-[11px] ${active ? "opacity-90" : "text-muted-foreground"}`}>
                {tier.range}
              </span>
            </span>
            <span className={`mt-0.5 block truncate text-xs ${active ? "opacity-90" : "text-muted-foreground"}`}>
              {tier.coaching}
            </span>
          </button>
        );
      })}
    </div>
  );
}
