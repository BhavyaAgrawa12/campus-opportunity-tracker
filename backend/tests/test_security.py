from app.core.security import create_access_token, decode_token, hash_password, verify_password


def test_hash_and_verify_password():
    hashed = hash_password("secure-test-secret123")
    assert hashed != "secure-test-secret123"
    assert verify_password("secure-test-secret123", hashed)
    assert not verify_password("wrong-password", hashed)


def test_access_token_roundtrip():
    token = create_access_token("user-123")
    assert decode_token(token) == "user-123"


def test_decode_invalid_token():
    assert decode_token("not-a-valid-token") is None