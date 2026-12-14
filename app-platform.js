/** Browser / standalone / Android behavior without a native runtime dependency. */

// All game artwork uses positive dimensions and one radius. Older WebViews
// can trace the same shape with arcTo without patching canvas prototypes.
export function roundRect(ctx, x, y, width, height, radius) {
  if (ctx.roundRect) { ctx.roundRect(x, y, width, height, radius); return; }
  const r = Math.min(radius, width / 2, height / 2);
  const right = x + width, bottom = y + height;
  ctx.moveTo(x + r, y);
  ctx.arcTo(right, y, right, bottom, r);
  ctx.arcTo(right, bottom, x, bottom, r);
  ctx.arcTo(x, bottom, x, y, r);
  ctx.arcTo(x, y, right, y, r);
  ctx.closePath();
}

export async function requestLandscape() {
  const handheld = matchMedia('(pointer: coarse)').matches || Boolean(window.HillRushAndroid);
  if (!handheld) return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch { /* iOS and embedded browsers may not offer fullscreen. */ }
  try { await screen.orientation?.lock?.('landscape'); }
  catch { /* The rotate prompt remains available when locking is unsupported. */ }
}

export function initPlatform({ onPortrait, onLandscape, onBack } = {}) {
  const portrait = matchMedia('(orientation: portrait) and (max-width: 900px)');
  let lastPortrait;
  const updateOrientation = () => {
    const active = portrait.matches;
    if (active === lastPortrait) return;
    lastPortrait = active;
    if (active) onPortrait?.(); else onLandscape?.();
  };
  portrait.addEventListener('change', updateOrientation);
  window.addEventListener('resize', updateOrientation);
  const back = () => onBack?.();
  window.addEventListener('hillrush-back', back);
  updateOrientation();

  // Development always loads current source; Android loads its packaged assets.
  const localHost = ['localhost', '127.0.0.1', 'appassets.androidplatform.net'].includes(location.hostname);
  if ('serviceWorker' in navigator && !localHost && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}), { once: true });
  }
  return () => {
    portrait.removeEventListener('change', updateOrientation);
    window.removeEventListener('resize', updateOrientation);
    window.removeEventListener('hillrush-back', back);
  };
}
