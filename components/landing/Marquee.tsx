const WORDS = ["Escrow", "Milestones", "USDC", "Stellar", "Proof", "Community", "Campaigns", "On-chain", "Sponsors", "Builders"];

/** CSS-only marquee (transform animation). Duplicated list gives a seamless loop. */
export function Marquee() {
  const row = (hidden: boolean) => (
    <ul className="lp2-marquee-row" aria-hidden={hidden || undefined}>
      {WORDS.map((word) => (
        <li key={word}>{word}</li>
      ))}
    </ul>
  );
  return (
    <div className="lp2-marquee" role="presentation">
      <div className="lp2-marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
