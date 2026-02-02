# Quick Start Script for Windows PowerShell
# NestJS User Management Boilerplate

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "NestJS User Management - Quick Start" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host ""

# Check if .env exists
if (-Not (Test-Path ".env")) {
    Write-Host "⚠️  .env file not found!" -ForegroundColor Yellow
    Write-Host "Creating .env from template..." -ForegroundColor Yellow
    
    if (Test-Path "env.template") {
        Copy-Item "env.template" ".env"
        Write-Host "✅ .env file created from template" -ForegroundColor Green
        Write-Host "⚠️  Please edit .env and update the configuration values!" -ForegroundColor Yellow
        Write-Host ""
        Read-Host "Press Enter after you've configured .env"
    } else {
        Write-Host "❌ env.template not found. Please create .env manually." -ForegroundColor Red
        exit 1
    }
}

Write-Host "Step 1: Installing dependencies..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to install dependencies" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Dependencies installed" -ForegroundColor Green
Write-Host ""

Write-Host "Step 2: Starting PostgreSQL with Docker..." -ForegroundColor Cyan
docker-compose up -d
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠️  Docker Compose failed. Make sure Docker is installed and running." -ForegroundColor Yellow
    Write-Host "You can also use a local PostgreSQL installation." -ForegroundColor Yellow
} else {
    Write-Host "✅ PostgreSQL started" -ForegroundColor Green
    Write-Host "Waiting for database to be ready..." -ForegroundColor Yellow
    Start-Sleep -Seconds 5
}
Write-Host ""

Write-Host "Step 3: Generating Prisma Client..." -ForegroundColor Cyan
npm run prisma:generate
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to generate Prisma Client" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Prisma Client generated" -ForegroundColor Green
Write-Host ""

Write-Host "Step 4: Running database migrations..." -ForegroundColor Cyan
npm run prisma:migrate
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠️  Migration failed. Check your DATABASE_URL in .env" -ForegroundColor Yellow
    Write-Host "You may need to create the database manually:" -ForegroundColor Yellow
    Write-Host "  psql -U postgres -c 'CREATE DATABASE user_management;'" -ForegroundColor Gray
} else {
    Write-Host "✅ Migrations completed" -ForegroundColor Green
}
Write-Host ""

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "Setup Complete! 🎉" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "To start the development server, run:" -ForegroundColor Yellow
Write-Host "  npm run start:dev" -ForegroundColor White
Write-Host ""
Write-Host "The server will be available at:" -ForegroundColor Yellow
Write-Host "  http://localhost:3000" -ForegroundColor White
Write-Host ""
Write-Host "Swagger documentation will be at:" -ForegroundColor Yellow
Write-Host "  http://localhost:3000/api/docs" -ForegroundColor White
Write-Host ""
Write-Host "PgAdmin (if using Docker) will be at:" -ForegroundColor Yellow
Write-Host "  http://localhost:5050" -ForegroundColor White
Write-Host "  Email: admin@admin.com" -ForegroundColor Gray
Write-Host "  Password: admin" -ForegroundColor Gray
Write-Host ""
Write-Host "Happy coding! 🚀" -ForegroundColor Green

