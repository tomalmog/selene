import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { scanSession } from '../lib/scanSession';
import { useSelene } from '../lib/DataContext';
import { findCystEpisodes, generateInsights, type CystEpisode, type Insight } from '../lib/analysis';
import type { DayRecord } from '../lib/synthetic';

const CYCLE_LEN = 29;
const MENSES_DAYS = 5;

function phaseOf(cycleDay: number): string {
  if (cycleDay <= 5) return 'MENSTRUAL';
  if (cycleDay <= 11) return 'FOLLICULAR';
  if (cycleDay <= 15) return 'OVULATORY';
  return 'LUTEAL';
}

function greetingNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// The tagline as a feature: what her body is doing today and why it feels
// the way it does, keyed to cycle phase.
function whyYouFeel(cycleDay: number, periodInDays: number): { title: string; body: string } {
  if (cycleDay <= 5) {
    return {
      title: 'Your period, in progress',
      body: 'Estrogen and progesterone are both at their lowest, which is why energy dips and cramps peak in the first days. Both start climbing again within a few days.',
    };
  }
  if (cycleDay <= 11) {
    return {
      title: 'Energy on the way up',
      body: 'Estrogen is rising as a new follicle matures. Most women feel their energy, mood, and focus climb through this week.',
    };
  }
  if (cycleDay <= 15) {
    return {
      title: 'Ovulation window',
      body: 'Estrogen just peaked and LH is surging. Some women feel a one-sided twinge when the egg releases; your ring usually confirms it with a temperature rise the next morning.',
    };
  }
  return {
    title: 'Late luteal phase',
    body: `Progesterone has been high and is now starting to fall, which is why sleep runs lighter, temperature stays up, and cramps can start before your period${periodInDays <= 3 ? `, expected in about ${Math.max(1, periodInDays)} day${periodInDays === 1 ? '' : 's'}` : ''}. This is normal for your cycle.`,
  };
}

function CycleBar({ cycleDay }: { cycleDay: number }) {
  const pos = (Math.min(cycleDay, CYCLE_LEN) - 0.5) / CYCLE_LEN;
  return (
    <div style={{ margin: '20px 0 24px' }}>
      <div style={{ position: 'relative', height: 4, borderRadius: 999, background: 'var(--line)' }}>
        <div
          style={{
            position: 'absolute',
            inset: '0 auto 0 0',
            width: `${(MENSES_DAYS / CYCLE_LEN) * 100}%`,
            borderRadius: 999,
            background: 'var(--accent-soft)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `${pos * 100}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 9,
            height: 9,
            borderRadius: '50%',
            background: 'var(--accent)',
            border: '2px solid var(--bg)',
          }}
        />
      </div>
    </div>
  );
}

const EPISODE_PILL: Record<CystEpisode['classification'], { cls: string; label: string }> = {
  concerning: { cls: 'alert', label: 'needs attention' },
  functional: { cls: 'good', label: 'normal pattern' },
  watch: { cls: 'info', label: 'watching' },
};

function episodeNote(ep: CystEpisode | undefined): string {
  if (!ep) return 'Selene is tracking this daily.';
  if (ep.classification === 'concerning')
    return 'Persisted through your period and still growing. Not the functional pattern.';
  if (ep.classification === 'functional')
    return 'Appeared mid-cycle, as functional cysts do. Expected to clear on its own.';
  return 'Selene is tracking this daily against your own baseline.';
}

function CystCard({ side, sizeCm, episode }: { side: string; sizeCm: number; episode?: CystEpisode }) {
  const pill = EPISODE_PILL[episode?.classification ?? 'watch'];
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="eyebrow">{side.toUpperCase()} OVARY · TRACKING</div>
        <span className={`pill ${pill.cls}`}>{pill.label}</span>
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 30, lineHeight: 1.2, margin: '8px 0 4px' }}>
        {sizeCm.toFixed(1)} cm
      </div>
      <div className="muted">{episodeNote(episode)}</div>
    </div>
  );
}

const INSIGHT_PILL: Record<Insight['severity'], string> = {
  info: 'update',
  good: 'good news',
  warn: 'watching',
  alert: 'needs attention',
};

export default function Today() {
  const selene = useSelene();

  const derived = useMemo(() => {
    if (!selene) return null;
    const { records } = selene.data;
    const today = selene.today;
    const idx = records.findIndex((r) => r.date === today.date);
    const yesterday: DayRecord | undefined = idx > 0 ? records[idx - 1] : undefined;
    const past = records.slice(0, idx + 1);
    const insights = generateInsights(records).filter((i) => i.date <= today.date);
    const episodes = findCystEpisodes(past);

    // Her follicular baseline (days 6-11) for the ring's nightly readings.
    const follicular = records.filter((r) => r.cycleDay >= 6 && r.cycleDay <= 11 && r.bbt > 0);
    const mean = (vals: number[]) => vals.reduce((s, v) => s + v, 0) / Math.max(1, vals.length);
    const baseTemp = mean(follicular.map((r) => r.bbt));
    const baseRhr = mean(follicular.map((r) => r.rhr));

    // Period prediction from her own average cycle length.
    const maxDay = new Map<number, number>();
    for (const r of records) {
      maxDay.set(r.cycleIndex, Math.max(maxDay.get(r.cycleIndex) ?? 0, r.cycleDay));
    }
    const avgCycle = Math.round(mean([...maxDay.values()]));
    const periodInDays = Math.max(0, avgCycle - today.cycleDay);

    return { today, yesterday, insights, episodes, baseTemp, baseRhr, periodInDays };
  }, [selene]);

  if (!selene || !derived) return null;

  const { today, insights, episodes, baseTemp, baseRhr, periodInDays } = derived;
  const tempDelta = today.bbt > 0 ? today.bbt - baseTemp : 0;
  const rhrDelta = today.rhr > 0 ? Math.round(today.rhr - baseRhr) : 0;
  const hasAlert = insights.some((i) => i.severity === 'alert');
  const latest = insights[insights.length - 1];
  const firstName = selene.data.patientName.split(' ')[0];

  const episodeFor = (side: string) =>
    episodes.find((ep) => ep.side === side && ep.startDate <= today.date && today.date <= ep.endDate);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <div className="eyebrow accent">
        DAY {today.cycleDay} · {phaseOf(today.cycleDay)} PHASE
      </div>
      <h1 className="page-title" style={{ marginTop: 6 }}>
        {greetingNow()}, {firstName}.
      </h1>
      <p
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 17,
          color: 'var(--ink-soft)',
          marginTop: 4,
        }}
      >
        {hasAlert ? (
          <>One thing needs <em>attention</em>.</>
        ) : (
          <>Everything looks <em>steady</em> today.</>
        )}
      </p>

      <CycleBar cycleDay={today.cycleDay} />
      <p className="muted" style={{ fontSize: 12.5, margin: '-8px 0 14px' }}>
        {today.menses
          ? `Day ${today.cycleDay} of your period.`
          : periodInDays <= 1
            ? 'Period expected today or tomorrow.'
            : `Period expected in about ${periodInDays} days.`}
      </p>

      <div className="card" style={{ background: 'var(--accent-soft)', border: 'none' }}>
        <div className="eyebrow accent">WHY YOU MIGHT FEEL THIS WAY</div>
        <h3 style={{ marginTop: 6 }}>{whyYouFeel(today.cycleDay, periodInDays).title}</h3>
        <p className="muted" style={{ marginTop: 4, color: 'var(--ink)', opacity: 0.75 }}>
          {whyYouFeel(today.cycleDay, periodInDays).body}
        </p>
      </div>

      {today.bbt > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="eyebrow">LAST NIGHT · SMART RING</div>
            <span className="pill info">{phaseOf(today.cycleDay).toLowerCase()} pattern</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, lineHeight: 1.2 }}>
                {today.bbt.toFixed(1)}°F
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                basal temp · {tempDelta >= 0 ? '+' : ''}
                {tempDelta.toFixed(1)}° vs follicular
              </div>
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, lineHeight: 1.2 }}>
                {today.rhr} bpm
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                resting HR · {rhrDelta >= 0 ? '+' : ''}
                {rhrDelta} vs follicular
              </div>
            </div>
          </div>
        </div>
      )}

      {today.cysts.map((c) => (
        <CystCard key={c.side} side={c.side} sizeCm={c.sizeCm} episode={episodeFor(c.side)} />
      ))}

      {latest && (
        <Link to="/insights" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <div className="eyebrow">Latest from Selene</div>
              <span className={`pill ${latest.severity}`}>{INSIGHT_PILL[latest.severity]}</span>
            </div>
            <h3>{latest.title}</h3>
            <p
              className="muted"
              style={{
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {latest.body}
            </p>
          </div>
        </Link>
      )}

      <div style={{ flex: 1 }} />
      <Link to="/scan" className="btn" style={{ display: 'block', marginTop: 6 }}>
        {scanSession.completed ? "Review today's scan" : "Start today's scan"}
      </Link>
    </div>
  );
}
