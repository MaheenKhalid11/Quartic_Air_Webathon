import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { forbidden, unauthorized } from '../utils/AppError.js';

export const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, { expiresIn: '7d' });

async function resolveUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET);
    return await User.findById(payload.sub);
  } catch {
    return null;
  }
}

export const optionalAuth = async (req, res, next) => {
  try {
    req.user = await resolveUser(req);
    next();
  } catch (e) {
    next(e);
  }
};

export const requireAuth = async (req, res, next) => {
  try {
    req.user = await resolveUser(req);
    if (!req.user) throw unauthorized();
    next();
  } catch (e) {
    next(e);
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
  next();
};

export const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
