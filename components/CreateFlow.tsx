"use client";

import { useState } from "react";
import { useI18n } from "@/components/I18n";
import { CreateCampaignForm } from "@/components/CreateCampaignForm";
import { GenericCampaignForm } from "@/components/GenericCampaignForm";
import { CategoryIcon } from "@/components/Icons2";
import { CommunityDiagram, IndividualDiagram } from "@/components/landing/Illustrations";
import { CATEGORIES_BY_TYPE, TRAVEL, type CampaignType, type Category } from "@/lib/categories";

type NetworkName = "testnet" | "mainnet";

/** Step 1: type. Step 2: category. Then the form. Travel to event opens the original trip form. */
export function CreateFlow({ networkName, networkPassphrase }: { networkName: NetworkName; networkPassphrase: string }) {
  const { t: app, common } = useI18n();
  const t = app.create;
  const [type, setType] = useState<CampaignType | null>(null);
  const [category, setCategory] = useState<Category | null>(null);

  const stepper = (active: 1 | 2) => (
    <div className="stepper" aria-label={t.aria}>
      <span className={active === 1 ? "on" : undefined}>{t.stepType}</span>
      <span className={active === 2 ? "on" : undefined}>{t.stepCategory}</span>
    </div>
  );

  if (!type) {
    return (
      <section className="cf-step">
        {stepper(1)}
        <h2 className="cf-h">{t.typeTitle}</h2>
        <p className="cf-sub">{t.typeBody}</p>
        <div className="cf-types">
          {(["individual", "community"] as const).map((id) => (
            <button key={id} type="button" className="cf-type" onClick={() => setType(id)}>
              <strong>{t.typeCards[id].title}</strong>
              <span>{t.typeCards[id].body}</span>
              {id === "individual" ? (
                <IndividualDiagram who={t.typeCards.individual.title} chips={t.typeCards.individual.diagram} progress="" />
              ) : (
                <CommunityDiagram who={t.typeCards.community.title} stages={t.typeCards.community.diagram} />
              )}
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (!category) {
    return (
      <section className="cf-step">
        {stepper(2)}
        <h2 className="cf-h">{t.categoryTitle}</h2>
        <p className="cf-sub">{common.types[type]} · {t.categoryBody}</p>
        <div className="cf-cats">
          {CATEGORIES_BY_TYPE[type].map((id) => (
            <button key={id} type="button" className="cf-cat" onClick={() => setCategory(id)}>
              <span className="cf-cat-ic"><CategoryIcon category={id} size={26} /></span>
              <strong>{common.categories[id]}</strong>
              <span>{t.categoryHints[id]}</span>
            </button>
          ))}
        </div>
        <div className="row"><button type="button" className="btn secondary" onClick={() => setType(null)}>{t.back}</button></div>
      </section>
    );
  }

  const prefix = (
    <>
      <button type="button" className="done" onClick={() => { setType(null); setCategory(null); }}>{common.types[type]}</button>
      <button type="button" className="done" onClick={() => setCategory(null)}>{common.categories[category]}</button>
    </>
  );
  return category === TRAVEL ? (
    <CreateCampaignForm networkName={networkName} networkPassphrase={networkPassphrase} prefix={prefix} />
  ) : (
    <GenericCampaignForm category={category} networkName={networkName} networkPassphrase={networkPassphrase} prefix={prefix} />
  );
}
