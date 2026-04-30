import os
import sys
from typing import TypedDict
from langgraph.graph import StateGraph, END
from dotenv import load_dotenv
from crewai import Agent, Task, Crew, LLM
# Importing your existing Phase 2 structure
from main_nexus import run_pipeline, gemini_llm

load_dotenv()

# ── Flush helper for real-time SSE streaming ──────────────────────
def log(msg: str):
    print(msg, flush=True)

# --- 1. THE STATE ---
# This is the "Data Package" that flows between nodes
class AgentState(TypedDict):
    job_url: str
    resume_markdown: str
    outreach_message: str
    critic_score: int
    critic_feedback: str
    iteration_count: int

# --- 2. DEFINE THE GHOSTWRITER AGENT ---
# This agent handles the final strategic outreach
ghostwriter = Agent(
    role='Executive Outreach Strategist',
    goal='Draft a personalized, high-conversion message to the hiring team.',
    backstory='Specializes in connecting fresh talent with tech leaders by highlighting mission alignment.',
    llm=gemini_llm,
    verbose=True
)

# --- 3. THE NODES (ACTIONS) ---

def tailor_node(state: AgentState):
    """Triggers the Phase 2 CrewAI Pipeline."""
    log(f" [Tailor Node] Drafting Resume (Attempt {state['iteration_count'] + 1})...")

    # We call your Phase 2 main_nexus logic here
    resume_draft = run_pipeline(state['job_url'])

    return {
        "resume_markdown": str(resume_draft),
        "iteration_count": state['iteration_count'] + 1
    }

def critic_node(state: AgentState):
    """The Validator: Logic to score the draft."""
    log("⚖️ [Critic Node] Scoring Resume alignment...")

    resume_text = state['resume_markdown']
    # Simulated scoring logic (can be replaced with a Critic LLM call)
    if len(resume_text) > 1500 and "Python" in resume_text:
        score = 90
        feedback = "Strong technical alignment."
    else:
        score = 70
        feedback = "The draft is too brief. Matchmaker needs to find more project details."

    log(f" [Critic Node] Score: {score}/100 — {feedback}")
    return {"critic_score": score, "critic_feedback": feedback}

def ghostwriter_node(state: AgentState):
    """Drafts the personalized outreach once the resume is approved."""
    log(" [Ghostwriter Node] Drafting personalized outreach message...")

    task_outreach = Task(
        description=f"Draft a 3-sentence LinkedIn message for this job: {state['job_url']}. "
                    f"Reference the candidate's expertise shown in: {state['resume_markdown'][:500]}",
        expected_output="A cinematic, professional 3-sentence outreach message.",
        agent=ghostwriter
    )

    crew = Crew(agents=[ghostwriter], tasks=[task_outreach], verbose=True)
    message = crew.kickoff()

    return {"outreach_message": str(message)}

# --- 4. THE GRAPH (WORKFLOW) ---

workflow = StateGraph(AgentState)

# Add Nodes
workflow.add_node("tailor", tailor_node)
workflow.add_node("critic", critic_node)
workflow.add_node("ghostwriter", ghostwriter_node)

# Define Logic Flow
workflow.set_entry_point("tailor")
workflow.add_edge("tailor", "critic")

# The Decision Loop (Conditional Edge)
def should_continue(state: AgentState):
    if state["critic_score"] >= 85 or state["iteration_count"] >= 3:
        return "approved"
    return "rewrite"

workflow.add_conditional_edges(
    "critic",
    should_continue,
    {
        "rewrite": "tailor",
        "approved": "ghostwriter"
    }
)

workflow.add_edge("ghostwriter", END)

app = workflow.compile()

# --- 5. EXECUTION ---
if __name__ == "__main__":
    # Accept job_url from command-line arg (passed by Node.js server)
    if len(sys.argv) < 2:
        log("[error] Usage: python nexus_graph.py <job_url>")
        sys.exit(1)

    job_url = sys.argv[1]

    inputs = {
        "job_url": job_url,
        "iteration_count": 0,
        "resume_markdown": "",
        "outreach_message": ""
    }

    log(" [system] Launching Nexus-Agent Phase 3 Workflow...")
    final_state = app.invoke(inputs)

    # Save the Final Package to disk
    with open("Application_Package.md", "w", encoding="utf-8") as f:
        f.write("# TAILORED RESUME\n\n")
        f.write(final_state["resume_markdown"])
        f.write("\n\n---\n# GHOSTWRITER OUTREACH\n\n")
        f.write(final_state["outreach_message"])

    log(" [system] Application_Package.md saved.")

    # ── Emit structured result markers for Node.js SSE to capture ──
    print("===RESUME_START===", flush=True)
    print(final_state["resume_markdown"], flush=True)
    print("\n\n---\n## Ghostwriter Outreach\n", flush=True)
    print(final_state["outreach_message"], flush=True)
    print("===RESUME_END===", flush=True)