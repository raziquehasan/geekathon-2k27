# Geekathon 2K27

Geeky MACET’s college event portal for the Agentic AI Project Showcase, DSA Coding Challenge, and Public Speaking Competition at MACET, Patna.

## Live website

**[Visit Geekathon 2K27](https://geekathon-2k27.vercel.app/)**

| Page | Link |
| --- | --- |
| Competitions | [Explore events](https://geekathon-2k27.vercel.app/events) |
| Registration | [Register](https://geekathon-2k27.vercel.app/register) |
| Problem statements | [View problem statements](https://geekathon-2k27.vercel.app/problem-statements) |
| Schedule | [View schedule](https://geekathon-2k27.vercel.app/schedule) |
| Core team | [Meet the team](https://geekathon-2k27.vercel.app/#core-team) |

## Features

- Responsive event website with three competitions.
- Student registration without accounts, including AI team creation and joining via team codes. Course, branch, and batch are required, and batch means the student's admission year for either course.
- Authenticated admin dashboard for registrations, CSV exports, event settings, announcements, problem statements, and core team management.
- MongoDB Atlas persistence and dynamic public content.

## Registration

All three competitions require students to select their academic details. For Agentic AI, this applies to both team leaders and team members.

| Field | Available options |
| --- | --- |
| Course | B.Tech, Diploma |
| Branch | Computer Science and Engineering (CSE Core), Artificial Intelligence (AI), Data Science (DS), Civil Engineering, Mechanical Engineering, Electrical Engineering |
| Batch | 2023, 2024, 2025, 2026 |

Batch represents the admission year, not the graduation year. The frontend and API use shared validation options to reject unsupported selections.

Agentic AI teams support one to six members. Leaders create a team and members join using its unique team code. Duplicate registration and team capacity checks are enforced by the backend.

The Public Speaking Competition retains its existing event URL and internal identifier for backward compatibility. Historical registration records retain their original academic details.

## Admin capabilities

- View and filter registrations by course and branch, including the former combined AI & DS branch on historical records.
- Inspect participant and team details.
- Export registration CSVs with Course and Batch.
- Manage event registration availability, schedules, announcements, problem statements, and Core Team visibility.

## Tech stack

Next.js App Router, TypeScript, React, MongoDB Atlas, Mongoose, and Vercel.

## Run locally

Use Node.js 22.18 or later on the 22.x line, or Node.js 24 LTS. These versions satisfy the installed lint dependencies.

1. Keep the existing `MONGODB_URI` in `.env.local`. The MongoDB account needs read/write and index-management permissions for the configured database. Team registrations use transactions on Atlas.
2. Run `npm ci` if you need to install the locked dependencies.
3. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).
4. Check [http://localhost:3000/api/health](http://localhost:3000/api/health) for database connectivity.

Set `SITE_URL` to `https://geekathon-2k27.vercel.app` for the production sitemap.

## Admin setup

Run the following from the repository root using your administrator’s email address.

```powershell
node scripts/admin-credentials.mjs your-admin@example.com
```

Store the generated password privately. Copy only the three environment variable lines for `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `JWT_SECRET` into the existing `.env.local`. Preserve the backslashes before each dollar sign in the bcrypt hash so Next.js loads them literally. Restart the server and sign in at [http://localhost:3000/admin](http://localhost:3000/admin).

Registration starts closed for every competition. Use **Event Settings** in the dashboard to open registrations and publish confirmed details. The schedule field accepts one item per line. Use **Problem Statements** and **Announcements** to publish content to the public site.

## Core team

The homepage Core Team section reads visible members from MongoDB. Seed the five initial members once with:

```powershell
npm run seed:core-team
```

The seed is idempotent and will not overwrite later admin edits. Manage members from **Core Team** in the admin dashboard.

The admin login and registration rate limits use memory in the running app process.

## Deployment

Import the repository into Vercel using the Next.js preset and a compatible Node.js version. Configure the following environment variables:

- `MONGODB_URI`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD_HASH`
- `JWT_SECRET`
- `SITE_URL`

For individual Vercel environment variable fields, enter raw values without surrounding quotes or dotenv-specific dollar-sign escapes. Never commit actual credentials. Verify connectivity using [the production health endpoint](https://geekathon-2k27.vercel.app/api/health).

## Contributing

Start from the latest main branch and create a separate feature branch:

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/your-change
```

Run the checks below before pushing your branch and opening a pull request. Review changes before merging into main. The connected Vercel project deploys updates from main.

## Checks

```powershell
npm run lint
npx tsc --noEmit
npm run build
```
