# ChurchReport v2

**Second version of ChurchReport, built on Supabase and designed for several communities from the start.**

Version 1 ([ChurchReport](https://github.com/Deograce-Dongho/ChurchReport)) stays in production on Appwrite while v2 is developed here. The interface keeps the v1 design (navy sidebar, blue top bar, cards and tables); new features are added inside that design.

> Status: **Sprint 0 – foundation.** The v1 pages run on Supabase with community-scoped data and roles.

## What changes compared to v1

| | v1 | v2 |
| --- | --- | --- |
| Back end | Appwrite | Supabase (PostgreSQL, Auth, Row Level Security) |
| Communities | one | many, grouped in regions (e.g. Frankfurt & Co) |
| Roles | any signed-in user | superadmin, community admin, editor |
| Data isolation | — | enforced in the database by RLS policies |
| Services | Sunday only | `kind` column ready for prayer, house group, Bible study |
| Reports | saved directly | `status` column ready for drafts |

## Data model

```text
regions ──< communities ──< members
                 │       ──< services ──< attendance >── members
                 └──< community_memberships >── profiles (= auth users)
```

- **profiles** – one row per user, created automatically on sign-up; `is_superadmin` gives access to everything.
- **community_memberships** – which user works in which community, as `admin` or `editor`.
- **members, services, attendance** – same fields as v1, plus `community_id`. Attendance is unique per service and person, and must stay in the same community.

The schema lives in `supabase/migrations/`. Every change to the database is a new migration file, committed with the code.

### Who can do what

| Action | Editor | Community admin | Superadmin |
| --- | --- | --- | --- |
| Read and write members, services, attendance of own community | ✓ | ✓ | all communities |
| Delete members and services | | ✓ | ✓ |
| Add users to a community | | ✓ | ✓ |
| Create regions and communities | | | ✓ |

## Getting started

### Prerequisites

- Node.js 20 or newer and pnpm
- A [Supabase](https://supabase.com) project (free plan is enough), or Docker to run Supabase locally

### Installation

```bash
git clone https://github.com/Deograce-Dongho/<v2-repository>.git
cd <v2-repository>
pnpm install
cp .env.example .env   # then fill in the two values
```

### Option A – local database (recommended for development)

```bash
pnpm db:start   # starts Supabase in Docker and prints the URL and anon key
pnpm db:reset   # applies the migrations and loads supabase/seed.sql (demo data)
pnpm dev
```

The local Supabase Studio (shown by `pnpm db:start`) lets you create users under *Authentication*.

### Option B – hosted Supabase project

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <project-ref>
pnpm db:push    # applies the migrations to the hosted project
pnpm dev
```

### Create the first superadmin

1. Create a user in Supabase Dashboard → *Authentication* → *Users* (disable public sign-ups under *Authentication* → *Sign In / Providers*; accounts are created by admins).
2. In the *SQL Editor*, run:

```sql
update public.profiles set is_superadmin = true
where id = (select id from auth.users where email = 'you@example.com');
```

3. Create the first community and give other users access:

```sql
insert into public.regions (name) values ('Frankfurt & Co') returning id;
insert into public.communities (region_id, name) values ('<region id>', '<community name>') returning id;

insert into public.community_memberships (user_id, community_id, role)
select id, '<community id>', 'admin' from auth.users where email = 'admin@example.com';
```

A user who belongs to several communities can switch between them in the top bar.

## Tech stack

| Area | Technology |
| --- | --- |
| Front end | React 19, React Router 7 |
| Build tool | Vite |
| Styling | Tailwind CSS v4, Lucide icons |
| Back end | Supabase (Auth, PostgreSQL, Row Level Security) |
| Charts | Recharts |
| Rich text | TipTap, sanitised with DOMPurify |
| PDF export | jsPDF, jspdf-autotable |
| Code quality | oxlint |
| Hosting | Vercel |

## Project structure

```text
src/
├── components/   Reusable UI (sidebar, charts, rich-text editor, pickers)
├── layouts/      Dashboard layout with navigation and community switcher
├── lib/          Supabase client, data services, auth context, periods
│   └── pdf/      PDF generation for reports, members and statistics
├── pages/        Login, Dashboard, Sunday Report, Members, Statistics, Print Report
├── App.jsx       Routes
└── main.jsx      Entry point
supabase/
├── migrations/   Database schema and access rules (SQL)
├── seed.sql      Fictitious demo data for local development
└── config.toml   Local Supabase settings
```

## Workflow

- `main` – stable code, updated at the end of each sprint
- `develop` – integration branch for the current sprint
- one branch per GitHub issue (`feature/<issue-number>-short-name`), merged into `develop` by pull request

## Roadmap (v2)

- Sprint 0 – Supabase foundation, communities, roles *(this version)*
- Admin pages: manage communities and users
- Drafts and the new Sunday report order
- Children's service tab (Kindergottesdienst)
- French / English / German interface, spell check
- Multi-factor authentication
- Android and iOS app

## Author

Developed by **Deogrâce Dongho**, Applied Computer Science student at Hochschule Mainz.
GitHub: [@Deograce-Dongho](https://github.com/Deograce-Dongho)
