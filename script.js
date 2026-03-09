const { getPrints, reportError } = window.DSCore || {};

const grid = document.querySelector('[data-home-grid-inner]');
const columns = grid ? Array.from(grid.querySelectorAll('[data-home-grid-col]')) : [];

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canUseDepthHover =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !prefersReducedMotion;

const MAX_PORTFOLIO_ITEMS = 100;
const USE_MASONRY = false;
let renderToken = 0;
let cachedPrints = [];

const sortByNewest = (prints) => {
  return [...prints].sort((a, b) => {
    const aTime = Number(a?.created || 0);
    const bTime = Number(b?.created || 0);
    if (aTime && bTime) return bTime - aTime;
    return 0;
  });
};

const loadImageMeta = (src) =>
  new Promise((resolve) => {
    const probe = new Image();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (probe.naturalWidth && probe.naturalHeight) {
        resolve({ w: probe.naturalWidth, h: probe.naturalHeight });
        return;
      }
      resolve(null);
    };
    probe.onload = finish;
    probe.onerror = () => resolve(null);
    probe.src = src;
    if (probe.complete) {
      finish();
    }
  });

const getShortestIndex = (heights) => {
  if (!heights.length) return 0;
  let idx = 0;
  let min = heights[0];
  for (let i = 1; i < heights.length; i += 1) {
    if (heights[i] < min) {
      min = heights[i];
      idx = i;
    }
  }
  return idx;
};

const getColumnGap = (col) => {
  if (!col) return 0;
  const styles = getComputedStyle(col);
  const raw = styles.rowGap || styles.gap || '0';
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
};

const getActiveColumns = (cols) => {
  if (!cols.length) return [];
  const isSingle = window.matchMedia('(max-width: 640px)').matches || cols.length < 2;
  if (isSingle) return cols.slice(0, 1);
  const isTwoColumn = window.matchMedia('(max-width: 1100px)').matches || cols.length < 3;
  if (isTwoColumn) return cols.slice(0, 2);
  return cols;
};

const bindDepthEffect = (item) => {
  if (!item || !canUseDepthHover) return;

  const setDepth = (xRatio, yRatio) => {
    item.style.setProperty('--depth-rotate-y', `${(xRatio * 7).toFixed(2)}deg`);
    item.style.setProperty('--depth-rotate-x', `${(-yRatio * 7).toFixed(2)}deg`);
    item.style.setProperty('--depth-shift-x', `${(xRatio * 10).toFixed(2)}px`);
    item.style.setProperty('--depth-shift-y', `${(yRatio * 8).toFixed(2)}px`);
  };

  const resetDepth = () => {
    item.classList.remove('is-depth-active');
    setDepth(0, 0);
  };

  const onPointerMove = (event) => {
    const rect = item.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xRatio = (event.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (event.clientY - rect.top) / rect.height - 0.5;
    item.classList.add('is-depth-active');
    setDepth(xRatio, yRatio);
  };

  item.addEventListener('pointerenter', onPointerMove);
  item.addEventListener('pointermove', onPointerMove);
  item.addEventListener('pointerleave', resetDepth);
  item.addEventListener('pointercancel', resetDepth);
};

const renderGrid = async (prints) => {
  if (!grid) return;
  const activeColumns = getActiveColumns(columns);
  const isSingleColumn = activeColumns.length <= 1;
  const renderId = (renderToken += 1);

  if (columns.length) {
    columns.forEach((col, index) => {
      col.innerHTML = '';
      col.style.display = index < activeColumns.length ? '' : 'none';
    });
  } else {
    grid.innerHTML = '';
  }

  const sorted = sortByNewest(prints).slice(0, MAX_PORTFOLIO_ITEMS);
  const useColumns = activeColumns.length > 0;
  const columnHeights = useColumns ? new Array(activeColumns.length).fill(0) : [];
  const columnGap = useColumns ? getColumnGap(activeColumns[0]) : 0;
  const columnWidth =
    useColumns && activeColumns[0].clientWidth
      ? activeColumns[0].clientWidth
      : useColumns
        ? grid.clientWidth / activeColumns.length
        : 0;
  const fallbackRatio = 4 / 5;

  for (let index = 0; index < sorted.length; index += 1) {
    const print = sorted[index];
    if (renderId !== renderToken) return;

    const link = document.createElement('a');
    link.className = 'home-grid__item is-reveal';
    link.style.setProperty('--reveal-delay', `${Math.min(index, 12) * 60}ms`);
    link.href = `/gallery?id=${encodeURIComponent(print.id)}`;
    link.dataset.printId = print.id;
    link.dataset.printIndex = String(index);

    const img = document.createElement('img');
    img.className = 'home-grid__image';
    img.src = print.src;
    img.alt = print.alt || print.title || '';
    img.loading = 'lazy';

    link.appendChild(img);
    bindDepthEffect(link);

    if (!useColumns) {
      grid.appendChild(link);
      continue;
    }

    if (USE_MASONRY && !isSingleColumn) {
      const meta = await loadImageMeta(print.src);
      if (renderId !== renderToken) return;
      const ratio = meta ? meta.h / meta.w : fallbackRatio;
      link.style.aspectRatio = meta ? `${meta.w} / ${meta.h}` : `${fallbackRatio}`;
      const targetIndex = getShortestIndex(columnHeights);
      const target = activeColumns[targetIndex] || activeColumns[0];
      target.appendChild(link);
      if (columnWidth) {
        columnHeights[targetIndex] += columnWidth * ratio + columnGap;
      }
    } else {
      const target = isSingleColumn ? activeColumns[0] : activeColumns[index % activeColumns.length];
      target.appendChild(link);
    }
  }

  initPortfolioReveal();
};

const showError = () => {
  if (!grid) return;
  grid.innerHTML = '<p class="home-grid__error">Unable to load the gallery.</p>';
};

const initPortfolioReveal = () => {
  if (!grid) return;
  const items = Array.from(grid.querySelectorAll('.home-grid__item'));
  if (!items.length) return;

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
  );

  items.forEach((item) => observer.observe(item));

  const forceVisibleInView = () => {
    const vh = window.innerHeight || 0;
    items.forEach((item) => {
      if (item.classList.contains('is-visible')) return;
      const rect = item.getBoundingClientRect();
      if (rect.top < vh && rect.bottom > 0) {
        item.classList.add('is-visible');
      }
    });
  };

  window.requestAnimationFrame(forceVisibleInView);
  window.setTimeout(forceVisibleInView, 600);
  window.addEventListener('load', forceVisibleInView, { once: true });
};

const init = async () => {
  if (!grid) return;

  window.addEventListener('resize', () => {
    if (cachedPrints.length) {
      renderGrid(cachedPrints);
    }
  });

  try {
    const { prints } = await getPrints();
    if (!Array.isArray(prints) || !prints.length) {
      throw new Error('No prints available.');
    }
    cachedPrints = prints;
    await renderGrid(cachedPrints);
  } catch (err) {
    reportError(err, { page: 'index', action: 'render-grid' });
    showError();
  }
};

init();
