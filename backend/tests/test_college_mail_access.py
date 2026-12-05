from urllib.parse import parse_qs, unquote, urlsplit

from test_saved_applications import _create_opp, _headers, _register


def test_college_nomination_requires_college_student(client):
    admin = _headers(_register(client, email="admin@poornima.edu.in", role="admin"))
    student = _headers(_register(client, email="student@poornima.edu.in"))
    outsider = _headers(_register(client, email="student@example.org"))
    listing = _create_opp(client, admin, title="Summer Internship", source="college_email")
    detail = f'/api/opportunities/{listing["id"]}'
    client.cookies.clear()

    for path in ("/api/opportunities", "/api/opportunities/metrics", detail, detail + "/college-mail"):
        assert client.get(path).status_code == 401

    for headers in (outsider, admin):
        assert client.get("/api/opportunities", headers=headers).json()["total"] == 0
        assert client.get(detail, headers=headers).status_code == 404
        assert client.get(detail + "/college-mail", headers=headers).status_code in (401, 403)

    assert client.get("/api/opportunities", headers=student).json()["total"] == 1
    assert client.get(detail, headers=student).status_code == 200
    result = client.get(detail + "/college-mail", headers=student, follow_redirects=False)
    assert result.status_code == 303
    chooser = urlsplit(result.headers["location"])
    assert (chooser.netloc, chooser.path) == ("accounts.google.com", "/AccountChooser")
    params = parse_qs(chooser.query)
    assert params["Email"] == ["student@poornima.edu.in"]
    assert unquote(params["continue"][0]) == 'https://mail.google.com/mail/#search/subject:"Summer Internship"'
