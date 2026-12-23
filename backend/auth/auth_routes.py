import os
from datetime import datetime
from urllib.parse import urlencode

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import RedirectResponse
import httpx
from pydantic import BaseModel

from . import auth_utils, oauth_store, user_db
from utils.limiter import limiter, RATE_AUTH

router = APIRouter(prefix="/auth", tags=["Authentication"])


# ── Request / Response Models ─────────────────────────────────────────────────


class RegisterRequest(BaseModel):
    email: str
    name: str
    password: str
    device_fingerprint: str
    phone: str | None = None
    updates_enabled: bool | None = True


class LoginRequest(BaseModel):
    email: str
    password: str
    device_fingerprint: str


class GoogleAuthRequest(BaseModel):
    google_id_token: str = ""  # JWT token from Google Identity Services
    google_access_token: str = ""  # OAuth2 popup token fallback when One Tap suppressed
    name: str = ""
    email: str = ""
    google_id: str = ""
    device_fingerprint: str = ""


class UserResponse(BaseModel):
    id: int
    email: str
    name: str
    phone: str | None = None
    updates_enabled: bool | None = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: dict


# ── Helper ────────────────────────────────────────────────────────────────────


def _check_account_lock(user: dict, email: str):
    """Raise 423 if account is locked, cleanup if lock expired."""
    if user.get("locked_until"):
        locked_until = datetime.fromisoformat(user["locked_until"])
        if datetime.utcnow() < locked_until:
            remaining_mins = (
                int((locked_until - datetime.utcnow()).total_seconds() / 60) + 1
            )
            raise HTTPException(
                status_code=423,
                detail=f"🔒 Account temporarily locked after too many failed attempts. "
                f"Try again in {remaining_mins} minute(s).",
            )
        else:
            user_db.reset_failed_attempts(email)  # lock expired — reset


def _build_token_response(user: dict, device_fingerprint: str) -> dict:
    token = auth_utils.create_access_token(
        {
            "sub": user["email"],
            "device": device_fingerprint,
            "name": user["name"],
        }
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "email": user["email"],
            "name": user["name"],
            "phone": user.get("phone"),
            "updates_enabled": bool(user.get("updates_enabled", 1)),
        },
    }


# ── Routes ────────────────────────────────────────────────────────────────────


@router.post(
    "/register", response_model=TokenResponse, summary="Register a new account"
)
@limiter.limit(RATE_AUTH)
async def register(request: Request, req: RegisterRequest):
    # 1. Validate password strength
    is_strong, msg = auth_utils.validate_password_strength(req.password)
    if not is_strong:
        raise HTTPException(status_code=422, detail=f"Weak password: {msg}")

    # 2. Check duplicate email
    existing = user_db.get_user_by_email(req.email)
    if existing:
        # Check if the account is already bound to this same device → allow re-login
        if existing["device_fingerprint"] == req.device_fingerprint:
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists. Please log in instead.",
            )
        raise HTTPException(
            status_code=409, detail="An account with this email already exists."
        )

    # 3. Hash password and store user
    hashed = auth_utils.hash_password(req.password)
    user = user_db.create_user(
        email=req.email,
        name=req.name,
        hashed_password=hashed,
        device_fingerprint=req.device_fingerprint,
        phone=req.phone,
        updates_enabled=1 if req.updates_enabled else 0,
    )

    if not user:
        raise HTTPException(
            status_code=500, detail="Failed to create account. Please try again."
        )

    return _build_token_response(user, req.device_fingerprint)


class UpdateSettingsRequest(BaseModel):
    phone: str | None = None
    updates_enabled: bool
    # Optional legacy field — ignored. Identity comes from the JWT.
    email: str | None = None


@router.post(
    "/update-settings",
    summary="Update user email, phone, and notification subscription",
)
async def update_settings(
    req: UpdateSettingsRequest,
    authorization: str = Header(None),
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated.")

    token = authorization.split(" ", 1)[1]
    payload = auth_utils.verify_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=401, detail="Invalid or expired token. Please log in again."
        )

    email = payload["sub"]
    existing = user_db.get_user_by_email(email)
    if not existing:
        raise HTTPException(status_code=404, detail="User not found.")

    conn = user_db.get_connection()
    c = conn.cursor()
    c.execute(
        "UPDATE users SET phone = ?, updates_enabled = ? WHERE email = ?",
        (req.phone, 1 if req.updates_enabled else 0, email),
    )
    conn.commit()
    conn.close()
    updated = user_db.get_user_by_email(email)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found.")
    return {
        "status": "success",
        "user": {
            "id": updated["id"],
            "email": updated["email"],
            "name": updated["name"],
            "phone": updated.get("phone"),
            "updates_enabled": bool(updated.get("updates_enabled", 1)),
        },
    }


@router.post(
    "/login", response_model=TokenResponse, summary="Login with email + password"
)
@limiter.limit(RATE_AUTH)
async def login(request: Request, req: LoginRequest):
    # 1. Lookup user
    user = user_db.get_user_by_email(req.email)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    # 2. Check account lock
    _check_account_lock(user, req.email)

    # 3. Verify password
    if not user.get("hashed_password") or not auth_utils.verify_password(
        req.password, user["hashed_password"]
    ):
        attempts = user_db.increment_failed_attempts(req.email)
        attempts_left = max(0, 5 - attempts)
        raise HTTPException(
            status_code=401,
            detail=f"Invalid email or password. {attempts_left} attempt(s) remaining before lockout.",
        )

    # 4. Single-device enforcement
    if user["device_fingerprint"] != req.device_fingerprint:
        raise HTTPException(
            status_code=403,
            detail="🔒 Security Alert: This account is registered on a different device. "
            "Access is only allowed from the original device for security. "
            "Contact support if you have changed your device.",
        )

    # 5. Success
    user_db.update_last_login(req.email)
    return _build_token_response(user, req.device_fingerprint)


@router.post(
    "/google", response_model=TokenResponse, summary="Login / Register with Google"
)
async def google_auth(req: GoogleAuthRequest):
    """
    Accepts the Google ID token from the Google Identity Services library.
    Verifies the token with Google, then uses verified sub/email only.
    """
    try:
        if req.google_access_token and not req.google_id_token:
            verified = await auth_utils.verify_google_access_token(
                req.google_access_token
            )
        else:
            verified = await auth_utils.verify_google_id_token(req.google_id_token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    email = verified["email"]
    google_id = verified["google_id"]
    name = verified["name"]

    # 1. Check by verified google_id first
    user = user_db.get_user_by_google_id(google_id)

    if user:
        user_db.update_device_fingerprint(user["email"], req.device_fingerprint)
        user_db.update_last_login(user["email"])
        user = user_db.get_user_by_email(user["email"])
        return _build_token_response(user, req.device_fingerprint)

    # 2. Check if email is already registered (password account) -> link Google ID
    existing_by_email = user_db.get_user_by_email(email)
    if existing_by_email:
        user_db.link_google_account(email, google_id, req.device_fingerprint)
        user = user_db.get_user_by_email(email)
        return _build_token_response(user, req.device_fingerprint)

    # 3. Create new Google user from verified claims
    user = user_db.create_user(
        email=email,
        name=name,
        hashed_password=None,
        device_fingerprint=req.device_fingerprint,
        google_id=google_id,
    )

    if not user:
        raise HTTPException(status_code=500, detail="Failed to create Google account.")

    return _build_token_response(user, req.device_fingerprint)


@router.get("/github/login", summary="Redirect to GitHub OAuth Login")
async def github_login():
    client_id = os.environ.get("GITHUB_CLIENT_ID")
    if not client_id:
        raise HTTPException(
            status_code=500, detail="GitHub OAuth is not configured on this server."
        )

    state = oauth_store.create_oauth_state()
    params = urlencode(
        {
            "client_id": client_id,
            "scope": "user:email",
            "state": state,
        }
    )
    return RedirectResponse(url=f"https://github.com/login/oauth/authorize?{params}")


@router.get("/github/callback", summary="Handle GitHub OAuth Callback")
async def github_callback(
    code: str,
    request: Request,
    state: str | None = None,
):
    client_id = os.environ.get("GITHUB_CLIENT_ID")
    client_secret = os.environ.get("GITHUB_CLIENT_SECRET")
    frontend_url = os.environ.get(
        "FRONTEND_URL", "https://prashant-singh-rawat.github.io/ML-Project-CV-Analysis"
    ).rstrip("/")

    if not client_id or not client_secret:
        raise HTTPException(status_code=500, detail="GitHub OAuth is not configured.")

    if not oauth_store.consume_oauth_state(state):
        raise HTTPException(
            status_code=400, detail="Invalid or expired OAuth state. Please try again."
        )

    async with httpx.AsyncClient(timeout=15.0) as client:
        # 1. Exchange code for access token
        token_res = await client.post(
            "https://github.com/login/oauth/access_token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
            },
            headers={"Accept": "application/json"},
        )
        token_data = token_res.json()
        access_token = token_data.get("access_token")

        if not access_token:
            raise HTTPException(
                status_code=400, detail="Failed to retrieve access token from GitHub."
            )

        # 2. Fetch user profile
        user_res = await client.get(
            "https://api.github.com/user",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        github_user = user_res.json()
        github_id = str(github_user.get("id"))
        name = github_user.get("name") or github_user.get("login") or "GitHub User"

        # 3. Fetch user email (since email might be private)
        email = github_user.get("email")
        if not email:
            email_res = await client.get(
                "https://api.github.com/user/emails",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            emails = email_res.json()
            primary_email = next((e for e in emails if e.get("primary")), None)
            if primary_email:
                email = primary_email.get("email")
            elif emails:
                email = emails[0].get("email")
            else:
                email = f"{github_user.get('login')}@github.com"

    # Check if user already exists by GitHub ID
    user = user_db.get_user_by_github_id(github_id)
    device_fingerprint = request.headers.get("User-Agent", "Unknown Device")

    if user:
        user_db.update_last_login(user["email"])
    else:
        # Check if email is already registered with password or Google
        existing_by_email = user_db.get_user_by_email(email)
        if existing_by_email:
            raise HTTPException(
                status_code=409,
                detail="This email is already registered with another account type. Please log in with your existing account.",
            )

        # Create new GitHub user
        user = user_db.create_user(
            email=email,
            name=name,
            hashed_password=None,
            device_fingerprint=device_fingerprint,
            github_id=github_id,
        )
        if not user:
            raise HTTPException(
                status_code=500, detail="Failed to create GitHub account."
            )

    session = _build_token_response(user, device_fingerprint)
    auth_code = oauth_store.create_auth_code(session)
    return RedirectResponse(url=f"{frontend_url}/?auth_code={auth_code}")


class GitHubExchangeRequest(BaseModel):
    auth_code: str


@router.post(
    "/github/exchange",
    response_model=TokenResponse,
    summary="Exchange one-time GitHub auth code for a JWT session",
)
async def github_exchange(req: GitHubExchangeRequest):
    session = oauth_store.consume_auth_code(req.auth_code)
    if not session:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired auth code. Please sign in again.",
        )
    return session


@router.get("/me", summary="Get current user info")
async def get_me(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated.")

    token = authorization.split(" ", 1)[1]
    payload = auth_utils.verify_token(token)

    if not payload:
        raise HTTPException(
            status_code=401, detail="Invalid or expired token. Please log in again."
        )

    user = user_db.get_user_by_email(payload["sub"])
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    return {"id": user["id"], "email": user["email"], "name": user["name"]}


@router.post("/logout", summary="Logout (client should discard JWT)")
async def logout():
    # JWT is stateless — client must delete token from localStorage
    return {"message": "Logged out successfully. Please clear your local session."}
