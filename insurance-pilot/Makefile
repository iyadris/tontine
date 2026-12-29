# Pilote Assurance : commandes locales. `make` seul affiche l'aide.
# La base locale est le fichier pilot.db (DATABASE_URL de .env.local). La prod n'est jamais touchée ici.

SHELL := /bin/bash
DB    ?= pilot.db
PORT  ?= 3300

# Vitest 4 demande Node >= 20.19 : on prend le plus récent installé par nvm, s'il y en a un.
NVM_NODE := $(lastword $(sort $(wildcard $(HOME)/.nvm/versions/node/v2*/bin)))
ifneq ($(NVM_NODE),)
export PATH := $(NVM_NODE):$(PATH)
NPX := $(NVM_NODE)/npx
NPM := $(NVM_NODE)/npm
else
NPX := npx
NPM := npm
endif

.DEFAULT_GOAL := help
.PHONY: help install dev fresh demo reset seed test typecheck build check

help: ## Liste des commandes
	@grep -hE '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

install: ## Installe les dépendances
	$(NPM) install

dev: ## Lance l'application sur http://localhost:3300 (base actuelle)
	$(NPX) next dev -p $(PORT)

fresh: reset dev ## Repart d'une base vide, puis lance l'application

demo: reset seed dev ## Base de démo (8 membres, 6 mois), puis lance l'application

reset: ## Efface la base locale (demande confirmation)
	@if [ -f "$(DB)" ]; then \
	  read -p "Effacer la base locale $(DB) ? [o/N] " r; \
	  [[ "$$r" == [oOyY] ]] || { echo "Annulé."; exit 1; }; \
	  rm -f "$(DB)" "$(DB)-shm" "$(DB)-wal" "$(DB)-journal"; echo "Base $(DB) effacée."; \
	else echo "Pas de base $(DB) : rien à effacer."; fi

seed: ## Remplit la base locale avec la démo (base vide seulement)
	DATABASE_URL=file:./$(DB) $(NPX) tsx scripts/seed.ts

test: ## Tests (mémoire + SQLite)
	$(NPX) vitest run

typecheck: ## Vérification des types
	$(NPX) tsc --noEmit

build: ## Build de production, sans gêner le serveur de dev
	NEXT_DIST_DIR=.next-build-check $(NPX) next build; s=$$?; rm -rf .next-build-check; git checkout -q -- tsconfig.json 2>/dev/null; exit $$s

check: typecheck test build ## Tout vérifier avant de pousser
