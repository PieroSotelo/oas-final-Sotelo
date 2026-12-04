const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 3003);
const DB_SCHEMA = (process.env.DB_SCHEMA || 'payments').replace(/[^a-zA-Z0-9_]/g, '');
const APPOINTMENTS_SERVICE_URL = (process.env.APPOINTMENTS_SERVICE_URL || 'http://localhost:3002').replace(/\/+$/, '');
const ALLOWED_METHODS = new Set(['CASH', 'CARD', 'YAPE', 'PLIN', 'TRANSFER']);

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
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.payments (
          id SERIAL PRIMARY KEY,
          appointment_id INTEGER NOT NULL,
          amount NUMERIC(10, 2) NOT NULL,
          method VARCHAR(20) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'PAID',
          transaction_ref VARCHAR(40) NOT NULL UNIQUE,
          paid_at TIMESTAMP DEFAULT NOW()
        )
      `);
      console.log(`[payments-service] Esquema '${DB_SCHEMA}' inicializado.`);
      return;
    } catch (err) {
      console.warn(`[payments-service] Intento ${attempt}/${retries} esperando BD: ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('No se pudo conectar a PostgreSQL después de múltiples intentos');
}

async function getAppointment(appointmentId) {
  const response = await fetch(`${APPOINTMENTS_SERVICE_URL}/api/appointments/${appointmentId}`, {
    signal: AbortSignal.timeout(3000),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`appointments-service respondió con HTTP ${response.status}`);
  }
  return response.json();
}

async function confirmAppointment(appointmentId) {
  const response = await fetch(`${APPOINTMENTS_SERVICE_URL}/api/appointments/${appointmentId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'CONFIRMED' }),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) {
    throw new Error(`No se pudo confirmar la cita (HTTP ${response.status})`);
  }
  return response.json();
}

app.get(['/health', '/api/payments/health'], async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'payments-service',
      version: process.env.APP_VERSION || '1.0.0',
      schema: DB_SCHEMA,
      appointmentsServiceUrl: APPOINTMENTS_SERVICE_URL,
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      service: 'payments-service',
      db: 'disconnected',
      error: err.message,
    });
  }
});

app.get('/api/payments', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, appointment_id, amount, method, status, transaction_ref, paid_at
       FROM ${DB_SCHEMA}.payments
       ORDER BY id DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[payments-service] Error al listar pagos:', err.message);
    res.status(500).json({ error: 'Error interno al consultar pagos' });
  }
});

app.post('/api/payments', async (req, res) => {
  const { appointment_id, amount, method } = req.body || {};
  const aid = Number(appointment_id);
  const numericAmount = Number(amount);
  const normalizedMethod = String(method || 'CARD').toUpperCase().trim();

  if (!Number.isInteger(aid) || aid <= 0 || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({
      error: 'Campos obligatorios válidos: appointment_id (entero > 0), amount (> 0)',
    });
  }

  if (!ALLOWED_METHODS.has(normalizedMethod)) {
    return res.status(400).json({
      error: `Método inválido. Valores permitidos: ${Array.from(ALLOWED_METHODS).join(', ')}`,
    });
  }

  let appointment;
  try {
    appointment = await getAppointment(aid);
  } catch (err) {
    console.error('[payments-service] Error consultando appointments-service:', err.message);
    return res.status(502).json({
      error: 'No se pudo validar la cita con appointments-service',
    });
  }

  if (!appointment) {
    return res.status(404).json({
      error: `Cita con ID ${aid} no existe en appointments-service`,
    });
  }

  if (appointment.status === 'CANCELLED') {
    return res.status(409).json({
      error: 'No se puede procesar el pago de una cita cancelada',
    });
  }

  const transactionRef = `VET-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  try {
    const paymentResult = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.payments
       (appointment_id, amount, method, status, transaction_ref)
       VALUES ($1, $2, $3, 'PAID', $4)
       RETURNING id, appointment_id, amount, method, status, transaction_ref, paid_at`,
      [aid, numericAmount.toFixed(2), normalizedMethod, transactionRef]
    );

    let updatedAppointment = null;
    if (appointment.status === 'PENDING') {
      try {
        updatedAppointment = await confirmAppointment(aid);
      } catch (confirmErr) {
        console.warn('[payments-service] Pago registrado, pero falló confirmación de cita:', confirmErr.message);
      }
    }

    res.status(201).json({
      payment: paymentResult.rows[0],
      appointment_confirmed: Boolean(updatedAppointment),
      appointment_status: updatedAppointment ? updatedAppointment.status : appointment.status,
    });
  } catch (err) {
    console.error('[payments-service] Error al registrar pago:', err.message);
    res.status(500).json({ error: 'Error interno al procesar pago' });
  }
});

initDbWithRetry()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[payments-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[payments-service] Fallo crítico al iniciar:', err);
    process.exit(1);
  });
