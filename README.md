# Nexus Agent 🚀

Nexus Agent is an AI-powered, multi-agent resume customization and outreach orchestration engine. It automates the tedious process of parsing job descriptions, querying candidate history, tailoring experience statements, validating alignment, and writing personalized outreach messages.

---

## 1. Project Overview

Manual resume tailoring for every job application is time-consuming and error-prone. Job seekers often struggle to align their project achievements with the specific keywords and missions of target companies.

**Nexus Agent** solves this problem by using a multi-agent system that:
*   **Scrapes & Analyzes** target job postings to identify key skills and company culture.
*   **Queries & Retreives** relevant details from the candidate's career history using a Retrieval-Augmented Generation (RAG) system.
*   **Synthesizes & Tailors** a customized professional resume in Markdown.
*   **Critiques & Validates** the generated draft iteratively to ensure quality.
*   **Drafts Outreach Messages** tailored for recruiters or hiring managers.

### Target Users
*   **Software Engineers & Developers** looking to customize their project descriptions to highlight matching tech stacks.
*   **Job Seekers** wanting to optimize their resume keyword density.
*   **Recruitment & Career Agencies** interested in automated portfolio-to-job matching.

---

## 2. Key Features

*   **Resume Upload & Parsing**: Supports PDF, DOCX, Markdown, and TXT resume parsing. It extracts plain text and writes it to MongoDB and the local filesystem for processing.
*   **RAG-based Resume Memory**: Employs a semantic search vector database to retrieve the best-matching projects from a candidate’s history rather than searching a static resume file sequentially.
*   **Multi-Agent Pipeline (CrewAI)**: Organizes dedicated agents (Scout, Matchmaker, Tailor) to divide scraping, matching, and drafting responsibilities.
*   **LangGraph Orchestration**: Implements a structured workflow that directs resume drafting, criticism, and outreach email/message generation.
*   **Critic Evaluation Loop**: Scores the generated resume draft against length and keyword criteria, initiating rewrites if the quality threshold is not met.
*   **Live SSE Logs**: Streams detailed python logs and agent reasoning lines back to the frontend terminal UI in real-time.
*   **Application Export**: Generates a unified application package containing a Markdown-formatted resume and a 3-sentence outreach note.

---

## 3. Tech Stack

| Category | Technology / Tool |
| :--- | :--- |
| **Frontend** | React (v19.2), React Markdown, Axios, TailwindCSS (v3.4), Material Symbols |
| **Backend** | Node.js, Express (v5.2), Multer, pdf-parse, mammoth (DOCX parser), Mongoose (v9.6) |
| **AI / Orchestration** | LangGraph, CrewAI, LlamaIndex |
| **AI Models** | Google Gemini API (`gemini-1.5-flash` for agents, `gemini-2.0-flash` & `gemini-embedding-001` for RAG memory) |
| **Scraping** | Firecrawl API |
| **Database** | MongoDB |

---

## 4. Project Architecture

The project consists of three main parts:
1.  **React Frontend SPA (`/client`)**: Allows the user to drag-and-drop a resume, enter a job URL, monitor real-time execution logs via a console terminal, and read/download the tailored resume.
2.  **Express Backend (`/server`)**: Connects to MongoDB, parses resume files into plain text, and runs the python process `nexus_graph.py` asynchronously while streaming stdout via Server-Sent Events (SSE).
3.  **Python AI Pipeline (`root`)**: Builds a local index of the candidate's resume using LlamaIndex, structures agentic tasks via CrewAI, and orchestrates the loop using LangGraph.

### Architecture Diagram

```mermaid
graph TD
    React[Frontend: React SPA on Port 3000]
    Express[Backend: Express Server on Port 5001]
    Mongo[(Database: MongoDB)]
    Python[Python Process: nexus_graph.py / main_nexus.py]
    LlamaIndex[Memory Engine: LlamaIndex Vector Store]
    CrewAI[CrewAI Agents: Scout, Matchmaker, Tailor]
    LangGraph[LangGraph Workflow Orchestrator]
    Gemini[LLM: Google Gemini API]
    Firecrawl[Scraper: Firecrawl API]

    React -- "/api/upload (Upload Resume)" --> Express
    React -- "/api/scout?jobUrl=... (SSE Connection)" --> Express
    Express -- "Saves / Loads Resume content" --> Mongo
    Express -- "Spawns Python Subprocess" --> Python
    Python -- "Queries vector store" --> LlamaIndex
    Python -- "Runs CrewAI Agents" --> CrewAI
    Python -- "Scrapes Job URL" --> Firecrawl
    Python -- "Orchestrates Node execution" --> LangGraph
    CrewAI -- "Calls LLM" --> Gemini
    Python -- "Streams stdout/stderr back via stdout pipe" --> Express
    Express -- "Streams SSE events (log, result, error)" --> React
```

---

## 5. Agent Workflow

### Scout Agent
*   **Purpose**: Scrape the target job post and extract essential requirements.
*   **Inputs**: Target Job URL.
*   **Outputs**: Top 5 technical requirements and core company mission/culture.
*   **Responsibilities**: Clean scraped JDs, parse corporate jargon, and focus the context on technical qualifications.

### Matchmaker Agent
*   **Purpose**: Retrieve the most relevant career achievements and projects from memory.
*   **Inputs**: Scout Agent output, search query based on Scout findings.
*   **Outputs**: Three project summaries with detailed alignment reasoning.
*   **Responsibilities**: Invoke the `search_resume_memory` tool to find candidate history matching the JD requirements.

### Tailor Agent
*   **Purpose**: Synthesize the extracted requirements and matching projects into a tailored resume.
*   **Inputs**: Scout Agent requirements, Matchmaker Agent matching projects.
*   **Outputs**: A complete tailored resume draft in Markdown.
*   **Responsibilities**: Format the document with a professional, high-impact tone.

### Critic Node (Simulated Critic Agent)
*   **Purpose**: Evaluate the quality and alignment of the resume draft.
*   **Inputs**: Generated Markdown resume.
*   **Outputs**: Score (0-100) and evaluation feedback.
*   **Responsibilities**: Validates that the draft is of sufficient length (> 1500 chars) and contains necessary key technologies (e.g. "Python").

### Ghostwriter Agent
*   **Purpose**: Draft outreach messaging to build initial contact with hiring managers.
*   **Inputs**: Job URL, resume draft snippet (first 500 chars).
*   **Outputs**: A professional 3-sentence LinkedIn outreach message.
*   **Responsibilities**: Highlight candidate-company cultural alignment and reference core achievements.

---

### LangGraph Workflow Graph

```mermaid
graph TD
    Start([Start]) --> Tailor[Tailor Node: Runs CrewAI Pipeline Scout -> Match -> Tailor]
    Tailor --> Critic[Critic Node: Evaluates Resume Draft]
    Critic --> Cond{Score >= 85 OR Iteration >= 3?}
    Cond -- No (Rewrite) --> Tailor
    Cond -- Yes (Approved) --> Ghostwriter[Ghostwriter Node: Drafts outreach message]
    Ghostwriter --> End([End & Save Application Package])
```

---

## 6. End-to-End Request Flow

1.  **File Upload**: The user uploads their master resume (PDF, DOCX, MD, or TXT) in the frontend.
2.  **Parsing & Storage**: The Express backend extracts the raw text from the buffer using `pdf-parse` or `mammoth`. It writes the text to `data/master_resume.txt` and uploads a record to MongoDB.
3.  **Initiating Search**: The user inputs a job URL and clicks "Stitch My Resume." The client starts a Server-Sent Events (SSE) connection with `/api/scout?jobUrl=...`.
4.  **Sub-process Spawn**: The Express server locates the active resume, writes/syncs it to the disk path, and spawns the Python interpreter running `nexus_graph.py <jobUrl>`.
5.  **State Initialization**: LangGraph initializes `AgentState` with the `job_url`, setting `iteration_count` to `0`.
6.  **Scraping URL**: The graph executes the `tailor` node, calling `run_pipeline` from `main_nexus.py`. The Firecrawl API scrapes the job description and cleans the Markdown.
7.  **Semantic Retrieval**: The Matchmaker agent calls `search_resume_memory`, causing LlamaIndex to query the vector store under `./storage` for the three best projects.
8.  **Draft Synthesis**: The Tailor agent formats these projects and requirements into a Markdown resume using Gemini.
9.  **Score & Feedback**: The Critic Node evaluates the generated resume. If the scoring criteria fail, the graph increments `iteration_count` and cycles back to the `tailor` node (repeating up to 3 times).
10. **Outreach Drafting**: Once the score is approved (>=85 or max iterations reached), the graph runs the Ghostwriter Agent to create the customized outreach message.
11. **Package Writing**: The final resume and outreach message are saved as `Application_Package.md` on disk.
12. **Streaming Logs**: As the python script prints logs, Express captures stdout lines and passes them via SSE down to the React frontend console.
13. **Final Result Render**: When the `===RESUME_START===` marker is encountered, Express begins buffer capture, sending the completed output down to the client React app upon receiving `===RESUME_END===`. The client terminates the connection and displays the results.

---

## 7. Privacy Layer

*   **Status**: Not Implemented / Not Detected.
*   **Explanation**: Resumes are parsed and stored in plain text. No anonymization, Named Entity Recognition (NER), or regular expressions are used to scrub PII (such as phone numbers, emails, addresses, or current company names) prior to sending them to Gemini or Firecrawl.

---

## 8. Streaming

To prevent long-running AI operations from timing out standard HTTP requests, Nexus Agent uses **Server-Sent Events (SSE)** to stream logs back to the user interface.

*   **Server-Side**: The Express server uses `res.setHeader('Content-Type', 'text/event-stream')` to keep the connection open. As stdout lines are emitted by the child process (flushed immediately in Python using `print(..., flush=True)`), they are captured by Node's stream listeners and sent as SSE chunks:
    ```javascript
    res.write(`data: ${JSON.stringify({ type: 'log', text: line })}\n\n`);
    ```
*   **Client-Side**: The React app initializes an `EventSource` listening to `/api/scout`. It categorizes incoming lines into log categories (system, upload, scout, matchmaker, critic, etc.) based on keywords, updating the console component incrementally.

---

## 9. Folder Structure

```text
nexus-agent/
├── client/                     # React Single Page Application
│   ├── public/                 # Static assets
│   ├── src/                    # Frontend source files
│   │   ├── App.css             # Component styles
│   │   ├── App.js              # Main application UI, event source listeners, and logic
│   │   ├── index.css           # Global Tailwind and font styles
│   │   └── index.js            # React entry point
│   ├── package.json            # React dependencies and scripts
│   └── tailwind.config.js      # Tailwind configurations
├── server/                     # Express Node API Server
│   ├── models/                 # Mongoose schemas
│   │   ├── Resume.js           # Schema for user resumes (filename, content, isActive)
│   │   └── User.js             # Schema for User profiles (name, email)
│   ├── index.js                # Core API endpoints, SSE streams, and python sub-process spawner
│   └── package.json            # Node backend dependencies and scripts
├── data/                       # Directory containing parsed plain text files for python indexing
│   ├── master_resume.txt       # The text version of the active uploaded resume
│   └── master_resume.md        # Reference markdown copy
├── storage/                    # Persisted LlamaIndex vector store JSON configurations
│   ├── default__vector_store.json
│   ├── docstore.json
│   ├── graph_store.json
│   ├── image__vector_store.json
│   └── index_store.json
├── main_nexus.py               # Main CrewAI agent and task definitions
├── nexus_graph.py              # LangGraph orchestration state machine
├── memory_engine.py            # LlamaIndex indexing and retrieval memory engine configuration
└── .env                        # Root configuration file for environment API keys
```

---

## 10. Environment Variables

Configure the following variables in a `.env` file at the root level of the project:

| Variable | Description | Example / Fallback |
| :--- | :--- | :--- |
| `GOOGLE_API_KEY` | Core Gemini API key used by LlamaIndex embeddings and CrewAI. | `AIzaSyCrN7...` |
| `FIRECRAWL_API_KEY` | Scraper API key for extracting markdown content from job URLs. | `fc-879014...` |
| `MONGODB_URI` | MongoDB connection string. If omitted, database saving is bypassed. | `mongodb+srv://...` |

---

## 11. Installation Guide

### Prerequisites
*   Node.js (v18 or higher)
*   Python (v3.10 or higher)
*   MongoDB Instance (optional, fallbacks to disk storage)

### Setup Steps
1.  **Clone the repository**:
    ```bash
    git clone https://github.com/NitheshNaik/nexus-agent.git
    cd nexus-agent
    ```

2.  **Configure Environment Variables**:
    Create a `.env` file in the root folder with your keys:
    ```env
    GOOGLE_API_KEY=your_google_gemini_key
    FIRECRAWL_API_KEY=your_firecrawl_api_key
    MONGODB_URI=mongodb://localhost:27017/nexus
    ```

3.  **Install Python Dependencies**:
    Set up a virtual environment and install the required AI libraries:
    ```bash
    python -m venv .venv
    # Windows:
    .venv\Scripts\activate.ps1
    # macOS/Linux:
    source .venv/bin/activate

    pip install crewai firecrawl-py python-dotenv llama-index llama-index-llms-google-genai llama-index-embeddings-google-genai langgraph
    ```

4.  **Install Frontend Dependencies**:
    ```bash
    cd client
    npm install
    ```

5.  **Install Backend Dependencies**:
    ```bash
    cd ../server
    npm install
    ```

---

## 12. Commands

### Setup & Installation
*   **Install backend libraries**: `npm install` (within `server/` directory)
*   **Install frontend libraries**: `npm install` (within `client/` directory)

### Development Servers
*   **Start React Frontend**: `npm start` (runs at `http://localhost:3000` from `client/` directory)
*   **Start Express Server**: `npm start` or `npm run dev` (runs at `http://localhost:5001` from `server/` directory)

### Python Subsystems (run inside active `.venv` from root directory)
*   **Test LlamaIndex Memory Initialization**:
    ```bash
    python memory_engine.py
    ```
*   **Run Standard CrewAI Pipeline**:
    ```bash
    python main_nexus.py <job_url>
    ```
*   **Run LangGraph Workflow (Graph + Critic + Ghostwriter)**:
    ```bash
    python nexus_graph.py <job_url>
    ```

---

## 13. API Documentation

### `POST /api/upload`
*   **Method**: `POST`
*   **Route**: `/api/upload`
*   **Purpose**: Upload and extract text content from a resume.
*   **Authentication**: None.
*   **Request Body**: Multipart form data containing the file field `resume`.
*   **Example Response (200 OK)**:
    ```json
    {
      "message": "resume.pdf uploaded and parsed (120.4 kb). Saved to MongoDB ✅ Memory engine will index on next run.",
      "filename": "resume.pdf",
      "size": 123284,
      "savedToMongo": true
    }
    ```

### `GET /api/scout`
*   **Method**: `GET`
*   **Route**: `/api/scout`
*   **Purpose**: Spawns python process `nexus_graph.py` and streams logs via SSE.
*   **Authentication**: None.
*   **Query Parameters**:
    *   `jobUrl` (string): The URL of the target job post.
*   **Example Response Stream**:
    ```text
    data: {"type":"log","text":"[system] Starting Nexus pipeline for: https://example.com/job"}

    data: {"type":"log","text":" [Tailor Node] Drafting Resume (Attempt 1)..."}

    data: {"type":"result","text":"# Tailored Resume\n\n## Summary\nExperienced engineer..."}
    ```

### `GET /api/resume`
*   **Method**: `GET`
*   **Route**: `/api/resume`
*   **Purpose**: Gets status of currently active resume.
*   **Authentication**: None.
*   **Example Response (200 OK)**:
    ```json
    {
      "connected": true,
      "resume": {
        "filename": "resume.pdf",
        "fileType": "pdf",
        "sizeBytes": 123284,
        "uploadedAt": "2026-08-05T14:49:00.000Z"
      }
    }
    ```

### `GET /api/health`
*   **Method**: `GET`
*   **Route**: `/api/health`
*   **Purpose**: Verify server and DB status.
*   **Authentication**: None.
*   **Example Response (200 OK)**:
    ```json
    {
      "status": "ok",
      "timestamp": "2026-08-05T14:49:00.000Z",
      "db": "connected"
    }
    ```

---

## 14. Data Flow

### Resume Retrieval & Query Flow
1.  Uploaded files are converted to text using custom parsers in Node (`pdf-parse`/`mammoth`).
2.  Text content is stored in the database and written to `./data/master_resume.txt`.
3.  The LlamaIndex vector store parses the file path, computes embeddings (`gemini-embedding-001`), and stores indices inside the `./storage` folder.
4.  The Matchmaker agent uses semantic vector search via LlamaIndex to query specific project contexts.

### Scraping & Prompt Synthesis Flow
1.  Firecrawl fetches raw HTML from the target job posting URL and translates it into clean Markdown.
2.  The text content is trimmed at 5000 characters to conserve rate limits.
3.  The text is passed to CrewAI task variables where structured instruction sets (Prompts) are built dynamically.
4.  Validation parameters verify draft lengths and key components before generating the outreach package.

---

## 15. Design Decisions

*   **LangGraph over Chains**: Single sequence chains are linear. Using LangGraph introduces stateful cycles (Critic Loop) allowing the output to route dynamically depending on validation metrics.
*   **FastAPI for AI Services**: *Not Implemented*. To avoid maintaining multiple backend servers, Express executes Python files using standard subprocess scripting.
*   **Node.js for Web Backend**: Allows handling streaming responses, file processing, and command line execution using standard child process modules efficiently.
*   **Gemini API**: Highly performant, supports large text input limits, and is cost-efficient compared to alternative provider rates.
*   **MongoDB**: Ideal for storing unstructured parsed resume outputs and user preferences.
*   **Critic Loop**: Essential to prevent the LLM from producing brief or generic resumes by double-checking outputs before finalizing.

---

## 16. Future Improvements

*   **FastAPI Refactor**: Build a dedicated Python backend with FastAPI to host the AI agents. This avoids the overhead of spawning Python shells for every request.
*   **Redis Caching**: Cache scrapped job descriptions and vector-query outputs to reduce API usage.
*   **Task Queue (BullMQ / Celery)**: Replace SSE subprocesses with background queues to prevent server overload.
*   **PII Privacy Filter**: Implement Named Entity Recognition (NER) to redact names, emails, and address fields before passing resumes to APIs.
*   **PDF Compiler Service**: Integrate a PDF generation tool (such as Puppeteer) to export professional PDF templates.
*   **Multi-User Auth**: Upgrade the database model to support secure signups using JWT.

---

## 17. Troubleshooting

*   **`GOOGLE_API_KEY missing from .env`**:
    *   *Cause*: The backend or Python scripts cannot load the variable.
    *   *Fix*: Check that `.env` is created in the root folder, and that the path matches.
*   **Scraping Failures**:
    *   *Cause*: Firecrawl API limit hit or job URL blocking scrape attempts.
    *   *Fix*: Verify the `FIRECRAWL_API_KEY` status.
*   **`ModuleNotFoundError: No module named 'crewai'`**:
    *   *Cause*: Script was not executed inside the virtual environment.
    *   *Fix*: Run `.venv\Scripts\activate` before starting the scripts.
*   **`MONGODB_URI not configured in .env`**:
    *   *Cause*: Warning printed during backend boot.
    *   *Fix*: Ensure the MongoDB service is active or Atlas URI is correctly inputted. The application will fall back to disk storage if skipped.

---

## 18. License

This project is licensed under the **ISC License**.
