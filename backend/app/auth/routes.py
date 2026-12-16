
import secrets
from datetime import datetime, timezone
from hmac import compare_digest

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..database import get_db, settings
from ..models import User, Role, Patient, AuthSession
from .schemas import RegisterRequest, LoginRequest
from .security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    hash_refresh_token,
    get_refresh_token_expiry,
)
from .dependencies import get_current_user


router = APIRouter(prefix="/auth", tags=["Authentication"])

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
CSRF_COOKIE = "csrf_token"
CSRF_HEADER = "X-CSRF-Token"

ACCESS_COOKIE_PATH = "/"
REFRESH_COOKIE_PATH = "/auth"


class PatientProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    gender: str | None = Field(default=None, max_length=30)


# =====================================================
# COOKIE HELPERS
# =====================================================

def set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    csrf_token: str,
):
    access_max_age = settings.access_token_expire_minutes * 60
    refresh_max_age = settings.refresh_token_expire_days * 24 * 60 * 60

    response.set_cookie(
        key=ACCESS_COOKIE,
        value=access_token,
        max_age=access_max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=ACCESS_COOKIE_PATH,
    )

    response.set_cookie(
        key=REFRESH_COOKIE,
        value=refresh_token,
        max_age=refresh_max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
    )

    # This cookie is intentionally readable by React.
    # Its matching request header protects state-changing requests.
    response.set_cookie(
        key=CSRF_COOKIE,
        value=csrf_token,
        max_age=refresh_max_age,
        httponly=False,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


def clear_auth_cookies(response: Response):
    response.delete_cookie(
        key=ACCESS_COOKIE,
        path=ACCESS_COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )

    response.delete_cookie(
        key=REFRESH_COOKIE,
        path=REFRESH_COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )

    response.delete_cookie(
        key=CSRF_COOKIE,
        path="/",
        secure=settings.cookie_secure,
        httponly=False,
        samesite="lax",
    )


def verify_csrf(request: Request):
    cookie_token = request.cookies.get(CSRF_COOKIE)
    header_token = request.headers.get(CSRF_HEADER)

    if (
        not cookie_token
        or not header_token
        or not compare_digest(cookie_token, header_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF validation failed. Please retry the request.",
        )


def get_user_response(user: User, role: Role):
    return {
        "user_id": user.user_id,
        "name": user.name,
        "email": user.email,
        "role": role.role_name,
    }


# =====================================================
# PATIENT REGISTRATION
# =====================================================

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


# =====================================================
# USER LOGIN
# =====================================================

@router.post("/login")
def login(
    data: LoginRequest,
    request: Request,
    response: Response,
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
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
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

    raw_refresh_token = create_refresh_token()
    csrf_token = secrets.token_urlsafe(32)

    session = AuthSession(
        user_id=user.user_id,
        refresh_token_hash=hash_refresh_token(raw_refresh_token),
        expires_at=get_refresh_token_expiry(),
        user_agent=request.headers.get("user-agent", "")[:500],
        ip_address=request.client.host if request.client else None,
    )

    try:
        db.add(session)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create login session."
        )

    access_token = create_access_token(
        user_id=user.user_id,
        role=role.role_name,
    )

    set_auth_cookies(
        response,
        access_token,
        raw_refresh_token,
        csrf_token,
    )

    return {
        "message": "Login successful.",
        **get_user_response(user, role),
    }


# =====================================================
# REFRESH ACCESS AND REFRESH COOKIES
# =====================================================

@router.post("/refresh")
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    verify_csrf(request)

    raw_refresh_token = request.cookies.get(REFRESH_COOKIE)

    if not raw_refresh_token:
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session not found. Please log in again."
        )

    token_hash = hash_refresh_token(raw_refresh_token)

    session = (
        db.query(AuthSession)
        .filter(AuthSession.refresh_token_hash == token_hash)
        .with_for_update()
        .first()
    )

    now = datetime.now(timezone.utc)

    if not session or session.revoked_at is not None:
        db.rollback()
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session is invalid or revoked. Please log in again."
        )

    expires_at = session.expires_at

    # Handle databases that return naive datetimes.
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        session.revoked_at = now
        db.commit()
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session expired. Please log in again."
        )

    user = db.query(User).filter(
        User.user_id == session.user_id,
        User.is_active.is_(True)
    ).first()

    if not user:
        session.revoked_at = now
        db.commit()
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable."
        )

    role = db.query(Role).filter(
        Role.role_id == user.role_id
    ).first()

    if not role:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="User role is not configured."
        )

    # Rotate refresh token and renew inactivity expiry.
    new_refresh_token = create_refresh_token()
    new_csrf_token = secrets.token_urlsafe(32)

    session.refresh_token_hash = hash_refresh_token(new_refresh_token)
    session.expires_at = get_refresh_token_expiry()

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to renew the login session."
        )

    new_access_token = create_access_token(
        user_id=user.user_id,
        role=role.role_name,
    )

    set_auth_cookies(
        response,
        new_access_token,
        new_refresh_token,
        new_csrf_token,
    )

    return {
        "message": "Session refreshed successfully.",
        **get_user_response(user, role),
    }


# =====================================================
# CURRENT USER
# =====================================================

@router.get("/me")
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = db.query(Role).filter(
        Role.role_id == current_user.role_id
    ).first()

    if not role:
        raise HTTPException(
            status_code=500,
            detail="User role is not configured."
        )

    return get_user_response(current_user, role)


# =====================================================
# LOGOUT AND REVOKE CURRENT SESSION
# =====================================================

@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    verify_csrf(request)

    raw_refresh_token = request.cookies.get(REFRESH_COOKIE)

    if raw_refresh_token:
        token_hash = hash_refresh_token(raw_refresh_token)

        session = db.query(AuthSession).filter(
            AuthSession.refresh_token_hash == token_hash,
            AuthSession.revoked_at.is_(None)
        ).first()

        if session:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()

    clear_auth_cookies(response)

    return {"message": "Logged out successfully."}


# =====================================================
# LOGGED-IN USER PROFILE
# =====================================================

@router.get("/my-profile")
def my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = db.query(Role).filter(
        Role.role_id == current_user.role_id
    ).first()

    response_data = {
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

        response_data.update({
            "patient_id": patient.patient_id,
            "date_of_birth": (
                patient.date_of_birth.isoformat()
                if patient.date_of_birth else None
            ),
            "gender": patient.gender,
            "blood_group": patient.blood_group,
            "address": patient.address,
            "is_active": current_user.is_active
        })

    return response_data


# =====================================================
# UPDATE LOGGED-IN PATIENT PROFILE
# =====================================================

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
    current_user.phone = (
        data.phone.strip()
        if data.phone and data.phone.strip()
        else None
    )

    patient.address = (
        data.address.strip()
        if data.address and data.address.strip()
        else None
    )

    patient.gender = (
        data.gender.strip()
        if data.gender and data.gender.strip()
        else None
    )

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
        "date_of_birth": (
            patient.date_of_birth.isoformat()
            if patient.date_of_birth else None
        ),
        "blood_group": patient.blood_group,
        "is_active": current_user.is_active,
        "role": role.role_name
    }
