// Fictional data so visitors can try the app without sharing a real resume.
export const SAMPLE_RESUME = `# Maya Lindqvist
maya.lindqvist@example.com | Portland, OR | github.com/example-maya

## Summary
Software engineer with 4 years of experience building web products and the services behind them.

## Skills
JavaScript, TypeScript, React, Node.js, Express, Python, FastAPI, PostgreSQL, Redis, Docker, GitHub Actions, AWS (S3, ECS), Jest, Figma

## Experience

### Software Engineer, Harborline Logistics (Mar 2023 - Present)
- Built a React and TypeScript dispatch dashboard used daily by 140 coordinators across 6 warehouses.
- Moved nightly shipment imports from a cron script to a queue-based Node.js service, cutting failed imports from 9% to under 1%.
- Added PostgreSQL indexes and Redis caching to the tracking API, reducing p95 response time from 1.8 s to 320 ms.
- Mentored two interns and introduced pull request templates.

### Junior Developer, Fernway Studio (Jun 2021 - Feb 2023)
- Delivered 11 client websites with React, Gatsby and headless CMS back ends.
- Wrote an accessibility checklist and brought 7 sites to WCAG 2.1 AA.
- Set up GitHub Actions pipelines that cut release time from 40 minutes to 8.

## Projects

### TrailNotes
- Offline-first hiking journal (React, IndexedDB, FastAPI) with map sync and photo uploads to S3.
- 600 monthly users and 90% test coverage on the sync engine.

### Ledgerly
- Command line budgeting tool in Python that categorizes bank exports with a small scikit-learn model.

### PixelPantry
- Recipe sharing site with image optimization, built to learn Next.js and edge caching.

## Education
B.S. Computer Science, Cascade State University, 2021
`;

export const SAMPLE_JOB = `Full Stack Engineer at Brightwell Energy (fictional company)

About us
Brightwell Energy helps apartment buildings cut their electricity use. Our software shows property managers where power is being wasted and helps tenants act on it.

What you will do
- Build customer-facing dashboards in React and TypeScript that make energy data easy to understand
- Design and maintain Node.js APIs backed by PostgreSQL
- Improve the performance and reliability of services that ingest meter readings every 15 minutes
- Work closely with design and customer success, and ship small changes often

What we are looking for
- 3+ years building production web applications
- Strong React, TypeScript and Node.js skills
- Solid SQL knowledge, including query optimization
- Experience with Docker, CI/CD and a major cloud provider such as AWS
- Care for accessibility and clear communication

Nice to have
- Experience with time-series data or Kafka
- Kubernetes
`;
