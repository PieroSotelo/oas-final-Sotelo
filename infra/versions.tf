terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # Estado remoto en S3 con bloqueo nativo (Terraform >= 1.10)
  # Para probar sintaxis en local sin cuenta AWS: terraform init -backend=false
  backend "s3" {
    bucket       = "vetcare-ap10-tfstate-bucket"
    key          = "ap10/vetcare/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Proyecto = "AP10"
      Alumno   = var.student_name
      Sistema  = "VetCare"
    }
  }
}
