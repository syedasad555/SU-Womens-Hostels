import jwt from 'jsonwebtoken';
import { Student, Faculty } from '../models/index.js';
import { toApiJson } from '../utils/apiSerialize.js';

function jwtSecret() {
  return process.env.JWT_SECRET || 'fallback_secret_key_for_development';
}

function normalizeBearerToken(token) {
  if (token == null) return '';
  const t = String(token).trim();
  // If frontend accidentally stored JSON/stringified token, it may come with quotes.
  return t.replace(/^["']+|["']+$/g, '');
}

async function loadUserFromToken(decoded) {
  const id = String(decoded.id ?? '').trim();
  if (!id) return null;

  if (decoded.type === 'faculty') {
    const faculty = await Faculty.findById(id).select('-password');
    return faculty ? toApiJson(faculty) : null;
  }

  const student = await Student.findById(id);
  return student ? toApiJson(student) : null;
}

const protect = async (req, res, next) => {
  if (!req.headers.authorization?.startsWith('Bearer')) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const token = normalizeBearerToken(req.headers.authorization.split(' ')[1]);
    const decoded = jwt.verify(token, jwtSecret());
    req.user = await loadUserFromToken(decoded);
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }
    return next();
  } catch (error) {
    console.error(error);
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

const protectFaculty = async (req, res, next) => {
  if (!req.headers.authorization?.startsWith('Bearer')) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const token = normalizeBearerToken(req.headers.authorization.split(' ')[1]);
    const decoded = jwt.verify(token, jwtSecret());

    if (decoded.type !== 'faculty') {
      return res.status(401).json({ message: 'Not authorized, faculty access required' });
    }

    const id = String(decoded.id ?? '').trim();
    const faculty = id ? await Faculty.findById(id).select('-password') : null;

    if (!faculty) {
      return res.status(401).json({ message: 'Faculty not found' });
    }

    req.user = toApiJson(faculty);
    return next();
  } catch (error) {
    console.error(error);
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

const admin = (req, res, next) => {
  if (req.user && req.user.isAdmin) {
    next();
  } else {
    res.status(401).json({ message: 'Not authorized as an admin' });
  }
};

const protectAdmin = async (req, res, next) => {
  if (!req.headers.authorization?.startsWith('Bearer')) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token' });
  }

  try {
    const token = normalizeBearerToken(req.headers.authorization.split(' ')[1]);
    const decoded = jwt.verify(token, jwtSecret());

    if (decoded.type !== 'admin' || decoded.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Admin access required' });
    }

    req.admin = { email: decoded.email, role: 'admin' };
    return next();
  } catch (error) {
    console.error('protectAdmin:', error);
    return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
  }
};

export { protect, protectFaculty, admin, protectAdmin };
