# Guia de ejecucion local en Minikube (Windows PowerShell)
param(
    [string]$DbUser = "vetcare_admin",
    [string]$DbPassword = "vetcare_local_2026"
)

Write-Host "1. Verificando Minikube..." -ForegroundColor Cyan
minikube status
if ($LASTEXITCODE -ne 0) {
    Write-Host "Iniciando Minikube (driver docker)..." -ForegroundColor Yellow
    minikube start --driver=docker --cpus=2 --memory=3072
}

Write-Host "2. Habilitando addons ingress y metrics-server (requerido para HPA)..." -ForegroundColor Cyan
minikube addons enable ingress
minikube addons enable metrics-server

Write-Host "3. Construyendo imagenes dentro del daemon Docker de Minikube..." -ForegroundColor Cyan
& minikube -p minikube docker-env --shell powershell | Invoke-Expression
docker build -t vetcare/patients-service:v1.0.0 ./services/patients-service
docker build -t vetcare/appointments-service:v1.0.0 ./services/appointments-service
docker build -t vetcare/payments-service:v1.0.0 ./services/payments-service
docker build -t vetcare/frontend:v1.0.0 ./frontend

Write-Host "4. Aplicando manifiestos Kubernetes (base + overlay local)..." -ForegroundColor Cyan
kubectl apply -f ./k8s/base/namespace.yaml
kubectl create secret generic vetcare-db-secret `
    -n vetcare `
    --from-literal=DB_USER=$DbUser `
    --from-literal=DB_PASSWORD=$DbPassword `
    --dry-run=client -o yaml | kubectl apply -f -

kubectl apply -k ./k8s/overlays/local

Write-Host "5. Esperando que los pods esten listos..." -ForegroundColor Cyan
kubectl rollout status deployment/postgres -n vetcare --timeout=120s
kubectl rollout status deployment/patients-service -n vetcare --timeout=120s
kubectl rollout status deployment/appointments-service -n vetcare --timeout=120s
kubectl rollout status deployment/payments-service -n vetcare --timeout=120s
kubectl rollout status deployment/frontend -n vetcare --timeout=120s

Write-Host "Listo! Ejecuta 'kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 8080:80' para abrir http://localhost:8080" -ForegroundColor Green
