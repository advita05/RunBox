import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text
from database import Base, SessionLocal, engine
from models import User

Base.metadata.create_all(bind=engine)
with engine.begin() as conn:
    conn.execute(
        text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE")
    )


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python api/scripts/make_admin.py <username>")
        sys.exit(1)

    username = sys.argv[1].strip()
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).first()
        if user is None:
            print(f"User '{username}' not found.")
            sys.exit(1)
        user.is_admin = True
        db.commit()
        print(f"User '{username}' is now an admin.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
