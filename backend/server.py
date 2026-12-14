#!/usr/bin/env python3
"""Local bridge that receives completed QNX scheduler CSV logs.

No third-party packages are required. The service is intended for a private
VMware host-only/NAT development network, not public exposure.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
import tempfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


REQUIRED_COLUMNS = {
    "task_name",
    "job_id",
    "scheduled_release_ns",
    "actual_start_ns",
    "finish_ns",
    "deadline_ns",
    "deadline_missed",
}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class BridgeState:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.csv_path = self.data_dir / "latest_qnx_scheduler.csv"
        self.meta_path = self.data_dir / "latest_qnx_scheduler.json"

    def latest(self) -> dict:
        if not self.csv_path.exists() or not self.meta_path.exists():
            return {"available": False}
        try:
            metadata = json.loads(self.meta_path.read_text(encoding="utf-8"))
            csv_text = self.csv_path.read_text(encoding="utf-8-sig")
            return {
                "available": True,
                **metadata,
                "csv_text": csv_text,
            }
        except (OSError, json.JSONDecodeError):
            return {"available": False, "error": "Latest log metadata could not be read."}

    def save_csv(self, filename: str, csv_bytes: bytes) -> dict:
        text = csv_bytes.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        headers = {str(h).strip().lower() for h in (reader.fieldnames or [])}
        missing = sorted(REQUIRED_COLUMNS - headers)
        if missing:
            raise ValueError("CSV is missing required columns: " + ", ".join(missing))

        rows = list(reader)
        if not rows:
            raise ValueError("CSV has a header but no job records.")

        digest = hashlib.sha256(csv_bytes).hexdigest()
        safe_filename = Path(filename).name.strip()
        safe_filename = re.sub(r"[^A-Za-z0-9._-]+", "_", safe_filename)
        if not safe_filename:
            safe_filename = "scheduler_log.csv"

        # Atomic replacement prevents the dashboard reading a partially written file.
        with tempfile.NamedTemporaryFile(
            mode="wb", dir=self.data_dir, delete=False, prefix=".upload-", suffix=".tmp"
        ) as tmp:
            tmp.write(csv_bytes)
            tmp_path = Path(tmp.name)

        os.replace(tmp_path, self.csv_path)

        metadata = {
            "filename": safe_filename,
            "uploaded_at": utc_now(),
            "sha256": digest,
            "row_count": len(rows),
        }
        meta_tmp = self.meta_path.with_suffix(".tmp")
        meta_tmp.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        os.replace(meta_tmp, self.meta_path)
        return metadata


def make_handler(state: BridgeState):
    class BridgeHandler(BaseHTTPRequestHandler):
        server_version = "QNX-Scheduler-Bridge/1.0"

        def _send_json(self, status: int, payload: dict) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-File-Name")
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self) -> None:
            self._send_json(200, {"ok": True})

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path == "/api/health":
                latest = state.latest()
                self._send_json(200, {
                    "status": "ok",
                    "service": "qnx-scheduler-bridge",
                    "latest_available": latest.get("available", False),
                })
                return
            if path == "/api/latest":
                self._send_json(200, state.latest())
                return
            self._send_json(404, {"ok": False, "error": "Not found"})

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            if path != "/api/upload":
                self._send_json(404, {"ok": False, "error": "Not found"})
                return

            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
                return

            if content_length <= 0:
                self._send_json(400, {"ok": False, "error": "Empty request body"})
                return
            if content_length > MAX_UPLOAD_BYTES:
                self._send_json(413, {"ok": False, "error": "Upload exceeds 25 MB limit"})
                return

            body = self.rfile.read(content_length)
            if len(body) != content_length:
                self._send_json(400, {"ok": False, "error": "Incomplete request body"})
                return

            filename = self.headers.get("X-File-Name", "scheduler_log.csv")
            try:
                metadata = state.save_csv(filename, body)
            except (UnicodeDecodeError, csv.Error, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
                return
            except OSError as exc:
                self._send_json(500, {"ok": False, "error": f"Could not save CSV: {exc}"})
                return

            self._send_json(201, {"ok": True, **metadata})

        def log_message(self, fmt: str, *args) -> None:
            print(f"[{utc_now()}] {self.client_address[0]} - {fmt % args}")

    return BridgeHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="QNX scheduler CSV bridge")
    parser.add_argument("--host", default="0.0.0.0",
                        help="Bind address (default: 0.0.0.0 for VMware VMnet8)")
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--data-dir", default=str(Path(__file__).parent / "data"))
    args = parser.parse_args()

    state = BridgeState(Path(args.data_dir))
    server = ThreadingHTTPServer((args.host, args.port), make_handler(state))
    print("QNX Scheduler Bridge")
    print(f"Listening on {args.host}:{args.port}")
    print(f"Data directory: {state.data_dir.resolve()}")
    print("POST /api/upload  - receive CSV from the QNX VM")
    print("GET  /api/latest  - serve latest CSV to the dashboard")
    print("GET  /api/health  - health check")
    print("Press Ctrl+C to stop.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping QNX Scheduler Bridge...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
