import { Pool } from 'pg';
import dotenv from 'dotenv';
import { vaccineDiseaseInfoSeed, vaccineScheduleOverrides } from '../src/data/vaccineDiseaseInfoSeed';

dotenv.config();

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2 })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'mysecretpassword',
      database: process.env.DB_NAME || 'family_health_db',
      max: 2,
    });

async function replaceVaccineScheduleData() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS vaccine_disease_info (
        disease_key VARCHAR(160) PRIMARY KEY,
        summary TEXT NOT NULL,
        transmission TEXT NOT NULL,
        concern TEXT NOT NULL,
        causative_agent TEXT,
        recommended_age TEXT,
        vaccine_schedule_detail TEXT,
        source_url TEXT,
        strain_details TEXT,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS causative_agent TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS recommended_age TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS vaccine_schedule_detail TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS source_url TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS strain_details TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    // Add newly introduced catalog entries without replacing administrator-edited disease information.
    for (const [diseaseKey, info] of Object.entries(vaccineDiseaseInfoSeed)) {
      await client.query(
        `INSERT INTO vaccine_disease_info
         (disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (disease_key) DO NOTHING`,
        [diseaseKey, info.summary, info.transmission, info.concern, info.causative_agent, info.recommended_age, info.vaccine_schedule_detail, info.source_url, info.strain_details || null]
      );
    }

    let updated = 0;
    const missing: string[] = [];
    for (const [diseaseKey, schedule] of Object.entries(vaccineScheduleOverrides)) {
      const result = await client.query(
        `UPDATE vaccine_disease_info
         SET recommended_age = $2, vaccine_schedule_detail = $3, updated_at = CURRENT_TIMESTAMP
         WHERE disease_key = $1`,
        [diseaseKey, schedule.recommended_age, schedule.vaccine_schedule_detail]
      );
      if (result.rowCount === 1) updated += 1;
      else missing.push(diseaseKey);
    }

    if (missing.length) {
      throw new Error(`Không tìm thấy bản ghi danh mục cho: ${missing.join(', ')}`);
    }

    const verification = await client.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE disease_key = 'bệnh tả')::int AS cholera_present,
              COUNT(*) FILTER (WHERE disease_key = ANY($1::varchar[]) AND recommended_age IS NOT NULL AND vaccine_schedule_detail IS NOT NULL)::int AS schedules_complete
       FROM vaccine_disease_info`,
      [Object.keys(vaccineScheduleOverrides)]
    );

    await client.query('COMMIT');
    return { ...verification.rows[0], updated, expected: Object.keys(vaccineScheduleOverrides).length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

replaceVaccineScheduleData()
  .then((result) => {
    console.log(`Đã thay lịch tham khảo trong danh mục database: ${result.updated}/${result.expected} bệnh; tổng danh mục ${result.total}; bệnh tả ${result.cholera_present ? 'đã có' : 'chưa có'}; lịch đầy đủ ${result.schedules_complete}/${result.expected}.`);
  })
  .catch((error) => {
    console.error('Không thể thay dữ liệu lịch tiêm trong database:', error.message || error);
    process.exitCode = 1;
  });
