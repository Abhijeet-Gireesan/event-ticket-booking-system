import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { id, httpError, isFuture } from '../utils.js';
import { authenticate, adminOnly } from '../middleware/auth.js';
const router=Router();
const eventSchema=z.object({
 eventCode:z.string().trim().min(2).max(30), name:z.string().trim().min(2).max(120),
 venue:z.string().trim().min(2).max(120), category:z.enum(['concert','conference','sports','theatre','other']),
 startsAt:z.string().datetime(), ticketPrice:z.number().finite().nonnegative(),
 seatsAvailable:z.number().int().nonnegative(), description:z.string().max(1000).optional().default('')
});
const searchSchema=z.object({
 q:z.string().trim().max(120).optional().default(''),
 category:z.enum(['concert','conference','sports','theatre','other']).optional(),
 from:z.string().optional().refine(v=>v===undefined||!Number.isNaN(Date.parse(v)),'Invalid start date'),
 to:z.string().optional().refine(v=>v===undefined||!Number.isNaN(Date.parse(v)),'Invalid end date'),
 minPrice:z.coerce.number().finite().nonnegative().optional(),
 maxPrice:z.coerce.number().finite().nonnegative().optional()
}).refine(v=>v.minPrice===undefined||v.maxPrice===undefined||v.minPrice<=v.maxPrice,{message:'Minimum price cannot exceed maximum price'});
const publicEvent = e => ({id:e.id,eventCode:e.event_code,name:e.name,venue:e.venue,category:e.category,startsAt:e.starts_at,ticketPrice:e.ticket_price,seatsAvailable:e.seats_available,description:e.description});
router.get('/',(req,res)=>{
 const rows=db.prepare("SELECT * FROM events WHERE starts_at > ? ORDER BY starts_at ASC").all(new Date().toISOString());
 res.json(rows.map(publicEvent));
});
router.get('/search',(req,res)=>{
 const {q,category,from,to,minPrice,maxPrice}=searchSchema.parse(req.query);
 let sql='SELECT * FROM events WHERE starts_at > ?'; const args=[new Date().toISOString()];
 if(q){sql+=' AND (name LIKE ? OR venue LIKE ? OR event_code LIKE ?)';args.push(`%${q}%`,`%${q}%`,`%${q}%`);}
 if(category){sql+=' AND category=?';args.push(category);}
 if(from){sql+=' AND starts_at >= ?';args.push(new Date(from).toISOString());}
 if(to){const endDate=/^\d{4}-\d{2}-\d{2}$/.test(to)?new Date(`${to}T23:59:59.999Z`):new Date(to);sql+=' AND starts_at <= ?';args.push(endDate.toISOString());}
 if(minPrice!==undefined){sql+=' AND ticket_price >= ?';args.push(minPrice);}
 if(maxPrice!==undefined){sql+=' AND ticket_price <= ?';args.push(maxPrice);}
 sql+=' ORDER BY starts_at ASC';
 res.json(db.prepare(sql).all(...args).map(publicEvent));
});
router.get('/admin',authenticate,adminOnly,(_req,res)=>{
 const rows=db.prepare('SELECT * FROM events ORDER BY starts_at ASC').all();
 res.json(rows.map(publicEvent));
});
router.post('/',authenticate,adminOnly,(req,res,next)=>{
 try{
  const v=eventSchema.parse(req.body); const event={id:id(),...v};
  db.prepare(`INSERT INTO events(id,event_code,name,venue,category,starts_at,ticket_price,seats_available,description)
   VALUES(@id,@eventCode,@name,@venue,@category,@startsAt,@ticketPrice,@seatsAvailable,@description)`).run(event);
  res.status(201).json(publicEvent(db.prepare('SELECT * FROM events WHERE id=?').get(event.id)));
 }catch(e){if(e.code==='SQLITE_CONSTRAINT_UNIQUE')e=httpError(409,'Event code already exists');next(e);}
});
router.put('/:id',authenticate,adminOnly,(req,res,next)=>{
 try{
  const v=eventSchema.parse(req.body);
  const current=db.prepare('SELECT * FROM events WHERE id=?').get(req.params.id);
  if(!current)throw httpError(404,'Event not found');
  db.prepare(`UPDATE events SET event_code=@eventCode,name=@name,venue=@venue,category=@category,starts_at=@startsAt,
   ticket_price=@ticketPrice,seats_available=@seatsAvailable,description=@description WHERE id=@id`).run({...v,id:req.params.id});
  res.json(publicEvent(db.prepare('SELECT * FROM events WHERE id=?').get(req.params.id)));
 }catch(e){if(e.code==='SQLITE_CONSTRAINT_UNIQUE')e=httpError(409,'Event code already exists');next(e);}
});
router.delete('/:id',authenticate,adminOnly,(req,res,next)=>{
 const tx=db.transaction(()=>{
  const event=db.prepare('SELECT id FROM events WHERE id=?').get(req.params.id);
  if(!event)throw httpError(404,'Event not found');
  const active=db.prepare("SELECT COUNT(*) n FROM bookings WHERE event_id=? AND status='confirmed'").get(req.params.id).n;
  if(active)throw httpError(409,'Cannot delete an event with confirmed bookings');
  db.prepare('DELETE FROM bookings WHERE event_id=?').run(req.params.id);
  db.prepare('DELETE FROM events WHERE id=?').run(req.params.id);
 });
 try{tx();res.status(204).end();}catch(e){next(e);}
});
router.post('/:id/add-seats',authenticate,adminOnly,(req,res,next)=>{
 try{
  const seats=z.number().int().positive().parse(req.body.seats);
  const result=db.prepare('UPDATE events SET seats_available=seats_available+? WHERE id=?').run(seats,req.params.id);
  if(!result.changes)throw httpError(404,'Event not found');
  res.json(publicEvent(db.prepare('SELECT * FROM events WHERE id=?').get(req.params.id)));
 }catch(e){next(e);}
});
export default router;
