# ADR-02: Elección de base de datos y partición de datos por microservicio

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto
Cada microservicio debe ser dueño exclusivo de sus propios datos sin que ningún otro servicio lea directamente sus tablas. En AWS la práctica exige Amazon RDS privado (PostgreSQL o MySQL) dentro de las subredes privadas, respetando el presupuesto del plan gratuito.

## Opciones evaluadas
1. **Tres instancias RDS separadas (una por microservicio):** Máximo aislamiento físico, pero triplica el costo y agota rápidamente los créditos del Free Tier (~$45 USD/mes adicionales).
2. **Amazon RDS PostgreSQL único (Single-AZ, `db.t4g.micro`) con esquemas lógicos separados (`patients`, `appointments`, `payments`):** Cumple con el aislamiento lógico estricto (cada servicio apunta únicamente a su esquema y tablas propias) con el costo de una sola instancia.
3. **DynamoDB por servicio:** Se descartó porque el requerimiento especifica explícitamente Amazon RDS relacional (PostgreSQL o MySQL).

## Decisión
Se selecciona la **Opción 2**: una instancia **PostgreSQL 16** (`db.t4g.micro`, 20 GB `gp3`, `publicly_accessible = false` en AWS; contenedor `postgres:16-alpine` en local) con **tres esquemas independientes**:
- `patients.patients` (accedida solo por `patients-service`)
- `appointments.appointments` (accedida solo por `appointments-service`)
- `payments.payments` (accedida solo por `payments-service`)

No existen claves foráneas (`FOREIGN KEY`) entre esquemas distintos: la integridad referencial entre `appointments.patient_id` y `patients` o entre `payments.appointment_id` y `appointments` se valida mediante API REST.

## Consecuencias
- **Positivas:** Cero acoplamiento a nivel de base de datos, migración trivial a instancias separadas en el futuro y compatibilidad 100 % entre Docker Compose, Minikube y Amazon RDS mediante la variable `DB_SCHEMA` / `DB_HOST`.
- **Negativas:** Una caída de la instancia única afecta a los tres servicios (aceptable para el entorno académico Single-AZ).

## Impacto en costo
Una instancia `db.t4g.micro` Single-AZ con 20 GB `gp3` cuesta aproximadamente **$12–15 USD/mes** encendida 24/7 en AWS (cubierta parcialmente por Free Tier / créditos) y **$0.00 USD** ejecutada en contenedor local.
