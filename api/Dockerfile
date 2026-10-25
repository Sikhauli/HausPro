FROM node:22-bookworm-slim AS build
WORKDIR /app

# Prisma 6 needs OpenSSL available to select the correct Linux engine.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --no-audit

COPY prisma ./prisma
# Use placeholders in the build stage only; Prisma generation does not connect to a database.
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/hauspro?schema=public" \
    DIRECT_URL="postgresql://build:build@127.0.0.1:5432/hauspro?schema=public"
RUN ./node_modules/.bin/prisma generate

COPY nest-cli.json tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Keep the runtime OpenSSL ABI aligned with the engine selected in the build stage.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
# Do not run install scripts here: the generated Prisma Client and engines are
# copied from the build stage below, avoiding downloads as the non-root user.
RUN npm ci --omit=dev --ignore-scripts --no-audit \
  && npm cache clean --force

COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
# The CLI and its exact engine package are required for migrate deploy.
# Copy both from the same locked build to prevent runtime engine downloads.
COPY --from=build /app/node_modules/prisma ./node_modules/prisma
COPY --from=build /app/node_modules/@prisma/engines ./node_modules/@prisma/engines
COPY --from=build /app/node_modules/.bin ./node_modules/.bin
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma

USER node
EXPOSE 3000

# Keep reviewed migrations in the startup path; migration failure stops startup
# rather than serving requests against an unknown schema.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
