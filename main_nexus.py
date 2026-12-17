import os
import sys
import time
from crewai.tools import tool
from dotenv import load_dotenv
from crewai import Agent, Task, Crew, Process, LLM
from firecrawl import FirecrawlApp
from memory_engine import initialize_memory 

# Force UTF-8 encoding for Windows terminals to avoid Emoji/Unicode crashes
sys.stdout.reconfigure(encoding='utf-8')

load_dotenv()

# --- 1. SET UP THE LLM ---
gemini_llm = LLM(
    model="gemini/" + (os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite"),
    api_key=os.getenv("GOOGLE_API_KEY"),
    temperature=0.3,
    max_retries=5,
)

# --- 2. INITIALIZE CORE SYSTEMS ---
firecrawl = FirecrawlApp(api_key=os.getenv("FIRECRAWL_API_KEY"))
query_engine = initialize_memory()

# --- 3. CREATE A SEARCH TOOL FOR THE MATCHMAKER ---
@tool("search_resume_memory")
def search_resume_memory(search_query: str):
    """
    Searches the LlamaIndex vector database for specific project details, 
    technical skills, and work history from the candidate's master resume.
    """
    if not query_engine:
        return "Memory not initialized."
    try:
        # Give the API a moment of rest before querying memory
        time.sleep(1)
        response = query_engine.query(search_query)
        return str(response)
    except Exception as e:
        return f"Error querying memory: {str(e)}"

# --- 4. DEFINE THE AGENTS ---
scout = Agent(
    role='Job Research Specialist',
    goal='Extract top 5 technical skills and company mission from job descriptions.',
    backstory='Expert at parsing corporate jargon into a clean list of requirements.',
    llm=gemini_llm,
    verbose=True,
    allow_delegation=False
)

matchmaker = Agent(
    role='Strategic Portfolio Matcher',
    goal='Find the 3 best projects from memory that match the requirements found by the Scout.',
    backstory='A career coach with deep knowledge of the candidate memory. You use tools to find the perfect project-to-job fit.',
    llm=gemini_llm,
    tools=[search_resume_memory], 
    verbose=True
)

tailor = Agent(
    role='Expert Resume Architect',
    goal='Synthesize requirements and matching projects into a high-impact Markdown resume.',
    backstory='Senior Recruiter style; specializes in cinematic, professional presentation for GCC managers.',
    llm=gemini_llm,
    verbose=True
)

# --- 5. EXECUTION LOGIC ---
def run_pipeline(url, feedback=""):
    print(f" [system] Initializing Nexus-Agent for: {url}", flush=True)

    # 1. Scout Scrapes and Cleans the JD
    try:
        print(f" [scout] Scraping URL: {url}...", flush=True)
        jd_raw = firecrawl.scrape(url, formats=['markdown'])
        
        if hasattr(jd_raw, 'markdown'):
            jd_content = jd_raw.markdown
        else:
            jd_content = str(jd_raw)
        
        # Aggressive cleaning to keep token count low for free-tier limits
        if len(jd_content) > 5000:
            print(f" [system] Truncating content to 5000 chars to avoid rate limits...", flush=True)
            jd_content = jd_content[:5000]
            
        print(f" [scout] Content processed. Preparing AI tasks...", flush=True)
        
    except Exception as e:
        # Raise, so an error message is never treated as a resume draft.
        raise RuntimeError(f"Scraping failed: {e}") from e

    # Safety delay before starting the first LLM task
    time.sleep(5)

    task_scout = Task(
        description=f"Analyze this job description: {jd_content}. Extract the top 5 tech requirements and the core company mission.",
        expected_output="A structured summary of technologies and company culture.",
        agent=scout
    )

    task_match = Task(
        description="Using the requirements from the Scout, use the search_resume_memory tool to find the 3 best projects from my resume memory. Explain why they fit.",
        expected_output="Three project summaries with alignment reasoning.",
        agent=matchmaker,
        context=[task_scout]
    )

    task_tailor = Task(
        description="Write a complete, tailored resume in Markdown. Include the 3 projects identified by the Matchmaker. "
                    "Use only facts from the Matchmaker's findings; never invent experience."
                    + (f" Reviewer feedback on the previous draft: {feedback}" if feedback else ""),
        expected_output="A complete Markdown-formatted resume draft.",
        agent=tailor,
        context=[task_scout, task_match]
    )

    nexus_crew = Crew(
        agents=[scout, matchmaker, tailor],
        tasks=[task_scout, task_match, task_tailor],
        process=Process.sequential,
        max_rpm=10,
        verbose=True
    )

    return nexus_crew.kickoff()

if __name__ == "__main__":
    target_job = sys.argv[1] if len(sys.argv) > 1 else "https://www.ycombinator.com/companies/pine-park-health/jobs/wx8rhlj-senior-software-engineer"
    
    try:
        final_resume = run_pipeline(target_job)
        print("\n--- FINAL TAILORED RESUME ---\n", flush=True)
        print(final_resume, flush=True)
    except Exception as e:
        print(f"\n❌ Pipeline Error: {e}", flush=True)