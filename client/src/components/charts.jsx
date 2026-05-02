// Hand-rolled SVG charts. No chart library; total ~80 lines.
// The donut is drawn with proportional stroke-dasharray on circles,
// which is simpler than computing arc paths and stays sharp at any size.

const STATUS_COLORS = {
  todo:   '#b8b3a3',
  doing:  '#d9ff4f',
  review: '#ff9f43',
  done:   '#2c8060',
};

export function StatusDonut({ mix, size = 140 }) {
  const total = (mix.todo || 0) + (mix.doing || 0) + (mix.review || 0) + (mix.done || 0);
  if (total === 0) {
    return (
      <div style={{ width: size, height: size, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: 13 }}>
        no tasks yet
      </div>
    );
  }

  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  const cy = size / 2;

  let offset = 0;
  const slices = ['done', 'doing', 'review', 'todo']
    .filter(k => mix[k] > 0)
    .map(k => {
      const frac = mix[k] / total;
      const dash = c * frac;
      const seg = (
        <circle
          key={k}
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={STATUS_COLORS[k]}
          strokeWidth={14}
          strokeDasharray={`${dash} ${c - dash}`}
          strokeDashoffset={-offset}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      );
      offset += dash;
      return seg;
    });

  return (
    <svg width={size} height={size} style={{ display: 'block' }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--bg-2)" strokeWidth={14} />
      {slices}
      <text x={cx} y={cy - 2} textAnchor="middle" fontFamily="var(--serif)" fontSize={28} fontWeight={800} fill="var(--ink)">
        {total}
      </text>
      <text x={cx} y={cy + 16} textAnchor="middle" fontFamily="var(--mono)" fontSize={10} fill="var(--ink-3)" letterSpacing="0.08em">
        TASKS
      </text>
    </svg>
  );
}

export function StatusLegend({ mix }) {
  const order = [
    { key: 'todo', label: 'To-do' },
    { key: 'doing', label: 'In progress' },
    { key: 'review', label: 'In review' },
    { key: 'done', label: 'Done' },
  ];
  return (
    <div className="legend">
      {order.map(o => (
        <span key={o.key}>
          <span className="legend-key" style={{ background: STATUS_COLORS[o.key] }} />
          {o.label} <strong>{mix[o.key] || 0}</strong>
        </span>
      ))}
    </div>
  );
}

// 7-day activity sparkline. Bars are sized to a viewBox so they scale
// with the container width.
export function ActivitySpark({ buckets, height = 80 }) {
  const max = Math.max(1, ...buckets.map(b => b.count));
  const w = 320;
  const barW = w / buckets.length - 4;

  return (
    <svg
      viewBox={`0 0 ${w} ${height + 24}`}
      width="100%"
      style={{ display: 'block', maxWidth: '100%' }}
      preserveAspectRatio="none"
    >
      {buckets.map((b, i) => {
        const h = (b.count / max) * height;
        const x = i * (barW + 4) + 2;
        const y = height - h;
        const isToday = i === buckets.length - 1;
        return (
          <g key={b.date}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(2, h)}
              fill={isToday ? 'var(--ink)' : 'var(--ink-3)'}
              rx={2}
              opacity={b.count === 0 ? 0.18 : 1}
            />
            <text
              x={x + barW / 2}
              y={height + 14}
              textAnchor="middle"
              fontSize={9}
              fill="var(--ink-3)"
              fontFamily="var(--mono)"
            >
              {new Date(b.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}
            </text>
            {b.count > 0 && (
              <text
                x={x + barW / 2}
                y={y - 3}
                textAnchor="middle"
                fontSize={9}
                fill="var(--ink-2)"
                fontFamily="var(--mono)"
                fontWeight={600}
              >
                {b.count}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
