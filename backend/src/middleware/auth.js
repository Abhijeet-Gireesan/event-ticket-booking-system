import jwt from 'jsonwebtoken';
import { httpError } from '../utils.js';
const secret = () => process.env.JWT_SECRET || 'development-only-change-this-secret';
export function signToken(user) {
 return jwt.sign({ sub:user.id, role:user.role, email:user.email }, secret(), { expiresIn:process.env.JWT_EXPIRES_IN || '1d' });
}
export function authenticate(req,res,next) {
 try {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i,'');
  if (!token) throw httpError(401,'Authentication required');
  req.auth = jwt.verify(token, secret()); next();
 } catch (e) { next(e.status ? e : httpError(401,'Invalid or expired token')); }
}
export function adminOnly(req,res,next) {
 if (req.auth?.role !== 'admin') return next(httpError(403,'Admin access required'));
 next();
}
