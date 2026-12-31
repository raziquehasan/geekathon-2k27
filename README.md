# Geekathon 2K27

Geeky MACET’s college event takes place on **7th & 9th January 2027** at **MACET Campus, Patna**.

- Thursday, 7th January 2027
- Saturday, 9th January 2027

The detailed competition schedule will be announced by the organizers. The homepage counts down to midnight IST on each official event date until the dates have concluded.

## Competitions

| Competition | Category | Tagline |
| --- | --- | --- |
| [Skill Issue?](https://geekathon-2k27.vercel.app/events/agentic-ai) | Innovation & Project Showcase | Turn real-world problems into innovative solutions. |
| [Arey Arrey Array](https://geekathon-2k27.vercel.app/events/dsa-challenge) | DSA Coding Challenge | Think. Code. Solve. |
| [Itne Log?](https://geekathon-2k27.vercel.app/events/english-speaking) | Public Speaking Competition | Speak with confidence. Make an impact. |

Each competition awards a gold medal for first place, a silver medal for second place, and a bronze medal for third place. The proposed Skill Issue? wildcard and medal distribution for winning teams are pending organizer confirmation.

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
- One registration form for all three competitions, with smart roll numbers and team creation or joining for Skill Issue?
- Authenticated admin dashboard for registrations, CSV exports, event settings, announcements, problem statements, and core team management.
- MongoDB Atlas persistence and dynamic public content.

## Registration

Open `/register`, choose any combination of open competitions, and enter your personal and academic details once. Competition-specific Register links preselect the event while registration is open. The confirmation shows your roll number, one registration ID per competition, and team details for Skill Issue? entries.

| Field | Available options |
| --- | --- |
| Course | B.Tech, Diploma |
| Branch | Computer Science and Engineering (CSE Core), Artificial Intelligence (AI), Data Science (DS), Civil Engineering, Mechanical Engineering, Electrical Engineering |
| Batch | 2023, 2024, 2025, 2026 |
| Semester | B.Tech semesters 1–8 and Diploma semesters 1–6 |

Batch represents the admission year. The Semester dropdown updates when the student selects a course, and the API enforces the same course limits.

### Smart roll numbers

MACET B.Tech and Diploma students use the same `[branch prefix][two student digits]/[two-digit admission year]` format for the following branches.

| MACET branch | Prefix |
| --- | --- |
| Computer Science and Engineering (CSE Core) | `0` |
| Artificial Intelligence (AI) | `5` |
| Data Science (DS) | `6` |
| Mechanical Engineering | `2` |
| Civil Engineering | Enter the complete official roll number |
| Electrical Engineering | Enter the complete official roll number |

Enter only the two middle digits for branches with a prefix. For example, `04` for CSE Core and batch `2025` becomes `004/25`. The form fills the prefix and batch suffix, and the server generates the final string independently. Changing the branch clears the roll input. Changing the batch updates the suffix. Students at other colleges enter their complete official roll number.

### Competition and team rules

For Skill Issue?, create or join a team. Leaders receive a unique shareable code. Members enter that code with their own details. Teams support one to six members including the leader, so a student can create a team for a solo entry. Arey Arrey Array and Itne Log? accept individual entries.

`POST /api/registration` validates the selected competitions and writes one registration per competition in a single MongoDB transaction. Any failure rolls back the entire submission, including new student records, teams, and team memberships. A duplicate message names the competitions to deselect before retrying.

For new entries, the identity combines normalized college, course, and roll number. B.Tech and Diploma can use the same roll number at one college. Generated and manual numbers share the same duplicate checks, ignoring case and common separators while keeping leading zeros. Changes to contact details cannot create a second entry in the same competition or membership in another Skill Issue? team. MongoDB unique indexes and transaction retries protect concurrent requests.

Existing records, roll numbers, and teams are retained. For historical entries, the server uses the recorded course where available and checks either course when the historical course is unknown. The previous submission endpoints use the same validation and registration service. Historic competition links open the unified form, and event URLs and internal identifiers are preserved.

## Skill Issue? participation

The Innovation & Project Showcase is an intra-college competition open to students from all branches. Participants enter solo or in teams of one to six and bring a working MVP to demonstrate to judges. AI and PowerPoint are optional, and any suitable technology is allowed. The event page includes ten suggested themes, the proposed judging weights, and the demonstration flow.

## Admin capabilities

- View unique participants, total event registrations, individual competition counts, and team counts for Skill Issue?
- View each competition's registrations separately and filter by course, branch, batch, and semester.
- Inspect participant and team details, including complete roll numbers, and export the filtered results as CSV.
- Manage official dates, venue, schedule publication, per-competition dates and times, registration availability, and the optional registration deadline in IST.
- Manage themes and judging weights for Skill Issue?, reward descriptions, problem statements, announcements, and Core Team visibility.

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

Use **Event Settings** to assign competitions to one of the two official dates and enter IST times. Enable schedule publication when the details are ready. The schedule notes field accepts one item per line. Judging weights must total 100%. Registration availability comes from each competition’s switch. The optional deadline is displayed to participants when set. Use **Problem Statements** and **Announcements** to publish content to the public site.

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
npm ci
npm run lint
npx tsc --noEmit
npm run build
node --test scripts/event-launch.test.mjs
```

Run `node --test scripts/registration.test.mjs` after building to test the registration API against a local writable MongoDB replica set. It defaults to `127.0.0.1:27197`. Set `GEEKATHON_TEST_MONGO_HOST` to another loopback port if needed. The test suite launches its own local app with synthetic admin credentials and a temporary database.
