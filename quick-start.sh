#!/bin/bash
# Quick Start Script for Linux/Mac
# NestJS User Management Boilerplate

echo "========================================="
echo "NestJS User Management - Quick Start"
echo "========================================="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Check if .env exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}⚠️  .env file not found!${NC}"
    echo -e "${YELLOW}Creating .env from template...${NC}"
    
    if [ -f env.template ]; then
        cp env.template .env
        echo -e "${GREEN}✅ .env file created from template${NC}"
        echo -e "${YELLOW}⚠️  Please edit .env and update the configuration values!${NC}"
        echo ""
        read -p "Press Enter after you've configured .env"
    else
        echo -e "${RED}❌ env.template not found. Please create .env manually.${NC}"
        exit 1
    fi
fi

echo -e "${CYAN}Step 1: Installing dependencies...${NC}"
npm install
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Failed to install dependencies${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Dependencies installed${NC}"
echo ""

echo -e "${CYAN}Step 2: Starting PostgreSQL with Docker...${NC}"
docker-compose up -d
if [ $? -ne 0 ]; then
    echo -e "${YELLOW}⚠️  Docker Compose failed. Make sure Docker is installed and running.${NC}"
    echo -e "${YELLOW}You can also use a local PostgreSQL installation.${NC}"
else
    echo -e "${GREEN}✅ PostgreSQL started${NC}"
    echo -e "${YELLOW}Waiting for database to be ready...${NC}"
    sleep 5
fi
echo ""

echo -e "${CYAN}Step 3: Generating Prisma Client...${NC}"
npm run prisma:generate
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Failed to generate Prisma Client${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Prisma Client generated${NC}"
echo ""

echo -e "${CYAN}Step 4: Running database migrations...${NC}"
npm run prisma:migrate
if [ $? -ne 0 ]; then
    echo -e "${YELLOW}⚠️  Migration failed. Check your DATABASE_URL in .env${NC}"
    echo -e "${YELLOW}You may need to create the database manually:${NC}"
    echo -e "  psql -U postgres -c 'CREATE DATABASE user_management;'"
else
    echo -e "${GREEN}✅ Migrations completed${NC}"
fi
echo ""

echo "========================================="
echo -e "${GREEN}Setup Complete! 🎉${NC}"
echo "========================================="
echo ""
echo -e "${YELLOW}To start the development server, run:${NC}"
echo "  npm run start:dev"
echo ""
echo -e "${YELLOW}The server will be available at:${NC}"
echo "  http://localhost:3000"
echo ""
echo -e "${YELLOW}Swagger documentation will be at:${NC}"
echo "  http://localhost:3000/api/docs"
echo ""
echo -e "${YELLOW}PgAdmin (if using Docker) will be at:${NC}"
echo "  http://localhost:5050"
echo "  Email: admin@admin.com"
echo "  Password: admin"
echo ""
echo -e "${GREEN}Happy coding! 🚀${NC}"

