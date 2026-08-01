import { useMemo } from 'react';
import { Link } from 'react-router-dom';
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

function deltaCaption(today: number, yesterday: number | undefined, decimals: number): string {
  if (yesterday === undefined) return 'first reading';
  const diff = Math.round((today - yesterday) * 10 ** decimals) / 10 ** decimals;
  if (diff === 0) return 'same as yesterday';
  const arrow = diff > 0 ? '↑' : '↓';
  return `${arrow} ${Math.abs(diff)} vs yesterday`;
}

function StatCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="card" style={{ padding: '14px 12px', marginBottom: 0 }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, lineHeight: 1.2, margin: '6px 0 2px' }}>
        {value}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{caption}</div>
    </div>
  );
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
    return 'Persisted through your period and still growing — not the functional pattern.';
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
    return { today, yesterday, insights, episodes };
  }, [selene]);

  if (!selene || !derived) return null;

  const { today, yesterday, insights, episodes } = derived;
  const hasAlert = insights.some((i) => i.severity === 'alert');
  const latest = insights[insights.length - 1];
  const firstName = selene.data.patientName.split(' ')[0];

  const episodeFor = (side: string) =>
    episodes.find((ep) => ep.side === side && ep.startDate <= today.date && today.date <= ep.endDate);

  return (
    <div>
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
        <StatCard
          label="Estradiol"
          value={String(Math.round(today.estradiol))}
          caption={deltaCaption(today.estradiol, yesterday?.estradiol, 0)}
        />
        <StatCard
          label="LH"
          value={today.lh.toFixed(1)}
          caption={deltaCaption(today.lh, yesterday?.lh, 1)}
        />
        <StatCard
          label="Progest."
          value={today.progesterone.toFixed(1)}
          caption={deltaCaption(today.progesterone, yesterday?.progesterone, 1)}
        />
      </div>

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

      <Link to="/insights" className="btn" style={{ display: 'block', marginTop: 6 }}>
        Start today's check-in
      </Link>
    </div>
  );
}
