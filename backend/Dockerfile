# Multi-stage build for RunBound Backend
FROM python:3.11-slim as builder

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies
COPY requirements_firebase.txt .
RUN pip install --no-cache-dir --user -r requirements_firebase.txt

# Production stage
FROM python:3.11-slim

WORKDIR /app

# Copy Python packages from builder
COPY --from=builder /root/.local /root/.local

# Copy application code
COPY server_firebase.py .
COPY .env* ./

# Make sure scripts in .local are usable
ENV PATH=/root/.local/bin:$PATH

# Expose port (Cloud Run uses PORT env variable)
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8080/api/health')"

# Run the application
CMD exec uvicorn server_firebase:app --host 0.0.0.0 --port ${PORT:-8080}
