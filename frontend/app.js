const toastEl = document.getElementById('toast');

function showToast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.className = `toast ${isError ? 'err' : 'ok'}`;
  setTimeout(() => {
    toastEl.className = 'toast hidden';
  }, 4500);
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error HTTP ${response.status}`);
  }
  return data;
}

async function checkHealth() {
  const services = [
    { key: 'patients', url: '/api/patients/health' },
    { key: 'appointments', url: '/api/appointments/health' },
    { key: 'payments', url: '/api/payments/health' },
  ];

  await Promise.all(
    services.map(async (svc) => {
      const pill = document.querySelector(`[data-svc="${svc.key}"]`);
      try {
        const res = await apiFetch(svc.url);
        pill.textContent = `${svc.key}: ${res.status.toUpperCase()}`;
        pill.className = 'pill ok';
      } catch (_err) {
        pill.textContent = `${svc.key}: DOWN`;
        pill.className = 'pill err';
      }
    })
  );
}

async function loadPatients() {
  const patients = await apiFetch('/api/patients');
  const tbody = document.getElementById('patientsBody');
  const select = document.getElementById('appointmentPatientId');

  tbody.innerHTML = patients
    .map(
      (p) => `
      <tr>
        <td>#${p.id}</td>
        <td><strong>${escapeHtml(p.pet_name)}</strong> (${p.age}a)</td>
        <td>${escapeHtml(p.species)} · ${escapeHtml(p.breed || 'Mestizo')}</td>
        <td>${escapeHtml(p.owner_name)}</td>
        <td>${escapeHtml(p.owner_phone)}</td>
      </tr>`
    )
    .join('') || '<tr><td colspan="5">Sin pacientes registrados</td></tr>';

  select.innerHTML =
    '<option value="">Selecciona un paciente...</option>' +
    patients
      .map(
        (p) =>
          `<option value="${p.id}">#${p.id} — ${escapeHtml(p.pet_name)} (${escapeHtml(p.owner_name)})</option>`
      )
      .join('');
}

async function loadAppointments() {
  const appointments = await apiFetch('/api/appointments');
  const tbody = document.getElementById('appointmentsBody');
  const paymentSelect = document.getElementById('paymentAppointmentId');

  tbody.innerHTML = appointments
    .map(
      (a) => `
      <tr>
        <td>#${a.id}</td>
        <td>${escapeHtml(a.patient_summary)}</td>
        <td><strong>${escapeHtml(a.vet_name)}</strong><br><small>${escapeHtml(a.reason)}</small></td>
        <td>${new Date(a.scheduled_at).toLocaleString('es-PE')}</td>
        <td><span class="badge badge-${a.status}">${a.status}</span></td>
        <td class="actions-cell">
          <button class="btn btn-sm btn-primary" onclick="updateStatus(${a.id}, 'COMPLETED')">Atender</button>
          <button class="btn btn-sm btn-danger" onclick="updateStatus(${a.id}, 'CANCELLED')">Cancelar</button>
        </td>
      </tr>`
    )
    .join('') || '<tr><td colspan="6">Sin citas registradas</td></tr>';

  paymentSelect.innerHTML =
    '<option value="">Selecciona una cita...</option>' +
    appointments
      .filter((a) => a.status !== 'CANCELLED')
      .map(
        (a) =>
          `<option value="${a.id}">Cita #${a.id} — ${escapeHtml(a.patient_summary)} [${a.status}]</option>`
      )
      .join('');
}

async function loadPayments() {
  const payments = await apiFetch('/api/payments');
  const tbody = document.getElementById('paymentsBody');

  tbody.innerHTML = payments
    .map(
      (pay) => `
      <tr>
        <td>#${pay.id}</td>
        <td>Cita #${pay.appointment_id}</td>
        <td>S/ ${Number(pay.amount).toFixed(2)}</td>
        <td>${escapeHtml(pay.method)}</td>
        <td><code>${escapeHtml(pay.transaction_ref)}</code></td>
        <td><span class="badge badge-${pay.status}">${pay.status}</span></td>
        <td>${new Date(pay.paid_at).toLocaleString('es-PE')}</td>
      </tr>`
    )
    .join('') || '<tr><td colspan="7">Sin pagos registrados</td></tr>';
}

window.updateStatus = async function updateStatus(id, status) {
  try {
    await apiFetch(`/api/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showToast(`Cita #${id} actualizada a ${status}`);
    await loadAppointments();
  } catch (err) {
    showToast(err.message, true);
  }
};

document.getElementById('patientForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const payload = {
      pet_name: document.getElementById('petName').value,
      species: document.getElementById('species').value,
      breed: document.getElementById('breed').value,
      age: Number(document.getElementById('age').value),
      owner_name: document.getElementById('ownerName').value,
      owner_phone: document.getElementById('ownerPhone').value,
      owner_email: document.getElementById('ownerEmail').value,
    };
    const created = await apiFetch('/api/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    e.target.reset();
    document.getElementById('age').value = '2';
    showToast(`Paciente #${created.id} (${created.pet_name}) registrado en patients-service.`);
    await loadPatients();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('appointmentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const payload = {
      patient_id: Number(document.getElementById('appointmentPatientId').value),
      vet_name: document.getElementById('vetName').value,
      reason: document.getElementById('reason').value,
      scheduled_at: document.getElementById('scheduledAt').value,
    };
    const created = await apiFetch('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    e.target.reset();
    setDefaultDate();
    showToast(`Cita #${created.id} agendada (paciente validado contra patients-service).`);
    await loadAppointments();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('paymentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const payload = {
      appointment_id: Number(document.getElementById('paymentAppointmentId').value),
      amount: Number(document.getElementById('amount').value),
      method: document.getElementById('method').value,
    };
    const result = await apiFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showToast(
      `Pago ${result.payment.transaction_ref} registrado. Cita en estado: ${result.appointment_status}.`
    );
    await Promise.all([loadPayments(), loadAppointments()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('btnRefreshAll').addEventListener('click', refreshAll);

function setDefaultDate() {
  const now = new Date(Date.now() + 3600 * 1000);
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  document.getElementById('scheduledAt').value = now.toISOString().slice(0, 16);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function refreshAll() {
  await checkHealth();
  await Promise.all([loadPatients(), loadAppointments(), loadPayments()]).catch((err) =>
    showToast(err.message, true)
  );
}

setDefaultDate();
refreshAll();
