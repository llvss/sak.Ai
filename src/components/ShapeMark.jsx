import { ROUTE_MARKS } from '../lib/storage.js';

function starPoints(c, ro, ri) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro; const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** A colour + shape mark, so routes can be told apart without relying on colour alone. */
export function Shape({ shape, color, size = 96 }) {
  const s = size, h = s / 2;
  let el;
  switch (shape) {
    case 'triangle': el = <polygon points={`${h},${s * 0.06} ${s * 0.95},${s * 0.92} ${s * 0.05},${s * 0.92}`} />; break;
    case 'square': el = <rect x={s * 0.08} y={s * 0.08} width={s * 0.84} height={s * 0.84} />; break;
    case 'star': el = <polygon points={starPoints(h, h * 0.92, h * 0.4)} />; break;
    case 'diamond': el = <polygon points={`${h},${s * 0.04} ${s * 0.96},${h} ${h},${s * 0.96} ${s * 0.04},${h}`} />; break;
    case 'cross': el = <path d={`M${s * 0.35} ${s * 0.05}h${s * 0.3}v${s * 0.3}h${s * 0.3}v${s * 0.3}h-${s * 0.3}v${s * 0.3}h-${s * 0.3}v-${s * 0.3}h-${s * 0.3}v-${s * 0.3}h${s * 0.3}z`} />; break;
    default: el = <circle cx={h} cy={h} r={h * 0.9} />;
  }
  return (
    <svg className="shape-mark" aria-hidden="true" width={s} height={s} viewBox={`0 0 ${s} ${s}`} fill={color} stroke="#000" strokeWidth="3">{el}</svg>
  );
}

/** The mark of one saved trip. */
export default function ShapeMark({ trip, size = 44 }) {
  const m = ROUTE_MARKS[trip.mark % ROUTE_MARKS.length];
  return <Shape shape={m.shape} color={m.color} size={size} />;
}
