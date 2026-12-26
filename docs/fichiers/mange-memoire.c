/*
 * mange-memoire.c - Alloue de la mémoire mégaoctet par mégaoctet
 * jusqu'à la quantité demandée, puis attend.
 * Codelab 3, Systèmes d'exploitation mobiles (IAM 1).
 *
 * Usage : mange-memoire <Mo> [secondes_d_attente]
 * Exemple : mange-memoire 100 30
 */
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

#define MO (1024 * 1024)

int main(int argc, char **argv)
{
    if (argc < 2) {
        fprintf(stderr, "Usage : %s <Mo> [secondes_d_attente]\n", argv[0]);
        return 1;
    }
    int total = atoi(argv[1]);
    int attente = argc > 2 ? atoi(argv[2]) : 10;

    printf("PID %d : je vais allouer %d Mo\n", getpid(), total);
    srand(getpid());

    for (int i = 1; i <= total; i++) {
        unsigned char *bloc = malloc(MO);
        if (bloc == NULL) {
            printf("malloc a échoué après %d Mo\n", i - 1);
            return 2;
        }
        /*
         * malloc ne fait que réserver des adresses virtuelles.
         * Il faut écrire dans chaque page pour que le noyau
         * fournisse vraiment de la RAM. On écrit des valeurs
         * entre 0 et 15 : compressibles environ 2 fois (utile pour zRAM).
         */
        for (int j = 0; j < MO; j++)
            bloc[j] = rand() & 0x0F;

        if (i % 10 == 0)
            printf("  %d Mo alloués et utilisés\n", i);
        fflush(stdout);
    }
    printf("Terminé : %d Mo en mémoire. J'attends %d s.\n", total, attente);
    sleep(attente);
    return 0;
}
