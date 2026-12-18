# Nexus Agent

**Live demo: [nexus-agent-ruddy-one.vercel.app](https://nexus-agent-ruddy-one.vercel.app/)**

Nexus Agent tailors your resume to a specific job. Give it your resume and a job link (or pasted job description), and five AI agents produce a tailored resume, a LinkedIn outreach message and an honest look at how well you match.

## Uses

- **Applying for a specific role:** reorder and reword your real experience so the most relevant parts come first, using the job's own keywords.
- **Checking your fit before applying:** the match analysis shows which requirements your resume covers and where the gaps are.
- **Reaching out to recruiters:** a short, personalised LinkedIn message drafted from the job and your strongest matching experience.
- **Producing a clean resume file:** export a properly formatted PDF, or Markdown, in one click.

The agents only use what is in your resume. A critic checks each draft against your original and rejects invented experience. AI output can still contain mistakes, so read the result before you send it.

## Features

- **Resume upload:** PDF, DOCX, Markdown or plain text, with the extracted text editable before you run it
- **Job link or pasted text:** links are read with Firecrawl, and pasting covers sites that block scraping
- **Semantic search over your resume:** Gemini embeddings pick the passages that best support each requirement
- **Critic loop:** each draft is scored and fact-checked, and weak or unsupported drafts are rewritten (up to 3 attempts, best one kept)
- **Live progress:** each agent's activity streams to the browser as it happens
- **Keyword highlighting:** see which of the job's keywords made it into your resume
- **Visible usage limits:** runs left, and a countdown to when you can create the next resume
- **History:** past results are kept in your browser so you can reopen them
- **Private by design:** resumes and results are never stored on the server, only in your own browser

## Architecture

```mermaid
graph LR
    Browser[React app in the browser] -- "upload file" --> Upload["/api/upload"]
    Browser -- "resume + job" --> Run["/api/run"]
    Run -- "live event stream" --> Browser
    Run --> Pipeline[LangGraph.js agent pipeline]
    Pipeline --> Gemini[Google Gemini]
    Pipeline --> Firecrawl[Firecrawl]
```

- **Frontend:** a React single-page app served as static files. It keeps the resume and history in `localStorage` and builds the PDF in the browser.
- **Backend:** stateless Node.js serverless functions on Vercel. `/api/upload` extracts text from the uploaded file without saving it. `/api/run` runs the agents and streams progress back as Server-Sent Events, so the visitor sees each step live.
- **Reliability:** if a Gemini model is overloaded or out of quota, the next model in the list is tried automatically. When every model is out of quota, the app reads Google's retry time and shows the visitor when to come back.
- **Fair use:** each visitor gets a set number of runs every 10 minutes, tracked in memory and in a signed cookie so the count stays consistent across serverless instances.

### The agent pipeline

```mermaid
graph LR
    Scout[Scout: reads the job] --> Matchmaker[Matchmaker: finds evidence]
    Matchmaker --> Tailor[Tailor: writes the resume]
    Tailor --> Critic{Critic: score and fact-check}
    Critic -- "below 85, or unsupported claims" --> Tailor
    Critic -- approved --> Ghostwriter[Ghostwriter: outreach message]
```

| Agent | What it does |
| :--- | :--- |
| Scout | Reads the job posting and pulls out the title, company, requirements and keywords |
| Matchmaker | Uses embedding search to find the resume passages that best match each requirement |
| Tailor | Rewrites the resume around that evidence, without adding anything that isn't there |
| Critic | Scores relevance and quality, compares the draft with the original, lists the skill gaps, and sends weak drafts back with feedback |
| Ghostwriter | Writes the LinkedIn outreach message |

## Tech stack

| Part | Technology |
| :--- | :--- |
| Frontend | React 19, Tailwind CSS, lucide-react icons, pdfmake for PDF export |
| Backend | Node.js 22 serverless functions (Express for local development) |
| Agent orchestration | LangGraph.js |
| AI models | Google Gemini Flash-Lite with automatic fallback, `gemini-embedding-001` for embeddings |
| Web scraping | Firecrawl |
| Testing | Node test runner (backend), Jest and React Testing Library (frontend) |
| Hosting | Vercel |

### Project structure

```text
api/            Serverless functions: run (streaming), upload, health
server/lib/     Agent pipeline, retrieval, Gemini client, scraping, file parsing, rate limits
server/index.js Local server that runs the same functions
server/test/    Backend tests
client/         React app
*.py            The original CrewAI and LlamaIndex version, kept as a command line tool
```

### API

| Endpoint | Description |
| :--- | :--- |
| `POST /api/run` | `{ resume, jobUrl }` or `{ resume, jobText }`. Streams `limits`, `stage`, `log`, `result` and `error` events |
| `GET /api/run` | Runs left and reset times: `{ limit, remaining, resetInMs, aiRetryInMs }` |
| `POST /api/upload?filename=cv.pdf` | Raw file body (up to 4 MB). Returns the extracted text |
| `GET /api/health` | Shows which services are configured |

## License

ISC
