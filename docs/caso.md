# Caso de Negocio: VetCare — Plataforma de Gestión Veterinaria

## 1. Descripción del problema y usuarios

En clínicas veterinarias pequeñas y medianas de Lima Metropolitana, la atención diaria suele gestionarse mediante cuadernos, hojas de cálculo aisladas y mensajes de WhatsApp. Esto genera tres problemas críticos: duplicidad o pérdida de historiales clínicos de mascotas, cruces de horarios con los médicos veterinarios y falta de trazabilidad entre las citas atendidas y los cobros realizados en recepción. Como consecuencia, los propietarios esperan demasiado tiempo, las citas reservadas no se confirman oportunamente y la administración carece de control financiero en tiempo real.

**VetCare** resuelve este problema mediante una plataforma web desacoplada en microservicios que centraliza el registro de pacientes (mascotas y sus tutores), la programación y control de citas médicas y la gestión de pagos de consulta.

### Usuarios del sistema
- **Recepcionista / Administrador de clínica:** registra tutores y mascotas, programa o reprograma citas y registra el pago de consultas.
- **Médico veterinario:** consulta la agenda de citas del día, revisa la ficha del paciente y actualiza el estado de atención (`PENDING`, `CONFIRMED`, `COMPLETED`, `CANCELLED`).
- **Tutor (cliente, uso futuro/autoservicio):** consulta el estado de sus citas y comprobantes de pago desde el portal web.

---

## 2. Casos de uso (demostrables de punta a punta)

| ID | Caso de uso | Flujo principal | Microservicios involucrados |
|---|---|---|---|
| **CU-01** | **Registrar y listar pacientes** | La recepcionista registra una mascota con su tutor, especie, raza y edad; luego consulta el listado actualizado. | `patients-service` |
| **CU-02** | **Agendar cita validando paciente** | La recepcionista agenda una cita seleccionando el ID del paciente, veterinario, fecha y motivo. `appointments-service` consulta por HTTP interno (Service de Kubernetes / DNS Docker) a `patients-service` para verificar que el paciente existe antes de guardar la cita. | `appointments-service` → `patients-service` |
| **CU-03** | **Actualizar estado o cancelar cita** | El veterinario o recepcionista marca una cita como `CONFIRMED`, `COMPLETED` o `CANCELLED` y verifica el cambio en la agenda. | `appointments-service` |
| **CU-04** | **Procesar pago y confirmar cita automáticamente** | La recepcionista registra el pago de una cita (`monto`, `método`). `payments-service` valida que la cita exista consultando a `appointments-service`, registra el pago como `PAID` y notifica a `appointments-service` (`PATCH /api/appointments/:id/status`) para confirmar la cita automáticamente. | `payments-service` → `appointments-service` |
| **CU-05** | **Monitoreo de salud de servicios (`/health`)** | El orquestador (Kubernetes / Docker) y el panel web verifican la disponibilidad y conexión a PostgreSQL de los 3 microservicios en tiempo real. | `patients-service`, `appointments-service`, `payments-service` |

---

## 3. Tabla de microservicios

| Microservicio | Responsabilidad única | Endpoints REST | Esquema / Tablas propias (PostgreSQL) |
|---|---|---|---|
| **`patients-service`** (puerto `3001`) | Gestión de mascotas y datos de contacto de sus tutores. | `GET /health`<br>`GET /api/patients`<br>`GET /api/patients/:id`<br>`POST /api/patients` | Esquema `patients`<br>Tabla `patients.patients` |
| **`appointments-service`** (puerto `3002`) | Programación, consulta y cambio de estado de citas veterinarias. Valida pacientes vía `patients-service`. | `GET /health`<br>`GET /api/appointments`<br>`GET /api/appointments/:id`<br>`POST /api/appointments`<br>`PATCH /api/appointments/:id/status` | Esquema `appointments`<br>Tabla `appointments.appointments` |
| **`payments-service`** (puerto `3003`) | Registro y consulta de pagos simulados de consultas; actualiza el estado de la cita vía `appointments-service`. | `GET /health`<br>`GET /api/payments`<br>`POST /api/payments` | Esquema `payments`<br>Tabla `payments.payments` |

> **Regla de aislamiento de datos:** Ningún microservicio consulta directamente las tablas o el esquema de otro microservicio. Toda interacción entre dominios ocurre exclusivamente mediante llamadas REST síncronas a través de Kubernetes Service (`http://patients-service:3001`, `http://appointments-service:3002`).
