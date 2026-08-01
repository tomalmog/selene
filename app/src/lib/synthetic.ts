// Synthetic 6-month history for the demo patient. Deterministic (seeded RNG) so
// the seed script and the in-app fallback produce identical data.

export interface CystReading {
  side: 'left' | 'right';
  sizeCm: number;
}

export interface DayRecord {
  date: string; // YYYY-MM-DD
  cycleIndex: number; // 0-based cycle number
  cycleDay: number; // 1-based day within cycle
  menses: boolean;
  estradiol: number; // pg/mL
  lh: number; // IU/L
  fsh: number; // IU/L
  progesterone: number; // ng/mL
  bbt: number; // °F, basal body temperature from smart ring
  rhr: number; // bpm, nightly resting heart rate from smart ring
  symptoms: string[];
  cysts: CystReading[];
}

// Small LCG so data is stable across runs.
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

const rng = makeRng(20260801);
// Separate stream for BBT so adding it doesn't shift the existing sequences
// (the seeded Medplum data and the local fallback must stay identical).
const bbtRng = makeRng(19970314);

function noise(value: number, pct: number): number {
  return value * (1 + (rng() * 2 - 1) * pct);
}

// Classic biphasic basal body temperature: ~97.3°F follicular, a ~0.55°F rise
// in the two days after ovulation (progesterone), falling back at menses.
function basalTemp(cycleDay: number, cycleLen: number): number {
  const ovulationDay = Math.round((13 / 28) * cycleLen);
  let base = 97.3;
  if (cycleDay > ovulationDay) {
    const ramp = Math.min(1, (cycleDay - ovulationDay) / 2);
    base += 0.55 * ramp;
  }
  if (cycleDay >= cycleLen - 1 || cycleDay <= 1) base = 97.35;
  return Math.round((base + (bbtRng() * 2 - 1) * 0.1) * 100) / 100;
}

// Nightly resting heart rate rises a few bpm through the luteal phase.
const rhrRng = makeRng(20260213);
function restingHr(cycleDay: number, cycleLen: number): number {
  const ovulationDay = Math.round((13 / 28) * cycleLen);
  let base = 58;
  if (cycleDay > ovulationDay) {
    base += 3.5 * Math.min(1, (cycleDay - ovulationDay) / 6);
  }
  return Math.round(base + (rhrRng() * 2 - 1) * 1.4);
}

// Rough physiological hormone shapes across a cycle, normalized to cycle length.
function hormones(cycleDay: number, cycleLen: number) {
  const t = cycleDay / cycleLen; // 0..1
  const ovulation = 13 / 28; // normalized ovulation point

  // Estradiol: follicular rise to pre-ovulatory peak, luteal secondary bump.
  const e2 =
    40 +
    210 * Math.exp(-Math.pow((t - (ovulation - 0.02)) / 0.07, 2)) +
    100 * Math.exp(-Math.pow((t - 0.72) / 0.12, 2));

  // LH: sharp surge at ovulation.
  const lh = 6 + 48 * Math.exp(-Math.pow((t - ovulation) / 0.025, 2));

  // FSH: modest follicular level, small mid-cycle bump.
  const fsh =
    6 +
    5 * Math.exp(-Math.pow((t - ovulation) / 0.03, 2)) -
    2.5 * Math.max(0, t - 0.55);

  // Progesterone: near zero until ovulation, luteal dome peaking ~day 21.
  const prog = 0.5 + 14 * Math.exp(-Math.pow((t - 0.75) / 0.11, 2));

  return {
    estradiol: Math.round(noise(e2, 0.08)),
    lh: Math.round(noise(lh, 0.1) * 10) / 10,
    fsh: Math.round(noise(Math.max(2, fsh), 0.1) * 10) / 10,
    progesterone: Math.round(noise(prog, 0.1) * 10) / 10,
  };
}

export const DEMO_START_DATE = '2026-02-05';
export const CYCLE_COUNT = 6;

export function generateHistory(): DayRecord[] {
  const records: DayRecord[] = [];
  const cycleLengths = Array.from({ length: CYCLE_COUNT }, () =>
    Math.round(28 + rng() * 3),
  );

  // Pathological cyst: appears in cycle 3 (0-based), persists and grows through
  // the end of the data. Functional cysts: appear mid-cycle on the right ovary,
  // resolve before menses: every cycle.
  const pathStartCycle = 3;
  const pathStartDay = 9;
  let pathSize = 1.8;
  let dayCursor = new Date(DEMO_START_DATE + 'T00:00:00Z');

  // Functional cysts follow ovulation, which alternates sides irregularly.
  // Once the pathological cyst occupies the left ovary (cycle 3 on), keep the
  // functional one on the right so each side has at most one reading per day.
  const functionalSides: ('left' | 'right')[] = ['right', 'left', 'right', 'right', 'right', 'right'];

  for (let c = 0; c < CYCLE_COUNT; c++) {
    const len = cycleLengths[c];
    for (let d = 1; d <= len; d++) {
      const date = dayCursor.toISOString().slice(0, 10);
      const menses = d <= 5;
      const h = hormones(d, len);
      const symptoms: string[] = [];
      if (d <= 3) symptoms.push('cramping');
      if (d === 1 && rng() > 0.5) symptoms.push('fatigue');

      const cysts: CystReading[] = [];

      // Functional cyst: grows day 8-15, ruptures/resolves after.
      if (d >= 8 && d <= 16) {
        const growth = Math.min(1, (d - 8) / 6);
        cysts.push({
          side: functionalSides[c],
          sizeCm: Math.round(noise(0.8 + 1.6 * growth, 0.06) * 10) / 10,
        });
      }

      // Pathological cyst (left ovary): persistent, slow steady growth,
      // does NOT resolve with menses.
      const inPath =
        c > pathStartCycle || (c === pathStartCycle && d >= pathStartDay);
      if (inPath) {
        pathSize += 0.018 + rng() * 0.008;
        cysts.push({
          side: 'left',
          sizeCm: Math.round(pathSize * 10) / 10,
        });
        if (pathSize > 2.6 && rng() > 0.75) symptoms.push('left-side ache');
      }

      records.push({
        date,
        cycleIndex: c,
        cycleDay: d,
        menses,
        ...h,
        bbt: basalTemp(d, len),
        rhr: restingHr(d, len),
        symptoms,
        cysts,
      });
      dayCursor = new Date(dayCursor.getTime() + 86400_000);
    }
  }
  return records;
}

// The moment the app flags the left cyst: it has persisted through a full
// menses and kept growing: that is not the functional pattern.
export function findFlagDate(records: DayRecord[]): string {
  const firstLeft = records.find((r) => r.cysts.some((c) => c.side === 'left'));
  if (!firstLeft) return records[records.length - 1].date;
  const after = records.filter(
    (r) =>
      r.date > firstLeft.date &&
      r.cycleIndex > firstLeft.cycleIndex &&
      r.cycleDay > 5 &&
      r.cysts.some((c) => c.side === 'left'),
  );
  return (after[0] ?? records[records.length - 1]).date;
}
