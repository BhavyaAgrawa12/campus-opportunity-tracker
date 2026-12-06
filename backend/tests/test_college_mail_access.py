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
    assert unquote(params["continue"][0]) == 'https://mail.google.com/mail/#search/subject:Summer subject:Internship'

    agrasen = _create_opp(client, admin, title=(
        "Nomination Form - Agrasen Engineering Industries Pvt. Ltd. | B.Tech-(CS, IT) & MCA Batch 2027."
    ), source="college_email", application_url="https://example.org/agrasen")
    redirect = client.get(f'/api/opportunities/{agrasen["id"]}/college-mail',
                          headers=student, follow_redirects=False)
    gmail = parse_qs(urlsplit(redirect.headers["location"]).query)["continue"][0]
    assert unquote(urlsplit(gmail).fragment) == (
        "search/subject:nomination subject:Agrasen subject:Engineering subject:Industries subject:Pvt"
    )



def test_folded_gmail_nomination_subject_fits_database():
    from email.header import Header
    from scrapers.email_parser import EmailOpportunityParser

    for subject in ("Nomination Form \u2013 Campus Hiring " + "Branch " * 18,
                    "Nomination Form \u2013 Campus Hiring " + "Branch " * 55):
        encoded = Header(subject.strip(), "utf-8", maxlinelen=60).encode(linesep="\r\n")
        raw = f"Subject: {encoded}\r\n\r\nApply at https://example.org/form"
        draft = EmailOpportunityParser.parse_raw_email(raw)
        assert draft.title == subject.strip()[:255].rstrip()
        assert draft.application_url == "https://example.org/form"
