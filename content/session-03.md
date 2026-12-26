# Codelab 3 : Noyau sur mesure et gestion de la mémoire

**Module :** Systèmes d'exploitation mobiles, IAM 1
**Séance :** vendredi 22/01 (DS de 08h30 à 09h30, puis cours ; atelier 10h10, Labo 9)
**Durée estimée :** 1 h de lecture + 3 h 30 de pratique
**Rendu :** jeudi 28/01 avant 23h59

**Prérequis :** les codelabs 1 et 2 sont terminés (noyau PREEMPT_RT, overlay `overlay-iam`, fragment `rt.fragment`). Android Studio est installé avec un émulateur (celui de votre cours de développement Android convient).

> **À lancer à la maison avant le 22/01 :** l'étape 2 recompile le noyau (15 à 30 min).

## Ce que vous allez apprendre

- Comment fonctionne la mémoire virtuelle, et pourquoi un téléphone n'a pas de swap sur disque.
- Ce que font zRAM, l'OOM killer de Linux et le LMKD d'Android quand la mémoire manque.
- Comment configurer un noyau pour un besoin précis, et ce que cela change en taille et en temps de démarrage.

## Ce que vous allez construire

Un noyau allégé et adapté à un appareil mobile : sans les pilotes inutiles, avec zRAM et les indicateurs de pression mémoire. Vous provoquerez une pénurie de mémoire, observerez l'OOM killer, puis verrez zRAM repousser la limite. Enfin, vous comparerez avec la façon dont Android classe et tue ses applications.

---

# Partie A : Concepts (à lire avant la pratique)

## A.1 La mémoire virtuelle

Chaque processus croit disposer d'un grand espace d'adresses continu, rien que pour lui. C'est une illusion entretenue par la **MMU** (Memory Management Unit) du processeur et par le noyau :

- la mémoire est découpée en **pages** de 4 Ko ;
- une **table des pages** par processus associe chaque page virtuelle à une page physique (un « cadre ») en RAM, ou à rien ;
- quand un processus touche une page qui n'est pas en RAM, la MMU déclenche un **défaut de page**. Le noyau trouve alors un cadre libre, le remplit si nécessaire, met la table à jour et relance l'instruction.

```
Processus A (virtuel)          RAM physique          Processus B (virtuel)
+------------+                +------------+         +------------+
| code       |----+---------->| code libc  |<--------| code       |
| tas        |--+ |           | tas de A   |    +----| tas        |
| pile       |  +-|---------->| ...        |    |    | pile       |
+------------+    |           | tas de B   |<---+    +------------+
                  |           +------------+
     (le code de la libc n'est chargé qu'une fois, partagé par A et B)
```

Conséquences importantes :

- **Isolation :** A ne peut pas lire la mémoire de B.
- **Partage :** les bibliothèques sont chargées une seule fois en RAM.
- **Allocation paresseuse :** `malloc` réserve des adresses ; la RAM n'est fournie qu'au premier accès à chaque page.
- **Copie sur écriture (copy-on-write) :** après un `fork`, parent et enfant partagent les mêmes pages tant que personne n'écrit. C'est ce qui rend **Zygote** efficace sur Android (codelab 1).

<div class="sim" data-sim="vmem"></div>

## A.2 Mesurer la mémoire d'un processus

| Mesure | Signification | Remarque |
| --- | --- | --- |
| VSS (taille virtuelle) | Toutes les adresses réservées | Presque sans intérêt : n'utilise pas forcément de RAM |
| RSS (Resident Set Size) | Pages réellement en RAM, partagées comprises | Surestime : une bibliothèque partagée est comptée dans chaque processus |
| PSS (Proportional Set Size) | Pages privées + part des pages partagées | La mesure d'Android (`dumpsys meminfo`) |
| USS (Unique Set Size) | Pages privées seulement | Ce qui est libéré si le processus meurt |

## A.3 Pourquoi pas de swap sur un téléphone ?

Sur un PC, quand la RAM est pleine, le noyau envoie des pages peu utilisées sur le disque (le **swap**). Sur un téléphone, c'est évité :

- la mémoire flash s'use à chaque écriture ;
- les accès sont lents comparés à la RAM, et l'interface se figerait.

Les OS mobiles utilisent à la place **zRAM** : une partie de la RAM sert de swap **compressé**. Une page de 4 Ko peut tenir dans 1 à 2 Ko. On gagne de la place au prix d'un peu de calcul processeur. Android l'active sur presque tous les appareils.

## A.4 Quand la mémoire manque vraiment

**L'OOM killer de Linux.** En dernier recours, le noyau choisit un processus et le tue. Il calcule un score (`/proc/<pid>/oom_score`) à partir de la mémoire utilisée, corrigé par `/proc/<pid>/oom_score_adj` (de -1000 = jamais tué à +1000 = tué en premier).

**Le LMKD d'Android (Low Memory Killer Daemon).** Android n'attend pas l'OOM killer. Le démon `lmkd` surveille la **pression mémoire** (PSI, `/proc/pressure/memory`) et tue les applications **avant** que le système ne rame, dans un ordre fixé par l'importance de chaque application pour l'utilisateur :

| Catégorie | oom_score_adj typique | Exemple |
| --- | --- | --- |
| Processus natifs et système | -1000 à -800 | `init`, `system_server` |
| Application au premier plan | 0 | L'application affichée |
| Visible | 100 | Une fenêtre partiellement visible |
| Perceptible | 200 | Lecteur de musique en arrière-plan |
| Services | 500 | Synchronisation en cours |
| En cache | 900 à 999 | Applications ouvertes puis quittées |

C'est pour cela qu'une application Android doit sauvegarder son état dans `onStop()` : une fois en arrière-plan, elle peut être tuée à tout moment, sans prévenir.

<div class="sim" data-sim="pressure"></div>

## A.5 Configurer un noyau

Le noyau Linux compte plus de 15 000 options (`CONFIG_...`), organisées par le système **Kconfig**.

- Une option peut être **intégrée** (`=y`, dans l'image du noyau), en **module** (`=m`, chargée à la demande) ou **absente** (`is not set`).
- Un **defconfig** est une configuration minimale de référence ; un **fragment** ajoute ou retire quelques options par-dessus (vous l'avez fait au codelab 2).
- Retirer les pilotes inutiles réduit la taille du noyau, accélère le démarrage et **réduit la surface d'attaque** : un pilote absent ne peut pas contenir de faille.

Pour un appareil mobile, on garde ce qui correspond au matériel réel, et on ajoute ce qui sert l'usage : zRAM, PSI, préemption, gestion d'énergie.

## A.6 Quiz (à rendre avec le compte rendu)

1. Qu'est-ce qu'un défaut de page ? Est-ce toujours une erreur ?
2. Pourquoi `malloc(100 Mo)` peut-il réussir sur un appareil qui n'a que 64 Mo libres ?
3. Expliquez la copie sur écriture et son intérêt pour Zygote.
4. Quelle mesure Android utilise-t-il pour la mémoire d'une application, et pourquoi pas le RSS ?
5. Donnez deux raisons de ne pas faire de swap sur la mémoire flash d'un téléphone.
6. Comment fonctionne zRAM ? Quel est son coût ?
7. Une application de messagerie passe en arrière-plan puis en cache. Comment évolue son `oom_score_adj` ? Que doit-elle faire pour ne pas perdre de données ?
8. Citez deux avantages à retirer des pilotes inutiles du noyau.

---

# Partie B : Pratique

## Étape 1 : mesurer le point de départ

Avant toute modification, notez :

```bash
cd ~/buildroot
ls -l output/images/Image
grep -c "=y" output/build/linux-[0-9]*/.config
```

Démarrez le système et notez le temps affiché par `S99bonjour`, ainsi que :

```bash
free
cat /proc/swaps
ls /proc/pressure 2>/dev/null || echo "pas de PSI"
```

Quittez (`poweroff`).

## Étape 2 : écrire un noyau sur mesure (à la maison)

Explorez d'abord la configuration actuelle du noyau, sans rien sauvegarder :

```bash
make linux-menuconfig
```

Parcourez **Device Drivers**. Repérez les pilotes graphiques (DRM), ATA, SCSI, TPM : notre carte virtuelle n'a ni écran, ni disque SATA, ni puce TPM. Elle a des périphériques **virtio**, qu'il faut absolument garder. Quittez **sans sauvegarder**.

Créez le fragment `~/buildroot/mobile.fragment` :

```bash
cat > ~/buildroot/mobile.fragment << 'EOF'
# --- Retirer ce dont notre appareil n'a pas besoin ---
# CONFIG_DRM is not set
# CONFIG_FB is not set
# CONFIG_ATA is not set
# CONFIG_SCSI is not set
# CONFIG_TCG_TPM is not set
# CONFIG_ACPI is not set
# CONFIG_ARCH_VEXPRESS is not set
# CONFIG_BRIDGE is not set
# CONFIG_MACVLAN is not set
# CONFIG_DUMMY is not set
# CONFIG_NLMON is not set
# --- Ajouter ce qui sert un appareil mobile ---
CONFIG_ZRAM=y
CONFIG_ZRAM_BACKEND_LZ4=y
CONFIG_PSI=y
CONFIG_PRINTK_TIME=y
EOF
```

Ajoutez-le à la suite du fragment RT : `make menuconfig` > **Kernel** > **Additional configuration fragment files**, et mettez :

```
$(TOPDIR)/rt.fragment $(TOPDIR)/mobile.fragment
```

Les deux chemins sont séparés par une espace. Sauvegardez, puis :

```bash
make linux-dirclean
make
```

**Point de contrôle 1 :** vérifiez que les options sont prises :

```bash
grep -E "CONFIG_(ZRAM|PSI|DRM|PREEMPT_RT)=" output/build/linux-[0-9]*/.config
```

Vous devez voir `CONFIG_ZRAM=y`, `CONFIG_PSI=y` et `CONFIG_PREEMPT_RT=y`, mais pas `CONFIG_DRM=y`.

## Étape 3 : mesurer le gain

```bash
ls -l output/images/Image
grep -c "=y" output/build/linux-[0-9]*/.config
```

Démarrez le système. Les messages du noyau ont maintenant un horodatage :

```bash
dmesg | grep "Run /sbin/init"
ls /proc/pressure
```

La ligne `Run /sbin/init` marque la fin du démarrage du noyau. Notez aussi le temps de `S99bonjour`.

| Mesure | Avant | Après |
| --- | --- | --- |
| Taille de `Image` | | |
| Nombre d'options `=y` | | |
| Temps affiché par S99bonjour | | |
| Fin du démarrage noyau (`Run /sbin/init`) | (non mesurable) | |

## Étape 4 : provoquer une pénurie de mémoire

Téléchargez [mange-memoire.c](fichiers/mange-memoire.c) dans `~/buildroot/`, compilez-le en croisé dans l'overlay, comme au codelab 2 :

```bash
cd ~/buildroot
./output/host/bin/aarch64-linux-gcc -O2 -Wall \
    -o overlay-iam/usr/bin/mange-memoire mange-memoire.c
make
```

Démarrez le système. La carte virtuelle a **128 Mo** de RAM. Regardez combien sont libres :

```bash
free -m
```

**Expérience 1 : l'OOM killer.** Demandez plus que la mémoire disponible :

```bash
mange-memoire 200
dmesg | tail -n 15
```

Le programme est tué. Dans `dmesg`, repérez la ligne `Out of memory: Killed process` et notez la mémoire occupée (`anon-rss`) et l'`oom_score_adj` affichés.

**Expérience 2 : choisir la victime.** Lancez deux programmes identiques en arrière-plan, et rendez le second « sacrifiable » :

```bash
mange-memoire 30 120 &
mange-memoire 30 120 &
sleep 5
ps | grep mange
```

Notez les deux PID. Pour le **second**, tapez (remplacez `<PID2>`) :

```bash
echo 1000 > /proc/<PID2>/oom_score_adj
cat /proc/<PID2>/oom_score
```

Provoquez une pénurie avec un troisième programme, puis regardez qui a été tué :

```bash
mange-memoire 60
dmesg | grep "Killed process"
```

**Point de contrôle 2 :** c'est le processus à `oom_score_adj = 1000` qui a été tué, comme une application « en cache » sur Android. Tuez les survivants (`killall mange-memoire`).

## Étape 5 : zRAM

Configurez un swap compressé de 64 Mo :

```bash
echo lz4 > /sys/block/zram0/comp_algorithm
echo 64M > /sys/block/zram0/disksize
mkswap /dev/zram0
swapon /dev/zram0
free -m
cat /proc/swaps
```

Demandez maintenant 150 Mo, plus que la RAM de la carte : sans zRAM, ce programme aurait été tué.

```bash
mange-memoire 150 20 &
sleep 15
cat /sys/block/zram0/mm_stat
cat /proc/pressure/memory
```

Les deux premiers nombres de `mm_stat` sont la taille des données avant compression et après compression (en octets). Calculez le **taux de compression**. Essayez ensuite 180, puis 200 Mo : trouvez la nouvelle limite.

**Point de contrôle 3 :** vous avez la limite sans zRAM, la limite avec zRAM, le taux de compression et une ligne de `/proc/pressure/memory`.

## Étape 6 : la mémoire sous Android

Démarrez un émulateur Android depuis Android Studio, puis, dans un terminal du PC :

```bash
adb shell cat /proc/swaps
adb shell cat /proc/pressure/memory
adb shell dumpsys meminfo | head -n 40
```

Repérez la section **Total PSS by OOM adjustment** : elle classe la mémoire par catégorie (Native, System, Persistent, Foreground, Visible, Perceptible, Cached...).

Observez maintenant l'`oom_score_adj` d'une application selon son état :

```bash
adb shell am start -n com.android.settings/.Settings
adb shell pidof com.android.settings
adb shell cat /proc/$(adb shell pidof com.android.settings)/oom_score_adj
adb shell input keyevent KEYCODE_HOME
sleep 5
adb shell cat /proc/$(adb shell pidof com.android.settings)/oom_score_adj
```

Enfin, la mémoire d'une application :

```bash
adb shell dumpsys meminfo com.android.settings | head -n 30
```

**Point de contrôle 4 :** vous avez les deux valeurs d'`oom_score_adj` (premier plan, puis après le retour à l'accueil) et le PSS total de Paramètres.

## Dépannage

| Problème | Solution |
| --- | --- |
| `/sys/block/zram0` n'existe pas | Le fragment `mobile.fragment` n'a pas été pris : vérifiez le point de contrôle 1 |
| `echo lz4 > comp_algorithm` refusé | Faites-le **avant** `disksize`. Sinon : `swapoff /dev/zram0`, `echo 1 > /sys/block/zram0/reset` et recommencez |
| Le système ne démarre plus après l'étape 2 | Une option nécessaire a été retirée. Retirez la dernière ligne ajoutée du fragment, puis `make linux-dirclean` et `make` |
| `mange-memoire` gèle le système au lieu d'être tué | Attendez 30 s : la pression mémoire est forte, l'OOM killer finit par agir. Au pire, `Ctrl+A` puis `X` |
| `adb: no devices` | L'émulateur n'est pas démarré, ou `adb` n'est pas dans le PATH (il est dans le dossier `platform-tools` du SDK Android) |
| `pidof` ne renvoie rien | L'application a déjà été tuée : relancez-la avec `am start` |

---

# Rendu (jeudi 28/01, 23h59)

Un fichier PDF nommé `CL3_<Nom>_<Prénom>.pdf`, contenant :

1. Les réponses au quiz de la partie A.
2. Votre `mobile.fragment` et la sortie du point de contrôle 1.
3. Le tableau avant/après de l'étape 3.
4. Les lignes `Killed process` des expériences 1 et 2, avec une explication du choix de la victime.
5. Les résultats de zRAM : limites sans et avec zRAM, taux de compression calculé, ligne PSI.
6. Les résultats Android du point de contrôle 4.
7. **Analyse (15 lignes maximum) :**
    - Qu'avez-vous gagné en retirant les pilotes ? Qu'avez-vous perdu ?
    - Pourquoi zRAM permet-il d'allouer plus que la RAM physique ? Que se passerait-il si les données n'étaient pas compressibles ?
    - En quoi le LMKD d'Android est-il préférable à l'OOM killer pour un téléphone ?

## Barème (/20)

| Critère | Points |
| --- | --- |
| Quiz (8 questions) | 6 |
| Noyau sur mesure compilé et vérifié, tableau avant/après | 4 |
| Expériences OOM (victime expliquée) | 3 |
| zRAM : limites, taux de compression, PSI | 3 |
| Observations Android | 2 |
| Analyse | 2 |

# Bonus (+2, facultatif)

Retirez d'autres options de `mobile.fragment` en gardant un système qui démarre. Celui ou celle qui obtient la plus petite `Image` fonctionnelle de la classe gagne les 2 points.
