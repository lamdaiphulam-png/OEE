"""FastAPI app: maintenance shift team — staff, tasks, projects, shift schedule.

Access levels
- manager (Trưởng ca / quản lý): create, edit, delete everything.
- staff (nhân viên): read everything, change only the status of tasks assigned to them.
"""
from __future__ import annotations

import os
import sqlite3
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response, status
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator

from . import db
from .security import hash_password, new_token, verify_password

SESSION_COOKIE = "baotri_session"
SESSION_DAYS = 7
STATIC_DIR = Path(__file__).resolve().parent / "static"

Shift = Literal["C1", "C2", "C3"]
Access = Literal["manager", "staff"]
TaskType = Literal["PM", "CM", "KT", "CT"]
Priority = Literal["cao", "tb", "thap"]
TaskStatus = Literal["todo", "doing", "done", "hold"]
ProjectStatus = Literal["plan", "run", "done", "stop"]

@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="Đội Bảo Trì Ca", lifespan=lifespan)


def conn_dep():
    with db.get_conn() as conn:
        yield conn


# ---------------------------------------------------------------- auth
def _now() -> datetime:
    return datetime.now(timezone.utc)


def current_member(
    conn: sqlite3.Connection = Depends(conn_dep),
    baotri_session: Optional[str] = Cookie(default=None),
) -> sqlite3.Row:
    if not baotri_session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Chưa đăng nhập")
    row = conn.execute(
        "SELECT m.* , s.expires_at FROM sessions s JOIN members m ON m.id = s.member_id WHERE s.token = ?",
        (baotri_session,),
    ).fetchone()
    if not row or row["expires_at"] < _now().isoformat():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Phiên đăng nhập đã hết hạn")
    return row


def require_manager(me: sqlite3.Row = Depends(current_member)) -> sqlite3.Row:
    if me["access"] != "manager":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ trưởng ca hoặc quản lý được thực hiện thao tác này")
    return me


class LoginIn(BaseModel):
    username: str
    password: str


@app.post("/api/login")
def login(body: LoginIn, response: Response, conn: sqlite3.Connection = Depends(conn_dep)):
    row = conn.execute("SELECT * FROM members WHERE username = ?", (body.username.strip(),)).fetchone()
    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sai tên đăng nhập hoặc mật khẩu")
    token = new_token()
    expires = _now() + timedelta(days=SESSION_DAYS)
    conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(),))
    conn.execute(
        "INSERT INTO sessions(token, member_id, expires_at) VALUES (?,?,?)",
        (token, row["id"], expires.isoformat()),
    )
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, samesite="lax",
        secure=os.environ.get("BAOTRI_SECURE_COOKIE") == "1",
        max_age=SESSION_DAYS * 86400,
    )
    return member_out(row)


@app.post("/api/logout", status_code=204)
def logout(response: Response, conn: sqlite3.Connection = Depends(conn_dep),
           baotri_session: Optional[str] = Cookie(default=None)):
    if baotri_session:
        conn.execute("DELETE FROM sessions WHERE token = ?", (baotri_session,))
    response.delete_cookie(SESSION_COOKIE)


@app.get("/api/me")
def me(me: sqlite3.Row = Depends(current_member)):
    return member_out(me)


# ---------------------------------------------------------------- members
def member_out(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"], "name": r["name"], "role": r["role"], "shift": r["shift"],
        "skill": r["skill"], "phone": r["phone"], "username": r["username"],
        "access": r["access"], "has_login": bool(r["password_hash"]),
    }


class MemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: str = Field(default="Kỹ thuật viên cơ khí", max_length=60)
    shift: Shift = "C1"
    skill: str = Field(default="", max_length=120)
    phone: str = Field(default="", max_length=30)
    username: Optional[str] = Field(default=None, max_length=40)
    password: Optional[str] = Field(default=None, max_length=128)
    access: Access = "staff"

    @field_validator("name", "skill", "phone", "role")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("username")
    @classmethod
    def _user(cls, v: Optional[str]) -> Optional[str]:
        v = (v or "").strip()
        return v or None

    @field_validator("password")
    @classmethod
    def _pw(cls, v: Optional[str]) -> Optional[str]:
        if v in (None, ""):
            return None
        if len(v) < 6:
            raise ValueError("Mật khẩu cần ít nhất 6 ký tự")
        return v


@app.get("/api/members")
def list_members(conn=Depends(conn_dep), _=Depends(current_member)):
    return [member_out(r) for r in conn.execute("SELECT * FROM members ORDER BY shift, name")]


def _unique_username(conn, username, exclude_id=None):
    if username is None:
        return
    row = conn.execute("SELECT id FROM members WHERE username = ?", (username,)).fetchone()
    if row and row["id"] != exclude_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tên đăng nhập đã được dùng")


@app.post("/api/members", status_code=201)
def create_member(body: MemberIn, conn=Depends(conn_dep), _=Depends(require_manager)):
    _unique_username(conn, body.username)
    if body.username and not body.password:
        raise HTTPException(422, "Cần đặt mật khẩu khi tạo tên đăng nhập")
    cur = conn.execute(
        "INSERT INTO members(name, role, shift, skill, phone, username, password_hash, access) VALUES (?,?,?,?,?,?,?,?)",
        (body.name, body.role, body.shift, body.skill, body.phone, body.username,
         hash_password(body.password) if body.password else None, body.access),
    )
    return member_out(conn.execute("SELECT * FROM members WHERE id = ?", (cur.lastrowid,)).fetchone())


@app.put("/api/members/{member_id}")
def update_member(member_id: int, body: MemberIn, conn=Depends(conn_dep), me=Depends(require_manager)):
    row = conn.execute("SELECT * FROM members WHERE id = ?", (member_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Không tìm thấy nhân sự")
    _unique_username(conn, body.username, member_id)
    if member_id == me["id"] and body.access != "manager":
        raise HTTPException(422, "Không thể tự hạ quyền của chính mình")
    pw_hash = hash_password(body.password) if body.password else row["password_hash"]
    if body.username is None:
        pw_hash = None
    elif not pw_hash:
        raise HTTPException(422, "Cần đặt mật khẩu khi tạo tên đăng nhập")
    conn.execute(
        """UPDATE members SET name=?, role=?, shift=?, skill=?, phone=?, username=?, password_hash=?,
           access=?, updated_at=datetime('now') WHERE id=?""",
        (body.name, body.role, body.shift, body.skill, body.phone, body.username, pw_hash, body.access, member_id),
    )
    if body.password or body.username is None:
        conn.execute("DELETE FROM sessions WHERE member_id = ? AND member_id != ?", (member_id, me["id"]))
    return member_out(conn.execute("SELECT * FROM members WHERE id = ?", (member_id,)).fetchone())


@app.delete("/api/members/{member_id}", status_code=204)
def delete_member(member_id: int, conn=Depends(conn_dep), me=Depends(require_manager)):
    if member_id == me["id"]:
        raise HTTPException(422, "Không thể tự xóa tài khoản đang đăng nhập")
    if not conn.execute("DELETE FROM members WHERE id = ?", (member_id,)).rowcount:
        raise HTTPException(404, "Không tìm thấy nhân sự")


# ---------------------------------------------------------------- projects
def project_out(r: sqlite3.Row) -> dict:
    return {k: r[k] for k in ("id", "code", "name", "owner_id", "start", "end", "status", "note")}


class ProjectIn(BaseModel):
    code: str = Field(default="", max_length=20)
    name: str = Field(min_length=1, max_length=120)
    owner_id: Optional[int] = None
    start: Optional[date] = None
    end: Optional[date] = None
    status: ProjectStatus = "plan"
    note: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def _dates(self):
        if self.start and self.end and self.end < self.start:
            raise ValueError("Ngày kết thúc phải sau ngày bắt đầu")
        return self


def _check_member(conn, mid):
    if mid is not None and not conn.execute("SELECT 1 FROM members WHERE id = ?", (mid,)).fetchone():
        raise HTTPException(422, "Nhân sự không tồn tại")


def _check_project(conn, pid):
    if pid is not None and not conn.execute("SELECT 1 FROM projects WHERE id = ?", (pid,)).fetchone():
        raise HTTPException(422, "Dự án không tồn tại")


def _iso(d: Optional[date]) -> Optional[str]:
    return d.isoformat() if d else None


@app.get("/api/projects")
def list_projects(conn=Depends(conn_dep), _=Depends(current_member)):
    return [project_out(r) for r in conn.execute("SELECT * FROM projects ORDER BY end IS NULL, end, id")]


@app.post("/api/projects", status_code=201)
def create_project(body: ProjectIn, conn=Depends(conn_dep), _=Depends(require_manager)):
    _check_member(conn, body.owner_id)
    cur = conn.execute(
        "INSERT INTO projects(code, name, owner_id, start, end, status, note) VALUES (?,?,?,?,?,?,?)",
        (body.code.strip(), body.name.strip(), body.owner_id, _iso(body.start), _iso(body.end), body.status, body.note.strip()),
    )
    return project_out(conn.execute("SELECT * FROM projects WHERE id = ?", (cur.lastrowid,)).fetchone())


@app.put("/api/projects/{project_id}")
def update_project(project_id: int, body: ProjectIn, conn=Depends(conn_dep), _=Depends(require_manager)):
    _check_member(conn, body.owner_id)
    n = conn.execute(
        """UPDATE projects SET code=?, name=?, owner_id=?, start=?, end=?, status=?, note=?,
           updated_at=datetime('now') WHERE id=?""",
        (body.code.strip(), body.name.strip(), body.owner_id, _iso(body.start), _iso(body.end), body.status,
         body.note.strip(), project_id),
    ).rowcount
    if not n:
        raise HTTPException(404, "Không tìm thấy dự án")
    return project_out(conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone())


@app.delete("/api/projects/{project_id}", status_code=204)
def delete_project(project_id: int, conn=Depends(conn_dep), _=Depends(require_manager)):
    if not conn.execute("DELETE FROM projects WHERE id = ?", (project_id,)).rowcount:
        raise HTTPException(404, "Không tìm thấy dự án")


# ---------------------------------------------------------------- tasks
TASK_FIELDS = ("id", "title", "type", "equipment", "date", "shift", "assignee_id", "project_id",
               "hours", "downtime_min", "priority", "status", "note")


def task_out(r: sqlite3.Row) -> dict:
    return {k: r[k] for k in TASK_FIELDS}


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    type: TaskType = "PM"
    equipment: str = Field(default="", max_length=40)
    date: date
    shift: Shift
    assignee_id: Optional[int] = None
    project_id: Optional[int] = None
    hours: float = Field(default=1, ge=0, le=24)
    downtime_min: int = Field(default=0, ge=0, le=1440)
    priority: Priority = "tb"
    status: TaskStatus = "todo"
    note: str = Field(default="", max_length=500)


class StatusIn(BaseModel):
    status: TaskStatus


def _task_values(body: TaskIn):
    return (body.title.strip(), body.type, body.equipment.strip(), body.date.isoformat(), body.shift,
            body.assignee_id, body.project_id, body.hours, body.downtime_min, body.priority, body.status,
            body.note.strip())


@app.get("/api/tasks")
def list_tasks(conn=Depends(conn_dep), _=Depends(current_member),
               start: Optional[date] = None, end: Optional[date] = None):
    sql, args = "SELECT * FROM tasks WHERE 1=1", []
    if start:
        sql += " AND date >= ?"; args.append(start.isoformat())
    if end:
        sql += " AND date <= ?"; args.append(end.isoformat())
    return [task_out(r) for r in conn.execute(sql + " ORDER BY date, shift, id", args)]


@app.post("/api/tasks", status_code=201)
def create_task(body: TaskIn, conn=Depends(conn_dep), _=Depends(require_manager)):
    _check_member(conn, body.assignee_id)
    _check_project(conn, body.project_id)
    cur = conn.execute(
        """INSERT INTO tasks(title, type, equipment, date, shift, assignee_id, project_id, hours,
           downtime_min, priority, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        _task_values(body),
    )
    return task_out(conn.execute("SELECT * FROM tasks WHERE id = ?", (cur.lastrowid,)).fetchone())


@app.put("/api/tasks/{task_id}")
def update_task(task_id: int, body: TaskIn, conn=Depends(conn_dep), _=Depends(require_manager)):
    _check_member(conn, body.assignee_id)
    _check_project(conn, body.project_id)
    n = conn.execute(
        """UPDATE tasks SET title=?, type=?, equipment=?, date=?, shift=?, assignee_id=?, project_id=?,
           hours=?, downtime_min=?, priority=?, status=?, note=?, updated_at=datetime('now') WHERE id=?""",
        (*_task_values(body), task_id),
    ).rowcount
    if not n:
        raise HTTPException(404, "Không tìm thấy công việc")
    return task_out(conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone())


@app.patch("/api/tasks/{task_id}/status")
def set_task_status(task_id: int, body: StatusIn, conn=Depends(conn_dep), me=Depends(current_member)):
    row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Không tìm thấy công việc")
    if me["access"] != "manager" and row["assignee_id"] != me["id"]:
        raise HTTPException(403, "Bạn chỉ được đổi trạng thái công việc giao cho mình")
    conn.execute("UPDATE tasks SET status=?, updated_at=datetime('now') WHERE id=?", (body.status, task_id))
    return task_out(conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone())


@app.delete("/api/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, conn=Depends(conn_dep), _=Depends(require_manager)):
    if not conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,)).rowcount:
        raise HTTPException(404, "Không tìm thấy công việc")


# ---------------------------------------------------------------- frontend
@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
