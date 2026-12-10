import json
import os
import sys
from datetime import datetime, timedelta, timezone

import bcrypt
import redis.asyncio as aioredis
from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from redis import Redis
from rq import Queue
from sqlalchemy import func, text
from sqlalchemy.orm import Session

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worker")
)

from database import Base, SessionLocal, engine
from models import Problem, Submission, TestCase, User
from schemas import (
    HintRequest,
    LoginRequest,
    ProblemUpsertRequest,
    RegisterRequest,
    SubmissionRequest,
    UserRoleUpdateRequest,
)
from services.ai_hints import generate_hint
from services.plagiarism import similarity_score

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
redis_conn = Redis.from_url(REDIS_URL)
judge_queue = Queue("runbox", connection=redis_conn)

SECRET_KEY = os.environ.get("JWT_SECRET", "runbox-secret-key-change-later")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

security = HTTPBearer(auto_error=False)

app = FastAPI(title="RunBox API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def ensure_schema():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(
            text("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS passed INTEGER")
        )
        conn.execute(
            text("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS total INTEGER")
        )
        conn.execute(
            text("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS message TEXT")
        )
        conn.execute(
            text("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS runtime_ms INTEGER")
        )
        conn.execute(
            text("ALTER TABLE submissions ADD COLUMN IF NOT EXISTS test_results TEXT")
        )
        conn.execute(
            text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE"
            )
        )


ensure_schema()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "user_id": user_id,
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def _decode_user_from_credentials(
    credentials: HTTPAuthorizationCredentials | None,
    db: Session,
) -> User | None:
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        return None

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )
        user_id = payload.get("user_id")
        if not isinstance(user_id, int):
            return None
    except JWTError:
        return None

    return db.query(User).filter(User.id == user_id).first()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    auth_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )
        user_id = payload.get("user_id")
        if not isinstance(user_id, int):
            raise auth_error
    except JWTError:
        raise auth_error

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise auth_error

    return user


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User | None:
    return _decode_user_from_credentials(credentials, db)


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user


@app.get("/")
def read_root():
    return {"Message": "RunBox API is running!"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if (
        not payload.username.strip()
        or not payload.password
        or not payload.name.strip()
        or not payload.country.strip()
    ):
        raise HTTPException(status_code=400, detail="All fields are required")

    existing_user = db.query(User).filter(User.username == payload.username).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already exists")

    existing_email = db.query(User).filter(User.email == payload.email).first()
    if existing_email:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_password = bcrypt.hashpw(
        payload.password.encode(), bcrypt.gensalt()
    ).decode()

    user = User(
        name=payload.name.strip(),
        email=payload.email,
        username=payload.username.strip(),
        country=payload.country.strip(),
        password_hash=hashed_password,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {"message": "Registration successful", "user_id": user.id}


@app.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    valid = bcrypt.checkpw(payload.password.encode(), user.password_hash.encode())
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    token = create_access_token(user.id)

    return {
        "message": "Login successful",
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "name": user.name,
        "user_id": user.id,
        "is_admin": user.is_admin,
    }


@app.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "user_id": current_user.id,
        "username": current_user.username,
        "name": current_user.name,
        "email": current_user.email,
        "country": current_user.country,
        "is_admin": current_user.is_admin,
    }


@app.get("/problems")
def get_problems(
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    problems = db.query(Problem).all()

    if current_user is None:
        return [
            {
                "id": p.id,
                "title": p.title,
                "difficulty": p.difficulty,
                "status": "none",
            }
            for p in problems
        ]

    user_submissions = (
        db.query(Submission.problem_name, Submission.verdict)
        .filter(Submission.user_id == current_user.id)
        .all()
    )

    status_by_problem: dict[str, str] = {}
    for problem_name, verdict in user_submissions:
        if verdict == "AC":
            status_by_problem[problem_name] = "solved"
        elif status_by_problem.get(problem_name) != "solved":
            status_by_problem[problem_name] = "attempted"

    return [
        {
            "id": p.id,
            "title": p.title,
            "difficulty": p.difficulty,
            "status": status_by_problem.get(p.id, "none"),
        }
        for p in problems
    ]


@app.get("/problems/{problem_id}")
def get_problem(problem_id: str, db: Session = Depends(get_db)):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")
    return problem


@app.post("/submit", status_code=status.HTTP_202_ACCEPTED)
def submit_code(
    payload: SubmissionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.language not in {"Python", "C++", "Java"}:
        raise HTTPException(status_code=400, detail="Unsupported language")

    problem = db.query(Problem).filter(Problem.id == payload.problem_name).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")

    has_db_tests = (
        db.query(TestCase.id)
        .filter(TestCase.problem_id == payload.problem_name)
        .first()
        is not None
    )
    if not has_db_tests:
        problems_dir = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "..", "problems"
        )
        safe_problem_name = os.path.basename(payload.problem_name)
        tests_path = os.path.join(problems_dir, f"{safe_problem_name}.json")
        if safe_problem_name != payload.problem_name or not os.path.exists(tests_path):
            raise HTTPException(status_code=400, detail="Problem has no test cases configured")

    submission = Submission(
        user_id=current_user.id,
        problem_name=payload.problem_name,
        language=payload.language,
        code=payload.code,
        verdict="pending",
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    judge_queue.enqueue("tasks.run_submission_job", submission.id, job_timeout=120)

    return {
        "submission_id": submission.id,
        "verdict": submission.verdict,
    }


@app.get("/submissions")
def list_submissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(Submission, Problem.title)
        .outerjoin(Problem, Problem.id == Submission.problem_name)
        .filter(Submission.user_id == current_user.id)
        .order_by(Submission.id.desc())
        .all()
    )

    return [
        {
            "submission_id": s.id,
            "problem_name": s.problem_name,
            "problem_title": problem_title or s.problem_name,
            "language": s.language,
            "verdict": s.verdict,
            "passed": s.passed,
            "total": s.total,
            "created_at": s.created_at,
        }
        for s, problem_title in rows
    ]


@app.get("/submissions/{submission_id}")
def get_submission(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(Submission, Problem.title)
        .outerjoin(Problem, Problem.id == Submission.problem_name)
        .filter(Submission.id == submission_id)
        .first()
    )

    if row is None:
        raise HTTPException(status_code=404, detail="Submission not found")

    submission, problem_title = row
    if submission.user_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Not authorized to view this submission"
        )

    return {
        "submission_id": submission.id,
        "problem_name": submission.problem_name,
        "problem_title": problem_title or submission.problem_name,
        "language": submission.language,
        "code": submission.code,
        "verdict": submission.verdict,
        "passed": submission.passed,
        "total": submission.total,
        "message": submission.message,
        "runtime_ms": submission.runtime_ms,
        "test_results": (
            json.loads(submission.test_results) if submission.test_results else []
        ),
        "created_at": submission.created_at,
    }


@app.websocket("/ws/submissions/{submission_id}")
async def submission_ws(
    websocket: WebSocket,
    submission_id: int,
    token: str = Query(...),
):
    db = SessionLocal()
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")
        submission = db.query(Submission).filter(Submission.id == submission_id).first()
        if not submission or submission.user_id != user_id:
            await websocket.close(code=1008)
            return
        await websocket.accept()
        # Send current snapshot immediately (prevents race if worker already finished)
        initial = {
            "submission_id": submission.id,
            "verdict": submission.verdict,
            "passed": submission.passed,
            "total": submission.total,
            "runtime_ms": submission.runtime_ms,
            "message": submission.message,
            "test_results": (
                json.loads(submission.test_results) if submission.test_results else []
            ),
        }
        await websocket.send_json(initial)
        if submission.verdict not in ("pending", "running"):
            await websocket.close()
            return
    except JWTError:
        await websocket.close(code=1008)
        return
    finally:
        db.close()
    r = aioredis.from_url(REDIS_URL, decode_responses=True)
    pubsub = r.pubsub()
    await pubsub.subscribe(f"submission:{submission_id}")
    try:
        async for message in pubsub.listen():
            if message["type"] != "message":
                continue
            data = json.loads(message["data"])
            await websocket.send_json(data)
            if data.get("verdict") not in ("pending", "running"):
                break
    except WebSocketDisconnect:
        pass
    finally:
        await pubsub.unsubscribe(f"submission:{submission_id}")
        await r.aclose()
        try:
            await websocket.close()
        except Exception:
            pass

@app.post("/problems/{problem_id}/hint")
async def get_problem_hint(
    problem_id: str,
    payload: HintRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")
    hint, source = await generate_hint(
        problem_title=problem.title,
        problem_statement=problem.statement,
        language=payload.language,
        code=payload.code,
        verdict=payload.verdict,
        error_message=payload.error_message,
        previous_hints=payload.previous_hints,
    )
    return {"hint": hint, "source": source}


@app.get("/submissions/{submission_id}/plagiarism")
def check_plagiarism(
    submission_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    target = db.query(Submission).filter(Submission.id == submission_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="Submission not found")
    if target.user_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Not authorized to check this submission"
        )

    others = (
        db.query(Submission, User.username)
        .join(User, User.id == Submission.user_id)
        .filter(
            Submission.problem_name == target.problem_name,
            Submission.language == target.language,
            Submission.user_id != target.user_id,
            Submission.verdict == "AC",
        )
        .order_by(Submission.id.desc())
        .all()
    )

    best_by_user: dict[int, dict] = {}
    for other, username in others:
        score = similarity_score(target.code, other.code)
        prev = best_by_user.get(other.user_id)
        if prev is None or score > prev["similarity"]:
            best_by_user[other.user_id] = {
                "other_submission_id": other.id,
                "username": username,
                "similarity": score,
                "flagged": score >= 80.0,
                "created_at": other.created_at,
            }

    all_matches = sorted(
        best_by_user.values(), key=lambda m: m["similarity"], reverse=True
    )
    notable_matches = [m for m in all_matches if m["similarity"] >= 50.0][:10]
    max_similarity = all_matches[0]["similarity"] if all_matches else 0.0

    return {
        "submission_id": submission_id,
        "checked_count": len(best_by_user),
        "max_similarity": max_similarity,
        "flagged": max_similarity >= 80.0,
        "matches": notable_matches,
    }


@app.get("/admin/stats")
def get_admin_stats(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    total_problems = db.query(func.count(Problem.id)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_submissions = db.query(func.count(Submission.id)).scalar() or 0
    accepted_submissions = (
        db.query(func.count(Submission.id))
        .filter(Submission.verdict == "AC")
        .scalar()
        or 0
    )
    return {
        "total_problems": total_problems,
        "total_users": total_users,
        "total_submissions": total_submissions,
        "accepted_submissions": accepted_submissions,
    }


@app.get("/admin/problems")
def admin_list_problems(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    tc_counts = dict(
        db.query(TestCase.problem_id, func.count(TestCase.id))
        .group_by(TestCase.problem_id)
        .all()
    )
    sub_counts = dict(
        db.query(Submission.problem_name, func.count(Submission.id))
        .group_by(Submission.problem_name)
        .all()
    )
    problems = db.query(Problem).order_by(Problem.id.asc()).all()
    return [
        {
            "id": p.id,
            "title": p.title,
            "difficulty": p.difficulty,
            "test_case_count": tc_counts.get(p.id, 0),
            "submission_count": sub_counts.get(p.id, 0),
        }
        for p in problems
    ]


@app.get("/admin/problems/{problem_id}")
def admin_get_problem(
    problem_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")
    test_cases = (
        db.query(TestCase)
        .filter(TestCase.problem_id == problem_id)
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
        .all()
    )
    return {
        "id": problem.id,
        "title": problem.title,
        "difficulty": problem.difficulty,
        "statement": problem.statement,
        "sample_input": problem.sample_input,
        "sample_output": problem.sample_output,
        "test_cases": [
            {"input": tc.input_data, "expected": tc.expected_output}
            for tc in test_cases
        ],
    }


def _validate_problem_payload(payload: ProblemUpsertRequest) -> str:
    slug = payload.id.strip().lower()
    if not slug or not all(ch.isalnum() or ch in {"_", "-"} for ch in slug):
        raise HTTPException(
            status_code=400,
            detail="Problem ID/slug must contain only letters, numbers, '-' or '_'",
        )
    if not payload.title.strip() or not payload.statement.strip():
        raise HTTPException(status_code=400, detail="Title and statement are required")
    if payload.difficulty not in {"Easy", "Medium", "Hard"}:
        raise HTTPException(
            status_code=400, detail="Difficulty must be Easy, Medium, or Hard"
        )
    if not payload.test_cases:
        raise HTTPException(
            status_code=400, detail="At least one test case is required"
        )
    return slug


@app.post("/admin/problems", status_code=status.HTTP_201_CREATED)
def admin_create_problem(
    payload: ProblemUpsertRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    slug = _validate_problem_payload(payload)
    if db.query(Problem).filter(Problem.id == slug).first() is not None:
        raise HTTPException(status_code=400, detail="Problem ID already exists")

    problem = Problem(
        id=slug,
        title=payload.title.strip(),
        difficulty=payload.difficulty,
        statement=payload.statement.strip(),
        sample_input=payload.sample_input,
        sample_output=payload.sample_output,
    )
    db.add(problem)
    db.flush()

    for idx, tc in enumerate(payload.test_cases):
        db.add(
            TestCase(
                problem_id=slug,
                input_data=tc.input,
                expected_output=tc.expected,
                order_index=idx,
            )
        )
    db.commit()
    return {"id": slug, "message": "Problem created"}


@app.put("/admin/problems/{problem_id}")
def admin_update_problem(
    problem_id: str,
    payload: ProblemUpsertRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")

    _validate_problem_payload(payload)
    problem.title = payload.title.strip()
    problem.difficulty = payload.difficulty
    problem.statement = payload.statement.strip()
    problem.sample_input = payload.sample_input
    problem.sample_output = payload.sample_output

    db.query(TestCase).filter(TestCase.problem_id == problem_id).delete()
    for idx, tc in enumerate(payload.test_cases):
        db.add(
            TestCase(
                problem_id=problem_id,
                input_data=tc.input,
                expected_output=tc.expected,
                order_index=idx,
            )
        )
    db.commit()
    return {"id": problem_id, "message": "Problem updated"}


@app.delete("/admin/problems/{problem_id}")
def admin_delete_problem(
    problem_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if problem is None:
        raise HTTPException(status_code=404, detail="Problem not found")

    db.query(TestCase).filter(TestCase.problem_id == problem_id).delete()
    db.delete(problem)
    db.commit()
    return {"id": problem_id, "message": "Problem deleted"}


@app.get("/admin/users")
def admin_list_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    sub_counts = dict(
        db.query(Submission.user_id, func.count(Submission.id))
        .group_by(Submission.user_id)
        .all()
    )
    users = db.query(User).order_by(User.id.asc()).all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "name": u.name,
            "email": u.email,
            "country": u.country,
            "is_admin": u.is_admin,
            "submission_count": sub_counts.get(u.id, 0),
            "created_at": u.created_at,
        }
        for u in users
    ]


@app.patch("/admin/users/{user_id}/role")
def admin_update_user_role(
    user_id: int,
    payload: UserRoleUpdateRequest,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    if user_id == current_admin.id and not payload.is_admin:
        raise HTTPException(
            status_code=400, detail="Cannot revoke your own admin role"
        )
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_admin = payload.is_admin
    db.commit()
    return {"id": user.id, "is_admin": user.is_admin}