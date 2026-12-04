const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 3002);
const DB_SCHEMA = (process.env.DB_SCHEMA || 'appointments').replace(/[^a-zA-Z0-9_]/g, '');
const PATIENTS_SERVICE_URL = (process.env.PATIENTS_SERVICE_URL || 'http://localhost:3001').replace(/\/+$/, '');
const ALLOWED_STATUSES = new Set(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']);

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
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.appointments (
          id SERIAL PRIMARY KEY,
          patient_id INTEGER NOT NULL,
          patient_summary VARCHAR(200) NOT NULL,
          vet_name VARCHAR(120) NOT NULL,
          reason VARCHAR(250) NOT NULL,
          scheduled_at TIMESTAMP NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      console.log(`[appointments-service] Esquema '${DB_SCHEMA}' inicializado.`);
      return;
    } catch (err) {
      console.warn(`[appointments-service] Intento ${attempt}/${retries} esperando BD: ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('No se pudo conectar a PostgreSQL después de múltiples intentos');
}

async function fetchPatient(patientId) {
  const response = await fetch(`${PATIENTS_SERVICE_URL}/api/patients/${patientId}`, {
    signal: AbortSignal.timeout(3000),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`patients-service respondió con HTTP ${response.status}`);
  }
  return response.json();
}

app.get(['/health', '/api/appointments/health'], async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'appointments-service',
      version: process.env.APP_VERSION || '1.0.0',
      schema: DB_SCHEMA,
      patientsServiceUrl: PATIENTS_SERVICE_URL,
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      service: 'appointments-service',
      db: 'disconnected',
      error: err.message,
    });
  }
});

// Endpoint ligero con cómputo controlado para pruebas de carga del HPA con k6
app.get('/api/appointments/availability-check', (_req, res) => {
  let digest = 'vetcare-slots';
  for (let i = 0; i < 400; i++) {
    digest = crypto.createHash('sha256').update(digest).digest('hex');
  }
  res.json({
    available_slots: ['09:00', '10:30', '12:00', '15:30', '17:00'],
    checksum: digest.slice(0, 12),
    pod: process.env.HOSTNAME || 'local',
  });
});

app.get('/api/appointments', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, patient_id, patient_summary, vet_name, reason, scheduled_at, status, created_at
       FROM ${DB_SCHEMA}.appointments
       ORDER BY scheduled_at DESC, id DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[appointments-service] Error al listar citas:', err.message);
    res.status(500).json({ error: 'Error interno al consultar citas' });
  }
});

app.get('/api/appointments/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de cita inválido' });
  }

  try {
    const result = await pool.query(
      `SELECT id, patient_id, patient_summary, vet_name, reason, scheduled_at, status, created_at
       FROM ${DB_SCHEMA}.appointments
       WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[appointments-service] Error al obtener cita:', err.message);
    res.status(500).json({ error: 'Error interno al consultar cita' });
  }
});

app.post('/api/appointments', async (req, res) => {
  const { patient_id, vet_name, reason, scheduled_at } = req.body || {};
  const pid = Number(patient_id);

  if (!Number.isInteger(pid) || pid <= 0 || !vet_name || !reason || !scheduled_at) {
    return res.status(400).json({
      error: 'Campos obligatorios: patient_id, vet_name, reason, scheduled_at',
    });
  }

  let patient;
  try {
    patient = await fetchPatient(pid);
  } catch (err) {
    console.error('[appointments-service] Error comunicando con patients-service:', err.message);
    return res.status(502).json({
      error: 'No se pudo validar el paciente con patients-service',
    });
  }

  if (!patient) {
    return res.status(404).json({
      error: `Paciente con ID ${pid} no existe en patients-service`,
    });
  }

  const patientSummary = `${patient.pet_name} (${patient.species}) — Tutor: ${patient.owner_name}`;

  try {
    const result = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.appointments
       (patient_id, patient_summary, vet_name, reason, scheduled_at, status)
       VALUES ($1, $2, $3, $4, $5, 'PENDING')
       RETURNING id, patient_id, patient_summary, vet_name, reason, scheduled_at, status, created_at`,
      [pid, patientSummary, String(vet_name).trim(), String(reason).trim(), scheduled_at]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[appointments-service] Error al crear cita:', err.message);
    res.status(500).json({ error: 'Error interno al crear cita' });
  }
});

app.patch('/api/appointments/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const normalizedStatus = String(status || '').toUpperCase().trim();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de cita inválido' });
  }
  if (!ALLOWED_STATUSES.has(normalizedStatus)) {
    return res.status(400).json({
      error: `Estado inválido. Valores permitidos: ${Array.from(ALLOWED_STATUSES).join(', ')}`,
    });
  }

  try {
    const result = await pool.query(
      `UPDATE ${DB_SCHEMA}.appointments
       SET status = $1
       WHERE id = $2
       RETURNING id, patient_id, patient_summary, vet_name, reason, scheduled_at, status, created_at`,
      [normalizedStatus, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[appointments-service] Error al actualizar estado:', err.message);
    res.status(500).json({ error: 'Error interno al actualizar estado de cita' });
  }
});

initDbWithRetry()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[appointments-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[appointments-service] Fallo crítico al iniciar:', err);
    process.exit(1);
  });
