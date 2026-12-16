# Hospital Appointment Booking System

## Project Overview

The Hospital Appointment Booking System is a web-based application developed to simplify and manage hospital appointment operations.

The system provides four different user roles: **Admin, Doctor, Receptionist, and Patient**. Each role has its own access permissions and responsibilities.

The application helps manage doctor availability, patient registration, appointment scheduling, appointment booking, cancellations, and hospital-related operations through a centralized system.

## Project Objectives

- Simplify hospital appointment scheduling.
- Manage doctors, departments, patients, and receptionists.
- Provide a common appointment availability system.
- Prevent multiple users from booking the same time slot.
- Allow receptionists to book appointments for patients.
- Manage doctor availability and leave.
- Maintain appointment records and history.
- Provide secure, role-based access to application modules.

## Main Modules

### 1. Admin Module
- Manage doctors and receptionists.
- Manage hospital departments.
- Manage doctor schedules and date-based availability.
- Publish and edit doctor appointment slots.
- Manage doctor leave and appointment operations.
- Access hospital appointment information.

### 2. Doctor Module
- Access doctor-specific information.
- Manage personal availability.
- View appointment information.
- Manage doctor schedules and leave-related operations.

### 3. Receptionist Module
- Register new patients.
- Search and select existing patients.
- Book appointments on behalf of patients.
- View available doctors and appointment slots.
- Access appointment information.

### 4. Patient Module
- Register and log in.
- View available departments and doctors.
- Check available appointment slots.
- Book and manage appointments.
- View appointment information and history.

## Appointment Workflow

1. Admin or Doctor publishes doctor availability.
2. Published appointment slots are stored in the database.
3. Patients and Receptionists can view available slots.
4. A patient can book an appointment directly, or a receptionist can book it on the patient's behalf.
5. Once a slot is booked, it becomes unavailable to other users.
6. Appointment cancellation and doctor leave are handled through the appointment management workflow.

## Technology Stack

### Frontend
- **React 19** – Building the user interface and application modules.
- **JavaScript (ES6+)** – Application logic and frontend functionality.
- **HTML5** – Structuring web pages.
- **CSS3** – Styling and responsive layouts.
- **Vite** – Frontend development server and build tool.
- **npm** – Managing frontend dependencies.

### Backend
- **Python** – Backend programming language.
- **FastAPI** – Developing backend APIs and application services.
- **Uvicorn** – Running the FastAPI application.
- **Pydantic** – Request validation and data handling.
- **REST API** – Communication between frontend and backend.

### Database
- **PostgreSQL** – Relational database for storing application data.
- **SQLAlchemy ORM** – Database models, queries, and database operations.
- **Psycopg** – PostgreSQL database connectivity.

### Authentication and Security
- **PyJWT** – JWT token generation and verification.
- **pwdlib** – Password hashing utilities.
- **Argon2** – Secure password hashing.
- **HTTP-only Cookies** – Protecting authentication tokens from direct JavaScript access.
- **Refresh Tokens** – Maintaining user sessions.
- **CSRF Protection** – Protecting state-changing requests.
- **Role-Based Access Control (RBAC)** – Restricting access according to user roles.

### Development Tools
- Visual Studio Code
- Git
- GitHub
- PowerShell

## Database and Architecture

The application follows a frontend-backend architecture.

- React frontend communicates with FastAPI through REST APIs.
- FastAPI handles application logic, authentication, and requests.
- SQLAlchemy ORM manages database interactions.
- PostgreSQL stores application records.
- Role-based permissions control access to protected operations.

## Project Structure

    Hospital-Appointment-System/
    │
    ├── backend/
    │   ├── app/
    │   │   ├── auth/
    │   │   │   ├── routes.py
    │   │   │   ├── security.py
    │   │   │   ├── dependencies.py
    │   │   │   └── schemas.py
    │   │   ├── patient/
    │   │   │   └── routes.py
    │   │   ├── admin_routes.py
    │   │   ├── database.py
    │   │   ├── models.py
    │   │   └── main.py
    │   ├── requirements.txt
    │   └── .env.example
    │
    ├── web/
    │   ├── src/
    │   │   ├── main.jsx
    │   │   └── style.css
    │   ├── package.json
    │   └── index.html
    │
    └── README.md

## Installation and Setup

### Prerequisites

- Python installed
- Node.js and npm installed
- PostgreSQL installed
- Git installed

### 1. Clone the Repository

    git clone https://github.com/kubendranl/Hospital-Appointment-System.git

    cd Hospital-Appointment-System

### 2. Backend Setup

Open PowerShell:

    cd backend

Create a virtual environment:

    py -m venv .venv

Activate the environment:

    .\.venv\Scripts\Activate.ps1

Install dependencies:

    pip install -r requirements.txt

Create the environment file:

    Copy-Item .env.example .env

Configure your PostgreSQL database URL and authentication settings in `.env`.

Create an empty PostgreSQL database named:

    hospital_appointment_db

Start the backend:

    uvicorn app.main:app --reload

Backend URL:

    http://127.0.0.1:8000

API Documentation:

    http://127.0.0.1:8000/docs

### 3. Frontend Setup

Open another PowerShell terminal:

    cd web

Install dependencies:

    npm install

Start the frontend:

    npm run dev

Frontend URL:

    http://localhost:5173

## Data Management

No sample patients, doctors, appointments, prescriptions, diagnoses, or medical-history records are seeded into the database.

Application records are managed through the system and its authorized user modules.

## Repository

GitHub: https://github.com/kubendranl/Hospital-Appointment-System

## Project Information

**Project Name:** Hospital Appointment Booking System

**Application Type:** Web Application

**Frontend:** React

**Backend:** Python FastAPI

**Database:** PostgreSQL

**ORM:** SQLAlchemy

**Version Control:** Git and GitHub

---

Developed as a web-based hospital appointment management project.
