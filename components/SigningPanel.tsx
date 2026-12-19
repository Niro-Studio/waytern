"use client";

import { fill, useI18n } from "@/components/I18n";
import { SuccessCheck } from "@/components/SuccessCheck";
import { shortAddress } from "@/lib/stellar/addresses";
import type { EscrowAction } from "@/lib/trustless/payloads";

export type SigningState = { action: EscrowAction; phase: "pending" | "confirmed"; hash?: string; explorerUrl?: string } | null;

/**
 * What the wallet is about to be asked, shown before any prompt: the steps, the amount and asset
 * (or that no USDC moves), the network, and where the money goes.
 */
export function SigningSummary({
  steps,
  amount,
  asset,
  network,
  to,
  toLabel,
  escrow,
}: {
  steps: EscrowAction[];
  /** USDC that moves in these steps. Null when the signature moves no money. */
  amount: string | null;
  asset: string;
  network: string;
  to: string | null;
  toLabel: string;
  escrow: string | null;
}) {
  const { t } = useI18n();
  const s = t.sign;
  return (
    <div className="sg-sum" role="group" aria-label={s.review}>
      <h4 className="block-title">{s.review}</h4>
      <dl>
        <dt>{s.action}</dt>
        <dd>{steps.map((step) => s.actions[step]).join(", ")}</dd>
        <dt>{s.amount}</dt>
        <dd className="amount">{amount ? `${amount} ${asset}` : s.noMoney}</dd>
        <dt>{s.network}</dt>
        <dd>{network}</dd>
        {to ? (
          <>
            <dt>{toLabel}</dt>
            <dd className="mono" title={to}>{shortAddress(to)}</dd>
          </>
        ) : null}
        <dt>{s.escrow}</dt>
        <dd className="mono" title={escrow ?? undefined}>{escrow ? shortAddress(escrow) : s.escrowNew}</dd>
      </dl>
    </div>
  );
}

/** Pending while the wallet or the network works, confirmed with the transaction link once it is on chain. */
export function SigningStatus({ state }: { state: SigningState }) {
  const { t } = useI18n();
  const s = t.sign;
  if (!state) return null;
  const label = s.actions[state.action];
  if (state.phase === "pending") {
    return (
      <p className="sg-status pending" role="status" aria-live="polite">
        <span className="sg-spin" aria-hidden="true" />
        <span><b>{s.pendingTitle}</b> {fill(s.pendingBody, { action: label.toLowerCase() })}</span>
      </p>
    );
  }
  return (
    <p className="sg-status ok" role="status" aria-live="polite">
      <SuccessCheck size={20} />
      <span>
        <b>{s.confirmed}</b> {label}.{" "}
        {state.explorerUrl ? <a className="hash" href={state.explorerUrl} target="_blank" rel="noopener noreferrer">{s.viewTx}{state.hash ? ` (${state.hash.slice(0, 6)}…${state.hash.slice(-4)})` : ""}</a> : null}
      </span>
    </p>
  );
}
