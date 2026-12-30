function resolveApiUrl() {
  if (import.meta.env.DEV) {
    return `http://${window.location.hostname}:5000`;
  }

  const configured = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!configured) {
    return window.location.origin;
  }

  // Prevent mixed-content "Failed to fetch" errors if an http:// URL leaks into an HTTPS build.
  if (window.location.protocol === 'https:' && configured.startsWith('http://')) {
    console.warn('Ignoring insecure VITE_API_URL on HTTPS page; using same-origin API.');
    return window.location.origin;
  }

  return configured;
}

export const API_URL = resolveApiUrl();

export function formatFetchError(error, fallback = 'Unable to connect. Please try again.') {
  if (error?.name === 'TypeError') {
    return 'Unable to reach the server. Please check your internet connection and try again.';
  }
  return error?.message || fallback;
}

export async function readApiResponse(response) {
  const body = await response.text();
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(body);
    } catch {
      throw new Error(`The server returned invalid JSON (HTTP ${response.status}).`);
    }
  }

  const message = body.trim();
  if (message && !message.startsWith('<')) {
    throw new Error(message.slice(0, 200));
  }

  throw new Error(`The server returned an unexpected response (HTTP ${response.status}).`);
}
