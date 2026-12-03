from test_saved_applications import _headers, _register

PATH = "/api/applications/manual"
ENTRY = {"title": "Private referral", "organization": "Example",
         "category": "job", "status": "applied", "notes": "Private interview notes"}


def test_manual_application_stays_in_owner_tracker(client):
    owner = _headers(_register(client))
    other = _headers(_register(client))
    created = client.post(PATH, json=ENTRY, headers=owner)
    assert created.status_code == 201, created.text
    entry = created.json()
    detail = f"{PATH}/{entry['id']}"
    assert client.get(PATH, headers=owner).json() == [entry]
    assert client.get(PATH, headers=other).json() == []
    assert client.get("/api/opportunities").json()["total"] == 0
    assert client.patch(detail, headers=other, json={"notes": "changed"}).status_code == 404
    assert client.delete(detail, headers=other).status_code == 404
    updated = client.patch(detail, headers=owner, json={"status": "interview", "notes": None})
    assert updated.status_code == 200
    assert updated.json()["status"] == "interview"
    assert updated.json()["notes"] is None
    assert client.delete(detail, headers=owner).status_code == 204
    assert client.get(PATH, headers=owner).json() == []


def test_manual_entry_requires_authentication_and_valid_fields(client):
    assert client.get(PATH).status_code == 401
    assert client.post(PATH, json=ENTRY).status_code == 401
    owner = _headers(_register(client))
    for change in ({"title": "   "}, {"status": "unknown"}, {"user_id": "override"}):
        assert client.post(PATH, headers=owner, json={**ENTRY, **change}).status_code == 422
