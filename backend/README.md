# Curiosity Python Backend (FastAPI + LangGraph + MongoDB Atlas + Groq)

This directory contains the standalone Python backend for **Curiosity**. It preserves 100% compatibility with the existing Next.js frontend, all 23 visual slide blocks, authentication, quizzes, `+5 / -1` server-side coin rewards, and collectible characters (`Curio`, `Fynix`, `Ollie`, `Mochi`, `Pip`, `Bloop`).

## Requirements

- **Python 3.12** (also compatible with Python 3.11)
- **MongoDB Atlas** cluster (or local MongoDB 7+)
- **Groq API key** (optional for local smoke testing; Wikipedia grounding fallback works when unset)

## Windows PowerShell Setup

Open PowerShell in the project root, then run:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend\.env` and fill in your credentials (never commit `.env`):

```env
ENVIRONMENT=development
APP_ORIGIN=http://localhost:3000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SESSION_SECRET=<generate-with-python-secrets-token-urlsafe-32>
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=curiosity
MONGODB_VECTOR_INDEX=concept_embedding_index
GROQ_API_KEY=<your-groq-api-key>
GROQ_BASE_URL=https://api.groq.com/openai/v1
GROQ_MODELS=llama-3.3-70b-versatile,qwen/qwen3-32b
LANGGRAPH_CHECKPOINT_ENABLED=true
```

Generate a strong `SESSION_SECRET` in PowerShell:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

## Run the FastAPI Server

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify health:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
```

API docs are available at `http://127.0.0.1:8000/docs`.

## Connect the Next.js Frontend

In the project root `.env.local`, add:

```env
PYTHON_BACKEND_URL=http://127.0.0.1:8000
```

Leave `PYTHON_BACKEND_URL` blank to keep using the built-in Next.js TypeScript backend. Restart `npm run dev` after changing `.env.local`.

## Migrate Existing Local Rewards (`.data/rewards.json`)

Preview first (no database writes):

```powershell
python -m app.scripts.migrate_rewards_json --source ..\.data\rewards.json --dry-run
```

Run idempotent migration:

```powershell
python -m app.scripts.migrate_rewards_json --source ..\.data\rewards.json
```

The script safely skips users whose MongoDB record already has a higher `lifetime_coins_earned` and deduplicates ledger entries using the unique `(user_id, question_key)` index.

## Optional MongoDB Atlas Vector Search Index

The Recommendation Agent automatically queries Atlas Vector Search when `concept_catalog` documents include embeddings and falls back cleanly to catalog ranking otherwise. Create this Search Index on collection `concept_catalog` with name `concept_embedding_index`:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1536,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "subject"
    },
    {
      "type": "filter",
      "path": "difficulty"
    }
  ]
}
```

## Run Tests

Pure core logic tests (stdlib `unittest`):

```powershell
python -m unittest discover -s tests -p "test_core_logic.py" -v
```

Full API integration suite (requires `pip install -r requirements.txt` and `pytest`):

```powershell
pytest tests -v
```
