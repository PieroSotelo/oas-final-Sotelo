resource "random_password" "rds_password" {
  length           = 20
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_secretsmanager_secret" "rds_credentials" {
  name                    = "vetcare/rds/credentials"
  description             = "Credenciales privadas de PostgreSQL RDS para VetCare"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "rds_credentials" {
  secret_id = aws_secretsmanager_secret.rds_credentials.id
  secret_string = jsonencode({
    username = "vetcare_admin"
    password = random_password.rds_password.result
    dbname   = "vetcare"
  })
}

resource "aws_db_subnet_group" "rds" {
  name       = "${var.project_prefix}-rds-subnets"
  subnet_ids = aws_subnet.private[*].id

  tags = {
    Name = "${var.project_prefix}-rds-subnet-group"
  }
}

resource "aws_security_group" "rds" {
  name        = "${var.project_prefix}-rds-sg"
  description = "Permite PostgreSQL (5432) unicamente desde los nodos del cluster EKS"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "PostgreSQL desde Security Group del cluster EKS"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_eks_cluster.main.vpc_config[0].cluster_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_prefix}-rds-sg"
  }
}

resource "aws_db_instance" "postgres" {
  identifier             = "${var.project_prefix}-postgres"
  engine                 = "postgres"
  engine_version         = "16.4"
  instance_class         = "db.t4g.micro"
  allocated_storage      = 20
  storage_type           = "gp3"
  db_name                = "vetcare"
  username               = "vetcare_admin"
  password               = random_password.rds_password.result
  db_subnet_group_name   = aws_db_subnet_group.rds.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  multi_az               = false
  skip_final_snapshot    = true
}
