ENV ?= development

# ─── Development ───────────────────────────────────────────
run:
	bun --env-file=.env.$(ENV) run --hot src/index.ts

install:
	bun install

test:
	bun run test

reset:
	bunx prisma migrate reset

prisma-init:
	bunx prisma init --datasource-provider postgresql

generate:
	bunx prisma generate --schema=prisma/schema.prisma

# Creates the database named in DATABASE_URL of .env.$(ENV) if it does not exist yet.
# Connects through the server's maintenance database ("postgres"). Needs psql on PATH.
#   make db-create            -> .env.development
#   make db-create ENV=local  -> .env.local
db-create:
	@command -v psql >/dev/null || { echo "❌ psql not found (install postgresql-client)"; exit 1; }
	@[ -f .env.$(ENV) ] || { echo "❌ .env.$(ENV) not found"; exit 1; }
	@url=$$(grep -E '^DATABASE_URL=' .env.$(ENV) | head -1 | cut -d= -f2- | tr -d '"'"'"' \r'); \
	[ -n "$$url" ] || { echo "❌ DATABASE_URL not set in .env.$(ENV)"; exit 1; }; \
	base=$${url%%\?*}; \
	name=$${base##*/}; \
	admin="$${base%/*}/postgres"; \
	case "$$name" in ""|*[!A-Za-z0-9_]*) echo "❌ Unsupported database name '$$name' (use letters, digits, _)"; exit 1;; esac; \
	if [ "$$(psql "$$admin" -tAc "SELECT 1 FROM pg_database WHERE datname='$$name'")" = "1" ]; then \
		echo "✅ Database '$$name' already exists"; \
	else \
		psql "$$admin" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$$name\"" && echo "✅ Database '$$name' created"; \
	fi

migrate:
	@if [ -z "$(name)" ]; then \
		echo "❌ Please provide migration name: make migrate name=your_name"; \
		exit 1; \
	fi
	bunx prisma migrate dev --name $(name) --schema=prisma/schema.prisma

seed:
	bun --env-file=.env.$(ENV) run prisma/seed.ts

# Postgres + Redis for local development
up:
	docker compose -f docker-compose.dev.yml up -d

down:
	docker compose -f docker-compose.dev.yml down

# Pertama kali deploy (dari nol)
prod-init:
	docker compose --env-file=.env.production down
	docker compose --env-file=.env.production up -d --build

# Update (push berikutnya) — tanpa `down`: image dibuild dulu sementara container lama masih
# melayani request, lalu container diganti (downtime hanya beberapa detik, session tetap aman).
prod-update:
	docker compose --env-file=.env.production up -d --build

prod-down:
	docker compose --env-file=.env.production down
