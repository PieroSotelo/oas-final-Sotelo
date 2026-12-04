# Registro de Costos y Créditos — S13 | AP10 (VetCare)

## Modalidad de ejecución: Entorno Local (Docker Compose + Minikube/Kubernetes)

Siguiendo las indicaciones del docente para desarrollar y demostrar la arquitectura en entorno local sin consumir créditos de AWS en la nube, la ejecución real del proyecto se realiza 100 % en local (**$0.00 USD** de gasto real), manteniendo toda la infraestructura como código en Terraform validada (`terraform validate` / `terraform plan`) y lista para desplegar en AWS.

---

## 1. Registro de sesiones de trabajo

| Sesión | Fecha | Entorno utilizado | Duración | Créditos AWS al inicio | Créditos AWS al final | Consumo USD | Observaciones |
|---|---|---|---|---|---|---|---|
| 1 | 2026-12-04 | Docker Compose + Node.js local | 1.5 h | N/A (Local) | N/A (Local) | $0.00 | Desarrollo de los 3 microservicios, frontend estático y pruebas de los 5 casos de uso. |
| 2 | 2026-12-04 | Minikube (Kubernetes local) | 1.5 h | N/A (Local) | N/A (Local) | $0.00 | Despliegue con manifiestos K8s, Ingress NGINX, PostgreSQL en clúster y prueba de carga HPA con `k6`. |
| 3 | 2026-12-04 | Terraform CLI (`validate`) | 0.5 h | N/A (Local) | N/A (Local) | $0.00 | Validación sintáctica y de módulos IaC para VPC, EKS, RDS, ECR, CloudFront, S3, SNS y CloudWatch. |

---

## 2. Estimación de costo mensual en AWS (AWS Pricing Calculator — Referencia 24/7 en `us-east-1`)

En caso de desplegar esta arquitectura en AWS de forma continua (730 horas/mes), el costo estimado por componente sería:

| Servicio AWS | Especificación estimada | Costo mensual estimado (USD) |
|---|---|---|
| **Amazon EKS (Control Plane)** | 1 clúster (`$0.10/hora × 730 h`) | $73.00 |
| **EC2 Worker Nodes (EKS)** | 2 × `t3.small` (On-Demand, `us-east-1`) | ~$30.37 |
| **NAT Gateway** | 1 NAT Gateway (`$0.045/h × 730 h` + datos) | ~$33.50 |
| **Application Load Balancer (ALB)** | 1 ALB compartido por Ingress | ~$16.50 |
| **Amazon RDS PostgreSQL** | 1 × `db.t4g.micro`, Single-AZ, 20 GB `gp3` | ~$14.00 |
| **Amazon ECR** | ~0.5 GB de imágenes Docker (`v1.0.0`) | ~$0.05 |
| **Amazon S3 + CloudFront** | Frontend estático (< 1 GB, bajo tráfico) | ~$0.50 (Free Tier) |
| **Secrets Manager + CloudWatch + SNS** | 1 secreto, 2 alarmas, notificaciones email | ~$0.70 |
| **Total mensual estimado (24/7)** | — | **~$168.62 USD/mes (~$5.54 USD/día)** |

> **Nota sobre uso efímero:** Si se levantara en AWS por sesiones de 4 horas (`terraform apply` → demo → `terraform destroy`), cada jornada costaría aproximadamente **$0.95 – $1.20 USD**. Al ejecutarse localmente según indicación del docente, el costo real es **$0.00 USD**.
