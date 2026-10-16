import { Pool } from 'pg';
import dotenv from 'dotenv';
import { buildVaccineScheduleCatalogSeed } from '../src/data/vaccineScheduleTemplateSeed';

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

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        template_key TEXT NOT NULL UNIQUE,
        plan_key TEXT NOT NULL,
        disease_name VARCHAR(255) NOT NULL,
        disease_keys TEXT[] NOT NULL DEFAULT '{}',
        vaccine_label VARCHAR(200) NOT NULL,
        dose_order INT NOT NULL,
        dose_count INT NOT NULL,
        dose_name VARCHAR(150) NOT NULL,
        target_age_months INT NOT NULL DEFAULT 0,
        target_age_days INT NOT NULL DEFAULT 0,
        target_age_group VARCHAR(120) NOT NULL,
        route VARCHAR(30) NOT NULL DEFAULT 'injection',
        advance_alert_days INT NOT NULL DEFAULT 1,
        recurrence_months INT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        is_deprecated BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE vaccine_schedule_catalog ADD COLUMN IF NOT EXISTS is_deprecated BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE vaccine_schedule_catalog DROP CONSTRAINT IF EXISTS vaccine_schedule_catalog_plan_key_dose_order_target_age_gro_key;
      CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog_diseases (
        template_id UUID NOT NULL REFERENCES vaccine_schedule_catalog(id) ON DELETE CASCADE,
        disease_key VARCHAR(160) NOT NULL REFERENCES vaccine_disease_info(disease_key) ON DELETE CASCADE,
        PRIMARY KEY (template_id, disease_key)
      );
      ALTER TABLE vaccine_schedules ADD COLUMN IF NOT EXISTS catalog_template_id UUID REFERENCES vaccine_schedule_catalog(id) ON DELETE SET NULL;
    `);

    const templates = buildVaccineScheduleCatalogSeed();
    for (const template of templates) {
      const route = /uống/i.test(template.name) || /uống/i.test(template.doseName) ? 'oral' : 'injection';
      await client.query(
        `INSERT INTO vaccine_schedule_catalog
         (template_key, plan_key, disease_name, disease_keys, vaccine_label, dose_order, dose_count, dose_name,
          target_age_months, target_age_days, target_age_group, route, advance_alert_days, recurrence_months, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (template_key) DO UPDATE SET
           plan_key = EXCLUDED.plan_key, disease_name = EXCLUDED.disease_name, disease_keys = EXCLUDED.disease_keys,
           vaccine_label = EXCLUDED.vaccine_label, dose_order = EXCLUDED.dose_order, dose_count = EXCLUDED.dose_count,
           dose_name = EXCLUDED.dose_name, target_age_months = EXCLUDED.target_age_months,
           target_age_days = EXCLUDED.target_age_days, target_age_group = EXCLUDED.target_age_group,
           route = EXCLUDED.route, advance_alert_days = EXCLUDED.advance_alert_days,
           recurrence_months = EXCLUDED.recurrence_months, is_active = EXCLUDED.is_active,
           updated_at = CURRENT_TIMESTAMP`,
        [template.templateKey, template.planKey, template.disease, template.diseaseKeys, template.disease,
          template.doseOrder, template.doseCount, template.doseName, template.ageMonths, template.ageDays || 0,
          template.ageGroup, route, template.advanceAlertDays, template.recurrenceMonths || null, template.isActive !== false]
      );
      const catalogId = await client.query('SELECT id FROM vaccine_schedule_catalog WHERE template_key = $1', [template.templateKey]);
      for (const diseaseKey of template.diseaseKeys) {
        await client.query(
          'INSERT INTO vaccine_schedule_catalog_diseases (template_id, disease_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [catalogId.rows[0].id, diseaseKey]
        );
      }
    }
    await client.query(
      `UPDATE vaccine_schedule_catalog SET is_active = FALSE, is_deprecated = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE template_key = ANY($1::text[]) AND NOT (template_key = ANY($2::text[]))`,
      [templates.map((template) => template.legacyTemplateKey), templates.map((template) => template.templateKey)]
    );

    await client.query(
      `WITH unique_matches AS (
         SELECT s.id AS schedule_id, MIN(c.id::text)::uuid AS template_id
         FROM vaccine_schedules s
         JOIN vaccine_schedule_catalog c
           ON s.disease_prevented = c.disease_name
          AND s.dose_order = c.dose_order
          AND s.target_age_months IS NOT DISTINCT FROM c.target_age_months
          AND s.target_age_group = c.target_age_group
          AND c.is_deprecated = FALSE
         WHERE s.catalog_template_id IS NULL
         GROUP BY s.id HAVING COUNT(*) = 1
       )
       UPDATE vaccine_schedules s SET catalog_template_id = m.template_id
       FROM unique_matches m WHERE s.id = m.schedule_id`
    );
    const result = await client.query(
      `SELECT COUNT(*)::int AS all_templates,
              COUNT(*) FILTER (WHERE is_active)::int AS templates,
              COUNT(DISTINCT disease_name)::int AS diseases,
              (SELECT COUNT(DISTINCT d.template_id)::int FROM vaccine_schedule_catalog_diseases d
               JOIN vaccine_schedule_catalog c ON c.id = d.template_id WHERE c.is_deprecated = FALSE) AS mapped,
              (SELECT COUNT(*)::int FROM vaccine_schedules WHERE status = 'completed') AS completed_preserved,
              (SELECT COUNT(*)::int FROM vaccine_schedules WHERE catalog_template_id IS NOT NULL) AS linked_schedules
       FROM vaccine_schedule_catalog WHERE is_deprecated = FALSE`
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate()
  .then((result) => console.log(`Danh mục lịch chuẩn đã sẵn sàng: ${result.all_templates} mốc (${result.templates} bật tự tạo), ${result.diseases} nhóm bệnh, ${result.mapped} mốc map thông tin bệnh; ${result.linked_schedules} lịch trẻ được nối; ${result.completed_preserved} mũi hoàn tất được giữ nguyên.`))
  .catch((error) => {
    console.error('Không thể tạo danh mục lịch tiêm chuẩn:', error.message || error);
    process.exitCode = 1;
  });
