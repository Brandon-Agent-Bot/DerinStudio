export const getQueryParams = () => {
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

export const getParamString = (name) => {
  try {
    const value = new URLSearchParams(window.location.search).get(name);
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed || null;
  } catch (_error) {
    return null;
  }
};

export const getParamInt = (name) => {
  const raw = getParamString(name);
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) ? parsed : null;
};

export const setQueryParams = (obj, options = {}) => {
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

export const ensureValidId = (prints, id) => {
  if (!Array.isArray(prints) || !id) return null;
  const safeId = String(id).trim();
  if (!safeId) return null;
  return prints.find((print) => print && print.id === safeId) || null;
};
