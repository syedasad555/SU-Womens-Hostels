/**
 * Reset a faculty password in MongoDB (forgot-password recovery).
 *
 * Usage (from project/server):
 *   node scripts/resetFacultyPassword.js <email> <newPassword>
 */
import '../config/loadEnv.js';
import connectDB from '../config/db.js';
import mongoose from 'mongoose';
import { Faculty } from '../models/index.js';

const [, , emailArg, newPasswordArg] = process.argv;

async function main() {
  if (!emailArg || !newPasswordArg) {
    console.error('Usage: node scripts/resetFacultyPassword.js <email> <newPassword>');
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();
  const newPassword = newPasswordArg;

  if (newPassword.length < 10) {
    console.error('Password must be at least 10 characters.');
    process.exit(1);
  }

  try {
    await connectDB();

    const faculty = await Faculty.findOne({ email });
    if (!faculty) {
      console.error(`No faculty found with email: ${email}`);
      process.exit(1);
    }

    faculty.password = newPassword;
    await faculty.save();

    console.log(`Password updated for: ${faculty.name} (${faculty.email})`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('Connection closed');
  }
}

main();
