import { MealSelection, Student } from '../models/index.js';
import { sendMealReportEmail } from '../utils/emailService.js';
import { isStudentOnOutgoingServicesList } from '../utils/outingEligibility.js';
import { toApiJson } from '../utils/apiSerialize.js';
import { todayDateOnly } from '../utils/queryHelpers.js';

const MEAL_BLOCKED_OUTING_MSG =
  'You are on the Outgoing Services list and cannot select meals until you are removed from that list.';

const MEAL_WINDOW_TZ = String(process.env.MEAL_SELECTION_TIMEZONE || 'Asia/Kolkata').trim();

function readHourEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 && value <= 23 ? value : fallback;
}

function readSelectionDays() {
  const raw = String(process.env.MEAL_SELECTION_DAYS || '2,6').trim();
  const days = raw
    .split(',')
    .map((value) => Number(String(value).trim()))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 6);

  return new Set(days.length > 0 ? days : [2, 6]);
}

const MEAL_WINDOW_START_HOUR = readHourEnv('MEAL_SELECTION_START_HOUR', 6);
const MEAL_WINDOW_END_HOUR = readHourEnv('MEAL_SELECTION_END_HOUR', 18);
const MEAL_SELECTION_DAYS = readSelectionDays();
const MEAL_RETENTION_DAYS = Math.max(1, Number(process.env.MEAL_SELECTION_RETENTION_DAYS || 2));

function getMealWindowParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MEAL_WINDOW_TZ, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false,
  }).formatToParts(date);
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = parts.find((p) => p.type === 'weekday')?.value;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value);
  return { day: dayMap[weekday] ?? -1, hour: Number.isFinite(hour) ? hour : -1, minute: Number.isFinite(minute) ? minute : 0 };
}

export const isMealSelectionOpen = () => {
  if (process.env.MEAL_SELECTION_ALWAYS_OPEN === 'true') return true;
  const { day, hour, minute } = getMealWindowParts();
  if (!MEAL_SELECTION_DAYS.has(day)) return false;
  const minutesSinceMidnight = hour * 60 + minute;
  return minutesSinceMidnight >= MEAL_WINDOW_START_HOUR * 60 && minutesSinceMidnight < MEAL_WINDOW_END_HOUR * 60;
};

function weekNumberFromDate(date = new Date()) {
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  const pastDaysOfYear = (date - startOfYear) / 86400000;
  return Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7);
}

async function getTodayMealStats() {
  const today = todayDateOnly();
  const rows = await MealSelection.aggregate([
    { $match: { date: today } },
    { $group: { _id: '$mealType', count: { $sum: 1 } } },
  ]);
  const result = { veg: 0, 'non-veg': 0, total: 0 };
  for (const row of rows) {
    result[row._id] = row.count;
    result.total += row.count;
  }
  return result;
}

export const submitMealSelection = async (req, res) => {
  try {
    if (!isMealSelectionOpen()) {
      return res.status(400).json({ success: false, error: 'Meal selection is currently closed.' });
    }
    const { studentId, mealType } = req.body;
    if (!studentId || !mealType) {
      return res.status(400).json({ success: false, error: 'Student ID and meal type are required.' });
    }
    const student = await Student.findById(studentId);
    if (!student) return res.status(404).json({ success: false, error: 'Student not found.' });

    if (await isStudentOnOutgoingServicesList(student.rollNumber)) {
      return res.status(403).json({ success: false, error: MEAL_BLOCKED_OUTING_MSG, onOutgoingList: true });
    }

    const today = todayDateOnly();
    const existing = await MealSelection.findOne({ studentId, date: today });
    if (existing) return res.status(400).json({ success: false, error: 'You have already made your meal selection for today.' });

    const mealSelection = await MealSelection.create({ studentId, mealType, date: today, weekNumber: weekNumberFromDate() });
    res.status(201).json({ success: true, message: 'Meal selection submitted successfully!', data: toApiJson(mealSelection) });
  } catch (error) {
    console.error('Error submitting meal selection:', error);
    res.status(500).json({ success: false, error: 'Failed to submit meal selection.' });
  }
};

export const checkMealSelection = async (req, res) => {
  try {
    const studentId = req.query.studentId || req.params.studentId;
    if (!studentId) return res.status(400).json({ success: false, error: 'Student ID is required.' });

    const today = todayDateOnly();
    const student = await Student.findById(studentId).select('rollNumber');
    const onOutgoingList = student ? await isStudentOnOutgoingServicesList(student.rollNumber) : false;
    const existingSelection = await MealSelection.findOne({ studentId, date: today });

    res.status(200).json({
      success: true,
      data: { hasSelectedMeal: !!existingSelection, selection: existingSelection ? toApiJson(existingSelection) : null, onOutgoingList, canSelectMeal: !onOutgoingList },
    });
  } catch (error) {
    console.error('Error checking meal selection:', error);
    res.status(500).json({ success: false, error: 'Failed to check meal selection.' });
  }
};

export const getMealStatistics = async (_req, res) => {
  try {
    const result = await getTodayMealStats();
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching meal statistics:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch meal statistics.' });
  }
};

export const sendDailyMealReport = async () => {
  try {
    const stats = await getTodayMealStats();
    const report = { ...stats, date: new Date() };
    await sendMealReportEmail(report);
    return { success: true, data: report };
  } catch (error) {
    console.error('Error generating meal report:', error);
    return { success: false, error: error.message };
  }
};

function dateOnlyInTz(date = new Date(), timeZone = MEAL_WINDOW_TZ) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return date.toISOString().slice(0, 10);
}

export const cleanupOldMealSelections = async () => {
  try {
    const now = new Date();
    const cutoffDate = new Date(now.getTime() - (MEAL_RETENTION_DAYS * 24 * 60 * 60 * 1000));
    const cutoff = dateOnlyInTz(cutoffDate, MEAL_WINDOW_TZ);

    // `date` is stored as YYYY-MM-DD string; lexicographic compare is valid.
    const result = await MealSelection.deleteMany({ date: { $lt: cutoff } });
    const deletedCount = Number(result?.deletedCount || 0);
    if (deletedCount > 0) {
      console.log(`[meal-cleanup] Deleted ${deletedCount} meal selections older than ${cutoff} (${MEAL_RETENTION_DAYS} days retention).`);
    }
    return { success: true, deletedCount, cutoff };
  } catch (error) {
    console.error('Error cleaning old meal selections:', error);
    return { success: false, error: error.message };
  }
};
