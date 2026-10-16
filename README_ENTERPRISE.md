# Haus Pro Enterprise

Haus Pro is a multi-role service marketplace with Client, Pro and Admin experiences, NestJS/Prisma backend, Expo mobile application, payments/escrow, verification, disputes, chat and operational tooling.

## Local setup

### API

```bash
cd api
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

### Mobile

```bash
cd mobile
cp .env.example .env
npm install
npx expo start
```

## Quality commands

API: `npm test`, `npm run build`, `npx prisma validate`.
Mobile: `npm run typecheck`.

## Production

Read `docs/PRODUCTION_RUNBOOK.md`, `docs/SECURITY.md` and `docs/ARCHITECTURE_DECISIONS.md` before deployment.
