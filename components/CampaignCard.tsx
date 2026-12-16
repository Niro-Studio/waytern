import { PlaneIcon, SpotIcon } from "@/components/icons";
import type { Progress } from "@/lib/domain/progress";
import { closesOn, deadlineMonth, initials, routeParts, spotTone } from "@/lib/present";

export type CampaignCardModel = {
  id: string;
  slug: string;
  eventName: string;
  builderName: string;
  location: string;
  isExample: boolean;
  deadline: string;
  progress: Progress;
  spots: { name: string; status: string }[];
};

export function CampaignCard({ card, tone, href }: { card: CampaignCardModel; tone: number; href?: string | null }) {
  const route = routeParts(card.location);
  const left = card.progress.available;
  const total = card.progress.totalSpots;
  const body = (
    <>
      <div className={`cover t${(tone % 3) + 1}`}>
        <div className="cv-top">
          {card.isExample ? <span className="chip example">Example</span> : <span />}
          <span className="mono cv-date">{deadlineMonth(card.deadline)}</span>
        </div>
        <div className="cv-route mono">
          <span>{route.from}</span>
          {route.to ? (
            <>
              <i />
              <PlaneIcon />
              <i />
              <span>{route.to}</span>
            </>
          ) : null}
        </div>
        <div className="cv-ev">{card.eventName}</div>
      </div>
      <div className="cb">
        <div className="who">
          <span className="avatar">{initials(card.builderName)}</span>
          <div>
            <b>{card.builderName}</b>
            <div className="muted small">{card.location}</div>
          </div>
        </div>
        <h3>{card.eventName}</h3>
        <div className="money">
          <span className="mono">
            <b>${card.progress.raised}</b> <span className="muted">of ${card.progress.total} USDC</span>
          </span>
          <span className="mono muted">{left}/{total} spots left</span>
        </div>
        <div className="bar" role="img" aria-label={`${card.progress.raised} of ${card.progress.total} USDC`}>
          <i style={{ width: `${Math.min(card.progress.percent, 100)}%` }} />
        </div>
        <div className="spots-row">
          {card.spots.map((spot, index) => (
            <span className={`sm-spot ${spotTone(spot.status)}`} title={spot.name} key={`${spot.name}-${index}`}>
              <SpotIcon name={spot.name} />
            </span>
          ))}
          <span className="sp" />
          <span className="small muted">Closes {closesOn(card.deadline)}</span>
        </div>
      </div>
    </>
  );
  if (href === null) return <div className="card camp">{body}</div>;
  return <a className="card camp" href={href ?? `/c/${card.slug}`}>{body}</a>;
}
