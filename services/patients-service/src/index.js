const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);
const DB_SCHEMA = (process.env.DB_SCHEMA || 'patients').replace(/[^a-zA-Z0-9_]/g, '');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'vetcare',
  user: process.env.DB_USER || 'vetcare_admin',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
});

async function initDbWithRetry(retries = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(`CREATE SCHEMA IF NOT EXISTS ${DB_SCHEMA}`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.patients (
          id SERIAL PRIMARY KEY,
          pet_name VARCHAR(100) NOT NULL,
          species VARCHAR(50) NOT NULL,
          breed VARCHAR(100) DEFAULT 'Mestizo',
          age INTEGER DEFAULT 1,
          owner_name VARCHAR(120) NOT NULL,
          owner_phone VARCHAR(30) NOT NULL,
          owner_email VARCHAR(120),
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      console.log(`[patients-service] Esquema '${DB_SCHEMA}' inicializado.`);
      return;
    } catch (err) {
      console.warn(`[patients-service] Intento ${attempt}/${retries} esperando BD: ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('No se pudo conectar a PostgreSQL después de múltiples intentos');
}

app.get(['/health', '/api/patients/health'], async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'patients-service',
      version: process.env.APP_VERSION || '1.0.0',
      schema: DB_SCHEMA,
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      service: 'patients-service',
      db: 'disconnected',
      error: err.message,
    });
  }
});

app.get('/api/patients', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, pet_name, species, breed, age, owner_name, owner_phone, owner_email, created_at
       FROM ${DB_SCHEMA}.patients
       ORDER BY id DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[patients-service] Error al listar pacientes:', err.message);
    res.status(500).json({ error: 'Error interno al consultar pacientes' });
  }
});

app.get('/api/patients/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de paciente inválido' });
  }

  try {
    const result = await pool.query(
      `SELECT id, pet_name, species, breed, age, owner_name, owner_phone, owner_email, created_at
       FROM ${DB_SCHEMA}.patients
       WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[patients-service] Error al obtener paciente:', err.message);
    res.status(500).json({ error: 'Error interno al consultar paciente' });
  }
});

app.post('/api/patients', async (req, res) => {
  const { pet_name, species, breed, age, owner_name, owner_phone, owner_email } = req.body || {};

  if (!pet_name || !species || !owner_name || !owner_phone) {
    return res.status(400).json({
      error: 'Campos obligatorios: pet_name, species, owner_name, owner_phone',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.patients
       (pet_name, species, breed, age, owner_name, owner_phone, owner_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, pet_name, species, breed, age, owner_name, owner_phone, owner_email, created_at`,
      [
        String(pet_name).trim(),
        String(species).trim(),
        breed ? String(breed).trim() : 'Mestizo',
        Number.isFinite(Number(age)) ? Number(age) : 1,
        String(owner_name).trim(),
        String(owner_phone).trim(),
        owner_email ? String(owner_email).trim() : null,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[patients-service] Error al registrar paciente:', err.message);
    res.status(500).json({ error: 'Error interno al registrar paciente' });
  }
});

initDbWithRetry()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[patients-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[patients-service] Fallo crítico al iniciar:', err);
    process.exit(1);
  });
