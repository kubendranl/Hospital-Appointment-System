from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..database import get_db
from ..models import User, Role, Patient
from .schemas import RegisterRequest, LoginRequest, TokenResponse
from .security import hash_password, verify_password, create_access_token
from .dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


class PatientProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    gender: str | None = Field(default=None, max_length=30)


# PATIENT REGISTRATION
@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    data: RegisterRequest,
    db: Session = Depends(get_db)
):
    existing_user = db.query(User).filter(
        User.email == str(data.email).lower()
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email already registered."
        )

    patient_role = db.query(Role).filter(
        Role.role_name.ilike("Patient")
    ).first()

    if not patient_role:
        raise HTTPException(
            status_code=500,
            detail="Patient role is not configured."
        )

    user = User(
        name=data.name.strip(),
        email=str(data.email).lower(),
        password_hash=hash_password(data.password),
        phone=data.phone,
        role_id=patient_role.role_id,
        is_active=True
    )

    try:
        db.add(user)
        db.flush()

        patient = Patient(user_id=user.user_id)
        db.add(patient)

        db.commit()
        db.refresh(user)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to register this account. Please check the details."
        )

    return {
        "message": "Account created successfully.",
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "role": patient_role.role_name
    }


# USER LOGIN
@router.post("/login", response_model=TokenResponse)
def login(
    data: LoginRequest,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == str(data.email).lower()
    ).first()

    if not user or not verify_password(
        data.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="This account is inactive."
        )

    role = db.query(Role).filter(
        Role.role_id == user.role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=500,
            detail="User role is not configured."
        )

    token = create_access_token(
        user_id=user.user_id,
        role=role.role_name
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "role": role.role_name
    }


# LOGGED-IN USER PROFILE
@router.get("/my-profile")
def my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = db.query(Role).filter(
        Role.role_id == current_user.role_id
    ).first()

    response = {
        "user_id": current_user.user_id,
        "name": current_user.name,
        "email": current_user.email,
        "phone": current_user.phone,
        "role": role.role_name if role else None
    }

    if role and role.role_name.lower() == "patient":
        patient = db.query(Patient).filter(
            Patient.user_id == current_user.user_id
        ).first()

        if not patient:
            raise HTTPException(
                status_code=404,
                detail="Patient profile not found."
            )

        response.update({
            "patient_id": patient.patient_id,
            "date_of_birth": patient.date_of_birth.isoformat() if patient.date_of_birth else None,
            "gender": patient.gender,
            "blood_group": patient.blood_group,
            "address": patient.address,
            "is_active": current_user.is_active
        })

    return response


# UPDATE LOGGED-IN PATIENT PROFILE
@router.put("/my-profile")
def update_my_patient_profile(
    data: PatientProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = db.query(Role).filter(
        Role.role_id == current_user.role_id
    ).first()

    if not role or role.role_name.lower() != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can update this profile."
        )

    patient = db.query(Patient).filter(
        Patient.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    normalized_email = str(data.email).strip().lower()
    duplicate_email = db.query(User).filter(
        User.email == normalized_email,
        User.user_id != current_user.user_id
    ).first()

    if duplicate_email:
        raise HTTPException(
            status_code=409,
            detail="This email address is already used by another account."
        )

    current_user.name = data.name.strip()
    current_user.email = normalized_email
    current_user.phone = data.phone.strip() if data.phone and data.phone.strip() else None
    patient.address = data.address.strip() if data.address and data.address.strip() else None
    patient.gender = data.gender.strip() if data.gender and data.gender.strip() else None

    try:
        db.commit()
        db.refresh(current_user)
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to update profile. Please check the supplied details."
        )

    return {
        "message": "Patient profile updated successfully.",
        "user_id": current_user.user_id,
        "patient_id": patient.patient_id,
        "name": current_user.name,
        "email": current_user.email,
        "phone": current_user.phone,
        "gender": patient.gender,
        "address": patient.address,
        "date_of_birth": patient.date_of_birth.isoformat() if patient.date_of_birth else None,
        "blood_group": patient.blood_group,
        "is_active": current_user.is_active,
        "role": role.role_name
    }
