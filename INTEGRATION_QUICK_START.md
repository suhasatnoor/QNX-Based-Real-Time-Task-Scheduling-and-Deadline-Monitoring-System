# Integrated QNX Scheduler Dashboard — Quick Start

This bundle contains your original Antigravity React dashboard plus an optional
Windows-host bridge for importing completed run logs directly from QNX VM `vm1`.

## Dashboard location

Open PowerShell in this folder (the folder containing `package.json`):

```powershell
npm install
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`.

## Start the local bridge

Open a second PowerShell in this same folder:

```powershell
py -3 backend\server.py --host 0.0.0.0 --port 8787
```

The dashboard's top bar should report `BRIDGE API: ONLINE`.

## QNX side

Your QNX VM currently uses `192.168.126.129`. Your Windows VMnet8 host address
was shown as `192.168.126.1` in the successful PowerShell network test.

Follow `docs\QNX_BRIDGE_SETUP.md` to add `qnx-source-patch\qnx_bridge_upload.c`
and `.h` to your Momentics project, then call the helper after the scheduler
closes `scheduler_log.csv`.

The QNX program will upload the completed CSV to the Windows bridge. The
dashboard polls the bridge and imports a new valid run automatically.

## Important distinction

- `BRIDGE API: ONLINE` means the Windows relay service is reachable.
- `MODE: QNX LOG DATA` means a CSV run was imported and validated.
- This is completed-run CSV transfer, not live kernel telemetry or a debugger
  connection.
- Keep the bridge restricted to your private VMnet8 network. Do not expose it
  to the public internet.

Detailed instructions: `docs\QNX_BRIDGE_SETUP.md`.
