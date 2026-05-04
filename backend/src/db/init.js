require('dotenv').config();
const pool = require('./pool');
const bcrypt = require('bcryptjs');

async function init() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Departments — с мультиязычными полями
    await client.query(`
      CREATE TABLE IF NOT EXISTS departments (
        id SERIAL PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        name_kz VARCHAR(200) DEFAULT '',
        name_ru VARCHAR(200) DEFAULT '',
        name_en VARCHAR(200) DEFAULT '',
        description TEXT DEFAULT '',
        description_kz TEXT DEFAULT '',
        description_ru TEXT DEFAULT '',
        description_en TEXT DEFAULT '',
        prefix CHAR(3) NOT NULL,
        window_number INT DEFAULT 1,
        is_active BOOLEAN DEFAULT true,
        avg_service_time INT DEFAULT 10,
        sort_order INT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Migrate existing table — add columns if missing
    await client.query(`
      ALTER TABLE departments
        ADD COLUMN IF NOT EXISTS name_kz VARCHAR(200) DEFAULT '',
        ADD COLUMN IF NOT EXISTS name_ru VARCHAR(200) DEFAULT '',
        ADD COLUMN IF NOT EXISTS name_en VARCHAR(200) DEFAULT '',
        ADD COLUMN IF NOT EXISTS description_kz TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS description_ru TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS description_en TEXT DEFAULT '';
    `);

    // Queue counters
    await client.query(`
      CREATE TABLE IF NOT EXISTS queue_counters (
        department_id INT REFERENCES departments(id) ON DELETE CASCADE,
        date DATE NOT NULL DEFAULT CURRENT_DATE,
        last_number INT DEFAULT 0,
        current_serving_id INT,
        PRIMARY KEY (department_id, date)
      );
    `);

    // Tickets
    await client.query(`
      CREATE TABLE IF NOT EXISTS tickets (
        id SERIAL PRIMARY KEY,
        department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
        ticket_number INT NOT NULL,
        ticket_code VARCHAR(20) NOT NULL,
        status VARCHAR(20) DEFAULT 'waiting',
        client_token VARCHAR(64),
        phone VARCHAR(20),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        called_at TIMESTAMPTZ,
        served_at TIMESTAMPTZ,
        done_at TIMESTAMPTZ,
        staff_id INT
      );
      CREATE INDEX IF NOT EXISTS idx_tickets_dept_status ON tickets(department_id, status);
      CREATE INDEX IF NOT EXISTS idx_tickets_token ON tickets(client_token);
      CREATE INDEX IF NOT EXISTS idx_tickets_date ON tickets(created_at);
    `);

    // Staff
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff (
        id SERIAL PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        login VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) DEFAULT 'staff',
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Staff <-> Departments
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff_departments (
        staff_id INT REFERENCES staff(id) ON DELETE CASCADE,
        department_id INT REFERENCES departments(id) ON DELETE CASCADE,
        PRIMARY KEY (staff_id, department_id)
      );
    `);

    // Settings
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Seed departments
    const depts = [
      {
        name: 'Информационные технологии',
        name_kz: 'Ақпараттық технологиялар',
        name_ru: 'Информационные технологии',
        name_en: 'Information Technology',
        description: 'Программирование, AI, кибербезопасность, сети',
        description_kz: 'Бағдарламалау, AI, киберқауіпсіздік, желілер',
        description_ru: 'Программирование, AI, кибербезопасность, сети',
        description_en: 'Programming, AI, cybersecurity, networks',
        prefix: 'A', window_number: 1, avg_service_time: 12,
      },
      {
        name: 'Медицина и фармация',
        name_kz: 'Медицина және фармация',
        name_ru: 'Медицина и фармация',
        name_en: 'Medicine and Pharmacy',
        description: 'Лечебное дело, стоматология, фармация',
        description_kz: 'Емдеу ісі, стоматология, фармация',
        description_ru: 'Лечебное дело, стоматология, фармация',
        description_en: 'General medicine, dentistry, pharmacy',
        prefix: 'B', window_number: 2, avg_service_time: 15,
      },
      {
        name: 'Экономика и бизнес',
        name_kz: 'Экономика және бизнес',
        name_ru: 'Экономика и бизнес',
        name_en: 'Economics and Business',
        description: 'Менеджмент, финансы, маркетинг, бухгалтерия',
        description_kz: 'Менеджмент, қаржы, маркетинг, бухгалтерия',
        description_ru: 'Менеджмент, финансы, маркетинг, бухгалтерия',
        description_en: 'Management, finance, marketing, accounting',
        prefix: 'C', window_number: 3, avg_service_time: 10,
      },
      {
        name: 'Юриспруденция',
        name_kz: 'Заңтану',
        name_ru: 'Юриспруденция',
        name_en: 'Law',
        description: 'Право, международные отношения, нотариат',
        description_kz: 'Құқық, халықаралық қатынастар, нотариат',
        description_ru: 'Право, международные отношения, нотариат',
        description_en: 'Law, international relations, notary',
        prefix: 'D', window_number: 4, avg_service_time: 10,
      },
      {
        name: 'Педагогика',
        name_kz: 'Педагогика',
        name_ru: 'Педагогика',
        name_en: 'Education',
        description: 'Начальное и среднее образование, дошкольное',
        description_kz: 'Бастауыш және орта білім, мектепке дейінгі',
        description_ru: 'Начальное и среднее образование, дошкольное',
        description_en: 'Primary, secondary and preschool education',
        prefix: 'E', window_number: 5, avg_service_time: 8,
      },
      {
        name: 'Инженерия и архитектура',
        name_kz: 'Инженерия және сәулет',
        name_ru: 'Инженерия и архитектура',
        name_en: 'Engineering and Architecture',
        description: 'Строительство, механика, электротехника',
        description_kz: 'Құрылыс, механика, электротехника',
        description_ru: 'Строительство, механика, электротехника',
        description_en: 'Construction, mechanics, electrical engineering',
        prefix: 'F', window_number: 6, avg_service_time: 12,
      },
      {
        name: 'Гуманитарные науки',
        name_kz: 'Гуманитарлық ғылымдар',
        name_ru: 'Гуманитарные науки',
        name_en: 'Humanities',
        description: 'Филология, история, психология, социология',
        description_kz: 'Филология, тарих, психология, социология',
        description_ru: 'Филология, история, психология, социология',
        description_en: 'Philology, history, psychology, sociology',
        prefix: 'G', window_number: 7, avg_service_time: 8,
      },
    ];

    for (let i = 0; i < depts.length; i++) {
      const d = depts[i];
      await client.query(`
        INSERT INTO departments
          (name, name_kz, name_ru, name_en, description, description_kz, description_ru, description_en,
           prefix, window_number, avg_service_time, sort_order)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT DO NOTHING
      `, [d.name, d.name_kz, d.name_ru, d.name_en,
          d.description, d.description_kz, d.description_ru, d.description_en,
          d.prefix, d.window_number, d.avg_service_time, i]);
    }

    // Default settings
    const defaults = [
      ['qr_enabled', 'true'],
      ['one_ticket_per_person', 'true'],
      ['instruction_text', 'Бағытты таңдап, «Нөмір алу» батырмасын басыңыз. Тақтаны қадағалаңыз.'],
      ['system_name', 'Университеттің қабылдау комиссиясы'],
    ];
    for (const [k, v] of defaults) {
      await client.query(`
        INSERT INTO settings (key, value) VALUES ($1,$2)
        ON CONFLICT (key) DO NOTHING
      `, [k, v]);
    }

    // Default admin
    const adminHash = await bcrypt.hash('admin123', 10);
    await client.query(`
      INSERT INTO staff (name, login, password_hash, role)
      VALUES ('Администратор', 'admin', $1, 'admin')
      ON CONFLICT (login) DO NOTHING
    `, [adminHash]);

    // Default staff
    const staffHash = await bcrypt.hash('staff123', 10);
    const staffList = [
      ['Алия Бекова', 'abek'],
      ['Данияр Сейтов', 'dseit'],
      ['Мадина Жакупова', 'mzhak'],
    ];
    for (const [name, login] of staffList) {
      const res = await client.query(`
        INSERT INTO staff (name, login, password_hash, role)
        VALUES ($1,$2,$3,'staff')
        ON CONFLICT (login) DO NOTHING RETURNING id
      `, [name, login, staffHash]);
      if (res.rows.length) {
        const sid = res.rows[0].id;
        const deptRes = await client.query('SELECT id FROM departments LIMIT 2');
        for (const dep of deptRes.rows) {
          await client.query(`INSERT INTO staff_departments VALUES ($1,$2) ON CONFLICT DO NOTHING`, [sid, dep.id]);
        }
      }
    }

    await client.query('COMMIT');
    console.log('✅ Database initialized successfully');
    console.log('   Admin: admin / admin123');
    console.log('   Staff: abek / staff123');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ DB init error:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

init();
