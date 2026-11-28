import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("BAOTRI_DB", str(tmp_path / "test.sqlite3"))
    monkeypatch.setenv("BAOTRI_ADMIN_PASSWORD", "admin123")
    from app import create_admin
    from app.main import app
    assert create_admin.main(["--username", "admin", "--name", "Trưởng ca A"]) == 0
    with TestClient(app) as c:
        yield c


def login(c, u, p):
    r = c.post("/api/login", json={"username": u, "password": p})
    assert r.status_code == 200, r.text
    return r.json()


def test_requires_login(client):
    assert client.get("/api/tasks").status_code == 401
    assert client.post("/api/login", json={"username": "admin", "password": "sai"}).status_code == 401


def test_manager_crud_and_staff_permissions(client):
    login(client, "admin", "admin123")
    staff = client.post("/api/members", json={"name": "KTV B", "shift": "C2", "username": "ktvb", "password": "matkhau1"}).json()
    other = client.post("/api/members", json={"name": "KTV C", "shift": "C3"}).json()
    assert other["has_login"] is False
    proj = client.post("/api/projects", json={"code": "PM-Q4", "name": "PM quý IV", "start": "2026-12-01", "end": "2026-12-31"}).json()
    mine = client.post("/api/tasks", json={"title": "Thay dầu hộp số", "date": "2026-12-02", "shift": "C2",
                                            "assignee_id": staff["id"], "project_id": proj["id"], "downtime_min": 30}).json()
    theirs = client.post("/api/tasks", json={"title": "Kiểm tra tủ điện", "date": "2026-12-02", "shift": "C3",
                                              "assignee_id": other["id"]}).json()
    assert len(client.get("/api/tasks", params={"start": "2026-12-01", "end": "2026-12-07"}).json()) == 2
    client.post("/api/logout")

    login(client, "ktvb", "matkhau1")
    assert len(client.get("/api/members").json()) == 3
    r = client.patch(f"/api/tasks/{mine['id']}/status", json={"status": "done"})
    assert r.status_code == 200 and r.json()["status"] == "done"
    assert client.patch(f"/api/tasks/{theirs['id']}/status", json={"status": "done"}).status_code == 403
    assert client.post("/api/tasks", json={"title": "x", "date": "2026-12-02", "shift": "C1"}).status_code == 403
    assert client.put(f"/api/tasks/{mine['id']}", json={"title": "y", "date": "2026-12-02", "shift": "C1"}).status_code == 403
    assert client.delete(f"/api/tasks/{mine['id']}").status_code == 403
    assert client.post("/api/projects", json={"name": "x"}).status_code == 403
    assert client.post("/api/members", json={"name": "x"}).status_code == 403


def test_validation(client):
    login(client, "admin", "admin123")
    assert client.post("/api/tasks", json={"title": "x", "date": "2026-12-02", "shift": "C9"}).status_code == 422
    assert client.post("/api/tasks", json={"title": "x", "date": "2026-12-02", "shift": "C1", "assignee_id": 999}).status_code == 422
    assert client.post("/api/projects", json={"name": "x", "start": "2026-12-10", "end": "2026-12-01"}).status_code == 422
    assert client.post("/api/members", json={"name": "x", "username": "admin", "password": "123456"}).status_code == 409
    assert client.post("/api/members", json={"name": "x", "username": "u2", "password": "123"}).status_code == 422


def test_manager_cannot_remove_self(client):
    me = login(client, "admin", "admin123")
    assert client.delete(f"/api/members/{me['id']}").status_code == 422
    body = {"name": me["name"], "username": "admin", "access": "staff"}
    assert client.put(f"/api/members/{me['id']}", json=body).status_code == 422


def test_password_change_revokes_sessions(client):
    login(client, "admin", "admin123")
    s = client.post("/api/members", json={"name": "B", "username": "b", "password": "matkhau1"}).json()
    from app.main import app
    with TestClient(app) as other:
        login(other, "b", "matkhau1")
        assert other.get("/api/me").status_code == 200
        client.put(f"/api/members/{s['id']}", json={"name": "B", "username": "b", "password": "matkhau2"})
        assert other.get("/api/me").status_code == 401


def test_frontend_served(client):
    r = client.get("/")
    assert r.status_code == 200 and "Đội Bảo Trì Ca" in r.text
    assert client.get("/static/app.js").status_code == 200
