# Informe Técnico Final — S13 | AP10
## Despliegue de Arquitectura Cloud basada en Microservicios y Contenedores (Modalidad Local)

- **Curso:** OAS – Orquestadores y Automatización de Software
- **Estudiante:** Piero Jesus Sotelo *(completar código de estudiante)*
- **Caso de Negocio:** VetCare — Plataforma de Gestión Veterinaria
- **Fecha:** 4 de diciembre de 2026
- **Repositorio GitHub:** *(agregar enlace al repositorio)*
- **Enlace al Video:** *(agregar enlace YouTube no listado / Google Drive)*

---

## 1. Caso de Negocio y Casos de Uso
*(Resumen de `docs/caso.md`)*

En clínicas veterinarias pequeñas y medianas de Lima Metropolitana, la gestión de historiales clínicos, agenda de citas y cobros suele realizarse en hojas de cálculo o mensajes aislados, provocando duplicidad de datos, cruces de horarios y falta de trazabilidad financiera. **VetCare** resuelve esta problemática mediante 3 microservicios desacoplados con PostgreSQL:
- **CU-01:** Registrar y consultar pacientes (`patients-service`).
- **CU-02:** Agendar citas validando la existencia del paciente vía HTTP interno (`appointments-service` → `patients-service`).
- **CU-03:** Consultar y actualizar el estado de las citas (`appointments-service`).
- **CU-04:** Procesar pago simulado y confirmar automáticamente la cita (`payments-service` → `appointments-service`).
- **CU-05:** Verificar salud (`/health`) y conectividad a base de datos de los 3 microservicios.

---

## 2. Diagrama de Arquitectura y Tabla de Componentes

*(Insertar aquí `docs/arquitectura.png` exportado desde `docs/arquitectura.drawio`)*

| Componente del Diagrama | Servicio AWS en Diseño | Equivalente Local Ejecutado | Justificación de Elección |
|---|---|---|---|
| Frontend Estático + CDN | Amazon S3 (privado) + CloudFront (OAC) | Contenedor Nginx unprivileged (`frontend`) | Sirve HTML/CSS/JS estático y enruta `/api/*` en un solo dominio evitando errores de CORS. |
| Enrutamiento L7 | Application Load Balancer (Ingress EKS) | NGINX Ingress Controller (Minikube) | Un único punto de entrada por rutas (`/api/patients`, `/api/appointments`, `/api/payments`) reduciendo costos. |
| Orquestador de Contenedores | Amazon EKS (2 nodos `t3.small`) | Minikube (Kubernetes local) | Permite desplegar Deployments, Services `ClusterIP`, ConfigMaps, Probes, HPA y PDB con los mismos manifiestos. |
| Registro de Imágenes | Amazon ECR | Docker local / Minikube Docker Daemon | Almacena imágenes multi-stage sin usuario root etiquetadas por versión (`v1.0.0`). |
| Base de Datos Relacional | Amazon RDS PostgreSQL 16 (`db.t4g.micro` privado) | Contenedor `postgres:16-alpine` privado en red/clúster | Una sola instancia con 3 esquemas aislados (`patients`, `appointments`, `payments`) respetando propiedad de datos. |
| Gestión de Secretos | AWS Secrets Manager + External Secrets | Kubernetes `Secret` / `.env` local (no en Git) | Evita credenciales en el código fuente o repositorio Git. |
| CI/CD | GitHub Actions con OIDC | Pipeline GitHub Actions (`ci-cd.yml`) | Construye y valida sin almacenar llaves estáticas de AWS. |
| Monitoreo y Alertas | Amazon CloudWatch + SNS + AWS Budget ($10) | `metrics-server` + `k6` + HPA | Observabilidad de CPU, escalado automático y control presupuestario. |

---

## 3. Evidencias por Fase

### Fase 1 · Caso y diseño
- Registro del caso en comentarios de Classroom *(agregar captura de Classroom)*.
- Especificación en `docs/caso.md` y diagrama en `docs/arquitectura.drawio`.

### Fase 2 · Microservicios y Docker (Local)
Salida de `docker compose ps` con PostgreSQL 16, los 3 microservicios (`patients-service`, `appointments-service`, `payments-service`) y el frontend en ejecución:

![Docker Compose PS](evidencias/fase2-docker-compose-ps.jpg)

Prueba funcional de los casos de uso de punta a punta en `http://localhost:8080` (estado `OK` en los 3 servicios, paciente `#1 Rocky`, cita `#1` atendida/pagada y pago `#1 S/ 70.00 PAID`):

![VetCare Frontend Local](evidencias/fase2-vetcare-web.jpg)

### Fase 3 · Infraestructura con Terraform (Validación local)
*(Agregar aquí captura de `terraform init -backend=false` y `terraform validate`)*

### Fase 4 · Despliegue en Kubernetes Local (Minikube)
*(Agregar aquí captura de `kubectl get all -n vetcare` y `kubectl describe ingress vetcare-ingress -n vetcare`)*

### Fase 5 · CI/CD con GitHub Actions (OIDC)
*(Agregar aquí captura del workflow `.github/workflows/ci-cd.yml` ejecutado en GitHub)*

### Fase 6 · Monitoreo, Carga (HPA), Costo y Limpieza
*(Agregar aquí captura de `kubectl get hpa -n vetcare -w` durante la prueba con `k6 run k8s/load-test.js`)*

---

## 4. Resumen de Decisiones de Arquitectura (ADR)
1. **ADR-01 (División de microservicios):** Se separó en 3 bounded contexts (`patients`, `appointments`, `payments`) para aislar responsabilidades y permitir escalado selectivo sobre citas.
2. **ADR-02 (Base de datos y esquemas):** Se optó por PostgreSQL único con 3 esquemas independientes (`patients`, `appointments`, `payments`) sin foreign keys cruzadas, equilibrando aislamiento lógico y bajo costo.
3. **ADR-03 (Comunicación, Ingress y CI/CD):** Comunicación interna síncrona por Kubernetes Service DNS, un único Ingress para frontend + `/api/*` y pipeline CI/CD autenticado mediante OIDC sin llaves estáticas.

---

## 5. Registro de Costos y Créditos
*(Resumen de `docs/costos.md`)*
- **Modalidad ejecutada:** Entorno local con Docker Compose y Minikube (`$0.00 USD` consumidos).
- **Costo estimado en AWS (referencia 24/7 en `us-east-1`):** `~$168.62 USD/mes` (`~$5.54 USD/día`), o `~$1.00 USD` por sesión efímera de 4 horas.

---

## 6. Problemas Encontrados y Soluciones
1. **`docker` no reconocido en la terminal integrada del IDE:** Docker Desktop estaba instalado pero el `PATH` de la terminal del IDE no había sido recargado tras la instalación. Se resolvió recargando las variables `Path` de Windows (`Machine` + `User`) en PowerShell y reiniciando la sesión.
*(Agregar cualquier otro problema que encuentres en Minikube/Terraform).*
