@echo off
REM MediVault Setup Script for Windows
REM This script automates the initial setup of the MediVault application

echo.
echo 🏥 MediVault Setup Script
echo ==========================
echo.

REM Check prerequisites
echo Checking prerequisites...

where node >nul 2>nul
if errorlevel 1 (
    echo ❌ Node.js is not installed. Please install Node.js v20+
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo ❌ npm is not installed. Please install npm
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
for /f "tokens=*" %%i in ('npm -v') do set NPM_VERSION=%%i

echo ✓ Node.js %NODE_VERSION%
echo ✓ npm %NPM_VERSION%
echo.

REM Install dependencies
echo Installing dependencies...
echo.

echo 📦 Installing root dependencies...
call npm install

echo.
echo 📦 Installing backend dependencies...
cd backend
call npm install
cd ..

echo.
echo 📦 Installing frontend dependencies...
cd frontend
call npm install
cd ..

echo.
echo ✓ All dependencies installed
echo.

REM Setup environment files
echo Setting up environment files...

if not exist ".env" (
    copy .env.example .env
    echo ✓ Created .env (edit with your settings)
) else (
    echo ⚠ .env already exists, skipping
)

if not exist "backend\.env" (
    copy backend\.env.example backend\.env
    echo ✓ Created backend\.env (edit with your settings)
) else (
    echo ⚠ backend\.env already exists, skipping
)

if not exist "frontend\.env" (
    copy frontend\.env.example frontend\.env
    echo ✓ Created frontend\.env (edit with your settings)
) else (
    echo ⚠ frontend\.env already exists, skipping
)

echo.
echo ✓ Environment files created
echo.

REM Check if using Docker
echo Would you like to use Docker for the database? (y/n)
set /p use_docker=

if /i "%use_docker%"=="y" (
    where docker >nul 2>nul
    if errorlevel 1 (
        echo ❌ Docker is not installed but is required
        exit /b 1
    )
    
    echo.
    echo Starting PostgreSQL Docker container...
    
    docker ps -a --format "{{.Names}}" | findstr "medivault_db" >nul 2>nul
    if not errorlevel 1 (
        echo Starting existing medivault_db container...
        docker start medivault_db 2>nul
    ) else (
        echo Creating new medivault_db container...
        docker run --name medivault_db ^
            -e POSTGRES_USER=medivault_admin ^
            -e POSTGRES_PASSWORD=securepassword123 ^
            -e POSTGRES_DB=medivault ^
            -p 5432:5432 ^
            -d postgres:16-alpine
    )
    
    timeout /t 2 /nobreak >nul
    echo ✓ PostgreSQL container started
    echo.
    
    REM Update backend\.env with correct DATABASE_URL
    powershell -Command "(Get-Content backend\.env) -replace 'DATABASE_URL=.*', 'DATABASE_URL=postgresql://medivault_admin:securepassword123@localhost:5432/medivault' | Set-Content backend\.env"
    echo ✓ Updated DATABASE_URL in backend\.env
)

echo.
echo Initializing database schema...
cd backend
call npm run db:init
cd ..

echo.
echo ========================================
echo ✓ Setup Complete!
echo ========================================
echo.
echo Next steps:
echo.
echo 1. Edit environment files with your configuration:
echo    - .env
echo    - backend\.env
echo    - frontend\.env
echo.
echo 2. Start the application:
echo.
echo    Terminal 1 - Backend:
echo    $ cd backend ^& npm run dev
echo.
echo    Terminal 2 - Frontend:
echo    $ cd frontend ^& npm run dev
echo.
echo 3. Open your browser:
echo    Frontend: http://localhost:5173
echo    Backend: http://localhost:5000
echo    API Docs: http://localhost:5000/api-docs
echo.
echo For detailed information, see SETUP.md
echo.
