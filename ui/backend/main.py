import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ui.backend.routers import health, videos, jobs, results, evaluation, config

app = FastAPI(title="Katomaran Visitor Counter API", version="0.1.0")

# Allow CORS for local development (Vite dev server runs on http://localhost:5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router, prefix="/api")
app.include_router(videos.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(results.router, prefix="/api")
app.include_router(evaluation.router, prefix="/api")
app.include_router(config.router, prefix="/api")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
