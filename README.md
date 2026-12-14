# QNX-Based Real-Time Task Scheduling and Deadline Monitoring System

An engineering visualization and deadline analytics frontend for a QNX Neutrino RTOS periodic scheduling experiment (`SCHED_RR`, `CLOCK_MONOTONIC`, POSIX Pthreads).

> **Important Scope Notice:** The actual C scheduler executes separately inside a QNX Neutrino VMware virtual machine. This React application **does not execute C code** or claim a live kernel connection—it visualizes deterministic illustrative datasets (clearly badged `ILLUSTRATIVE SIMULATION DATA — NOT MEASURED ON QNX`) or real imported CSV/JSON QNX execution logs.

---

## Technology Stack

- **React 18** + **TypeScript** + **Vite**
- **Tailwind CSS** (Industrial dark navy/charcoal SCADA telemetry theme)
- **Recharts** (Interactive response time, deadline, CPU utilization, and workload charts)
- **Lucide React** (Technical iconography)

---

## Configured Periodic Tasks (`SCHED_RR`)

| Task | Period ($T_i$) | Rel. Deadline ($D_i$) | Priority | Normal Workload ($C_i$) | Overload Workload ($C_i$) |
|---|---:|---:|---:|---:|---:|
| **TASK 1 — SENSOR ACQUISITION** | 100 ms | 100 ms | 30 | 8 ms (`8%`) | 70 ms (`70%`) |
| **TASK 2 — CONTROL PROCESSING** | 200 ms | 200 ms | 20 | 20 ms (`10%`) | 110 ms (`55%`) |
| **TASK 3 — DATA LOGGING** | 500 ms | 500 ms | 10 | 35 ms (`7%`) | 260 ms (`52%`) |

- **Normal Mode Utilization:** $\sum (C_i / T_i) = 8/100 + 20/200 + 35/500 = 25.0\%$ *(Prompt reference: ~24%)*
- **Overload Mode Utilization:** $\sum (C_i / T_i) = 70/100 + 110/200 + 260/500 = 177.0\%$

---

## Features & Dashboard Views

1. **Overview:** 6 telemetry KPI cards, task health indicators, and system status panel.
2. **Task Monitor:** Per-task technical panels (`HEALTHY`, `WARNING`, `DEADLINE MISS`, `NOT AVAILABLE`) and interactive job-level inspector.
3. **Scheduling Timeline:** Interactive Gantt-style execution timeline with release markers, relative deadline bounds, zoom controls, time-window sliders, and strict provenance labeling.
4. **Performance Analytics:** Interactive Recharts visualizations (Response Time vs Deadline, Avg/Max comparisons, Deadline Miss stacked analysis, CPU Demand $U = \sum(C_i/T_i)$ vs Observed Span Utilization, Workload Distribution).
5. **Deadline Analysis:** Formal miss criterion (`finish_ns > scheduled_release_ns + relative_deadline`), overload alerting, and task-by-task compliance table.
6. **Test Scenarios:** Safe switching between deterministic Normal and Overload simulation datasets with confirmation protection before replacing imported QNX logs.
7. **Execution Logs:** CSV and JSON file/paste importer with validation (missing fields, invalid/non-chronological timestamps, unknown task names, duplicate job IDs, empty inputs), searchable filters, downloadable sample templates, and CSV export.
8. **About Project:** Full specification, architecture flow, task configuration reference, and academic limitations.

---

## Local Installation & Running

```bash
cd qnx-scheduler-dashboard
npm install
npm run dev
```

Build and run verification tests:

```bash
npm test
npm run build
```

Sample QNX log templates ready to test under **Execution Logs** are located in [`sample-logs/`](./sample-logs/). For backend integration instructions, see [`docs/QNX_INTEGRATION.md`](./docs/QNX_INTEGRATION.md).

---

## Author

- **Suhas Atnoor** — Electronics and Communication Engineering, B.M.S. College of Engineering
