"use client";

import { useI18n } from "@/components/I18n";

export function InstallFreighter() {
  const { t } = useI18n();
  return (
    <a className="install" href="https://www.freighter.app/" target="_blank" rel="noopener noreferrer">
      {t.create.install}
    </a>
  );
}
