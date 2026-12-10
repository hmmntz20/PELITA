import os
import tempfile
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from faster_whisper import WhisperModel

MODEL_NAME = os.getenv("WHISPER_MODEL", "medium")
CPU_THREADS = int(os.getenv("WHISPER_CPU_THREADS", "8"))
DEFAULT_LANG = os.getenv("WHISPER_LANGUAGE", "id")

app = FastAPI(title="PELITA Faster-Whisper STT")

print(f"[PELITA-STT] Loading Faster-Whisper model '{MODEL_NAME}' on CPU (int8, threads={CPU_THREADS})...")
model = WhisperModel(
    MODEL_NAME,
    device="cpu",
    compute_type="int8",
    cpu_threads=CPU_THREADS,
)
print("[PELITA-STT] Model loaded and ready.")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "device": "cpu",
        "compute_type": "int8",
    }


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: str = Form(default=DEFAULT_LANG),
):
    suffix = os.path.splitext(file.filename or "audio.webm")[1] or ".webm"
    tmp_path = None

    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Empty audio file.")

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        lang_param = None if language.lower() == "auto" else language
        segments, info = model.transcribe(
            tmp_path,
            language=lang_param,
            beam_size=5,
            vad_filter=True,
        )

        transcript = " ".join(seg.text.strip() for seg in segments).strip()

        return {
            "text": transcript,
            "language": info.language,
            "languageProbability": round(info.language_probability, 3),
            "duration": round(info.duration, 2),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass