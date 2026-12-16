from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, cast, String, or_
import re
from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from .database import get_db
from .models import User, Role, Department, Patient, Receptionist, Appointment, AppointmentStatus, TimeSlot, UserLeave, DoctorSchedule, Consultation, Cancellation, CheckIn, Prescription, PrescriptionItem
from .auth.dependencies import require_role
from .auth.security import hash_password


router = APIRouter(
    prefix="/admin",
    tags=["Admin - Management"]
)


# =====================================================
# VALIDATION HELPERS
# =====================================================

def validate_phone_number(phone):
    if phone is None:
        return None

    phone = str(phone).strip()

    if not re.fullmatch(r"[0-9]{10}", phone):
        raise ValueError("Phone number must contain exactly 10 digits.")

    return phone


def validate_email_format(email):
    return str(email).strip().lower()


def check_duplicate_email(db, email, exclude_user_id=None):
    query = db.query(User).filter(
        func.lower(User.email) == email.lower()
    )

    if exclude_user_id is not None:
        query = query.filter(User.user_id != exclude_user_id)

    if query.first():
        raise HTTPException(
            status_code=409,
            detail="This email address is already registered. Use another email."
        )


def check_duplicate_phone(db, phone, exclude_user_id=None):
    if not phone:
        return

    query = db.query(User).filter(
        User.phone == phone
    )

    if exclude_user_id is not None:
        query = query.filter(User.user_id != exclude_user_id)

    if query.first():
        raise HTTPException(
            status_code=409,
            detail="This phone number is already registered. Use another number."
        )


def find_role(db, role_name):
    return db.query(Role).filter(
        Role.role_name.ilike(role_name)
    ).first()


# =====================================================
# REQUEST SCHEMAS
# =====================================================

class DoctorCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: str = Field(min_length=10, max_length=10)
    department_id: int

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()

        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters.")

        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        return validate_phone_number(value)


class DoctorUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = None
    department_id: int | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        if value is None:
            return value

        value = value.strip()

        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters.")

        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        if value is None:
            return value

        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        if value is None:
            return value

        return validate_phone_number(value)


# =====================================================
# RESPONSE HELPERS
# =====================================================

def doctor_response(user, department):
    return {
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "department_id": user.department_id,
        "department_name": (
            department.department_name if department else None
        ),
        "is_active": user.is_active
    }


# =====================================================
# DOCTOR MANAGEMENT
# =====================================================

@router.get("/doctors")
def list_doctors(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    doctor_role = find_role(db, "Doctor")

    if not doctor_role:
        raise HTTPException(
            status_code=500,
            detail="Doctor role not found."
        )

    query = db.query(User).filter(
        User.role_id == doctor_role.role_id
    )

    if search:
        search = search.strip()

        query = query.filter(
            User.name.ilike(f"%{search}%")
            | User.email.ilike(f"%{search}%")
            | User.phone.ilike(f"%{search}%")
        )

    doctors = query.order_by(User.user_id.desc()).all()

    result = []

    for doctor in doctors:
        department = None

        if doctor.department_id:
            department = db.query(Department).filter(
                Department.department_id == doctor.department_id
            ).first()

        result.append(
            doctor_response(doctor, department)
        )

    return result


@router.post("/doctors", status_code=201)
def create_doctor(
    data: DoctorCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    doctor_role = find_role(db, "Doctor")

    if not doctor_role:
        raise HTTPException(
            status_code=500,
            detail="Doctor role not found."
        )

    # Check department
    department = db.query(Department).filter(
        Department.department_id == data.department_id
    ).first()

    if not department:
        raise HTTPException(
            status_code=404,
            detail="Department not found."
        )

    # Check duplicate email across every role
    check_duplicate_email(db, str(data.email))

    # Check duplicate phone across every role
    check_duplicate_phone(db, data.phone)

    doctor = User(
        name=data.name,
        email=str(data.email),
        password_hash=hash_password(data.password),
        phone=data.phone,
        role_id=doctor_role.role_id,
        department_id=data.department_id,
        is_active=True
    )

    try:
        db.add(doctor)
        db.commit()
        db.refresh(doctor)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Email or phone number is already registered."
        )

    return doctor_response(doctor, department)


@router.put("/doctors/{doctor_id}")
def update_doctor(
    doctor_id: int,
    data: DoctorUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    doctor_role = find_role(db, "Doctor")

    if not doctor_role:
        raise HTTPException(
            status_code=500,
            detail="Doctor role not found."
        )

    doctor = db.query(User).filter(
        User.user_id == doctor_id,
        User.role_id == doctor_role.role_id
    ).first()

    if not doctor:
        raise HTTPException(
            status_code=404,
            detail="Doctor not found."
        )

    updates = data.model_dump(exclude_unset=True)

    # Check duplicate email, excluding this doctor
    if "email" in updates and updates["email"] is not None:
        updates["email"] = str(updates["email"])

        check_duplicate_email(
            db,
            updates["email"],
            exclude_user_id=doctor_id
        )

    # Check duplicate phone, excluding this doctor
    if "phone" in updates and updates["phone"] is not None:
        check_duplicate_phone(
            db,
            updates["phone"],
            exclude_user_id=doctor_id
        )

    # Validate department
    if (
        "department_id" in updates
        and updates["department_id"] is not None
    ):
        department_exists = db.query(Department).filter(
            Department.department_id == updates["department_id"]
        ).first()

        if not department_exists:
            raise HTTPException(
                status_code=404,
                detail="Department not found."
            )

    for field, value in updates.items():
        setattr(doctor, field, value)

    try:
        db.commit()
        db.refresh(doctor)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Email or phone number is already registered."
        )

    department = None

    if doctor.department_id:
        department = db.query(Department).filter(
            Department.department_id == doctor.department_id
        ).first()

    return doctor_response(doctor, department)


@router.patch("/doctors/{doctor_id}/status")
def update_doctor_status(
    doctor_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    doctor_role = find_role(db, "Doctor")

    if not doctor_role:
        raise HTTPException(
            status_code=500,
            detail="Doctor role not found."
        )

    doctor = db.query(User).filter(
        User.user_id == doctor_id,
        User.role_id == doctor_role.role_id
    ).first()

    if not doctor:
        raise HTTPException(
            status_code=404,
            detail="Doctor not found."
        )

    doctor.is_active = is_active

    db.commit()
    db.refresh(doctor)

    return {
        "message": "Doctor status updated successfully.",
        "user_id": doctor.user_id,
        "is_active": doctor.is_active
    }


# =====================================================
# ALL USER MANAGEMENT
# Doctor / Receptionist / Patient
# =====================================================

@router.get("/users")
def list_users(
    search: str | None = Query(default=None),
    role_name: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    query = (
        db.query(User, Role)
        .join(Role, User.role_id == Role.role_id)
        .filter(
            Role.role_name.ilike("Doctor")
            | Role.role_name.ilike("Receptionist")
            | Role.role_name.ilike("Patient")
        )
    )

    if role_name:
        allowed_roles = [
            "Doctor",
            "Receptionist",
            "Patient"
        ]

        if role_name.lower() not in [
            role.lower() for role in allowed_roles
        ]:
            raise HTTPException(
                status_code=400,
                detail="Invalid role filter."
            )

        query = query.filter(
            Role.role_name.ilike(role_name)
        )

    if search:
        search = search.strip()

        query = query.filter(
            User.name.ilike(f"%{search}%")
            | User.email.ilike(f"%{search}%")
            | User.phone.ilike(f"%{search}%")
        )

    records = query.order_by(
        User.user_id.desc()
    ).all()

    return [
        {
            "user_id": user.user_id,
            "name": user.name,
            "email": user.email,
            "phone": user.phone,
            "role": role.role_name,
            "department_id": user.department_id,
            "is_active": user.is_active
        }
        for user, role in records
    ]


# =====================================================
# ACTIVATE / DEACTIVATE USER
# =====================================================

@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    role = db.query(Role).filter(
        Role.role_id == user.role_id
    ).first()

    if not role or role.role_name.lower() not in [
        "doctor",
        "receptionist",
        "patient"
    ]:
        raise HTTPException(
            status_code=400,
            detail="This account cannot be managed here."
        )

    user.is_active = is_active

    db.commit()
    db.refresh(user)

    return {
        "message": "User status updated successfully.",
        "user_id": user.user_id,
        "is_active": user.is_active
    }


# =====================================================
# PERMANENT USER DELETION
# =====================================================

@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    if user_id == admin.user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot delete your own admin account."
        )

    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    role = db.query(Role).filter(
        Role.role_id == user.role_id
    ).first()

    if not role or role.role_name.lower() not in [
        "doctor",
        "receptionist",
        "patient"
    ]:
        raise HTTPException(
            status_code=400,
            detail=(
                "Only doctor, receptionist and patient "
                "accounts can be deleted here."
            )
        )

    try:
        # Remove the account's profile record first.
        # Other linked hospital records may prevent deletion.

        if role.role_name.lower() == "patient":
            db.query(Patient).filter(
                Patient.user_id == user_id
            ).delete(synchronize_session=False)

        elif role.role_name.lower() == "receptionist":
            db.query(Receptionist).filter(
                Receptionist.user_id == user_id
            ).delete(synchronize_session=False)

        db.delete(user)
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=(
                "This account is linked to hospital records and cannot be "
                "permanently deleted. Deactivate the account instead."
            )
        )

    return {
        "message": "User account deleted successfully.",
        "user_id": user_id
    }

# =====================================================
# RECEPTIONIST MANAGEMENT
# =====================================================

class ReceptionistCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: str = Field(min_length=10, max_length=10)
    employee_code: str = Field(min_length=2, max_length=50)
    joining_date: date | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters.")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        return validate_phone_number(value)

    @field_validator("employee_code")
    @classmethod
    def normalize_employee_code(cls, value):
        value = value.strip().upper()
        if not value:
            raise ValueError("Employee code is required.")
        return value


class ReceptionistUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = None
    employee_code: str | None = Field(default=None, min_length=2, max_length=50)
    joining_date: date | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        if value is None:
            return value
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters.")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        if value is None:
            return value
        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        if value is None:
            return value
        return validate_phone_number(value)

    @field_validator("employee_code")
    @classmethod
    def normalize_employee_code(cls, value):
        if value is None:
            return value
        value = value.strip().upper()
        if not value:
            raise ValueError("Employee code is required.")
        return value


def receptionist_response(user, receptionist):
    return {
        "receptionist_id": receptionist.receptionist_id,
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "employee_code": receptionist.employee_code,
        "joining_date": (
            receptionist.joining_date.isoformat()
            if receptionist.joining_date else None
        ),
        "is_active": user.is_active
    }


def check_duplicate_employee_code(
    db,
    employee_code,
    exclude_receptionist_id=None
):
    query = db.query(Receptionist).filter(
        func.lower(Receptionist.employee_code) == employee_code.lower()
    )

    if exclude_receptionist_id is not None:
        query = query.filter(
            Receptionist.receptionist_id != exclude_receptionist_id
        )

    if query.first():
        raise HTTPException(
            status_code=409,
            detail="This employee code is already registered."
        )


@router.get("/receptionists")
def list_receptionists(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    receptionist_role = find_role(db, "Receptionist")

    if not receptionist_role:
        raise HTTPException(
            status_code=500,
            detail="Receptionist role not found."
        )

    records = (
        db.query(User, Receptionist)
        .join(Receptionist, User.user_id == Receptionist.user_id)
        .filter(User.role_id == receptionist_role.role_id)
    )

    if search:
        search = search.strip()
        records = records.filter(
            User.name.ilike(f"%{search}%")
            | User.email.ilike(f"%{search}%")
            | User.phone.ilike(f"%{search}%")
            | Receptionist.employee_code.ilike(f"%{search}%")
        )

    records = records.order_by(User.user_id.desc()).all()

    return [
        receptionist_response(user, receptionist)
        for user, receptionist in records
    ]


@router.post("/receptionists", status_code=201)
def create_receptionist(
    data: ReceptionistCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    receptionist_role = find_role(db, "Receptionist")

    if not receptionist_role:
        raise HTTPException(
            status_code=500,
            detail="Receptionist role not found."
        )

    check_duplicate_email(db, str(data.email))
    check_duplicate_phone(db, data.phone)
    check_duplicate_employee_code(db, data.employee_code)

    user = User(
        name=data.name,
        email=str(data.email),
        password_hash=hash_password(data.password),
        phone=data.phone,
        role_id=receptionist_role.role_id,
        is_active=True
    )

    try:
        db.add(user)
        db.flush()

        receptionist = Receptionist(
            user_id=user.user_id,
            employee_code=data.employee_code,
            joining_date=data.joining_date
        )
        db.add(receptionist)
        db.commit()
        db.refresh(user)
        db.refresh(receptionist)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email, phone number or employee code is already registered."
        )

    return receptionist_response(user, receptionist)


@router.put("/receptionists/{receptionist_id}")
def update_receptionist(
    receptionist_id: int,
    data: ReceptionistUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    receptionist = db.query(Receptionist).filter(
        Receptionist.receptionist_id == receptionist_id
    ).first()

    if not receptionist:
        raise HTTPException(
            status_code=404,
            detail="Receptionist not found."
        )

    user = db.query(User).filter(
        User.user_id == receptionist.user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="Receptionist user account not found."
        )

    updates = data.model_dump(exclude_unset=True)

    if updates.get("email") is not None:
        updates["email"] = str(updates["email"])
        check_duplicate_email(
            db, updates["email"], exclude_user_id=user.user_id
        )

    if updates.get("phone") is not None:
        check_duplicate_phone(
            db, updates["phone"], exclude_user_id=user.user_id
        )

    if updates.get("employee_code") is not None:
        check_duplicate_employee_code(
            db,
            updates["employee_code"],
            exclude_receptionist_id=receptionist_id
        )

    try:
        for field in ["name", "email", "phone"]:
            if field in updates:
                setattr(user, field, updates[field])

        for field in ["employee_code", "joining_date"]:
            if field in updates:
                setattr(receptionist, field, updates[field])

        db.commit()
        db.refresh(user)
        db.refresh(receptionist)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email, phone number or employee code is already registered."
        )

    return receptionist_response(user, receptionist)


@router.patch("/receptionists/{receptionist_id}/status")
def update_receptionist_status(
    receptionist_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    receptionist = db.query(Receptionist).filter(
        Receptionist.receptionist_id == receptionist_id
    ).first()

    if not receptionist:
        raise HTTPException(
            status_code=404,
            detail="Receptionist not found."
        )

    user = db.query(User).filter(
        User.user_id == receptionist.user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="Receptionist user account not found."
        )

    user.is_active = is_active
    db.commit()
    db.refresh(user)

    return {
        "message": "Receptionist status updated successfully.",
        "receptionist_id": receptionist.receptionist_id,
        "user_id": user.user_id,
        "is_active": user.is_active
    }

# =====================================================
# PATIENT MANAGEMENT
# =====================================================

class PatientUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = None
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=5)
    address: str | None = None

    @field_validator("name")
    @classmethod
    def validate_patient_name(cls, value):
        if value is None:
            return value
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Patient name must contain at least 2 characters.")
        return value

    @field_validator("email")
    @classmethod
    def normalize_patient_email(cls, value):
        if value is None:
            return value
        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def validate_patient_phone(cls, value):
        if value is None:
            return value
        return validate_phone_number(value)

    @field_validator("gender", "blood_group", "address")
    @classmethod
    def clean_optional_text(cls, value):
        if value is None:
            return value
        value = value.strip()
        return value or None


def patient_response(user, patient):
    return {
        "patient_id": patient.patient_id,
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "date_of_birth": (
            patient.date_of_birth.isoformat()
            if patient.date_of_birth else None
        ),
        "gender": patient.gender,
        "blood_group": patient.blood_group,
        "address": patient.address,
        "is_active": user.is_active
    }


@router.get("/patients")
def list_patients(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    patient_role = find_role(db, "Patient")
    if not patient_role:
        raise HTTPException(status_code=500, detail="Patient role not found.")

    query = (
        db.query(User, Patient)
        .join(Patient, Patient.user_id == User.user_id)
        .filter(User.role_id == patient_role.role_id)
    )

    if search and search.strip():
        term = search.strip()
        filters = (
            User.name.ilike(f"%{term}%")
            | User.email.ilike(f"%{term}%")
            | User.phone.ilike(f"%{term}%")
        )
        if term.isdigit():
            filters = filters | (Patient.patient_id == int(term))
        query = query.filter(filters)

    records = query.order_by(Patient.patient_id.desc()).all()
    return [patient_response(user, patient) for user, patient in records]


@router.get("/patients/{patient_id}")
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    record = (
        db.query(User, Patient)
        .join(Patient, Patient.user_id == User.user_id)
        .filter(Patient.patient_id == patient_id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Patient not found.")
    user, patient = record
    return patient_response(user, patient)


@router.put("/patients/{patient_id}")
def update_patient(
    patient_id: int,
    data: PatientUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    patient = db.query(Patient).filter(
        Patient.patient_id == patient_id
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    user = db.query(User).filter(User.user_id == patient.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Patient user account not found.")

    updates = data.model_dump(exclude_unset=True)

    if updates.get("email") is not None:
        updates["email"] = str(updates["email"])
        check_duplicate_email(db, updates["email"], exclude_user_id=user.user_id)

    if updates.get("phone") is not None:
        check_duplicate_phone(db, updates["phone"], exclude_user_id=user.user_id)

    try:
        for field in ("name", "email", "phone"):
            if field in updates:
                setattr(user, field, updates[field])

        for field in ("date_of_birth", "gender", "blood_group", "address"):
            if field in updates:
                setattr(patient, field, updates[field])

        db.commit()
        db.refresh(user)
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email or phone number is already registered."
        )

    return patient_response(user, patient)


@router.patch("/patients/{patient_id}/status")
def update_patient_status(
    patient_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    patient = db.query(Patient).filter(
        Patient.patient_id == patient_id
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    user = db.query(User).filter(User.user_id == patient.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Patient user account not found.")

    user.is_active = is_active
    db.commit()
    db.refresh(user)
    return {
        "message": "Patient status updated successfully.",
        "patient_id": patient.patient_id,
        "user_id": user.user_id,
        "is_active": user.is_active
    }



# =====================================================
# DEPARTMENT MANAGEMENT
# =====================================================

class DepartmentCreate(BaseModel):
    department_name: str = Field(min_length=2, max_length=100)
    description: str | None = None

    @field_validator("department_name")
    @classmethod
    def clean_department_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Department name must contain at least 2 characters.")
        return value

    @field_validator("description")
    @classmethod
    def clean_description(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None


class DepartmentUpdate(BaseModel):
    department_name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = None

    @field_validator("department_name")
    @classmethod
    def clean_department_name(cls, value):
        if value is None:
            return None
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Department name must contain at least 2 characters.")
        return value

    @field_validator("description")
    @classmethod
    def clean_description(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None


def department_response(department, doctor_count=0):
    return {
        "department_id": department.department_id,
        "department_name": department.department_name,
        "description": department.description,
        "doctor_count": doctor_count
    }


@router.get("/departments")
def list_departments(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    query = db.query(Department)
    if search and search.strip():
        query = query.filter(Department.department_name.ilike(f"%{search.strip()}%"))

    departments = query.order_by(Department.department_name.asc()).all()
    doctor_role = find_role(db, "Doctor")
    result = []
    for department in departments:
        doctor_count = 0
        if doctor_role:
            doctor_count = db.query(User).filter(
                User.department_id == department.department_id,
                User.role_id == doctor_role.role_id
            ).count()
        result.append(department_response(department, doctor_count))
    return result


@router.get("/reception/departments")
def list_reception_departments(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    """Return department choices needed by the receptionist booking workflow."""
    query = db.query(Department)

    if search and search.strip():
        query = query.filter(
            Department.department_name.ilike(f"%{search.strip()}%")
        )

    departments = query.order_by(Department.department_name.asc()).all()

    return [
        {
            "department_id": department.department_id,
            "department_name": department.department_name
        }
        for department in departments
    ]


@router.post("/departments", status_code=201)
def create_department(
    data: DepartmentCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    existing = db.query(Department).filter(
        func.lower(Department.department_name) == data.department_name.lower()
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Department already exists.")

    department = Department(
        department_name=data.department_name,
        description=data.description
    )
    try:
        db.add(department)
        db.commit()
        db.refresh(department)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Department already exists.")
    return department_response(department)


@router.put("/departments/{department_id}")
def update_department(
    department_id: int,
    data: DepartmentUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    department = db.query(Department).filter(
        Department.department_id == department_id
    ).first()
    if not department:
        raise HTTPException(status_code=404, detail="Department not found.")

    updates = data.model_dump(exclude_unset=True)
    if "department_name" in updates and updates["department_name"] is not None:
        duplicate = db.query(Department).filter(
            func.lower(Department.department_name) == updates["department_name"].lower(),
            Department.department_id != department_id
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Department name already exists.")

    for field, value in updates.items():
        setattr(department, field, value)
    try:
        db.commit()
        db.refresh(department)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not update department.")
    return department_response(department)


@router.delete("/departments/{department_id}")
def delete_department(
    department_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    department = db.query(Department).filter(
        Department.department_id == department_id
    ).first()
    if not department:
        raise HTTPException(status_code=404, detail="Department not found.")

    assigned_doctors = db.query(User).filter(
        User.department_id == department_id
    ).count()
    if assigned_doctors:
        raise HTTPException(
            status_code=409,
            detail="This department has assigned users. Reassign them before deleting it."
        )

    db.delete(department)
    db.commit()
    return {"message": "Department deleted successfully.", "department_id": department_id}


# =====================================================
# ADMIN DASHBOARD SUMMARY
# =====================================================

@router.get("/dashboard/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    def role_count(role_name):
        return (
            db.query(User)
            .join(Role, User.role_id == Role.role_id)
            .filter(Role.role_name.ilike(role_name))
            .count()
        )

    return {
        "total_users": db.query(User).count(),
        "total_doctors": role_count("Doctor"),
        "total_patients": db.query(Patient).count(),
        "total_receptionists": db.query(Receptionist).count(),
        "total_departments": db.query(Department).count(),
        "total_appointments": db.query(Appointment).count(),
        "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
        "inactive_users": db.query(User).filter(User.is_active.is_(False)).count()
    }


# =====================================================
# ADMIN APPOINTMENT DIRECTORY (READ-ONLY)
# =====================================================

@router.get("/appointments")
def list_admin_appointments(
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    appointment_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    query = (
        db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (User.name.ilike(term))
            | (Appointment.op_number.ilike(term))
            | (cast(Appointment.appointment_id, String).ilike(term))
        )

    if status and status.strip() and status.strip().lower() != "all":
        query = query.filter(AppointmentStatus.status_name.ilike(status.strip()))

    if appointment_date:
        query = query.filter(TimeSlot.slot_date == appointment_date)

    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.desc()).all()

    result = []
    for appointment, patient, patient_user, slot, appointment_status in rows:
        doctor = db.query(User).filter(User.user_id == appointment.doctor_id).first()
        result.append({
            "appointment_id": appointment.appointment_id,
            "op_number": appointment.op_number,
            "patient_id": patient.patient_id,
            "patient_name": patient_user.name,
            "doctor_id": appointment.doctor_id,
            "doctor_name": doctor.name if doctor else "Unknown",
            "appointment_date": slot.slot_date.isoformat() if slot.slot_date else None,
            "start_time": slot.start_time.strftime("%H:%M") if slot.start_time else None,
            "end_time": slot.end_time.strftime("%H:%M") if slot.end_time else None,
            "status_id": appointment_status.status_id,
            "status": appointment_status.status_name,
            "booked_at": appointment.booked_at.isoformat() if appointment.booked_at else None
        })

    status_counts = {}
    for status_row, count in (
        db.query(AppointmentStatus.status_name, func.count(Appointment.appointment_id))
        .outerjoin(Appointment, Appointment.status_id == AppointmentStatus.status_id)
        .group_by(AppointmentStatus.status_id, AppointmentStatus.status_name)
        .all()
    ):
        status_counts[status_row.lower()] = count

    return {
        "total": db.query(Appointment).count(),
        "statuses": status_counts,
        "appointments": result
    }


# =====================================================
# ADMIN STAFF LEAVE MANAGEMENT
# =====================================================

class LeaveStatusUpdate(BaseModel):
    status: str = Field(..., min_length=1, max_length=20)


@router.get("/leaves")
def list_admin_leaves(
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    query = (
        db.query(UserLeave, User, Role)
        .join(User, UserLeave.user_id == User.user_id)
        .join(Role, User.role_id == Role.role_id)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term)
            | Role.role_name.ilike(term)
            | UserLeave.reason.ilike(term)
        )

    if status and status.strip() and status.strip().lower() != "all":
        query = query.filter(UserLeave.status.ilike(status.strip()))

    rows = query.order_by(UserLeave.leave_id.desc()).all()
    leaves = []
    for leave, user, role in rows:
        approver = db.query(User).filter(User.user_id == leave.approved_by).first() if leave.approved_by else None
        leaves.append({
            "leave_id": leave.leave_id,
            "user_id": user.user_id,
            "staff_name": user.name,
            "staff_email": user.email,
            "role": role.role_name,
            "from_date": leave.from_date.isoformat(),
            "to_date": leave.to_date.isoformat(),
            "from_time": leave.from_time.strftime("%H:%M") if getattr(leave, "from_time", None) else None,
            "to_time": leave.to_time.strftime("%H:%M") if getattr(leave, "to_time", None) else None,
            "reason": leave.reason,
            "status": leave.status,
            "approved_by": approver.name if approver else None
        })

    counts = {"pending": 0, "approved": 0, "rejected": 0}
    for leave_status, count in (
        db.query(UserLeave.status, func.count(UserLeave.leave_id))
        .group_by(UserLeave.status).all()
    ):
        key = (leave_status or "").lower()
        counts[key] = count

    return {"total": db.query(UserLeave).count(), "statuses": counts, "leaves": leaves}


@router.patch("/leaves/{leave_id}/status")
def update_admin_leave_status(
    leave_id: int,
    payload: LeaveStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    new_status = payload.status.strip().capitalize()
    if new_status not in {"Approved", "Rejected"}:
        raise HTTPException(status_code=400, detail="Status must be Approved or Rejected.")

    leave = db.query(UserLeave).filter(UserLeave.leave_id == leave_id).first()
    if not leave:
        raise HTTPException(status_code=404, detail="Leave request not found.")
    if (leave.status or "").lower() != "pending":
        raise HTTPException(status_code=409, detail="Only pending leave requests can be reviewed.")

    leave.status = new_status
    leave.approved_by = admin.user_id
    db.commit()
    db.refresh(leave)
    return {"message": f"Leave request {new_status.lower()}.", "leave_id": leave.leave_id, "status": leave.status}



# =====================================================
# SIGNED-IN DOCTOR LEAVE REQUESTS
# =====================================================

class DoctorLeaveCreate(BaseModel):
    from_date: date
    to_date: date
    from_time: time | None = None
    to_time: time | None = None
    reason: str = Field(min_length=5, max_length=1000)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value):
        value = value.strip()
        if len(value) < 5:
            raise ValueError("Please provide a reason of at least 5 characters.")
        return value


@router.get("/my-leaves")
def list_my_doctor_leaves(
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    rows = db.query(UserLeave).filter(
        UserLeave.user_id == doctor.user_id
    ).order_by(UserLeave.leave_id.desc()).all()
    counts = {"pending": 0, "approved": 0, "rejected": 0}
    leaves = []
    for leave in rows:
        status_key = (leave.status or "pending").lower()
        if status_key in counts:
            counts[status_key] += 1
        approver = db.query(User).filter(User.user_id == leave.approved_by).first() if leave.approved_by else None
        leaves.append({
            "leave_id": leave.leave_id,
            "from_date": leave.from_date.isoformat(),
            "to_date": leave.to_date.isoformat(),
            "from_time": leave.from_time.strftime("%H:%M") if getattr(leave, "from_time", None) else None,
            "to_time": leave.to_time.strftime("%H:%M") if getattr(leave, "to_time", None) else None,
            "reason": leave.reason,
            "status": leave.status,
            "approved_by": approver.name if approver else None
        })
    return {"total": len(rows), "statuses": counts, "leaves": leaves}


@router.post("/my-leaves", status_code=201)
def create_my_doctor_leave(
    payload: DoctorLeaveCreate,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    if payload.to_date < payload.from_date:
        raise HTTPException(status_code=400, detail="End date cannot be earlier than start date.")
    if (payload.from_time is None) != (payload.to_time is None):
        raise HTTPException(status_code=400, detail="Provide both start and end times, or leave both empty for full-day leave.")
    if payload.from_time is not None and payload.to_time <= payload.from_time:
        raise HTTPException(status_code=400, detail="Leave end time must be later than start time.")
    if payload.from_date < date.today():
        raise HTTPException(status_code=400, detail="Leave start date cannot be in the past.")
    overlap = db.query(UserLeave).filter(
        UserLeave.user_id == doctor.user_id,
        UserLeave.status.in_(["Pending", "Approved"]),
        UserLeave.from_date <= payload.to_date,
        UserLeave.to_date >= payload.from_date
    ).first()
    if overlap:
        raise HTTPException(status_code=409, detail="You already have a pending or approved leave request overlapping these dates.")
    leave = UserLeave(
        user_id=doctor.user_id,
        from_date=payload.from_date,
        to_date=payload.to_date,
        from_time=payload.from_time,
        to_time=payload.to_time,
        reason=payload.reason,
        status="Pending"
    )
    db.add(leave)
    db.commit()
    db.refresh(leave)
    return {"message": "Leave request submitted successfully.", "leave_id": leave.leave_id, "status": leave.status}


@router.delete("/my-leaves/{leave_id}")
def cancel_my_doctor_leave(
    leave_id: int,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    leave = db.query(UserLeave).filter(
        UserLeave.leave_id == leave_id,
        UserLeave.user_id == doctor.user_id
    ).first()

    if not leave:
        raise HTTPException(status_code=404, detail="Leave request not found.")

    current_status = (leave.status or "").strip().lower()
    if current_status not in {"pending", "approved"}:
        raise HTTPException(
            status_code=409,
            detail="Only pending or approved leave requests can be cancelled."
        )

    # Keep the record for history; cancelled leave no longer blocks availability.
    leave.status = "Cancelled"
    db.commit()
    db.refresh(leave)

    return {
        "message": "Leave cancelled successfully.",
        "leave_id": leave.leave_id,
        "status": leave.status
    }

# =====================================================
# ADMIN DATE-BASED DOCTOR AVAILABILITY PUBLISHING
# =====================================================

from datetime import timedelta

class AdminDateAvailabilityCreate(BaseModel):
    doctor_id: int = Field(gt=0)
    slot_date: date
    start_time: time
    end_time: time
    slot_duration: int = Field(ge=5, le=240)


@router.post("/availability", status_code=201)
def admin_publish_doctor_availability(
    payload: AdminDateAvailabilityCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    """Publish date-specific slots. Patient and Receptionist read these same TimeSlot rows."""
    india_now = datetime.now(ZoneInfo("Asia/Kolkata"))
    if payload.slot_date < india_now.date():
        raise HTTPException(status_code=400, detail="Availability date cannot be in the past.")
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=400, detail="End time must be later than start time.")

    total_minutes = int((datetime.combine(payload.slot_date, payload.end_time) - datetime.combine(payload.slot_date, payload.start_time)).total_seconds() // 60)
    if total_minutes < payload.slot_duration or total_minutes % payload.slot_duration:
        raise HTTPException(status_code=400, detail="The working time must divide evenly into the selected slot duration.")
    if payload.slot_date == india_now.date() and payload.start_time <= india_now.time().replace(tzinfo=None):
        raise HTTPException(status_code=400, detail="For today, choose a start time in the future.")

    doctor_role = find_role(db, "Doctor")
    doctor = db.query(User).filter(
        User.user_id == payload.doctor_id,
        User.role_id == (doctor_role.role_id if doctor_role else -1),
        User.is_active.is_(True)
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Active doctor not found.")

    active_leaves = db.query(UserLeave).filter(
        UserLeave.user_id == doctor.user_id,
        func.lower(UserLeave.status).in_(["pending", "approved"]),
        UserLeave.from_date <= payload.slot_date,
        UserLeave.to_date >= payload.slot_date
    ).all()
    for leave in active_leaves:
        leave_from = getattr(leave, "from_time", None)
        leave_to = getattr(leave, "to_time", None)
        if leave_from is None or leave_to is None or (payload.start_time < leave_to and payload.end_time > leave_from):
            raise HTTPException(status_code=409, detail="Cannot publish availability during the doctor's leave period.")

    day_name = payload.slot_date.strftime("%A")
    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == doctor.user_id,
        func.lower(DoctorSchedule.working_day) == day_name.lower(),
        DoctorSchedule.start_time == payload.start_time,
        DoctorSchedule.end_time == payload.end_time,
        DoctorSchedule.slot_duration == payload.slot_duration
    ).first()
    if not schedule:
        schedule = DoctorSchedule(
            doctor_id=doctor.user_id,
            working_day=day_name,
            start_time=payload.start_time,
            end_time=payload.end_time,
            slot_duration=payload.slot_duration
        )
        db.add(schedule)
        db.flush()

    created = 0
    current = datetime.combine(payload.slot_date, payload.start_time)
    end_dt = datetime.combine(payload.slot_date, payload.end_time)
    while current + timedelta(minutes=payload.slot_duration) <= end_dt:
        slot_start = current.time()
        slot_end = (current + timedelta(minutes=payload.slot_duration)).time()
        exists = db.query(TimeSlot).filter(
            TimeSlot.schedule_id == schedule.schedule_id,
            TimeSlot.slot_date == payload.slot_date,
            TimeSlot.start_time == slot_start
        ).first()
        if not exists:
            db.add(TimeSlot(
                schedule_id=schedule.schedule_id,
                slot_date=payload.slot_date,
                start_time=slot_start,
                end_time=slot_end,
                is_available=True
            ))
            created += 1
        current += timedelta(minutes=payload.slot_duration)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Some slots already exist. Refresh and check the published availability.")

    return {
        "message": "Doctor availability published successfully. Slots are now shared with Receptionist and Patient booking.",
        "doctor_id": doctor.user_id,
        "doctor_name": doctor.name,
        "slot_date": payload.slot_date.isoformat(),
        "created_slots": created
    }


class AdminDateAvailabilityUpdate(BaseModel):
    doctor_id: int = Field(gt=0)
    slot_date: date
    start_time: time
    end_time: time


@router.get("/availability")
def list_admin_date_availability(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    """List date-specific slots published for doctors, including booking state."""
    india_today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    query = (
        db.query(TimeSlot, DoctorSchedule, User)
        .join(DoctorSchedule, TimeSlot.schedule_id == DoctorSchedule.schedule_id)
        .join(User, DoctorSchedule.doctor_id == User.user_id)
        .filter(TimeSlot.slot_date >= india_today)
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(User.name.ilike(term), User.email.ilike(term)))
    rows = query.order_by(TimeSlot.slot_date.asc(), User.name.asc(), TimeSlot.start_time.asc()).all()
    return [
        {
            "slot_id": slot.slot_id,
            "doctor_id": doctor.user_id,
            "doctor_name": doctor.name,
            "doctor_email": doctor.email,
            "slot_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"),
            "end_time": slot.end_time.strftime("%H:%M"),
            "slot_duration": int((datetime.combine(slot.slot_date, slot.end_time) - datetime.combine(slot.slot_date, slot.start_time)).total_seconds() // 60),
            "is_available": bool(slot.is_available),
        }
        for slot, schedule, doctor in rows
    ]


@router.put("/availability/{slot_id}")
def update_admin_date_availability(
    slot_id: int,
    payload: AdminDateAvailabilityUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    """Edit one unbooked date-specific slot without altering appointment history."""
    slot = db.query(TimeSlot).filter(TimeSlot.slot_id == slot_id).with_for_update().first()
    if not slot:
        raise HTTPException(status_code=404, detail="Published slot not found.")
    if not slot.is_available:
        raise HTTPException(status_code=409, detail="This slot is already booked or unavailable and cannot be edited.")
    if db.query(Appointment).filter(Appointment.slot_id == slot_id).first():
        raise HTTPException(status_code=409, detail="This slot has appointment history and cannot be edited.")

    india_now = datetime.now(ZoneInfo("Asia/Kolkata"))
    if payload.slot_date < india_now.date():
        raise HTTPException(status_code=400, detail="Availability date cannot be in the past.")
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=400, detail="End time must be later than start time.")
    duration = int((datetime.combine(payload.slot_date, payload.end_time) - datetime.combine(payload.slot_date, payload.start_time)).total_seconds() // 60)
    if duration <= 0:
        raise HTTPException(status_code=400, detail="Slot duration must be greater than zero.")
    if payload.slot_date == india_now.date() and payload.start_time <= india_now.time().replace(tzinfo=None):
        raise HTTPException(status_code=400, detail="For today, choose a start time in the future.")

    doctor_role = find_role(db, "Doctor")
    doctor = db.query(User).filter(
        User.user_id == payload.doctor_id,
        User.role_id == (doctor_role.role_id if doctor_role else -1),
        User.is_active.is_(True)
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Active doctor not found.")

    day_name = payload.slot_date.strftime("%A")
    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == doctor.user_id,
        func.lower(DoctorSchedule.working_day) == day_name.lower(),
        DoctorSchedule.start_time == payload.start_time,
        DoctorSchedule.end_time == payload.end_time,
        DoctorSchedule.slot_duration == duration
    ).first()
    if not schedule:
        schedule = DoctorSchedule(doctor_id=doctor.user_id, working_day=day_name,
                                  start_time=payload.start_time, end_time=payload.end_time,
                                  slot_duration=duration)
        db.add(schedule)
        db.flush()

    duplicate = db.query(TimeSlot).filter(
        TimeSlot.schedule_id == schedule.schedule_id,
        TimeSlot.slot_date == payload.slot_date,
        TimeSlot.start_time == payload.start_time,
        TimeSlot.slot_id != slot_id
    ).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="Another slot already exists at this date and time.")

    slot.schedule_id = schedule.schedule_id
    slot.slot_date = payload.slot_date
    slot.start_time = payload.start_time
    slot.end_time = payload.end_time
    try:
        db.commit()
        db.refresh(slot)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This slot conflicts with an existing published slot.")
    return {"message": "Slot successfully edited!", "slot_id": slot.slot_id}


# =====================================================
# DOCTOR SCHEDULE MANAGEMENT
# =====================================================

from datetime import time

VALID_WORKING_DAYS = {
    "monday": "Monday", "tuesday": "Tuesday", "wednesday": "Wednesday",
    "thursday": "Thursday", "friday": "Friday", "saturday": "Saturday",
    "sunday": "Sunday"
}


class DoctorScheduleCreate(BaseModel):
    doctor_id: int = Field(gt=0)
    working_day: str
    start_time: time
    end_time: time
    slot_duration: int = Field(ge=5, le=240)


class DoctorScheduleUpdate(BaseModel):
    working_day: str | None = None
    start_time: time | None = None
    end_time: time | None = None
    slot_duration: int | None = Field(default=None, ge=5, le=240)


def _schedule_response(db, schedule):
    doctor = db.query(User).filter(User.user_id == schedule.doctor_id).first()
    department = None
    if doctor and doctor.department_id:
        department = db.query(Department).filter(
            Department.department_id == doctor.department_id
        ).first()
    return {
        "schedule_id": schedule.schedule_id,
        "doctor_id": schedule.doctor_id,
        "doctor_name": doctor.name if doctor else "Unknown",
        "doctor_email": doctor.email if doctor else None,
        "department_name": department.department_name if department else None,
        "working_day": schedule.working_day,
        "start_time": schedule.start_time.strftime("%H:%M"),
        "end_time": schedule.end_time.strftime("%H:%M"),
        "slot_duration": schedule.slot_duration,
    }


def _validate_schedule_times(start_time, end_time):
    if start_time >= end_time:
        raise HTTPException(status_code=400, detail="End time must be later than start time.")


@router.get("/schedules")
def list_doctor_schedules(
    search: str | None = Query(default=None),
    doctor_id: int | None = Query(default=None, gt=0),
    working_day: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    doctor_role = find_role(db, "Doctor")
    if not doctor_role:
        raise HTTPException(status_code=500, detail="Doctor role not found.")

    query = db.query(DoctorSchedule).join(
        User, User.user_id == DoctorSchedule.doctor_id
    ).filter(User.role_id == doctor_role.role_id)

    if doctor_id:
        query = query.filter(DoctorSchedule.doctor_id == doctor_id)
    if working_day:
        normalized_day = VALID_WORKING_DAYS.get(working_day.strip().lower())
        if not normalized_day:
            raise HTTPException(status_code=400, detail="Invalid working day.")
        query = query.filter(DoctorSchedule.working_day == normalized_day)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(User.name.ilike(term) | User.email.ilike(term))

    schedules = query.order_by(User.name.asc(), DoctorSchedule.working_day.asc()).all()
    return [_schedule_response(db, item) for item in schedules]


@router.post("/schedules", status_code=201)
def create_doctor_schedule(
    payload: DoctorScheduleCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    day = VALID_WORKING_DAYS.get(payload.working_day.strip().lower())
    if not day:
        raise HTTPException(status_code=400, detail="Working day must be Monday through Sunday.")
    _validate_schedule_times(payload.start_time, payload.end_time)

    doctor_role = find_role(db, "Doctor")
    doctor = db.query(User).filter(
        User.user_id == payload.doctor_id,
        User.role_id == doctor_role.role_id if doctor_role else False
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    if not doctor.is_active:
        raise HTTPException(status_code=409, detail="Cannot schedule an inactive doctor.")

    duplicate = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == payload.doctor_id,
        DoctorSchedule.working_day == day
    ).first()
    if duplicate:
        raise HTTPException(status_code=409, detail="A schedule already exists for this doctor and day. Edit the existing schedule instead.")

    schedule = DoctorSchedule(
        doctor_id=payload.doctor_id,
        working_day=day,
        start_time=payload.start_time,
        end_time=payload.end_time,
        slot_duration=payload.slot_duration
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)
    return _schedule_response(db, schedule)


@router.put("/schedules/{schedule_id}")
def update_doctor_schedule(
    schedule_id: int,
    payload: DoctorScheduleUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.schedule_id == schedule_id
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Doctor schedule not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "working_day" in updates:
        day = VALID_WORKING_DAYS.get((updates["working_day"] or "").strip().lower())
        if not day:
            raise HTTPException(status_code=400, detail="Working day must be Monday through Sunday.")
        duplicate = db.query(DoctorSchedule).filter(
            DoctorSchedule.doctor_id == schedule.doctor_id,
            DoctorSchedule.working_day == day,
            DoctorSchedule.schedule_id != schedule_id
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="A schedule already exists for this doctor and day.")
        updates["working_day"] = day

    start_time = updates.get("start_time", schedule.start_time)
    end_time = updates.get("end_time", schedule.end_time)
    _validate_schedule_times(start_time, end_time)

    for field, value in updates.items():
        setattr(schedule, field, value)
    db.commit()
    db.refresh(schedule)
    return _schedule_response(db, schedule)


@router.delete("/schedules/{schedule_id}")
def delete_doctor_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_role("Admin"))
):
    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.schedule_id == schedule_id
    ).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Doctor schedule not found.")

    linked_slots = db.query(TimeSlot).filter(
        TimeSlot.schedule_id == schedule_id
    ).count()
    if linked_slots:
        raise HTTPException(
            status_code=409,
            detail="This schedule has time slots linked to it. Deletion is blocked to protect appointment history. Edit the schedule instead."
        )

    db.delete(schedule)
    db.commit()
    return {"message": "Doctor schedule deleted.", "schedule_id": schedule_id}


@router.get("/my-schedules")
def get_signed_in_doctor_schedules(
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Return only the weekly schedules belonging to the signed-in doctor."""
    schedules = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == doctor.user_id
    ).order_by(DoctorSchedule.working_day.asc()).all()
    return [_schedule_response(db, item) for item in schedules]


# =====================================================
# DOCTOR DASHBOARD SUMMARY
# =====================================================

@router.get("/my-dashboard/summary")
def get_my_doctor_dashboard_summary(
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Return appointment statistics scoped to the authenticated doctor."""
    today = date.today()
    base_query = (
        db.query(Appointment, TimeSlot, AppointmentStatus)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .filter(Appointment.doctor_id == doctor.user_id)
    )
    rows = base_query.all()
    status_counts = {}
    for _, _, status in rows:
        key = (status.status_name or "Unknown").strip().lower()
        status_counts[key] = status_counts.get(key, 0) + 1

    total_patients = (
        db.query(func.count(func.distinct(Appointment.patient_id)))
        .filter(Appointment.doctor_id == doctor.user_id)
        .scalar() or 0
    )
    today_count = sum(1 for _, slot, _ in rows if slot.slot_date == today)
    completed_count = sum(
        count for name, count in status_counts.items()
        if name in {"completed", "complete"}
    )
    pending_count = sum(
        count for name, count in status_counts.items()
        if name in {"pending", "booked", "confirmed", "scheduled"}
    )

    return {
        "doctor_name": doctor.name,
        "total_appointments": len(rows),
        "total_patients": total_patients,
        "today_appointments": today_count,
        "completed_appointments": completed_count,
        "pending_appointments": pending_count,
        "status_counts": status_counts
    }


# =====================================================
# DOCTOR APPOINTMENT DIRECTORY (READ-ONLY, OWN RECORDS)
# =====================================================

@router.get("/my-appointments")
def list_my_doctor_appointments(
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    appointment_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Return appointment records assigned only to the authenticated doctor."""
    query = (
        db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .filter(Appointment.doctor_id == doctor.user_id)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term)
            | Appointment.op_number.ilike(term)
            | cast(Appointment.appointment_id, String).ilike(term)
        )
    if status and status.strip() and status.strip().lower() != "all":
        query = query.filter(AppointmentStatus.status_name.ilike(status.strip()))
    if appointment_date:
        query = query.filter(TimeSlot.slot_date == appointment_date)

    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.asc()).all()
    appointments = []
    for appointment, patient, patient_user, slot, appointment_status in rows:
        appointments.append({
            "appointment_id": appointment.appointment_id,
            "op_number": appointment.op_number,
            "patient_id": patient.patient_id,
            "patient_name": patient_user.name,
            "patient_phone": patient_user.phone,
            "appointment_date": slot.slot_date.isoformat() if slot.slot_date else None,
            "start_time": slot.start_time.strftime("%H:%M") if slot.start_time else None,
            "end_time": slot.end_time.strftime("%H:%M") if slot.end_time else None,
            "status": appointment_status.status_name,
            "booked_at": appointment.booked_at.isoformat() if appointment.booked_at else None
        })

    return {"total": len(appointments), "appointments": appointments}




# =====================================================
# RECEPTIONIST PATIENT HISTORY (READ-ONLY CLINICAL RECORDS)
# =====================================================

@router.get("/reception/patient-history")
def list_reception_patient_history(
    search: str | None = Query(default=None),
    doctor_id: int | None = Query(default=None),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    """Read-only patient history for reception workflow; never exposes password data."""
    from sqlalchemy.orm import aliased
    patient_user_model = aliased(User)
    doctor_user_model = aliased(User)
    query = (
        db.query(Appointment, Patient, patient_user_model, doctor_user_model, TimeSlot, AppointmentStatus, Consultation)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(patient_user_model, Patient.user_id == patient_user_model.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .join(doctor_user_model, Appointment.doctor_id == doctor_user_model.user_id)
        .outerjoin(Consultation, Consultation.appointment_id == Appointment.appointment_id)
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            patient_user_model.name.ilike(term) | Appointment.op_number.ilike(term) |
            cast(Patient.patient_id, String).ilike(term) | cast(Appointment.appointment_id, String).ilike(term)
        )
    if doctor_id is not None:
        query = query.filter(Appointment.doctor_id == doctor_id)
    if from_date is not None:
        query = query.filter(TimeSlot.slot_date >= from_date)
    if to_date is not None:
        query = query.filter(TimeSlot.slot_date <= to_date)
    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.desc()).all()
    records = []
    for row in rows:
        appointment, patient, patient_user, doctor_user, slot, status, consultation = row
        prescription_rows = []
        if consultation is not None:
            prescriptions = db.query(Prescription).filter(Prescription.consultation_id == consultation.consultation_id).order_by(Prescription.prescribed_at.desc()).all()
            for prescription in prescriptions:
                items = db.query(PrescriptionItem).filter(PrescriptionItem.prescription_id == prescription.prescription_id).all()
                prescription_rows.append({
                    "prescription_id": prescription.prescription_id,
                    "prescribed_at": prescription.prescribed_at.isoformat() if prescription.prescribed_at else None,
                    "instructions": prescription.instructions,
                    "items": [{"medicine_name": item.medicine_name, "dosage": item.dosage, "frequency": item.frequency, "duration": item.duration, "instructions": item.instructions} for item in items]
                })
        records.append({
            "appointment_id": appointment.appointment_id, "patient_id": patient.patient_id,
            "patient_name": patient_user.name, "patient_phone": patient_user.phone,
            "patient_email": patient_user.email, "date_of_birth": patient.date_of_birth.isoformat() if patient.date_of_birth else None,
            "gender": patient.gender, "blood_group": patient.blood_group, "address": patient.address,
            "op_number": appointment.op_number, "appointment_date": slot.slot_date.isoformat() if slot.slot_date else None,
            "start_time": slot.start_time.strftime("%H:%M") if slot.start_time else None,
            "end_time": slot.end_time.strftime("%H:%M") if slot.end_time else None,
            "status": status.status_name, "doctor_id": doctor_user.user_id, "doctor_name": doctor_user.name,
            "has_consultation": consultation is not None,
            "symptoms": consultation.symptoms if consultation else None,
            "diagnosis": consultation.diagnosis if consultation else None,
            "treatment_plan": consultation.treatment_plan if consultation else None,
            "consultation_notes": consultation.consultation_notes if consultation else None,
            "followup_date": consultation.followup_date.isoformat() if consultation and consultation.followup_date else None,
            "prescriptions": prescription_rows
        })
    return {"total": len(records), "records": records}


# =====================================================
# DOCTOR PATIENT HISTORY (ONLY DOCTOR'S OWN APPOINTMENTS)
# =====================================================

@router.get("/my-patient-history")
def list_my_doctor_patient_history(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Return patient and consultation history only for appointments assigned to this doctor."""
    query = (
        db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus, Consultation)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .outerjoin(Consultation, Consultation.appointment_id == Appointment.appointment_id)
        .filter(Appointment.doctor_id == doctor.user_id)
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term)
            | Appointment.op_number.ilike(term)
            | cast(Patient.patient_id, String).ilike(term)
        )
    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.desc()).all()
    records = []
    for appointment, patient, patient_user, slot, appointment_status, consultation in rows:
        records.append({
            "appointment_id": appointment.appointment_id,
            "patient_id": patient.patient_id,
            "patient_name": patient_user.name,
            "patient_phone": patient_user.phone,
            "date_of_birth": patient.date_of_birth.isoformat() if patient.date_of_birth else None,
            "gender": patient.gender,
            "blood_group": patient.blood_group,
            "op_number": appointment.op_number,
            "appointment_date": slot.slot_date.isoformat() if slot.slot_date else None,
            "start_time": slot.start_time.strftime("%H:%M") if slot.start_time else None,
            "status": appointment_status.status_name,
            "has_consultation": consultation is not None,
            "symptoms": consultation.symptoms if consultation else None,
            "diagnosis": consultation.diagnosis if consultation else None,
            "treatment_plan": consultation.treatment_plan if consultation else None,
            "consultation_notes": consultation.consultation_notes if consultation else None,
            "followup_date": consultation.followup_date.isoformat() if consultation and consultation.followup_date else None
        })
    return {"total": len(records), "records": records}


# =====================================================
# DOCTOR CONSULTATIONS (ONLY THE DOCTOR'S OWN APPOINTMENTS)
# =====================================================

class DoctorConsultationInput(BaseModel):
    symptoms: str | None = Field(default=None, max_length=10000)
    diagnosis: str | None = Field(default=None, max_length=10000)
    treatment_plan: str | None = Field(default=None, max_length=10000)
    consultation_notes: str | None = Field(default=None, max_length=20000)
    followup_date: date | None = None


@router.get("/my-consultations")
def list_my_doctor_consultations(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """List consultation work items only for appointments assigned to this doctor."""
    query = (
        db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus, Consultation)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .outerjoin(Consultation, Consultation.appointment_id == Appointment.appointment_id)
        .filter(Appointment.doctor_id == doctor.user_id)
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term)
            | Appointment.op_number.ilike(term)
            | cast(Appointment.appointment_id, String).ilike(term)
        )
    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.asc()).all()
    items = []
    for appointment, patient, patient_user, slot, status, consultation in rows:
        items.append({
            "appointment_id": appointment.appointment_id,
            "patient_id": patient.patient_id,
            "patient_name": patient_user.name,
            "patient_phone": patient_user.phone,
            "op_number": appointment.op_number,
            "appointment_date": slot.slot_date.isoformat() if slot.slot_date else None,
            "start_time": slot.start_time.strftime("%H:%M") if slot.start_time else None,
            "end_time": slot.end_time.strftime("%H:%M") if slot.end_time else None,
            "status": status.status_name,
            "consultation_id": consultation.consultation_id if consultation else None,
            "symptoms": consultation.symptoms if consultation else "",
            "diagnosis": consultation.diagnosis if consultation else "",
            "treatment_plan": consultation.treatment_plan if consultation else "",
            "consultation_notes": consultation.consultation_notes if consultation else "",
            "followup_date": consultation.followup_date.isoformat() if consultation and consultation.followup_date else ""
        })
    return {"total": len(items), "consultations": items}


@router.put("/my-consultations/{appointment_id}")
def save_my_doctor_consultation(
    appointment_id: int,
    payload: DoctorConsultationInput,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Create or update a consultation after verifying appointment ownership."""
    appointment = db.query(Appointment).filter(
        Appointment.appointment_id == appointment_id,
        Appointment.doctor_id == doctor.user_id
    ).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found for your account.")

    consultation = db.query(Consultation).filter(
        Consultation.appointment_id == appointment_id,
        Consultation.doctor_id == doctor.user_id
    ).first()
    if consultation is None:
        consultation = Consultation(appointment_id=appointment_id, doctor_id=doctor.user_id)
        db.add(consultation)

    consultation.symptoms = payload.symptoms.strip() if payload.symptoms and payload.symptoms.strip() else None
    consultation.diagnosis = payload.diagnosis.strip() if payload.diagnosis and payload.diagnosis.strip() else None
    consultation.treatment_plan = payload.treatment_plan.strip() if payload.treatment_plan and payload.treatment_plan.strip() else None
    consultation.consultation_notes = payload.consultation_notes.strip() if payload.consultation_notes and payload.consultation_notes.strip() else None
    consultation.followup_date = payload.followup_date
    db.commit()
    db.refresh(consultation)
    return {
        "message": "Consultation saved successfully.",
        "consultation_id": consultation.consultation_id,
        "appointment_id": consultation.appointment_id
    }


# =====================================================
# SIGNED-IN DOCTOR PROFILE
# =====================================================

class DoctorProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Name must contain at least 2 characters.")
        return value

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value):
        if value is None or not value.strip():
            return None
        return validate_phone_number(value)


@router.get("/my-profile")
def get_my_doctor_profile(
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    department = db.query(Department).filter(Department.department_id == doctor.department_id).first() if doctor.department_id else None
    return {
        "user_id": doctor.user_id,
        "name": doctor.name,
        "email": doctor.email,
        "phone": doctor.phone,
        "role": "Doctor",
        "department_id": doctor.department_id,
        "department_name": department.department_name if department else None,
        "is_active": doctor.is_active
    }


@router.put("/my-profile")
def update_my_doctor_profile(
    payload: DoctorProfileUpdate,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    check_duplicate_phone(db, payload.phone, exclude_user_id=doctor.user_id)
    doctor.name = payload.name
    doctor.phone = payload.phone
    db.commit()
    db.refresh(doctor)
    department = db.query(Department).filter(Department.department_id == doctor.department_id).first() if doctor.department_id else None
    return {
        "message": "Profile updated successfully.",
        "profile": {
            "user_id": doctor.user_id, "name": doctor.name, "email": doctor.email,
            "phone": doctor.phone, "role": "Doctor", "department_id": doctor.department_id,
            "department_name": department.department_name if department else None,
            "is_active": doctor.is_active
        }
    }


# =====================================================
# RECEPTIONIST DASHBOARD SUMMARY
# =====================================================

@router.get("/my-reception-dashboard/summary")
def get_my_reception_dashboard_summary(
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    """Return only appointment activity recorded by the signed-in receptionist."""
    today = date.today()
    rows = (
        db.query(Appointment, TimeSlot, AppointmentStatus)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .filter(Appointment.booked_by_user_id == receptionist.user_id)
        .all()
    )
    status_counts = {}
    for _, _, status in rows:
        key = (status.status_name or "Unknown").strip().lower()
        status_counts[key] = status_counts.get(key, 0) + 1
    return {
        "receptionist_name": receptionist.name,
        "total_bookings": len(rows),
        "today_bookings": sum(1 for _, slot, _ in rows if slot.slot_date == today),
        "unique_patients": len({appointment.patient_id for appointment, _, _ in rows}),
        "pending_appointments": sum(count for name, count in status_counts.items() if name in {"pending", "booked", "confirmed", "scheduled"}),
        "completed_appointments": sum(count for name, count in status_counts.items() if name in {"completed", "complete"}),
        "status_counts": status_counts
    }


# =====================================================
# RECEPTIONIST PATIENT REGISTRATION
# =====================================================

class ReceptionPatientCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: str = Field(min_length=10, max_length=10)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=5)
    address: str | None = None

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Patient name must contain at least 2 characters.")
        return value

    @field_validator("email")
    @classmethod
    def clean_email(cls, value):
        return validate_email_format(value)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value):
        return validate_phone_number(value)

    @field_validator("gender", "blood_group", "address")
    @classmethod
    def clean_optional_fields(cls, value):
        return value.strip() or None if value is not None else None


@router.post("/reception/patients", status_code=201)
def register_patient_by_reception(
    data: ReceptionPatientCreate,
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    patient_role = find_role(db, "Patient")
    if not patient_role:
        raise HTTPException(status_code=500, detail="Patient role not found.")

    email = str(data.email).lower()
    check_duplicate_email(db, email)
    check_duplicate_phone(db, data.phone)

    user = User(
        role_id=patient_role.role_id,
        name=data.name,
        email=email,
        password_hash=hash_password(data.password),
        phone=data.phone,
        is_active=True
    )
    try:
        db.add(user)
        db.flush()
        patient = Patient(
            user_id=user.user_id,
            date_of_birth=data.date_of_birth,
            gender=data.gender,
            blood_group=data.blood_group,
            address=data.address
        )
        db.add(patient)
        db.commit()
        db.refresh(user)
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A patient with this email or phone number is already registered.")

    return {
        "message": "Patient registered successfully.",
        **patient_response(user, patient)
    }


class ReceptionPatientUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=10, max_length=10)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=5)
    address: str | None = None

    @field_validator("name")
    @classmethod
    def clean_update_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Patient name must contain at least 2 characters.")
        return value

    @field_validator("phone")
    @classmethod
    def clean_update_phone(cls, value):
        return validate_phone_number(value)

    @field_validator("gender", "blood_group", "address")
    @classmethod
    def clean_update_optional(cls, value):
        return value.strip() or None if value is not None else None


@router.put("/reception/patients/{patient_id}")
def update_reception_patient(
    patient_id: int,
    data: ReceptionPatientUpdate,
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    record = db.query(User, Patient).join(Patient, Patient.user_id == User.user_id).filter(Patient.patient_id == patient_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Patient not found.")
    user, patient = record
    check_duplicate_phone(db, data.phone, exclude_user_id=user.user_id)
    user.name = data.name
    user.phone = data.phone
    patient.date_of_birth = data.date_of_birth
    patient.gender = data.gender
    patient.blood_group = data.blood_group
    patient.address = data.address
    try:
        db.commit()
        db.refresh(user)
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A patient with this phone number is already registered.")
    return {"message": "Patient details updated successfully.", **patient_response(user, patient)}


@router.get("/reception/patients")
def search_patients_for_reception(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    patient_role = find_role(db, "Patient")
    if not patient_role:
        raise HTTPException(status_code=500, detail="Patient role not found.")
    query = (
        db.query(User, Patient)
        .join(Patient, Patient.user_id == User.user_id)
        .filter(User.role_id == patient_role.role_id)
    )
    if search and search.strip():
        term = search.strip()
        filters = User.name.ilike(f"%{term}%") | User.email.ilike(f"%{term}%") | User.phone.ilike(f"%{term}%")
        if term.isdigit():
            filters = filters | (Patient.patient_id == int(term))
        query = query.filter(filters)
    records = query.order_by(Patient.patient_id.desc()).limit(250).all()
    return [patient_response(user, patient) for user, patient in records]


# =====================================================
# RECEPTIONIST APPOINTMENT BOOKING
# =====================================================
from datetime import datetime, timedelta
from sqlalchemy import update
from pydantic import BaseModel, Field

class ReceptionAppointmentCreate(BaseModel):
    patient_id: int = Field(gt=0)
    doctor_id: int = Field(gt=0)
    slot_id: int = Field(gt=0)

@router.get("/reception/doctors")
def reception_booking_doctors(
    department_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    doctor_role = find_role(db, "Doctor")
    if not doctor_role:
        return []
    query = db.query(User, Department).outerjoin(Department, User.department_id == Department.department_id).filter(User.role_id == doctor_role.role_id, User.is_active.is_(True))
    if department_id:
        query = query.filter(User.department_id == department_id)
    return [{"doctor_id": user.user_id, "doctor_name": user.name, "department_id": user.department_id, "department_name": department.department_name if department else "Unassigned"} for user, department in query.order_by(User.name.asc()).all()]

@router.get("/reception/available-slots")
def reception_available_slots(
    doctor_id: int = Query(gt=0),
    slot_date: date = Query(),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    # Use India Standard Time consistently for appointment availability.
    india_now = datetime.now(ZoneInfo("Asia/Kolkata"))
    india_today = india_now.date()
    if slot_date < india_today:
        raise HTTPException(status_code=400, detail="Choose today or a future date.")
    doctor_role = find_role(db, "Doctor")
    doctor = db.query(User).filter(User.user_id == doctor_id, User.role_id == (doctor_role.role_id if doctor_role else -1), User.is_active.is_(True)).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Active doctor not found.")
    weekday = slot_date.strftime("%A")
    schedules = db.query(DoctorSchedule).filter(DoctorSchedule.doctor_id == doctor_id, func.lower(DoctorSchedule.working_day) == weekday.lower()).all()
    if not schedules:
        return []
    slots = db.query(TimeSlot).filter(TimeSlot.schedule_id.in_([item.schedule_id for item in schedules]), TimeSlot.slot_date == slot_date, TimeSlot.is_available.is_(True)).order_by(TimeSlot.start_time.asc()).all()
    active_leaves = db.query(UserLeave).filter(
        UserLeave.user_id == doctor_id,
        func.lower(UserLeave.status).in_(["pending", "approved"]),
        UserLeave.from_date <= slot_date,
        UserLeave.to_date >= slot_date
    ).all()
    visible_slots = []
    current_time = india_now.time().replace(tzinfo=None)
    for slot in slots:
        # Hide slots that have already started today. Future dates remain visible.
        if slot_date == india_today and slot.start_time <= current_time:
            continue
        blocked = any(
            (getattr(leave, "from_time", None) is None or getattr(leave, "to_time", None) is None)
            or (slot.end_time > leave.from_time and slot.start_time < leave.to_time)
            for leave in active_leaves
        )
        if not blocked:
            visible_slots.append(slot)
    return [{"slot_id": slot.slot_id, "start_time": slot.start_time.strftime("%H:%M"), "end_time": slot.end_time.strftime("%H:%M")} for slot in visible_slots]

@router.post("/reception/appointments", status_code=201)
def reception_book_appointment(
    payload: ReceptionAppointmentCreate,
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    patient = db.query(Patient).filter(Patient.patient_id == payload.patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found. Register the patient first.")
    doctor_role = find_role(db, "Doctor")
    doctor = db.query(User).filter(User.user_id == payload.doctor_id, User.role_id == (doctor_role.role_id if doctor_role else -1), User.is_active.is_(True)).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Active doctor not found.")
    slot = db.query(TimeSlot).filter(TimeSlot.slot_id == payload.slot_id).with_for_update().first()
    if not slot:
        raise HTTPException(status_code=404, detail="Selected time slot not found.")
    schedule = db.query(DoctorSchedule).filter(DoctorSchedule.schedule_id == slot.schedule_id, DoctorSchedule.doctor_id == payload.doctor_id).first()
    if not schedule:
        raise HTTPException(status_code=400, detail="Selected slot does not belong to this doctor.")
    # Recheck in IST at booking time to prevent stale-page bookings.
    india_now = datetime.now(ZoneInfo("Asia/Kolkata"))
    india_today = india_now.date()
    current_time = india_now.time().replace(tzinfo=None)
    if slot.slot_date < india_today or (slot.slot_date == india_today and slot.start_time <= current_time):
        raise HTTPException(status_code=409, detail="This appointment time has already passed. Please select another slot.")
    if not slot.is_available:
        raise HTTPException(status_code=409, detail="This time slot has already been booked. Please choose another slot.")
    active_leave = db.query(UserLeave).filter(
        UserLeave.user_id == payload.doctor_id,
        func.lower(UserLeave.status).in_(["pending", "approved"]),
        UserLeave.from_date <= slot.slot_date,
        UserLeave.to_date >= slot.slot_date
    ).all()
    if any((getattr(leave, "from_time", None) is None or getattr(leave, "to_time", None) is None)
           or (slot.end_time > leave.from_time and slot.start_time < leave.to_time)
           for leave in active_leave):
        raise HTTPException(status_code=409, detail="This doctor is on leave during the selected time. Please choose another slot.")
    status = db.query(AppointmentStatus).filter(func.lower(AppointmentStatus.status_name) == "confirmed").first()
    if not status:
        status = db.query(AppointmentStatus).filter(func.lower(AppointmentStatus.status_name) == "pending").first()
    if not status:
        raise HTTPException(status_code=500, detail="Appointment statuses are not configured. Add Confirmed or Pending status first.")
    # Claim the slot atomically to prevent two receptionists booking it simultaneously.
    claimed = db.query(TimeSlot).filter(TimeSlot.slot_id == slot.slot_id, TimeSlot.is_available.is_(True)).update({TimeSlot.is_available: False}, synchronize_session=False)
    if not claimed:
        db.rollback()
        raise HTTPException(status_code=409, detail="This time slot was just booked. Refresh available slots.")
    next_number = db.query(Appointment).count() + 1
    op_number = f"OP-{next_number:03d}"
    while db.query(Appointment).filter(Appointment.op_number == op_number).first():
        next_number += 1
        op_number = f"OP-{next_number:03d}"
    appointment = Appointment(patient_id=payload.patient_id, doctor_id=payload.doctor_id, slot_id=payload.slot_id, status_id=status.status_id, booked_by_user_id=receptionist.user_id, op_number=op_number)
    db.add(appointment)
    try:
        db.commit()
        db.refresh(appointment)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Unable to complete booking. The slot or OP number may already be in use.")
    patient_user = db.query(User).filter(User.user_id == patient.user_id).first()
    return {"message": "Appointment booked successfully.", "appointment_id": appointment.appointment_id, "op_number": appointment.op_number, "patient_id": patient.patient_id, "patient_name": patient_user.name if patient_user else "Patient", "doctor_id": doctor.user_id, "doctor_name": doctor.name, "appointment_date": slot.slot_date.isoformat(), "start_time": slot.start_time.strftime("%H:%M"), "end_time": slot.end_time.strftime("%H:%M"), "status": status.status_name}


# =====================================================
# RECEPTIONIST APPOINTMENT MANAGEMENT
# =====================================================

class ReceptionAppointmentCancel(BaseModel):
    cancellation_reason: str = Field(min_length=3, max_length=500)

@router.get("/reception/appointments")
def list_reception_appointments(
    search: str = Query(default="", max_length=120),
    status: str = Query(default="", max_length=30),
    appointment_date: date | None = Query(default=None),
    doctor_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    query = (db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .filter(Appointment.booked_by_user_id == receptionist.user_id))
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter((User.name.ilike(term)) | (Appointment.op_number.ilike(term)) | (cast(Appointment.appointment_id, String).ilike(term)) | (cast(Patient.patient_id, String).ilike(term)))
    if status.strip():
        query = query.filter(func.lower(AppointmentStatus.status_name) == status.strip().lower())
    if appointment_date:
        query = query.filter(TimeSlot.slot_date == appointment_date)
    if doctor_id:
        query = query.filter(Appointment.doctor_id == doctor_id)
    rows = query.order_by(TimeSlot.slot_date.desc(), TimeSlot.start_time.desc()).limit(500).all()
    result = []
    for appointment, patient, patient_user, slot, appt_status in rows:
        doctor = db.query(User).filter(User.user_id == appointment.doctor_id).first()
        result.append({
            "appointment_id": appointment.appointment_id, "patient_id": patient.patient_id,
            "patient_name": patient_user.name, "patient_phone": patient_user.phone,
            "doctor_id": appointment.doctor_id, "doctor_name": doctor.name if doctor else "Unknown",
            "op_number": appointment.op_number, "appointment_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"), "end_time": slot.end_time.strftime("%H:%M"),
            "status": appt_status.status_name, "slot_id": slot.slot_id
        })
    return result

@router.post("/reception/appointments/{appointment_id}/cancel")
def cancel_reception_appointment(
    appointment_id: int, payload: ReceptionAppointmentCancel,
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    appointment = db.query(Appointment).filter(
        Appointment.appointment_id == appointment_id,
        Appointment.booked_by_user_id == receptionist.user_id
    ).with_for_update().first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found in your bookings.")
    current_status = db.query(AppointmentStatus).filter(AppointmentStatus.status_id == appointment.status_id).first()
    if not current_status or current_status.status_name.lower() in {"cancelled", "canceled", "completed"}:
        raise HTTPException(status_code=409, detail="This appointment cannot be cancelled.")
    slot = db.query(TimeSlot).filter(TimeSlot.slot_id == appointment.slot_id).with_for_update().first()
    if not slot:
        raise HTTPException(status_code=404, detail="Appointment time slot not found.")
    appointment_at = datetime.combine(slot.slot_date, slot.start_time)
    if appointment_at - datetime.now() < timedelta(hours=1):
        raise HTTPException(status_code=409, detail="Appointments can only be cancelled at least 1 hour before the scheduled time.")
    cancelled_status = db.query(AppointmentStatus).filter(func.lower(AppointmentStatus.status_name).in_(["cancelled", "canceled"])).first()
    if not cancelled_status:
        raise HTTPException(status_code=500, detail="Cancelled appointment status is not configured.")
    db.add(Cancellation(appointment_id=appointment.appointment_id, cancelled_by_user_id=receptionist.user_id, cancellation_reason=payload.cancellation_reason.strip()))
    appointment.status_id = cancelled_status.status_id
    slot.is_available = True
    db.commit()
    return {"message": "Appointment cancelled and time slot released.", "appointment_id": appointment.appointment_id}


# =====================================================
# RECEPTIONIST PATIENT CHECK-IN
# =====================================================

@router.get("/reception/checkins")
def list_reception_checkins(
    search: str = Query(default="", max_length=120),
    appointment_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    receptionist_user: User = Depends(require_role("Receptionist"))
):
    receptionist = db.query(Receptionist).filter(Receptionist.user_id == receptionist_user.user_id).first()
    if not receptionist:
        raise HTTPException(status_code=404, detail="Receptionist profile was not found.")
    target_date = appointment_date or date.today()
    query = (db.query(Appointment, Patient, User, TimeSlot, AppointmentStatus, CheckIn)
        .join(Patient, Appointment.patient_id == Patient.patient_id)
        .join(User, Patient.user_id == User.user_id)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .outerjoin(CheckIn, CheckIn.appointment_id == Appointment.appointment_id)
        .filter(TimeSlot.slot_date == target_date)
        .filter(func.lower(AppointmentStatus.status_name).notin_(["cancelled", "canceled"])))
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter((User.name.ilike(term)) | (Appointment.op_number.ilike(term)) | (cast(Appointment.appointment_id, String).ilike(term)) | (cast(Patient.patient_id, String).ilike(term)))
    rows = query.order_by(TimeSlot.start_time.asc()).limit(500).all()
    result = []
    for appointment, patient, patient_user, slot, status, checkin in rows:
        doctor = db.query(User).filter(User.user_id == appointment.doctor_id).first()
        result.append({
            "appointment_id": appointment.appointment_id, "patient_id": patient.patient_id,
            "patient_name": patient_user.name, "patient_phone": patient_user.phone,
            "doctor_name": doctor.name if doctor else "Unknown", "op_number": appointment.op_number,
            "appointment_date": slot.slot_date.isoformat(), "start_time": slot.start_time.strftime("%H:%M"),
            "end_time": slot.end_time.strftime("%H:%M"), "appointment_status": status.status_name,
            "checkin_id": checkin.checkin_id if checkin else None,
            "checkin_time": checkin.checkin_time.isoformat() if checkin and checkin.checkin_time else None,
            "checked_in": checkin is not None
        })
    return result


@router.post("/reception/checkins/{appointment_id}", status_code=201)
def create_reception_checkin(
    appointment_id: int,
    db: Session = Depends(get_db),
    receptionist_user: User = Depends(require_role("Receptionist"))
):
    receptionist = db.query(Receptionist).filter(Receptionist.user_id == receptionist_user.user_id).first()
    if not receptionist:
        raise HTTPException(status_code=404, detail="Receptionist profile was not found.")
    row = (db.query(Appointment, TimeSlot, AppointmentStatus)
        .join(TimeSlot, Appointment.slot_id == TimeSlot.slot_id)
        .join(AppointmentStatus, Appointment.status_id == AppointmentStatus.status_id)
        .filter(Appointment.appointment_id == appointment_id).with_for_update().first())
    if not row:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    appointment, slot, status = row
    if slot.slot_date != date.today():
        raise HTTPException(status_code=400, detail="Check-in is available only on the appointment date.")
    if str(status.status_name).lower() in ("cancelled", "canceled", "completed"):
        raise HTTPException(status_code=409, detail="This appointment cannot be checked in.")
    existing = db.query(CheckIn).filter(CheckIn.appointment_id == appointment_id).first()
    if existing:
        raise HTTPException(status_code=409, detail="This patient has already been checked in.")
    checkin = CheckIn(appointment_id=appointment_id, receptionist_id=receptionist.receptionist_id)
    db.add(checkin)
    try:
        db.commit()
        db.refresh(checkin)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This appointment has already been checked in.")
    return {"message": "Patient checked in successfully.", "checkin_id": checkin.checkin_id, "appointment_id": appointment_id, "checkin_time": checkin.checkin_time.isoformat() if checkin.checkin_time else None}


# =====================================================
# DOCTOR DATE-SPECIFIC AVAILABILITY + EMERGENCY LEAVE
# =====================================================
from datetime import time, timedelta

class DoctorDateAvailabilityCreate(BaseModel):
    slot_date: date
    start_time: time
    end_time: time
    slot_duration: int = Field(ge=5, le=240)

class DoctorEmergencyLeaveCreate(BaseModel):
    from_date: date
    to_date: date
    from_time: time | None = None
    to_time: time | None = None
    reason: str = Field(min_length=5, max_length=1000)

    @field_validator("reason")
    @classmethod
    def clean_emergency_reason(cls, value):
        value = value.strip()
        if len(value) < 5:
            raise ValueError("Emergency reason must contain at least 5 characters.")
        return value

@router.post("/my-availability", status_code=201)
def publish_my_date_availability(
    payload: DoctorDateAvailabilityCreate,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Doctor publishes a date-specific schedule; slots are bookable immediately."""
    if payload.slot_date < date.today():
        raise HTTPException(status_code=400, detail="Availability date cannot be in the past.")
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=400, detail="End time must be later than start time.")
    total_minutes = (datetime.combine(payload.slot_date, payload.end_time) - datetime.combine(payload.slot_date, payload.start_time)).seconds // 60
    if total_minutes < payload.slot_duration or total_minutes % payload.slot_duration:
        raise HTTPException(status_code=400, detail="The working time must divide evenly into the selected slot duration.")
    active_leaves = db.query(UserLeave).filter(
        UserLeave.user_id == doctor.user_id,
        func.lower(UserLeave.status).in_(["approved", "pending"]),
        UserLeave.from_date <= payload.slot_date,
        UserLeave.to_date >= payload.slot_date
    ).all()
    for leave in active_leaves:
        leave_from = getattr(leave, "from_time", None)
        leave_to = getattr(leave, "to_time", None)
        if leave_from is None or leave_to is None or (payload.start_time < leave_to and payload.end_time > leave_from):
            raise HTTPException(status_code=409, detail="You cannot publish availability during an existing leave period.")
    day_name = payload.slot_date.strftime("%A")
    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == doctor.user_id,
        func.lower(DoctorSchedule.working_day) == day_name.lower(),
        DoctorSchedule.start_time == payload.start_time,
        DoctorSchedule.end_time == payload.end_time,
        DoctorSchedule.slot_duration == payload.slot_duration
    ).first()
    if not schedule:
        schedule = DoctorSchedule(doctor_id=doctor.user_id, working_day=day_name,
                                  start_time=payload.start_time, end_time=payload.end_time,
                                  slot_duration=payload.slot_duration)
        db.add(schedule)
        db.flush()
    created = 0
    current = datetime.combine(payload.slot_date, payload.start_time)
    end_dt = datetime.combine(payload.slot_date, payload.end_time)
    while current + timedelta(minutes=payload.slot_duration) <= end_dt:
        slot_start = current.time()
        exists = db.query(TimeSlot).filter(
            TimeSlot.schedule_id == schedule.schedule_id,
            TimeSlot.slot_date == payload.slot_date,
            TimeSlot.start_time == slot_start
        ).first()
        if not exists:
            db.add(TimeSlot(schedule_id=schedule.schedule_id, slot_date=payload.slot_date,
                            start_time=slot_start,
                            end_time=(current + timedelta(minutes=payload.slot_duration)).time(),
                            is_available=True))
            created += 1
        current += timedelta(minutes=payload.slot_duration)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Some slots already exist. Refresh and check your availability.")
    return {"message": "Your availability is published and open for booking.", "slot_date": payload.slot_date.isoformat(), "created_slots": created}

@router.get("/my-date-slots")
def list_my_date_slots(
    slot_date: date = Query(),
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    schedules = db.query(DoctorSchedule).filter(DoctorSchedule.doctor_id == doctor.user_id).all()
    schedule_ids = [row.schedule_id for row in schedules]
    if not schedule_ids:
        return []
    rows = db.query(TimeSlot).filter(TimeSlot.schedule_id.in_(schedule_ids), TimeSlot.slot_date == slot_date).order_by(TimeSlot.start_time).all()
    return [{"slot_id": row.slot_id, "start_time": row.start_time.strftime("%H:%M"), "end_time": row.end_time.strftime("%H:%M"), "is_available": bool(row.is_available)} for row in rows]

@router.post("/my-emergency-leave", status_code=201)
def submit_my_emergency_leave(
    payload: DoctorEmergencyLeaveCreate,
    db: Session = Depends(get_db),
    doctor: User = Depends(require_role("Doctor"))
):
    """Automatically handles affected appointments without overwriting booked slots."""
    if payload.to_date < payload.from_date or payload.from_date < date.today():
        raise HTTPException(status_code=400, detail="Choose a valid leave date range starting today or later.")
    if (payload.from_time is None) != (payload.to_time is None):
        raise HTTPException(status_code=400, detail="Provide both start and end times, or leave both empty for full-day leave.")
    if payload.from_time is not None and payload.to_time <= payload.from_time:
        raise HTTPException(status_code=400, detail="Leave end time must be later than start time.")
    leave = UserLeave(user_id=doctor.user_id, from_date=payload.from_date, to_date=payload.to_date,
                      from_time=payload.from_time, to_time=payload.to_time,
                      reason=payload.reason, status="Approved")
    db.add(leave)
    db.flush()
    affected_slots = db.query(TimeSlot).join(DoctorSchedule, TimeSlot.schedule_id == DoctorSchedule.schedule_id).filter(
        DoctorSchedule.doctor_id == doctor.user_id,
        TimeSlot.slot_date >= payload.from_date,
        TimeSlot.slot_date <= payload.to_date
    ).with_for_update().all()
    if payload.from_time is not None:
        affected_slots = [slot for slot in affected_slots
                          if slot.end_time > payload.from_time and slot.start_time < payload.to_time]
    slot_by_id = {slot.slot_id: slot for slot in affected_slots}
    appointments = db.query(Appointment).filter(Appointment.doctor_id == doctor.user_id,
        Appointment.slot_id.in_(list(slot_by_id))).with_for_update().all() if slot_by_id else []
    cancelled_status = db.query(AppointmentStatus).filter(func.lower(AppointmentStatus.status_name).in_(["cancelled", "canceled"])).first()
    if appointments and not cancelled_status:
        db.rollback()
        raise HTTPException(status_code=500, detail="Cancelled appointment status is not configured in appointment_statuses.")
    reassigned = []
    cancelled = []
    department_id = doctor.department_id
    for appointment in appointments:
        original_slot = slot_by_id.get(appointment.slot_id)
        if not original_slot:
            continue
        replacement = None
        if department_id:
            doctor_role = find_role(db, "Doctor")
            candidates = db.query(User).filter(User.role_id == (doctor_role.role_id if doctor_role else -1),
                User.is_active.is_(True), User.department_id == department_id, User.user_id != doctor.user_id).all()
            for candidate in candidates:
                candidate_schedules = db.query(DoctorSchedule).filter(DoctorSchedule.doctor_id == candidate.user_id).all()
                candidate_schedule_ids = [item.schedule_id for item in candidate_schedules]
                if not candidate_schedule_ids:
                    continue
                replacement = db.query(TimeSlot).filter(
                    TimeSlot.schedule_id.in_(candidate_schedule_ids),
                    TimeSlot.slot_date == original_slot.slot_date,
                    TimeSlot.start_time == original_slot.start_time,
                    TimeSlot.end_time == original_slot.end_time,
                    TimeSlot.is_available.is_(True)
                ).with_for_update().first()
                if replacement:
                    break
        if replacement:
            replacement.is_available = False
            original_slot.is_available = True
            appointment.doctor_id = replacement.schedule_id and db.query(DoctorSchedule).filter(DoctorSchedule.schedule_id == replacement.schedule_id).first().doctor_id
            appointment.slot_id = replacement.slot_id
            reassigned.append({"appointment_id": appointment.appointment_id, "replacement_doctor_id": appointment.doctor_id,
                               "slot_date": original_slot.slot_date.isoformat(), "start_time": original_slot.start_time.strftime("%H:%M")})
        else:
            appointment.status_id = cancelled_status.status_id
            original_slot.is_available = True
            db.add(Cancellation(appointment_id=appointment.appointment_id, cancelled_by_user_id=doctor.user_id,
                                cancellation_reason=f"Doctor emergency leave: {payload.reason}. No same-department doctor was available at the same time."))
            cancelled.append({"appointment_id": appointment.appointment_id, "op_number": appointment.op_number,
                              "slot_date": original_slot.slot_date.isoformat(), "start_time": original_slot.start_time.strftime("%H:%M"),
                              "patient_message": "Sorry! Your appointment has been cancelled because your doctor is on emergency leave and no other doctor in the same department is available at your scheduled time. Please book another available time or choose a different date. We apologize for the inconvenience."})
    # Close any remaining unbooked slots for the doctor during leave.
    for slot in affected_slots:
        # Slots inside the leave window stay closed, including slots from cancelled or reassigned appointments.
        slot.is_available = False
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Emergency leave could not be processed safely. Refresh and contact administration.")
    return {"message": "Emergency leave recorded and appointments processed.", "leave_id": leave.leave_id,
            "reassigned": reassigned, "cancelled": cancelled,
            "reassigned_count": len(reassigned), "cancelled_count": len(cancelled)}

@router.get("/reception/my-profile")
def get_receptionist_read_only_profile(
    db: Session = Depends(get_db),
    receptionist: User = Depends(require_role("Receptionist"))
):
    profile = db.query(Receptionist).filter(Receptionist.user_id == receptionist.user_id).first()
    department = db.query(Department).filter(Department.department_id == receptionist.department_id).first() if receptionist.department_id else None
    return {"user_id": receptionist.user_id, "name": receptionist.name, "email": receptionist.email,
            "phone": receptionist.phone, "role": "Receptionist",
            "department_name": department.department_name if department else None,
            "employee_code": profile.employee_code if profile else None,
            "joining_date": profile.joining_date.isoformat() if profile and profile.joining_date else None}
