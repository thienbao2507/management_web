from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import ProgrammingError
from app.core.config import settings
from app.api.v1.projects import router as projects_router
from app.api.v1.tasks import router as tasks_router
from app.api.v1.resources import router as resources_router
from app.api.v1.whiteboards import router as whiteboards_router
from app.api.v1.user_avatar import router as user_avatar_router
from app.api.v1.users import router as users_router
from app.api.v1.project_workspace import router as project_workspace_router
from app.api.v1.workspaces import router as workspaces_router
from app.api.v1.auth import router as auth_router
from app.api.v1.feedback import router as feedback_router
from app.api.v1.user_background import router as user_background_router
from app.api.v1.admin import admin_feedback_router, router as admin_router
from app.api.v1.research import router as research_router
from app.api.v1.timetable import router as timetable_router

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
)

# Set all CORS enabled origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routers
app.include_router(projects_router, prefix=settings.API_V1_STR)
app.include_router(tasks_router, prefix=settings.API_V1_STR)
app.include_router(resources_router, prefix=settings.API_V1_STR)
app.include_router(whiteboards_router, prefix=settings.API_V1_STR)
app.include_router(user_avatar_router, prefix=settings.API_V1_STR)
app.include_router(users_router, prefix=settings.API_V1_STR)
app.include_router(project_workspace_router, prefix=settings.API_V1_STR)
app.include_router(workspaces_router, prefix=settings.API_V1_STR)
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(feedback_router, prefix=settings.API_V1_STR)
app.include_router(user_background_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)
app.include_router(admin_feedback_router, prefix=settings.API_V1_STR)
app.include_router(research_router, prefix=settings.API_V1_STR)
app.include_router(timetable_router, prefix=settings.API_V1_STR)


@app.exception_handler(ProgrammingError)
async def database_programming_error(request, error: ProgrammingError):
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "timetable_" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Thời khóa biểu chưa sẵn sàng cho đến khi migration cơ sở dữ liệu được áp dụng."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "research_" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Research Hub is not available until the database migration is applied."
        })
    if getattr(error.orig, "pgcode", None) == "42P01" and "whiteboards" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Whiteboards are not available until the database migration is applied."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "user_backgrounds" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Custom backgrounds are not available until the database migration is applied."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "user_avatars" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Custom avatars are not available until the database migration is applied."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "auth_" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Authentication is temporarily unavailable. Please contact the administrator."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and any(
        name in (error.statement or "")
        for name in ("workspaces", "workspace_id")
    ):
        return JSONResponse(status_code=503, content={
            "detail": "Workspace schema is not ready. A separately approved database migration is required."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and "request_users" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Feedback is awaiting its database migration. Please contact the workspace administrator."
        })
    if getattr(error.orig, "pgcode", None) in {"42P01", "42703"} and any(name in (error.statement or "") for name in ("users", "project_memberships", "assignee_id")):
        return JSONResponse(status_code=503, content={"detail": "User integration schema is not ready. A separately approved database migration is required."})
    if getattr(error.orig, "pgcode", None) == "42P01" and "project_resources" in (error.statement or ""):
        return JSONResponse(status_code=503, content={
            "detail": "Project Resources is awaiting its database migration. Please contact the workspace administrator."
        })
    return JSONResponse(status_code=500, content={"detail": "A database error occurred."})

@app.get("/health", tags=["system"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "database": "Neon PostgreSQL (Connected)",
    }

@app.get("/", tags=["system"])
def root():
    return {
        "message": "Welcome to Management Web Project Command Center API",
        "docs": f"{settings.API_V1_STR}/docs",
    }
