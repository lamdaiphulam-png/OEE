"""Create (or reset) a manager account.

    python -m app.create_admin --username truongca --name "Nguyễn Văn A"

The password is asked interactively, or read from BAOTRI_ADMIN_PASSWORD.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

from . import db
from .security import hash_password


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Tạo tài khoản quản trị (trưởng ca / quản lý)")
    p.add_argument("--username", required=True)
    p.add_argument("--name", required=True, help="Họ tên hiển thị")
    p.add_argument("--shift", default="C1", choices=["C1", "C2", "C3"])
    args = p.parse_args(argv)

    password = os.environ.get("BAOTRI_ADMIN_PASSWORD") or getpass.getpass("Mật khẩu: ")
    if len(password) < 6:
        print("Mật khẩu cần ít nhất 6 ký tự", file=sys.stderr)
        return 1

    db.init_db()
    with db.get_conn() as conn:
        row = conn.execute("SELECT id FROM members WHERE username = ?", (args.username,)).fetchone()
        if row:
            conn.execute(
                "UPDATE members SET password_hash=?, access='manager', updated_at=datetime('now') WHERE id=?",
                (hash_password(password), row["id"]),
            )
            print(f"Đã đặt lại mật khẩu và quyền quản lý cho '{args.username}'.")
        else:
            conn.execute(
                "INSERT INTO members(name, role, shift, username, password_hash, access) VALUES (?,?,?,?,?,'manager')",
                (args.name, "Trưởng ca", args.shift, args.username, hash_password(password)),
            )
            print(f"Đã tạo tài khoản quản lý '{args.username}'.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
