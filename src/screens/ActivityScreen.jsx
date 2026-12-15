import * as activity from '../lib/activity.js';
import * as fb from '../lib/feedback.js';
import { t } from '../lib/i18n.js';
import { useActivity } from '../hooks/useStores.js';
import Icon from '../components/Icon.jsx';
import ActivityList from '../components/ActivityList.jsx';

export default function ActivityScreen() {
  const items = useActivity();
  return (
    <section id="screen-activity" className="screen narrow" aria-labelledby="h-activity">
      <h1 id="h-activity" tabIndex={-1}>Activity</h1>
      <ActivityList items={items} empty="Wala pang activity." />
      <button type="button" className="btn btn-quiet" onClick={() => { activity.clear(); fb.say('Binura ang activity.'); }}>
        <Icon name="trash-2" /><span>{t('Burahin ang activity')}</span>
      </button>
    </section>
  );
}
