import { Student, OutingPermission, OutingPermissionMember } from '../models/index.js';
import {
  buildSalesquaredOutingMessage, getSalesquaredConfigError,
  isSalesquaredConfigured, normalizeIndianMobileDigits, sendSalesquaredSms,
} from '../utils/salesquared.js';
import { toApiJson, toApiJsonList } from '../utils/apiSerialize.js';
import { likePattern } from '../utils/queryHelpers.js';

function normalizeRoll(r) { return String(r ?? '').trim().toUpperCase(); }

async function findStudentOutingFields(roll, selectStr) {
  const norm = normalizeRoll(roll);
  if (!norm) return null;
  let student = await Student.findOne({ rollNumber: norm }).select(selectStr || '');
  if (student) return student;
  const normAlnum = norm.replace(/[^A-Z0-9]/g, '');
  if (!normAlnum) return null;
  const candidates = await Student.find({ rollNumber: { $ne: null, $ne: '' } }).select(selectStr || '');
  return candidates.find((c) => String(c.rollNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === normAlnum) || null;
}

function formatOutingDate(dt) {
  try {
    return new Date(dt).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
    });
  } catch { return String(dt); }
}

async function loadPermissionWithMembers(id) {
  const permission = await OutingPermission.findById(id).lean();
  if (!permission) return null;
  const members = await OutingPermissionMember.find({ permissionId: id }).lean();
  const plain = toApiJson(permission);
  plain.members = members.map((m) => toApiJson(m));
  return plain;
}

export const listOutingStudents = async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 300), 2000);
    const search = String(req.query.search || '').trim();
    const filter = {};
    if (search) {
      const pat = likePattern(search);
      filter.$or = [{ studentName: pat }, { rollNumber: pat }];
    }
    const students = await Student.find(filter)
      .select('studentName rollNumber year branch parentPhone phone createdAt')
      .sort({ createdAt: -1 }).limit(limit);
    return res.json({ success: true, data: toApiJsonList(students) });
  } catch (error) {
    console.error('listOutingStudents:', error);
    return res.status(500).json({ success: false, message: 'Failed to load students.' });
  }
};

export const lookupStudentByRoll = async (req, res) => {
  try {
    const roll = normalizeRoll(req.params.rollNumber);
    if (!roll) return res.status(400).json({ success: false, message: 'Roll number is required.' });
    const student = await findStudentOutingFields(roll, 'studentName parentPhone rollNumber year phone');
    if (!student) return res.status(404).json({ success: false, message: 'No student found for this roll / administration number.' });
    return res.json({ success: true, data: { studentName: student.studentName, studentPhone: student.phone || '', parentPhone: student.parentPhone, rollNumber: student.rollNumber, year: student.year } });
  } catch (error) {
    console.error('outing lookupStudentByRoll:', error);
    return res.status(500).json({ success: false, message: 'Lookup failed.' });
  }
};

export const notifyOutingParents = async (req, res) => {
  try {
    if (!isSalesquaredConfigured()) {
      return res.status(503).json({ success: false, message: getSalesquaredConfigError() || 'SMS is not configured.' });
    }
    const { outingMembers, rollNumbers, outingOut, outingIn } = req.body || {};
    let entries = [];
    if (Array.isArray(outingMembers) && outingMembers.length > 0) {
      for (const m of outingMembers) {
        const roll = normalizeRoll(m?.rollNumber ?? m?.roll);
        if (roll) entries.push({ roll, block: String(m?.block ?? '').trim() });
      }
    }
    if (entries.length === 0 && Array.isArray(rollNumbers)) {
      for (const raw of rollNumbers) { const roll = normalizeRoll(raw); if (roll) entries.push({ roll, block: '' }); }
    }
    if (entries.length === 0) return res.status(400).json({ success: false, message: 'Provide at least one roll number.' });
    if (!outingOut || !outingIn) return res.status(400).json({ success: false, message: 'Outgoing and return date-time are required.' });

    const outDt = new Date(outingOut); const inDt = new Date(outingIn);
    if (Number.isNaN(outDt.getTime()) || Number.isNaN(inDt.getTime())) return res.status(400).json({ success: false, message: 'Invalid date-time values.' });

    const outStr = formatOutingDate(outDt); const inStr = formatOutingDate(inDt);
    const results = [];

    for (const { roll, block } of entries) {
      if (!roll) { results.push({ rollNumber: '', block, ok: false, feedback: 'Empty roll number.' }); continue; }
      const student = await findStudentOutingFields(roll, 'studentName parentPhone rollNumber phone');
      if (!student) { results.push({ rollNumber: roll, block, ok: false, feedback: 'Student not found.' }); continue; }

      const studentPhone = String(student.phone ?? '').trim();
      const digits = normalizeIndianMobileDigits(student.parentPhone);
      if (digits.length !== 10) {
        results.push({ rollNumber: student.rollNumber, studentName: student.studentName, studentPhone, parentPhone: student.parentPhone, block, ok: false, feedback: `Invalid parent phone: ${student.parentPhone || 'missing'}` });
        continue;
      }

      try {
        const message = buildSalesquaredOutingMessage(student, outStr, inStr);
        const sms = await sendSalesquaredSms(digits, message);
        const data = sms.data ?? {};
        const apiMessage = Array.isArray(data.message) ? data.message.join(' ') : data.message;
        const gatewayRequestId = data.Msg_requestid ?? data.msg_requestid ?? data.request_id ?? data.requestId ?? data.sid;
        const gatewayMsgId = data.messages?.[0]?.Msg_id ?? data.messages?.[0]?.msg_id ?? data.Msg_id ?? data.msg_id;
        const acceptedFeedback = apiMessage || 'Accepted by SMS gateway; final delivery depends on DLT/operator.';
        results.push({
          rollNumber: student.rollNumber,
          studentName: student.studentName,
          studentPhone,
          parentPhone: student.parentPhone,
          block,
          ok: sms.ok,
          feedback: sms.ok ? acceptedFeedback : (sms.error || JSON.stringify(data)),
          requestId: gatewayRequestId,
          messageId: gatewayMsgId,
          httpStatus: sms.httpStatus,
        });
      } catch (err) {
        console.error('SaleSquared SMS error:', err);
        results.push({ rollNumber: student.rollNumber, studentName: student.studentName, studentPhone, parentPhone: student.parentPhone, block, ok: false, feedback: err.message || 'SMS request failed.' });
      }
    }

    let permissionPlain = null;
    try {
      const createdBy = String(req.user?._id ?? req.user?.id ?? '').trim();
      if (!createdBy) throw new Error('Faculty id missing');
      const permission = await OutingPermission.create({ outingOut: outDt, outingIn: inDt, createdBy });
      await OutingPermissionMember.insertMany(results.map((r) => ({
        permissionId: permission._id, rollNumber: String(r.rollNumber || '').trim().toUpperCase(),
        studentName: r.studentName || '', studentPhone: r.studentPhone || '', parentPhone: r.parentPhone || '',
        block: r.block != null ? String(r.block) : '', ok: !!r.ok, feedback: r.feedback || '',
        requestId: r.requestId || '', messageId: r.messageId || '', httpStatus: r.httpStatus ?? null,
      })));
      permissionPlain = await loadPermissionWithMembers(permission._id);
    } catch (e) { console.error('Failed to save outing permission:', e); }

    return res.json({ success: true, message: 'Notifications processed.', results, permission: permissionPlain });
  } catch (error) {
    console.error('notifyOutingParents:', error);
    return res.status(500).json({ success: false, message: 'Failed to send notifications.' });
  }
};

export const listOutingPermissions = async (req, res) => {
  try {
    const status = String(req.query.status || 'both');
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Number(req.query.limit || 20), 200);
    const page = Math.max(1, Number(req.query.page || 1));
    const filter = {};
    const now = new Date();
    if (status === 'ongoing') filter.outingIn = { $gt: now };
    else if (status === 'completed') filter.outingIn = { $lte: now };

    if (search) {
      const pat = likePattern(search);
      const matchingMembers = await OutingPermissionMember.find({
        $or: [{ rollNumber: pat }, { studentName: pat }, { studentPhone: pat }, { parentPhone: pat }, { block: pat }, { feedback: pat }],
      }).distinct('permissionId');
      if (matchingMembers.length === 0) return res.json({ success: true, data: [], total: 0, totalPages: 1, currentPage: 1, limit });
      filter._id = { $in: matchingMembers };
    }

    const total = await OutingPermission.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const skip = (safePage - 1) * limit;

    const permissions = await OutingPermission.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    const permissionIds = permissions.map((p) => p._id);
    const members = await OutingPermissionMember.find({ permissionId: { $in: permissionIds } }).lean();
    const membersByPerm = {};
    for (const m of members) {
      const key = String(m.permissionId);
      if (!membersByPerm[key]) membersByPerm[key] = [];
      membersByPerm[key].push(toApiJson(m));
    }
    const data = permissions.map((p) => { const plain = toApiJson(p); plain.members = membersByPerm[String(p._id)] || []; return plain; });

    return res.json({ success: true, data, total, totalPages, currentPage: safePage, limit });
  } catch (e) {
    console.error('listOutingPermissions:', e);
    return res.status(500).json({ success: false, message: 'Failed to load permissions.' });
  }
};

export const removeOutingMember = async (req, res) => {
  try {
    const permissionId = req.params.id;
    const roll = normalizeRoll(req.params.rollNumber);
    if (!permissionId || !roll) return res.status(400).json({ success: false, message: 'Roll number is required.' });

    const doc = await OutingPermission.findById(permissionId);
    if (!doc) return res.status(404).json({ success: false, message: 'Permission not found.' });

    let deleted = await OutingPermissionMember.findOneAndDelete({ permissionId, rollNumber: roll });
    if (!deleted) {
      const members = await OutingPermissionMember.find({ permissionId });
      const match = members.find((m) => normalizeRoll(m.rollNumber) === roll);
      if (!match) return res.status(404).json({ success: false, message: 'Member not found on this permission.' });
      await match.deleteOne();
    }

    const remaining = await OutingPermissionMember.countDocuments({ permissionId });
    if (remaining === 0) {
      await doc.deleteOne();
      return res.json({ success: true, message: 'Last member removed; the outing permission record was deleted.', removedAll: true });
    }
    const permissionPlain = await loadPermissionWithMembers(permissionId);
    return res.json({ success: true, message: 'Member removed.', permission: permissionPlain });
  } catch (e) {
    console.error('removeOutingMember:', e);
    return res.status(500).json({ success: false, message: 'Failed to remove member.' });
  }
};

export const deleteOutingPermission = async (req, res) => {
  try {
    const id = req.params.id;
    const deleted = await OutingPermission.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Permission not found.' });
    await OutingPermissionMember.deleteMany({ permissionId: id });
    return res.json({ success: true, message: 'Permission deleted.' });
  } catch (e) {
    console.error('deleteOutingPermission:', e);
    return res.status(500).json({ success: false, message: 'Failed to delete permission.' });
  }
};
