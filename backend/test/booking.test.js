import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testDatabaseFile=path.join(os.tmpdir(),`event-booking-tests-${process.pid}-${randomUUID()}.sqlite`);
process.env.DATABASE_FILE=testDatabaseFile;
const { db }=await import('../src/db.js');
const { app }=await import('../src/app.js');

let server,base,userToken,adminToken,eventId,bookingId;
const request=async(path,method='GET',body,token)=>{
 const response=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:response.status,data:response.status===204?null:await response.json()};
};
test.before(async()=>{
 db.exec('DELETE FROM bookings; DELETE FROM events; DELETE FROM users;');
 const userId=randomUUID();
 db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(userId,'Test User','test@example.com',bcrypt.hashSync('password123',4),'user');
 const adminId=randomUUID();
 db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(adminId,'Admin User','admin@test.example',bcrypt.hashSync('password123',4),'admin');
 server=http.createServer(app); await new Promise(r=>server.listen(0,r)); base=`http://127.0.0.1:${server.address().port}`;
 const login=await request('/api/auth/login','POST',{email:'test@example.com',password:'password123'}); userToken=login.data.token;
 const adminLogin=await request('/api/auth/login','POST',{email:'admin@test.example',password:'password123'}); adminToken=adminLogin.data.token;
 eventId=randomUUID();
 db.prepare(`INSERT INTO events(id,event_code,name,venue,category,starts_at,ticket_price,seats_available)
 VALUES(?,?,?,?,?,?,?,?)`).run(eventId,'TDD-001','TDD Concert','Bengaluru Arena','concert',new Date(Date.now()+86400000).toISOString(),500,3);
});
test.after(async()=>{
 if(server)await new Promise(resolve=>server.close(resolve));
 db.close();
 for(const suffix of ['', '-wal', '-shm'])fs.rmSync(`${testDatabaseFile}${suffix}`,{force:true});
});
const createEvent=({eventCode=`TEST-${randomUUID()}`,name='Test Event',startsAt=new Date(Date.now()+86400000).toISOString(),ticketPrice=500,seatsAvailable=5}={})=>{
 const id=randomUUID();
 db.prepare(`INSERT INTO events(id,event_code,name,venue,category,starts_at,ticket_price,seats_available)
 VALUES(?,?,?,?,?,?,?,?)`).run(id,eventCode,name,'Test Venue','concert',startsAt,ticketPrice,seatsAvailable);
 return id;
};
test('booking rejects zero tickets and leaves inventory unchanged',async()=>{
 const r=await request(`/api/events/${eventId}/book`,'POST',{tickets:0},userToken);
 assert.equal(r.status,400);
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available,3);
});
test('booking reduces seats and records booking-time total',async()=>{
 const r=await request(`/api/events/${eventId}/book`,'POST',{tickets:2},userToken);
 assert.equal(r.status,201); assert.equal(r.data.totalPrice,1000); bookingId=r.data.id;
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available,1);
});
test('overbooking is rejected without changing inventory',async()=>{
 const r=await request(`/api/events/${eventId}/book`,'POST',{tickets:2},userToken);
 assert.equal(r.status,409);
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available,1);
});
test('cancellation restores seats and cannot be repeated',async()=>{
 const r=await request(`/api/bookings/${bookingId}/cancel`,'POST',{},userToken);
 assert.equal(r.status,200); assert.equal(r.data.status,'cancelled');
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventId).seats_available,3);
 const again=await request(`/api/bookings/${bookingId}/cancel`,'POST',{},userToken);
 assert.equal(again.status,409);
});
test('booking endpoints require authentication',async()=>{
 const r=await request(`/api/events/${eventId}/book`,'POST',{tickets:1});
 assert.equal(r.status,401);
});
test('event creation is restricted to admins',async()=>{
 const payload={eventCode:'USER-CANNOT-CREATE',name:'Unauthorized Event',venue:'Test Venue',category:'concert',startsAt:new Date(Date.now()+86400000).toISOString(),ticketPrice:500,seatsAvailable:10};
 const r=await request('/api/events','POST',payload,userToken);
 assert.equal(r.status,403);
});
test('admins can create events and duplicate event codes are rejected',async()=>{
 const payload={eventCode:'ADMIN-CREATE-1',name:'Admin Event',venue:'Test Venue',category:'concert',startsAt:new Date(Date.now()+86400000).toISOString(),ticketPrice:500,seatsAvailable:10};
 const created=await request('/api/events','POST',payload,adminToken);
 assert.equal(created.status,201);
 const duplicate=await request('/api/events','POST',{...payload,name:'Duplicate'},adminToken);
 assert.equal(duplicate.status,409);
 assert.match(duplicate.data.error,/code already exists/i);
 const update=await request(`/api/events/${created.data.id}`,'PUT',{...payload,name:'Updated Admin Event'},adminToken);
 assert.equal(update.status,200);
 assert.equal(update.data.name,'Updated Admin Event');
 const addSeats=await request(`/api/events/${created.data.id}/add-seats`,'POST',{seats:5},adminToken);
 assert.equal(addSeats.status,200);
 assert.equal(addSeats.data.seatsAvailable,15);
});
test('admin catalogue is protected and includes past events',async()=>{
 createEvent({eventCode:'ADMIN-PAST',startsAt:new Date(Date.now()-86400000).toISOString()});
 const denied=await request('/api/events/admin');
 assert.equal(denied.status,401);
 const results=await request('/api/events/admin','GET',undefined,adminToken);
 assert.equal(results.status,200);
 assert.ok(results.data.some(event=>event.eventCode==='ADMIN-PAST'));
});
test('past events cannot be booked',async()=>{
 const pastId=createEvent({startsAt:new Date(Date.now()-60000).toISOString(),seatsAvailable:4});
 const r=await request(`/api/events/${pastId}/book`,'POST',{tickets:1},userToken);
 assert.equal(r.status,409);
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(pastId).seats_available,4);
});
test('only the booking owner can cancel a booking',async()=>{
 const eventToBook=createEvent({seatsAvailable:4});
 const booked=await request(`/api/events/${eventToBook}/book`,'POST',{tickets:1},userToken);
 const otherId=randomUUID();
 db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(otherId,'Other User',`${otherId}@test.example`,bcrypt.hashSync('password123',4),'user');
 const otherLogin=await request('/api/auth/login','POST',{email:`${otherId}@test.example`,password:'password123'});
 const cancel=await request(`/api/bookings/${booked.data.id}/cancel`,'POST',{},otherLogin.data.token);
 assert.equal(cancel.status,403);
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventToBook).seats_available,3);
});
test('bookings cannot be cancelled after an event starts',async()=>{
 const eventToBook=createEvent({seatsAvailable:4});
 const booked=await request(`/api/events/${eventToBook}/book`,'POST',{tickets:2},userToken);
 db.prepare('UPDATE events SET starts_at=? WHERE id=?').run(new Date(Date.now()-60000).toISOString(),eventToBook);
 const cancel=await request(`/api/bookings/${booked.data.id}/cancel`,'POST',{},userToken);
 assert.equal(cancel.status,409);
 assert.equal(db.prepare('SELECT seats_available FROM events WHERE id=?').get(eventToBook).seats_available,2);
});
test('event deletion is blocked while confirmed bookings exist',async()=>{
 const eventToBook=createEvent({seatsAvailable:4});
 const booked=await request(`/api/events/${eventToBook}/book`,'POST',{tickets:1},userToken);
 const blocked=await request(`/api/events/${eventToBook}`,'DELETE',undefined,adminToken);
 assert.equal(blocked.status,409);
 await request(`/api/bookings/${booked.data.id}/cancel`,'POST',{},userToken);
 const deleted=await request(`/api/events/${eventToBook}`,'DELETE',undefined,adminToken);
 assert.equal(deleted.status,204);
 assert.equal(db.prepare('SELECT id FROM events WHERE id=?').get(eventToBook),undefined);
});
test('event search applies date and price range filters',async()=>{
 const soon=createEvent({eventCode:'SEARCH-SOON',name:'Search Soon',startsAt:new Date(Date.now()+2*86400000).toISOString(),ticketPrice:300});
 createEvent({eventCode:'SEARCH-LATER',name:'Search Later',startsAt:new Date(Date.now()+6*86400000).toISOString(),ticketPrice:900});
 const from=new Date(Date.now()+86400000).toISOString().slice(0,10);
 const to=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
 const results=await request(`/api/events/search?${new URLSearchParams({from,to,minPrice:'250',maxPrice:'400'})}`);
 assert.ok(results.data.some(event=>event.id===soon));
 assert.ok(!results.data.some(event=>event.name==='Search Later'));
});
test('event search includes events through the end date and rejects invalid filters',async()=>{
 const startsAt=new Date(Date.now()+2*86400000);
 const sameDay=createEvent({eventCode:'SEARCH-END-OF-DAY',startsAt:startsAt.toISOString(),ticketPrice:350});
 const day=startsAt.toISOString().slice(0,10);
 const results=await request(`/api/events/search?${new URLSearchParams({from:day,to:day,minPrice:'350',maxPrice:'350'})}`);
 assert.ok(results.data.some(event=>event.id===sameDay));
 const invalid=await request('/api/events/search?minPrice=not-a-price');
 assert.equal(invalid.status,400);
});
