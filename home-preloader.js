(() => {
  const root = document.documentElement;
  const preloader = document.querySelector('[data-home-preloader]');
  const preloaderImageEls = Array.from(preloader?.querySelectorAll('.home-preloader__thumb img') || []);
  const preloaderBrandEl = preloader?.querySelector('.home-preloader__brand') || null;
  const shouldShow = root.classList.contains('home-preloader-pending');
  const PRELOADER_IMG_CACHE_KEY = 'ds_preloader_images';
  const BRAND_TYPING_DELAY_MS = 180;
  const BRAND_TYPING_CHAR_MS = 142;

  if (!preloader) return;

  const MIN_VISIBLE_MS = 2100;
  const EXIT_MS = 560;
  const FAILSAFE_MS = 5400;
  const startedAt = performance.now();
  let closed = false;

  const normalizeImages = (value) => {
    if (!Array.isArray(value)) return [];
    return value
      .slice(0, 5)
      .map((url) => String(url || '').trim())
      .filter(Boolean);
  };

  const applyImages = (urls) => {
    if (!preloaderImageEls.length) return;
    const safeUrls = normalizeImages(urls);
    if (!safeUrls.length) return;

    for (let i = 0; i < preloaderImageEls.length; i += 1) {
      const next = safeUrls[i];
      if (!next) continue;
      preloaderImageEls[i].src = next;
    }
  };

  const readCachedImages = () => {
    try {
      const raw = window.localStorage.getItem(PRELOADER_IMG_CACHE_KEY);
      if (!raw) return [];
      return normalizeImages(JSON.parse(raw));
    } catch (_error) {
      return [];
    }
  };

  const writeCachedImages = (urls) => {
    try {
      const safeUrls = normalizeImages(urls);
      if (!safeUrls.length) return;
      window.localStorage.setItem(PRELOADER_IMG_CACHE_KEY, JSON.stringify(safeUrls));
    } catch (_error) {
      // ignore
    }
  };

  const applyImagesFromSettings = (settings) => {
    const urls = normalizeImages(settings?.preloader_images);
    if (!urls.length) return;
    applyImages(urls);
    writeCachedImages(urls);
  };

  const waitForDSCore = (timeoutMs = 1400) =>
    new Promise((resolve) => {
      if (window.DSCore) {
        resolve(window.DSCore);
        return;
      }

      const startedAtMs = Date.now();
      const poll = () => {
        if (window.DSCore) {
          resolve(window.DSCore);
          return;
        }

        if (Date.now() - startedAtMs >= timeoutMs) {
          resolve(null);
          return;
        }

        window.setTimeout(poll, 40);
      };

      poll();
    });

  const syncImagesFromSettings = async () => {
    try {
      const dsCore = await waitForDSCore();
      if (typeof dsCore?.getSiteSettings !== 'function') return;
      const siteSettings = await dsCore.getSiteSettings();
      applyImagesFromSettings(siteSettings);
    } catch (_error) {
      // ignore
    }
  };

  applyImages(readCachedImages());
  syncImagesFromSettings();

  const typeBrandText = () =>
    new Promise((resolve) => {
      if (!preloaderBrandEl) {
        resolve();
        return;
      }

      const fullText = String(preloaderBrandEl.textContent || '').trim();
      if (!fullText) {
        resolve();
        return;
      }

      const typedTextEl = document.createElement('span');
      typedTextEl.className = 'home-preloader__brand-typed';
      typedTextEl.setAttribute('aria-hidden', 'true');

      const cursorEl = document.createElement('span');
      cursorEl.className = 'home-preloader__brand-cursor';
      cursorEl.setAttribute('aria-hidden', 'true');
      cursorEl.textContent = '|';

      preloaderBrandEl.textContent = '';
      preloaderBrandEl.appendChild(typedTextEl);
      preloaderBrandEl.appendChild(cursorEl);
      preloaderBrandEl.setAttribute('aria-label', fullText);

      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        typedTextEl.textContent = fullText;
        preloaderBrandEl.classList.add('is-typed');
        resolve();
        return;
      }

      let index = 0;
      const tick = () => {
        index += 1;
        typedTextEl.textContent = fullText.slice(0, index);
        if (index >= fullText.length) {
          preloaderBrandEl.classList.add('is-typed');
          resolve();
          return;
        }
        window.setTimeout(tick, BRAND_TYPING_CHAR_MS);
      };

      window.setTimeout(tick, BRAND_TYPING_DELAY_MS);
    });

  const brandTypedPromise = shouldShow ? typeBrandText() : Promise.resolve();
  const safeBrandTypedPromise = brandTypedPromise.catch(() => {});

  if (!shouldShow) return;

  const closePreloader = () => {
    if (closed) return;
    closed = true;

    const elapsed = performance.now() - startedAt;
    const waitMs = Math.max(0, MIN_VISIBLE_MS - elapsed);

    window.setTimeout(() => {
      preloader.classList.add('is-leaving');

      window.setTimeout(() => {
        root.classList.remove('home-preloader-pending');
        preloader.setAttribute('hidden', 'hidden');
      }, EXIT_MS);
    }, waitMs);
  };

  const queueCloseWhenReady = () => {
    if (document.readyState === 'complete') {
      closePreloader();
      return;
    }
    window.addEventListener('load', closePreloader, { once: true });
  };

  safeBrandTypedPromise.then(queueCloseWhenReady);

  // Fallback in case load does not fire as expected.
  safeBrandTypedPromise.then(() => {
    window.setTimeout(closePreloader, FAILSAFE_MS);
  });
})();
