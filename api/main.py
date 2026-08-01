import os
import json
import sys
import bcrypt

from models import User
from schemas import RegisterRequest, LoginRequest
from fastapi import FastAPI
from sqlalchemy.orm import Session
from fastapi import Depends
from fastapi.middleware.cors import CORSMiddleware

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worker")
)

from db import SessionLocal
from models import Submission, Problem
from schemas import SubmissionRequest
from judge import judge

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/")
def read_root():
    return {"Message": "RunBox API is running!"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):

    existing_user = db.query(User).filter(User.username == payload.username).first()

    if existing_user:
        return {"error": "Username already exists"}

    existing_email = db.query(User).filter(User.email == payload.email).first()

    if existing_email:
        return {"error": "Email already registered"}

    hashed_password = bcrypt.hashpw(
        payload.password.encode(), bcrypt.gensalt()
    ).decode()

    user = User(
        name=payload.name,
        email=payload.email,
        username=payload.username,
        country=payload.country,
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
        return {"error": "Invalid username or password"}

    valid = bcrypt.checkpw(payload.password.encode(), user.password_hash.encode())

    if not valid:
        return {"error": "Invalid username or password"}

    return {
        "message": "Login successful",
        "username": user.username,
        "name": user.name,
        "user_id": user.id,
    }


@app.get("/problems")
def get_problems(user_id: int | None = None, db: Session = Depends(get_db)):
    problems = db.query(Problem).all()

    if user_id is None:
        return [
            {
                "id": p.id,
                "title": p.title,
                "difficulty": p.difficulty,
                "status": "none",
            }
            for p in problems
        ]

    result = []

    for p in problems:
        submissions = (
            db.query(Submission)
            .filter(
                Submission.user_id == user_id,
                Submission.problem_name == p.id,
            )
            .all()
        )

        if any(s.verdict == "AC" for s in submissions):
            status = "solved"
        elif len(submissions) > 0:
            status = "attempted"
        else:
            status = "none"

        result.append(
            {
                "id": p.id,
                "title": p.title,
                "difficulty": p.difficulty,
                "status": status,
            }
        )

    return result


@app.get("/problems/{problem_id}")
def get_problem(problem_id: str, db: Session = Depends(get_db)):
    problem = db.query(Problem).filter(Problem.id == problem_id).first()

    if problem is None:
        return {"error": "Problem not found"}

    return problem


@app.post("/submit")
def submit_code(payload: SubmissionRequest, db: Session = Depends(get_db)):
    submission = Submission(
        user_id=payload.user_id,
        problem_name=payload.problem_name,
        language=payload.language,
        code=payload.code,
        verdict="pending",
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    base_dir = r"C:\RunBox-data\submissions"
    submission_dir = os.path.join(base_dir, str(submission.id))
    os.makedirs(submission_dir, exist_ok=True)

    if payload.language == "Python":
        source_path = os.path.join(submission_dir, f"{submission.id}.py")

    elif payload.language == "C++":
        source_path = os.path.join(submission_dir, f"{submission.id}.cpp")

    elif payload.language == "Java":
        source_path = os.path.join(submission_dir, "Main.java")

    else:
        return {"error": "Unsupported language"}

    with open(source_path, "w") as f:
        f.write(payload.code)

    problems_dir = os.path.join(os.path.dirname(__file__), "..", "problems")
    tests_path = os.path.join(problems_dir, f"{payload.problem_name}.json")

    if not os.path.exists(tests_path):
        submission.verdict = "ERROR"
        db.commit()

    with open(tests_path) as f:
        test_cases = json.load(f)

    result = judge(source_path, test_cases, language=payload.language)

    import shutil
    if os.path.exists(submission_dir):
        shutil.rmtree(submission_dir, ignore_errors=True)

    submission.verdict = result["verdict"]
    db.commit()

    passed = sum(1 for r in result["results"] if r.get("verdict") == "AC")
    total = len(test_cases)

    return {
        "submission_id": submission.id,
        "verdict": result["verdict"],
        "failed_on_test": result["failed_on_test"],
        "passed": passed,
        "total": total,
        "message": result.get("message", ""),
    }

@app.get("/submissions/{submission_id}")
def get_submission(submission_id: int, db: Session = Depends(get_db)):
    submission = db.query(Submission).filter(Submission.id == submission_id).first()

    if submission is None:
        return {"error": f"No submission found with id {submission_id}"}

    return {
        "submission_id": submission.id,
        "problem_name": submission.problem_name,
        "code": submission.code,
        "verdict": submission.verdict,
        "created_at": submission.created_at,
    }


@app.get("/submissions")
def list_submissions(db: Session = Depends(get_db)):
    submissions = db.query(Submission).order_by(Submission.id.desc()).all()

    return [
        {
            "submission_id": s.id,
            "problem_name": s.problem_name,
            "verdict": s.verdict,
            "created_at": s.created_at,
        }
        for s in submissions
    ]
