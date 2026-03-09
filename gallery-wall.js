const {
  reportError,
  getParamInt,
  getParamString,
  setQueryParams,
  normalizePrintSrc,
  getPrints,
  getGalleryScenes,
  clampInt,
} = window.DSCore || {};

const wallRoot = document.querySelector('[data-gallery-wall]');
const frame = document.querySelector('[data-gallery-wall-frame]');
const wallBg = document.querySelector('.gallery-wall__bg');
const viewport = document.querySelector('[data-coverflow-viewport]');
const prevButton = document.querySelector('[data-coverflow-prev]');
const nextButton = document.querySelector('[data-coverflow-next]');
const purchaseLink = document.querySelector('[data-purchase-link]');
const purchasePanel = document.querySelector('[data-purchase-panel]');
const switcherEl = document.querySelector('[data-gallery-switcher]');
const galleryLabel = document.querySelector('[data-gallery-label]');
const switchGalleryButton = document.querySelector('[data-gallery-switch]');

const AUTO_PLAY_ENABLED = false;
const DRAG_ACTIVATION_PX = 8;
const DRAG_COMMIT_RATIO = 0.24;
const FLICK_VELOCITY_THRESHOLD = 0.52;
const GALLERY_SWITCH_OUT_MS = 396;
const GALLERY_SWITCH_IN_MS = 430;
const GALLERY_SWITCH_STAGGER_MS = 28;

const DEFAULT_ROOM_POSITION = 'center';
const DEFAULT_OVERLAY_START = 'rgba(6, 10, 16, 0.08)';
const DEFAULT_OVERLAY_END = 'rgba(6, 10, 16, 0.34)';
const DEFAULT_SPOTLIGHT_ALPHA = 0.26;

const nowMs = () => {
  try {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
  } catch (_error) {
    // Ignore.
  }
  return Date.now();
};

const clampNumber = (value, min, max) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  if (parsed < min) return min;
  if (parsed > max) return max;
  return parsed;
};

const clampIndex = (value, min, max) => {
  if (typeof clampInt === 'function') return clampInt(value, min, max);
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return min;
  if (parsed < min) return min;
  if (parsed > max) return max;
  return parsed;
};

const wrapIndex = (index, count) => {
  if (!count) return 0;
  return (index % count + count) % count;
};

const shortestLoopDistance = (fromIndex, toIndex, count) => {
  if (!count) return 0;
  let distance = fromIndex - toIndex;
  if (count > 2) {
    const wrappedMinus = distance - count;
    const wrappedPlus = distance + count;
    if (Math.abs(wrappedMinus) < Math.abs(distance)) distance = wrappedMinus;
    if (Math.abs(wrappedPlus) < Math.abs(distance)) distance = wrappedPlus;
  }
  return distance;
};

const normalizeSrc = (src) => {
  const raw = String(src || '').trim();
  if (!raw) return '';
  if (typeof normalizePrintSrc === 'function') {
    return normalizePrintSrc(raw);
  }
  return raw;
};

const normalizeSceneCode = (value) => String(value || '').trim().toUpperCase();
const getPrintSceneCode = (print) =>
  normalizeSceneCode(print?.gallery_group || print?.galleryGroup || print?.group || '');

const cssSupportsValue = (property, value) => {
  try {
    if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
    return Boolean(CSS.supports(property, value));
  } catch (_error) {
    return false;
  }
};

const normalizeCssColor = (value, fallback) => {
  const candidate = String(value || '').trim();
  if (!candidate) return fallback;
  if (!cssSupportsValue('color', candidate)) return fallback;
  return candidate;
};

const normalizeRoomPosition = (value, fallback = DEFAULT_ROOM_POSITION) => {
  const candidate = String(value || '').trim();
  if (!candidate) return fallback;
  if (!cssSupportsValue('background-position', candidate)) return fallback;
  return candidate;
};

const clampSpotlightAlpha = (value, fallback = DEFAULT_SPOTLIGHT_ALPHA) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  if (parsed < 0) return 0;
  if (parsed > 1) return 1;
  return parsed;
};

const imageProbeCache = new Map();
const sceneImageCache = new Map();

const probeImage = (src, timeoutMs = 2600, cache = imageProbeCache) => {
  const key = normalizeSrc(src);
  if (!key) return Promise.resolve(false);
  if (cache.has(key)) return cache.get(key);

  const promise = new Promise((resolve) => {
    try {
      const img = new Image();
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const timeout = window.setTimeout(() => finish(false), timeoutMs);

      img.onload = () => {
        window.clearTimeout(timeout);
        finish(true);
      };

      img.onerror = () => {
        window.clearTimeout(timeout);
        finish(false);
      };

      img.src = key;
    } catch (_error) {
      resolve(false);
    }
  });

  cache.set(key, promise);
  return promise;
};

const state = {
  allPrints: [],
  prints: [],
  scenes: [],
  slides: [],
  useStrictGrouping: false,
  activeIndex: 0,
  currentGalleryIndex: 0,
  activeSceneCode: '',
  metrics: {
    step: 110,
    depth: 80,
    rotate: 24,
  },
  drag: {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    offsetPx: 0,
    velocityX: 0,
    lastX: 0,
    lastTs: 0,
    intent: '',
    engaged: false,
    suppressClickUntil: 0,
  },
  sceneToken: 0,
  gallerySelectionToken: 0,
  isGalleryTransitioning: false,
  hasRunInitialEntrance: false,
};

const prefersReducedMotion = () => {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_error) {
    return false;
  }
};

const awaitAnimations = async (animations, fallbackMs) => {
  if (!Array.isArray(animations) || !animations.length) return;

  await Promise.race([
    Promise.all(
      animations.map((animation) =>
        Promise.resolve(animation?.finished).catch(() => {
          // Ignore canceled animation failures.
        })
      )
    ),
    new Promise((resolve) => {
      window.setTimeout(resolve, fallbackMs);
    }),
  ]);
};

const nextFrame = () =>
  new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });

const showError = (message) => {
  if (!frame) return;
  frame.innerHTML = `
    <p class="gallery-wall__error">
      ${message}
      <a href="/">Back to portfolio</a>
    </p>
  `;
};

const isPortfolioPrint = (print) => {
  if (!print || typeof print !== 'object') return false;

  const collection = String(print.collection || '').trim().toLowerCase();
  if (collection === 'portfolio') return true;

  const src = String(print.src || '').toLowerCase();
  return src.includes('/portfolio/') || src.includes('portfolio/');
};

const getStartGalleryFromUrl = () => {
  if (!state.scenes.length) return 0;
  const raw = typeof getParamInt === 'function' ? getParamInt('g') : null;
  if (raw === null) return 0;
  return clampIndex(raw, 0, state.scenes.length - 1);
};

const findGalleryIndexByCode = (code) => {
  if (!state.scenes.length) return -1;
  const safe = normalizeSceneCode(code);
  if (!safe) return -1;
  return state.scenes.findIndex((scene) => normalizeSceneCode(scene?.code) === safe);
};

const resolveStartGalleryIndex = (prints) => {
  const fromUrl = getStartGalleryFromUrl();
  const hasExplicitGalleryParam = typeof getParamInt === 'function' && getParamInt('g') !== null;
  if (hasExplicitGalleryParam) return fromUrl;

  const id = typeof getParamString === 'function' ? getParamString('id') : null;
  if (!id) return fromUrl;

  const byId = prints.find((print) => print?.id === id) || null;
  if (!byId) return fromUrl;

  const galleryCode = getPrintSceneCode(byId);
  const galleryIndex = findGalleryIndexByCode(galleryCode);
  return galleryIndex >= 0 ? galleryIndex : fromUrl;
};

const filterPrintsForGallery = (prints, galleryCode) => {
  if (!Array.isArray(prints)) return [];
  const safeCode = normalizeSceneCode(galleryCode);
  if (!safeCode) return prints.slice();
  return prints.filter((print) => getPrintSceneCode(print) === safeCode);
};

const hasGalleryAssignments = (prints) => {
  if (!Array.isArray(prints)) return false;
  return prints.some((print) => Boolean(getPrintSceneCode(print)));
};

const resolveActiveIndexForGallery = (prints, preferredId, preferredIndex, fallbackIndex) => {
  if (!Array.isArray(prints) || !prints.length) return 0;

  const safeId = typeof preferredId === 'string' ? preferredId.trim() : '';
  if (safeId) {
    const idIndex = prints.findIndex((print) => print?.id === safeId);
    if (idIndex >= 0) return idIndex;
  }

  if (Number.isInteger(preferredIndex)) {
    return clampIndex(preferredIndex, 0, prints.length - 1);
  }

  return clampIndex(fallbackIndex, 0, prints.length - 1);
};

const syncActiveUrl = () => {
  const active = state.prints[state.activeIndex] || null;
  const payload = {
    id: active?.id || null,
    i: active ? state.activeIndex : null,
    g: state.scenes.length ? state.currentGalleryIndex : null,
  };

  if (typeof setQueryParams === 'function') {
    setQueryParams(payload, { replace: true });
    return;
  }

  try {
    const url = new URL(window.location.href);
    Object.entries(payload).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, String(value));
      }
    });
    window.history.replaceState({}, '', url);
  } catch (_error) {
    // Ignore URL update failures.
  }
};

const updatePurchase = () => {
  const active = state.prints[state.activeIndex] || null;

  if (!active) {
    if (purchaseLink) {
      purchaseLink.removeAttribute('href');
      purchaseLink.setAttribute('aria-disabled', 'true');
    }
    if (purchasePanel) {
      delete purchasePanel.dataset.activePrintId;
      delete purchasePanel.dataset.activePrintTitle;
      delete purchasePanel.dataset.activePrintSrc;
    }
    return;
  }

  if (purchasePanel) {
    purchasePanel.dataset.activePrintId = active.id || '';
    purchasePanel.dataset.activePrintTitle = active.title || '';
    purchasePanel.dataset.activePrintSrc = active.src || '';
  }

  if (purchaseLink && active.id) {
    const params = new URLSearchParams({
      id: active.id,
      i: String(state.activeIndex),
      g: String(state.currentGalleryIndex),
    });
    purchaseLink.href = `/store?${params.toString()}`;
    purchaseLink.removeAttribute('aria-disabled');
  } else if (purchaseLink) {
    purchaseLink.removeAttribute('href');
    purchaseLink.setAttribute('aria-disabled', 'true');
  }
};

const updateMeta = () => {
  const active = state.prints[state.activeIndex] || null;

  if (active?.title) {
    document.title = `${active.title} | derinstudio`;
  } else {
    document.title = 'Portfolio | derinstudio';
  }

  updatePurchase();
};

const updateNavButtonState = () => {
  const canNavigate = state.prints.length > 1 && !state.isGalleryTransitioning;
  if (prevButton) prevButton.disabled = !canNavigate;
  if (nextButton) nextButton.disabled = !canNavigate;
};

const setGalleryTransitionLock = (locked) => {
  state.isGalleryTransitioning = Boolean(locked);
  if (viewport) {
    viewport.classList.toggle('is-gallery-transitioning', state.isGalleryTransitioning);
  }
  updateNavButtonState();
  refreshGallerySwitcher(getActiveScene());
};

const getSlideOutwardDirection = (slideIndex, activeIndex, count, centerDirection = 1) => {
  const distance = shortestLoopDistance(slideIndex, activeIndex, count);
  if (distance < 0) return -1;
  if (distance > 0) return 1;
  return centerDirection >= 0 ? 1 : -1;
};

const getSlideAnchoredStyle = (slide) => {
  if (!slide) {
    return {
      transform: 'translate3d(0, 0, 0)',
      opacity: 1,
      filter: 'blur(0px) saturate(1)',
    };
  }

  const computed = window.getComputedStyle(slide);
  const inlineTransform = String(slide.style.transform || '').trim();
  const inlineOpacity = String(slide.style.opacity || '').trim();
  const inlineFilter = String(slide.style.filter || '').trim();

  const transform =
    inlineTransform ||
    (computed.transform && computed.transform !== 'none' ? computed.transform : 'translate3d(0, 0, 0)');
  const opacityRaw = inlineOpacity || computed.opacity || '1';
  const opacity = Number.parseFloat(opacityRaw);
  const filter = inlineFilter || (computed.filter && computed.filter !== 'none' ? computed.filter : 'blur(0px) saturate(1)');

  return {
    transform,
    opacity: Number.isFinite(opacity) ? opacity : 1,
    filter,
  };
};

const animateSlidesOutward = async (selectionToken, centerDirection = 1) => {
  if (!viewport || !state.slides.length) return;
  if (prefersReducedMotion()) return;

  const slides = state.slides.filter((slide) => !slide.classList.contains('is-hidden'));
  if (!slides.length) return;

  const count = state.slides.length;
  const baseShift = Math.max(viewport.clientWidth * 0.62, state.metrics.step * 4.4, 260);

  const animations = slides.map((slide) => {
    const slideIndex = Number.parseInt(slide.dataset.slideIndex || '-1', 10);
    const safeIndex = Number.isInteger(slideIndex) ? slideIndex : 0;
    const distance = Math.abs(shortestLoopDistance(safeIndex, state.activeIndex, count));
    const direction = getSlideOutwardDirection(safeIndex, state.activeIndex, count, centerDirection);
    const delay = Math.min(170, distance * GALLERY_SWITCH_STAGGER_MS);
    const anchored = getSlideAnchoredStyle(slide);
    const fromTransform = anchored.transform;
    const toTransform = `${fromTransform} translate3d(${(direction * baseShift).toFixed(2)}px, 0, 0) scale(0.84)`;
    const fromOpacity = anchored.opacity;
    const fromFilter = anchored.filter;

    return slide.animate(
      [
        {
          transform: fromTransform,
          opacity: fromOpacity,
          filter: fromFilter,
        },
        {
          transform: toTransform,
          opacity: 0,
          filter: 'blur(10px) saturate(0.45)',
        },
      ],
      {
        duration: GALLERY_SWITCH_OUT_MS,
        delay,
        easing: 'cubic-bezier(0.2, 0.72, 0.3, 1)',
        fill: 'forwards',
      }
    );
  });

  await awaitAnimations(animations, GALLERY_SWITCH_OUT_MS + 260);
  if (selectionToken !== state.gallerySelectionToken) return;
};

const animateSlidesInward = async (selectionToken, centerDirection = 1) => {
  if (!viewport || !state.slides.length) return;
  if (prefersReducedMotion()) return;

  const slides = state.slides.filter((slide) => !slide.classList.contains('is-hidden'));
  if (!slides.length) return;

  const count = state.slides.length;
  const baseShift = Math.max(viewport.clientWidth * 0.56, state.metrics.step * 4.1, 230);
  const maxDistance = slides.reduce((max, slide) => {
    const slideIndex = Number.parseInt(slide.dataset.slideIndex || '-1', 10);
    const safeIndex = Number.isInteger(slideIndex) ? slideIndex : 0;
    return Math.max(max, Math.abs(shortestLoopDistance(safeIndex, state.activeIndex, count)));
  }, 0);

  const animations = slides.map((slide) => {
    const slideIndex = Number.parseInt(slide.dataset.slideIndex || '-1', 10);
    const safeIndex = Number.isInteger(slideIndex) ? slideIndex : 0;
    const distance = Math.abs(shortestLoopDistance(safeIndex, state.activeIndex, count));
    const direction = getSlideOutwardDirection(safeIndex, state.activeIndex, count, centerDirection);
    const outsideInDelay = Math.min(
      190,
      Math.max(0, (maxDistance - Math.min(distance, maxDistance)) * GALLERY_SWITCH_STAGGER_MS)
    );

    const anchored = getSlideAnchoredStyle(slide);
    const toTransform = anchored.transform;
    const toOpacity = anchored.opacity;
    const toFilter = anchored.filter;
    const fromTransform = `${toTransform} translate3d(${(direction * baseShift).toFixed(2)}px, 0, 0) scale(0.88)`;

    return slide.animate(
      [
        {
          transform: fromTransform,
          opacity: 0,
          filter: 'blur(10px) saturate(0.45)',
        },
        {
          transform: toTransform,
          opacity: toOpacity,
          filter: toFilter,
        },
      ],
      {
        duration: GALLERY_SWITCH_IN_MS,
        delay: outsideInDelay,
        easing: 'cubic-bezier(0.16, 0.8, 0.25, 1)',
        fill: 'both',
      }
    );
  });

  await awaitAnimations(animations, GALLERY_SWITCH_IN_MS + 260);
  animations.forEach((animation) => {
    try {
      animation.cancel();
    } catch (_error) {
      // Ignore cleanup failures.
    }
  });
  if (selectionToken !== state.gallerySelectionToken) return;
};

const runInitialEntrance = async () => {
  if (state.hasRunInitialEntrance) return;
  state.hasRunInitialEntrance = true;

  if (!viewport || !state.slides.length) {
    if (viewport) viewport.classList.remove('is-initial-load');
    return;
  }

  if (prefersReducedMotion()) {
    viewport.classList.remove('is-initial-load');
    return;
  }

  const token = state.gallerySelectionToken;
  setGalleryTransitionLock(true);

  try {
    // Wait for the initial static layout paint before running the inward intro.
    await nextFrame();
    await nextFrame();
    if (token !== state.gallerySelectionToken) return;
    await animateSlidesInward(token, 1);
    if (token !== state.gallerySelectionToken) return;
    render({ syncUrl: false, scene: false });
  } finally {
    viewport.classList.remove('is-initial-load');
    if (token === state.gallerySelectionToken) {
      setGalleryTransitionLock(false);
      render({ syncUrl: false, scene: false });
    }
  }
};

const refreshGallerySwitcher = (scene) => {
  const hasScenes = state.scenes.length > 0;
  const canSwitch = state.scenes.length > 1;
  const sceneName = scene?.name || 'Gallery';

  if (switcherEl) {
    switcherEl.hidden = !hasScenes;
  }

  if (galleryLabel) {
    galleryLabel.textContent = sceneName;
    galleryLabel.hidden = !hasScenes;
  }

  if (switchGalleryButton) {
    switchGalleryButton.hidden = !canSwitch;
    switchGalleryButton.disabled = !canSwitch || state.isGalleryTransitioning;
    switchGalleryButton.setAttribute('aria-label', `Switch gallery. Current ${sceneName}`);
  }
};

const applySceneStyles = (scene) => {
  if (!wallBg || !scene) return;

  const roomPosition = normalizeRoomPosition(scene.roomPosition, DEFAULT_ROOM_POSITION);
  const overlayStart = normalizeCssColor(scene.overlayStart, DEFAULT_OVERLAY_START);
  const overlayEnd = normalizeCssColor(scene.overlayEnd, DEFAULT_OVERLAY_END);
  const spotlightAlpha = clampSpotlightAlpha(scene.spotlightAlpha, DEFAULT_SPOTLIGHT_ALPHA);

  wallBg.style.setProperty('--gallery-room-position', roomPosition);
  wallBg.style.setProperty('--gallery-room-overlay-start', overlayStart);
  wallBg.style.setProperty('--gallery-room-overlay-end', overlayEnd);
  wallBg.style.setProperty('--gallery-spotlight-alpha', String(spotlightAlpha));
};

const getActiveScene = () => {
  if (!state.scenes.length) return null;
  return state.scenes[wrapIndex(state.currentGalleryIndex, state.scenes.length)] || null;
};

const applySceneForActiveGallery = async () => {
  if (!wallBg) return;

  const scene = getActiveScene();
  refreshGallerySwitcher(scene);
  if (!scene) return;

  const sceneCode = normalizeSceneCode(scene.code);
  if (sceneCode && sceneCode === state.activeSceneCode) {
    applySceneStyles(scene);
    return;
  }

  applySceneStyles(scene);
  state.activeSceneCode = sceneCode;

  const token = (state.sceneToken += 1);
  const wallImage = normalizeSrc(scene.wallImage);
  if (!wallImage) return;

  const isReady = await probeImage(wallImage, 3200, sceneImageCache);
  if (!isReady) return;
  if (token !== state.sceneToken) return;
  wallBg.style.setProperty('--gallery-room-image', `url(${JSON.stringify(wallImage)})`);
};

const computeMetrics = () => {
  if (!viewport) return;
  const width = Math.max(viewport.clientWidth || 0, 320);
  state.metrics.step = clampNumber(width * 0.16, 74, 160);
  state.metrics.depth = clampNumber(width * 0.08, 52, 110);
  state.metrics.rotate = clampNumber(width * 0.022, 16, 24);
};

const createSlide = (print, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gallery-coverflow__slide';
  button.dataset.slideIndex = String(index);
  button.setAttribute('role', 'option');
  button.setAttribute('aria-selected', 'false');
  button.setAttribute('aria-label', `Show ${print?.title || `image ${index + 1}`}`);

  const image = document.createElement('img');
  image.className = 'gallery-coverflow__image';
  image.src = print?.src || '';
  image.alt = print?.alt || print?.title || '';
  image.loading = index < 3 ? 'eager' : 'lazy';
  image.decoding = 'async';
  image.draggable = false;

  const shade = document.createElement('span');
  shade.className = 'gallery-coverflow__shade';
  shade.setAttribute('aria-hidden', 'true');

  button.append(image, shade);

  button.addEventListener('click', () => {
    if (nowMs() < state.drag.suppressClickUntil) return;
    if (state.drag.active) return;
    if (state.isGalleryTransitioning) return;

    const nextIndex = Number.parseInt(button.dataset.slideIndex || '-1', 10);
    if (!Number.isInteger(nextIndex) || nextIndex < 0) return;

    if (nextIndex === state.activeIndex) {
      viewport?.focus({ preventScroll: true });
      return;
    }

    goToIndex(nextIndex, { syncUrl: true, scene: false });
  });

  return button;
};

const buildSlides = () => {
  if (!viewport) return;
  viewport.innerHTML = '';

  state.slides = state.prints.map((print, index) => createSlide(print, index));
  state.slides.forEach((slide) => viewport.appendChild(slide));
};

const renderSlides = () => {
  const count = state.slides.length;
  if (!count) return;

  const dragProgress = state.drag.engaged ? state.drag.offsetPx / Math.max(state.metrics.step, 1) : 0;
  const visibleCutoff = count > 9 ? 3.4 : 4.1;

  state.slides.forEach((slide, index) => {
    const loopDistance = shortestLoopDistance(index, state.activeIndex, count);
    const distance = loopDistance + dragProgress;
    const absDistance = Math.abs(distance);
    const bounded = Math.min(absDistance, 6);

    const isHidden = absDistance > visibleCutoff;
    const isActive = absDistance < 0.5;

    const tx = distance * state.metrics.step;
    const tz = -bounded * state.metrics.depth;
    const rotateY = -distance * state.metrics.rotate;
    const scale = Math.max(0.64, 1 - bounded * 0.1);
    const opacity = Math.max(0.12, 1 - bounded * 0.21);
    const blur = Math.min(5, bounded * 1.12);
    const saturation = Math.max(0.7, 1 - bounded * 0.1);

    slide.style.transform =
      `translate3d(calc(-50% + ${tx.toFixed(2)}px), -50%, ${tz.toFixed(2)}px) ` +
      `rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    slide.style.opacity = opacity.toFixed(3);
    slide.style.filter = `blur(${blur.toFixed(2)}px) saturate(${saturation.toFixed(2)})`;
    slide.style.zIndex = String(600 - Math.round(bounded * 70));

    slide.classList.toggle('is-active', isActive);
    slide.classList.toggle('is-hidden', isHidden);
    slide.setAttribute('aria-hidden', isHidden ? 'true' : 'false');
    slide.setAttribute('aria-selected', isActive ? 'true' : 'false');
    slide.tabIndex = isActive ? 0 : -1;
  });
};

const render = ({ syncUrl = true, scene = true } = {}) => {
  renderSlides();
  updateMeta();
  updateNavButtonState();
  if (syncUrl) syncActiveUrl();
  if (scene) {
    applySceneForActiveGallery().catch(() => {});
  }
};

const goToIndex = (nextIndex, options = {}) => {
  const count = state.prints.length;
  if (!count) return;
  if (state.isGalleryTransitioning) return;

  state.activeIndex = wrapIndex(nextIndex, count);
  render(options);
};

const stepBy = (delta, options = {}) => {
  if (!state.prints.length) return;
  if (state.isGalleryTransitioning) return;
  goToIndex(state.activeIndex + delta, options);
};

const resetDrag = () => {
  state.drag.active = false;
  state.drag.pointerId = null;
  state.drag.offsetPx = 0;
  state.drag.velocityX = 0;
  state.drag.intent = '';
  state.drag.engaged = false;
  if (viewport) viewport.classList.remove('is-dragging');
};

const finishDrag = () => {
  if (!state.drag.active) return;

  const offset = state.drag.offsetPx;
  const velocity = state.drag.velocityX;
  const didEngage = state.drag.engaged;
  const pointerId = state.drag.pointerId;

  try {
    if (viewport && pointerId !== null && viewport.hasPointerCapture(pointerId)) {
      viewport.releasePointerCapture(pointerId);
    }
  } catch (_error) {
    // Ignore release failures.
  }

  resetDrag();

  if (!didEngage) {
    render({ syncUrl: false, scene: false });
    return;
  }

  state.drag.suppressClickUntil = nowMs() + 120;

  const threshold = Math.max(38, state.metrics.step * DRAG_COMMIT_RATIO);
  let direction = 0;

  if (Math.abs(offset) > threshold || Math.abs(velocity) > FLICK_VELOCITY_THRESHOLD) {
    direction = offset > 0 ? -1 : 1;
  }

  if (!direction) {
    render({ syncUrl: false, scene: false });
    return;
  }

  stepBy(direction, { syncUrl: true, scene: false });
};

const bindPointerEvents = () => {
  if (!viewport) return;

  viewport.addEventListener('pointerdown', (event) => {
    if (state.prints.length < 2) return;
    if (state.isGalleryTransitioning) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    state.drag.active = true;
    state.drag.pointerId = event.pointerId;
    state.drag.startX = event.clientX;
    state.drag.startY = event.clientY;
    state.drag.offsetPx = 0;
    state.drag.velocityX = 0;
    state.drag.lastX = event.clientX;
    state.drag.lastTs = nowMs();
    state.drag.intent = '';
    state.drag.engaged = false;

    try {
      viewport.setPointerCapture(event.pointerId);
    } catch (_error) {
      // Ignore capture failures.
    }
  });

  viewport.addEventListener('pointermove', (event) => {
    if (!state.drag.active) return;
    if (event.pointerId !== state.drag.pointerId) return;

    const dx = event.clientX - state.drag.startX;
    const dy = event.clientY - state.drag.startY;

    if (!state.drag.intent) {
      if (Math.abs(dx) < DRAG_ACTIVATION_PX && Math.abs(dy) < DRAG_ACTIVATION_PX) {
        return;
      }
      state.drag.intent = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (state.drag.intent !== 'x') {
        finishDrag();
        return;
      }
      state.drag.engaged = true;
      viewport.classList.add('is-dragging');
    }

    if (state.drag.intent !== 'x') return;

    event.preventDefault();

    const ts = nowMs();
    const dt = Math.max(1, ts - state.drag.lastTs);
    state.drag.velocityX = (event.clientX - state.drag.lastX) / dt;
    state.drag.lastX = event.clientX;
    state.drag.lastTs = ts;
    state.drag.offsetPx = dx;

    render({ syncUrl: false, scene: false });
  });

  viewport.addEventListener('pointerup', (event) => {
    if (!state.drag.active) return;
    if (event.pointerId !== state.drag.pointerId) return;
    finishDrag();
  });

  viewport.addEventListener('pointercancel', () => {
    if (!state.drag.active) return;
    finishDrag();
  });
};

const filterRenderablePrints = async (prints) => {
  if (!Array.isArray(prints) || !prints.length) return [];

  const checks = await Promise.all(
    prints.map(async (print) => {
      const src = normalizeSrc(print?.src || '');
      if (!src) return null;
      const ok = await probeImage(src, 2600, imageProbeCache);
      return ok ? { ...print, src } : null;
    })
  );

  const valid = checks.filter(Boolean);
  return valid.length ? valid : prints.map((print) => ({ ...print, src: normalizeSrc(print?.src || '') }));
};

const applyGallerySelection = async ({
  nextGalleryIndex,
  preferredId = null,
  preferredIndex = null,
  animateSwitch = false,
  switchDirection = 1,
} = {}) => {
  const selectionToken = (state.gallerySelectionToken += 1);
  const shouldAnimateSwitch =
    Boolean(animateSwitch) && state.slides.length > 0 && !state.isGalleryTransitioning;

  if (shouldAnimateSwitch) {
    setGalleryTransitionLock(true);
    resetDrag();
  }

  try {
    if (state.scenes.length && Number.isInteger(nextGalleryIndex)) {
      state.currentGalleryIndex = wrapIndex(nextGalleryIndex, state.scenes.length);
    } else if (!state.scenes.length) {
      state.currentGalleryIndex = 0;
    }

    const scene = getActiveScene();
    const galleryCode = normalizeSceneCode(scene?.code);

    let candidates = state.allPrints.slice();
    if (state.scenes.length) {
      const groupedPrints = filterPrintsForGallery(state.allPrints, galleryCode);
      candidates = groupedPrints.length || state.useStrictGrouping ? groupedPrints : state.allPrints.slice();
    }

    const renderablePromise = filterRenderablePrints(candidates);
    if (shouldAnimateSwitch) {
      await animateSlidesOutward(selectionToken, switchDirection);
    }

    const renderable = await renderablePromise;
    if (selectionToken !== state.gallerySelectionToken) return false;

    if (!renderable.length) {
      if (state.scenes.length > 1) {
        for (let offset = 1; offset < state.scenes.length; offset += 1) {
          const fallbackGalleryIndex = wrapIndex(state.currentGalleryIndex + offset, state.scenes.length);
          const fallbackScene = state.scenes[fallbackGalleryIndex] || null;
          const fallbackCode = normalizeSceneCode(fallbackScene?.code);
          const fallbackGrouped = filterPrintsForGallery(state.allPrints, fallbackCode);
          const fallbackCandidates = fallbackGrouped.length || state.useStrictGrouping
            ? fallbackGrouped
            : state.allPrints.slice();

          const fallbackRenderable = await filterRenderablePrints(fallbackCandidates);
          if (selectionToken !== state.gallerySelectionToken) return false;
          if (!fallbackRenderable.length) continue;

          state.currentGalleryIndex = fallbackGalleryIndex;
          state.activeIndex = resolveActiveIndexForGallery(
            fallbackRenderable,
            preferredId,
            preferredIndex,
            0
          );
          state.prints = fallbackRenderable;
          buildSlides();
          computeMetrics();
          render({ syncUrl: true, scene: true });
          if (shouldAnimateSwitch) {
            await animateSlidesInward(selectionToken, switchDirection);
            render({ syncUrl: false, scene: false });
          }
          return true;
        }
      }

      state.prints = [];
      state.slides = [];
      state.activeIndex = 0;
      if (viewport) viewport.innerHTML = '';
      render({ syncUrl: true, scene: true });
      return false;
    }

    state.activeIndex = resolveActiveIndexForGallery(
      renderable,
      preferredId,
      preferredIndex,
      state.activeIndex
    );

    state.prints = renderable;
    buildSlides();
    computeMetrics();
    render({ syncUrl: true, scene: true });

    if (shouldAnimateSwitch) {
      await animateSlidesInward(selectionToken, switchDirection);
      render({ syncUrl: false, scene: false });
    }
    return true;
  } finally {
    if (shouldAnimateSwitch && selectionToken === state.gallerySelectionToken) {
      setGalleryTransitionLock(false);
      render({ syncUrl: false, scene: false });
    }
  }
};

const switchGalleryClockwise = async () => {
  if (!state.scenes.length) return;
  if (state.isGalleryTransitioning) return;
  const nextGallery = wrapIndex(state.currentGalleryIndex + 1, state.scenes.length);
  const activeId = state.prints[state.activeIndex]?.id || null;
  try {
    await applyGallerySelection({
      nextGalleryIndex: nextGallery,
      preferredId: activeId,
      animateSwitch: true,
      switchDirection: 1,
    });
  } catch (err) {
    if (typeof reportError === 'function') {
      reportError(err, { page: 'gallery-wall', action: 'switch-gallery' });
    }
    setGalleryTransitionLock(false);
  }
};

const bindEvents = () => {
  if (prevButton) {
    prevButton.addEventListener('click', () => {
      stepBy(-1, { syncUrl: true, scene: false });
    });
  }

  if (nextButton) {
    nextButton.addEventListener('click', () => {
      stepBy(1, { syncUrl: true, scene: false });
    });
  }

  if (switchGalleryButton) {
    switchGalleryButton.addEventListener('click', switchGalleryClockwise);
  }

  if (viewport) {
    viewport.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepBy(-1, { syncUrl: true, scene: false });
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepBy(1, { syncUrl: true, scene: false });
      }

      if (event.key === 'Home') {
        event.preventDefault();
        goToIndex(0, { syncUrl: true, scene: false });
      }

      if (event.key === 'End') {
        event.preventDefault();
        goToIndex(state.prints.length - 1, { syncUrl: true, scene: false });
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'g' || event.key === 'G') {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && typeof event.target === 'object') {
        const targetTag = String(event.target.tagName || '').toUpperCase();
        if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;
      }
      event.preventDefault();
      switchGalleryClockwise();
    }
  });

  window.addEventListener('resize', () => {
    computeMetrics();
    render({ syncUrl: false, scene: false });
  });

  bindPointerEvents();
};

const normalizeScenes = (scenes) => {
  if (!Array.isArray(scenes)) return [];

  return scenes
    .map((scene) => {
      const code = normalizeSceneCode(scene?.code || '');
      const name = typeof scene?.name === 'string' && scene.name.trim() ? scene.name.trim() : code || 'Gallery';
      return {
        code,
        name,
        wallImage: normalizeSrc(scene?.wallImage || scene?.wall_image || ''),
        roomPosition: normalizeRoomPosition(scene?.roomPosition, DEFAULT_ROOM_POSITION),
        overlayStart: normalizeCssColor(scene?.overlayStart, DEFAULT_OVERLAY_START),
        overlayEnd: normalizeCssColor(scene?.overlayEnd, DEFAULT_OVERLAY_END),
        spotlightAlpha: clampSpotlightAlpha(scene?.spotlightAlpha, DEFAULT_SPOTLIGHT_ALPHA),
      };
    })
    .filter((scene) => Boolean(scene.wallImage));
};

const init = async () => {
  if (!wallRoot || !frame || !viewport) return;
  viewport.classList.add('is-initial-load');

  try {
    if (typeof getGalleryScenes === 'function') {
      const scenes = await getGalleryScenes();
      state.scenes = normalizeScenes(scenes);
    }
  } catch (err) {
    if (typeof reportError === 'function') {
      reportError(err, { page: 'gallery-wall', action: 'load-scenes' });
    }
  }

  try {
    if (typeof getPrints !== 'function') {
      throw new Error('Print loader unavailable.');
    }

    const result = await getPrints();
    const loadedPrints = Array.isArray(result?.prints) ? result.prints : [];
    if (!loadedPrints.length) {
      throw new Error('No prints available.');
    }

    const normalizedPrints = loadedPrints
      .map((print) => ({
        ...print,
        src: normalizeSrc(print?.src || ''),
      }))
      .filter((print) => Boolean(print.src));

    const portfolioPrints = normalizedPrints.filter(isPortfolioPrint);
    state.allPrints = portfolioPrints.length ? portfolioPrints : normalizedPrints;
    state.useStrictGrouping = hasGalleryAssignments(state.allPrints);

    state.currentGalleryIndex = resolveStartGalleryIndex(state.allPrints);

    bindEvents();

    const didSelectGallery = await applyGallerySelection({
      nextGalleryIndex: state.currentGalleryIndex,
      preferredId: typeof getParamString === 'function' ? getParamString('id') : null,
      preferredIndex: typeof getParamInt === 'function' ? getParamInt('i') : null,
    });

    if (!didSelectGallery) {
      throw new Error('No renderable portfolio images.');
    }

    await runInitialEntrance();

    if (AUTO_PLAY_ENABLED) {
      // Intentionally off for current requested behavior.
    }
  } catch (err) {
    if (viewport) {
      viewport.classList.remove('is-initial-load');
    }
    setGalleryTransitionLock(false);
    if (typeof reportError === 'function') {
      reportError(err, { page: 'gallery-wall', action: 'init' });
    }
    showError('Unable to load the portfolio carousel right now.');
  }
};

init();
