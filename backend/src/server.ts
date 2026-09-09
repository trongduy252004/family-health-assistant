import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './config/db';
import authRoutes from './routes/auth.routes';
import familyRoutes from './routes/family.routes';
import vitalRoutes from './routes/vitalSign.routes';
import medicalRecordRoutes from './routes/medicalRecord.routes';
import reminderRoutes from './routes/reminder.routes';
import expenseRoutes from './routes/expense.routes';
import aiRoutes from './routes/ai.routes';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/health', async (req: Request, res: Response) => {
  try {
    const dbRes = await pool.query('SELECT NOW() as db_time, current_database() as db_name');
    res.status(200).json({
      status: 'OK',
      message: 'Backend and Database are fully connected',
      database: dbRes.rows[0].db_name,
      serverTime: dbRes.rows[0].db_time,
    });
  } catch (error) {
    res.status(500).json({ status: 'ERROR', error: (error as Error).message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});