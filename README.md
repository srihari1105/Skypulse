# SkyPulse

Phase 1 scaffold for an Autonomous Drone Fleet Mission Planning Simulator. No dashboard or drone algorithms are included yet.

## Prerequisites

Node.js and npm, Python, and Git. This setup was created with Node 24 and Python 3.11.

## Backend (Windows PowerShell)

Open a terminal in the SkyPulse folder:

```powershell
cd backend
py -3.11 -m venv .venv311
.\.venv311\Scripts\python.exe -m pip install -r requirements.txt
.\.venv311\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is at http://127.0.0.1:8000. Interactive docs: http://127.0.0.1:8000/docs.

## Frontend

Open a second terminal in the SkyPulse folder:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Visit http://localhost:5173. The placeholder should show Backend health: Connected when both servers are running.

## Verify

In another PowerShell terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
cd frontend
npm.cmd run build
```

Health returns status ok. Ctrl+C in each server terminal stops it.

CORS permits the local Vite origins localhost:5173 and 127.0.0.1:5173. Vite uses a strict port so a different port requires updating the backend CORS list. The frontend calls the local API on port 8000.

## Structure

- frontend/: React, Vite, and Tailwind CSS
- backend/: FastAPI app, requirements, and local virtual environment
- .gitignore: excludes dependencies, build output, caches, and environment files

