# ADR-03: Comunicación entre servicios, exposición por Ingress y estrategia CI/CD

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto
Es necesario definir cómo se comunican los microservicios dentro del clúster, cómo se exponen junto al frontend bajo un mismo dominio sin errores de CORS y cómo se automatiza la entrega continua de imágenes hacia el clúster.

## Opciones evaluadas
1. **Exposición directa con LoadBalancer por servicio + llaves IAM estáticas en GitHub:** Genera 3 balanceadores de carga (alto costo) y expone credenciales de larga duración.
2. **Un único Ingress (ALB en EKS / NGINX Ingress en local) detrás de CloudFront + comunicación interna vía Kubernetes Service + GitHub Actions con OIDC:** Un solo punto de entrada (`/`, `/api/patients`, `/api/appointments`, `/api/payments`), DNS interno `ClusterIP` y autenticación federada sin secretos estáticos.

## Decisión
Se adopta la **Opción 2**:
- **Comunicación interna:** REST sobre HTTP usando los DNS internos de Kubernetes (`http://patients-service:3001` y `http://appointments-service:3002`), desacoplados mediante `ConfigMap`.
- **Exposición unificada:** En local, NGINX proxy (Docker Compose) o NGINX Ingress (Minikube) enruta `/` al frontend y `/api/*` a cada microservicio. En AWS, CloudFront sirve el frontend desde S3 (OAC) y reenvía `/api/*` al único ALB creado por el Ingress.
- **CI/CD:** Pipeline en GitHub Actions que ejecuta pruebas/validación de Dockerfiles y en `push` a `main` se autentica en AWS mediante **OIDC (`aws-actions/configure-aws-credentials`)**, etiqueta la imagen con el SHA/versión, la publica en ECR y actualiza el Deployment en EKS.

## Consecuencias
- **Positivas:** Elimina problemas de CORS al usar un solo origen para frontend y API, evita credenciales AWS almacenadas en GitHub Secrets y reduce el costo a un único ALB.
- **Negativas:** Requiere configurar el proveedor OIDC en IAM y el controlador Ingress en el clúster (ALB Controller en EKS o `minikube addons enable ingress` en local).

## Impacto en costo
Un único ALB compartido ahorra ~$36 USD/mes frente a usar tres LoadBalancers independientes. La ejecución local en Docker Compose y Minikube tiene costo **$0.00 USD**.
