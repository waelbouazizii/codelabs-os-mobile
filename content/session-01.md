# Codelab 1 : Architecture d'un OS mobile et premier système embarqué

**Module :** Systèmes d'exploitation mobiles, IAM 1
**Séance :** vendredi 08/01 (cours 08h30, atelier 10h10, Labo 9)
**Durée estimée :** 1 h de lecture + 3 h de pratique
**Rendu :** jeudi 14/01 avant 23h59

**Prérequis :** la fiche « Préparer son environnement » est faite et `output/images/` contient `Image`, `rootfs.ext4` et `start-qemu.sh`.

## Ce que vous allez apprendre

- Les couches d'un système d'exploitation mobile, d'Android et d'iOS.
- Les quatre composants de tout système Linux embarqué.
- La séquence de démarrage d'un appareil mobile, de la mise sous tension à l'écran d'accueil.

## Ce que vous allez construire

Votre propre système Linux pour une carte ARM 64 bits, démarré dans l'émulateur QEMU. Vous allez le personnaliser (nom, bannière, mot de passe, service au démarrage) et mesurer sa taille et son temps de démarrage. Ce système servira de base à tous les codelabs suivants et au mini-projet.

---

# Partie A : Concepts (à lire avant la pratique)

## A.1 Qu'est-ce qui rend un OS « mobile » ?

Un OS mobile est un système d'exploitation généraliste soumis à des contraintes fortes :

| Contrainte | Conséquence pour l'OS |
| --- | --- |
| Batterie limitée | Mise en veille agressive, gestion fine de la fréquence du processeur, tâches de fond limitées |
| Mémoire limitée, pas de swap sur disque | L'OS tue lui-même des applications quand la mémoire manque (Android : LMKD) |
| Matériel très varié (SoC, capteurs, modem) | Une couche d'abstraction matérielle (HAL) sépare les pilotes du reste du système |
| Appareil personnel, toujours connecté | Isolation forte des applications, permissions, démarrage vérifié |
| Interaction tactile en temps réel | Priorités d'ordonnancement pour l'interface, latence faible |

Toute la suite du module revient sur ces lignes : ordonnancement (semaine 2), mémoire (semaine 3), E/S et sécurité (semaine 4).

## A.2 L'architecture en couches

Presque tous les OS mobiles suivent le même empilement :

```
+-------------------------------------------+
|  Applications                             |
+-------------------------------------------+
|  Framework applicatif (API pour les devs) |
+-------------------------------------------+
|  Runtime + bibliothèques natives          |
+-------------------------------------------+
|  HAL (abstraction matérielle)             |
+-------------------------------------------+
|  Noyau (ordonnanceur, mémoire, pilotes)   |
+-------------------------------------------+
|  Matériel : SoC ARM, RAM, flash, capteurs |
+-------------------------------------------+
```

**Android** remplit ces couches ainsi :

| Couche | Android |
| --- | --- |
| Noyau | Noyau Linux (GKI) + pilotes du fabricant sous forme de modules |
| HAL | Interfaces AIDL/HIDL : caméra, audio, capteurs, radio... |
| Runtime et bibliothèques | ART (Android Runtime) exécute le bytecode DEX ; bibliothèques natives (libc Bionic, SQLite, OpenGL ES, Media) |
| Framework | Services Java/Kotlin dans `system_server` : ActivityManager, PackageManager, WindowManager... |
| Applications | Applications système et applications installées, chacune dans son bac à sable |

La communication entre couches et entre processus passe par **Binder**, un mécanisme d'IPC propre à Android, implémenté dans le noyau.

**iOS** suit la même logique avec d'autres noms : noyau XNU (Mach + BSD), Core OS, Core Services, Media, puis Cocoa Touch / SwiftUI pour les applications.

<div class="sim" data-sim="stack"></div>

## A.3 Les quatre composants d'un Linux embarqué

Sous les couches hautes, tout système Linux embarqué (un téléphone Android, une box, une borne de paiement) repose sur quatre composants :

1. **La chaîne de compilation croisée (toolchain).** On compile sur un PC x86_64 du code qui tournera sur un processeur ARM. Il faut donc un compilateur « croisé » : `aarch64-linux-gcc`.
2. **Le chargeur d'amorçage (bootloader).** Il initialise la RAM et charge le noyau. Sur téléphone : ABL/U-Boot ; dans ce codelab, QEMU joue ce rôle en chargeant directement le noyau.
3. **Le noyau Linux.** Ordonnanceur, mémoire, pilotes, systèmes de fichiers, réseau.
4. **Le système de fichiers racine (rootfs).** Le premier programme (`init`), les bibliothèques, les commandes et les fichiers de configuration.

**Buildroot** est un outil qui construit ces quatre composants d'un coup à partir des sources, selon une configuration. **Yocto** fait la même chose à plus grande échelle (utilisé dans l'industrie automobile, par exemple). **AOSP** est l'équivalent pour Android, mais sa compilation demande environ 400 Go de disque et 64 Go de RAM.

## A.4 La séquence de démarrage

```
Mise sous tension
   -> ROM de démarrage du SoC (code gravé, vérifie le bootloader)
   -> Bootloader (initialise la RAM, charge noyau + device tree)
   -> Noyau Linux (initialise les pilotes, monte le rootfs)
   -> init (premier processus, PID 1)
   -> Services système
   -> Interface utilisateur / applications
```

| Étape | Android | Votre système Buildroot |
| --- | --- | --- |
| PID 1 | `init` d'Android, piloté par les fichiers `init.rc` | `init` de BusyBox, piloté par `/etc/inittab` |
| Services | `servicemanager`, `surfaceflinger`, puis **Zygote** qui démarre `system_server` | Scripts `/etc/init.d/S??*` lancés dans l'ordre par `/etc/init.d/rcS` |
| Applications | Chaque application est un processus « cloné » depuis Zygote | Un shell sur la console série |

<div class="sim" data-sim="boot"></div>

## A.5 OS généraliste ou OS temps réel ?

Un **RTOS** (FreeRTOS, Zephyr) garantit qu'une tâche répond avant une échéance fixée. Il tourne sur de petits microcontrôleurs, sans protection mémoire. Un **OS généraliste** (Linux, XNU) optimise le débit moyen et l'équité. Dans un téléphone, les deux cohabitent : Linux sur le processeur principal, un RTOS dans le modem ou le capteur de mouvement. La semaine 2 montre comment rendre Linux lui-même temps réel (PREEMPT_RT).

## A.6 Quiz (à rendre avec le compte rendu)

1. Citez deux contraintes d'un appareil mobile et la réponse de l'OS à chacune.
2. À quoi sert la couche HAL d'Android ? Que se passerait-il sans elle ?
3. Quel est le rôle de Binder ?
4. Pourquoi a-t-on besoin d'une chaîne de compilation croisée pour un système embarqué ?
5. Nommez les quatre composants d'un Linux embarqué.
6. Quel est le PID du premier processus lancé par le noyau ? Comment s'appelle-t-il sur Android ?
7. Qu'est-ce que Zygote, et pourquoi accélère-t-il le lancement des applications ?
8. Donnez un exemple de RTOS présent à l'intérieur d'un smartphone.

---

# Partie B : Pratique

## Étape 1 : démarrer votre système

Dans le dossier de Buildroot :

```bash
cd ~/buildroot
./output/images/start-qemu.sh
```

Le noyau affiche ses messages de démarrage, puis :

```
Welcome to Buildroot
buildroot login:
```

Connectez-vous avec `root` (pas de mot de passe).

> **Pour quitter QEMU :** tapez `Ctrl+A`, relâchez, puis `X`. Ou tapez `poweroff` dans le système.

**Point de contrôle 1 :** vous avez un prompt `#`. Faites une capture d'écran.

## Étape 2 : explorer le système

Tapez chaque commande et notez la réponse dans votre compte rendu.

```bash
uname -a                 # version du noyau et architecture
cat /proc/cpuinfo        # processeur émulé
free                     # mémoire totale et utilisée
ps                       # processus en cours
cat /etc/inittab         # ce que fait init au démarrage
ls /etc/init.d/          # scripts de démarrage
ls -l /bin | head        # où pointent les commandes ?
df -h /                  # taille du rootfs
dmesg | tail -n 20       # derniers messages du noyau
```

Remarquez que presque toutes les commandes de `/bin` sont des liens vers un seul programme : **BusyBox**. C'est ce qui permet un système complet en quelques mégaoctets.

**Point de contrôle 2 :** vous savez dire quel est le PID 1, combien de processus tournent et combien de mémoire est libre.

Quittez QEMU (`poweroff`).

## Étape 3 : observer la construction côté PC

Sur votre PC (pas dans QEMU) :

```bash
cd ~/buildroot
ls output/
ls output/host/bin/ | grep aarch64 | head
file output/target/bin/busybox
ls -lh output/images/
```

- `output/host/` contient la chaîne de compilation croisée (composant 1).
- `output/build/` contient les sources compilées de chaque paquet.
- `output/target/` est le rootfs avant d'être emballé (composant 4).
- `output/images/Image` est le noyau (composant 3).

La commande `file` doit répondre `ELF 64-bit LSB executable, ARM aarch64` : votre PC x86_64 a produit un programme qu'il ne peut pas exécuter lui-même.

## Étape 4 : personnaliser le système

Ouvrez le menu de configuration :

```bash
make menuconfig
```

Dans **System configuration**, modifiez :

| Option | Nouvelle valeur |
| --- | --- |
| System hostname | `iam-<votre nom>` (sans espace ni accent) |
| System banner | `Bienvenue sur l'OS de <votre nom>` |
| Root password | un mot de passe de votre choix |

Sauvegardez (`Save`) et quittez (`Exit`).

## Étape 5 : ajouter un service au démarrage

Un « overlay » est un dossier dont le contenu est copié tel quel dans le rootfs. Créez-en un, avec un script de démarrage :

```bash
mkdir -p ~/buildroot/overlay-iam/etc/init.d
nano ~/buildroot/overlay-iam/etc/init.d/S99bonjour
```

Contenu du fichier :

```sh
#!/bin/sh
case "$1" in
  start)
    echo "[S99bonjour] Système prêt après $(cut -d' ' -f1 /proc/uptime) s"
    ;;
esac
```

Rendez-le exécutable :

```bash
chmod +x ~/buildroot/overlay-iam/etc/init.d/S99bonjour
```

Déclarez l'overlay : `make menuconfig` > **System configuration** > **Root filesystem overlay directories**, et tapez `$(TOPDIR)/overlay-iam`. Sauvegardez.

## Étape 6 : reconstruire et vérifier

```bash
make
./output/images/start-qemu.sh
```

Cette fois, la reconstruction ne prend que quelques minutes : Buildroot ne recompile que ce qui a changé.

**Point de contrôle 3 :** au démarrage, vous voyez la ligne `[S99bonjour] Système prêt après ... s`, votre bannière, puis votre nom d'hôte dans l'invite de connexion (`iam-<votre nom> login:`). Le mot de passe est demandé. Une fois connecté, `hostname` affiche aussi votre nom d'hôte. Faites une capture d'écran.

## Étape 7 : mesurer

Dans le système démarré :

```bash
cat /proc/uptime
ps | wc -l
```

(`/proc/uptime` donne le temps écoulé depuis le démarrage du noyau, en secondes. Les messages de `dmesg` n'ont pas d'horodatage dans cette configuration : on l'activera au codelab 3.)

Sur le PC :

```bash
ls -lh output/images/Image output/images/rootfs.ext4
du -sh output/target
```

Remplissez ce tableau dans votre compte rendu :

| Mesure | Votre valeur |
| --- | --- |
| Taille du noyau (`Image`) | |
| Taille du rootfs (`output/target`) | |
| Temps affiché par S99bonjour | |
| Nombre de processus après connexion (`ps \| wc -l`) | |

Pour comparaison : une image système Android pèse plusieurs gigaoctets et démarre en 20 à 60 secondes.

## Dépannage

| Problème | Solution |
| --- | --- |
| `start-qemu.sh: No such file or directory` | La compilation n'est pas terminée. Relancez `make` et lisez la dernière erreur |
| Le terminal ne répond plus après le démarrage | Appuyez sur Entrée. Pour quitter : `Ctrl+A` puis `X` |
| S99bonjour ne s'affiche pas | Vérifiez le `chmod +x` et le nom du fichier, qui doit commencer par `S` |
| La bannière n'a pas changé | Vous n'avez pas sauvegardé dans `menuconfig`, ou `make` n'a pas été relancé |
| `Your PATH contains spaces` (WSL2) | Refaites l'étape 4 de la fiche d'installation |

---

# Rendu (jeudi 14/01, 23h59)

Un fichier PDF nommé `CL1_<Nom>_<Prénom>.pdf`, contenant :

1. Les réponses au quiz de la partie A.
2. Les sorties de l'étape 2, avec une phrase d'explication pour chacune.
3. Les captures des points de contrôle 1 et 3.
4. Le tableau de mesures de l'étape 7.
5. **Réflexion (10 lignes maximum) :** comparez votre système à Android. Quelles couches de l'architecture de la partie A.2 sont présentes dans votre système, et lesquelles manquent ?

## Barème (/20)

| Critère | Points |
| --- | --- |
| Quiz (8 questions) | 6 |
| Exploration expliquée (étape 2) | 3 |
| Personnalisation fonctionnelle (captures, bannière, nom, mot de passe) | 4 |
| Service S99bonjour qui s'exécute au démarrage | 3 |
| Tableau de mesures complet et cohérent | 2 |
| Réflexion | 2 |
