#!/usr/bin/env python3
"""
Servidor local de Taula de dramaturg (PWA + Motor TTS en català).
Suporta DOS motors:
  1. 'piper' (Local instantani, 100% offline): models ONNX catalans de la UPC (Ona i Pau).
  2. 'edge'  (Estudi al núvol): Microsoft Edge Neural (Joana i Enric) amb síntesi paral·lela per escena.
Inclou caché SHA-256 en disc i endpoint /api/tts/scene per pre-carregar tota una escena d'un sol cop.
"""
import asyncio
import base64
import hashlib
import io
import json
import os
import sys
import threading
import wave
from concurrent.futures import ThreadPoolExecutor
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import edge_tts

try:
    from piper_tts.config import SynthesisConfig
    from piper_tts.voice import PiperVoice
    PIPER_IMPORT_OK = True
except Exception:
    try:
        from piper.config import SynthesisConfig  # type: ignore
        from piper.voice import PiperVoice  # type: ignore
        PIPER_IMPORT_OK = True
    except Exception:
        PIPER_IMPORT_OK = False

APP_DIR = Path(__file__).resolve().parent
DIST_DIR = APP_DIR / "dist"
CACHE_DIR = APP_DIR / ".tts-cache"
PIPER_DIR = APP_DIR / ".piper-models"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
PORT = int(os.environ.get("TAULA_PORT", "41735"))

# Catàleg unificat de veus (Català: 3 femenines + 3 masculines; més Castellà i Anglès)
VOICE_PRESETS = {
    # Català — Veus femenines
    "ca-joana": {
        "edge_voice": "ca-ES-JoanaNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": "ca_ES-upc_ona-medium.onnx",
        "piper_length": 1.00,
        "label": "Joana / Ona (Femenina · Estàndard)",
        "gender": "female",
        "lang": "ca",
    },
    "ca-alba": {
        "edge_voice": "ca-ES-JoanaNeural",
        "pitch": "-22Hz",
        "rate": "-5%",
        "piper_model": "ca_ES-upc_ona-medium.onnx",
        "piper_length": 1.12,
        "label": "Alba (Femenina · Pausada / madura)",
        "gender": "female",
        "lang": "ca",
    },
    "ca-laia": {
        "edge_voice": "ca-ES-JoanaNeural",
        "pitch": "+18Hz",
        "rate": "+5%",
        "piper_model": "ca_ES-upc_ona-medium.onnx",
        "piper_length": 0.90,
        "label": "Laia (Femenina · Àgil / jove)",
        "gender": "female",
        "lang": "ca",
    },
    # Català — Veus masculines
    "ca-enric": {
        "edge_voice": "ca-ES-EnricNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": "ca_ES-upc_pau-x_low.onnx",
        "piper_length": 1.00,
        "label": "Enric / Pau (Masculina · Estàndard)",
        "gender": "male",
        "lang": "ca",
    },
    "ca-oriol": {
        "edge_voice": "ca-ES-EnricNeural",
        "pitch": "-20Hz",
        "rate": "-6%",
        "piper_model": "ca_ES-upc_pau-x_low.onnx",
        "piper_length": 1.13,
        "label": "Oriol (Masculina · Pausada / greu)",
        "gender": "male",
        "lang": "ca",
    },
    "ca-pau": {
        "edge_voice": "ca-ES-EnricNeural",
        "pitch": "+16Hz",
        "rate": "+6%",
        "piper_model": "ca_ES-upc_pau-x_low.onnx",
        "piper_length": 0.90,
        "label": "Pau (Masculina · Àgil / jove)",
        "gender": "male",
        "lang": "ca",
    },
    # Castellà
    "es-elvira": {
        "edge_voice": "es-ES-ElviraNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Elvira (Femenina · Castellà)",
        "gender": "female",
        "lang": "es",
    },
    "es-ximena": {
        "edge_voice": "es-ES-XimenaNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Ximena (Femenina · Castellà)",
        "gender": "female",
        "lang": "es",
    },
    "es-alvaro": {
        "edge_voice": "es-ES-AlvaroNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Álvaro (Masculina · Castellà)",
        "gender": "male",
        "lang": "es",
    },
    # Anglès
    "en-sonia": {
        "edge_voice": "en-GB-SoniaNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Sonia (Female · English)",
        "gender": "female",
        "lang": "en",
    },
    "en-ryan": {
        "edge_voice": "en-GB-RyanNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Ryan (Male · English)",
        "gender": "male",
        "lang": "en",
    },
    "en-thomas": {
        "edge_voice": "en-GB-ThomasNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "piper_model": None,
        "piper_length": 1.0,
        "label": "Thomas (Male · English)",
        "gender": "male",
        "lang": "en",
    },
}

_piper_voices = {}
_piper_lock = threading.Lock()
_executor = ThreadPoolExecutor(max_workers=4)


def piper_available() -> bool:
    if not PIPER_IMPORT_OK:
        return False
    return (PIPER_DIR / "ca_ES-upc_ona-medium.onnx").exists() and (
        PIPER_DIR / "ca_ES-upc_pau-x_low.onnx"
    ).exists()


def get_piper_voice(model_filename: str):
    with _piper_lock:
        if model_filename not in _piper_voices:
            model_path = PIPER_DIR / model_filename
            _piper_voices[model_filename] = PiperVoice.load(str(model_path))
        return _piper_voices[model_filename]


def warmup_piper():
    if piper_available():
        try:
            get_piper_voice("ca_ES-upc_ona-medium.onnx")
            get_piper_voice("ca_ES-upc_pau-x_low.onnx")
        except Exception as e:
            print("Avís warmup Piper:", e, file=sys.stderr)


def combine_percent(base_str: str, extra_pct: int) -> str:
    base_val = int(base_str.replace("%", "").replace("+", ""))
    total = max(-40, min(50, base_val + extra_pct))
    return f"{total:+d}%"


def synthesize_piper_wav(text: str, voice_id: str, speed_pct: int = 0) -> tuple[bytes, float]:
    preset = VOICE_PRESETS.get(voice_id, VOICE_PRESETS["ca-joana"])
    model_file = preset.get("piper_model") or "ca_ES-upc_ona-medium.onnx"
    # Higher speed_pct => smaller length_scale
    base_len = float(preset.get("piper_length", 1.0))
    speed_factor = max(0.6, min(1.5, 1.0 + (speed_pct / 100.0)))
    length_scale = round(base_len / speed_factor, 3)

    cache_key = hashlib.sha256(f"piper|{model_file}|{length_scale}|{text}".encode("utf-8")).hexdigest()
    cache_file = CACHE_DIR / f"{cache_key}.wav"
    if cache_file.exists():
        raw = cache_file.read_bytes()
        with wave.open(io.BytesIO(raw), "rb") as wf:
            dur = wf.getnframes() / float(wf.getframerate() or 22050)
        return raw, round(dur, 2)

    voice = get_piper_voice(model_file)
    buf = io.BytesIO()
    syn_cfg = SynthesisConfig(length_scale=length_scale)
    with wave.open(buf, "wb") as wf:
        voice.synthesize_wav(text, wf, syn_config=syn_cfg)
    raw = buf.getvalue()
    with wave.open(io.BytesIO(raw), "rb") as wf:
        dur = wf.getnframes() / float(wf.getframerate() or 22050)
    try:
        cache_file.write_bytes(raw)
    except OSError:
        pass
    return raw, round(dur, 2)


async def synthesize_edge_mp3(text: str, voice_id: str, speed_pct: int = 0) -> tuple[bytes, float]:
    preset = VOICE_PRESETS.get(voice_id, VOICE_PRESETS["ca-joana"])
    rate = combine_percent(preset["rate"], speed_pct)
    pitch = preset["pitch"]
    voice_name = preset["edge_voice"]

    cache_key = hashlib.sha256(f"edge|{voice_name}|{pitch}|{rate}|{text}".encode("utf-8")).hexdigest()
    cache_file = CACHE_DIR / f"{cache_key}.mp3"
    if cache_file.exists():
        raw = cache_file.read_bytes()
        # Edge MP3 is 48kbps (~6000 bytes/sec)
        return raw, round(len(raw) / 6000.0, 2)

    comm = edge_tts.Communicate(text=text, voice=voice_name, rate=rate, pitch=pitch)
    chunks = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            chunks.extend(chunk["data"])

    raw = bytes(chunks)
    if raw:
        try:
            cache_file.write_bytes(raw)
        except OSError:
            pass
    return raw, round(len(raw) / 6000.0, 2)


async def synthesize_item(text: str, voice_id: str, speed_pct: int, engine: str) -> tuple[bytes, str, float]:
    preset = VOICE_PRESETS.get(voice_id, VOICE_PRESETS["ca-joana"])
    use_piper = engine == "piper" and piper_available() and preset.get("piper_model") is not None
    if use_piper:
        loop = asyncio.get_running_loop()
        raw, dur = await loop.run_in_executor(_executor, synthesize_piper_wav, text, voice_id, speed_pct)
        return raw, "audio/wav", dur
    raw, dur = await synthesize_edge_mp3(text, voice_id, speed_pct)
    return raw, "audio/mpeg", dur


async def synthesize_scene_batch(items: list[dict], speed_pct: int, engine: str) -> list[dict]:
    sem = asyncio.Semaphore(6)

    async def work(it: dict) -> dict:
        block_id = str(it.get("blockId", ""))
        text = str(it.get("text", "")).strip()
        voice_id = str(it.get("voiceId", "ca-joana"))
        if not text:
            return {"blockId": block_id, "mime": "audio/wav", "duration": 0.0, "audioBase64": ""}
        async with sem:
            raw, mime, dur = await synthesize_item(text, voice_id, speed_pct, engine)
            return {
                "blockId": block_id,
                "mime": mime,
                "duration": dur,
                "audioBase64": base64.b64encode(raw).decode("ascii"),
            }

    return list(await asyncio.gather(*(work(it) for it in items)))


class TaulaHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format, *args):
        pass

    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/tts/health":
            payload = json.dumps(
                {
                    "ok": True,
                    "piperReady": piper_available(),
                    "edgeReady": True,
                    "voices": [
                        {"id": vid, "label": v["label"], "gender": v["gender"], "lang": v["lang"]}
                        for vid, v in VOICE_PRESETS.items()
                    ],
                }
            ).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        super().do_GET()

    def do_POST(self):
        if self.path not in ("/api/tts", "/api/tts/scene"):
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length)
            body = json.loads(raw_body.decode("utf-8"))

            if self.path == "/api/tts":
                text = str(body.get("text", "")).strip()
                voice_id = str(body.get("voiceId", "ca-joana"))
                speed_pct = int(body.get("speedPct", 0))
                engine = str(body.get("engine", "piper"))
                if not text:
                    self.send_error(HTTPStatus.BAD_REQUEST, "Text buit")
                    return
                audio, mime, _dur = asyncio.run(synthesize_item(text, voice_id, speed_pct, engine))
                self.send_response(HTTPStatus.OK)
                self._send_cors()
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(audio)))
                self.end_headers()
                self.wfile.write(audio)
                return

            # Batch parallel scene synthesis (/api/tts/scene)
            items = body.get("items", [])
            speed_pct = int(body.get("speedPct", 0))
            engine = str(body.get("engine", "piper"))
            results = asyncio.run(synthesize_scene_batch(items, speed_pct, engine))
            total_dur = round(sum(r["duration"] for r in results), 2)
            payload = json.dumps({"items": results, "totalDuration": total_dur, "engineUsed": engine}).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as exc:
            err = json.dumps({"error": str(exc)}).encode("utf-8")
            self.send_response(HTTPStatus.INTERNAL_SERVER_ERROR)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)


def main():
    if not DIST_DIR.exists():
        print(f"ERROR: No existeix {DIST_DIR}. Executa 'npm run build'.", file=sys.stderr)
        sys.exit(1)
    # Precarrega els models locals Piper en segon pla en arrencar
    threading.Thread(target=warmup_piper, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), TaulaHandler)
    print(f"Taula de dramaturg (PWA + Piper Local + Edge Paral·lel) escoltant a http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
