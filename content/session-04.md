# Codelab 4 : Entrées-sorties, pilotes et sécurité

**Module :** Systèmes d'exploitation mobiles, IAM 1
**Séance :** vendredi 29/01 (cours 08h30, atelier 10h10, Labo 9)
**Durée estimée :** 1 h 15 de lecture + 3 h de pratique
**Rendu :** mercredi 03/02 avant 23h59 (avancé pour laisser le temps de préparer la soutenance du 05/02)

**Prérequis :** les codelabs 1 à 3 sont terminés. Android Studio et un émulateur sont installés. Pour la partie Android, utilisez une image **Google APIs** (et non **Google Play**), sur laquelle `adb root` fonctionne.

## Ce que vous allez apprendre

- Comment un OS communique avec le matériel : bus, interruptions, DMA, pilotes, device tree.
- Comment Android sépare les pilotes du framework (HAL) et gère la connectivité.
- Les mécanismes de sécurité d'un OS mobile : démarrage vérifié, bac à sable, SELinux, permissions, TEE.

## Ce que vous allez construire

Votre propre **pilote de périphérique** sous forme de module noyau : il crée un fichier `/dev/iam` que les programmes peuvent lire et écrire. Vous le protégerez avec les droits Unix, puis vous observerez les couches de sécurité supplémentaires d'Android sur l'émulateur.

---

# Partie A : Concepts (à lire avant la pratique)

## A.1 Comment le processeur parle au matériel

Un téléphone contient des dizaines de périphériques : écran tactile, caméras, capteurs, modem, Wi-Fi, Bluetooth, USB, stockage. Le processeur communique avec eux par trois mécanismes :

| Mécanisme | Principe | Exemple |
| --- | --- | --- |
| Registres mappés en mémoire (MMIO) | Le périphérique expose des registres à des adresses physiques ; le pilote les lit et les écrit comme de la mémoire | Allumer une LED, lire l'état d'un bouton |
| Interruptions | Le périphérique signale un événement ; le processeur suspend sa tâche et exécute le gestionnaire du pilote | Toucher l'écran, paquet réseau reçu |
| DMA (accès direct à la mémoire) | Le périphérique copie lui-même des données en RAM, sans le processeur | Image de la caméra, lecture de la flash |

Les périphériques sont reliés par des **bus** : I2C et SPI (capteurs, écran tactile), UART (modem, GPS, Bluetooth), USB, SDIO, PCIe, MIPI (caméra, écran).

## A.2 Les pilotes sous Linux

Un **pilote** est le code noyau qui sait parler à un périphérique précis. Linux distingue trois familles :

- **caractère** : flux d'octets (`/dev/ttyAMA0`, `/dev/input/event0`, capteurs) ;
- **bloc** : stockage par blocs (`/dev/vda`, `/dev/mmcblk0`) ;
- **réseau** : interfaces (`eth0`, `wlan0`), sans fichier dans `/dev`.

Pour un programme, un périphérique caractère est un **fichier** : on l'ouvre, on le lit, on l'écrit. Le noyau aiguille chaque `read` ou `write` vers les fonctions du pilote. Un pilote peut être intégré au noyau ou chargé comme **module** (`insmod`, `rmmod`) : c'est ainsi que les fabricants livrent leurs pilotes sur Android (noyau GKI commun + modules du fabricant).

Le noyau expose aussi les périphériques dans `/sys` (sysfs). Un démon (`mdev` dans votre système, `ueventd` sur Android) crée les fichiers de `/dev` quand un périphérique apparaît.

<div class="sim" data-sim="syscall"></div>

## A.3 Le device tree

Sur un PC, le matériel se découvre tout seul (PCI, ACPI). Sur un SoC ARM, la plupart des périphériques sont soudés à des adresses fixes, sans moyen de les découvrir. Le **device tree** est un fichier qui les décrit : adresse des registres, numéro d'interruption, horloges, et nom du pilote compatible.

```
uart@9000000 {
    compatible = "arm,pl011";       <- quel pilote utiliser
    reg = <0x0 0x9000000 0x0 0x1000>; <- adresse et taille des registres
    interrupts = <0x0 0x1 0x4>;     <- quelle interruption
};
```

Le bootloader le passe au noyau. Un même noyau peut ainsi démarrer sur des cartes différentes : seul le device tree change.

## A.4 E/S et connectivité sur Android

Android ajoute la **HAL** entre les pilotes Linux et le framework (codelab 1). Pour la caméra par exemple :

```
Application -> API Camera2 -> CameraService (system_server)
   -> HAL caméra (processus du fabricant, interface AIDL)
      -> pilote noyau (V4L2) -> capteur via MIPI/I2C
```

La connectivité suit le même principe : Wi-Fi (`wpa_supplicant` + pilote), Bluetooth (pile Bluetooth + HAL), réseau cellulaire (**RIL**, qui dialogue avec le modem, lui-même piloté par un RTOS), USB (modes MTP, ADB, partage de connexion).

## A.5 La sécurité d'un OS mobile, couche par couche

Un téléphone contient vos données les plus sensibles, se perd facilement et exécute des applications de sources variées. Sa sécurité repose sur plusieurs couches indépendantes : si l'une tombe, les autres tiennent (« défense en profondeur »).

| Couche | Mécanisme | Ce qu'il protège |
| --- | --- | --- |
| Démarrage vérifié | Chaîne de confiance : la ROM vérifie la signature du bootloader, qui vérifie le noyau, qui vérifie les partitions système (Android Verified Boot, dm-verity) | Un système modifié par un attaquant ne démarre pas, ou l'utilisateur est averti |
| Bac à sable par application | Chaque application a son propre UID Linux et son dossier `/data/data/<paquet>` | Une application ne lit pas les données d'une autre |
| SELinux (contrôle d'accès obligatoire) | Chaque processus et fichier a une étiquette ; une politique définit qui peut faire quoi, même pour root | Un service compromis reste confiné |
| Permissions | Accès aux ressources sensibles (caméra, position, contacts) accordé par l'utilisateur, à l'exécution | La vie privée |
| TEE (environnement d'exécution de confiance) | Un second OS isolé (ARM TrustZone) garde les clés, vérifie l'empreinte digitale | Les secrets, même si Android est compromis |
| Chiffrement | Données chiffrées par fichier, clés liées au code de verrouillage | Les données d'un téléphone perdu |
| Mises à jour | Correctifs de sécurité mensuels, mises à jour par modules (Mainline) | Les failles connues |

**Contrôle d'accès discrétionnaire (DAC)** : le propriétaire d'un fichier décide des droits (`chmod`), et root peut tout faire. **Contrôle d'accès obligatoire (MAC)** : une politique centrale décide, que l'on soit root ou non. Linux classique utilise le DAC ; Android ajoute le MAC avec SELinux en mode **enforcing** depuis Android 5.

<div class="sim" data-sim="access"></div>

## A.6 Quiz (à rendre avec le compte rendu)

1. Quelle est la différence entre une interruption et le DMA ? Donnez un exemple de chacun sur un téléphone.
2. Citez les trois familles de pilotes Linux, avec un exemple de fichier ou d'interface pour chacune.
3. Pourquoi les cartes ARM ont-elles besoin d'un device tree, alors qu'un PC n'en a pas besoin ?
4. Quel est l'intérêt de livrer les pilotes du fabricant sous forme de modules, plutôt que de les intégrer au noyau ?
5. Décrivez la chaîne de confiance du démarrage vérifié.
6. Comment Android empêche-t-il une application de lire les fichiers d'une autre ?
7. Quelle est la différence entre DAC et MAC ? Pourquoi SELinux protège-t-il même contre un processus root ?
8. À quoi sert le TEE ? Donnez un exemple d'utilisation.

---

# Partie B : Pratique

## Étape 1 : explorer les E/S de votre système

Démarrez votre système Buildroot et observez :

```bash
cat /proc/device-tree/model
ls /proc/device-tree/
ls /sys/bus/virtio/devices/
ls -l /dev/vda /dev/ttyAMA0
cat /proc/interrupts
cat /proc/devices
```

- `/proc/device-tree` est le device tree reçu de QEMU. Sur une carte ARM, il joue le rôle qu'ACPI tient sur un PC : c'est pourquoi vous avez pu retirer ACPI au codelab 3.
- `ls -l` montre la lettre `b` (bloc) ou `c` (caractère), et deux numéros : majeur (le pilote) et mineur (l'instance).
- `/proc/interrupts` compte les interruptions reçues par chaque périphérique.

Tapez quelques touches, puis relancez `cat /proc/interrupts` : quelle ligne a augmenté ?

## Étape 2 : écrire un pilote

Créez le dossier `~/iam-pilote` et téléchargez-y [iam.c](fichiers/iam-pilote/iam.c) et [Makefile](fichiers/iam-pilote/Makefile). Lisez `iam.c` et repérez :

- `iam_read` et `iam_write` : appelées quand un programme lit ou écrit `/dev/iam` ;
- `copy_from_user` et `simple_read_from_buffer` : le noyau ne doit jamais accéder directement à la mémoire d'un programme ;
- le `mutex` : deux programmes peuvent écrire en même temps ;
- `.mode = 0600` : les droits du fichier créé.

Compilez-le avec les sources du noyau de Buildroot :

```bash
cd ~/iam-pilote
make
file iam.ko
```

`file` doit indiquer `ELF 64-bit LSB relocatable, ARM aarch64`. Copiez le module dans l'overlay et reconstruisez l'image :

```bash
mkdir -p ~/buildroot/overlay-iam/root
cp iam.ko ~/buildroot/overlay-iam/root/
cd ~/buildroot && make
```

> Si vous recompilez le noyau plus tard, il faut aussi recompiler le module (`make clean && make` dans `iam-pilote`) : un module doit correspondre exactement à son noyau.

## Étape 3 : charger et utiliser le pilote

Démarrez le système, puis :

```bash
insmod /root/iam.ko proprietaire="<votre nom>"
dmesg | tail -n 3
lsmod
ls -l /dev/iam
cat /dev/iam
cat /dev/iam
echo "Mon premier pilote" > /dev/iam
cat /dev/iam
```

**Point de contrôle 1 :** le compteur augmente à chaque lecture et le message change après l'écriture. Dans `ls -l /dev/iam`, le numéro majeur est 10 : c'est celui de la famille « misc » dans `/proc/devices`. Retrouvez aussi `iam` dans `/sys/class/misc/`.

Déchargez-le et observez le message de sortie :

```bash
rmmod iam
dmesg | tail -n 2
ls /dev/iam
```

## Étape 4 : protéger le pilote

Rechargez le module, puis créez un utilisateur sans privilèges et essayez d'accéder au pilote :

```bash
insmod /root/iam.ko
adduser -D etudiant
su etudiant -c "cat /dev/iam"
su etudiant -c "id"
```

L'accès est refusé : le fichier appartient à root avec les droits `600`. Autorisez la lecture (et seulement la lecture) à tous :

```bash
chmod 644 /dev/iam
su etudiant -c "cat /dev/iam"
su etudiant -c "echo pirate > /dev/iam"
```

**Point de contrôle 2 :** `etudiant` peut lire mais pas écrire. C'est du **DAC** : root a choisi les droits, et root peut toujours tout faire. Testez-le : `echo root > /dev/iam` fonctionne.

## Étape 5 : la sécurité d'Android

Démarrez l'émulateur (image Google APIs), puis dans un terminal du PC :

**SELinux :**

```bash
adb shell getenforce
adb shell id
adb shell ps -AZ | head -n 15
adb shell ls -Z /system/bin/surfaceflinger /data
```

Chaque processus et chaque fichier a une étiquette (`u:r:init:s0`, `u:r:untrusted_app:s0:...`).

**Le bac à sable :**

```bash
adb shell ps -A -o USER,PID,NAME | grep u0_a | head
adb shell ls /data/data/com.android.settings
```

Chaque application tourne sous son propre utilisateur (`u0_a...`). Le shell n'a pas le droit de lire le dossier des Paramètres.

**SELinux protège même contre root :**

```bash
adb root
adb shell id
adb shell ls /data/data/com.android.settings
adb shell "cat /proc/1/environ" ; echo
adb shell dmesg | grep "avc: denied" | tail -n 5
```

Avec `adb root`, le DAC ne bloque plus. Sur l'émulateur, `adb root` vous place dans le domaine SELinux `su`, très permissif car réservé aux images de développement : certaines lectures réussissent. Sur un téléphone du commerce, ce domaine n'existe pas. Notez ce qui réussit et ce qui échoue, et repérez dans les lignes `avc: denied` ce que SELinux a refusé, et à quel domaine. Quittez le mode root :

```bash
adb unroot
```

**Permissions et démarrage vérifié :**

```bash
adb shell dumpsys package com.android.settings | grep -A 5 "runtime permissions" | head
adb shell getprop ro.boot.verifiedbootstate
adb shell getprop ro.boot.flash.locked
```

**Point de contrôle 3 :** vous avez le mode SELinux, deux étiquettes de processus, deux UID d'applications, une ligne `avc: denied` et l'état de démarrage vérifié.

## Dépannage

| Problème | Solution |
| --- | --- |
| `make` : `No such file or directory` vers `output/build/linux-...` | Le noyau n'est pas compilé, ou Buildroot n'est pas dans `~/buildroot` : lancez `make BR=<chemin vers buildroot>` |
| `insmod: ... Invalid module format` | Le module a été compilé avec un autre noyau. `make clean && make` dans `iam-pilote`, puis recopiez-le dans l'overlay et `make` dans Buildroot |
| `/dev/iam` n'apparaît pas | Regardez `dmesg` : `misc_register` a peut-être échoué |
| `adduser: /home/etudiant: No such file or directory` | Tapez `mkdir -p /home` puis recommencez |
| `adbd cannot run as root in production builds` | Vous utilisez une image Google Play : créez un émulateur avec une image Google APIs |
| Aucune ligne `avc: denied` | Essayez `adb shell "cat /proc/1/environ"` ou un autre accès refusé, puis relancez `dmesg` |

---

# Rendu (mercredi 03/02, 23h59)

Un fichier PDF nommé `CL4_<Nom>_<Prénom>.pdf`, contenant :

1. Les réponses au quiz de la partie A.
2. Les sorties de l'étape 1, avec la ligne de `/proc/interrupts` qui augmente quand vous tapez.
3. Les sorties des étapes 3 et 4 (chargement, lectures, écriture, déchargement, tests avec `etudiant`).
4. Les observations Android de l'étape 5.
5. **Analyse (15 lignes maximum) :**
    - Pourquoi le pilote utilise-t-il `copy_from_user` au lieu de lire directement le pointeur `buf` ? Que risquerait-on sinon ?
    - Dans votre système Buildroot, `root` peut tout faire sur `/dev/iam`. Comment Android empêcherait-il un service compromis, même root, d'accéder à un pilote sensible ?
    - Classez trois couches de sécurité de la partie A.5 de la plus importante à la moins importante pour un téléphone perdu dans la rue. Justifiez.

## Barème (/20)

| Critère | Points |
| --- | --- |
| Quiz (8 questions) | 6 |
| Exploration des E/S | 2 |
| Pilote compilé, chargé, lu et écrit | 4 |
| Protection DAC testée | 2 |
| Observations Android (SELinux, bac à sable, avc, démarrage vérifié) | 3 |
| Analyse | 3 |

# Bonus (+2, facultatif)

Ajoutez au pilote un fichier `/sys/class/misc/iam/compteur` qui affiche le nombre de lectures (indice : `DEVICE_ATTR_RO` et le champ `groups` de `struct miscdevice`).
