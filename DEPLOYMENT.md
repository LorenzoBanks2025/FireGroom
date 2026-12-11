# FireGroom Deployment Guide

## 1. Local Docker & Compose
```bash
docker compose up --build -d
# Push Drizzle schema into local Postgres container:
SQL_HOST=localhost SQL_PORT=5432 SQL_DB_NAME=firegroom SQL_ADMIN_USER=firegroom SQL_ADMIN_PASSWORD=firegroom_dev_password npx drizzle-kit push --config=src/db/drizzle.config.ts --force
```

## 2. AWS ECS + RDS PostgreSQL
1. Provision ECR, RDS PostgreSQL 16, and ECS Cluster via `deploy/aws/terraform/main.tf`.
2. Store RDS connection secrets (`firegroom/rds-host`, `firegroom/rds-user`, `firegroom/rds-password`, `firegroom/admin-passcode`) in AWS Secrets Manager.
3. Configure GitHub repository variables (`AWS_ROLE_ARN`, `AWS_REGION`) so `.github/workflows/ci-cd.yml` automatically runs tests, builds the Docker image, pushes to ECR, and deploys `deploy/aws/ecs-task-definition.json`.

## 3. Vercel
Connect the repository in Vercel (`vercel.json` included) and set `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, and `SQL_SSL=true` pointing to your managed PostgreSQL instance.

## 4. Render
Import the repository using `render.yaml` Blueprint to automatically provision both the `firegroom-db` PostgreSQL database and the `firegroom-web` Node service with `/api/health` monitoring.
