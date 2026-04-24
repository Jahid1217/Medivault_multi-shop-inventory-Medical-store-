#!/bin/bash

# MediVault Setup Script
# This script automates the initial setup of the MediVault application

set -e

echo "🏥 MediVault Setup Script"
echo "=========================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js v20+${NC}"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm is not installed. Please install npm${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Node.js $(node -v)${NC}"
echo -e "${GREEN}✓ npm $(npm -v)${NC}"
echo ""

# Install dependencies
echo "Installing dependencies..."
echo ""

echo "📦 Installing root dependencies..."
npm install

echo ""
echo "📦 Installing backend dependencies..."
cd backend
npm install
cd ..

echo ""
echo "📦 Installing frontend dependencies..."
cd frontend
npm install
cd ..

echo ""
echo -e "${GREEN}✓ All dependencies installed${NC}"
echo ""

# Setup environment files
echo "Setting up environment files..."

if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "${GREEN}✓ Created .env (edit with your settings)${NC}"
else
    echo -e "${YELLOW}⚠ .env already exists, skipping${NC}"
fi

if [ ! -f "backend/.env" ]; then
    cp backend/.env.example backend/.env
    echo -e "${GREEN}✓ Created backend/.env (edit with your settings)${NC}"
else
    echo -e "${YELLOW}⚠ backend/.env already exists, skipping${NC}"
fi

if [ ! -f "frontend/.env" ]; then
    cp frontend/.env.example frontend/.env
    echo -e "${GREEN}✓ Created frontend/.env (edit with your settings)${NC}"
else
    echo -e "${YELLOW}⚠ frontend/.env already exists, skipping${NC}"
fi

echo ""
echo -e "${GREEN}✓ Environment files created${NC}"
echo ""

# Check if using Docker
echo "Would you like to use Docker for the database? (y/n)"
read -r use_docker

if [ "$use_docker" = "y" ] || [ "$use_docker" = "Y" ]; then
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}❌ Docker is not installed but is required${NC}"
        exit 1
    fi
    
    echo ""
    echo "Starting PostgreSQL Docker container..."
    
    # Check if container already exists
    if docker ps -a --format '{{.Names}}' | grep -q 'medivault_db'; then
        echo "Starting existing medivault_db container..."
        docker start medivault_db 2>/dev/null || true
    else
        echo "Creating new medivault_db container..."
        docker run --name medivault_db \
            -e POSTGRES_USER=medivault_admin \
            -e POSTGRES_PASSWORD=securepassword123 \
            -e POSTGRES_DB=medivault \
            -p 5432:5432 \
            -d postgres:16-alpine
    fi
    
    sleep 2
    echo -e "${GREEN}✓ PostgreSQL container started${NC}"
    echo ""
    
    # Update backend/.env with correct DATABASE_URL
    sed -i 's|DATABASE_URL=.*|DATABASE_URL=postgresql://medivault_admin:securepassword123@localhost:5432/medivault|g' backend/.env
    echo -e "${GREEN}✓ Updated DATABASE_URL in backend/.env${NC}"
fi

echo ""
echo "Initializing database schema..."
cd backend
npm run db:init
cd ..

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✓ Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Next steps:"
echo ""
echo "1. Edit environment files with your configuration:"
echo "   - .env"
echo "   - backend/.env"
echo "   - frontend/.env"
echo ""
echo "2. Start the application:"
echo ""
echo "   Terminal 1 - Backend:"
echo "   $ cd backend && npm run dev"
echo ""
echo "   Terminal 2 - Frontend:"
echo "   $ cd frontend && npm run dev"
echo ""
echo "3. Open your browser:"
echo "   Frontend: http://localhost:5173"
echo "   Backend: http://localhost:5000"
echo "   API Docs: http://localhost:5000/api-docs"
echo ""
echo "For detailed information, see SETUP.md"
echo ""
