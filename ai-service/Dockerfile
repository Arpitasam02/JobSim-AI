FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --default-timeout=100 --retries 10 -r requirements.txt
COPY app ./app
EXPOSE 8000
# Render binds web services to the port it assigns (10000 by default) and passes
# it as $PORT; locally $PORT is unset so we fall back to 8000. `exec` keeps
# uvicorn as PID 1 so Render's stop signals reach it directly.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]