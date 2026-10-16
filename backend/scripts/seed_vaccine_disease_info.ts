import { Pool } from 'pg';
import dotenv from 'dotenv';
import { vaccineDiseaseInfoSeed } from '../src/data/vaccineDiseaseInfoSeed';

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

async function seedVaccineDiseaseInfo() {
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

    for (const [diseaseKey, info] of Object.entries(vaccineDiseaseInfoSeed)) {
      await client.query(
        `INSERT INTO vaccine_disease_info
         (disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (disease_key) DO UPDATE SET
           causative_agent = COALESCE(vaccine_disease_info.causative_agent, EXCLUDED.causative_agent),
           recommended_age = COALESCE(vaccine_disease_info.recommended_age, EXCLUDED.recommended_age),
           vaccine_schedule_detail = COALESCE(vaccine_disease_info.vaccine_schedule_detail, EXCLUDED.vaccine_schedule_detail),
           source_url = COALESCE(vaccine_disease_info.source_url, EXCLUDED.source_url),
           strain_details = COALESCE(vaccine_disease_info.strain_details, EXCLUDED.strain_details)`,
        [diseaseKey, info.summary, info.transmission, info.concern, info.causative_agent, info.recommended_age, info.vaccine_schedule_detail, info.source_url, info.strain_details || null]
      );
    }

    const verification = await client.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE disease_key IN ('giời leo / đau dây thần kinh hậu zona', 'lao màng não', 'bệnh nền'))::int AS added_topics,
              COUNT(*) FILTER (WHERE disease_key = 'cúm mùa' AND strain_details IS NOT NULL)::int AS influenza_details
       FROM vaccine_disease_info`
    );
    await client.query('COMMIT');
    return verification.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedVaccineDiseaseInfo()
  .then((result) => {
    console.log(`Đã đồng bộ dữ liệu tiêm chủng: ${result.total} mục; nhóm mới ${result.added_topics}/3; thông tin cúm A/H3N2 và B: ${result.influenza_details ? 'đã có' : 'chưa có'}.`);
  })
  .catch((error) => {
    console.error('Không thể đồng bộ dữ liệu tiêm chủng vào database:', error.message || error);
    process.exitCode = 1;
  });
