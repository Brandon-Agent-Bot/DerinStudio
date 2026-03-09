import { CONFIG } from './config.js';

let printsCache = null;
let printsSource = null;
let printsPromise = null;

const orientationCache = new Map();
const ORIENTATION_TIMEOUT_MS = 2600;

export const normalizePrintSrc = (src) => {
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
    if (typeof window === 'undefined' || !window.location) return `/${normalized}`;

    if (window.location.protocol === 'file:') {
      return new URL(normalized, new URL('./', window.location.href)).toString();
    }

    return new URL(`/${normalized}`, window.location.origin).toString();
  } catch (_error) {
    return `/${normalized}`;
  }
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

export const getPrints = async () => {
  if (printsCache && printsSource) {
    return { prints: printsCache, source: printsSource };
  }

  if (!printsPromise) {
    printsPromise = (async () => {
      try {
        const prints = await fetchPrintsJson();
        if (!prints.length) throw new Error('No prints found in prints.json');
        printsCache = prints;
        printsSource = 'json';
        return { prints: printsCache, source: printsSource };
      } catch (_error) {
        const fallback = readFallbackGlobal();
        if (fallback && fallback.length) {
          printsCache = fallback;
          printsSource = 'fallback';
          return { prints: printsCache, source: printsSource };
        }
        throw _error;
      }
    })();
  }

  return printsPromise;
};

export const getPrintById = (prints, id) => {
  if (!Array.isArray(prints) || !id) return null;
  return prints.find((print) => print && print.id === id) || null;
};

export const getImageOrientation = (src) => {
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

export const isLandscape = async (print) => {
  const candidates = [
    [print?.width, print?.height],
    [print?.w, print?.h],
    [print?.dimensions?.w, print?.dimensions?.h],
    [print?.dimensions?.width, print?.dimensions?.height],
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const w = Number(candidates[i][0]) || 0;
    const h = Number(candidates[i][1]) || 0;
    if (w > 0 && h > 0) {
      return w > h;
    }
  }

  const orientation = await getImageOrientation(print?.src || '');
  return orientation === 'landscape';
};
