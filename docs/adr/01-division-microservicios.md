# ADR-01: División de microservicios y fronteras de dominio

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto
La plataforma VetCare debe gestionar el ciclo completo de atención en una clínica veterinaria: registro de mascotas/tutores, programación de citas médicas y cobro de consultas. El sistema debe dividirse en al menos 3 microservicios independientes con responsabilidad única y comunicación entre ellos.

## Opciones evaluadas
1. **Monolito modular:** Un único contenedor con tres módulos internos. Se descartó porque no cumple con el requisito de arquitectura de microservicios independientes ni permite escalar componentes por separado.
2. **Tres microservicios por capacidad de negocio (Pacientes, Citas, Pagos):** Cada dominio tiene su propio servicio, API REST, Dockerfile y ciclo de despliegue.
3. **Cuatro o más microservicios (separando Tutores de Mascotas y Notificaciones):** Aumenta la latencia de red, la cantidad de repositorios ECR y el consumo de memoria en nodos `t3.small` sin aportar valor proporcional al alcance de la clínica.

## Decisión
Se adopta la **Opción 2**: dividir el sistema en tres microservicios orientados a dominio:
1. `patients-service`: dueño del ciclo de vida de pacientes y datos de contacto del tutor.
2. `appointments-service`: dueño de la agenda médica; depende vía REST de `patients-service` para validar la existencia del paciente antes de crear una cita.
3. `payments-service`: dueño de las transacciones de pago simuladas; depende vía REST de `appointments-service` para validar la cita y actualizar su estado a `CONFIRMED` al completarse el pago.

## Consecuencias
- **Positivas:** Fronteras claras (Bounded Contexts), despliegues independientes y escalado selectivo (por ejemplo, `HPA` sobre `appointments-service`, que concentra las consultas de agenda y validaciones).
- **Negativas:** Introduce llamadas HTTP síncronas entre servicios; si `patients-service` no responde, no se pueden crear nuevas citas (mitigado con timeouts explícitos y probes de salud en Kubernetes).

## Impacto en costo
Tres imágenes ligeras en `node:20-alpine` (~130 MB cada una) caben cómodamente en 2 nodos `t3.small` (o en un clúster local Minikube/Docker) sin requerir instancias más costosas. En ECR, el almacenamiento conjunto es inferior a 500 MB (~$0.05 USD/mes).
