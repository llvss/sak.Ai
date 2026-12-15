import * as activity from '../lib/activity.js';
import { t } from '../lib/i18n.js';
import Icon from './Icon.jsx';

/** Past trips and sightings. `empty` is shown when there are none. */
export default function ActivityList({ items, empty }) {
  return (
    <ol className="activity-list">
      {items.length ? items.map((a) => {
        const k = activity.KIND[a.kind] || activity.KIND.ride;
        return (
          <li key={`${a.at}-${a.kind}-${a.title}`}>
            <span className={`act-icon ${k.tone}`.trim()}><Icon name={k.icon} size={22} /></span>
            <span className="act-body">
              <span className="act-title">{t(a.title)}</span>
              {a.detail && <span className="act-detail">{t(a.detail)}</span>}
            </span>
            <span className="act-time">{activity.when(a.at)}</span>
          </li>
        );
      }) : <li className="empty">{t(empty)}</li>}
    </ol>
  );
}
