
#ifndef SCHEDULER_H
#define SCHEDULER_H

#include <pthread.h>
#include <stdint.h>

/* Scheduler configuration */
#define TASK_COUNT 3
#define RUN_DURATION_SEC 8

/*
 * Structure representing one periodic real-time task.
 */
typedef struct
{
    const char *name;

    unsigned int period_ms;
    unsigned int deadline_ms;
    unsigned int workload_ms;

    int priority;

    pthread_t thread;

    unsigned long jobs_completed;
    unsigned long deadline_misses;

    double total_response_ms;
    double max_response_ms;

    int scheduling_applied;
    int scheduling_error;
    int thread_created;

} SchedulerTask;

/* Shared scheduler data */
extern SchedulerTask g_tasks[TASK_COUNT];

extern pthread_mutex_t g_stats_mutex;

extern int64_t g_start_ns;
extern int64_t g_end_ns;

/* Worker thread */
void *task_worker(void *arg);

/* Timing functions */
int64_t scheduler_now_ns(void);

void scheduler_sleep_until_ns(int64_t absolute_time_ns);

#endif
