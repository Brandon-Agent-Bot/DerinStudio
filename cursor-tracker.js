(() => {
  const body = document.body;
  if (!body) return;

  const root = document.documentElement;
  const trackedZones = Array.from(document.querySelectorAll('.site-header'));
  let targetX = window.innerWidth * 0.5;
  let targetY = window.innerHeight * 0.45;
  let currentX = targetX;
  let currentY = targetY;
  let targetScroll = window.scrollY || 0;
  let currentScroll = targetScroll;
  let rafId = null;
  const pointerEase = 0.08;
  const scrollEase = 0.12;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clearZoneState = () => {
    body.classList.remove('cursor-zone-active');
    trackedZones.forEach((zone) => zone.classList.remove('is-cursor-active'));
  };

  const applyPointerVars = (x, y) => {
    const safeX = Math.min(Math.max(x, 0), window.innerWidth);
    const safeY = Math.min(Math.max(y, 0), window.innerHeight);
    root.style.setProperty('--cursor-x', `${safeX}px`);
    root.style.setProperty('--cursor-y', `${safeY}px`);
    const mx = safeX / window.innerWidth - 0.5;
    const my = safeY / window.innerHeight - 0.5;
    root.style.setProperty('--mx', mx.toFixed(3));
    root.style.setProperty('--my', my.toFixed(3));
    root.style.setProperty('--cursor-ratio-x', `${(safeX / window.innerWidth) * 100}%`);
    root.style.setProperty('--cursor-ratio-y', `${(safeY / window.innerHeight) * 100}%`);
  };

  const update = () => {
    currentX += (targetX - currentX) * pointerEase;
    currentY += (targetY - currentY) * pointerEase;
    currentScroll += (targetScroll - currentScroll) * scrollEase;
    applyPointerVars(currentX, currentY);
    root.style.setProperty('--scroll', currentScroll.toFixed(2));
    rafId = window.requestAnimationFrame(update);
  };

  const onPointerMove = (event) => {
    targetX = event.clientX;
    targetY = event.clientY;
    body.classList.add('cursor-tracking-active');

    const activeZone = event.target?.closest?.('.site-header') || null;
    const isHeaderZone = Boolean(activeZone);
    body.classList.toggle('cursor-zone-active', isHeaderZone);
    trackedZones.forEach((zone) => {
      zone.classList.toggle('is-cursor-active', zone === activeZone);
    });

    if (prefersReduced) {
      applyPointerVars(targetX, targetY);
    }
  };

  if (prefersReduced) {
    applyPointerVars(targetX, targetY);
    root.style.setProperty('--scroll', `${targetScroll}`);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerMove, { passive: true });
    window.addEventListener(
      'scroll',
      () => {
        targetScroll = window.scrollY || 0;
        root.style.setProperty('--scroll', `${targetScroll}`);
      },
      { passive: true }
    );
    window.addEventListener('pointerleave', () => {
      body.classList.remove('cursor-tracking-active');
      clearZoneState();
    });
    return;
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerMove, { passive: true });

  window.addEventListener(
    'scroll',
    () => {
      targetScroll = window.scrollY || 0;
    },
    { passive: true }
  );
  window.addEventListener('pointerleave', () => {
    body.classList.remove('cursor-tracking-active');
    clearZoneState();
  });
  rafId = window.requestAnimationFrame(update);

  window.addEventListener('blur', () => {
    body.classList.remove('cursor-tracking-active');
    clearZoneState();
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  window.addEventListener('focus', () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(update);
    }
  });
})();
