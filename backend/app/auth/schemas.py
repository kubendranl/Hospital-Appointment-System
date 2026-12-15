
import re
from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        if value is None or value == "":
            return value

        if not value.isdigit():
            raise ValueError("Phone number must contain digits only.")

        if len(value) != 10:
            raise ValueError("Phone number must contain exactly 10 digits.")

        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: int
    name: str
    email: EmailStr
    role: str


class UserResponse(BaseModel):
    user_id: int
    name: str
    email: EmailStr
    role: str
