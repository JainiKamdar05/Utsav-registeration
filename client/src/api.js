export const API_URL = import.meta.env.DEV
  ? `http://${window.location.hostname}:5000`
  : (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/+$/, '');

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
