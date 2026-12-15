
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from . import models

from .auth.routes import router as auth_router
from .auth.admin_setup import router as admin_setup_router
from .admin_routes import router as admin_router
from .patient.routes import router as patient_router


app = FastAPI(
    title="Hospital Appointment Booking System API",
    description="Hospital Appointment Booking and Management System",
    version="0.6.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(admin_setup_router)
app.include_router(admin_router)
app.include_router(patient_router)


@app.on_event("startup")
def create_tables():
    Base.metadata.create_all(bind=engine)


@app.get("/")
def root():
    return {
        "message": "Hospital Appointment Booking System API is running"
    }


@app.get("/health")
def health():
    return {"status": "ok"}
