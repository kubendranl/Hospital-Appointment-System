import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..database import get_db, settings
from ..models import User, Role
from .security import hash_password

router = APIRouter(prefix="/setup", tags=["Initial Admin Setup"])


class AdminSetupRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


@router.post("/initial-admin")
def create_initial_admin(
    data: AdminSetupRequest,
    x_setup_key: str = Header(...),
    db: Session = Depends(get_db)
):
    setup_key = settings.initial_admin_setup_key

    if not setup_key or not secrets.compare_digest(x_setup_key, setup_key):
        raise HTTPException(
            status_code=403,
            detail="Invalid setup authorization."
        )

    admin_role = db.query(Role).filter(
        Role.role_name.ilike("admin")
    ).first()

    if not admin_role:
        raise HTTPException(status_code=500, detail="Admin role not found.")

    admin_exists = db.query(User).filter(
        User.role_id == admin_role.role_id
    ).first()

    if admin_exists:
        raise HTTPException(
            status_code=403,
            detail="An admin account already exists."
        )

    existing_email = db.query(User).filter(
        User.email == data.email
    ).first()

    if existing_email:
        raise HTTPException(status_code=409, detail="Email already registered.")

    admin = User(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        role_id=admin_role.role_id,
        is_active=True
    )

    try:
        db.add(admin)
        db.commit()
        db.refresh(admin)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not create admin.")

    return {
        "message": "Initial admin account created successfully.",
        "user_id": admin.user_id,
        "email": admin.email,
        "role": "Admin"
    }