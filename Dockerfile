FROM oven/bun:1
WORKDIR /app

# Install dependencies first (better layer caching).
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

# Application source, then build the client bundle.
COPY . .
RUN bun run build

ENV PORT=3000
ENV DATABASE_PATH=/app/data/app.db
EXPOSE 3000

CMD ["bun", "run", "start"]
