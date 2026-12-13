import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { id, httpError } from '../utils.js';
import { authenticate } from '../middleware/auth.js';
const router=Router();
router.use(authenticate);
router.get('/me',(req,res)=>{
 const rows=db.prepare(`SELECT b.*,e.name event_name,e.venue,e.starts_at FROM bookings b
  JOIN events e ON e.id=b.event_id WHERE b.user_id=? ORDER BY b.booked_at DESC`).all(req.auth.sub);
 res.json(rows.map(b=>({id:b.id,eventId:b.event_id,eventName:b.event_name,venue:b.venue,startsAt:b.starts_at,tickets:b.tickets,totalPrice:b.total_price,bookedAt:b.booked_at,status:b.status})));
});
router.post('/:id/cancel',(req,res,next)=>{
 try{
  const tx=db.transaction(()=>{
   const b=db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id);
   if(!b)throw httpError(404,'Booking not found');
   if(b.user_id!==req.auth.sub)throw httpError(403,'You can only cancel your own bookings');
   if(b.status==='cancelled')throw httpError(409,'Booking has already been cancelled');
   const event=db.prepare('SELECT * FROM events WHERE id=?').get(b.event_id);
   if(new Date(event.starts_at).getTime()<=Date.now())throw httpError(409,'Bookings can only be cancelled before the event starts');
   db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(b.id);
   db.prepare('UPDATE events SET seats_available=seats_available+? WHERE id=?').run(b.tickets,b.event_id);
   return db.prepare('SELECT * FROM bookings WHERE id=?').get(b.id);
  });
  const b=tx();res.json({id:b.id,status:b.status});
 }catch(e){next(e);}
});
export default router;
