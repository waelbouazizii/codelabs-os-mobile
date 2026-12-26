# Préparer son environnement (à faire avant le vendredi 08/01)

**Durée estimée :** 30 min de manipulations + 30 à 60 min de compilation (sans surveillance)
**Module :** Systèmes d'exploitation mobiles, IAM 1

## Ce que vous allez préparer

Pendant tout le module, vous allez construire votre propre système Linux embarqué et le démarrer dans un émulateur de carte ARM 64 bits. Aucune carte physique n'est nécessaire.

À la fin de cette fiche, vous aurez :

- un environnement Linux (natif ou WSL2) avec les outils de compilation ;
- l'émulateur QEMU pour ARM 64 bits ;
- Buildroot téléchargé, et **votre première image système en cours de compilation**.

> **Pourquoi avant la séance ?** La première compilation dure de 30 à 60 minutes. Si vous la lancez au labo, vous passez la séance à attendre.

## Prérequis matériels

| Élément | Minimum | Conseillé |
| --- | --- | --- |
| Système | Ubuntu 22.04 ou 24.04 (natif ou WSL2 sous Windows 10/11) | Ubuntu 24.04 |
| RAM | 4 Go | 8 Go ou plus |
| Disque libre | 20 Go | 30 Go |
| Connexion internet | Nécessaire pendant la 1re compilation (téléchargement des sources) | |

## Étape 1 : avoir un Linux

**Vous êtes déjà sous Ubuntu :** passez à l'étape 2.

**Vous êtes sous Windows :** installez WSL2. Ouvrez PowerShell **en administrateur** et tapez :

```powershell
wsl --install -d Ubuntu-24.04
```

Redémarrez, puis ouvrez « Ubuntu » depuis le menu Démarrer et créez votre utilisateur.

> **Important (WSL2) :** travaillez toujours dans votre dossier Linux (`~`), jamais dans `/mnt/c/...`. Le disque Windows est lent depuis WSL et la compilation échouerait ou prendrait des heures.

## Étape 2 : installer les outils

```bash
sudo apt update
sudo apt install -y build-essential git wget cpio unzip rsync bc file \
    libncurses-dev python3 patch perl qemu-system-arm
```

Vérifiez QEMU :

```bash
qemu-system-aarch64 --version
```

Sortie attendue (le numéro peut varier) :

```
QEMU emulator version 8.2.2 (Debian 1:8.2.2+ds-0ubuntu1)
```

## Étape 3 : télécharger Buildroot

Nous utilisons la version **LTS 2026.02** pour tout le module. Ne prenez pas une autre version.

```bash
cd ~
git clone https://gitlab.com/buildroot.org/buildroot.git
cd buildroot
git checkout 2026.02.x
```

## Étape 4 (WSL2 uniquement) : nettoyer le PATH

WSL ajoute les dossiers Windows au PATH, et ces chemins contiennent des espaces. Buildroot refuse alors de compiler. Tapez, dans le terminal où vous allez compiler :

```bash
export PATH=$(echo "$PATH" | tr ':' '\n' | grep -v '^/mnt/' | paste -sd:)
```

> Cette commande ne vaut que pour le terminal ouvert. Si vous en ouvrez un autre, retapez-la.

## Étape 5 : lancer la première compilation

```bash
cd ~/buildroot
make qemu_aarch64_virt_defconfig
make 2>&1 | tee build.log
```

- `make qemu_aarch64_virt_defconfig` choisit une configuration toute prête pour une carte ARM 64 bits virtuelle.
- `make` télécharge les sources (chaîne de compilation, noyau, BusyBox...) puis compile tout. **Laissez tourner.**

> **Ne tapez pas `make -j8`.** Buildroot parallélise déjà la compilation de chaque paquet tout seul.

## Point de contrôle

La compilation est terminée quand le terminal vous rend la main sans message `Error`. Vérifiez :

```bash
ls -lh output/images/
```

Vous devez voir au moins :

```
Image
rootfs.ext4
start-qemu.sh
```

Si c'est le cas, vous êtes prêt pour le codelab 1. **Ne démarrez pas encore le système**, on le fera ensemble.

## Dépannage

| Message | Cause | Solution |
| --- | --- | --- |
| `Your PATH contains spaces, TABs, and/or newline` | WSL2 : PATH Windows | Refaire l'étape 4 dans ce terminal |
| `You seem to have the current working directory in your PATH` | Un `.` ou un `::` dans le PATH | Même commande qu'à l'étape 4 |
| `No space left on device` | Disque plein | Libérer de la place, puis relancer `make` (il reprend où il s'est arrêté) |
| Échec de téléchargement (`wget` ... `failed`) | Réseau coupé ou site indisponible | Relancer `make` plus tard |
| La machine gèle | Pas assez de RAM | Fermer le navigateur et relancer `make` |

Si vous êtes bloqué, envoyez la fin du fichier `build.log` (`tail -n 30 build.log`) à votre enseignant avant le vendredi.
