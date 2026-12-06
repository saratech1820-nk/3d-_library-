"""Exercise the real API and its database. Run only against a disposable database."""

import argparse
import http.cookiejar
import json
import os
import secrets
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import HTTPCookieProcessor, Request, build_opener


class Client:
    def __init__(self, base):
        self.base = base.rstrip("/")
        self.opener = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def request(self, path, method="GET", body=None, status=200, csrf=True, **headers):
        if method != "GET" and csrf:
            headers["X-LibraryPro-Request"] = "1"
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        request = Request(f"{self.base}/api/v1{path}", data, headers, method=method)
        try:
            response = self.opener.open(request, timeout=12)
        except HTTPError as error:
            response = error
        with response:
            result = json.load(response)
            assert response.code == status, (
                f"{method} {path}: expected {status}, got {response.code} "
                f"({result.get('error', {}).get('code', 'no error code')})"
            )
            assert "no-store" in response.headers.get("Cache-Control", "")
            return result, response.headers

    def data(self, *args, **kwargs):
        return self.request(*args, **kwargs)[0]["data"]

    def login(self, identifier, password, role, **kwargs):
        result, headers = self.request("/auth/login", "POST", {
            "identifier": identifier, "password": password, "role": role, "rememberMe": True
        }, **kwargs)
        cookie = headers.get("Set-Cookie", "")
        assert all(flag in cookie for flag in ("HttpOnly", "SameSite=Lax", "Path=/", "Max-Age="))
        assert "Domain=" not in cookie
        assert result["data"]["user"]["role"] == role
        return cookie


def wait_ready(client):
    for _ in range(45):
        try:
            client.request("/ready")
            return
        except (AssertionError, OSError, URLError):
            time.sleep(1)
    raise RuntimeError("API readiness timed out")


def exercise(base, restart):
    guest, admin, librarian, student = (Client(base) for _ in range(4))
    wait_ready(guest)
    guest.request("/health")
    guest.request("/missing-endpoint", status=404)
    guest.request("/auth/me", status=401)
    guest.request("/auth/login", "POST", {}, status=403, csrf=False)
    guest.request("/auth/login", "POST", {}, status=403, Origin="https://unrelated.invalid")
    guest.request("/auth/login", "POST", {}, status=403, **{"Sec-Fetch-Site": "cross-site"})

    address = os.environ["LP_BOOTSTRAP_ADMIN_EMAIL"]
    password = os.environ["LP_BOOTSTRAP_ADMIN_PASSWORD"]
    recovery, _ = guest.request("/auth/forgot-password", "POST", {"identifier": address})
    assert "resetToken" not in recovery["data"]
    guest.request("/auth/login", "POST", {"identifier": address, "password": secrets.token_hex(16)}, status=401)
    assert "Secure" in guest.login(address, password, "ADMIN", **{"X-Forwarded-Proto": "https"})
    admin.login(address, password, "ADMIN", Origin=base)
    admin.data("/admin/overview")

    suffix = secrets.token_hex(5)
    lib = admin.data("/admin/librarians", "POST", {
        "fullName": "Integration Librarian", "email": f"librarian-{suffix}@example.invalid",
    }, status=201)
    stu = admin.data("/admin/students", "POST", {
        "fullName": "Integration Student", "email": f"student-{suffix}@example.invalid",
        "departmentCode": "CS", "admissionNumber": f"test-{suffix}",
    }, status=201)
    librarian.login(lib["librarianId"], lib["temporaryPassword"], "LIBRARIAN")
    student.login(stu["studentId"], stu["temporaryPassword"], "STUDENT")
    librarian.data("/librarian/overview")
    student.data("/student/overview")
    student.request("/admin/overview", status=403)
    student.request("/librarian/issue", "POST", {}, status=403)
    librarian.request("/admin/books", "POST", {}, status=403)
    librarian.request("/student/loans", status=403)

    title = f"Integration volume {suffix}"
    book = admin.data("/admin/books", "POST", {
        "title": title, "isbn": f"TEST-{suffix}", "authorNames": "LibraryPro Integration", "quantity": 2,
    })
    book_id = book["id"]
    assert len(book["copies"]) == 2
    title += " revised"
    admin.data(f"/admin/books/{book_id}", "PATCH", {"title": title})
    assert guest.data(f"/books/{book_id}")["title"] == title
    assert [row["id"] for row in guest.data(f"/books?q={quote(title)}")] == [book_id]

    reservation = student.data("/student/reservations", "POST", {"bookId": book_id}, status=201)
    rid = reservation["id"]
    student.request("/student/reservations", "POST", {"bookId": book_id}, status=409)
    librarian.data(f"/librarian/reservations/{rid}/allocate", "POST")
    assert any(r["id"] == rid and r["status"] == "HOLD_READY" for r in student.data("/student/reservations"))
    loan = librarian.data("/librarian/issue", "POST", {
        "studentId": stu["studentId"], "bookId": book_id,
    }, status=201)
    assert any(row["id"] == loan["id"] for row in student.data("/student/loans"))
    assert guest.data(f"/books/{book_id}")["availableCopies"] == 1
    librarian.data("/librarian/return", "POST", {"issueId": loan["id"], "condition": "GOOD"})
    librarian.request("/librarian/return", "POST", {"issueId": loan["id"]}, status=409)
    assert guest.data(f"/books/{book_id}")["availableCopies"] == 2
    cancelled = student.data("/student/reservations", "POST", {"bookId": book_id}, status=201)
    student.data(f"/student/reservations/{cancelled['id']}/cancel", "POST")

    restart()
    wait_ready(guest)
    assert admin.data("/auth/me")["user"]["role"] == "ADMIN"
    assert guest.data(f"/books/{book_id}")["title"] == title
    loans = librarian.data("/librarian/loans")
    assert any(row["id"] == loan["id"] and row["status"] == "RETURNED" for row in loans)
    rows = student.data("/student/reservations")
    assert any(row["id"] == rid and row["status"] == "FULFILLED" for row in rows)
    assert any(row["id"] == cancelled["id"] and row["status"] == "CANCELLED" for row in rows)
    admin.data(f"/admin/books/{book_id}", "DELETE")
    assert not guest.data(f"/books?q={quote(title)}")
    assert admin.data(f"/books?includeArchived=true&q={quote(title)}")
    _, logout_headers = admin.request("/auth/logout", "POST")
    assert "Max-Age=0" in logout_headers["Set-Cookie"]
    admin.request("/auth/me", status=401)
    print("Passed role login, cookies, CSRF, RBAC, catalog, reservations, circulation, and restart persistence.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8080")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--server", help="Start and restart this executable")
    mode.add_argument("--container", help="Name of the running API container to restart")
    args = parser.parse_args()

    if args.container:
        exercise(args.base, lambda: subprocess.run(["docker", "restart", args.container], check=True))
        return

    process = subprocess.Popen([args.server])

    def stop():
        if process.poll() is None:
            process.terminate()
            process.wait(timeout=10)

    def restart():
        nonlocal process
        stop()
        process = subprocess.Popen([args.server])

    try:
        exercise(args.base, restart)
    finally:
        stop()


if __name__ == "__main__":
    main()
