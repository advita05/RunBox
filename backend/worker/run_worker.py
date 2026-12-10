import os
import sys

from redis import Redis
from rq import Queue, SimpleWorker, Worker
from rq.timeouts import TimerDeathPenalty

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
API_DIR = os.path.join(ROOT_DIR, "api")
WORKER_DIR = os.path.dirname(os.path.abspath(__file__))

for path in (API_DIR, WORKER_DIR):
    if path not in sys.path:
        sys.path.insert(0, path)


class WindowsSimpleWorker(SimpleWorker):
    death_penalty_class = TimerDeathPenalty


if __name__ == "__main__":
    redis_url = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
    conn = Redis.from_url(redis_url)
    queue = Queue("runbox", connection=conn)
    worker_cls = WindowsSimpleWorker if sys.platform == "win32" else Worker
    worker = worker_cls([queue], connection=conn)
    print("RunBox RQ worker listening on queue 'runbox'...", flush=True)
    worker.work()