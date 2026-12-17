import { Sk } from "@/components/Skeleton";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";

export default async function Loading() {
  const label = APP[await getLang()].loading;
  return (
    <main className="ap" aria-busy="true">
      <p className="sr-only" role="status">{label}</p>
      <Sk className="sk-line" style={{ width: 120 }} />
      <Sk className="sk-title" />
      <Sk className="sk-line" style={{ width: "min(520px, 90%)", marginTop: 14 }} />
      <div className="sk-pills"><Sk className="sk-pill" /><Sk className="sk-pill" /><Sk className="sk-pill" /></div>
      <Sk className="sk-input" />
      <div className="lp2-grid lp2-camps cl-grid" style={{ marginTop: 24 }}>
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div className="sk-card" key={index}>
            <Sk className="sk-head" />
            <div className="sk-body">
              <Sk className="sk-line" style={{ width: "70%" }} />
              <Sk className="sk-line" style={{ width: "45%" }} />
              <Sk className="sk-bar" />
              <div className="sk-pills"><Sk className="sk-chip" /><Sk className="sk-chip" /></div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
