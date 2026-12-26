# Makefile du module iam (compilation hors de l'arbre du noyau)
obj-m := iam.o

BR      ?= $(HOME)/buildroot
KDIR    ?= $(wildcard $(BR)/output/build/linux-[0-9]*)
CROSS   ?= $(BR)/output/host/bin/aarch64-linux-

all:
	$(MAKE) -C $(KDIR) M=$(CURDIR) ARCH=arm64 CROSS_COMPILE=$(CROSS) modules

clean:
	$(MAKE) -C $(KDIR) M=$(CURDIR) ARCH=arm64 CROSS_COMPILE=$(CROSS) clean
