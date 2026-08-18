export function todayDateOnly() {
  return new Date().toISOString().split('T')[0];
}

/** Parse a MongoDB ObjectId-compatible string — returns the string if truthy, null otherwise. */
export function parseId(value) {
  const s = String(value ?? '').trim();
  return s.length > 0 ? s : null;
}

/** Build a case-insensitive regex for MongoDB $regex queries. */
export function likePattern(term) {
  const escaped = String(term || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { $regex: escaped, $options: 'i' };
}
