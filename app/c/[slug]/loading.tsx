import { Sk } from "@/components/Skeleton";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";

export default async function Loading() {
  const label = APP[await getLang()].loading;
  return (
    <main className="ap cp" aria-busy="true">
      <p className="sr-only" role="status">{label}</p>
      <Sk className="sk-line" style={{ width: 180, marginBottom: 18 }} />
      <Sk className="sk-panel" />
      <div className="sk-progress">
        <Sk className="sk-ring" />
        <div style={{ flex: 1, display: "grid", gap: 10 }}>
          <Sk className="sk-line" style={{ width: "50%", height: 26 }} />
          <Sk className="sk-bar" />
        </div>
      </div>
      <div className="slots cp-slots">
        {[0, 1, 2].map((index) => (
          <div className="sk-card" key={index} style={{ padding: 20, display: "grid", gap: 12 }}>
            <Sk className="sk-chip" style={{ width: 40, height: 40, borderRadius: 12 }} />
            <Sk className="sk-line" style={{ width: "60%" }} />
            <Sk className="sk-line" style={{ width: "40%" }} />
            <Sk className="sk-pill" style={{ width: "100%" }} />
          </div>
        ))}
      </div>
    </main>
  );
}
