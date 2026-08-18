import { Complaint } from '../models/index.js';
import { toApiJson, toApiJsonList } from '../utils/apiSerialize.js';

const STATUS_VALUES = ['open', 'in_review', 'resolved'];

export const createComplaint = async (req, res) => {
  try {
    const { name, rollNumber, phone, message } = req.body || {};
    if (!name?.trim() || !rollNumber?.trim() || !phone?.trim() || !message?.trim()) {
      return res.status(400).json({ success: false, message: 'Please fill in name, roll number, phone number, and your complaint.' });
    }
    const complaint = await Complaint.create({
      name: name.trim(), rollNumber: rollNumber.trim(), phone: phone.trim(), message: message.trim(),
    });
    return res.status(201).json({ success: true, message: 'Your complaint has been submitted.', id: String(complaint._id) });
  } catch (error) {
    console.error('createComplaint:', error);
    return res.status(500).json({ success: false, message: 'Could not submit complaint.' });
  }
};

export const getComplaints = async (_req, res) => {
  try {
    const complaints = await Complaint.find().sort({ createdAt: -1 });
    return res.json({ success: true, data: toApiJsonList(complaints) });
  } catch (error) {
    console.error('getComplaints:', error);
    return res.status(500).json({ success: false, message: 'Could not load complaints.' });
  }
};

export const updateComplaintStatus = async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!STATUS_VALUES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Use open, in_review, or resolved.' });
    }
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    complaint.status = status;
    await complaint.save();
    return res.json({ success: true, data: toApiJson(complaint) });
  } catch (error) {
    console.error('updateComplaintStatus:', error);
    return res.status(500).json({ success: false, message: 'Could not update complaint.' });
  }
};
