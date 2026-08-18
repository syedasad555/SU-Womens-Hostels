/** Map Mongoose documents to API shape (frontend expects `_id` as string). */
export function toApiJson(record) {
  if (record == null) return record;

  const plain = typeof record.toObject === 'function'
    ? record.toObject({ virtuals: false })
    : { ...record };

  if (plain._id != null) {
    plain._id = String(plain._id);
  }

  if (plain.id == null && plain._id != null) {
    plain.id = plain._id;
  }

  if (plain.studentId != null) {
    plain.studentId = String(plain.studentId);
  }

  if (plain.createdBy != null) {
    plain.createdBy = String(plain.createdBy);
  }

  if (plain.permissionId != null) {
    plain.permissionId = String(plain.permissionId);
  }

  if (Array.isArray(plain.members)) {
    plain.members = plain.members.map((m) => toApiJson(m));
  }

  return plain;
}

export function toApiJsonList(records) {
  return (records || []).map((r) => toApiJson(r));
}
