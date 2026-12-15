# Hospital Appointment Booking System

The entire application is a **web application**.

- Frontend: React + Vite (Admin, Doctor, Receptionist, Patient)
- Backend: Python + FastAPI
- Database: PostgreSQL
- ORM: SQLAlchemy

## No fake data
No sample patients, doctors, appointments, prescriptions, diagnoses, or medical-history records are seeded. Records will be entered through the application when the relevant pages and permissions are implemented.

## Run backend (PowerShell)
```powershell
cd backend
py -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit DATABASE_URL in .env with your PostgreSQL credentials
uvicorn app.main:app --reload
```
API docs: http://127.0.0.1:8000/docs

## Run React web application
```powershell
cd web
npm install
npm run dev
```
Open: http://localhost:5173

Create an empty PostgreSQL database named `hospital_appointment_db` before starting the backend.

This is a development starter scaffold. Login, role permissions, booking workflows, and production security still need to be implemented before using real patient data. Never commit `.env` or patient data.
