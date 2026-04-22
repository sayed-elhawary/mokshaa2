const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const path = require('path');
const bcrypt = require('bcryptjs');

let db = null;

async function initializeDatabase() {
  // فتح قاعدة البيانات
  db = await open({
    filename: path.join(__dirname, process.env.DB_PATH || 'database.sqlite'),
    driver: sqlite3.Database
  });

  // تمكين القيود الخارجية
  await db.exec('PRAGMA foreign_keys = ON');

  // إنشاء الجداول
  await createTables();
  
  // إدخال البيانات الأولية
  await seedInitialData();

  console.log('✅ Database initialized successfully');
  return db;
}

async function createTables() {
  // جدول المستخدمين
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      phone TEXT,
      role TEXT DEFAULT 'user',
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // جدول الجهات الحكومية
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ministries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      description TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // جدول المبادرات
  await db.exec(`
    CREATE TABLE IF NOT EXISTS initiatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ministry_id INTEGER,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      description_ar TEXT,
      deadline DATE,
      seats INTEGER,
      duration TEXT,
      min_age INTEGER,
      max_age INTEGER,
      requirements TEXT,
      benefits TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (ministry_id) REFERENCES ministries(id) ON DELETE CASCADE
    )
  `);

  // جدول البرامج والمنح
  await db.exec(`
    CREATE TABLE IF NOT EXISTS programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ministry_id INTEGER,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      description_ar TEXT,
      deadline DATE,
      grant_amount TEXT,
      type TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (ministry_id) REFERENCES ministries(id) ON DELETE CASCADE
    )
  `);

  // جدول المحافظات
  await db.exec(`
    CREATE TABLE IF NOT EXISTS governorates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      emoji TEXT,
      description TEXT,
      status TEXT DEFAULT 'active'
    )
  `);

  // جدول المبادرات المحلية (خاصة بالمحافظات)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS local_initiatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      governorate_id INTEGER,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      deadline DATE,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (governorate_id) REFERENCES governorates(id) ON DELETE CASCADE
    )
  `);

  // جدول الجامعات
  await db.exec(`
    CREATE TABLE IF NOT EXISTS universities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      country TEXT,
      type TEXT,
      ranking TEXT,
      description TEXT,
      status TEXT DEFAULT 'active'
    )
  `);

  // جدول المنح الدراسية
  await db.exec(`
    CREATE TABLE IF NOT EXISTS scholarships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      university_id INTEGER,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      deadline DATE,
      requirements TEXT,
      benefits TEXT,
      status TEXT DEFAULT 'active',
      FOREIGN KEY (university_id) REFERENCES universities(id) ON DELETE CASCADE
    )
  `);

  // جدول المراكز
  await db.exec(`
    CREATE TABLE IF NOT EXISTS centers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      description TEXT,
      status TEXT DEFAULT 'active'
    )
  `);

  // جدول برامج المراكز
  await db.exec(`
    CREATE TABLE IF NOT EXISTS center_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      center_id INTEGER,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      start_date DATE,
      duration TEXT,
      status TEXT DEFAULT 'active',
      FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE
    )
  `);

  // جدول المؤتمرات
  await db.exec(`
    CREATE TABLE IF NOT EXISTS conferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT,
      location TEXT,
      date DATE,
      capacity INTEGER,
      status TEXT DEFAULT 'active'
    )
  `);

  // جدول طلبات التسجيل
  await db.exec(`
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      registration_type TEXT,
      item_id INTEGER,
      full_name TEXT,
      email TEXT,
      phone TEXT,
      governorate TEXT,
      education TEXT,
      motivation TEXT,
      status TEXT DEFAULT 'pending',
      reference_number TEXT UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // جدول المفضلة
  await db.exec(`
    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      item_type TEXT,
      item_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, item_type, item_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // جدول refresh tokens
  await db.exec(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      token TEXT UNIQUE NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  console.log('✅ Tables created successfully');
}

async function seedInitialData() {
  // إضافة المستخدم admin إذا لم يكن موجوداً
  const adminExists = await db.get('SELECT id FROM users WHERE email = ?', process.env.ADMIN_EMAIL);
  
  if (!adminExists) {
    const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    await db.run(
      'INSERT INTO users (first_name, last_name, email, password, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
      ['مدير', 'النظام', process.env.ADMIN_EMAIL, hashedPassword, '01000000000', 'admin']
    );
    console.log('✅ Admin user created');
  }

  // إضافة الوزارات الأساسية
  const ministriesCount = await db.get('SELECT COUNT(*) as count FROM ministries');
  if (ministriesCount.count === 0) {
    const ministries = [
      { name: 'youth', name_ar: 'وزارة الشباب والرياضة', icon: '⚽', color: '#7c3aed', description: 'دعم الشباب والرياضة' },
      { name: 'higher_education', name_ar: 'وزارة التعليم العالي والبحث العلمي', icon: '📚', color: '#ec4899', description: 'تطوير التعليم العالي' },
      { name: 'communications', name_ar: 'وزارة الاتصالات وتكنولوجيا المعلومات', icon: '💻', color: '#0EA5E9', description: 'تطوير قطاع الاتصالات' },
      { name: 'local_development', name_ar: 'وزارة التنمية المحلية', icon: '🏛️', color: '#10B981', description: 'تنمية المحافظات' },
      { name: 'trade', name_ar: 'وزارة التجارة والصناعة', icon: '🏭', color: '#F59E0B', description: 'دعم التجارة والصناعة' },
    ];

    for (const m of ministries) {
      await db.run(
        'INSERT INTO ministries (name, name_ar, icon, color, description) VALUES (?, ?, ?, ?, ?)',
        [m.name, m.name_ar, m.icon, m.color, m.description]
      );
    }
    console.log('✅ Ministries seeded');
  }

  // إضافة المحافظات
  const govsCount = await db.get('SELECT COUNT(*) as count FROM governorates');
  if (govsCount.count === 0) {
    const governorates = [
      { name: 'cairo', name_ar: 'القاهرة', emoji: '🏛️', description: 'محافظة القاهرة' },
      { name: 'alexandria', name_ar: 'الإسكندرية', emoji: '🏛️', description: 'محافظة الإسكندرية' },
      { name: 'giza', name_ar: 'الجيزة', emoji: '🏙️', description: 'محافظة الجيزة' },
    ];

    for (const g of governorates) {
      await db.run(
        'INSERT INTO governorates (name, name_ar, emoji, description) VALUES (?, ?, ?, ?)',
        [g.name, g.name_ar, g.emoji, g.description]
      );
    }
    console.log('✅ Governorates seeded');
  }

  // إضافة مبادرات نموذجية
  const initiativesCount = await db.get('SELECT COUNT(*) as count FROM initiatives');
  if (initiativesCount.count === 0) {
    await db.run(
      `INSERT INTO initiatives (ministry_id, title, title_ar, description, description_ar, deadline, seats, duration, min_age, max_age, requirements, benefits)
       VALUES (1, 'Sports Excellence Program', 'برنامج التميز الرياضي', 'National program to discover and develop Egyptian sports talents', 'برنامج وطني لاكتشاف وتطوير المواهب الرياضية المصرية', '2026-12-15', 500, '6 months', 18, 30, 'Good physical fitness, Egyptian nationality', 'Training with international coaches, Medical follow-up, Participation in tournaments')`
    );
    console.log('✅ Sample initiatives seeded');
  }
}

function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

module.exports = { initializeDatabase, getDb };