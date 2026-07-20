import { MatchPhase, type DreadMeter } from "@crypt-crawl/shared";

/** The dread meter — fills toward the haunt threshold, then announces the haunt. */
export function DreadBar({ dread, phase }: { dread: DreadMeter; phase: MatchPhase }) {
  const { value, threshold } = dread;
  const pct = Math.min(100, (value / threshold) * 100);
  const haunted = phase === MatchPhase.Haunt || phase === MatchPhase.Ended;
  return (
    <div className="dread">
      <div className="dread-label">
        {haunted ? "THE HAUNT HAS BEGUN" : `Dread ${value}/${threshold}`}
      </div>
      <div className="dread-track">
        <div className="dread-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
