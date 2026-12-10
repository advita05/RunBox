# RunBox – Online Code Judge Platform

RunBox is a full-stack online code judge platform where users can browse coding problems, write and submit solutions in **Python**, **C++**, and **Java**, and receive live verdicts powered by Redis/RQ workers and isolated Docker sandboxes.

## Features

- **Multi-language Code Execution**: Supports Python 3.12, C++17 (`g++`), and Java 21 (`javac` / `java`).
- **Async Queue & Worker**: Uses Redis and RQ (`WindowsSimpleWorker` on Windows) so `/submit` queues jobs immediately without blocking API requests.
- **Docker-Isolated Sandboxes**: Runs each submission in an isolated, resource-limited container (`--network none`, `--memory 256m`, `--cpus 1`, `--pids-limit 64`, `--cap-drop ALL`, non-root user) with per-test-case runtime & verdict breakdown.
- **Live WebSocket Verdicts**: Streams real-time judging status over WebSockets via Redis Pub/Sub with automatic HTTP polling fallback.
- **AI Hints**: Progressive contextual hints via Gemini or OpenAI (with a built-in code-aware fallback when no API key is configured).
- **Plagiarism Detection**: Token-normalized 5-gram Jaccard similarity checks across accepted submissions.
- **Admin Panel**: Role-protected `/admin` dashboard to view platform stats, create/edit/delete problems and PostgreSQL test cases, and manage user roles.

## Folder Structure

```text
RunBox/
├── backend/
│   ├── api/
│   │   ├── main.py                  # FastAPI routes & WebSocket endpoint
│   │   ├── database.py              # SQLAlchemy engine & session setup
│   │   ├── models.py                # SQLAlchemy ORM models
│   │   ├── schemas.py               # Pydantic request schemas
│   │   ├── services/
│   │   │   ├── ai_hints.py          # LLM / fallback hint generation
│   │   │   └── plagiarism.py        # Token k-gram similarity engine
│   │   └── scripts/
│   │       ├── init_db.py           # Create database tables
│   │       └── make_admin.py        # Promote a user to admin
│   ├── worker/
│   │   ├── docker_judge.py          # Docker sandbox execution & per-test breakdown
│   │   ├── tasks.py                 # RQ job runner + Redis Pub/Sub publisher
│   │   └── run_worker.py            # Windows/POSIX RQ worker entrypoint
│   ├── sandbox/
│   │   ├── Dockerfile.python        # Python 3.12 sandbox image
│   │   ├── Dockerfile.cpp           # C++17 (GCC 13) sandbox image
│   │   └── Dockerfile.java          # Java 21 sandbox image
│   └── problems/                    # Optional local problem JSON files
├── frontend/                        # React 19 + TypeScript + Vite + Monaco UI
└── docker-compose.yml               # Redis service
```

## Setup & Running

### 1. Database & Python Environment
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy psycopg2-binary python-jose bcrypt pydantic[email] redis rq websockets httpx
.\venv\Scripts\python.exe backend/api/scripts/init_db.py
.\venv\Scripts\python.exe backend/api/scripts/make_admin.py <your_username>
```

### 2. Redis & Docker Sandbox Images
```powershell
docker compose up -d redis
cd backend\sandbox
docker build -f Dockerfile.python -t runbox-python .
docker build -f Dockerfile.cpp -t runbox-cpp .
docker build -f Dockerfile.java -t runbox-java .
```

### 3. Start API, Worker & Frontend (3 Terminals)
```powershell
# Terminal 1 (from backend/api/)
..\..\venv\Scripts\uvicorn.exe main:app --reload --port 8000

# Terminal 2 (from backend/worker/)
..\..\venv\Scripts\python.exe run_worker.py

# Terminal 3 (from frontend/)
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
