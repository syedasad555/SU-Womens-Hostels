import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model, models } = mongoose;

/* ─── Student ─────────────────────────────────────────────────── */
const studentSchema = new Schema(
  {
    studentName: { type: String, required: true },
    fatherName:  { type: String, required: true },
    motherName:  { type: String, default: '' },
    dateOfBirth: { type: String, required: true },
    gender:      { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    branch:      { type: String, required: true },
    year:        { type: String, enum: ['1st Year', '2nd Year', '3rd Year', '4th Year'], required: true },
    section:     { type: String, required: true },
    rollNumber:  { type: String, default: null, sparse: true },
    cgpa:        { type: String, default: null },
    backlogs:    { type: String, enum: ['yes', 'no'], default: 'no' },
    backlogCount:{ type: Number, default: 0 },
    email:       { type: String, required: true },
    phone:       { type: String, required: true },
    address:     { type: String, required: true },
    parentPhone:     { type: String, required: true },
    parentOccupation:{ type: String, required: true },
    guardianName:    { type: String, default: null },
    guardianPhone:   { type: String, default: null },
    feeAmount:       { type: String, default: null },
    bloodGroup:      { type: String, required: true },
    allergies:       { type: String, default: 'None' },
    medicalConditions:       { type: String, default: 'None' },
    hasHealthIssues:         { type: String, enum: ['yes', 'no'], default: 'no' },
    healthIssuesDescription: { type: String, default: null },
    emergencyContact: { type: String, required: true },
    aadharNumber:    { type: String, default: null },
    studentPhoto:    { type: String, default: null },
    parentPhoto:     { type: String, default: null },
    tenthCertificate:{ type: String, default: null },
    paymentReceipt:  { type: String, default: null },
    aadharCard:      { type: String, default: null },
    paymentStatus:   { type: String, enum: ['Done', 'Not Done'], default: 'Not Done' },
    pendingAmount:   { type: Number, default: null },
  },
  { timestamps: true }
);

studentSchema.index({ rollNumber: 1 }, { unique: true, sparse: true });

/* ─── Faculty ─────────────────────────────────────────────────── */
const facultySchema = new Schema(
  {
    name:        { type: String, required: true },
    email:       { type: String, required: true, unique: true },
    password:    { type: String, required: true },
    department:  { type: String, required: true },
    employeeId:  { type: String, required: true, unique: true },
    designation: { type: String, required: true },
    phone:       { type: String, required: true },
    isActive:    { type: Boolean, default: true },
    lastLogin:   { type: Date, default: null },
    role:        { type: String, enum: ['admin', 'faculty'], default: 'faculty' },
  },
  { timestamps: true }
);

facultySchema.pre('save', async function () {
  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
  }
});

facultySchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

facultySchema.methods.updateLastLogin = async function () {
  this.lastLogin = new Date();
  return this.save();
};

/* ─── Complaint ───────────────────────────────────────────────── */
const complaintSchema = new Schema(
  {
    name:       { type: String, required: true },
    rollNumber: { type: String, required: true },
    phone:      { type: String, required: true },
    message:    { type: String, required: true },
    status:     { type: String, enum: ['open', 'in_review', 'resolved'], default: 'open' },
  },
  { timestamps: true }
);

/* ─── MealSelection ───────────────────────────────────────────── */
const mealSelectionSchema = new Schema(
  {
    studentId:  { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    date:       { type: String, required: true },
    mealType:   { type: String, enum: ['veg', 'non-veg'], required: true },
    weekNumber: { type: Number, required: true },
  },
  { timestamps: true }
);

mealSelectionSchema.index({ studentId: 1, date: 1 }, { unique: true });

/* ─── OutingPermission ────────────────────────────────────────── */
const outingPermissionSchema = new Schema(
  {
    outingOut: { type: Date, required: true },
    outingIn:  { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Faculty', required: true },
  },
  { timestamps: true }
);

/* ─── OutingPermissionMember ──────────────────────────────────── */
const outingPermissionMemberSchema = new Schema(
  {
    permissionId: { type: Schema.Types.ObjectId, ref: 'OutingPermission', required: true },
    rollNumber:   { type: String, required: true },
    studentName:  { type: String, default: '' },
    studentPhone: { type: String, default: '' },
    parentPhone:  { type: String, default: '' },
    block:        { type: String, default: '' },
    ok:           { type: Boolean, default: false },
    feedback:     { type: String, default: '' },
    requestId:    { type: String, default: '' },
    httpStatus:   { type: Number, default: null },
  },
  { timestamps: true }
);

/* ─── CSVUpload ───────────────────────────────────────────────── */
const csvUploadSchema = new Schema(
  {
    type:       { type: String, enum: ['rollNumbers', 'adminNumbers'], required: true },
    numbers:    { type: [String], default: [] },
    uploadDate: { type: Date, default: Date.now },
    isActive:   { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* ─── SystemAdmin ─────────────────────────────────────────────── */
const systemAdminSchema = new Schema(
  {
    email:        { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

/* ─── Exports ─────────────────────────────────────────────────── */
export const Student               = models.Student               || model('Student', studentSchema);
export const Faculty               = models.Faculty               || model('Faculty', facultySchema);
export const Complaint             = models.Complaint             || model('Complaint', complaintSchema);
export const MealSelection         = models.MealSelection         || model('MealSelection', mealSelectionSchema);
export const OutingPermission      = models.OutingPermission      || model('OutingPermission', outingPermissionSchema);
export const OutingPermissionMember= models.OutingPermissionMember|| model('OutingPermissionMember', outingPermissionMemberSchema);
export const CSVUpload             = models.CSVUpload             || model('CSVUpload', csvUploadSchema);
export const SystemAdmin           = models.SystemAdmin           || model('SystemAdmin', systemAdminSchema);

export default {
  Student, Faculty, Complaint, MealSelection,
  OutingPermission, OutingPermissionMember, CSVUpload, SystemAdmin,
};
