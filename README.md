# VetCare — Plataforma de Gestión Veterinaria (S13 | AP10)

Proyecto completo basado en arquitectura de microservicios, contenedores multi-stage sin root, Kubernetes (local con **Minikube** y listo para **Amazon EKS**), Infraestructura como Código al 100 % en **Terraform**, CI/CD con **GitHub Actions (OIDC)** y documentación técnica.

---

## Estructura del repositorio

```text
profSimon2/
├── services/
│   ├── patients-service/       # Microservicio 1: Pacientes/Mascotas (puerto 3001)
│   ├── appointments-service/   # Microservicio 2: Citas médicas (puerto 3002)
│   └── payments-service/       # Microservicio 3: Pagos simulados (puerto 3003)
├── frontend/                   # Portal web estático + Nginx proxy/Dockerfile
├── docker-compose.yml          # Ejecución local rápida con PostgreSQL 16
├── k8s/
│   ├── base/                   # Namespace, ConfigMap, Deployments, Services, HPA, PDB
│   ├── overlays/local/         # PostgreSQL, Frontend e Ingress NGINX para Minikube
│   ├── overlays/eks/           # ExternalSecrets (Secrets Manager) + Ingress ALB para AWS
│   └── load-test.js            # Script k6 para probar el HorizontalPodAutoscaler (HPA)
├── infra/                      # Terraform 100% (VPC, EKS, RDS, ECR, S3+CloudFront, SNS/CW, OIDC)
├── .github/workflows/ci-cd.yml # Pipeline CI/CD con validación y despliegue OIDC
├── docs/
│   ├── caso.md                 # Caso de negocio, casos de uso y tabla de microservicios
│   ├── costos.md               # Registro de sesiones locales y estimación AWS
│   ├── arquitectura.drawio     # Diagrama editable (draw.io / diagrams.net)
│   └── adr/                    # 3 Registros de Decisión de Arquitectura (ADR)
└── scripts/deploy-minikube.ps1 # Automatización de despliegue local en Minikube
```

---

## Guía de Ejecución Local (Paso a Paso)

### Requisitos previos en Windows
1. **Docker Desktop** (o Docker Engine en WSL2) corriendo.
2. **Minikube** (`v1.39+`) y **kubectl** (`v1.37+`).
3. **k6** (para la prueba de carga del HPA).
4. **Terraform** (`>= 1.10`) para validar la infraestructura como código.

---

### Opción A: Ejecución Rápida con Docker Compose

1. Verifica que exista tu archivo `.env` local (copia `.env.example` si no existe):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Levanta todos los contenedores (PostgreSQL 16, 3 microservicios y Frontend):
   ```powershell
   docker compose up --build -d
   ```
3. Verifica que todo esté corriendo (evidencia para Fase 2):
   ```powershell
   docker compose ps
   ```
4. Abre en tu navegador: **http://localhost:8080**
   - Comprueba arriba a la derecha que los 3 indicadores (`patients`, `appointments`, `payments`) estén en verde (`OK`).
   - Prueba los casos de uso de punta a punta:
     1. **CU-01:** Registra un paciente (ej. *Max*, Perro).
     2. **CU-02:** Agenda una cita para ese paciente (`appointments-service` llama a `patients-service` para validarlo).
     3. **CU-03:** Cambia el estado de la cita o cancélala.
     4. **CU-04:** Registra un pago (`payments-service` valida la cita en `appointments-service`, guarda el pago y confirma la cita automáticamente).
5. Para detener todo y limpiar contenedores:
   ```powershell
   docker compose down -v
   ```

---

### Opción B: Ejecución Completa en Kubernetes Local (Minikube + Ingress + HPA)

Esta opción replica exactamente la arquitectura de EKS en tu computadora (`$0.00 USD` en AWS).

1. **Detén Docker Compose** si estaba usando el puerto `8080`:
   ```powershell
   docker compose down
   ```
2. **Despliega en Minikube** ejecutando el script incluido (construye imágenes dentro de Minikube, crea el Secret sin guardarlo en Git y aplica `k8s/overlays/local`):
   ```powershell
   .\scripts\deploy-minikube.ps1
   ```
   *(O manualmente paso a paso: `minikube start`, `minikube addons enable ingress`, `minikube addons enable metrics-server`, construir imágenes en el entorno Docker de Minikube y ejecutar `kubectl apply -k k8s/overlays/local`).*
3. **Verifica los recursos desplegados** (evidencia para Fase 4):
   ```powershell
   kubectl get all -n vetcare
   kubectl describe ingress vetcare-ingress -n vetcare
   ```
4. **Expón el Ingress localmente en el puerto 8080** (deja esta terminal abierta):
   ```powershell
   kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 8080:80
   ```
5. Abre **http://localhost:8080** y demuestra los 4+ casos de uso pasando por el Ingress NGINX y comunicándose entre servicios (`patients-service:3001`, `appointments-service:3002`, `payments-service:3003`).

---

### Prueba de Carga del HorizontalPodAutoscaler (HPA) con `k6`

1. En una terminal, observa el HPA en tiempo real:
   ```powershell
   kubectl get hpa -n vetcare -w
   ```
2. En otra terminal (con `port-forward` activo en `8080`), ejecuta la prueba de carga durante 3 minutos:
   ```powershell
   k6 run k8s/load-test.js
   ```
3. Verás cómo el porcentaje de CPU sube por encima del `50%` y el HPA escala `appointments-service` de `1` hasta `5` réplicas automáticamente, y luego reduce las réplicas al terminar la carga.

---

### Validación de Terraform (IaC) sin desplegar en AWS

Puedes demostrar que toda la infraestructura (`VPC`, `EKS`, `RDS`, `ECR`, `S3+CloudFront`, `Secrets Manager`, `CloudWatch+SNS`, `Budget`, `OIDC`) es 100 % válida sin crear recursos reales:

```powershell
cd infra
terraform init -backend=false
terraform validate
```

---

### Exportar el Diagrama de Arquitectura (`.png`)

1. Abre [draw.io / diagrams.net](https://app.diagrams.net/).
2. Selecciona **Abrir diagrama existente** y abre `docs/arquitectura.drawio`.
3. Revisa o ajusta visualmente si lo deseas y exporta como **PNG** en `docs/arquitectura.png`.

---

### Limpieza de Minikube al finalizar

```powershell
kubectl delete -k k8s/overlays/local
minikube stop
```

---

## Enlace al video (Entregable final)
- Video demostrativo (6 a 8 minutos): `[PENDIENTE_AGREGAR_ENLACE_YOUTUBE_O_DRIVE]`
