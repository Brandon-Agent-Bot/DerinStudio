const baseConfig = Object.freeze({
  STORAGE_KEY_CART: 'ds_cart',
  RATE_CENTS_PER_SQIN: 42,
  DEFAULT_CURRENCY: 'USD',
  API_BASE: '',
  // WordPress-first bootstrap source; global-core falls back to local JSON if unavailable.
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
    pano: [
      { w: 5, h: 15, label: '5×15' },
      { w: 8, h: 24, label: '8×24' },
      { w: 12, h: 36, label: '12×36' },
    ],
    portrait: [
      { w: 6, h: 9, label: '6×9' },
      { w: 8, h: 12, label: '8×12' },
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

const mergeRuntimeConfig = (runtimeConfig = {}) => ({
  ...baseConfig,
  ...runtimeConfig,
  SIZES:
    runtimeConfig.SIZES && typeof runtimeConfig.SIZES === 'object'
      ? runtimeConfig.SIZES
      : baseConfig.SIZES,
  GALLERY_SCENES: Array.isArray(runtimeConfig.GALLERY_SCENES)
    ? runtimeConfig.GALLERY_SCENES
    : baseConfig.GALLERY_SCENES,
});

let appConfig = baseConfig;

if (typeof window !== 'undefined') {
  const runtimeConfig =
    window.CONFIG && typeof window.CONFIG === 'object' ? window.CONFIG : {};
  appConfig = mergeRuntimeConfig(runtimeConfig);
  window.CONFIG = appConfig;
}

export { appConfig as CONFIG };
