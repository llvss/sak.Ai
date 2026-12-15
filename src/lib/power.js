// power.js: power saving (slower scanning and a slower preview) below 20% battery or when the
// commuter turns on the battery saver, plus the screen wake lock.
let low = false;
let manual = false;
export function saving() { return low || manual; }
export function setManual(on) { manual = !!on; }
/** The black battery-saver screen is on: nobody sees the preview, so it is drawn only as often as detection needs. */
export function screenOff() { return manual; }
export async function watchBattery(onChange = () => {}) {
  if (!navigator.getBattery) return;
  try {
    const b = await navigator.getBattery();
    const check = () => { const was = low; low = b.level < 0.2 && !b.charging; if (was !== low) onChange(low); };
    b.addEventListener('levelchange', check); b.addEventListener('chargingchange', check); check();
  } catch { /* not supported */ }
}

let lock = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* denied, fine */ }
}
