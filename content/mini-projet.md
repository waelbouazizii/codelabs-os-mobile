# Mini-projet : concevoir un OS embarqué sur mesure

**Module :** Systèmes d'exploitation mobiles, IAM 1 (atelier)
**Travail :** en binôme
**Jalons :** spécification le **jeudi 21/01** (23h59), soutenance le **vendredi 05/02**
**Poids :** spécification 15 % et soutenance 45 % de la note de l'atelier

## Le sujet

Vous êtes l'équipe système d'une entreprise qui fabrique un appareil mobile spécialisé. Votre mission : livrer **l'image Linux de cet appareil**, construite avec Buildroot, démarrée dans QEMU, et adaptée à son usage.

Choisissez **un** appareil dans la liste (deux binômes ne peuvent pas choisir le même ; premier arrivé, premier servi auprès de l'enseignant) :

| Appareil | Contrainte principale | Exemple de service à développer |
| --- | --- | --- |
| Terminal de paiement portable | Sécurité | Service qui journalise chaque « transaction » dans un fichier protégé |
| Traqueur GPS pour flotte de camions | Mémoire et autonomie | Service qui écrit une position simulée toutes les secondes |
| Caméra de surveillance connectée | Temps réel et E/S | Tâche périodique de « capture » à 30 images par seconde, avec mesure du retard |
| Terminal de livraison (scan de colis) | Temps de démarrage | Démarrage le plus court possible jusqu'au service de scan |
| Montre de suivi médical | Temps réel dur | Tâche qui lit un capteur simulé toutes les 10 ms, alerte si une échéance est ratée |
| Borne d'information touristique | Robustesse | Service redémarré automatiquement s'il plante, système de fichiers en lecture seule |

Vous pouvez proposer un autre appareil, à faire valider par l'enseignant avant le 15/01.

## Ce que doit contenir votre système

Votre image doit réutiliser et adapter ce que vous avez appris dans les codelabs :

1. **Noyau sur mesure** (codelab 3) : un fragment qui retire ce dont l'appareil n'a pas besoin et ajoute ce qu'il exige. Chaque ligne du fragment doit être justifiable.
2. **Ordonnancement adapté** (codelab 2) : choix justifié du noyau (standard ou PREEMPT_RT) et des politiques de vos tâches.
3. **Gestion de la mémoire** (codelab 3) : zRAM ou non, `oom_score_adj` de vos services, selon votre contrainte.
4. **Au moins un service à vous**, écrit en C, compilé en croisé et lancé au démarrage par un script `/etc/init.d/S??...` (codelabs 1 et 2).
5. **Un pilote ou une interface d'E/S** (codelab 4) : votre module `iam` modifié pour votre appareil (par exemple `/dev/capteur` qui renvoie une valeur simulée), ou une utilisation justifiée de `/sys` ou `/dev`.
6. **Durcissement** (codelab 4) : mot de passe root, utilisateur non privilégié pour votre service, droits des fichiers, services inutiles retirés.

## Jalon 1 : la spécification (jeudi 21/01)

Un document PDF de 3 pages maximum, nommé `MP_SPEC_<Nom1>_<Nom2>.pdf` :

1. **L'appareil** : à quoi il sert, qui l'utilise, son matériel supposé.
2. **Les exigences mesurables**, au moins trois, avec un chiffre. Exemples : « démarrage en moins de 2 s jusqu'au service », « retard maximal de la tâche de capture inférieur à 2 ms sous charge », « image noyau inférieure à 15 Mo ».
3. **L'architecture** : un schéma des couches (matériel simulé, noyau, pilotes, services, interface), sur le modèle du codelab 1.
4. **Les choix techniques prévus**, un par point de la liste ci-dessus, avec une phrase de justification.
5. **Le plan de test** : comment vous mesurerez chaque exigence (`cyclictest`, `/proc/uptime`, `ls -l Image`...).

### Barème de la spécification (/20)

| Critère | Points |
| --- | --- |
| Exigences claires et mesurables | 6 |
| Architecture cohérente avec l'appareil | 4 |
| Choix techniques justifiés | 6 |
| Plan de test réaliste | 4 |

## Jalon 2 : la soutenance (vendredi 05/02)

**15 minutes par binôme** : 5 minutes de présentation, 5 minutes de démonstration, 5 minutes de questions.

À apporter (sur clé USB ou dans un dépôt Git partagé avec l'enseignant) :

- le `defconfig` de votre projet (`make savedefconfig` produit `defconfig` dans le dossier Buildroot) ;
- vos fragments noyau, votre overlay et les sources de votre service et de votre pilote ;
- un fichier `README.md` qui explique comment reconstruire l'image ;
- vos mesures : un tableau qui reprend chaque exigence de la spécification, la valeur visée et la valeur obtenue.

**La démonstration** se fait en direct : démarrage de l'image dans QEMU, service qui tourne, pilote chargé, mesure d'au moins une exigence devant le jury.

**Les questions** portent sur vos choix et sur les concepts du module. Chaque membre du binôme doit pouvoir répondre seul.

### Barème de la soutenance (/20)

| Critère | Points |
| --- | --- |
| L'image démarre et le service fonctionne en démonstration | 5 |
| Exigences atteintes et mesurées (tableau visé / obtenu) | 5 |
| Qualité technique : fragment justifié, pilote, durcissement | 4 |
| Présentation claire, dans le temps | 2 |
| Réponses aux questions (note individuelle possible) | 4 |

## Règles

- Le code fourni dans les codelabs peut être réutilisé et modifié. Tout autre code récupéré doit être cité dans le `README.md`.
- L'usage d'outils d'IA est autorisé pour s'aider, à condition de pouvoir expliquer chaque ligne en soutenance. Une question à laquelle personne ne sait répondre sur son propre code fait perdre les points correspondants.
- Une exigence non atteinte mais **mesurée honnêtement et expliquée** rapporte plus qu'une exigence prétendument atteinte sans mesure.
