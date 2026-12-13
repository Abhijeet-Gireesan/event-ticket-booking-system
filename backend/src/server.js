import dotenv from 'dotenv';
dotenv.config();
import { app } from './app.js';
import { seedAdmin } from './db.js';
seedAdmin();
const port=Number(process.env.PORT || 4000);
app.listen(port,()=>console.log(`API listening on http://localhost:${port}`));
