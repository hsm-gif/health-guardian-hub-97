# Health Hub Pro

اريد تصميم منصة طبية متكاملة تسمح للطبيب بتسجيل الملفات الطبية لمرضاه و ادارة العيادة والاستعجالات و المخبر و تنقسم المنصة

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/fd34352a-1199-443d-af26-c47f8e6f18e3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

### Test everything locally (local database)

`npm run dev` uses the hosted database. To try the whole platform, including the
latest migrations, on a local Supabase (needs [Docker Desktop](https://www.docker.com/products/docker-desktop/)):

```sh
npm run db:start    # local Supabase + all migrations, writes .env.local (not committed)
npm run db:seed     # one test account per role, password Medilink-Test-2026!
npm run dev:local   # the app on http://localhost:8080, on the local database
npm run db:stop     # stop it (the data is kept)
```

Test accounts: `admin@`, `docteur@`, `docteur2@`, `secretaire@`, `patient@`, `labo@` and `biologiste@medilink.test`.
Step-by-step local test guide (in French): [docs/TESTER-EN-LOCAL.md](docs/TESTER-EN-LOCAL.md).
Professionals set up two-factor authentication on first login. E-mails sent by the
app are visible at http://127.0.0.1:54324, the database at http://127.0.0.1:54323.
`scripts/db-local.mjs` explains why the migrations are applied by the script.
