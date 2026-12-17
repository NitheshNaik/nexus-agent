import { FileSearch, MessageSquareText, PenLine, Scale, Search } from 'lucide-react';

export const AGENTS = [
  {
    id: 'scout',
    name: 'Scout',
    task: 'Reads the job posting',
    detail: 'Opens the link or your pasted text and pulls out the title, the five requirements that matter most, and the skills named.',
    icon: Search,
  },
  {
    id: 'matchmaker',
    name: 'Matchmaker',
    task: 'Finds your best evidence',
    detail: 'Searches your resume by meaning, not just keywords, and picks up to three experiences that fit.',
    icon: FileSearch,
  },
  {
    id: 'tailor',
    name: 'Tailor',
    task: 'Writes the resume',
    detail: 'Reorders and rewords your real experience for this role. It is told never to add skills, numbers or jobs you did not list.',
    icon: PenLine,
  },
  {
    id: 'critic',
    name: 'Critic',
    task: 'Scores and fact-checks it',
    detail:
      'Compares the draft with your whole original resume and notes any gaps. A score under 85, or any unsupported claim, sends it back to the Tailor, up to three drafts.',
    icon: Scale,
  },
  {
    id: 'ghostwriter',
    name: 'Ghostwriter',
    task: 'Drafts your outreach',
    detail: 'Writes a three-sentence LinkedIn message based on the finished resume.',
    icon: MessageSquareText,
  },
];

export const agentById = Object.fromEntries(AGENTS.map((agent) => [agent.id, agent]));
