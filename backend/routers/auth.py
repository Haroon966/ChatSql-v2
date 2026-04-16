import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from jose import jwt
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from config import get_settings
from db.connection import get_db_session
from db.models import User
from middleware.auth import get_current_user
from middleware.rate_limit import rate_limit_login
from services.auth_service import verify_password

router = APIRouter()
settings = get_settings()


class LoginRequest(BaseModel):
    """Plain `str` for email — Pydantic's EmailStr rejects `.local` (dev default: admin@chatsql.local)."""

    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        s = v.strip()
        if "@" not in s:
            raise ValueError("invalid email")
        return s


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    name: str
    role: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


def _create_access_token(user_id: uuid.UUID) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    to_encode = {"sub": str(user_id), "exp": expire}
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


@router.post("/login", response_model=LoginResponse)
async def login(
    body: LoginRequest,
    _: None = Depends(rate_limit_login(max_calls=5, window_seconds=60)),
):
    async with get_db_session() as session:
        result = await session.execute(select(User).where(User.email == body.email))
        user = result.scalar_one_or_none()

        if user is None or not verify_password(body.password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": "Invalid email or password", "code": "INVALID_CREDENTIALS"},
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"error": "Account disabled", "code": "FORBIDDEN"},
            )

        user_id = user.id
        user_email = user.email
        user_name = user.name
        user_role = user.role.value

    token = _create_access_token(user_id)
    return LoginResponse(
        access_token=token,
        user=UserOut(id=user_id, email=user_email, name=user_name, role=user_role),
    )


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)):
    return UserOut(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        role=current_user.role.value,
    )
