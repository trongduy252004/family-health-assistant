const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function test() {
  try {
    console.log('🔄 Connecting to Neon Cloud PostgreSQL...');
    const nowRes = await pool.query('SELECT NOW() as now, current_database() as db');
    console.log('✅ Connected to Neon successfully!');
    console.log('📊 Database Name:', nowRes.rows[0].db);
    console.log('⏰ Server Time:', nowRes.rows[0].now);

    const tablesRes = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

    console.log('📋 Current tables in database:', tablesRes.rows.map(r => r.table_name));
    await pool.end();
  } catch (err) {
    console.error('❌ Connection failed:', err.message);
  }
}

test();
