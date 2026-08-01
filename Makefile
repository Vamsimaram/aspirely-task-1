# =============================================================================
# Northwind Platform — developer command surface
# =============================================================================
# Every common workflow is one command. Run `make` or `make help` to list them.
#
# Recipe lines MUST be indented with a TAB, not spaces. If you get
# "missing separator", that is why.
# =============================================================================

.DEFAULT_GOAL := help
SHELL := /bin/bash

# Repo-local bin directory holding a generated `pnpm` shim.
#
# Two things need pnpm and neither can be satisfied by "corepack pnpm" alone:
#   1. Turborepo shells out to `pnpm` BY NAME, so it must be findable on PATH.
#   2. `corepack enable` — the normal way to put it there — fails with EACCES on
#      a root-owned Node install when you have no sudo.
#
# So `_ensure-pnpm` always writes a shim here and we invoke it by ABSOLUTE path.
# The absolute path matters: GNU Make caches its PATH directory listing at
# startup, so a shim created during the run is invisible to Make's own command
# lookup. Child processes (pnpm, turbo) do a fresh lookup and find it via the
# exported PATH below.
LOCAL_BIN := $(CURDIR)/.bin
export PATH := $(LOCAL_BIN):$(PATH)

PNPM := $(LOCAL_BIN)/pnpm

# Docker Compose v2 is a docker subcommand; v1 was a separate binary.
# Support both so nobody is blocked by an older install.
COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then echo "docker compose"; \
	elif command -v docker-compose >/dev/null 2>&1; then echo "docker-compose"; \
	else echo "docker compose"; fi)

# Declare every target as phony — none of them produce a file of that name.
.PHONY: help setup dev dev-host lint lint-fix format format-check test test-watch \
        typecheck build check up down restart logs ps shell db-shell db-reset \
        clean doctor _ensure-pnpm _require-env

# -----------------------------------------------------------------------------
# help — self-documenting. Any target with a `## comment` shows up here.
# -----------------------------------------------------------------------------
help: ## Show this help message
	@echo ""
	@echo "  Northwind Platform — available commands"
	@echo "  ---------------------------------------"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| sort \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'
	@echo ""

# -----------------------------------------------------------------------------
# Primary workflows (required by Sprint 1: setup / dev / lint / test)
# -----------------------------------------------------------------------------

setup: ## First-time setup: create .env, enable pnpm, install dependencies
	@echo "==> Checking prerequisites"
	@command -v node >/dev/null 2>&1 || { echo "ERROR: node is not installed. See README.md > Prerequisites."; exit 1; }
	@node -e 'const [maj]=process.versions.node.split(".").map(Number); if (maj < 20) { console.error("ERROR: Node 20+ required, found "+process.version); process.exit(1); }'
	@echo "    node $$(node --version)"
	@echo "==> Enabling pnpm via corepack"
	@$(MAKE) --no-print-directory _ensure-pnpm
	@echo "    pnpm $$($(PNPM) --version)"
	@echo "==> Creating .env from .env.example"
	@if [ -f .env ]; then \
		echo "    .env already exists — leaving it untouched"; \
	else \
		cp .env.example .env && echo "    created .env (defaults work as-is)"; \
	fi
	@echo "==> Installing workspace dependencies"
	@$(PNPM) install
	@echo "==> Building shared packages"
	@# apps/* import @northwind/shared from its compiled dist/, so a freshly
	@# installed workspace cannot run until this exists. Doing it here means
	@# `make dev-host`, your editor's type resolution, and a bare `pnpm dev`
	@# all work immediately after setup.
	@$(PNPM) --filter @northwind/shared build
	@echo ""
	@echo "Setup complete. Next step:  make dev"
	@echo ""

dev: ## Start the full stack (app + db) in Docker with hot reload
	@echo "==> Starting Northwind stack (Ctrl-C to stop)"
	@$(MAKE) --no-print-directory _require-env
	$(COMPOSE) up --build

dev-host: _ensure-pnpm ## Run the API on your host, with only the db in Docker
	@$(MAKE) --no-print-directory _require-env
	$(COMPOSE) up -d db
	@echo "==> Building @northwind/shared"
	@$(PNPM) --filter @northwind/shared build
	@echo "==> Waiting for Postgres to accept connections"
	@bash infra/scripts/wait-for-db.sh
	@echo "==> Starting API on the host"
	@# Load .env into this process. Docker does it for containers via env_file,
	@# but a host-run process gets nothing unless we export it here — without
	@# this the API silently falls back to schema defaults and ignores every
	@# value you edited in .env.
	@set -a; . ./.env; set +a; $(PNPM) --filter @northwind/api dev

lint: _ensure-pnpm ## Lint every package in the workspace
	$(PNPM) run lint

lint-fix: _ensure-pnpm ## Lint and auto-fix what can be fixed
	$(PNPM) run lint:fix

test: _ensure-pnpm ## Run the full test suite
	$(PNPM) run test

# -----------------------------------------------------------------------------
# Supporting workflows
# -----------------------------------------------------------------------------

test-watch: _ensure-pnpm ## Run tests in watch mode (API package)
	$(PNPM) --filter @northwind/api test:watch

typecheck: _ensure-pnpm ## Type-check every package without emitting output
	$(PNPM) run typecheck

build: _ensure-pnpm ## Build every package for production
	$(PNPM) run build

format: _ensure-pnpm ## Auto-format all source files with Prettier
	$(PNPM) run format

format-check: _ensure-pnpm ## Verify formatting without writing changes (used by CI)
	$(PNPM) run format:check

check: ## Run CI's non-Docker checks: format, lint, typecheck, test, build
	@$(MAKE) --no-print-directory format-check
	@$(MAKE) --no-print-directory lint
	@$(MAKE) --no-print-directory typecheck
	@$(MAKE) --no-print-directory test
	@$(MAKE) --no-print-directory build
	@echo ""
	@echo "All checks passed."
	@echo "Note: CI additionally builds the Docker images and boots the stack."
	@echo "      Run 'make up' to exercise that path locally."

# -----------------------------------------------------------------------------
# Container management
# -----------------------------------------------------------------------------

up: ## Start the stack in the background
	@$(MAKE) --no-print-directory _require-env
	$(COMPOSE) up -d --build

down: ## Stop the stack (database data is preserved)
	$(COMPOSE) down

restart: ## Restart the stack from scratch
	@$(MAKE) --no-print-directory down
	@$(MAKE) --no-print-directory up

logs: ## Tail logs from every service
	$(COMPOSE) logs -f --tail=100

ps: ## Show the status of each service
	$(COMPOSE) ps

shell: ## Open a shell inside the running app container
	$(COMPOSE) exec app sh

db-shell: ## Open a psql session against the dev database
	@# Read credentials from .env, not from whatever happens to be exported in
	@# your shell — otherwise this connects as the default user and fails
	@# against any database configured with custom credentials.
	@set -a; [ -f .env ] && . ./.env; set +a; \
		$(COMPOSE) exec db psql -U "$${POSTGRES_USER:-northwind}" -d "$${POSTGRES_DB:-northwind_dev}"

db-reset: ## DESTRUCTIVE — delete the database volume and re-seed from scratch
	@echo "This deletes ALL local database data and re-runs infra/db/init."
	@read -p "Type 'yes' to continue: " ans; [ "$$ans" = "yes" ] || { echo "Aborted."; exit 1; }
	$(COMPOSE) down -v
	$(COMPOSE) up -d db
	@bash infra/scripts/wait-for-db.sh
	@echo "Database reset."

# -----------------------------------------------------------------------------
# Housekeeping
# -----------------------------------------------------------------------------

clean: ## Remove build output, caches, and installed dependencies
	@echo "==> Removing build artefacts and node_modules"
	@rm -rf node_modules .turbo
	@rm -rf apps/*/node_modules apps/*/dist apps/*/.turbo apps/*/coverage
	@rm -rf packages/*/node_modules packages/*/dist packages/*/.turbo packages/*/coverage
	@find . -name '*.tsbuildinfo' -not -path './.git/*' -delete 2>/dev/null || true
	@echo "Clean. Run 'make setup' to reinstall."

doctor: ## Diagnose a broken local environment
	@echo ""
	@echo "  Environment report"
	@echo "  ------------------"
	@printf "  %-16s" "node:";    command -v node >/dev/null 2>&1 && node --version || echo "MISSING — install Node 20+"
	@printf "  %-16s" "pnpm:";    $(PNPM) --version 2>/dev/null || echo "MISSING — run 'corepack enable'"
	@printf "  %-16s" "docker:";  command -v docker >/dev/null 2>&1 && docker --version || echo "MISSING — install Docker Desktop"
	@printf "  %-16s" "compose:"; $(COMPOSE) version --short 2>/dev/null || echo "MISSING — update Docker Desktop"
	@printf "  %-16s" "make:";    $(MAKE) --version | head -n1
	@printf "  %-16s" ".env:";    test -f .env && echo "present" || echo "MISSING — run 'make setup'"
	@printf "  %-16s" "deps:";    test -d node_modules && echo "installed" || echo "MISSING — run 'make setup'"
	@echo ""
	@echo "  Docker daemon:"
	@docker info >/dev/null 2>&1 && echo "    running" || echo "    NOT running — start Docker Desktop"
	@echo ""

# -----------------------------------------------------------------------------
# Internal guards (prefixed with _ so they stay out of `make help`)
# -----------------------------------------------------------------------------

# Guarantee a usable `pnpm` at $(LOCAL_BIN)/pnpm, and on PATH for child tools.
#
# Idempotent and cheap, so every pnpm-using target depends on it — a developer
# who deletes .bin/ or skips `make setup` still gets a working `make test`.
#
# The generated shim delegates to whichever pnpm we found: a real global install
# if one exists, otherwise corepack (which honours the `packageManager` version
# pinned in package.json). Either way the team runs the same pnpm version.
_ensure-pnpm:
	@command -v node >/dev/null 2>&1 || { echo "ERROR: node is not installed. See README.md > Prerequisites."; exit 1; }
	@mkdir -p $(LOCAL_BIN)
	@if [ ! -x $(LOCAL_BIN)/pnpm ]; then \
		corepack prepare pnpm@9.12.3 --activate >/dev/null 2>&1 || true; \
		real_pnpm=$$(PATH=$$(echo "$$PATH" | sed "s|$(LOCAL_BIN):||g") command -v pnpm 2>/dev/null); \
		if [ -n "$$real_pnpm" ]; then \
			target="exec $$real_pnpm \"\$$@\""; \
		elif corepack pnpm --version >/dev/null 2>&1; then \
			target='exec corepack pnpm "$$@"'; \
		else \
			echo "ERROR: pnpm is unavailable and corepack cannot provide it."; \
			echo "Install it manually with:  npm install -g pnpm@9.12.3"; \
			exit 1; \
		fi; \
		{ \
			echo '#!/bin/sh'; \
			echo '# Generated by the Makefile. Gives tools that invoke `pnpm` by name'; \
			echo '# (Turborepo) something to find on PATH, at the version pinned in'; \
			echo '# package.json. Safe to delete — any make target recreates it.'; \
			echo "$$target"; \
		} > $(LOCAL_BIN)/pnpm; \
		chmod +x $(LOCAL_BIN)/pnpm; \
	fi
	@$(LOCAL_BIN)/pnpm --version >/dev/null 2>&1 || { \
		echo "ERROR: the pnpm shim at $(LOCAL_BIN)/pnpm is not working."; \
		echo "Delete it and re-run 'make setup':  rm -rf .bin && make setup"; \
		exit 1; \
	}

_require-env:
	@if [ ! -f .env ]; then \
		echo "No .env found — creating one from .env.example"; \
		cp .env.example .env; \
	fi
	@if ! docker info >/dev/null 2>&1; then \
		echo "ERROR: the Docker daemon is not running. Start Docker Desktop and retry."; \
		exit 1; \
	fi
