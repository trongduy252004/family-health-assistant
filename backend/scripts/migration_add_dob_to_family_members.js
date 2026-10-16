/**
 * Migration: Thêm cột date_of_birth vào bảng family_members
 * Chạy script này MỘT LẦN trên DB hiện tại để không phá vỡ dữ liệu cũ.
 *
 * Cách chạy:
 *   cd backend && node scripts/migration_add_dob_to_family_members.js
 */
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Bắt đầu migration: thêm date_of_birth vào family_members...');

    // Kiểm tra xem cột đã tồn tại chưa
    const checkCol = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'family_members' AND column_name = 'date_of_birth'
    `);

    if (checkCol.rows.length > 0) {
      console.log('✅ Cột date_of_birth đã tồn tại trong family_members. Bỏ qua migration.');
      return;
    }

    await client.query(`
      ALTER TABLE family_members
      ADD COLUMN date_of_birth DATE;

      COMMENT ON COLUMN family_members.date_of_birth IS
        'Ngày sinh riêng cho thành viên phụ thuộc (trẻ em, người cao tuổi không có tài khoản). '
        'Ưu tiên dùng trường này; fallback sang users.date_of_birth nếu thành viên có tài khoản.';
    `);

    console.log('✅ Migration hoàn tất: đã thêm cột family_members.date_of_birth (DATE, nullable).');
  } catch (err) {
    console.error('❌ Migration thất bại:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
