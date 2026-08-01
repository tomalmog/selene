import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelene } from '../lib/DataContext';
import { generateInsights, type Insight } from '../lib/analysis';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const PILL_LABEL: Record<Insight['severity'], string> = {
  info: 'cycle',
  good: 'resolved',
  warn: 'watching',
  alert: 'attention',
};

function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${MONTHS_SHORT[Number(m) - 1]} ${Number(d)}`;
}

function monthOf(date: string): string {
  return MONTHS_FULL[Number(date.split('-')[1]) - 1];
}

export default function Insights() {
  const selene = useSelene();

  const { pinned, groups, daysReviewed } = useMemo(() => {
    if (!selene) return { pinned: null, groups: [], daysReviewed: 0 };
    const { data, today } = selene;

    const visible = generateInsights(data.records)
      .filter((i) => i.date <= today.date)
      .sort((a, b) => b.date.localeCompare(a.date));

    const pinned = visible.find((i) => i.severity === 'alert') ?? null;
    const feed = visible.filter((i) => i !== pinned);

    const groups: { month: string; items: Insight[] }[] = [];
    for (const insight of feed) {
      const month = monthOf(insight.date);
      const last = groups[groups.length - 1];
      if (last && last.month === month) last.items.push(insight);
      else groups.push({ month, items: [insight] });
    }

    const daysReviewed = data.records.filter((r) => r.date <= today.date).length;
    return { pinned, groups, daysReviewed };
  }, [selene]);

  if (!selene) return null;

  return (
    <div>
      <div className="eyebrow">What Selene noticed</div>
      <h1 className="page-title">Insights.</h1>
      <p className="page-sub">Every result, read in the context of your cycle.</p>

      {pinned && (
        <div className="card" style={{ borderColor: 'var(--alert)', marginBottom: 24 }}>
          <div className="eyebrow" style={{ color: 'var(--alert)', marginBottom: 8 }}>
            Needs attention · {shortDate(pinned.date)}
          </div>
          <h3 style={{ fontSize: 19, marginBottom: 7 }}>{pinned.title}</h3>
          <p className="muted" style={{ marginBottom: 10 }}>
            {pinned.body}
          </p>
          {pinned.action && (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 14 }}>
              {pinned.action}
            </p>
          )}
          <Link to="/report" className="btn" style={{ display: 'block' }}>
            Prepare doctor visit
          </Link>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.month} style={{ marginBottom: 22 }}>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            {group.month}
          </div>
          {group.items.map((insight, i) => (
            <div
              key={`${insight.date}-${insight.title}`}
              style={{
                padding: '14px 0',
                borderTop: i > 0 ? '1px solid var(--line)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span className={`pill ${insight.severity}`}>{PILL_LABEL[insight.severity]}</span>
                <span className="muted" style={{ fontSize: 12 }}>
                  {shortDate(insight.date)}
                </span>
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.3, marginBottom: 4 }}>
                {insight.title}
              </div>
              <p className="muted">{insight.body}</p>
            </div>
          ))}
        </section>
      ))}

      <p className="muted" style={{ textAlign: 'center', fontSize: 12.5, margin: '26px 0 8px' }}>
        Selene has reviewed {daysReviewed} days of your data.
      </p>
    </div>
  );
}
