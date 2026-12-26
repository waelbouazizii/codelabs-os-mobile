/*
 * periodique.c - Une tâche périodique qui mesure son propre retard.
 * Codelab 2, Systèmes d'exploitation mobiles (IAM 1).
 *
 * Usage : periodique <other|fifo> <priorite> <periode_us> <iterations>
 * Exemple : periodique fifo 80 1000 5000
 */
#define _GNU_SOURCE
#include <pthread.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>

#define NSEC_PER_SEC 1000000000L

struct params {
    long periode_ns;
    long iterations;
};

static void ajouter_ns(struct timespec *t, long ns)
{
    t->tv_nsec += ns;
    while (t->tv_nsec >= NSEC_PER_SEC) {
        t->tv_nsec -= NSEC_PER_SEC;
        t->tv_sec++;
    }
}

static long diff_us(const struct timespec *a, const struct timespec *b)
{
    return ((a->tv_sec - b->tv_sec) * NSEC_PER_SEC + (a->tv_nsec - b->tv_nsec)) / 1000;
}

static void *tache(void *arg)
{
    struct params *p = arg;
    struct timespec prevu, reveil;
    long min = -1, max = 0, somme = 0;

    clock_gettime(CLOCK_MONOTONIC, &prevu);
    for (long i = 0; i < p->iterations; i++) {
        ajouter_ns(&prevu, p->periode_ns);
        /* On dort jusqu'à une date absolue : pas de dérive. */
        clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &prevu, NULL);
        clock_gettime(CLOCK_MONOTONIC, &reveil);

        long retard = diff_us(&reveil, &prevu);   /* latence de réveil */
        if (min < 0 || retard < min) min = retard;
        if (retard > max) max = retard;
        somme += retard;
    }
    printf("Retard (us) : min %ld | moy %ld | max %ld sur %ld réveils\n",
           min, somme / p->iterations, max, p->iterations);
    return NULL;
}

int main(int argc, char **argv)
{
    if (argc != 5) {
        fprintf(stderr, "Usage : %s <other|fifo> <priorite> <periode_us> <iterations>\n", argv[0]);
        return 1;
    }

    int politique = strcmp(argv[1], "fifo") == 0 ? SCHED_FIFO : SCHED_OTHER;
    struct sched_param sp = { .sched_priority = politique == SCHED_FIFO ? atoi(argv[2]) : 0 };
    struct params p = { atol(argv[3]) * 1000, atol(argv[4]) };

    /* Verrouille la mémoire en RAM : pas de défaut de page pendant la mesure. */
    if (mlockall(MCL_CURRENT | MCL_FUTURE) != 0)
        perror("mlockall");

    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED);
    pthread_attr_setschedpolicy(&attr, politique);
    pthread_attr_setschedparam(&attr, &sp);

    pthread_t th;
    int err = pthread_create(&th, &attr, tache, &p);
    if (err != 0) {
        fprintf(stderr, "pthread_create : %s (êtes-vous root ?)\n", strerror(err));
        return 1;
    }
    pthread_join(th, NULL);
    return 0;
}
