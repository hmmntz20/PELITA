FROM python:3.11-slim

WORKDIR /app

# ffmpeg dibutuhkan agar format .webm (browser voice note), .m4a, .mp3, .ogg selalu terbaca lancar
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir \
    faster-whisper \
    fastapi \
    uvicorn \
    python-multipart

COPY app.py .

EXPOSE 8000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]