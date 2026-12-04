variable "aws_region" {
  description = "Región de despliegue en AWS"
  type        = string
  default     = "us-east-1"
}

variable "student_name" {
  description = "Etiqueta Alumno=<apellido-nombre>"
  type        = string
  default     = "sotelo-piero"
}

variable "project_prefix" {
  description = "Prefijo para nombrar los recursos de VetCare"
  type        = string
  default     = "vetcare-ap10"
}

variable "vpc_cidr" {
  description = "CIDR principal de la VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "alert_email" {
  description = "Correo electrónico para alarmas SNS de CloudWatch y AWS Budget"
  type        = string
  default     = "estudiante@vallegrande.edu.pe"
}

variable "github_repo" {
  description = "Repositorio GitHub en formato propietario/repositorio para OIDC"
  type        = string
  default     = "tu-usuario/oas-final-sotelo"
}

variable "alb_dns_name" {
  description = "DNS del ALB creado por el Ingress de EKS (opcional en primer apply)"
  type        = string
  default     = "placeholder-alb.us-east-1.elb.amazonaws.com"
}
