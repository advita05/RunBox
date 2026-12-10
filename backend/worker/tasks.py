import json
import os
import shutil
import sys

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API_DIR = os.path.join(ROOT_DIR, "api")
WORKER_DIR = os.path.dirname(os.path.abspath(__file__))

for path in (API_DIR, WORKER_DIR):
    if path not in sys.path:
        sys.path.insert(0, path)

from database import SessionLocal
from docker_judge import judge
from models import Submission, TestCase
from redis import Redis

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
redis_pub = Redis.from_url(REDIS_URL)

def publish_update(submission_id: int, payload: dict) -> None:
    redis_pub.publish(f"submission:{submission_id}", json.dumps(payload))

LANGUAGE_FILENAMES = {
    "Python": lambda sid: f"{sid}.py",
    "C++": lambda sid: f"{sid}.cpp",
    "Java": lambda _sid: "Main.java",
}


def run_submission_job(submission_id: int) -> None:
    db = SessionLocal()
    submission_dir = None
    try:
        submission = db.query(Submission).filter(Submission.id == submission_id).first()
        if submission is None:
            return

        submission.verdict = "running"
        db.commit()
        publish_update(submission.id, {"submission_id": submission.id, "verdict": "running"})

        rows = (
            db.query(TestCase)
            .filter(TestCase.problem_id == submission.problem_name)
            .order_by(TestCase.order_index.asc(), TestCase.id.asc())
            .all()
        )
        if rows:
            test_cases = [
                {"input": r.input_data, "expected": r.expected_output} for r in rows
            ]
        else:
            problems_dir = os.path.join(ROOT_DIR, "problems")
            tests_path = os.path.join(
                problems_dir, f"{os.path.basename(submission.problem_name)}.json"
            )
            with open(tests_path, encoding="utf-8") as f:
                test_cases = json.load(f)

        base_dir = os.environ.get("RUNBOX_DATA_DIR", r"C:\RunBox-data\submissions")
        submission_dir = os.path.join(base_dir, str(submission.id))
        os.makedirs(submission_dir, exist_ok=True)
        source_path = os.path.join(
            submission_dir,
            LANGUAGE_FILENAMES[submission.language](submission.id),
        )
        with open(source_path, "w", encoding="utf-8") as f:
            f.write(submission.code)

        result = judge(source_path, test_cases, language=submission.language)
        passed = sum(1 for r in result["results"] if r.get("verdict") == "AC")

        submission.verdict = result["verdict"]
        submission.passed = passed
        submission.total = len(test_cases)
        submission.message = result.get("message", "") or None
        submission.runtime_ms = result.get("runtime_ms")
        submission.test_results = json.dumps(result.get("results", []))
        db.commit()

        publish_update(
            submission.id,
            {
                "submission_id": submission.id,
                "verdict": submission.verdict,
                "passed": submission.passed,
                "total": submission.total,
                "runtime_ms": submission.runtime_ms,
                "message": submission.message,
                "test_results": result.get("results", []),
            },
        )
    except Exception as exc:
        db.rollback()
        submission = db.query(Submission).filter(Submission.id == submission_id).first()
        if submission is not None:
            submission.verdict = "RE"
            submission.message = f"Worker error: {exc}"
            db.commit()
            publish_update(
                submission.id,
                {
                    "submission_id": submission.id,
                    "verdict": "RE",
                    "passed": 0,
                    "total": 0,
                    "message": submission.message,
                    "test_results": [],
                },
            )
    finally:
        if submission_dir and os.path.exists(submission_dir):
            shutil.rmtree(submission_dir, ignore_errors=True)
        db.close()