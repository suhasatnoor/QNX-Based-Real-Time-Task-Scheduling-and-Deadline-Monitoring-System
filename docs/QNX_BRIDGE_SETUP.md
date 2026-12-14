# QNX VM → Windows Bridge → React Dashboard

This integration adds an optional local bridge. It sends a completed `scheduler_log.csv`
from the QNX VM to the Windows host and lets the existing React dashboard import the
new CSV automatically.

## Data path

```text
QNX scheduler process (vm1: 192.168.126.129)
    |
    | HTTP POST scheduler_log.csv
    v
Windows VMnet8 host address (192.168.126.1:8787)
    |
    v
Python standard-library bridge (backend/server.py)
    |
    | GET /api/latest through the Vite proxy
    v
React dashboard (localhost:5173)
```

This is a **completed-run CSV relay**, not live thread telemetry and not a live
QNX kernel/debugger connection. The bridge imports a run after the scheduler exits.

## 1. Start the Windows bridge

Open PowerShell in the extracted `qnx-scheduler-dashboard` directory:

```powershell
py -3 backend\server.py --host 0.0.0.0 --port 8787
```

The bridge uses only Python's standard library; no `pip install` is required.
Keep this terminal open.

Expected message:

```text
QNX Scheduler Bridge
Listening on 0.0.0.0:8787
POST /api/upload  - receive CSV from the QNX VM
GET  /api/latest  - serve latest CSV to the dashboard
GET  /api/health  - health check
```

The bridge saves the latest upload under `backend\data\latest_qnx_scheduler.csv`.

### Windows Firewall

If the QNX VM cannot reach port 8787, open **PowerShell as Administrator** and
add a firewall rule scoped to the VMware VMnet8 subnet:

```powershell
New-NetFirewallRule `
  -DisplayName "QNX Scheduler CSV Bridge 8787" `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort 8787 `
  -RemoteAddress 192.168.126.0/24 `
  -Action Allow `
  -Profile Any
```

Remove it later with:

```powershell
Remove-NetFirewallRule -DisplayName "QNX Scheduler CSV Bridge 8787"
```

The rule is restricted to `192.168.126.0/24`; do not expose this unauthenticated
development bridge to the public internet.

## 2. Start the React dashboard

Open a second PowerShell window in the same frontend directory:

```powershell
npm install
npm run dev
```

Open the Vite URL printed by the command, normally:

```text
http://localhost:5173
```

The top bar should show `BRIDGE API: ONLINE`. This means the local bridge API
is reachable; it does **not** mean the QNX VM is continuously connected.

The frontend polls the bridge every 2.5 seconds. When a new valid CSV is posted,
it imports it into the existing dashboard data provider. The user can still use
the manual CSV/JSON importer and simulation scenarios.

## 3. Add the upload helper to the QNX Momentics project

The directory `qnx-source-patch` contains:

- `qnx_bridge_upload.h`
- `qnx_bridge_upload.c`

Copy these files into your QNX project:
- `qnx_bridge_upload.h` → `include`
- `qnx_bridge_upload.c` → `src`

In Momentics, use **File → Refresh** if the files were copied outside the IDE.
Alternatively, create the files inside Momentics and paste their contents.

At the top of `src/main.c`, add:

```c
#include "../include/qnx_bridge_upload.h"
```

Add a flag near the start of `main()`:

```c
int upload_enabled = 0;
```

Replace the current argument parsing block with a loop that supports both
`--overload` and `--upload`:

```c
int overload_mode = 0;
int upload_enabled = 0;
int argi;

for (argi = 1; argi < argc; argi++)
{
    if (strcmp(argv[argi], "--overload") == 0)
        overload_mode = 1;
    else if (strcmp(argv[argi], "--upload") == 0)
        upload_enabled = 1;
    else if (strcmp(argv[argi], "--help") == 0)
    {
        printf("Usage: %s [--overload] [--upload]\\n", argv[0]);
        return EXIT_SUCCESS;
    }
    else
    {
        printf("Unknown option: %s\\n", argv[argi]);
        printf("Usage: %s [--overload] [--upload]\\n", argv[0]);
        return EXIT_FAILURE;
    }
}
```

If the original `main()` already declares `int overload_mode`, remove that old
declaration when inserting the replacement block. Do not leave duplicate
`upload_enabled` or `overload_mode` declarations.

After the program closes `scheduler_log.csv` and sets `log_file = NULL`, but
before `return EXIT_SUCCESS;`, add:

```c
if (upload_enabled)
{
    printf("Uploading scheduler_log.csv to Windows bridge...\\n");

    if (qnx_bridge_upload_csv("192.168.126.1", 8787,
                              "scheduler_log.csv") == 0)
    {
        printf("QNX CSV bridge upload: SUCCESS\\n");
    }
    else
    {
        printf("QNX CSV bridge upload: FAILED\\n");
    }
}
```

`192.168.126.1` is the Windows host address reported as `SourceAddress` by
your successful `Test-NetConnection` test. If VMnet8 assigns a different host
address later, update this value.

Save all files and build the project in Momentics. If the linker reports
unresolved socket symbols, share the exact error text before changing linker
options; do not guess a library flag.

## 4. Make the CSV timeline start at zero

The dashboard plots `scheduled_release_ns` as elapsed test time. QNX
`CLOCK_MONOTONIC` timestamps are system-relative clock values, so write offsets
relative to the experiment start in the CSV.

In `write_job_log()` in `main.c`, just before `fprintf`, calculate:

```c
int64_t relative_release_ns = release_ns - g_start_ns;
int64_t relative_start_ns = actual_start_ns - g_start_ns;
int64_t relative_finish_ns = finish_ns - g_start_ns;
int64_t relative_deadline_ns = deadline_ns - g_start_ns;
```

Then pass these four variables to `fprintf` in place of:
`release_ns`, `actual_start_ns`, `finish_ns`, and `deadline_ns`.

Keep the in-memory deadline calculation and comparisons on the original
monotonic timestamps. Only the CSV values should be converted to experiment-
relative offsets.

## 5. Run and upload

Start the Python bridge and React dashboard first. Then run on QNX:

```sh
./QNX-RTOS-Task-Scheduler --upload
```

For the overload scenario (after confirming the VM has one virtual CPU):

```sh
./QNX-RTOS-Task-Scheduler --overload --upload
```

The QNX console should report `QNX CSV bridge upload: SUCCESS`. The bridge
terminal should log a `POST /api/upload` request. Within one dashboard polling
interval, the application should switch to `QNX LOG DATA`.

## CSV compatibility

The frontend importer requires these seven columns:

```csv
task_name,job_id,scheduled_release_ns,actual_start_ns,finish_ns,deadline_ns,deadline_missed
```

The scheduler's CSV has additional measurement columns
(`execution_cpu_ms`, `response_ms`, `release_jitter_ms`). Extra columns are
allowed by the frontend and are retained in the stored raw CSV; the current
dashboard analytics derives response time and execution span from the timestamp
columns.

## Troubleshooting

- **Top bar says `BRIDGE API: OFFLINE`:** start `backend/server.py`; check that
  Vite is running and that its `/api` proxy is in `vite.config.ts`.
- **QNX upload fails to connect:** verify the Windows host is still
  `192.168.126.1`, the bridge is listening on `0.0.0.0:8787`, and the firewall
  rule permits `192.168.126.0/24`.
- **Bridge logs a 400 response:** inspect the QNX CSV header; all seven required
  columns must be present, and there must be at least one job row.
- **Dashboard does not import the new run:** check the browser developer
  console and the Python bridge terminal; the frontend only replaces its
  active dataset when the CSV passes its existing importer validation.
- **No automatic import wanted:** use the dashboard's Execution Logs page and
  upload `scheduler_log.csv` manually.
