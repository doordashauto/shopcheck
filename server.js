require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ═══════════════════════════════════════════════════════════
//  FIX 1: Pool configuration — timeout + SSL always on
// ═══════════════════════════════════════════════════════════
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },          // ← always enable SSL for Railway
      connectionTimeoutMillis: 5000,                // ← 5s timeout instead of hanging forever
      idleTimeoutMillis: 30000,
      max: 10,
    })
  : null;

// ═══════════════════════════════════════════════════════════
//  FIX 2: Pool error handler — prevents uncaught crash
// ═══════════════════════════════════════════════════════════
if (pool) {
  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err.message);
  });
}

async function initDB() {
  if (!pool) {
    console.warn('DATABASE_URL is not set — running without database.');
    return;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS businesses (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        website VARCHAR(255),
        phone VARCHAR(100),
        description TEXT,
        verification_level VARCHAR(50) DEFAULT 'unverified',
        verified BOOLEAN DEFAULT FALSE,
        trust_score NUMERIC(3,1) DEFAULT 0.0,
        reviews_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS phone VARCHAR(100);
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS verification_level VARCHAR(50) DEFAULT 'unverified';
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS reviews_count INTEGER DEFAULT 0;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id SERIAL PRIMARY KEY,
        business_id INTEGER REFERENCES businesses(id) ON DELETE CASCADE,
        author_name VARCHAR(150) NOT NULL,
        experience_type VARCHAR(50) DEFAULT 'purchase',
        rating INTEGER CHECK (rating >= 1 AND rating <= 5),
        comment TEXT,
        company_reply TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      ALTER TABLE reviews ADD COLUMN IF NOT EXISTS experience_type VARCHAR(50) DEFAULT 'purchase';
      ALTER TABLE reviews ADD COLUMN IF NOT EXISTS company_reply TEXT;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS verification_requests (
        id SERIAL PRIMARY KEY,
        business_id INTEGER REFERENCES businesses(id) ON DELETE CASCADE,
        contact_name VARCHAR(150) NOT NULL,
        contact_email VARCHAR(200) NOT NULL,
        tax_or_reg_info VARCHAR(200),
        notes TEXT,
        status VARCHAR(40) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('SHOPCHECK PostgreSQL tables ready.');
  } catch (err) {
    console.error('DB init error:', err.message);
  }
}

function normalizeUrl(url) {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

async function recalculateBusinessStats(client, businessId) {
  const stats = await client.query(
    `SELECT
       COUNT(*)::int AS cnt,
       COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0) AS avg_score
     FROM reviews
     WHERE business_id = $1`,
    [businessId]
  );

  const cnt = stats.rows[0].cnt;
  const avgScore = stats.rows[0].avg_score;

  await client.query(
    `UPDATE businesses
     SET trust_score = $1, reviews_count = $2
     WHERE id = $3`,
    [avgScore, cnt, businessId]
  );
}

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

// List & search businesses
app.get('/api/businesses', async (req, res) => {
  const { q, category, verifiedOnly } = req.query;

  if (!pool) {
    return res.json({ data: [], note: 'DATABASE_URL not configured' });
  }

  try {
    let query = 'SELECT * FROM businesses WHERE 1=1';
    const params = [];

    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      query += ` AND (name ILIKE $${params.length} OR COALESCE(website, '') ILIKE $${params.length} OR COALESCE(description, '') ILIKE $${params.length})`;
    }

    if (category && category.trim()) {
      params.push(category.trim());
      query += ` AND category = $${params.length}`;
    }

    if (verifiedOnly === 'true') {
      query += ` AND verified = TRUE`;
    }

    query += ` ORDER BY verified DESC, trust_score DESC, reviews_count DESC, created_at DESC`;

    const result = await pool.query(query, params);
    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch businesses' });
  }
});

// Single business + reviews
app.get('/api/businesses/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid business id' });
  }
  if (!pool) {
    return res.status(503).json({ error: 'Database not connected' });
  }

  try {
    const businessRes = await pool.query('SELECT * FROM businesses WHERE id = $1', [id]);
    if (businessRes.rows.length === 0) {
      return res.status(404).json({ error: 'Business not found' });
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
    res.status(500).json({ error: 'Failed to fetch business details' });
  }
});

// Create business
app.post('/api/businesses', async (req, res) => {
  const { name, category, website, phone, description } = req.body;

  if (!name || !String(name).trim() || !category || !String(category).trim()) {
    return res.status(400).json({ error: 'Name and category are required' });
  }
  if (!pool) {
    return res.status(503).json({
      error: 'Database is not connected in Railway. Add PostgreSQL and set DATABASE_URL.',
    });
  }

  try {
    const cleanName = String(name).trim();
    const cleanCategory = String(category).trim();
    const cleanWebsite = normalizeUrl(website);
    const cleanPhone = phone && String(phone).trim() ? String(phone).trim() : null;
    const cleanDesc = description && String(description).trim() ? String(description).trim() : null;

    const existing = await pool.query(
      `SELECT * FROM businesses WHERE LOWER(name) = LOWER($1) LIMIT 1`,
      [cleanName]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'ეს კომპანია უკვე დამატებულია ბაზაში.',
        existingId: existing.rows[0].id,
      });
    }

    const result = await pool.query(
      `INSERT INTO businesses (name, category, website, phone, description, verification_level, verified)
       VALUES ($1, $2, $3, $4, $5, 'unverified', FALSE)
       RETURNING *`,
      [cleanName, cleanCategory, cleanWebsite, cleanPhone, cleanDesc]
    );

    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create business' });
  }
});

// Add review & update stats inside a transaction
app.post('/api/businesses/:id/reviews', async (req, res) => {
  const id = Number(req.params.id);
  const { author_name, experience_type, rating, comment } = req.body;
  const numRating = Number(rating);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid business id' });
  }
  if (!author_name || !String(author_name).trim()) {
    return res.status(400).json({ error: 'Author name is required' });
  }
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5' });
  }
  if (!pool) {
    return res.status(503).json({ error: 'Database is not connected' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bizCheck = await client.query('SELECT id FROM businesses WHERE id = $1 FOR UPDATE', [id]);
    if (bizCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Business not found' });
    }

    const allowedExp = ['purchase', 'service', 'delivery', 'support', 'other'];
    const exp = allowedExp.includes(experience_type) ? experience_type : 'purchase';

    const reviewRes = await client.query(
      `INSERT INTO reviews (business_id, author_name, experience_type, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        id,
        String(author_name).trim(),
        exp,
        numRating,
        comment && String(comment).trim() ? String(comment).trim() : null,
      ]
    );

    await recalculateBusinessStats(client, id);

    const updatedBiz = await client.query('SELECT * FROM businesses WHERE id = $1', [id]);
    await client.query('COMMIT');

    res.status(201).json({
      data: reviewRes.rows[0],
      business: updatedBiz.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to add review' });
  } finally {
    client.release();
  }
});

// Company verification request (monetization / trust onboarding flow)
app.post('/api/businesses/:id/verify-request', async (req, res) => {
  const id = Number(req.params.id);
  const { contact_name, contact_email, tax_or_reg_info, notes } = req.body;

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid business id' });
  }
  if (!contact_name || !String(contact_name).trim() || !contact_email || !String(contact_email).trim()) {
    return res.status(400).json({ error: 'Contact name and email are required' });
  }
  if (!pool) {
    return res.status(503).json({ error: 'Database is not connected' });
  }

  try {
    const bizRes = await pool.query('SELECT id FROM businesses WHERE id = $1', [id]);
    if (bizRes.rows.length === 0) {
      return res.status(404).json({ error: 'Business not found' });
    }

    const reqRes = await pool.query(
      `INSERT INTO verification_requests (business_id, contact_name, contact_email, tax_or_reg_info, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        id,
        String(contact_name).trim(),
        String(contact_email).trim(),
        tax_or_reg_info && String(tax_or_reg_info).trim() ? String(tax_or_reg_info).trim() : null,
        notes && String(notes).trim() ? String(notes).trim() : null,
      ]
    );

    res.status(201).json({ data: reqRes.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit verification request' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`SHOPCHECK.GE server running on port ${PORT}`);
  await initDB();
});