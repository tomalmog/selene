import { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSelene } from '../lib/DataContext';
import { detectOvulations, findCystEpisodes, hormoneBaseline } from '../lib/analysis';

type HormoneKey = 'estradiol' | 'lh' | 'fsh' | 'progesterone';

const HORMONES: { key: HormoneKey; label: string; unit: string }[] = [
  { key: 'estradiol', label: 'Estradiol', unit: 'pg/mL' },
  { key: 'lh', label: 'LH', unit: 'IU/L' },
  { key: 'progesterone', label: 'Progesterone', unit: 'ng/mL' },
  { key: 'fsh', label: 'FSH', unit: 'IU/L' },
];

// SVG presentation attributes can't resolve var(), so read token values once.
let tokenCache: Record<string, string> | null = null;
function tokens() {
  if (!tokenCache) {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string) => style.getPropertyValue(name).trim();
    tokenCache = {
      good: read('--good'),
      alert: read('--alert'),
      accent: read('--accent'),
      accentSoft: read('--accent-soft'),
      line: read('--line'),
      inkSoft: read('--ink-soft'),
    };
  }
  return tokenCache;
}

function fmtDate(d: string): string {
  return new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: 999,
          background: color,
          display: 'inline-block',
        }}
      />
      <span className="muted" style={{ fontSize: 12 }}>
        {label}
      </span>
    </span>
  );
}

function StatCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="card" style={{ marginBottom: 0, padding: 14 }}>
      <div className="eyebrow">{label}</div>
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 28,
          fontWeight: 500,
          letterSpacing: '-0.015em',
          lineHeight: 1.2,
          marginTop: 4,
        }}
      >
        {value}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>
        {caption}
      </div>
    </div>
  );
}

export default function Trends() {
  const selene = useSelene();
  const [hormone, setHormone] = useState<HormoneKey>('estradiol');
  if (!selene) return null;

  const { records } = selene.data;
  const { today } = selene;
  const c = tokens();

  const tooltipProps = {
    contentStyle: {
      background: '#fff',
      border: `1px solid ${c.line}`,
      borderRadius: 12,
      boxShadow: 'none',
      fontSize: 12,
      padding: '8px 12px',
    },
    labelStyle: { color: c.inkSoft, fontSize: 11, marginBottom: 2 },
    cursor: { stroke: c.line },
  };

  const axisTick = { fontSize: 11, fill: c.inkSoft };

  // ---- Cyst chart data ----
  // Series are behavior-based, not side-based: functional cysts appear on
  // either ovary (following ovulation) and resolve; the persistent one doesn't.
  const episodes = findCystEpisodes(records);
  const functionalByDate = new Map<string, number>();
  const persistentByDate = new Map<string, number>();
  for (const ep of episodes) {
    const target = ep.classification === 'concerning' ? persistentByDate : functionalByDate;
    for (const r of ep.readings) target.set(r.date, r.sizeCm);
  }
  const cystData = records.map((r) => ({
    date: r.date,
    functional: functionalByDate.get(r.date) ?? null,
    persistent: persistentByDate.get(r.date) ?? null,
  }));

  const mensesBands: { x1: string; x2: string }[] = [];
  records.forEach((r, i) => {
    if (!r.menses) return;
    if (i > 0 && records[i - 1].menses) {
      mensesBands[mensesBands.length - 1].x2 = r.date;
    } else {
      mensesBands.push({ x1: r.date, x2: r.date });
    }
  });

  const monthTicks = records
    .filter((r, i) => i > 0 && r.date.slice(0, 7) !== records[i - 1].date.slice(0, 7))
    .map((r) => r.date);

  const flagged = episodes.find((e) => e.classification === 'concerning');
  const flaggedSince = flagged
    ? new Date(flagged.startDate + 'T00:00:00Z').toLocaleDateString('en-US', {
        month: 'long',
        timeZone: 'UTC',
      })
    : '';

  // ---- Hormone chart data ----
  const cycleLens = new Map<number, number>();
  for (const r of records) {
    cycleLens.set(r.cycleIndex, Math.max(cycleLens.get(r.cycleIndex) ?? 0, r.cycleDay));
  }
  const lens = [...cycleLens.values()];
  const minLen = Math.min(...lens);

  const hormoneMeta = HORMONES.find((h) => h.key === hormone)!;
  const currentCycle = records.filter(
    (r) => r.cycleIndex === today.cycleIndex && r.date <= today.date,
  );
  const currentByDay = new Map(currentCycle.map((r) => [r.cycleDay, r[hormone]]));
  const hormoneData = hormoneBaseline(records, hormone)
    .filter((b) => b.cycleDay <= minLen)
    .map((b) => ({
      cycleDay: b.cycleDay,
      band: [Math.max(0, b.low), b.high] as [number, number],
      value: currentByDay.get(b.cycleDay) ?? null,
    }));

  const ovulationDates = detectOvulations(records);
  const currentOvulation = currentCycle.find((r) => ovulationDates.includes(r.date));

  // ---- Stats ----
  const avgCycle = Math.round((lens.reduce((s, v) => s + v, 0) / lens.length) * 10) / 10;
  // 4 hormone panels + ring temperature and resting HR + any cyst measurements.
  const dataPoints = records.reduce((s, r) => s + 6 + r.cysts.length, 0);

  return (
    <div>
      <div className="eyebrow">6 cycles tracked</div>
      <h1 className="page-title">
        Your body, over <em>time</em>.
      </h1>
      <p className="page-sub">Six months of daily scans and tests, read against your own baseline.</p>

      {/* ---- Hero: ovarian cyst timeline ---- */}
      <div className="card">
        <div className="eyebrow">Home ultrasound · daily</div>
        <h3 style={{ marginTop: 4 }}>Ovarian cysts</h3>
        <div style={{ display: 'flex', gap: 16, margin: '6px 0 10px' }}>
          <LegendDot color={c.good} label="Functional · resolves" />
          <LegendDot color={c.alert} label="Persistent · growing" />
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={cystData} margin={{ top: 6, right: 6, bottom: 0, left: -22 }}>
            <CartesianGrid vertical={false} stroke={c.line} />
            {mensesBands.map((b) => (
              <ReferenceArea
                key={b.x1}
                x1={b.x1}
                x2={b.x2}
                fill={c.accentSoft}
                fillOpacity={0.7}
                strokeOpacity={0}
              />
            ))}
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              ticks={monthTicks}
              interval={0}
              tickFormatter={(d: string) =>
                new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', {
                  month: 'short',
                  timeZone: 'UTC',
                })
              }
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              domain={[0, 4]}
              ticks={[1, 2, 3, 4]}
            />
            <Tooltip
              {...tooltipProps}
              labelFormatter={(d) => fmtDate(String(d))}
              formatter={(v, name) => [
                `${v} cm`,
                name === 'functional' ? 'Functional cyst' : 'Persistent cyst',
              ]}
            />
            <Line
              dataKey="functional"
              stroke={c.good}
              strokeWidth={1.8}
              dot={false}
              activeDot={{ r: 3 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              dataKey="persistent"
              stroke={c.alert}
              strokeWidth={1.8}
              dot={false}
              activeDot={{ r: 3 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <p className="muted" style={{ marginTop: 8 }}>
          The green hills are functional cysts: they form around ovulation, on either ovary, and
          clear by your period. Every one of yours has.
          {flagged
            ? ` The red one is different. It appeared on your ${flagged.side} ovary in ${flaggedSince}, never resolved, and has grown from ${flagged.firstSizeCm} to ${flagged.lastSizeCm} cm.`
            : ''}
        </p>
      </div>

      {/* ---- Hormones vs personal baseline ---- */}
      <div className="card">
        <div className="eyebrow">Hormone tests · this cycle</div>
        <h3 style={{ marginTop: 4 }}>Your levels, in your range</h3>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0 10px' }}>
          {HORMONES.map((h) => (
            <button
              key={h.key}
              className={`pill ${hormone === h.key ? 'info' : 'outline'}`}
              onClick={() => setHormone(h.key)}
              style={{
                fontFamily: 'inherit',
                cursor: 'pointer',
                border: hormone === h.key ? '1px solid transparent' : undefined,
              }}
            >
              {h.label}
            </button>
          ))}
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={hormoneData} margin={{ top: 6, right: 6, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke={c.line} />
            <XAxis
              dataKey="cycleDay"
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              ticks={[1, 7, 14, 21, 28]}
            />
            <YAxis axisLine={false} tickLine={false} tick={axisTick} width={40} />
            <Tooltip
              {...tooltipProps}
              labelFormatter={(d) => `Cycle day ${d}`}
              formatter={(v, name) =>
                name === 'value'
                  ? [`${v} ${hormoneMeta.unit}`, 'This cycle']
                  : [
                      `${(v as [number, number])[0]}–${(v as [number, number])[1]} ${hormoneMeta.unit}`,
                      'Your range',
                    ]
              }
            />
            <Area
              dataKey="band"
              stroke="none"
              fill={c.accentSoft}
              fillOpacity={1}
              isAnimationActive={false}
            />
            <Line
              dataKey="value"
              stroke={c.accent}
              strokeWidth={1.8}
              dot={false}
              activeDot={{ r: 3 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            {currentOvulation && currentByDay.get(currentOvulation.cycleDay) != null && (
              <ReferenceDot
                x={currentOvulation.cycleDay}
                y={currentByDay.get(currentOvulation.cycleDay)!}
                r={3.5}
                fill={c.accent}
                stroke="#fff"
                strokeWidth={1.5}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
        <p className="muted" style={{ marginTop: 8 }}>
          The shaded band is your own normal for each cycle day, built from six cycles of{' '}
          {hormoneMeta.label.toLowerCase() === 'lh' || hormoneMeta.label.toLowerCase() === 'fsh'
            ? hormoneMeta.label
            : hormoneMeta.label.toLowerCase()}{' '}
          tests. The line is this cycle, read against you, not a population average.
        </p>
      </div>

      {/* ---- Basal temperature (smart ring) ---- */}
      <div className="card">
        <div className="eyebrow">Smart ring · nightly</div>
        <h3 style={{ marginTop: 4 }}>Ovulation, confirmed</h3>
        <p className="muted" style={{ margin: '2px 0 10px', fontSize: 12.5 }}>
          Basal temperature, this cycle
        </p>
        <ResponsiveContainer width="100%" height={170}>
          <LineChart
            data={currentCycle.map((r) => ({ cycleDay: r.cycleDay, bbt: r.bbt || null }))}
            margin={{ top: 6, right: 6, bottom: 0, left: -14 }}
          >
            <CartesianGrid vertical={false} stroke={c.line} />
            <XAxis
              dataKey="cycleDay"
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              ticks={[1, 7, 14, 21, 28]}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              domain={[97.0, 98.2]}
              ticks={[97.2, 97.6, 98.0]}
              tickFormatter={(v: number) => v.toFixed(1)}
            />
            <Tooltip
              {...tooltipProps}
              labelFormatter={(d) => `Cycle day ${d}`}
              formatter={(v) => [`${v} °F`, 'Basal temp']}
            />
            {currentOvulation && (
              <ReferenceLine
                x={currentOvulation.cycleDay}
                stroke={c.good}
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />
            )}
            <Line
              dataKey="bbt"
              stroke={c.accent}
              strokeWidth={1.8}
              dot={false}
              activeDot={{ r: 3 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <p className="muted" style={{ marginTop: 8 }}>
          Your ring caught the classic rise: up about 0.6 °F right after your LH surge
          {currentOvulation ? ` on day ${currentOvulation.cycleDay}` : ''} and holding. Ovulation
          confirmed by two independent signals. Works with Oura, Apple Watch, and any ring that
          shares temperature.
        </p>
      </div>

      {/* ---- Stat cards ---- */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <StatCard label="Avg cycle" value={String(avgCycle)} caption="days" />
        <StatCard label="Ovulations" value={String(ovulationDates.length)} caption="confirmed" />
        <StatCard
          label="Data points"
          value={dataPoints.toLocaleString('en-US')}
          caption="in 6 months"
        />
      </div>
    </div>
  );
}
