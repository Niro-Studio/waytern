"use client";

import { useI18n } from "@/components/I18n";
import { ProfileForm } from "@/components/ProfileForm";
import { useSession } from "@/components/Session";

/** Short, skippable first-login step: role and name. */
export function Onboarding() {
  const { t } = useI18n();
  const { needsOnboarding, dismissOnboarding } = useSession();
  if (!needsOnboarding) return null;
  return (
    <div className="dm-back" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <div className="dm">
        <h2 id="ob-title" className="block-title">{t.profile.onboardTitle}</h2>
        <p className="muted">{t.profile.onboardLead}</p>
        <ProfileForm compact onDone={dismissOnboarding} onSkip={dismissOnboarding} />
      </div>
    </div>
  );
}
