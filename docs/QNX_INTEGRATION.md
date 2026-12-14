# QNX C + Dashboard Integration Architecture (Reference)

This frontend is designed around a decoupled `IDataProvider` interface (`src/services/DataProvider.ts`). The ZIP now also includes a working Python standard-library bridge that accepts QNX CSV uploads and feeds the dashboard. Follow [`QNX_BRIDGE_SETUP.md`](./QNX_BRIDGE_SETUP.md) for the executable setup procedure. This document remains a reference for a future FastAPI implementation:

```text
QNX Neutrino VM (Embedded C / SCHED_RR / CLOCK_MONOTONIC)
   └─> Exports execution_log.csv or execution_log.json
         └─> Python FastAPI Backend (validates & serves REST endpoints)
               └─> React + TypeScript Frontend (FastApiDataProvider)
```

---

## 1. Expected QNX C Logger Output Format

In your QNX Embedded C program running POSIX threads (`SCHED_RR`) timed with `clock_gettime(CLOCK_MONOTONIC, &ts)` and `timer_create()`, record one log row per completed job:

### JSON Format (`execution_log.json`)
```json
[
  {
    "task_name": "SENSOR",
    "job_id": 1,
    "scheduled_release_ns": 100000000,
    "actual_start_ns": 101000000,
    "finish_ns": 109000000,
    "deadline_ns": 200000000,
    "deadline_missed": false,
    "thread_id": 2
  }
]
```

### CSV Format (`execution_log.csv`)
```csv
task_name,job_id,scheduled_release_ns,actual_start_ns,finish_ns,deadline_ns,deadline_missed,thread_id
SENSOR,1,100000000,101000000,109000000,200000000,false,2
```

> **Note:** `thread_id` is optional (`N/A` is displayed if omitted). Normalize relative times by subtracting `experiment_start_ns` before writing logs so timeline plots begin near `0 ns`.

---

## 2. Example C Struct & Timestamp Helper (For Your QNX Target)

```c
#include <time.h>
#include <stdint.h>
#include <stdbool.h>

static inline uint64_t timespec_to_ns(const struct timespec *ts) {
    return ((uint64_t)ts->tv_sec * 1000000000ULL) + (uint64_t)ts->tv_nsec;
}

typedef struct {
    const char *task_name;          // "SENSOR", "CONTROLLER", or "LOGGER"
    uint32_t    job_id;
    uint64_t    scheduled_release_ns;
    uint64_t    actual_start_ns;
    uint64_t    finish_ns;
    uint64_t    deadline_ns;
    bool        deadline_missed;    // finish_ns > deadline_ns
    int         thread_id;
} job_log_entry_t;
```

---

## 3. Swapping In a Python FastAPI Backend

1. Implement a `FastAPI` service exposing:
   - `GET /api/dataset/active` — returns latest validated `SchedulerDataset` JSON.
   - `POST /api/dataset/import` — accepts uploaded `.csv`/`.json` logs from QNX Momentics/VMware.
   - `GET /api/dataset/export.csv` — streams downloadable analytics CSV.
2. Implement `FastApiDataProvider implements IDataProvider` in `src/services/FastApiDataProvider.ts` calling those endpoints, while keeping `LocalDataProvider` as an offline fallback.
