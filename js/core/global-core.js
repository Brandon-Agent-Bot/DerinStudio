(() => {
  const BASE_CONFIG = Object.freeze({
    STORAGE_KEY_CART: 'ds_cart',
    RATE_CENTS_PER_SQIN: 42,
    DEFAULT_CURRENCY: 'USD',
    API_BASE: '',
    // WordPress-first bootstrap source; falls back to local JSON if unavailable.
    PUBLIC_BOOTSTRAP_ENDPOINT: '/wordpress/?rest_route=/derinstudio/v1/bootstrap',
    SETTINGS_JSON_URL: 'settings.json',
    PRINTS_JSON_URL: 'prints.json',
    FALLBACK_GLOBAL: 'PRINTS_DATA',
    CONTACT_ENDPOINT: '/wordpress/?rest_route=/derinstudio/v1/inquiries',
    BOOKING_ENDPOINT: '/wordpress/?rest_route=/derinstudio/v1/bookings',
    CHECKOUT_MODE: 'redirect',
    CHECKOUT_SESSION_ENDPOINT: '',
    CHECKOUT_PAYMENT_INTENT_ENDPOINT: '',
    STRIPE_PUBLISHABLE_KEY: '',
    SIZES: {
      standard: [
        { w: 12, h: 18, label: '12×18' },
        { w: 16, h: 20, label: '16×20' },
        { w: 20, h: 30, label: '20×30' },
        { w: 24, h: 36, label: '24×36' },
      ],
      portrait: [
        { w: 6, h: 9, label: '6×9' },
        { w: 8, h: 12, label: '8×12' },
      ],
      pano: [
        { w: 5, h: 15, label: '5×15' },
        { w: 8, h: 24, label: '8×24' },
        { w: 12, h: 36, label: '12×36' },
      ],
    },
    GALLERY_SCENES: [
      {
        code: 'G1',
        name: 'G1 - City',
        wallImage: 'gallery_wall/g1/img-g1-001.jpg?v=20260217-galleries',
        roomPosition: 'center',
        overlayStart: 'rgba(6, 10, 16, 0.08)',
        overlayEnd: 'rgba(6, 10, 16, 0.34)',
        spotlightAlpha: 0.26,
      },
      {
        code: 'G2',
        name: 'G2 - Nature',
        wallImage: 'gallery_wall/g2/img-g2-001.jpg?v=20260217-galleries',
        roomPosition: 'center',
        overlayStart: 'rgba(6, 10, 16, 0.08)',
        overlayEnd: 'rgba(6, 10, 16, 0.34)',
        spotlightAlpha: 0.26,
      },
      {
        code: 'G3',
        name: 'G3 - Life',
        wallImage: 'gallery_wall/g3/img-g3-001.jpg?v=20260217-galleries',
        roomPosition: 'center',
        overlayStart: 'rgba(6, 10, 16, 0.08)',
        overlayEnd: 'rgba(6, 10, 16, 0.34)',
        spotlightAlpha: 0.26,
      },
      {
        code: 'G4',
        name: 'G4 - Motion',
        wallImage: 'gallery_wall/g4/img-g4-001.jpg?v=20260217-galleries',
        roomPosition: 'center',
        overlayStart: 'rgba(6, 10, 16, 0.08)',
        overlayEnd: 'rgba(6, 10, 16, 0.34)',
        spotlightAlpha: 0.26,
      },
    ],
  });
  const runtimeConfig =
    window.CONFIG && typeof window.CONFIG === 'object' ? window.CONFIG : {};
  const CONFIG = {
    ...BASE_CONFIG,
    ...runtimeConfig,
    SIZES:
      runtimeConfig.SIZES && typeof runtimeConfig.SIZES === 'object'
        ? runtimeConfig.SIZES
        : BASE_CONFIG.SIZES,
    GALLERY_SCENES: Array.isArray(runtimeConfig.GALLERY_SCENES)
      ? runtimeConfig.GALLERY_SCENES
      : BASE_CONFIG.GALLERY_SCENES,
  };
  window.CONFIG = CONFIG;

  const DEFAULT_SITE_SETTINGS = Object.freeze({
    studio_email: 'thederinstudio@gmail.com',
    phone: '',
    location: '',
    booking_cta: 'Book a Session',
    instagram_url: 'https://www.instagram.com/derincamera/',
    footer_text: '@2026 DerinStudio',
    privacy_text: '',
    legal_text: '',
    hours_by_day: [],
    preloader_images: [],
  });

  const DEFAULT_STORE_CONFIG = Object.freeze({
    rateCentsPerSqIn: CONFIG.RATE_CENTS_PER_SQIN,
    sizes: CONFIG.SIZES,
    freeShippingThresholdCents: 10000,
    shippingMethods: [],
  });

  const clampInt = (value, min, max) => {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return min;
    if (parsed < min) return min;
    if (parsed > max) return max;
    return parsed;
  };

  const toCentsFromSqIn = (size, rateCentsPerSqIn) => {
    const w = Number(size?.w) || 0;
    const h = Number(size?.h) || 0;
    const rate = Number(rateCentsPerSqIn) || 0;
    return Math.max(0, Math.round(Math.max(0, w * h) * rate));
  };

  const formatMoney = (cents, currency = 'USD') => {
    const safeCents = Math.round(Number(cents) || 0);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeCents / 100);
  };

  const reportError = (err, context = {}) => {
    try {
      console.error('[derinstudio]', context, err);
    } catch (_error) {
      // ignore
    }
    return 'Something went wrong. Please try again.';
  };

  const setStatusMessage = (elOrSelector, message, type = 'info') => {
    try {
      const el =
        typeof elOrSelector === 'string'
          ? document.querySelector(elOrSelector)
          : elOrSelector || null;
      if (!el) return null;

      const nextType = type === 'error' ? 'error' : type === 'success' ? 'success' : 'info';
      el.textContent = message || '';
      el.dataset.statusType = nextType;
      el.classList.add('status-message');
      el.classList.remove('status-message--error', 'status-message--success', 'status-message--info');
      el.classList.add(`status-message--${nextType}`);
      return el;
    } catch (_error) {
      return null;
    }
  };

  const getQueryParams = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const out = {};
      params.forEach((value, key) => {
        out[key] = value;
      });
      return out;
    } catch (_error) {
      return {};
    }
  };

  const getParamString = (name) => {
    try {
      const value = new URLSearchParams(window.location.search).get(name);
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed || null;
    } catch (_error) {
      return null;
    }
  };

  const getParamInt = (name) => {
    const raw = getParamString(name);
    if (raw === null) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isInteger(parsed) ? parsed : null;
  };

  const setQueryParams = (obj, options = {}) => {
    try {
      const replace = options.replace !== false;
      const url = new URL(window.location.href);

      Object.entries(obj || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') {
          url.searchParams.delete(key);
        } else {
          url.searchParams.set(key, String(value));
        }
      });

      if (replace) {
        window.history.replaceState({}, '', url);
      } else {
        window.history.pushState({}, '', url);
      }
      return url;
    } catch (_error) {
      return null;
    }
  };

  const normalizePathname = (value) => {
    if (typeof value !== 'string') return '/';
    let pathname = value.trim() || '/';
    if (!pathname.startsWith('/')) pathname = `/${pathname}`;
    pathname = pathname.replace(/\/{2,}/g, '/');
    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, '');
    }
    return pathname || '/';
  };

  const resolvePrimaryNavPath = (pathname) => {
    const normalized = normalizePathname(pathname);
    if (normalized === '/' || normalized === '/portfolio' || normalized === '/index.html') {
      return '/';
    }
    if (
      normalized === '/gallery' ||
      normalized === '/store' ||
      normalized === '/gallery-wall.html' ||
      normalized === '/store.html'
    ) {
      return '/gallery';
    }
    if (
      normalized === '/info' ||
      normalized === '/contact' ||
      normalized === '/checkout' ||
      normalized === '/policies' ||
      normalized === '/contact.html' ||
      normalized === '/checkout.html' ||
      normalized === '/policies.html'
    ) {
      return '/info';
    }
    return normalized;
  };

  const applyPrimaryNavState = () => {
    const navLinks = Array.from(document.querySelectorAll('.site-nav .site-nav__link[href]'));
    if (!navLinks.length) return;

    const normalizedPath = normalizePathname(window.location.pathname || '/');
    const suppressActiveState =
      normalizedPath === '/checkout' ||
      normalizedPath === '/checkout.html' ||
      document.body?.classList.contains('checkout-page');

    if (suppressActiveState) {
      navLinks.forEach((link) => {
        link.classList.remove('is-active');
        link.removeAttribute('aria-current');
      });
      return;
    }

    const currentPath = resolvePrimaryNavPath(window.location.pathname || '/');

    navLinks.forEach((link) => {
      let hrefPath = '/';
      try {
        hrefPath = new URL(link.getAttribute('href') || '/', window.location.origin).pathname;
      } catch (_error) {
        hrefPath = link.getAttribute('href') || '/';
      }

      const targetPath = resolvePrimaryNavPath(hrefPath);
      const isActive = targetPath === currentPath;

      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  const ensureValidId = (prints, id) => {
    if (!Array.isArray(prints) || !id) return null;
    const safeId = String(id).trim();
    if (!safeId) return null;
    return prints.find((print) => print && print.id === safeId) || null;
  };

  const normalizePrintSrc = (src) => {
    if (typeof src !== 'string') return '';
    const trimmed = src.trim();
    if (!trimmed) return '';
    if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;

    let normalized = trimmed.replace(/^\.\//, '');
    normalized = normalized.replace(/^\/+/, '');
    normalized = normalized.replace(/^(\.\.\/)+/, '');
    normalized = normalized.replace(/\.(jpe?g|png|webp|gif|avif|svg)$/i, (ext) => ext.toLowerCase());

    if (!normalized) return '';

    try {
      if (typeof window === 'undefined' || !window.location) {
        return `/${normalized}`;
      }

      if (window.location.protocol === 'file:') {
        return new URL(normalized, new URL('./', window.location.href)).toString();
      }

      return new URL(`/${normalized}`, window.location.origin).toString();
    } catch (_error) {
      return `/${normalized}`;
    }
  };

  let printsCache = null;
  let printsSource = null;
  let printsPromise = null;
  let staticSettingsCache = null;
  let staticSettingsPromise = null;
  let publicBootstrapCache = null;
  let publicBootstrapPromise = null;

  const getBootstrapEndpointCandidates = () => {
    const configured = String(CONFIG.PUBLIC_BOOTSTRAP_ENDPOINT || '').trim();
    const candidates = [];

    if (configured) {
      candidates.push(configured);
    }

    // cPanel/WordPress installs sometimes expose REST only through rest_route query mode.
    const fallbackEndpoints = [
      '/wordpress/?rest_route=/derinstudio/v1/bootstrap',
      '/wordpress/index.php?rest_route=/derinstudio/v1/bootstrap',
    ];

    fallbackEndpoints.forEach((endpoint) => {
      if (!endpoint) return;
      if (candidates.includes(endpoint)) return;
      candidates.push(endpoint);
    });

    return candidates;
  };

  const fetchJson = async (url) => {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });

    if (!response.ok) {
      const err = new Error(`Request failed for ${url} (${response.status})`);
      err.status = response.status;
      err.url = url;
      throw err;
    }

    return response.json();
  };

  const normalizeGalleryScenes = (groups) => {
    if (!Array.isArray(groups) || !groups.length) return CONFIG.GALLERY_SCENES;
    return groups
      .map((group) => {
        const code =
          typeof group?.code === 'string' && group.code.trim() ? group.code.trim().toUpperCase() : '';
        const name =
          typeof group?.name === 'string' && group.name.trim()
            ? group.name.trim()
            : code
              ? code
              : 'Gallery';
        return {
          code,
          name,
          wallImage: normalizePrintSrc(group?.wallImage || group?.wall_image || ''),
          roomPosition: 'center',
          overlayStart:
            typeof group?.overlayStart === 'string' && group.overlayStart.trim()
              ? group.overlayStart.trim()
              : typeof group?.overlay_start === 'string' && group.overlay_start.trim()
                ? group.overlay_start.trim()
                : 'rgba(6, 10, 16, 0.08)',
          overlayEnd:
            typeof group?.overlayEnd === 'string' && group.overlayEnd.trim()
              ? group.overlayEnd.trim()
              : typeof group?.overlay_end === 'string' && group.overlay_end.trim()
                ? group.overlay_end.trim()
                : 'rgba(6, 10, 16, 0.34)',
          spotlightAlpha: Number(group?.spotlightAlpha || group?.spotlight_alpha || 0.26) || 0.26,
        };
      })
      .filter((group) => group.wallImage);
  };

  const normalizeStoreSizes = (value) => {
    if (!value || typeof value !== 'object') {
      return CONFIG.SIZES;
    }

    const normalizeBucket = (input, fallback) => {
      if (!Array.isArray(input)) return fallback;
      const items = input
        .map((size) => ({
          w: Number(size?.w) || 0,
          h: Number(size?.h) || 0,
          label: typeof size?.label === 'string' ? size.label.trim() : '',
        }))
        .filter((size) => size.w > 0 && size.h > 0 && size.label);
      return items.length ? items : fallback;
    };

    return {
      standard: normalizeBucket(value.standard, CONFIG.SIZES.standard),
      portrait: normalizeBucket(value.portrait, CONFIG.SIZES.portrait),
      pano: normalizeBucket(value.pano, CONFIG.SIZES.pano),
    };
  };

  const normalizeBootstrapPayload = (rawPayload) => {
    const payload = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};

    const siteSettings =
      payload?.site_settings && typeof payload.site_settings === 'object'
        ? payload.site_settings
        : payload?.siteSettings && typeof payload.siteSettings === 'object'
          ? payload.siteSettings
          : DEFAULT_SITE_SETTINGS;

    const storeSettings =
      payload?.store_settings && typeof payload.store_settings === 'object'
        ? payload.store_settings
        : payload?.storeSettings && typeof payload.storeSettings === 'object'
          ? payload.storeSettings
          : null;

    const galleryGroups = Array.isArray(payload?.gallery_groups)
      ? payload.gallery_groups
      : Array.isArray(payload?.galleryGroups)
        ? payload.galleryGroups
        : [];

    const artworks = Array.isArray(payload?.artworks)
      ? payload.artworks
      : Array.isArray(payload?.prints)
        ? payload.prints
        : [];

    return {
      ok: payload?.ok !== false,
      site_settings: siteSettings || DEFAULT_SITE_SETTINGS,
      store_settings: storeSettings,
      gallery_groups: galleryGroups,
      artworks,
    };
  };

  const getStaticSettings = async () => {
    if (staticSettingsCache) return staticSettingsCache;

    if (!staticSettingsPromise) {
      staticSettingsPromise = (async () => {
        try {
          const payload = await fetchJson(CONFIG.SETTINGS_JSON_URL);
          staticSettingsCache = payload && typeof payload === 'object' ? payload : {};
          return staticSettingsCache;
        } catch (_error) {
          staticSettingsCache = {};
          return staticSettingsCache;
        }
      })();
    }

    return staticSettingsPromise;
  };

  const getPublicBootstrap = async () => {
    if (publicBootstrapCache) return publicBootstrapCache;

    if (!publicBootstrapPromise) {
      publicBootstrapPromise = (async () => {
        const apiBootstrapEndpoints = getBootstrapEndpointCandidates();
        for (let i = 0; i < apiBootstrapEndpoints.length; i += 1) {
          const endpoint = apiBootstrapEndpoints[i];
          try {
            const apiPayload = await fetchJson(endpoint);
            publicBootstrapCache = normalizeBootstrapPayload(apiPayload);
            return publicBootstrapCache;
          } catch (_apiError) {
            // Try the next endpoint candidate.
          }
        }

        const staticSettings = await getStaticSettings();
        publicBootstrapCache = normalizeBootstrapPayload(staticSettings);
        return publicBootstrapCache;
      })();
    }

    return publicBootstrapPromise;
  };

  const getSiteSettings = async () => {
    const bootstrap = await getPublicBootstrap();
    if (bootstrap?.site_settings && typeof bootstrap.site_settings === 'object') {
      return bootstrap.site_settings;
    }
    return DEFAULT_SITE_SETTINGS;
  };

  const applySiteSettings = (settings) => {
    if (!settings || typeof settings !== 'object') return;

    const email = String(settings.studio_email || '').trim();
    const phone = String(settings.phone || '').trim();
    const location = String(settings.location || '').trim();
    const bookingCta = String(settings.booking_cta || '').trim();
    const instagramUrl = String(settings.instagram_url || '').trim();
    const footerText = String(settings.footer_text || '').trim();
    const privacyText = String(settings.privacy_text || '').trim();
    const legalText = String(settings.legal_text || '').trim();

    document.querySelectorAll('[data-site-email-link]').forEach((node) => {
      if (email) node.setAttribute('href', `mailto:${email}`);
    });
    document.querySelectorAll('[data-site-email-text]').forEach((node) => {
      if (email) node.textContent = email;
    });

    document.querySelectorAll('[data-site-phone-link]').forEach((node) => {
      if (!phone) return;
      const numeric = phone.replace(/[^\d+]/g, '');
      if (numeric) node.setAttribute('href', `tel:${numeric}`);
    });
    document.querySelectorAll('[data-site-phone-text]').forEach((node) => {
      if (phone) node.textContent = phone;
    });

    document.querySelectorAll('[data-site-location]').forEach((node) => {
      if (location) node.textContent = location;
    });

    document.querySelectorAll('[data-site-booking-cta]').forEach((node) => {
      if (bookingCta) node.textContent = bookingCta;
    });

    document.querySelectorAll('[data-site-instagram-link]').forEach((node) => {
      if (instagramUrl) node.setAttribute('href', instagramUrl);
    });

    document.querySelectorAll('[data-site-footer-text]').forEach((node) => {
      if (footerText) node.textContent = footerText;
    });

    document.querySelectorAll('[data-site-privacy-text]').forEach((node) => {
      if (privacyText) node.textContent = privacyText;
    });

    document.querySelectorAll('[data-site-legal-text]').forEach((node) => {
      if (legalText) node.textContent = legalText;
    });

    document.querySelectorAll('[data-site-privacy-section]').forEach((section) => {
      section.hidden = !privacyText;
    });

    document.querySelectorAll('[data-site-legal-section]').forEach((section) => {
      section.hidden = !legalText;
    });

    const hoursContainer = document.querySelector('[data-site-hours]');
    if (hoursContainer && Array.isArray(settings.hours_by_day)) {
      const lines = settings.hours_by_day
        .map((entry) => {
          const day = typeof entry?.day === 'string' ? entry.day.trim() : '';
          const hours = typeof entry?.hours === 'string' ? entry.hours.trim() : '';
          if (!day && !hours) return null;
          return day && hours ? `${day} · ${hours}` : day || hours;
        })
        .filter(Boolean);

      if (lines.length) {
        hoursContainer.innerHTML = '';
        lines.forEach((line, index) => {
          if (index > 0) {
            hoursContainer.appendChild(document.createElement('br'));
          }
          const strong = document.createElement('strong');
          strong.textContent = line;
          hoursContainer.appendChild(strong);
        });
      }
    }
  };

  const getStoreConfig = async () => {
    const bootstrap = await getPublicBootstrap();
    const storeSettings = bootstrap?.store_settings || null;
    if (!storeSettings || typeof storeSettings !== 'object') {
      return {
        rateCentsPerSqIn: DEFAULT_STORE_CONFIG.rateCentsPerSqIn,
        sizes: DEFAULT_STORE_CONFIG.sizes,
        freeShippingThresholdCents: DEFAULT_STORE_CONFIG.freeShippingThresholdCents,
        shippingMethods: DEFAULT_STORE_CONFIG.shippingMethods,
      };
    }

    const shippingMethods = Array.isArray(storeSettings?.shipping_methods)
      ? storeSettings.shipping_methods
      : Array.isArray(storeSettings?.shippingMethods)
        ? storeSettings.shippingMethods
        : DEFAULT_STORE_CONFIG.shippingMethods;

    return {
      rateCentsPerSqIn:
        Number(storeSettings?.rate_per_sq_in || storeSettings?.rateCentsPerSqIn) ||
        DEFAULT_STORE_CONFIG.rateCentsPerSqIn,
      sizes: normalizeStoreSizes(storeSettings?.size_presets || storeSettings?.sizes),
      freeShippingThresholdCents:
        Number(storeSettings?.free_shipping_threshold || storeSettings?.freeShippingThresholdCents) ||
        DEFAULT_STORE_CONFIG.freeShippingThresholdCents,
      shippingMethods,
    };
  };

  const getGalleryScenes = async () => {
    const bootstrap = await getPublicBootstrap();
    const scenes = normalizeGalleryScenes(bootstrap?.gallery_groups || []);
    return scenes.length ? scenes : CONFIG.GALLERY_SCENES;
  };

  const normalizePrint = (print, index) => {
    const safe = print && typeof print === 'object' ? { ...print } : {};
    const id = typeof safe.id === 'string' && safe.id.trim() ? safe.id.trim() : `print-${index}`;
    return {
      ...safe,
      id,
      title: typeof safe.title === 'string' ? safe.title : id,
      alt: typeof safe.alt === 'string' ? safe.alt : typeof safe.title === 'string' ? safe.title : id,
      src: normalizePrintSrc(safe.src || ''),
    };
  };

  const normalizePrints = (prints) => {
    if (!Array.isArray(prints)) return [];
    return prints.map((print, index) => normalizePrint(print, index));
  };

  const readFallbackGlobal = () => {
    try {
      const value = window?.[CONFIG.FALLBACK_GLOBAL];
      if (!Array.isArray(value)) return null;
      return normalizePrints(value);
    } catch (_error) {
      return null;
    }
  };

  const fetchPrintsJson = async () => {
    const response = await fetch(CONFIG.PRINTS_JSON_URL, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to load ${CONFIG.PRINTS_JSON_URL} (${response.status})`);
    }

    const payload = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('prints.json payload was not an array');
    }

    return normalizePrints(payload);
  };

  const fetchPrintsFromBootstrap = async () => {
    const bootstrap = await getPublicBootstrap();

    const rawArtworks = Array.isArray(bootstrap?.artworks)
      ? bootstrap.artworks
      : Array.isArray(bootstrap?.prints)
        ? bootstrap.prints
        : [];
    return normalizePrints(rawArtworks);
  };

  const getPrints = async () => {
    if (printsCache && printsSource) {
      return { prints: printsCache, source: printsSource };
    }

    if (!printsPromise) {
      printsPromise = (async () => {
        try {
          const bootstrapPrints = await fetchPrintsFromBootstrap();
          if (bootstrapPrints.length) {
            printsCache = bootstrapPrints;
            printsSource = 'bootstrap';
            return { prints: printsCache, source: printsSource };
          }
        } catch (_bootstrapError) {
          // Fall through to static sources.
        }

        try {
          const jsonPrints = await fetchPrintsJson();
          if (jsonPrints.length) {
            printsCache = jsonPrints;
            printsSource = 'json';
            return { prints: printsCache, source: printsSource };
          }
        } catch (_error) {
          const fallback = readFallbackGlobal();
          if (fallback && fallback.length) {
            printsCache = fallback;
            printsSource = 'fallback';
            return { prints: printsCache, source: printsSource };
          }
          throw _error;
        }

        const fallback = readFallbackGlobal();
        if (fallback && fallback.length) {
          printsCache = fallback;
          printsSource = 'fallback';
          return { prints: printsCache, source: printsSource };
        }

        throw new Error('No prints available.');
      })();
    }

    return printsPromise;
  };

  const getPrintById = (prints, id) => {
    if (!Array.isArray(prints) || !id) return null;
    return prints.find((print) => print && print.id === id) || null;
  };

  const orientationCache = new Map();
  const ORIENTATION_TIMEOUT_MS = 2600;

  const getImageOrientation = (src) => {
    const normalizedSrc = normalizePrintSrc(src);
    if (!normalizedSrc) return Promise.resolve('square');
    if (orientationCache.has(normalizedSrc)) {
      return orientationCache.get(normalizedSrc);
    }

    const orientationPromise = new Promise((resolve) => {
      try {
        if (typeof Image === 'undefined') {
          resolve('square');
          return;
        }

        const img = new Image();
        let didFinish = false;
        const timeout = window.setTimeout(() => {
          if (didFinish) return;
          didFinish = true;
          resolve('square');
        }, ORIENTATION_TIMEOUT_MS);

        const finish = () => {
          if (didFinish) return;
          didFinish = true;
          window.clearTimeout(timeout);

          const w = Number(img.naturalWidth) || 0;
          const h = Number(img.naturalHeight) || 0;
          if (!w || !h || w === h) {
            resolve('square');
            return;
          }
          resolve(w > h ? 'landscape' : 'portrait');
        };

        img.onload = finish;
        img.onerror = finish;
        img.src = normalizedSrc;
        if (img.complete && img.naturalWidth && img.naturalHeight) {
          finish();
        }
      } catch (_error) {
        resolve('square');
      }
    });

    orientationCache.set(normalizedSrc, orientationPromise);
    return orientationPromise;
  };

  const isLandscape = async (print) => {
    const candidates = [
      [print?.width, print?.height],
      [print?.w, print?.h],
      [print?.dimensions?.w, print?.dimensions?.h],
      [print?.dimensions?.width, print?.dimensions?.height],
    ];

    for (let i = 0; i < candidates.length; i += 1) {
      const w = Number(candidates[i][0]) || 0;
      const h = Number(candidates[i][1]) || 0;
      if (w > 0 && h > 0) return w > h;
    }

    const orientation = await getImageOrientation(print?.src || '');
    return orientation === 'landscape';
  };

  const MAX_QTY = 99;
  const cartMap = new Map();
  let hasLoadedCart = false;

  const normalizeSizeLabel = (label, w, h) => {
    if (typeof label === 'string' && label.trim()) {
      return label.replace(/\s*[xX]\s*/g, '×').trim();
    }
    if (w > 0 && h > 0) return `${w}×${h}`;
    return '';
  };

  const parseSizeFromString = (value) => {
    if (typeof value !== 'string') return { w: 0, h: 0, label: '' };
    const match = value.match(/(\d+)\s*[xX×]\s*(\d+)/);
    const w = Number(match?.[1]) || 0;
    const h = Number(match?.[2]) || 0;
    return { w, h, label: normalizeSizeLabel(value, w, h) };
  };

  const normalizeSize = (size) => {
    if (!size) return { w: 0, h: 0, label: '' };
    if (typeof size === 'string') return parseSizeFromString(size);
    const w = Number(size.w) || 0;
    const h = Number(size.h) || 0;
    return { w, h, label: normalizeSizeLabel(size.label, w, h) };
  };

  const normalizeUnitPriceCents = (item) => {
    const provided = Number(item?.unit_price_cents);
    if (Number.isFinite(provided)) return Math.max(0, Math.round(provided));

    const legacyPrice = Number(item?.price);
    if (Number.isFinite(legacyPrice)) return Math.max(0, Math.round(legacyPrice * 100));

    return 0;
  };

  const toKey = (item) => `${item.id || ''}|${item.size?.label || ''}`;

  const normalizeCartItem = (item) => {
    const size = normalizeSize(item?.size);
    const normalized = {
      id: typeof item?.id === 'string' ? item.id.trim() : '',
      title: typeof item?.title === 'string' ? item.title : '',
      src: normalizePrintSrc(item?.src || ''),
      size,
      unit_price_cents: normalizeUnitPriceCents(item),
      qty: clampInt(item?.qty ?? 1, 1, MAX_QTY),
    };

    if (!normalized.size.label && normalized.size.w && normalized.size.h) {
      normalized.size.label = `${normalized.size.w}×${normalized.size.h}`;
    }

    return normalized;
  };

  const getSerializableItems = () => Array.from(cartMap.values()).map((item) => ({ ...item }));

  const getCartState = () => {
    if (!hasLoadedCart) loadCart();

    const items = Array.from(cartMap.entries()).map(([key, item]) => ({ key, ...item }));
    const subtotal_cents = items.reduce(
      (sum, item) => sum + item.unit_price_cents * (Number(item.qty) || 0),
      0
    );

    return { items, subtotal_cents };
  };

  const dispatchCartChanged = () => {
    try {
      window.dispatchEvent(new CustomEvent('cart:changed', { detail: getCartState() }));
    } catch (_error) {
      // ignore
    }
  };

  const writeCartStorage = () => {
    try {
      localStorage.setItem(CONFIG.STORAGE_KEY_CART, JSON.stringify(getSerializableItems()));
    } catch (err) {
      reportError(err, { page: 'cart-store', action: 'save' });
    }
  };

  const replaceCartItems = (items) => {
    cartMap.clear();

    (Array.isArray(items) ? items : []).forEach((rawItem) => {
      const item = normalizeCartItem(rawItem);
      if (!item.id) return;

      const key = toKey(item);
      if (!key) return;

      const existing = cartMap.get(key);
      if (existing) {
        existing.qty = clampInt(existing.qty + item.qty, 1, MAX_QTY);
        return;
      }

      cartMap.set(key, item);
    });
  };

  const loadCart = () => {
    let parsed = [];

    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEY_CART);
      const payload = raw ? JSON.parse(raw) : [];
      parsed = Array.isArray(payload) ? payload : [];
    } catch (err) {
      reportError(err, { page: 'cart-store', action: 'load' });
    }

    replaceCartItems(parsed);
    hasLoadedCart = true;
    return getCartState();
  };

  const saveCart = () => {
    if (!hasLoadedCart) loadCart();
    writeCartStorage();
    return getCartState();
  };

  const addCartItem = (item) => {
    if (!hasLoadedCart) loadCart();

    const normalized = normalizeCartItem(item);
    if (!normalized.id) return getCartState();

    const key = toKey(normalized);
    const existing = cartMap.get(key);

    if (existing) {
      existing.qty = clampInt(existing.qty + normalized.qty, 1, MAX_QTY);
    } else {
      cartMap.set(key, normalized);
    }

    saveCart();
    dispatchCartChanged();
    return getCartState();
  };

  const removeCartKey = (key) => {
    if (!hasLoadedCart) loadCart();
    cartMap.delete(key);
    saveCart();
    dispatchCartChanged();
    return getCartState();
  };

  const setCartQty = (key, qty) => {
    if (!hasLoadedCart) loadCart();
    const existing = cartMap.get(key);
    if (!existing) return getCartState();

    const nextQty = clampInt(qty, 0, MAX_QTY);
    if (nextQty <= 0) {
      cartMap.delete(key);
    } else {
      existing.qty = nextQty;
    }

    saveCart();
    dispatchCartChanged();
    return getCartState();
  };

  const incCart = (key) => {
    const item = cartMap.get(key);
    if (!item) return getCartState();
    return setCartQty(key, (Number(item.qty) || 1) + 1);
  };

  const decCart = (key) => {
    const item = cartMap.get(key);
    if (!item) return getCartState();
    return setCartQty(key, (Number(item.qty) || 1) - 1);
  };

  const clearCart = () => {
    if (!hasLoadedCart) loadCart();
    cartMap.clear();
    saveCart();
    dispatchCartChanged();
    return getCartState();
  };

  const onCartChanged = (fn) => {
    if (typeof fn !== 'function') return () => {};

    const listener = (event) => {
      fn(event?.detail || getCartState());
    };

    window.addEventListener('cart:changed', listener);
    return () => window.removeEventListener('cart:changed', listener);
  };

  const setCartItems = (items) => {
    replaceCartItems(items);
    saveCart();
    dispatchCartChanged();
    return getCartState();
  };

  const getCartCount = () => {
    const state = getCartState();
    return state.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  };

  const updateItemQty = (key, delta) => {
    if (!key) return getCartState();
    if (delta > 0) return incCart(key);
    if (delta < 0) return decCart(key);
    return getCartState();
  };

  const emitLegacyRender = () => {
    dispatchCartChanged();
    return getCartState();
  };

  const cartStore = {
    load: loadCart,
    save: saveCart,
    getState: getCartState,
    addItem: addCartItem,
    removeKey: removeCartKey,
    setQty: setCartQty,
    inc: incCart,
    dec: decCart,
    clear: clearCart,
    onCartChanged,
  };

  const createOrderFromCartAndForm = (cartState, formData = {}) => {
    const items = (Array.isArray(cartState?.items) ? cartState.items : []).map((item) => {
      const qty = Math.max(1, Number.parseInt(item?.qty, 10) || 1);
      const unit = Math.max(0, Math.round(Number(item?.unit_price_cents) || 0));

      return {
        id: item?.id || '',
        title: item?.title || '',
        src: item?.src || '',
        size: item?.size || { w: 0, h: 0, label: '' },
        unit_price_cents: unit,
        qty,
        line_total_cents: unit * qty,
      };
    });

    const subtotal_cents = items.reduce((sum, item) => sum + item.line_total_cents, 0);
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);

    return {
      order_id: `ds_${stamp}_${rand}`,
      created_at: new Date().toISOString(),
      currency: CONFIG.DEFAULT_CURRENCY,
      items,
      subtotal_cents,
      customer: {
        name: formData.name || '',
        email: formData.email || '',
        phone: formData.phone || '',
      },
      shipping: {
        address1: formData.address1 || '',
        address2: formData.address2 || '',
        city: formData.city || '',
        state: formData.state || '',
        zip: formData.zip || '',
        country: formData.country || 'US',
        method: formData.method || '',
      },
      notes: formData.notes || '',
    };
  };

  window.addEventListener('storage', (event) => {
    if (event.key !== CONFIG.STORAGE_KEY_CART) return;
    loadCart();
    dispatchCartChanged();
  });

  window.Cart = {
    load: loadCart,
    save: saveCart,
    getState: getCartState,
    getCart: getCartState,
    getItems: () => getCartState().items,
    setItems: setCartItems,
    getCount: getCartCount,
    addItem: addCartItem,
    removeKey: removeCartKey,
    setQty: setCartQty,
    inc: incCart,
    dec: decCart,
    clear: clearCart,
    updateItemQty,
    updateBadge: emitLegacyRender,
    renderMiniCart: emitLegacyRender,
    renderCheckout: emitLegacyRender,
  };

  loadCart();
  applyPrimaryNavState();

  const getContactEndpoint = () => CONFIG.CONTACT_ENDPOINT;
  const getBookingEndpoint = () => CONFIG.BOOKING_ENDPOINT;

  getSiteSettings()
    .then((settings) => {
      applySiteSettings(settings);
    })
    .catch(() => {
      // Ignore optional site settings fetch failures.
    });

  window.DSCore = {
    CONFIG,
    clampInt,
    toCentsFromSqIn,
    formatMoney,
    reportError,
    setStatusMessage,
    getQueryParams,
    getParamString,
    getParamInt,
    setQueryParams,
    ensureValidId,
    normalizePrintSrc,
    getPrints,
    getPrintById,
    getPublicBootstrap,
    getSiteSettings,
    applySiteSettings,
    getStoreConfig,
    getGalleryScenes,
    getContactEndpoint,
    getBookingEndpoint,
    getImageOrientation,
    isLandscape,
    cartStore,
    createOrderFromCartAndForm,
  };
})();
