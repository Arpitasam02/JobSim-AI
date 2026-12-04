import type { Pool } from 'pg';

/**
 * Contextual placement assistant.
 *
 * This is deliberately *not* a generative model: it reads the signed-in user's
 * real state (scores, streak, next task, missing skills) and answers from a
 * curated intent map, so advice can never invent numbers about the candidate.
 * Every reply carries `suggestions` the UI can turn into one-click navigation.
 */

export type AssistantContext = {
  name: string;
  roles: string[];
  hasResume: boolean;
  resumeHealth: number | null;
  topRole: { name: string; score: number } | null;
  missingSkills: string[];
  streak: number;
  practicedToday: boolean;
  todayPoints: number;
  goalPoints: number;
  nextTask: string | null;
  openJobs: number;
  inProgressInterviews: number;
  completedInterviews: number;
};

export type AssistantReply = {
  intent: string;
  title: string;
  answer: string;
  bullets: string[];
  suggestions: Array<{ label: string; section: string }>;
  quickReplies: string[];
};

export async function loadAssistantContext(pool: Pool, userId: string, name: string, roles: string[]): Promise<AssistantContext> {
  const [resumeResult, roleFitResult, streakResult, goalResult, taskResult, jobsResult, interviewResult] = await Promise.all([
    pool.query(
      `SELECT ra.overall_score::float8 AS score FROM resumes r
       JOIN LATERAL (SELECT id FROM resume_versions WHERE resume_id = r.id ORDER BY version_number DESC LIMIT 1) lv ON true
       JOIN resume_analyses ra ON ra.resume_version_id = lv.id
       WHERE r.candidate_id = $1 ORDER BY ra.created_at DESC LIMIT 1`,
      [userId],
    ),
    pool.query(
      `SELECT rc.name, rfr.fit_score::float8 AS score, rfr.missing_skills
       FROM role_fit_results rfr JOIN role_catalog rc ON rc.id = rfr.role_id
       WHERE rfr.candidate_id = $1 ORDER BY rfr.fit_score DESC, rfr.created_at DESC LIMIT 1`,
      [userId],
    ),
    pool.query('SELECT current_streak, last_practice_date FROM practice_streaks WHERE user_id = $1', [userId]),
    pool.query(
      `SELECT COALESCE(SUM(points), 0)::int AS points FROM engagement_events
       WHERE user_id = $1 AND event_date = CURRENT_DATE`,
      [userId],
    ),
    pool.query(
      `SELECT rt.title, rt.week_number FROM roadmap_tasks rt
       JOIN skill_gap_plans p ON p.id = rt.plan_id
       WHERE p.candidate_id = $1 AND rt.completed_at IS NULL
       ORDER BY rt.week_number, rt.id LIMIT 1`,
      [userId],
    ),
    pool.query(`SELECT count(*)::int AS total FROM jobs WHERE status = 'open' AND (deadline IS NULL OR deadline >= now())`),
    pool.query(
      `SELECT
         count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
         count(*) FILTER (WHERE status = 'completed')::int AS completed
       FROM interview_sessions WHERE candidate_id = $1`,
      [userId],
    ),
  ]);

  const missing = roleFitResult.rows[0]?.missing_skills;
  return {
    name,
    roles,
    hasResume: Boolean(resumeResult.rowCount),
    resumeHealth: resumeResult.rowCount ? Math.round(Number(resumeResult.rows[0].score)) : null,
    topRole: roleFitResult.rowCount ? { name: roleFitResult.rows[0].name, score: Math.round(Number(roleFitResult.rows[0].score)) } : null,
    missingSkills: Array.isArray(missing) ? (missing as string[]).slice(0, 4) : [],
    streak: Number(streakResult.rows[0]?.current_streak ?? 0),
    practicedToday: streakResult.rows[0]?.last_practice_date
      ? new Date(streakResult.rows[0].last_practice_date).toDateString() === new Date().toDateString()
      : false,
    todayPoints: Number(goalResult.rows[0]?.points ?? 0),
    goalPoints: 30,
    nextTask: taskResult.rows[0] ? `${taskResult.rows[0].title} (week ${taskResult.rows[0].week_number})` : null,
    openJobs: Number(jobsResult.rows[0]?.total ?? 0),
    inProgressInterviews: Number(interviewResult.rows[0]?.in_progress ?? 0),
    completedInterviews: Number(interviewResult.rows[0]?.completed ?? 0),
  };
}

const has = (text: string, pattern: RegExp) => pattern.test(text);

export function answerLocally(question: string, context: AssistantContext): AssistantReply {
  const prompt = question.toLowerCase();
  const quickReplies = ['What should I do next?', 'How do I improve my resume?', 'Practice DSA questions', 'Why is my role fit low?'];

  if (has(prompt, /what next|next step|what should i|start|today|daily|stuck/)) {
    const steps: string[] = [];
    if (!context.hasResume) steps.push('Upload a PDF/DOCX resume in **My resume** — every score stays at 0 until it is analysed.');
    if (context.hasResume && (context.resumeHealth ?? 0) < 70) steps.push(`Your resume health is ${context.resumeHealth}/100. Open the report and fix the critical findings first.`);
    if (context.nextTask) steps.push(`Close your next roadmap task: ${context.nextTask}.`);
    if (!context.practicedToday) steps.push('Tick your daily goal with one mock test or a 10-minute interview.');
    if (!steps.length) steps.push(`You are at ${context.todayPoints}/${context.goalPoints} XP today. Try a harder mock interview to push your score.`);
    return {
      intent: 'next_step',
      title: `Here is your best next move${context.name ? `, ${context.name.split(' ')[0]}` : ''}`,
      answer: steps[0],
      bullets: steps.slice(1),
      suggestions: [
        ...(context.hasResume ? [] : [{ label: 'Upload a resume', section: 'My resume' }]),
        { label: 'Daily practice', section: 'Mock tests' },
        { label: 'Skill roadmap', section: 'Skill roadmap' },
      ],
      quickReplies,
    };
  }

  if (has(prompt, /resume|ats|score|health/)) {
    return {
      intent: 'resume',
      title: 'Resume health, explained',
      answer: context.hasResume
        ? `Your latest analysed resume scores ${context.resumeHealth}/100. The score is rule-based: ATS readability, structure, content quality, project evidence, skills relevance, placement relevance and credibility.`
        : 'Resume health is 0 because no resume has been analysed yet. Upload a PDF or DOCX in My resume and the platform will parse it and score it immediately.',
      bullets: [
        'Fix critical findings first (unreadable text, missing email, no projects or experience).',
        'Add truthful, measurable outcomes to project bullets — specifics beat adjectives.',
        'Re-analyse after edits; each version keeps its own history so you can compare.',
      ],
      suggestions: [{ label: 'Open My resume', section: 'My resume' }, { label: 'See role matches', section: 'Role matches' }],
      quickReplies,
    };
  }

  if (has(prompt, /role fit|role match|fit score|low|which role|career/)) {
    return {
      intent: 'role_fit',
      title: 'How role fit is calculated',
      answer: context.topRole
        ? `Your strongest match is ${context.topRole.name} at ${context.topRole.score}%. Fit = weighted skill coverage (80%) + project evidence (20%) against the role's must-have skills.`
        : 'Role fit stays at 0 until a resume is analysed. Upload one and the platform will compare your skills against every role in the catalogue.',
      bullets: context.missingSkills.length
        ? [`Close these gaps to lift the score fastest: ${context.missingSkills.join(', ')}.`, 'Evidence in projects counts twice — mention the skill inside a project bullet.']
        : ['Add projects that explicitly mention the must-have skills for your target role.'],
      suggestions: [{ label: 'Compare role matches', section: 'Role matches' }, { label: 'Build a roadmap', section: 'Skill roadmap' }],
      quickReplies,
    };
  }

  if (has(prompt, /dsa|data structure|algorithm|program|coding|leet|array|tree|graph|dp/)) {
    return {
      intent: 'dsa',
      title: 'Programming & DSA practice',
      answer: 'Mock interviews include a level-graded DSA bank for computer-science roles: arrays → strings → hashing → stacks/queues → linked lists → trees → graphs → dynamic programming → design. Pick a software role and a level to start where you are comfortable.',
      bullets: [
        'Level 1–2: fundamentals and applied one-pass patterns (hash map, two pointers, sliding window).',
        'Level 3–4: tradeoffs and optimisation (sorting choice, k-largest, coin change, LCS).',
        'Level 5: design problems (LRU cache, autocomplete, distributed rate limiter).',
      ],
      suggestions: [{ label: 'Preview DSA questions', section: 'Mock interviews' }],
      quickReplies,
    };
  }

  if (has(prompt, /job|company|apply|application|opening|hiring|salary/)) {
    return {
      intent: 'jobs',
      title: 'Find an opening',
      answer: `There are ${context.openJobs} open roles right now, covering fresher and experienced postings across engineering, data, design, commerce, healthcare, law, media and public-sector fields.`,
      bullets: ['Filter by field and experience level in Explore jobs.', 'Apply with your primary resume; each application is tracked.', 'Save roles you want to revisit from the same screen.'],
      suggestions: [{ label: 'Explore jobs', section: 'Explore jobs' }],
      quickReplies,
    };
  }

  if (has(prompt, /interview|mock|hr|behavioral|question/)) {
    return {
      intent: 'interview',
      title: 'Mock interview coaching',
      answer: `You have ${context.inProgressInterviews} session(s) in progress and ${context.completedInterviews} completed. Sessions are built from the role you choose or the job you applied for, and climb from level 1 to the level you select.`,
      bullets: ['Use STAR: situation, task, action, result — keep it under two minutes.', 'Say the tradeoff out loud; interviewers score reasoning, not just the answer.', 'Turn Voice ON to practise speaking naturally.'],
      suggestions: [{ label: 'Start a mock interview', section: 'Mock interviews' }],
      quickReplies,
    };
  }

  if (has(prompt, /streak|xp|points|goal|habit/)) {
    return {
      intent: 'streak',
      title: 'Streak and daily goal',
      answer: context.practicedToday
        ? `Streak: ${context.streak} day(s). You already practised today — ${context.todayPoints}/${context.goalPoints} XP toward today's goal.`
        : `Streak: ${context.streak} day(s). You have not practised today yet — a single mock test (25 XP) or interview (30 XP) keeps the chain alive.`,
      bullets: ['Points: resume 20, test 25, interview 30, roadmap task 10, coding 20, application 5.', 'Milestones at 3, 7, 14, 21, 30, 50 and 100 days unlock badges.'],
      suggestions: [{ label: 'Do a quick mock test', section: 'Mock tests' }],
      quickReplies,
    };
  }

  if (has(prompt, /error|not working|unexpected|broken|fail|bug/)) {
    return {
      intent: 'troubleshoot',
      title: 'Let us fix that',
      answer: 'Most workspace errors come from one of three places: the API is not running, the database migration is out of date, or a resume/invitation is missing.',
      bullets: [
        'Check that the API answers on port 4000 (`/api/v1/health`).',
        'After an update run `npm run db:migrate` and `npm run db:seed`.',
        'Reload the page — the session restores automatically if the refresh cookie is still valid.',
      ],
      suggestions: [{ label: 'Back to overview', section: 'Overview' }],
      quickReplies,
    };
  }

  return {
    intent: 'fallback',
    title: 'Ask me anything about your prep',
    answer: 'I can explain your resume score, role fit, skill gaps, streak, jobs and interviews — and point you to the exact screen.',
    bullets: ['Try “why is my role fit low?”, “what should I do today?” or “practice DSA”.', 'I use your real data, so the advice matches your account.'],
    suggestions: [{ label: 'Overview', section: 'Overview' }],
    quickReplies,
  };
}
