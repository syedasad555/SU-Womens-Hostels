import { OutingPermissionMember } from '../models/index.js';

function normalizeRoll(r) {
  return String(r ?? '').trim().toUpperCase();
}

export async function isStudentOnOutgoingServicesList(rollNumber) {
  const norm = normalizeRoll(rollNumber);
  if (!norm) return false;

  const count = await OutingPermissionMember.countDocuments({
    rollNumber: { $regex: `^${norm}$`, $options: 'i' },
  });

  return count > 0;
}
