require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// PostgreSQL კავშირი (Railway ავტომატურად იძლევა DATABASE_URL-ს)
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    })
  : null;

// ბაზის საწყისი ცხრილების შექმნა გაშვებისას
async function initDB() {
  if (!pool) {
    console.warn('DATABASE_URL ar aris mititebuli — mushaobs u-bazod (demo rejimshi).');
    return;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS businesses (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        website VARCHAR(255),
        description TEXT,
        verified BOOLEAN DEFAULT FALSE,
        trust_score NUMERIC(3,1) DEFAULT 0.0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id SERIAL PRIMARY KEY,
        business_id INTEGER REFERENCES businesses(id) ON DELETE CASCADE,
        author_name VARCHAR(150) NOT NULL,
        rating INTEGER CHECK (rating >= 1 AND rating <= 5),
        comment TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('PostgreSQL cxrilebi mzad aris.');
  } catch (err) {
    console.error('Bazis inicializaciis shecdoma:', err.message);
  }
}

// Healthcheck Railway-სთვის
app.get('/health', async (req, res) => {
  try {
    if (pool) {
      await pool.query('SELECT 1');
    }
    res.status(200).json({
      status: 'ok',
      database: pool ? 'connected' : 'not_configured',
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// კომპანიების სია და ძებნა (?q=...&category=...)
app.get('/api/businesses', async (req, res) => {
  const { q, category } = req.query;

  if (!pool) {
    return res.json({ data: [], note: 'DATABASE_URL ar aris dakavshirebuli' });
  }

  try {
    let query = 'SELECT * FROM businesses WHERE 1=1';
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      query += ` AND (name ILIKE $${params.length} OR website ILIKE $${params.length})`;
    }

    if (category) {
      params.push(category);
      query += ` AND category = $${params.length}`;
    }

    query += ' ORDER BY verified DESC, trust_score DESC, created_at DESC';

    const result = await pool.query(query, params);
    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Serveris shecdoma monacemebis migebisas' });
  }
});

// კონკრეტული კომპანია და მისი შეფასებები
app.get('/api/businesses/:id', async (req, res) => {
  const { id } = req.params;
  if (!pool) {
    return res.status(503).json({ error: 'Baza ar aris dakavshirebuli' });
  }

  try {
    const businessRes = await pool.query('SELECT * FROM businesses WHERE id = $1', [id]);
    if (businessRes.rows.length === 0) {
      return res.status(404).json({ error: 'Kompania ver moidzebna' });
    }

    const reviewsRes = await pool.query(
      'SELECT * FROM reviews WHERE business_id = $1 ORDER BY created_at DESC',
      [id]
    );

    res.json({
      business: businessRes.rows[0],
      reviews: reviewsRes.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Serveris shecdoma' });
  }
});

// ახალი კომპანიის დამატება
app.post('/api/businesses', async (req, res) => {
  const { name, category, website, description } = req.body;

  if (!name || !category) {
    return res.status(400).json({ error: 'name da category savaldebuloa' });
  }
  if (!pool) {
    return res.status(503).json({ error: 'Baza ar aris dakavshirebuli (daamate PostgreSQL Railway-shi)' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO businesses (name, category, website, description)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name.trim(), category.trim(), website || null, description || null]
    );
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kompaniis damateba ver moxerxda' });
  }
});

// შეფასების დამატება და trust_score-ის განახლება
app.post('/api/businesses/:id/reviews', async (req, res) => {
  const { id } = req.params;
  const { author_name, rating, comment } = req.body;

  if (!author_name || !rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'author_name da rating (1-5) savaldebuloa' });
  }
  if (!pool) {
    return res.status(503).json({ error: 'Baza ar aris dakavshirebuli' });
  }

  try {
    const reviewRes = await pool.query(
      `INSERT INTO reviews (business_id, author_name, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, author_name.trim(), Number(rating), comment || null]
    );

    await pool.query(
      `UPDATE businesses
       SET trust_score = (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE business_id = $1)
       WHERE id = $1`,
      [id]
    );

    res.status(201).json({ data: reviewRes.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Shefasebis damateba ver moxerxda' });
  }
});

// ყველა სხვა მარშრუტზე მთავარი HTML გვერდის დაბრუნება
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// სერვერის გაშვება
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`SHOPCHECK.GE backend gaeshva portze: ${PORT}`);
  await initDB();
});
