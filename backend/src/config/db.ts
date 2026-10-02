import { Pool } from 'pg';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
    })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'mysecretpassword',
      database: process.env.DB_NAME || 'family_health_db',
      max: 10,
      idleTimeoutMillis: 30000,
    });

let isPgConnected = false;

const initDbSchema = async () => {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE,
        phone VARCHAR(15) UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        date_of_birth DATE,
        gender VARCHAR(10),
        blood_type VARCHAR(5),
        height NUMERIC(5,2),
        weight NUMERIC(5,2),
        allergies TEXT,
        underlying_conditions TEXT,
        fcm_token TEXT,
        otp_code VARCHAR(10),
        otp_expires_at TIMESTAMP WITH TIME ZONE,
        is_verified BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP WITH TIME ZONE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE;
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

      CREATE TABLE IF NOT EXISTS families (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(100) NOT NULL,
        invite_code VARCHAR(20) UNIQUE NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS family_members (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_id UUID REFERENCES families(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        display_name VARCHAR(100) NOT NULL,
        role VARCHAR(20) NOT NULL,
        is_dependent BOOLEAN DEFAULT FALSE,
        managed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        relationship VARCHAR(50),
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS vital_signs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        systolic_bp INT,
        diastolic_bp INT,
        blood_glucose NUMERIC(5,2),
        glucose_state VARCHAR(20),
        heart_rate INT,
        temperature NUMERIC(4,1),
        temp_location VARCHAR(50),
        height NUMERIC(5,2),
        weight NUMERIC(5,2),
        bmi NUMERIC(4,2),
        warning_level VARCHAR(10) DEFAULT 'normal',
        notes TEXT,
        measured_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS medical_records (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        medical_facility VARCHAR(255) NOT NULL,
        record_type VARCHAR(20) NOT NULL,
        reason_for_visit TEXT NOT NULL,
        preliminary_diagnosis TEXT,
        doctor_conclusion TEXT,
        document_image_url TEXT,
        examination_date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS prescriptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
        prescription_name VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS medications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
        name VARCHAR(150) NOT NULL,
        dosage VARCHAR(50) NOT NULL,
        frequency VARCHAR(100) NOT NULL,
        timing JSONB NOT NULL,
        instructions VARCHAR(50),
        start_date DATE NOT NULL,
        end_date DATE
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reminder_type VARCHAR(30) NOT NULL,
        title VARCHAR(200) NOT NULL,
        notes TEXT,
        frequency_type VARCHAR(20) NOT NULL,
        reminder_times TIME[] NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS reminder_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
        scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        action_time TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS health_insurances (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        card_number VARCHAR(30) NOT NULL,
        registered_hospital VARCHAR(255) NOT NULL,
        expiry_date DATE NOT NULL,
        card_image_url TEXT
      );

      CREATE TABLE IF NOT EXISTS medical_expenses (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        medical_record_id UUID REFERENCES medical_records(id) ON DELETE SET NULL,
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        consultation_fee NUMERIC(12,2) DEFAULT 0,
        lab_test_fee NUMERIC(12,2) DEFAULT 0,
        medicine_fee NUMERIC(12,2) DEFAULT 0,
        insurance_covered NUMERIC(12,2) DEFAULT 0,
        total_amount NUMERIC(12,2) NOT NULL,
        expense_date DATE NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_conversations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(10),
        content TEXT NOT NULL,
        intent VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Khám bệnh';
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS receipt_url TEXT;
    `);
    console.log('✅ [PostgreSQL Schema]: Khởi tạo các bảng cơ sở dữ liệu PostgreSQL thành công.');
  } catch (err) {
    console.warn('Lỗi khởi tạo schema PostgreSQL:', (err as Error).message);
  }
};

pool.connect((err, client, done) => {
  if (err) {
    console.warn('⚠️ [PostgreSQL]: Chưa kết nối được DB Postgres. Hệ thống chuyển sang kho dữ liệu In-Memory Fallback.');
    isPgConnected = false;
  } else {
    console.log('✅ [PostgreSQL]: Đã kết nối thành công với PostgreSQL Database.');
    isPgConnected = true;
    if (done) done();
    initDbSchema();
  }
});

// Kho lưu trữ In-Memory Fallback
const inMemoryStore = {
  users: [] as any[],
  families: [] as any[],
  familyMembers: [] as any[],
  vitalSigns: [] as any[],
  medicalRecords: [] as any[],
  prescriptions: [] as any[],
  medications: [] as any[],
  reminders: [] as any[],
  reminderLogs: [] as any[],
  healthInsurances: [] as any[],
  medicalExpenses: [] as any[],
  aiConversations: [] as any[],
};

// SQL Query Parser & In-Memory Executor Fallback
async function executeInMemoryQuery(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  const sql = text.trim();

  if (sql.includes('SELECT NOW()')) {
    return { rows: [{ db_time: new Date(), db_name: 'family_health_inmemory' }], rowCount: 1 };
  }

  if (sql.includes('SELECT id FROM users WHERE')) {
    const email = params[0];
    const phone = params[1];
    const found = inMemoryStore.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );
    return { rows: found ? [{ id: found.id }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('INSERT INTO users')) {
    const newUser = {
      id: crypto.randomUUID(),
      full_name: params[0],
      email: params[1],
      phone: params[2],
      password_hash: params[3],
      date_of_birth: null,
      gender: null,
      blood_type: null,
      height: null,
      weight: null,
      allergies: null,
      underlying_conditions: null,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.users.push(newUser);

    const familyId = crypto.randomUUID();
    const newFam = {
      id: familyId,
      name: `Gia đình ${newUser.full_name}`,
      invite_code: crypto.randomBytes(3).toString('hex').toUpperCase(),
      created_by: newUser.id,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.families.push(newFam);

    const newMember = {
      id: crypto.randomUUID(),
      family_id: familyId,
      user_id: newUser.id,
      display_name: newUser.full_name,
      role: 'owner',
      is_dependent: false,
      relationship: 'Chủ hộ',
      joined_at: new Date().toISOString(),
    };
    inMemoryStore.familyMembers.push(newMember);

    return { rows: [newUser], rowCount: 1 };
  }

  if (sql.includes('SELECT * FROM users WHERE email = $1 OR phone = $1')) {
    const account = params[0];
    const found = inMemoryStore.users.find((u) => u.email === account || u.phone === account);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('SELECT id, full_name, email, phone')) {
    const userId = params[0];
    const found = inMemoryStore.users.find((u) => u.id === userId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('UPDATE users')) {
    const userId = params[8] || params[1];
    const user = inMemoryStore.users.find((u) => u.id === userId);
    if (user) {
      if (params.length >= 9) {
        if (params[0] !== null && params[0] !== undefined) user.full_name = params[0];
        if (params[1] !== null && params[1] !== undefined) user.date_of_birth = params[1];
        if (params[2] !== null && params[2] !== undefined) user.gender = params[2];
        if (params[3] !== null && params[3] !== undefined) user.blood_type = params[3];
        if (params[4] !== null && params[4] !== undefined) user.height = params[4];
        if (params[5] !== null && params[5] !== undefined) user.weight = params[5];
        if (params[6] !== null && params[6] !== undefined) user.allergies = params[6];
        if (params[7] !== null && params[7] !== undefined) user.underlying_conditions = params[7];
      }
      return { rows: [user], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('SELECT id, name FROM families WHERE invite_code = $1')) {
    const code = (params[0] || '').toString().trim().toUpperCase();
    const found = inMemoryStore.families.find((f) => (f.invite_code || '').toUpperCase() === code);
    return { rows: found ? [{ id: found.id, name: found.name }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [{ id: found.id }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM families WHERE id = $1')) {
    const famId = params[0];
    const found = inMemoryStore.families.find((f) => f.id === famId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members WHERE family_id = $1 AND user_id = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [{ id: found.id, role: found.role }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members') && sql.includes('managed_by = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find(
      (m) => m.family_id === famId && (m.user_id === uId || m.managed_by === uId)
    );
    return { rows: found ? [{ role: found.role }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members fm') && sql.includes('JOIN families f')) {
    const userId = params[0];
    const members = inMemoryStore.familyMembers.filter((fm) => fm.user_id === userId || fm.managed_by === userId);
    const result = members.map((fm) => {
      const fam = inMemoryStore.families.find((f) => f.id === fm.family_id) || { name: 'Gia đình mặc định', invite_code: 'FH89AB' };
      const managerUser = fm.managed_by ? inMemoryStore.users.find((u) => u.id === fm.managed_by) : null;
      return {
        family_id: fm.family_id,
        family_name: fam.name,
        invite_code: fam.invite_code,
        member_id: fm.id,
        role: fm.role,
        display_name: fm.display_name,
        relationship: fm.relationship,
        is_dependent: fm.is_dependent || false,
        managed_by: fm.managed_by || null,
        manager_name: managerUser ? managerUser.full_name : null,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('FROM family_members fm') && sql.includes('WHERE fm.family_id = $1')) {
    const famId = params[0];
    const members = inMemoryStore.familyMembers.filter((fm) => fm.family_id === famId);
    const result = members.map((fm) => {
      const managerUser = fm.managed_by ? inMemoryStore.users.find((u) => u.id === fm.managed_by) : null;
      return {
        member_id: fm.id,
        family_id: fm.family_id,
        user_id: fm.user_id,
        display_name: fm.display_name,
        role: fm.role,
        is_dependent: fm.is_dependent || false,
        managed_by: fm.managed_by || null,
        relationship: fm.relationship,
        joined_at: fm.joined_at,
        manager_name: managerUser ? managerUser.full_name : null,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('INSERT INTO families')) {
    const newFam = {
      id: crypto.randomUUID(),
      name: params[0],
      invite_code: params[1],
      created_by: params[2],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.families.push(newFam);
    return { rows: [newFam], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO family_members')) {
    const isDependent = sql.includes('TRUE') || sql.includes('true') || params[4] === true;
    const isOwner = sql.includes("'owner'") || params[3] === 'owner';
    const newMem = {
      id: crypto.randomUUID(),
      family_id: params[0],
      user_id: isDependent ? null : params[1],
      display_name: isDependent ? params[1] : params[2],
      role: isOwner ? 'owner' : 'member',
      is_dependent: isDependent,
      managed_by: isDependent ? params[2] : null,
      relationship: params[params.length - 1] || 'Thành viên',
      joined_at: new Date().toISOString(),
    };
    inMemoryStore.familyMembers.push(newMem);
    return { rows: [newMem], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO vital_signs')) {
    const newVital = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      recorded_by: params[1],
      systolic_bp: params[2],
      diastolic_bp: params[3],
      blood_glucose: params[4],
      glucose_state: params[5],
      heart_rate: params[6],
      temperature: params[7],
      temp_location: params[8],
      height: params[9],
      weight: params[10],
      bmi: params[11],
      warning_level: params[12] || 'normal',
      notes: params[13],
      measured_at: params[14] || new Date().toISOString(),
    };
    inMemoryStore.vitalSigns.push(newVital);
    return { rows: [newVital], rowCount: 1 };
  }

  if (sql.includes('UPDATE vital_signs')) {
    const id = params[13] || params[params.length - 1];
    const item = inMemoryStore.vitalSigns.find((v) => v.id === id);
    if (item) {
      if (params[0] !== null && params[0] !== undefined) item.systolic_bp = params[0];
      if (params[1] !== null && params[1] !== undefined) item.diastolic_bp = params[1];
      if (params[2] !== null && params[2] !== undefined) item.blood_glucose = params[2];
      if (params[3] !== null && params[3] !== undefined) item.glucose_state = params[3];
      if (params[4] !== null && params[4] !== undefined) item.heart_rate = params[4];
      if (params[5] !== null && params[5] !== undefined) item.temperature = params[5];
      if (params[6] !== null && params[6] !== undefined) item.temp_location = params[6];
      if (params[7] !== null && params[7] !== undefined) item.height = params[7];
      if (params[8] !== null && params[8] !== undefined) item.weight = params[8];
      if (params[9] !== null && params[9] !== undefined) item.bmi = params[9];
      if (params[10] !== null && params[10] !== undefined) item.warning_level = params[10];
      if (params[11] !== null && params[11] !== undefined) item.notes = params[11];
      if (params[12] !== null && params[12] !== undefined) item.measured_at = params[12];
      return { rows: [item], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM vital_signs')) {
    const id = params[0];
    const prevLen = inMemoryStore.vitalSigns.length;
    const item = inMemoryStore.vitalSigns.find((v) => v.id === id);
    inMemoryStore.vitalSigns = inMemoryStore.vitalSigns.filter((v) => v.id !== id);
    const count = prevLen - inMemoryStore.vitalSigns.length;
    return { rows: item ? [item] : [], rowCount: count };
  }

  if (sql.includes('FROM vital_signs')) {
    const memberId = params[0];
    const list = inMemoryStore.vitalSigns
      .filter((v) => v.family_member_id === memberId || v.id === memberId)
      .sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime());
    return { rows: list, rowCount: list.length };
  }

  if (sql.includes('INSERT INTO medical_records')) {
    const newRecord = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      recorded_by: params[1],
      medical_facility: params[2],
      record_type: params[3],
      reason_for_visit: params[4],
      preliminary_diagnosis: params[5],
      doctor_conclusion: params[6],
      document_image_url: params[7],
      examination_date: params[8],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.medicalRecords.push(newRecord);
    return { rows: [newRecord], rowCount: 1 };
  }

  if (sql.includes('UPDATE medical_records')) {
    const id = params[7] || params[params.length - 1];
    const record = inMemoryStore.medicalRecords.find((r) => r.id === id);
    if (record) {
      if (params[0] !== null && params[0] !== undefined) record.medical_facility = params[0];
      if (params[1] !== null && params[1] !== undefined) record.record_type = params[1];
      if (params[2] !== null && params[2] !== undefined) record.reason_for_visit = params[2];
      if (params[3] !== undefined) record.preliminary_diagnosis = params[3];
      if (params[4] !== undefined) record.doctor_conclusion = params[4];
      if (params[5] !== undefined) record.document_image_url = params[5];
      if (params[6] !== null && params[6] !== undefined) record.examination_date = params[6];
      return { rows: [record], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM medications')) {
    const recordId = params[0];
    const presIds = inMemoryStore.prescriptions.filter((p) => p.medical_record_id === recordId).map((p) => p.id);
    const prevLen = inMemoryStore.medications.length;
    inMemoryStore.medications = inMemoryStore.medications.filter((m) => !presIds.includes(m.prescription_id));
    return { rows: [], rowCount: prevLen - inMemoryStore.medications.length };
  }

  if (sql.includes('DELETE FROM prescriptions')) {
    const recordId = params[0];
    const prevLen = inMemoryStore.prescriptions.length;
    inMemoryStore.prescriptions = inMemoryStore.prescriptions.filter((p) => p.medical_record_id !== recordId);
    return { rows: [], rowCount: prevLen - inMemoryStore.prescriptions.length };
  }

  if (sql.includes('INSERT INTO medical_expenses')) {
    const newExp = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      medical_record_id: params[1],
      category: params[2],
      consultation_fee: params[3],
      lab_test_fee: params[4],
      medicine_fee: params[5],
      insurance_covered: params[6],
      total_amount: params[7],
      expense_date: params[8],
      notes: params[9],
      receipt_url: params[10],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.medicalExpenses.push(newExp);
    return { rows: [newExp], rowCount: 1 };
  }

  if (sql.includes('DELETE FROM medical_records')) {
    const id = params[0];
    const prevLen = inMemoryStore.medicalRecords.length;
    const item = inMemoryStore.medicalRecords.find((r) => r.id === id);
    inMemoryStore.medicalRecords = inMemoryStore.medicalRecords.filter((r) => r.id !== id);
    const count = prevLen - inMemoryStore.medicalRecords.length;
    return { rows: item ? [item] : [], rowCount: count };
  }

  if (sql.includes('INSERT INTO prescriptions')) {
    const newPres = {
      id: crypto.randomUUID(),
      medical_record_id: params[0],
      prescription_name: params[1],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.prescriptions.push(newPres);
    return { rows: [newPres], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO medications')) {
    const newMed = {
      id: crypto.randomUUID(),
      prescription_id: params[0],
      name: params[1],
      dosage: params[2],
      frequency: params[3],
      timing: params[4],
      instructions: params[5],
      start_date: params[6],
      end_date: params[7],
    };
    inMemoryStore.medications.push(newMed);
    return { rows: [newMed], rowCount: 1 };
  }

  if (sql.includes('FROM medical_records mr')) {
    const memberId = params[0];
    const records = inMemoryStore.medicalRecords.filter((r) => r.family_member_id === memberId || r.id === memberId);
    const result = records.map((r) => {
      const pres = inMemoryStore.prescriptions.filter((p) => p.medical_record_id === r.id).map((p) => ({
        ...p,
        medications: inMemoryStore.medications.filter((m) => m.prescription_id === p.id),
      }));
      return {
        ...r,
        recorder_name: 'Bác sĩ / Người giám hộ',
        prescriptions: pres,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('INSERT INTO reminders')) {
    const newRem = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      created_by: params[1],
      reminder_type: params[2],
      title: params[3],
      notes: params[4],
      frequency_type: params[5],
      reminder_times: params[6],
      is_active: true,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.reminders.push(newRem);
    return { rows: [newRem], rowCount: 1 };
  }

  if (sql.includes('FROM reminders r')) {
    const memberId = params[0];
    const list = inMemoryStore.reminders.filter((r) => r.family_member_id === memberId && r.is_active !== false);
    const result = list.map((r) => ({
      ...r,
      creator_name: 'Chủ hộ',
      recent_logs: inMemoryStore.reminderLogs.filter((l) => l.reminder_id === r.id),
    }));
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('UPDATE reminders')) {
    const reminderId = params[params.length - 1];
    const remIndex = inMemoryStore.reminders.findIndex((r) => r.id === reminderId);
    if (remIndex !== -1) {
      const rem = inMemoryStore.reminders[remIndex];
      if (params[0] !== undefined && params[0] !== null) rem.reminder_type = params[0];
      if (params[1] !== undefined && params[1] !== null) rem.title = params[1];
      if (params[2] !== undefined && params[2] !== null) rem.notes = params[2];
      if (params[3] !== undefined && params[3] !== null) rem.frequency_type = params[3];
      if (params[4] !== undefined && params[4] !== null) rem.reminder_times = params[4];
      if (params[5] !== undefined && params[5] !== null) rem.is_active = params[5];
      return { rows: [rem], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM reminders')) {
    const reminderId = params[0];
    const remIndex = inMemoryStore.reminders.findIndex((r) => r.id === reminderId);
    if (remIndex !== -1) {
      inMemoryStore.reminders[remIndex].is_active = false;
      const deleted = inMemoryStore.reminders.splice(remIndex, 1)[0];
      return { rows: [deleted], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('INSERT INTO reminder_logs')) {
    const newLog = {
      id: crypto.randomUUID(),
      reminder_id: params[0],
      scheduled_time: params[1],
      status: params[2],
      action_time: new Date().toISOString(),
    };
    inMemoryStore.reminderLogs.push(newLog);
    return { rows: [newLog], rowCount: 1 };
  }

  if (sql.includes('DELETE FROM family_members')) {
    const memberId = params[0];
    const prevLen = inMemoryStore.familyMembers.length;
    inMemoryStore.familyMembers = inMemoryStore.familyMembers.filter((m) => m.id !== memberId);
    return { rows: [], rowCount: prevLen - inMemoryStore.familyMembers.length };
  }

  if (sql.includes('DELETE FROM families')) {
    const famId = params[0];
    inMemoryStore.families = inMemoryStore.families.filter((f) => f.id !== famId);
    inMemoryStore.familyMembers = inMemoryStore.familyMembers.filter((m) => m.family_id !== famId);
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes('UPDATE family_members') && sql.includes('display_name')) {
    const dispName = params[0];
    const rel = params[1];
    const memId = params[2];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memId);
    if (m) {
      m.display_name = dispName;
      if (rel) m.relationship = rel;
    }
    return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
  }

  if (sql.includes('FROM family_members') && sql.includes('WHERE fm.id = $1')) {
    const memId = params[0];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memId);
    if (m) {
      const fam = inMemoryStore.families.find((f) => f.id === m.family_id) || { name: 'Gia đình' };
      return { rows: [{ ...m, family_name: fam.name }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('UPDATE family_members SET role')) {
    const newRole = params[0];
    const memberId = params[1];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memberId);
    if (m) m.role = newRole;
    return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
  }

  if (sql.includes('SELECT role FROM family_members') || sql.includes('SELECT id, role FROM family_members')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM ai_conversations')) {
    const userId = params[0];
    const list = inMemoryStore.aiConversations.filter((c) => c.user_id === userId);
    return { rows: list, rowCount: list.length };
  }

  return { rows: [], rowCount: 0 };
}

// Intercept Query Wrapper
const originalQuery = pool.query.bind(pool);
(pool as any).query = async function (text: string | any, params?: any[], callback?: any) {
  if (typeof params === 'function') {
    callback = params;
    params = undefined;
  }
  let sqlText = typeof text === 'string' ? text : text?.text || '';
  let sqlParams = params || (typeof text === 'object' ? text?.values : []);

  if (isPgConnected) {
    try {
      const res = await originalQuery(sqlText, sqlParams);
      if (callback) callback(null, res);
      return res;
    } catch (err) {
      console.warn('PostgreSQL query error, falling back to In-Memory store:', (err as Error).message);
      const res = await executeInMemoryQuery(sqlText, sqlParams);
      if (callback) callback(null, res);
      return res;
    }
  }
  const res = await executeInMemoryQuery(sqlText, sqlParams);
  if (callback) callback(null, res);
  return res;
};

// Client Connect Interceptor cho Transaction (BEGIN, COMMIT, ROLLBACK)
const originalConnect = pool.connect.bind(pool);
(pool as any).connect = function (...args: any[]) {
  if (typeof args[0] === 'function') {
    return (originalConnect as any)(...args);
  }
  if (isPgConnected) {
    return originalConnect();
  }
  return Promise.resolve({
    query: async (text: string | any, params?: any[]) => {
      let sqlText = typeof text === 'string' ? text : text?.text || '';
      let sqlParams = params || (typeof text === 'object' ? text?.values : []);
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sqlText.trim().toUpperCase())) {
        return { rows: [], rowCount: 0 };
      }
      return await executeInMemoryQuery(sqlText, sqlParams);
    },
    release: () => {},
  });
};