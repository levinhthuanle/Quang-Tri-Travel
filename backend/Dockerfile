# syntax=docker/dockerfile:1.7
# FastAPI backend (Python 3.12, uv). Same image runs migrations (alembic), the API (uvicorn) and the CLI.
FROM python:3.12-slim-bookworm AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /usr/local/bin/uv
WORKDIR /app

# Optional extras, space separated (e.g. EXTRAS=aicore for the SAP AI Core client used in local assistant testing).
ARG EXTRAS=""

# Dependencies first (cached layer), then the application code.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project $(for extra in $EXTRAS; do printf -- "--extra %s " "$extra"; done)
COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY music ./music
RUN uv sync --frozen --no-dev $(for extra in $EXTRAS; do printf -- "--extra %s " "$extra"; done)

RUN useradd --system --uid 1001 api && mkdir -p /app/.media-cache /app/uploads /app/.embedding-cache && chown -R api /app
USER api
ENV PATH="/app/.venv/bin:$PATH" EMBEDDING_CACHE_DIR=/app/.embedding-cache HF_HOME=/app/.embedding-cache/hf
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health').status==200 else 1)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
