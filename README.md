# GG Enterprises · Company Dashboard

The CEO dashboard for GG Enterprises, an AI-powered virtual company where human employees and AI agents work together across 10 departments.

- **Data:** Supabase (`gg_` tables). Access rules live in the database, so the browser only ever uses the public *publishable* key.
- **Hosting:** GitHub Pages. No build step: `index.html`, `styles.css`, `app.js`.

## Pages

| Page | What it does |
| --- | --- |
| Dashboard | Executive Assistant bar, today's department reports, decision inbox, things that need attention, product pipeline, money, people, departments |
| Daily Reports | One short report per department per day from its manager: summary, done / late / blocked, problems and what needs the CEO. Work is reviewed by the department manager, not the CEO |
| Assistant | Your instructions (exact words) and turning them into projects |
| Projects | Projects, product cards moving through the workflow, batches |
| Tasks | Board by status; evidence is required before anything is verified; decline with notification |
| Approvals | Approve, reject or ask why |
| Departments | Seats (roles), who fills them, KPIs, tasks; add departments |
| Team | Humans and AI agents, readiness, skills, access, workload |
| Skills & Knowledge | Skills (instructions + folders + checklist), reference folders, repositories by role |
| Purchase | Suppliers, quotes, purchase orders (always need CEO approval), delivery checks |
| HR | Open seats, AI agents on probation, leave, job openings |

## Turn on the website (one time)

1. Open this repository on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Branch: **main**, folder: **/ (root)** → **Save**.
4. Wait about a minute. The address appears at the top of that page.

## Allow email sign-in links (one time, optional)

Only needed if you sign in with an email link instead of a password.

1. Supabase dashboard → your project → **Authentication** → **URL Configuration**.
2. Under **Redirect URLs**, click **Add URL** and paste the GitHub Pages address.
3. Save.

## Adding people

People are added on the **Team** page. To let a person sign in, they need a login in Supabase Auth, linked to their member record in `gg_app_users` with a role: `ceo`, `manager`, `hr` or `member`.
