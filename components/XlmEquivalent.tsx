"use client";

import { useEffect, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { loadOraclePrices } from "@/lib/oracle-client";
import { usdToXlm, type OraclePrices } from "@/lib/stellar/reflector-math";

/** "≈ 2,140 XLM" for a USDC amount, with a discreet badge that links to the Reflector contract. Renders nothing without a price. */
export function XlmEquivalent({ usdc, className }: { usdc: string; className?: string }) {
  const { t, locale } = useI18n();
  const [prices, setPrices] = useState<OraclePrices | null>(null);

  useEffect(() => {
    let live = true;
    void loadOraclePrices().then((value) => {
      if (live) setPrices(value);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!prices?.available || !(Number(usdc) > 0)) return null;
  const xlm = usdToXlm(Number(usdc), prices.xlmUsd);
  if (xlm === null) return null;
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: xlm >= 100 ? 0 : 2 }).format(xlm);
  return (
    <span className={`xlm${className ? ` ${className}` : ""}`}>
      <span className="xlm-amt mono">{fill(t.oracle.approx, { amount })}</span>
      <a
        className="xlm-badge"
        href={prices.cexExplorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={t.oracle.title}
      >
        <i aria-hidden="true" />
        {t.oracle.live}
      </a>
    </span>
  );
}
