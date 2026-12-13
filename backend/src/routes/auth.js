import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.js';
import { id, httpError } from '../utils.js';
import { signToken } from '../middleware/auth.js';
const router = Router();
const credentials = z.object({ name:z.string().trim().min(2).max(80).optional(), email:z.string().email().transform(v=>v.toLowerCase()), password:z.string().min(8).max(100) });
router.post('/register',(req,res,next)=>{
 try {
  const input=credentials.parse(req.body);
  if (!input.name) throw httpError(400,'Name is required');
  const user={id:id(),name:input.name,email:input.email,role:'user'};
  db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)')
   .run(user.id,user.name,user.email,bcrypt.hashSync(input.password,12),user.role);
  res.status(201).json({user,token:signToken(user)});
 } catch(e){ if(e.code==='SQLITE_CONSTRAINT_UNIQUE') e=httpError(409,'An account with this email already exists'); next(e); }
});
router.post('/login',(req,res,next)=>{
 try {
  const input=credentials.omit({name:true}).parse(req.body);
  const user=db.prepare('SELECT * FROM users WHERE email=?').get(input.email);
  if(!user || !bcrypt.compareSync(input.password,user.password_hash)) throw httpError(401,'Invalid email or password');
  const safe={id:user.id,name:user.name,email:user.email,role:user.role};
  res.json({user:safe,token:signToken(safe)});
 }catch(e){next(e);}
});
export default router;
