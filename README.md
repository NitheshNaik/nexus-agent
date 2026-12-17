# Nexus Agent

Nexus Agent tailors your resume to a specific job. Give it your resume and a job link (or pasted job description), and five AI agents produce a tailored resume, a LinkedIn outreach message and an honest look at how well you match.

## Features

- **Resume upload:** PDF, DOCX, Markdown or plain text, with the extracted text editable before you run it
- **Job link or pasted text:** links are read with Firecrawl, and pasting covers sites that block scraping
- **Semantic search over your resume:** Gemini embeddings pick the passages that best support each requirement
- **Critic loop:** each draft is scored and compared with your original resume, and weak or unsupported drafts are rewritten (up to 3 attempts, best one kept)
- **Usage limits you can see:** runs left, and a countdown to when you can create the next resume
- **Live progress:** agent activity streams to the browser as it happens
- **Export:** copy, download as Markdown or download as a properly formatted PDF
- **No server-side storage:** resumes and results are saved only in your own browser

AI output can still contain mistakes. Read the result before you send it.

## How it works

```mermaid
graph LR
    Scout[Scout: reads the job] --> Matchmaker[Matchmaker: finds evidence]
    Matchmaker --> Tailor[Tailor: writes the resume]
    Tailor --> Critic{Critic: score and fact-check}
    Critic -- "below 85, or unsupported claims" --> Tailor
    Critic -- approved --> Ghostwriter[Ghostwriter: outreach message]
```

| Part | Technology |
| :--- | :--- |
| Client | React 19, Tailwind CSS |
| API | Node.js functions in `api/`, deployable to Vercel |
| Agents | LangGraph.js |
| Models | Gemini Flash-Lite, with automatic fallback to other models, and `gemini-embedding-001` |
| Job pages | Firecrawl |

```text
api/            Serverless functions: run (streaming), upload, health
server/lib/     Pipeline, retrieval, Gemini client, scraping, file parsing
server/index.js Local server that runs the same functions
server/test/    Backend tests
client/         React app
*.py            The original CrewAI version, as a command line tool
```

## Run it locally

You need Node.js 22.

```bash
git clone https://github.com/NitheshNaik/nexus-agent.git
cd nexus-agent
npm run setup
cp .env.example .env   # then fill in your keys
npm run dev            # opens http://localhost:3000
```

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GOOGLE_API_KEY` | Yes | [Gemini API key](https://aistudio.google.com/apikey) |
| `FIRECRAWL_API_KEY` | For job links | [Firecrawl key](https://www.firecrawl.dev). Pasted text works without it |
| `GEMINI_MODEL` | No | A model to try before the built-in list |
| `RUNS_PER_10_MIN` | No | Runs allowed per visitor every 10 minutes (default 6) |

Run the tests with `npm test` (backend) and `npm --prefix client test` (client).

## Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New > Project** and import it. Keep the root directory as it is: `vercel.json` holds the build settings.
3. Add `GOOGLE_API_KEY` and `FIRECRAWL_API_KEY` under **Environment Variables**.
4. Deploy, then open `/api/health` to confirm that both keys show `true`.

It also runs as a normal Node app on hosts such as Render: build with `npm run setup && npm run build`, start with `npm start`.

The visitor limit is tracked in memory and in a signed cookie, so treat it as a speed bump: someone who clears cookies can get around it. Set a quota on your Gemini key if you share the link widely.

## API

| Endpoint | Description |
| :--- | :--- |
| `POST /api/run` | JSON `{ resume, jobUrl }` or `{ resume, jobText }`. Returns an event stream of `limits`, `stage`, `log`, `result` and `error` events |
| `GET /api/run` | Runs left and reset times: `{ limit, remaining, resetInMs, aiRetryInMs }` |
| `POST /api/upload?filename=cv.pdf` | Raw file body (`application/octet-stream`, up to 4 MB). Returns the extracted text |
| `GET /api/health` | Shows which keys are configured |

## Python command line version

The original CrewAI, LlamaIndex and LangGraph pipeline still works from the terminal. It is too large for serverless hosting, and its critic only checks length and keywords, so check its output for exaggeration. It needs Python 3.12.

```bash
py -3.12 -m venv .venv          # macOS/Linux: python3.12 -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python nexus_graph.py <job_url>
```

Put your resume in `data/` first. The result is written to `Application_Package.md`.

## License

ISC
