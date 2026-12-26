// SPDX-License-Identifier: GPL-2.0
/*
 * iam.c - Pilote caractère minimal : /dev/iam
 * Codelab 4, Systèmes d'exploitation mobiles (IAM 1).
 *
 * - lire /dev/iam renvoie le dernier message écrit et un compteur de lectures ;
 * - écrire dans /dev/iam remplace le message (64 octets maximum).
 */
#include <linux/fs.h>
#include <linux/init.h>
#include <linux/miscdevice.h>
#include <linux/module.h>
#include <linux/mutex.h>
#include <linux/uaccess.h>

#define TAILLE_MAX 64

static char message[TAILLE_MAX] = "Bonjour depuis le noyau\n";
static size_t longueur = 24;
static unsigned int lectures;
static DEFINE_MUTEX(verrou);

static char *proprietaire = "IAM";
module_param(proprietaire, charp, 0444);
MODULE_PARM_DESC(proprietaire, "Nom affiché au chargement du module");

static ssize_t iam_read(struct file *f, char __user *buf, size_t n, loff_t *pos)
{
	char sortie[TAILLE_MAX + 32];
	int taille;
	ssize_t ret;

	mutex_lock(&verrou);
	if (*pos == 0)
		lectures++;
	taille = scnprintf(sortie, sizeof(sortie), "[%u] %.*s",
			   lectures, (int)longueur, message);
	mutex_unlock(&verrou);

	/* Copie vers l'espace utilisateur, en tenant compte de la position. */
	ret = simple_read_from_buffer(buf, n, pos, sortie, taille);
	return ret;
}

static ssize_t iam_write(struct file *f, const char __user *buf, size_t n, loff_t *pos)
{
	size_t a_copier = min_t(size_t, n, TAILLE_MAX - 1);

	mutex_lock(&verrou);
	if (copy_from_user(message, buf, a_copier)) {
		mutex_unlock(&verrou);
		return -EFAULT;
	}
	message[a_copier] = '\0';
	longueur = a_copier;
	mutex_unlock(&verrou);

	pr_info("iam: nouveau message (%zu octets)\n", a_copier);
	return n;	/* on « consomme » tout, même au-delà de 63 octets */
}

static const struct file_operations iam_fops = {
	.owner = THIS_MODULE,
	.read  = iam_read,
	.write = iam_write,
};

static struct miscdevice iam_dev = {
	.minor = MISC_DYNAMIC_MINOR,
	.name  = "iam",		/* crée /dev/iam */
	.fops  = &iam_fops,
	.mode  = 0600,		/* lecture/écriture pour root seulement */
};

static int __init iam_init(void)
{
	int err = misc_register(&iam_dev);

	if (err) {
		pr_err("iam: échec de misc_register (%d)\n", err);
		return err;
	}
	pr_info("iam: pilote chargé pour %s, /dev/iam prêt\n", proprietaire);
	return 0;
}

static void __exit iam_exit(void)
{
	misc_deregister(&iam_dev);
	pr_info("iam: pilote déchargé après %u lectures\n", lectures);
}

module_init(iam_init);
module_exit(iam_exit);

MODULE_LICENSE("GPL");
MODULE_AUTHOR("IAM 1");
MODULE_DESCRIPTION("Pilote caractère minimal pour le codelab 4");
