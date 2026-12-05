import { tierLabel, useUiLanguage } from '@/i18n';
import type { Tier } from '@/scoring/league';

export function TierBadge({ tier }: { tier: Tier }) {
  const lang = useUiLanguage();
  return (
    <span
      style={{
        backgroundColor: `var(--tier-${tier}-bg)`,
        color: `var(--tier-${tier}-fg)`,
        borderColor: `var(--tier-${tier}-border)`,
      }}
      className="rounded-full border px-3 py-0.5 text-xs font-bold uppercase tracking-wide"
    >
      {tierLabel(tier, lang)}
    </span>
  );
}
