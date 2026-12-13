import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { id, httpError } from '../utils.js';
import { authenticate } from '../middleware/auth.js';
const router=Router();
router.post('/:id/book',authenticate,(req,res,next)=>{
 try{
  const {tickets}=z.object({tickets:z.number().int().min(1)}).parse(req.body);
  const tx=db.transaction(()=>{
   const event=db.prepare('SELECT * FROM events WHERE id=?').get(req.params.id);
   if(!event)throw httpError(404,'Event not found');
   if(new Date(event.starts_at).getTime()<=Date.now())throw httpError(409,'Past or started events cannot be booked');
   if(tickets>event.seats_available)throw httpError(409,'Not enough seats available');
   // Conditional update is an additional guard against overselling.
   const changed=db.prepare('UPDATE events SET seats_available=seats_available-? WHERE id=? AND seats_available>=?').run(tickets,event.id,tickets);
   if(!changed.changes)throw httpError(409,'Not enough seats available');
   const booking={id:id(),userId:req.auth.sub,eventId:event.id,tickets,totalPrice:Number((event.ticket_price*tickets).toFixed(2)),bookedAt:new Date().toISOString(),status:'confirmed'};
   db.prepare('INSERT INTO bookings(id,user_id,event_id,tickets,total_price,booked_at,status) VALUES(@id,@userId,@eventId,@tickets,@totalPrice,@bookedAt,@status)').run(booking);
   return booking;
  });
  res.status(201).json(tx());
 }catch(e){next(e);}
});
export default router;
