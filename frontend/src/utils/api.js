/** Production API origin when frontend and backend are deployed separately. */
const API_BASE = String(import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '');

/** Build full URL for /api/... paths. Works with axios baseURL and fetch. */
export function apiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

/** Build full URL for uploaded files served at /uploads/... on the backend. */
export function uploadUrl(filename) {
  if (!filename) return '';
  const clean = String(filename).replace(/^\/+/, '');
  return apiUrl(`/uploads/${clean}`);
}

export { API_BASE };
