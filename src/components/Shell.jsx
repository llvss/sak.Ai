// Shell.jsx: the side menu (a drawer on phones), the top bar and the bottom tabs.
import { forwardRef } from 'react';
import { t } from '../lib/i18n.js';
import Icon from './Icon.jsx';
import { LogoMark, WordMark, Stripe } from './Brand.jsx';

const SIDE_NAV = [
  { tab: 'home', icon: 'layout-dashboard', label: 'Dashboard' },
  { tab: 'scan', icon: 'scan-line', label: 'Hanapin ang sakay' },
  { tab: 'trips', icon: 'route', label: 'Mga ruta' },
  { tab: 'activity', icon: 'history', label: 'Activity' },
  { tab: 'help', icon: 'mail', label: 'Contact us' },
  { tab: 'settings', icon: 'settings', label: 'Settings' },
];
const BOTTOM_TABS = [
  { tab: 'home', icon: 'layout-dashboard', label: 'Home' },
  { tab: 'scan', icon: 'scan-line', label: 'Hanap' },
  { tab: 'help', icon: 'mail', label: 'Contact' },
  { tab: 'activity', icon: 'history', label: 'Activity' },
];

const current = (screen, tab) => (screen === tab ? 'page' : undefined);

export const Sidebar = forwardRef(function Sidebar({ screen, open, name, needs, dark, onToggleDark, onClose, onLost, onLogout }, firstLinkRef) {
  return (
    <aside id="drawer" className={`sidebar${open ? ' open' : ''}`} aria-label="Menu">
      <Stripe className="side-stripe" />
      <div className="profile">
        <div className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || 'S'}</div>
        <div>
          <div className="profile-name">{name}</div>
          <div className="profile-needs">{needs}</div>
        </div>
        <button type="button" className="theme-pill" role="switch" aria-checked={dark} onClick={onToggleDark}>
          <Icon name="moon" size={18} /><span>{t('Dark mode')}</span><span className="knob" aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn drawer-close" aria-label={t('Isara ang menu')} onClick={onClose}><Icon name="x" /></button>
      </div>
      <nav className="side-nav" aria-label={t('Mga screen')}>
        {SIDE_NAV.map((n, i) => (
          <a key={n.tab} href={`#${n.tab}`} ref={i === 0 ? firstLinkRef : undefined} aria-current={current(screen, n.tab)}>
            <Icon name={n.icon} /><span>{t(n.label)}</span>
          </a>
        ))}
      </nav>
      <button type="button" className="lost-btn" onClick={onLost}><Icon name="triangle-alert" /><span>{t('Naliligaw ako')}</span></button>
      <div className="side-foot">
        <a className="terms-link" href="#terms" aria-current={current(screen, 'terms')}><Icon name="file-text" size={20} /><span>Terms and Conditions</span></a>
        <button type="button" className="terms-link logout" onClick={onLogout}><Icon name="log-out" size={20} /><span>Log out</span></button>
      </div>
    </aside>
  );
});

export const Topbar = forwardRef(function Topbar({ drawerOpen, onMenu }, menuRef) {
  return (
    <header className="topbar">
      <button type="button" ref={menuRef} className="icon-btn menu-btn" aria-label={t('Buksan ang menu')} aria-controls="drawer"
        aria-expanded={drawerOpen} onClick={onMenu}><Icon name="menu" /></button>
      <div className="brand" aria-label="SakAi"><span className="logo" aria-hidden="true"><LogoMark /></span><WordMark /></div>
      <Stripe className="topbar-stripe" />
    </header>
  );
});

export function BottomTabs({ screen }) {
  return (
    <nav className="bottom-tabs" aria-label={t('Mabilisang menu')}>
      <Stripe className="tabs-stripe" />
      {BOTTOM_TABS.map((n) => (
        <a key={n.tab} href={`#${n.tab}`} aria-current={current(screen, n.tab)}><Icon name={n.icon} /><span>{t(n.label)}</span></a>
      ))}
    </nav>
  );
}
