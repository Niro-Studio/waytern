"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { DISPLAY_CURRENCIES, convertUsdc, feedFor, formatDisplay, isDisplayCurrency, minutesSince, type DisplayCurrency } from "@/lib/currency";
import { loadOraclePrices } from "@/lib/oracle-client";
import type { OraclePrices } from "@/lib/stellar/reflector-math";

const STORAGE_KEY = "wt-display-currency";

type Ctx = { currency: DisplayCurrency; setCurrency: (value: DisplayCurrency) => void; prices: OraclePrices | null };
const CurrencyCtx = createContext<Ctx>({ currency: "USDC", setCurrency: () => {}, prices: null });

/** Display-only currency choice for a campaign page. Payments stay in USDC. */
export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<DisplayCurrency>("USDC");
  const [prices, setPrices] = useState<OraclePrices | null>(null);

  useEffect(() => {
    let live = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isDisplayCurrency(saved)) setCurrencyState(saved);
    } catch {
      // Storage can be blocked; the default stays.
    }
    void loadOraclePrices().then((value) => {
      if (live) setPrices(value);
    });
    return () => {
      live = false;
    };
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      currency,
      prices,
      setCurrency: (next) => {
        setCurrencyState(next);
        try {
          window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // Ignore storage errors.
        }
      },
    }),
    [currency, prices],
  );
  return <CurrencyCtx.Provider value={value}>{children}</CurrencyCtx.Provider>;
}

export function useCurrency(): Ctx {
  return useContext(CurrencyCtx);
}

/**
 * A USDC price shown in the chosen display currency. Falls back to USDC when the oracle has no rate,
 * so a price is never blank. With `compact` only the converted figure shows; otherwise the USDC amount stays beside it.
 */
export function Price({ usdc, compact }: { usdc: string; compact?: boolean }) {
  const { locale } = useI18n();
  const { currency, prices } = useCurrency();
  const clean = usdc.replace(/\.00$/, "");
  const converted = currency === "USDC" ? null : convertUsdc(Number(usdc), currency, prices);
  if (converted === null) return <>${clean}{compact ? "" : " USDC"}</>;
  return (
    <>
      <span className="px">{formatDisplay(converted, currency, locale)}</span>
      {compact ? null : <span className="px-usdc"> (${clean} USDC)</span>}
    </>
  );
}

/** Currency select plus a freshness badge, a stale or volatile warning and the link to the active Reflector contract. */
export function CurrencySwitcher() {
  const { t } = useI18n();
  const o = t.oracle;
  const { currency, setCurrency, prices } = useCurrency();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const feed = feedFor(currency, prices);
  // The API response can come from the 5 minute CDN cache, so staleness is recomputed in the browser.
  const isFeedStale = Boolean(feed && (feed.stale || (feed.timestamp != null && (now ?? Date.now()) / 1000 - feed.timestamp > 900)));
  const fiat = currency !== "USDC" && currency !== "XLM";
  const contractUrl = prices ? (fiat ? prices.fxExplorerUrl : prices.cexExplorerUrl) : null;
  let updated: string | null = null;
  if (feed && now !== null) {
    const minutes = minutesSince(feed.timestamp, now);
    updated = minutes < 1 ? o.updatedNow : minutes < 60 ? fill(o.updatedMinutes, { n: minutes }) : fill(o.updatedHours, { n: Math.floor(minutes / 60) });
  }

  return (
    <div className="cur" role="group" aria-label={o.currencyLabel}>
      <label className="cur-pick">
        <span className="cur-label">{o.currencyLabel}</span>
        <select className="fx-select" value={currency} onChange={(event) => setCurrency(event.target.value as DisplayCurrency)}>
          {DISPLAY_CURRENCIES.map((code) => (
            <option key={code} value={code}>{code}</option>
          ))}
        </select>
      </label>
      {prices?.available && feed && updated ? (
        <div className="cur-meta">
          <span className="cur-live">
            <i aria-hidden="true" />
            {updated}
          </span>
          {isFeedStale ? <span className="cur-warn" role="status">{o.stale}</span> : null}
          {feed.volatile ? <span className="cur-warn" role="status">{o.volatile}</span> : null}
          {contractUrl ? <a className="cur-link" href={contractUrl} target="_blank" rel="noopener noreferrer">{o.contractLink}</a> : null}
        </div>
      ) : null}
      {currency !== "USDC" ? <p className="fine cur-note">{o.settleNote}</p> : null}
    </div>
  );
}
