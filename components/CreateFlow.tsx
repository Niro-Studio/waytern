"use client";

import { useState } from "react";
import { useI18n } from "@/components/I18n";
import { CreateCampaignForm } from "@/components/CreateCampaignForm";
import { GenericCampaignForm } from "@/components/GenericCampaignForm";
import { CategoryIcon } from "@/components/Icons2";
import { StepPanel, scrollToTop } from "@/components/StepPanel";
import { CommunityDiagram, IndividualDiagram, ScholarshipDiagram } from "@/components/landing/Illustrations";
import { CATEGORIES_BY_TYPE, TRAVEL, type CampaignType, type Category } from "@/lib/categories";

type NetworkName = "testnet" | "mainnet";

/** Step 1: type. Step 2: category. Then the form. Travel to event opens the original trip form. */
export function CreateFlow({ networkName, networkPassphrase }: { networkName: NetworkName; networkPassphrase: string }) {
  const { t: app, common } = useI18n();
  const t = app.create;
  const [type, setType] = useState<CampaignType | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const stage = !type ? "type" : !category ? "category" : "form";

  /** Moves between the three stages with a sideways transition and a smooth scroll to the top. */
  function move(nextType: CampaignType | null, nextCategory: Category | null) {
    const order = (a: CampaignType | null, b: Category | null) => (!a ? 0 : !b ? 1 : 2);
    setDir(order(nextType, nextCategory) >= order(type, category) ? 1 : -1);
    setType(nextType);
    setCategory(nextCategory);
    scrollToTop();
  }

  const stepper = (active: 1 | 2) => (
    <div className="stepper" aria-label={t.aria}>
      <span className={active === 1 ? "on" : undefined}>{t.stepType}</span>
      <span className={active === 2 ? "on" : undefined}>{t.stepCategory}</span>
    </div>
  );

  const content = (() => {
  if (!type) {
    return (
      <section className="cf-step">
        {stepper(1)}
        <h2 className="cf-h">{t.typeTitle}</h2>
        <p className="cf-sub">{t.typeBody}</p>
        <div className="cf-types">
          {(["individual", "community"] as const).map((id) => (
            <button key={id} type="button" className="cf-type" onClick={() => move(id, null)}>
              <strong>{t.typeCards[id].title}</strong>
              <span>{t.typeCards[id].body}</span>
              {id === "individual" ? (
                <IndividualDiagram who={t.typeCards.individual.title} chips={t.typeCards.individual.diagram} progress="" />
              ) : (
                <CommunityDiagram who={t.typeCards.community.title} stages={t.typeCards.community.diagram} />
              )}
            </button>
          ))}
          <button
            type="button"
            className="cf-type cf-type-soon"
            aria-disabled="true"
            aria-label={`${t.typeCards.scholarship.title}. ${t.typeCards.scholarship.badge}`}
            onClick={(event) => event.preventDefault()}
          >
            <span className="cf-soon">{t.typeCards.scholarship.badge}</span>
            <strong>{t.typeCards.scholarship.title}</strong>
            <span>{t.typeCards.scholarship.body}</span>
            <ScholarshipDiagram who={t.typeCards.scholarship.diagramWho} chips={t.typeCards.scholarship.diagram} />
          </button>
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
            <button key={id} type="button" className="cf-cat" onClick={() => move(type, id)}>
              <span className="cf-cat-ic"><CategoryIcon category={id} size={26} /></span>
              <strong>{common.categories[id]}</strong>
              <span>{t.categoryHints[id]}</span>
            </button>
          ))}
        </div>
        <div className="row"><button type="button" className="btn secondary" onClick={() => move(null, null)}>{t.back}</button></div>
      </section>
    );
  }

  const prefix = (
    <>
      <button type="button" className="done" onClick={() => move(null, null)}>{common.types[type]}</button>
      <button type="button" className="done" onClick={() => move(type, null)}>{common.categories[category]}</button>
    </>
  );
  return category === TRAVEL ? (
    <CreateCampaignForm networkName={networkName} networkPassphrase={networkPassphrase} prefix={prefix} />
  ) : (
    <GenericCampaignForm category={category} networkName={networkName} networkPassphrase={networkPassphrase} prefix={prefix} />
  );
  })();

  return <StepPanel stepKey={stage} dir={dir}>{content}</StepPanel>;
}
