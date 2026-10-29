import dotenv from 'dotenv';
dotenv.config({ override: true });
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { pool } from './config/db';
import authRoutes from './routes/auth.routes';
import familyRoutes from './routes/family.routes';
import vitalRoutes from './routes/vitalSign.routes';
import medicalRecordRoutes from './routes/medicalRecord.routes';
import reminderRoutes from './routes/reminder.routes';
import expenseRoutes from './routes/expense.routes';
import insuranceRoutes from './routes/insurance.routes';
import aiRoutes from './routes/ai.routes';
import emergencyRoutes from './routes/emergency.routes';
import reportRoutes from './routes/report.routes';
import treatmentRoutes from './routes/treatment.routes';
import vaccineRoutes from './routes/vaccine.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Express API Modules
app.use('/api/auth', authRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/treatment', treatmentRoutes);
app.use('/api/vaccine', vaccineRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/insurances', insuranceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/reports', reportRoutes);

app.get('/api/health', async (req: Request, res: Response) => {
  try {
    const dbRes = await pool.query('SELECT NOW() as db_time, current_database() as db_name');
    res.status(200).json({
      status: 'OK',
      message: 'Backend and Database are fully connected',
      database: dbRes.rows[0]?.db_name,
      serverTime: dbRes.rows[0]?.db_time,
    });
  } catch (error) {
    res.status(200).json({
      status: 'OK_OFFLINE_DB',
      message: 'Backend Express server is running (PostgreSQL connection optional)',
      serverTime: new Date().toISOString(),
    });
  }
});

// Phục vụ trực tiếp bản build Mobile App (Expo Web) và Web Portal (Hỗ trợ cả Cloud 24/7 & Local)
const resolveStaticDir = (candidates: string[]): string | null => {
  for (const candidate of candidates) {
    if (fs.existsSync( path.join(candidate, 'index.html') )) {
      return candidate;
    }
  }
  return null;
};

const mobileDistPath = resolveStaticDir([
  path.resolve(__dirname, '../../mobile/dist'),
  path.resolve(__dirname, '../public/mobile'),
  path.resolve(process.cwd(), 'public/mobile'),
]);

const webDistPath = resolveStaticDir([
  path.resolve(__dirname, '../../web/dist'),
  path.resolve(__dirname, '../public/portal'),
  path.resolve(process.cwd(), 'public/portal'),
]);

if (webDistPath) {
  app.use('/assets', express.static(path.join(webDistPath, 'assets')));
  app.use('/portal', express.static(webDistPath));
  app.use('/portal', (_req: Request, res: Response) => {
    res.sendFile(path.join(webDistPath, 'index.html'));
  });
}

if (mobileDistPath) {
  app.use(express.static(mobileDistPath));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/portal')) {
      return next();
    }
    res.sendFile(path.join(mobileDistPath, 'index.html'));
  });
}

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`[Family Health Backend] Express server running at http://0.0.0.0:${PORT}`);
});
