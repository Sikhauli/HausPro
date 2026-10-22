FROM node:22.18.0-bookworm-slim AS build
WORKDIR /app

# Install OpenSSL for Prisma's query engine.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Install dependencies inside the image; never depend on host node_modules.
COPY package.json package-lock.json ./
RUN npm ci --no-audit

COPY prisma ./prisma
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/hauspro?schema=public ./node_modules/.bin/prisma generate

COPY nest-cli.json tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Required at runtime: Prisma's query engine links against libssl.so.3.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Install only runtime dependencies, then copy the Prisma client generated in
# the build stage. This makes the image independent of local node_modules.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit && npm cache clean --force

COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
