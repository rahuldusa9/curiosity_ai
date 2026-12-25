"""Password hashing and HMAC session signing compatible with lib/server/session.ts.

Existing TypeScript accounts use `${salt_hex}:${scrypt_dk_hex}` with Node's
crypto.scryptSync defaults (N=16384, r=8, p=1, dklen=64), so migrated users
can sign in transparently with their existing password hashes.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from typing import Final

SESSION_COOKIE_NAME: Final[str] = "curiosity_sid"
SESSION_HEADER_NAME: Final[str] = "x-curiosity-session"
SESSION_AUTH_HEADER_NAME: Final[str] = "x-curiosity-session-auth"
SESSION_MAX_AGE_SECONDS: Final[int] = 60 * 60 * 24 * 30

# Node crypto.scryptSync(password, salt, 64) parameters
_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 64


def new_anonymous_user_id() -> str:
    return f"usr_{secrets.token_hex(12)}"


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def sign_user_id(user_id: str, secret: str) -> str:
    sig = hmac.new(secret.encode("utf-8"), user_id.encode("utf-8"), hashlib.sha256).digest()
    return f"{user_id}.{_b64url(sig)}"


def verify_signed_token(token: str, secret: str) -> str | None:
    clean = (token or "").strip()
    dot_idx = clean.rfind(".")
    if dot_idx <= 0:
        return None
    user_id = clean[:dot_idx]
    sig = clean[dot_idx + 1 :]
    if not user_id.startswith("usr_") or not sig:
        return None
    expected_token = sign_user_id(user_id, secret)
    expected_sig = expected_token[len(user_id) + 1 :]
    if not hmac.compare_digest(sig.encode("utf-8"), expected_sig.encode("utf-8")):
        return None
    return user_id


def hash_password(password: str) -> str:
    salt_hex = secrets.token_hex(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_hex.encode("utf-8"),
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    )
    return f"{salt_hex}:{derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 4:
            return False
        try:
            iterations = int(parts[1])
            salt_str = parts[2]
            expected = bytes.fromhex(parts[3])
        except ValueError:
            return False
        if iterations < 10_000 or not salt_str or not expected:
            return False
        derived = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt_str.encode("utf-8"),
            iterations,
            dklen=len(expected),
        )
        return hmac.compare_digest(derived, expected)

    if ":" not in stored_hash:
        return False
    parts = stored_hash.split(":", 1)
    if len(parts) != 2:
        return False
    salt_hex, expected_hex = parts
    if not salt_hex or not expected_hex:
        return False
    try:
        expected = bytes.fromhex(expected_hex)
    except ValueError:
        return False
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_hex.encode("utf-8"),
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=len(expected),
    )
    return hmac.compare_digest(derived, expected)


def token_sha256(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def build_session_cookie_header(token: str, *, max_age: int, secure: bool) -> str:
    parts = [
        f"{SESSION_COOKIE_NAME}={token}",
        "Path=/",
        "HttpOnly",
        f"Max-Age={max_age}",
    ]
    if secure:
        parts.extend(["Secure", "SameSite=None", "Partitioned"])
    else:
        parts.append("SameSite=Lax")
    return "; ".join(parts)
