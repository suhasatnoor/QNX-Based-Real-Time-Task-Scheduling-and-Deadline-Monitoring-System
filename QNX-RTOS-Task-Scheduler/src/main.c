#define _POSIX_C_SOURCE 200809L

#include "../include/scheduler.h"

#include "../include/qnx_bridge_upload.h"

#include <stdio.h>

#include <stdlib.h>

#include <string.h>

#include <time.h>

#include <errno.h>

#include <pthread.h>

#include <sched.h>

#include <stdint.h>

#include <inttypes.h>

/* -------------------------------------------------

   TASK CONFIGURATION

   ------------------------------------------------- */

SchedulerTask g_tasks[TASK_COUNT] =

{

    {

        .name = "SENSOR",

        .period_ms = 100,

        .deadline_ms = 100,

        .workload_ms = 8,

        .priority = 30

    },

    {

        .name = "CONTROLLER",

        .period_ms = 200,

        .deadline_ms = 200,

        .workload_ms = 20,

        .priority = 20

    },

    {

        .name = "LOGGER",

        .period_ms = 500,

        .deadline_ms = 500,

        .workload_ms = 35,

        .priority = 10

    }

};

/* Shared scheduler variables */

pthread_mutex_t g_stats_mutex = PTHREAD_MUTEX_INITIALIZER;

int64_t g_start_ns = 0;

int64_t g_end_ns = 0;

/* Internal synchronization */

static pthread_mutex_t start_mutex = PTHREAD_MUTEX_INITIALIZER;

static pthread_cond_t start_cond = PTHREAD_COND_INITIALIZER;

static int start_released = 0;

/* CSV logging */

static pthread_mutex_t log_mutex = PTHREAD_MUTEX_INITIALIZER;

static FILE *log_file = NULL;

/* -------------------------------------------------

   MONOTONIC CLOCK

   ------------------------------------------------- */

int64_t scheduler_now_ns(void)

{

    struct timespec ts;

    if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0)

    {

        perror("clock_gettime");

        return -1;

    }

    return ((int64_t)ts.tv_sec * 1000000000LL)

           + ts.tv_nsec;

}

/* -------------------------------------------------

   ABSOLUTE TIMER SLEEP

   ------------------------------------------------- */

void scheduler_sleep_until_ns(int64_t absolute_time_ns)

{

    struct timespec target;

    target.tv_sec =

        (time_t)(absolute_time_ns / 1000000000LL);

    target.tv_nsec =

        (long)(absolute_time_ns % 1000000000LL);

    int result;

    do

    {

        result = clock_nanosleep(

            CLOCK_MONOTONIC,

            TIMER_ABSTIME,

            &target,

            NULL

        );

    } while (result == EINTR);

    if (result != 0)

    {

        fprintf(stderr,

                "clock_nanosleep error: %s\n",

                strerror(result));

    }

}

/* -------------------------------------------------

   THREAD CPU CLOCK

   ------------------------------------------------- */

static int64_t thread_cpu_time_ns(void)

{

#ifdef CLOCK_THREAD_CPUTIME_ID

    struct timespec ts;

    if (clock_gettime(CLOCK_THREAD_CPUTIME_ID, &ts) == 0)

    {

        return ((int64_t)ts.tv_sec * 1000000000LL)

               + ts.tv_nsec;

    }

#endif

    return -1;

}

/* -------------------------------------------------

   CPU WORKLOAD SIMULATION

   Uses thread CPU time where supported.

   Falls back to a wall-clock busy loop otherwise.

   ------------------------------------------------- */

static double simulate_workload(unsigned int workload_ms)

{

    const int64_t target_ns =

        (int64_t)workload_ms * 1000000LL;

    volatile unsigned long spin = 0;

    int64_t cpu_start = thread_cpu_time_ns();

    if (cpu_start >= 0)

    {

        int64_t cpu_now;

        while (1)

        {

            unsigned long i;

            for (i = 0; i < 1000UL; i++)

            {

                spin += (i ^ 0x5A5AUL);

            }

            cpu_now = thread_cpu_time_ns();

            if (cpu_now < 0)

            {

                break;

            }

            if ((cpu_now - cpu_start) >= target_ns)

            {

                return (double)(cpu_now - cpu_start)

                       / 1000000.0;

            }

        }

    }

    /*

       Fallback: this measures wall-clock busy-loop

       duration, not pure thread CPU execution time.

    */

    int64_t wall_start = scheduler_now_ns();

    if (wall_start < 0)

    {

        return -1.0;

    }

    while ((scheduler_now_ns() - wall_start) < target_ns)

    {

        unsigned long i;

        for (i = 0; i < 1000UL; i++)

        {

            spin += (i ^ 0x5A5AUL);

        }

    }

    (void)spin;

    return -1.0;

}

/* -------------------------------------------------

   CSV JOB LOGGER

   ------------------------------------------------- */

static void write_job_log(

    const SchedulerTask *task,

    unsigned long job_id,

    int64_t release_ns,

    int64_t actual_start_ns,

    int64_t finish_ns,

    int64_t deadline_ns,

    int deadline_missed,

    double cpu_ms,

    double response_ms,

    double jitter_ms)

{

    if (log_file == NULL)

    {

        return;

    }

    /* Store experiment-relative timestamps for dashboard timelines. */
    int64_t relative_release_ns = release_ns - g_start_ns;
    int64_t relative_start_ns = actual_start_ns - g_start_ns;
    int64_t relative_finish_ns = finish_ns - g_start_ns;
    int64_t relative_deadline_ns = deadline_ns - g_start_ns;

    pthread_mutex_lock(&log_mutex);

    fprintf(

        log_file,

        "%s,%lu,%" PRId64 ",%" PRId64 ",%" PRId64

        ",%" PRId64 ",%d,%.3f,%.3f,%.3f\n",

        task->name,

        job_id,

        relative_release_ns,
        relative_start_ns,
        relative_finish_ns,
        relative_deadline_ns,

        deadline_missed,

        cpu_ms,

        response_ms,

        jitter_ms

    );

    fflush(log_file);

    pthread_mutex_unlock(&log_mutex);

}

/* -------------------------------------------------

   PERIODIC TASK WORKER

   ------------------------------------------------- */

void *task_worker(void *arg)

{

    SchedulerTask *task = (SchedulerTask *)arg;

    /* Wait until all workers are configured */

    pthread_mutex_lock(&start_mutex);

    while (!start_released)

    {

        pthread_cond_wait(&start_cond, &start_mutex);

    }

    pthread_mutex_unlock(&start_mutex);

    int64_t next_release_ns = g_start_ns;

    const int64_t period_ns =

        (int64_t)task->period_ms * 1000000LL;

    const int64_t deadline_duration_ns =

        (int64_t)task->deadline_ms * 1000000LL;

    unsigned long job_id = 0;

    while (next_release_ns < g_end_ns)

    {

        /* Wait for the next absolute release time */

        scheduler_sleep_until_ns(next_release_ns);

        int64_t actual_start_ns = scheduler_now_ns();

        if (actual_start_ns < 0)

        {

            break;

        }

        /* Execute configured CPU workload */

        double cpu_ms =

            simulate_workload(task->workload_ms);

        int64_t finish_ns = scheduler_now_ns();

        if (finish_ns < 0)

        {

            break;

        }

        job_id++;

        /* Calculate timing metrics */

        int64_t deadline_ns =

            next_release_ns + deadline_duration_ns;

        double response_ms =

            (double)(finish_ns - next_release_ns)

            / 1000000.0;

        double jitter_ms =

            (double)(actual_start_ns - next_release_ns)

            / 1000000.0;

        int deadline_missed =

            (finish_ns > deadline_ns) ? 1 : 0;

        /* Update task statistics */

        pthread_mutex_lock(&g_stats_mutex);

        task->jobs_completed++;

        if (deadline_missed)

        {

            task->deadline_misses++;

        }

        task->total_response_ms += response_ms;

        if (response_ms > task->max_response_ms)

        {

            task->max_response_ms = response_ms;

        }

        pthread_mutex_unlock(&g_stats_mutex);

        /* Record this job */

        write_job_log(

            task,

            job_id,

            next_release_ns,

            actual_start_ns,

            finish_ns,

            deadline_ns,

            deadline_missed,

            cpu_ms,

            response_ms,

            jitter_ms

        );

        /* Advance using the original periodic schedule */

        next_release_ns += period_ns;

    }

    return NULL;

}

/* -------------------------------------------------

   PERFORMANCE REPORT

   ------------------------------------------------- */

static void print_report(int overload_mode)

{

    double total_utilization = 0.0;

    unsigned long total_jobs = 0;

    unsigned long total_misses = 0;

    printf("\n");

    printf("====================================================\n");

    printf("       QNX REAL-TIME TASK SCHEDULER REPORT\n");

    printf("====================================================\n");

    printf("Scheduling policy : SCHED_RR\n");

    printf("Execution mode    : %s\n",

           overload_mode ? "OVERLOAD" : "NORMAL");

    printf("Test duration     : %d seconds\n",

           RUN_DURATION_SEC);

    printf("\n");

    printf("%-12s %8s %8s %12s %12s %12s\n",

           "TASK",

           "JOBS",

           "MISSES",

           "AVG RESP(ms)",

           "MAX RESP(ms)",

           "LOAD(%)");

    printf("----------------------------------------------------"

           "----------------\n");

    int i;

    for (i = 0; i < TASK_COUNT; i++)

    {

        SchedulerTask *task = &g_tasks[i];

        double avg_response = 0.0;

        if (task->jobs_completed > 0)

        {

            avg_response =

                task->total_response_ms

                / (double)task->jobs_completed;

        }

        double task_utilization =

            ((double)task->workload_ms

             / (double)task->period_ms) * 100.0;

        total_utilization += task_utilization;

        total_jobs += task->jobs_completed;

        total_misses += task->deadline_misses;

        printf("%-12s %8lu %8lu %12.3f %12.3f %11.2f\n",

               task->name,

               task->jobs_completed,

               task->deadline_misses,

               avg_response,

               task->max_response_ms,

               task_utilization);

    }

    printf("----------------------------------------------------"

           "----------------\n");

    printf("Total completed jobs : %lu\n", total_jobs);

    printf("Total deadline misses: %lu\n", total_misses);

    printf("Configured CPU demand: %.2f%%\n",

           total_utilization);

    if (total_jobs > 0)

    {

        double miss_percentage =

            ((double)total_misses / (double)total_jobs)

            * 100.0;

        printf("Deadline miss rate   : %.2f%%\n",

               miss_percentage);

    }

    printf("\nTHREAD SCHEDULING STATUS\n");

    for (i = 0; i < TASK_COUNT; i++)

    {

        SchedulerTask *task = &g_tasks[i];

        printf("%-12s : ", task->name);

        if (!task->thread_created)

        {

            printf("THREAD CREATION FAILED\n");

        }

        else if (task->scheduling_applied)

        {

            printf("SCHED_RR priority %d applied\n",

                   task->priority);

        }

        else

        {

            printf("Priority configuration failed: %s\n",

                   strerror(task->scheduling_error));

        }

    }

    printf("\nCSV file: scheduler_log.csv\n");

    printf("====================================================\n");

}

/* -------------------------------------------------

   MAIN FUNCTION

   ------------------------------------------------- */

int main(int argc, char *argv[])

{

    int overload_mode = 0;
    int upload_enabled = 0;
    int argi;

    /* Read all supported command-line options. */
    for (argi = 1; argi < argc; argi++)
    {
        if (strcmp(argv[argi], "--overload") == 0)
        {
            overload_mode = 1;
        }
        else if (strcmp(argv[argi], "--upload") == 0)
        {
            upload_enabled = 1;
        }
        else if (strcmp(argv[argi], "--help") == 0)
        {
            printf("Usage: %s [--overload] [--upload]\n", argv[0]);
            return EXIT_SUCCESS;
        }
        else
        {
            printf("Unknown option: %s\n", argv[argi]);
            printf("Usage: %s [--overload] [--upload]\n", argv[0]);
            return EXIT_FAILURE;
        }
    }

    /* Configure overload workloads */

    if (overload_mode)

    {

        g_tasks[0].workload_ms = 70;

        g_tasks[1].workload_ms = 110;

        g_tasks[2].workload_ms = 260;

    }

    printf("\nStarting QNX Real-Time Task Scheduler...\n");

    /* Open CSV log file */

    log_file = fopen("scheduler_log.csv", "w");

    if (log_file != NULL)

    {

        fprintf(

            log_file,

            "task_name,job_id,scheduled_release_ns,"

            "actual_start_ns,finish_ns,deadline_ns,"

            "deadline_missed,execution_cpu_ms,"

            "response_ms,release_jitter_ms\n"

        );

        printf("CSV logging enabled.\n");

    }

    else

    {

        perror("Could not create scheduler_log.csv");

        printf("Continuing without CSV logging.\n");

    }

    /* Create worker threads */

    int i;

    for (i = 0; i < TASK_COUNT; i++)

    {

        int result = pthread_create(

            &g_tasks[i].thread,

            NULL,

            task_worker,

            &g_tasks[i]

        );

        if (result != 0)

        {

            fprintf(stderr,

                    "Thread creation failed for %s: %s\n",

                    g_tasks[i].name,

                    strerror(result));

            g_tasks[i].thread_created = 0;

            continue;

        }

        g_tasks[i].thread_created = 1;

        printf("Created task thread: %s\n",

               g_tasks[i].name);

    }

    /* Configure SCHED_RR priorities */

    int min_priority =

        sched_get_priority_min(SCHED_RR);

    int max_priority =

        sched_get_priority_max(SCHED_RR);

    for (i = 0; i < TASK_COUNT; i++)

    {

        SchedulerTask *task = &g_tasks[i];

        if (!task->thread_created)

        {

            continue;

        }

        struct sched_param param;

        param.sched_priority = task->priority;

        int result = 0;

        if (min_priority == -1 || max_priority == -1)

        {

            result = EINVAL;

        }

        else if (task->priority < min_priority

                 || task->priority > max_priority)

        {

            result = EINVAL;

        }

        else

        {

            result = pthread_setschedparam(

                task->thread,

                SCHED_RR,

                &param

            );

        }

        if (result == 0)

        {

            task->scheduling_applied = 1;

            printf("%s: SCHED_RR priority %d configured.\n",

                   task->name,

                   task->priority);

        }

        else

        {

            task->scheduling_applied = 0;

            task->scheduling_error = result;

            printf("%s: priority configuration failed: %s\n",

                   task->name,

                   strerror(result));

        }

    }

    /* Set common start and stop times */

    int64_t current_time = scheduler_now_ns();

    if (current_time < 0)

    {

        fprintf(stderr, "Unable to read monotonic clock.\n");

        pthread_mutex_lock(&start_mutex);

        start_released = 1;

        pthread_cond_broadcast(&start_cond);

        pthread_mutex_unlock(&start_mutex);

        for (i = 0; i < TASK_COUNT; i++)

        {

            if (g_tasks[i].thread_created)

            {

                pthread_join(g_tasks[i].thread, NULL);

            }

        }

        if (log_file != NULL)

        {

            fclose(log_file);

        }

        return EXIT_FAILURE;

    }

    /* Give all workers a short common startup delay */

    g_start_ns = current_time + 200000000LL;

    g_end_ns =

        g_start_ns + ((int64_t)RUN_DURATION_SEC

                      * 1000000000LL);

    /* Release all worker threads together */

    pthread_mutex_lock(&start_mutex);

    start_released = 1;

    pthread_cond_broadcast(&start_cond);

    pthread_mutex_unlock(&start_mutex);

    printf("\nAll worker threads released.\n");

    printf("Scheduler is running...\n");

    /* Wait for all tasks to finish */

    for (i = 0; i < TASK_COUNT; i++)

    {

        if (g_tasks[i].thread_created)

        {

            int result =

                pthread_join(g_tasks[i].thread, NULL);

            if (result != 0)

            {

                fprintf(stderr,

                        "pthread_join failed for %s: %s\n",

                        g_tasks[i].name,

                        strerror(result));

            }

        }

    }

    /* Print final report */

    print_report(overload_mode);

    if (log_file != NULL)

    {

        fclose(log_file);

        log_file = NULL;

    }

    /* Upload only after the CSV has been completely flushed and closed. */
    if (upload_enabled)
    {
        printf("\nUploading scheduler_log.csv to Windows bridge...\n");

        if (qnx_bridge_upload_csv(
                "192.168.75.1",
                8787,
                "scheduler_log.csv") == 0)
        {
            printf("QNX CSV bridge upload: SUCCESS\n");
        }
        else
        {
            printf("QNX CSV bridge upload: FAILED\n");
        }
    }

    return EXIT_SUCCESS;

}
