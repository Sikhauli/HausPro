# Haus Pro Enterprise Mobile + API

This workspace contains the reviewed Haus Pro React Native application and a matching NestJS + Prisma API.

- `mobile/` — Expo Router React Native app
- `api/` — NestJS REST API + Prisma/PostgreSQL
- `api/docker-compose.yml` — local PostgreSQL

The API is the business boundary. The mobile client uses JWTs and does not access PostgreSQL directly.

See `api/README.md` and `mobile/README.md`.
