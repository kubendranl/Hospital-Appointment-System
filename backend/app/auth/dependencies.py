
import secrets

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User, Role
from .security import decode_access_token


ACCESS_COOKIE_NAME = "access_token"
CSRF_COOKIE_NAME = "csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"

ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
}

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def verify_request_csrf(request: Request):
    origin = request.headers.get("origin")

    if origin and origin not in ALLOWED_ORIGINS:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid request origin."
        )

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)

    if (
        not cookie_token
        or not header_token
        or not secrets.compare_digest(cookie_token, header_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF validation failed."
        )


def get_current_user(
    request: Request,
    db: Session = Depends(get_db)
) -> User:

    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required or access token expired."
    )

    token = request.cookies.get(ACCESS_COOKIE_NAME)

    if not token:
        raise credentials_error

    try:
        payload = decode_access_token(token)
        user_id = int(payload.get("sub"))
    except Exception:
        raise credentials_error

    user = db.query(User).filter(
        User.user_id == user_id,
        User.is_active.is_(True)
    ).first()

    if not user:
        raise credentials_error

    # Protect authenticated state-changing requests.
    if request.method.upper() in UNSAFE_METHODS:
        verify_request_csrf(request)

    return user


def require_role(required_role: str):

    def role_checker(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
    ):
        role = db.query(Role).filter(
            Role.role_id == current_user.role_id
        ).first()

        if not role or role.role_name.lower() != required_role.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource."
            )

        return current_user

    return role_checker
