# Codelab 2 : Ordonnancement et noyau temps réel

**Module :** Systèmes d'exploitation mobiles, IAM 1
**Séance :** vendredi 15/01 (cours 08h30, atelier 10h10, Labo 9)
**Durée estimée :** 1 h 15 de lecture + 3 h de pratique
**Rendu :** jeudi 21/01 avant 23h59

**Prérequis :** le codelab 1 est terminé. Votre système Buildroot démarre dans QEMU, avec votre overlay `overlay-iam`.

> **À lancer à la maison avant le 15/01 :** les étapes 1 et 3 de la partie B déclenchent deux compilations (environ 5 min puis 15 à 30 min). Faites-les avant la séance.

## Ce que vous allez apprendre

- Comment un OS choisit quel thread exécuter, et les politiques d'ordonnancement de Linux.
- La différence entre temps réel dur et mou, et deux algorithmes classiques : RM et EDF.
- L'inversion de priorité et sa solution.
- Ce que change un noyau PREEMPT_RT.

## Ce que vous allez construire

Vous allez mesurer la latence de votre système avec `cyclictest`, sur un noyau standard puis sur un noyau temps réel que vous aurez compilé vous-même. Vous écrirez ensuite une tâche périodique en C, compilée en croisé, et comparerez son comportement selon sa politique d'ordonnancement.

---

# Partie A : Concepts (à lire avant la pratique)

## A.1 Processus, threads et ordonnanceur

Un **processus** est un programme en cours d'exécution, avec son propre espace mémoire. Un **thread** est un fil d'exécution à l'intérieur d'un processus. Les threads d'un même processus partagent la mémoire. Pour le noyau Linux, l'unité ordonnancée est le thread (une « tâche »).

Une tâche est toujours dans l'un de ces états :

```
            élue par l'ordonnanceur
   PRÊTE  ------------------------->  EN COURS
     ^    <-------------------------     |
     |        préemptée                  | attend une E/S,
     |                                   | un verrou, un timer
     +----------- BLOQUÉE <--------------+
          l'événement arrive
```

L'**ordonnanceur** décide quelle tâche prête passe en cours d'exécution, sur quel cœur et pour combien de temps. Ses objectifs se contredisent : équité, débit, réactivité, économie d'énergie. Sur mobile, s'ajoute une contrainte forte : l'interface doit produire une image toutes les 16 ms (60 Hz), voire 8 ms (120 Hz), sinon l'utilisateur voit des saccades.

Les processeurs de téléphone ajoutent une difficulté : leurs cœurs ne sont pas identiques. L'architecture **big.LITTLE** d'ARM (DynamIQ aujourd'hui) mélange des cœurs « LITTLE », lents mais très économes, et des cœurs « big », rapides mais gourmands. L'ordonnanceur ne choisit donc plus seulement *quelle* tâche exécuter, mais aussi *sur quel type de cœur*. Linux utilise pour cela l'**EAS** (Energy Aware Scheduling) : il place chaque tâche sur le cœur qui la termine à temps en consommant le moins d'énergie.

<div class="sim" data-sim="cores"></div>

## A.2 Les politiques d'ordonnancement de Linux

| Politique | Priorité | Comportement | Usage |
| --- | --- | --- | --- |
| `SCHED_OTHER` (normal) | « nice » de -20 à +19 | Partage équitable du processeur. Algorithme **EEVDF** depuis Linux 6.6 (avant : CFS) | Presque tous les programmes |
| `SCHED_BATCH`, `SCHED_IDLE` | | Variantes moins prioritaires pour les calculs de fond | Tâches non interactives |
| `SCHED_FIFO` | 1 à 99 | Temps réel : la tâche garde le processeur jusqu'à ce qu'elle se bloque ou qu'une tâche plus prioritaire arrive | Audio, commande de moteur |
| `SCHED_RR` | 1 à 99 | Comme FIFO, mais les tâches de même priorité se partagent le processeur par tranches de temps | Plusieurs tâches RT de même niveau |
| `SCHED_DEADLINE` | (runtime, period, deadline) | Le noyau réserve un budget de temps par période, ordonnancé par échéance (EDF) | Tâches périodiques aux garanties fortes |

Une tâche `SCHED_FIFO` ou `SCHED_RR` passe **toujours** avant toute tâche `SCHED_OTHER`. Par sécurité, Linux réserve tout de même 5 % du temps aux tâches normales (`/proc/sys/kernel/sched_rt_runtime_us` = 950000 sur 1000000).

**Lien avec le mobile :** Android place les threads audio et certains threads d'affichage en `SCHED_FIFO`. Il regroupe aussi les applications en premier plan et en arrière-plan avec les cgroups, pour donner le processeur à ce que l'utilisateur regarde.

## A.3 Temps réel dur, temps réel mou, latence

Un système est **temps réel** quand un résultat juste mais **en retard** est un résultat faux.

- **Temps réel dur :** rater une échéance est une défaillance (airbag, freinage, pacemaker).
- **Temps réel mou :** rater une échéance dégrade la qualité sans catastrophe (saccade vidéo, craquement audio).

La **latence** est le délai entre l'événement (une interruption, la fin d'un timer) et le moment où la tâche qui doit y réagir s'exécute vraiment. Ce qui compte en temps réel, ce n'est pas la latence moyenne, mais la **latence maximale** : le pire cas.

## A.4 Deux algorithmes classiques : RM et EDF

On modélise chaque tâche périodique i par son temps d'exécution Ci et sa période Pi (l'échéance est la fin de la période). Le taux d'utilisation du processeur est :

<p class="formula">U = C<sub>1</sub>/P<sub>1</sub> + C<sub>2</sub>/P<sub>2</sub> + … + C<sub>n</sub>/P<sub>n</sub></p>

**Rate Monotonic (RM)** : priorité fixe, la tâche de plus courte période a la plus haute priorité. Condition **suffisante** (test de Liu et Layland) :

<p class="formula">U ≤ n × (2<sup>1/n</sup> − 1)</p>

Soit 1 pour n = 1, 0,828 pour n = 2, 0,780 pour n = 3, et environ 0,69 pour n grand. Si le test échoue, on ne peut pas conclure : il faut calculer le temps de réponse de chaque tâche (voir le TD).

**Earliest Deadline First (EDF)** : priorité dynamique, la tâche dont l'échéance est la plus proche passe en premier. Condition **nécessaire et suffisante** : U ≤ 1.

<div class="sim" data-sim="sched"></div>

## A.5 L'inversion de priorité

Trois tâches : H (haute priorité), M (moyenne), B (basse). B prend un verrou. H se réveille et veut le même verrou : H attend B. Mais M, qui n'a pas besoin du verrou, préempte B. Résultat : **H attend M**, une tâche moins prioritaire. C'est l'inversion de priorité.

Cas célèbre : la sonde Mars Pathfinder (1997) redémarrait sans cesse à cause de ce problème.

**Solution : l'héritage de priorité.** Tant que B tient un verrou attendu par H, B hérite de la priorité de H. M ne peut plus préempter B, qui libère vite le verrou. Sous Linux, les mutex POSIX le permettent avec `PTHREAD_PRIO_INHERIT`.

<div class="sim" data-sim="inversion"></div>

## A.6 PREEMPT_RT : rendre Linux temps réel

Dans un noyau Linux standard, certaines portions du noyau ne peuvent pas être interrompues : spinlocks, gestionnaires d'interruption. Une tâche temps réel peut donc attendre longtemps qu'elles se terminent. **PREEMPT_RT** réduit ces zones au minimum :

- la plupart des spinlocks deviennent des mutex préemptibles, avec héritage de priorité ;
- les gestionnaires d'interruption s'exécutent dans des threads noyau, que l'on peut prioriser ;
- le noyau devient préemptible presque partout.

Le résultat n'est pas un système plus rapide en moyenne (souvent un peu moins), mais une **latence maximale bornée et beaucoup plus faible**. Après 20 ans de développement hors de l'arbre officiel, PREEMPT_RT est intégré au noyau Linux depuis la version 6.12 (fin 2024) : c'est désormais une simple option de configuration.

<div class="sim" data-sim="latency"></div>

## A.7 Quiz (à rendre avec le compte rendu)

1. Quelle est la différence entre un processus et un thread ? Que partagent deux threads d'un même processus ?
2. Une tâche `SCHED_OTHER` de nice -20 et une tâche `SCHED_FIFO` de priorité 1 sont prêtes. Laquelle s'exécute ? Pourquoi ?
3. Quelle est la différence entre `SCHED_FIFO` et `SCHED_RR` ?
4. Donnez un exemple de temps réel dur et un exemple de temps réel mou sur un smartphone.
5. Pourquoi mesure-t-on la latence **maximale** plutôt que la latence moyenne ?
6. Trois tâches : T1 (C = 1, P = 4), T2 (C = 2, P = 6), T3 (C = 1, P = 8). Calculez U. Le système est-il ordonnançable par RM selon le test de Liu et Layland ? Par EDF ?
7. Expliquez l'inversion de priorité avec un exemple, puis sa solution.
8. Citez deux modifications apportées au noyau par PREEMPT_RT.

---

# Partie B : Pratique

> **Une remarque honnête sur QEMU.** Votre carte est émulée : chaque instruction ARM est traduite par votre PC. Les latences mesurées seront plus élevées et plus irrégulières que sur une vraie carte. Ce qui compte ici, c'est la **comparaison** entre noyau standard et noyau RT, et entre politiques. Répétez chaque mesure 3 fois et gardez les trois résultats.

## Étape 1 : ajouter les outils de test (à la maison)

```bash
cd ~/buildroot
make menuconfig
```

Allez dans **Target packages** > **Debugging, profiling and benchmark** et cochez **rt-tests**. Sauvegardez, puis :

```bash
make
```

Seul le rootfs est reconstruit (environ 5 min). `rt-tests` fournit notamment `cyclictest` et `hackbench`.

## Étape 2 : mesurer le noyau standard

Démarrez le système (`./output/images/start-qemu.sh`) et connectez-vous. Vérifiez d'abord le type de noyau :

```bash
uname -v
cat /sys/kernel/realtime 2>/dev/null || echo "pas de noyau RT"
```

**Mesure au repos (3 fois) :**

```bash
cyclictest -m -p 90 -i 1000 -l 10000 -q
```

- `-p 90` : `cyclictest` tourne en `SCHED_FIFO` priorité 90.
- `-i 1000` : il se réveille toutes les 1000 µs (1 ms).
- `-l 10000` : 10 000 réveils, soit environ 10 secondes.
- `-m` : verrouille sa mémoire en RAM ; `-q` : affiche seulement le résumé.

La sortie ressemble à ceci (vos valeurs seront différentes) :

```
T: 0 (  123) P:90 I:1000 C:  10000 Min:     45 Act:   80 Avg:   95 Max:    2310
```

Notez **Min**, **Avg** et **Max** (en microsecondes).

**Mesure sous charge (3 fois) :** dans le même terminal, lancez une charge en arrière-plan, puis refaites la mesure.

```bash
while true; do hackbench -g 2 -l 200 > /dev/null 2>&1; done &
cyclictest -m -p 90 -i 1000 -l 10000 -q
kill %1
```

`hackbench` crée des dizaines de processus qui s'échangent des messages : il sollicite fortement l'ordonnanceur et le noyau.

**Point de contrôle 1 :** vous avez 6 mesures (3 au repos, 3 sous charge) sur le noyau standard. Quittez avec `poweroff`.

## Étape 3 : compiler un noyau PREEMPT_RT (à la maison)

Gardez d'abord une copie du noyau standard :

```bash
cp ~/buildroot/output/images/Image ~/Image-standard
```

Créez un « fragment » de configuration du noyau, c'est-à-dire un petit fichier qui ajoute des options à la configuration existante :

```bash
cat > ~/buildroot/rt.fragment << 'EOF'
CONFIG_EXPERT=y
CONFIG_PREEMPT_RT=y
EOF
```

> Le fichier est créé à côté de votre overlay, et non dedans : il ne doit pas être copié dans le système.

Déclarez ce fragment dans Buildroot : `make menuconfig` > **Kernel** > **Additional configuration fragment files**, et tapez `$(TOPDIR)/rt.fragment`. Sauvegardez.

Puis recompilez le noyau depuis zéro :

```bash
make linux-dirclean
make
```

Comptez 15 à 30 minutes selon votre PC.

**Vérifiez que l'option est bien prise :**

```bash
grep PREEMPT_RT output/build/linux-[0-9]*/.config
```

Vous devez voir `CONFIG_PREEMPT_RT=y`. Si ce n'est pas le cas, voir le dépannage.

## Étape 4 : mesurer le noyau temps réel

Démarrez le nouveau système et vérifiez :

```bash
uname -v
cat /sys/kernel/realtime
```

`uname -v` doit contenir `PREEMPT_RT` et le fichier `/sys/kernel/realtime` doit contenir `1`.

Observez les interruptions devenues des threads (il y en a quelques-unes sur un noyau standard, beaucoup plus sur un noyau RT) :

```bash
ps | grep "irq/"
```

Refaites exactement les mesures de l'étape 2 : 3 au repos, 3 sous charge.

**Point de contrôle 2 :** votre tableau comparatif est rempli.

| Noyau | Situation | Min (µs) | Avg (µs) | Max (µs) |
| --- | --- | --- | --- | --- |
| Standard | Repos | | | |
| Standard | Charge | | | |
| PREEMPT_RT | Repos | | | |
| PREEMPT_RT | Charge | | | |

(Indiquez la moyenne de vos 3 essais, et gardez les valeurs brutes en annexe.)

## Étape 5 : écrire une tâche périodique

Téléchargez [periodique.c](fichiers/periodique.c) et placez-le dans `~/buildroot/`. Lisez-le : il crée un thread qui se réveille à intervalle régulier et mesure son propre retard, exactement comme `cyclictest`.

Repérez dans le code :

- l'appel qui choisit la politique d'ordonnancement du thread ;
- pourquoi `clock_nanosleep` reçoit une date **absolue** (`TIMER_ABSTIME`) ;
- le rôle de `mlockall`.

Compilez-le **en croisé** avec la chaîne de Buildroot, directement dans votre overlay :

```bash
cd ~/buildroot
mkdir -p overlay-iam/usr/bin
./output/host/bin/aarch64-linux-gcc -O2 -Wall -pthread \
    -o overlay-iam/usr/bin/periodique periodique.c
file overlay-iam/usr/bin/periodique
make
```

`file` doit indiquer `ARM aarch64`. Le `make` final recopie l'overlay dans l'image (rapide).

## Étape 6 : comparer les politiques

Démarrez le système (noyau RT). Lancez la charge, puis la tâche en politique normale et en politique temps réel :

```bash
while true; do hackbench -g 2 -l 200 > /dev/null 2>&1; done &
periodique other 0 1000 5000
periodique fifo 80 1000 5000
kill %1
```

Ensuite, observez l'effet d'une tâche temps réel qui ne rend jamais la main :

```bash
chrt -f 50 sh -c 'while true; do :; done' &
periodique other 0 1000 2000
periodique fifo 80 1000 2000
kill %1
```

**Point de contrôle 3 :** vous avez 4 résultats de `periodique`. Notez que le système reste utilisable, quoique très lent, malgré la boucle infinie en priorité 50 : c'est la réserve de 5 % pour les tâches normales (A.2). Votre carte n'a qu'un seul cœur, la boucle prend donc les 95 % restants.

## Dépannage

| Problème | Solution |
| --- | --- |
| `cyclictest: not found` | rt-tests n'est pas coché, ou `make` n'a pas été relancé après `menuconfig` |
| `grep PREEMPT_RT` ne trouve rien | Vérifiez le chemin du fragment dans `menuconfig` (`$(TOPDIR)/rt.fragment`), puis refaites `make linux-dirclean` et `make` |
| `pthread_create : Operation not permitted` | Il faut être `root` pour la politique `fifo` |
| `aarch64-linux-gcc: No such file` | Vous n'êtes pas dans `~/buildroot`, ou la compilation du codelab 1 n'est pas complète |
| Le système ne répond plus | Une tâche FIFO occupe le processeur : attendez quelques secondes, puis `kill %1`. Au pire : `Ctrl+A` puis `X` |
| Valeurs Max très élevées (plusieurs ms) | Normal sous émulation. Fermez les autres programmes du PC et répétez la mesure |

---

# Rendu (jeudi 21/01, 23h59)

Un fichier PDF nommé `CL2_<Nom>_<Prénom>.pdf`, contenant :

1. Les réponses au quiz de la partie A, avec le calcul de la question 6.
2. La sortie de `uname -v` sur les deux noyaux, et celle de `ps | grep "irq/"` sur le noyau RT.
3. Le tableau comparatif de l'étape 4, avec les valeurs brutes en annexe.
4. Les réponses aux trois questions de l'étape 5 sur `periodique.c`.
5. Les 4 résultats de l'étape 6.
6. **Analyse (15 lignes maximum) :**
    - Le noyau RT a-t-il réduit la latence maximale sous charge ? A-t-il amélioré la moyenne ?
    - Pourquoi `periodique other` souffre-t-il plus de la charge que `periodique fifo` ?
    - Une application mobile de lecture audio doit remplir un tampon toutes les 10 ms. Quelle politique choisiriez-vous pour son thread audio, et quel risque cela présente-t-il pour le reste du système ?

## Barème (/20)

| Critère | Points |
| --- | --- |
| Quiz (8 questions) | 6 |
| Noyau PREEMPT_RT compilé et vérifié (`uname -v`, `/sys/kernel/realtime`, threads `irq/`) | 4 |
| Tableau de mesures complet, valeurs brutes jointes | 3 |
| Questions sur `periodique.c` | 2 |
| Comparaison des politiques (étape 6) | 2 |
| Analyse | 3 |

# Bonus (+2, facultatif)

Ajoutez à `periodique.c` une option `deadline` qui utilise `SCHED_DEADLINE` (appel système `sched_setattr`, avec runtime 200 µs, deadline et période 1000 µs). Comparez avec `fifo` sous charge.
