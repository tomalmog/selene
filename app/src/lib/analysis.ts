// The Selene brain: turns raw daily records into episodes, baselines, and
// plain-language insights. Rule-based so the demo never hallucinates.
import type { DayRecord } from './synthetic';

export interface CystEpisode {
  side: 'left' | 'right';
  startDate: string;
  endDate: string; // last reading date
  ongoing: boolean;
  firstSizeCm: number;
  lastSizeCm: number;
  maxSizeCm: number;
  persistedThroughMenses: boolean;
  classification: 'functional' | 'watch' | 'concerning';
  readings: { date: string; sizeCm: number }[];
}

export interface Insight {
  date: string;
  severity: 'info' | 'good' | 'warn' | 'alert';
  title: string;
  body: string;
  action?: string;
}

export interface HormoneBand {
  cycleDay: number;
  mean: number;
  low: number; // mean - std
  high: number; // mean + std
}

const EPISODE_GAP_DAYS = 4;

function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86400_000,
  );
}

export function findCystEpisodes(records: DayRecord[]): CystEpisode[] {
  const episodes: CystEpisode[] = [];
  const lastDate = records[records.length - 1]?.date;

  for (const side of ['left', 'right'] as const) {
    const readings = records
      .filter((r) => r.cysts.some((c) => c.side === side))
      .map((r) => ({
        date: r.date,
        sizeCm: r.cysts.find((c) => c.side === side)!.sizeCm,
        menses: r.menses,
      }));

    let current: typeof readings = [];
    const flush = () => {
      if (current.length < 2) {
        current = [];
        return;
      }
      const first = current[0];
      const last = current[current.length - 1];
      const ongoing = daysBetween(last.date, lastDate) <= EPISODE_GAP_DAYS;
      const persistedThroughMenses = current.some((r) => r.menses);
      const growing = last.sizeCm >= first.sizeCm + 0.5;
      const durationDays = daysBetween(first.date, last.date);

      let classification: CystEpisode['classification'] = 'watch';
      if (!ongoing && durationDays <= 20 && !persistedThroughMenses) {
        classification = 'functional';
      } else if (persistedThroughMenses && growing) {
        classification = 'concerning';
      }

      episodes.push({
        side,
        startDate: first.date,
        endDate: last.date,
        ongoing,
        firstSizeCm: first.sizeCm,
        lastSizeCm: last.sizeCm,
        maxSizeCm: Math.max(...current.map((r) => r.sizeCm)),
        persistedThroughMenses,
        classification,
        readings: current.map(({ date, sizeCm }) => ({ date, sizeCm })),
      });
      current = [];
    };

    for (const r of readings) {
      if (current.length > 0 && daysBetween(current[current.length - 1].date, r.date) > EPISODE_GAP_DAYS) {
        flush();
      }
      current.push(r);
    }
    flush();
  }
  return episodes.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

// Personal baseline band per cycle day, computed across this woman's own cycles.
export function hormoneBaseline(
  records: DayRecord[],
  hormone: 'estradiol' | 'lh' | 'fsh' | 'progesterone',
): HormoneBand[] {
  const byDay = new Map<number, number[]>();
  for (const r of records) {
    if (!byDay.has(r.cycleDay)) byDay.set(r.cycleDay, []);
    byDay.get(r.cycleDay)!.push(r[hormone]);
  }
  return [...byDay.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([cycleDay, values]) => {
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      const std = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
      return {
        cycleDay,
        mean: Math.round(mean * 10) / 10,
        low: Math.round((mean - std) * 10) / 10,
        high: Math.round((mean + std) * 10) / 10,
      };
    });
}

export function detectOvulations(records: DayRecord[]): string[] {
  // LH surge: local max that is >3x the cycle's median LH.
  const dates: string[] = [];
  const cycles = new Map<number, DayRecord[]>();
  for (const r of records) {
    if (!cycles.has(r.cycleIndex)) cycles.set(r.cycleIndex, []);
    cycles.get(r.cycleIndex)!.push(r);
  }
  for (const recs of cycles.values()) {
    const sorted = [...recs].sort((a, b) => a.lh - b.lh);
    const median = sorted[Math.floor(sorted.length / 2)].lh;
    const peak = recs.reduce((best, r) => (r.lh > best.lh ? r : best), recs[0]);
    if (peak.lh > median * 3) dates.push(peak.date);
  }
  return dates;
}

export function generateInsights(records: DayRecord[]): Insight[] {
  const insights: Insight[] = [];
  const episodes = findCystEpisodes(records);

  for (const date of detectOvulations(records)) {
    insights.push({
      date,
      severity: 'info',
      title: 'Ovulation detected',
      body: 'Your LH surged — an egg was likely released today. This matches your usual pattern.',
    });
  }

  for (const ep of episodes) {
    const sideLabel = ep.side === 'left' ? 'left ovary' : 'right ovary';
    if (ep.classification === 'functional') {
      insights.push({
        date: ep.startDate,
        severity: 'info',
        title: `Small cyst on your ${sideLabel}`,
        body: `A ${ep.maxSizeCm} cm cyst appeared mid-cycle. This is the pattern of a functional cyst — a normal part of ovulation. Selene is watching it; no action needed.`,
      });
      insights.push({
        date: ep.endDate,
        severity: 'good',
        title: `That ${sideLabel} cyst resolved on its own`,
        body: `Exactly as expected for a functional cyst — it appeared with ovulation and cleared before your period. No doctor visit needed.`,
      });
    }
    if (ep.classification === 'concerning') {
      // Flag date: the first reading after it survived a full period while growing.
      const flagReading =
        ep.readings.find(
          (r) =>
            records.find((rec) => rec.date === r.date && rec.cycleDay > 5 && rec.cycleDay < 8) &&
            r.date > ep.startDate,
        ) ?? ep.readings[Math.floor(ep.readings.length / 2)];
      insights.push({
        date: ep.startDate,
        severity: 'warn',
        title: `New cyst on your ${sideLabel}`,
        body: `A ${ep.firstSizeCm} cm cyst appeared. Most cysts like this resolve within a cycle — Selene will track it daily.`,
      });
      insights.push({
        date: flagReading.date,
        severity: 'alert',
        title: `This ${sideLabel} cyst is not following the normal pattern`,
        body: `Unlike your previous cysts, this one persisted through your period and has grown from ${ep.firstSizeCm} cm to ${flagReading.sizeCm} cm. Functional cysts don't do that. This is worth showing to a doctor — early, not in 3 months.`,
        action: 'Book an OB/GYN visit and bring your Selene report — it has the full growth timeline.',
      });
    }
  }
  return insights.sort((a, b) => a.date.localeCompare(b.date));
}

export function cycleDayOf(records: DayRecord[], date: string): number | undefined {
  return records.find((r) => r.date === date)?.cycleDay;
}
