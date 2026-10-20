# FROM node:22-bookworm-slim AS build
# WORKDIR /app
# RUN echo "audit=false" > /root/.npmrc
# COPY package*.json ./
# RUN npm ci --no-audit
# COPY prisma ./prisma
# RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/hauspro?schema=public npx prisma generate
# COPY nest-cli.json tsconfig*.json ./
# COPY src ./src
# RUN npm run build

# FROM node:22-bookworm-slim AS runtime
# ENV NODE_ENV=production
# WORKDIR /app
# RUN echo "audit=false" > /root/.npmrc
# COPY package*.json ./
# RUN npm ci --omit=dev --ignore-scripts --no-audit && npm cache clean --force
# COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
# COPY --from=build /app/dist ./dist
# COPY --from=build /app/prisma ./prisma
# USER node
# EXPOSE 3000
# CMD ["node", "dist/main.js"]




# FROM node:22-bookworm-slim AS build
FROM node:22.18.0-bookworm-slim AS build
WORKDIR /app

# Install OpenSSL first so the layer is cached and fails fast if the mirror is unreachable
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY node_modules ./node_modules
COPY prisma ./prisma
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/hauspro?schema=public ./node_modules/.bin/prisma generate
COPY nest-cli.json tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Required at runtime: Prisma's query engine links against libssl.so.3
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package.json package-lock.json ./
COPY node_modules ./node_modules

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]