import type { Pool } from 'pg';

/**
 * Engagement engine.
 *
 * Every meaningful action (resume analysed, test submitted, interview finished,
 * roadmap task closed, job applied) writes one row to `engagement_events` and
 * bumps `practice_streaks`. The daily goal sums points per local date so the UI
 * can celebrate the moment a day is completed and prompt "come back tomorrow".
 *
 * Streak rules:
 *   - the first event of a day creates/extends the streak
 *   - a gap of more than one day resets it to 1
 *   - `longest_streak` only ever grows
 */

export type EngagementAction =
  | 'resume_analyzed'
  | 'mock_test'
  | 'mock_interview'
  | 'challenge'
  | 'coding_problem'
  | 'roadmap_task'
  | 'job_applied'
  | 'profile_completed'
  | 'mentor_session';

const POINTS: Record<EngagementAction, number> = {
  resume_analyzed: 20,
  mock_test: 25,
  mock_interview: 30,
  challenge: 15,
  coding_problem: 20,
  roadmap_task: 10,
  job_applied: 5,
  profile_completed: 15,
  mentor_session: 10,
};

export const ENGAGEMENT_LABELS: Record<EngagementAction, string> = {
  resume_analyzed: 'Resume analysed',
  mock_test: 'Mock test submitted',
  mock_interview: 'Mock interview completed',
  challenge: 'Daily challenge solved',
  coding_problem: 'Coding problem solved',
  roadmap_task: 'Roadmap task completed',
  job_applied: 'Application submitted',
  profile_completed: 'Profile completed',
  mentor_session: 'Mentor review received',
};

const MILESTONES = [3, 7, 14, 21, 30, 50, 100] as const;

const CHEERS = [
  'Momentum looks good on you. 🔥',
  'That is another brick in the wall. Keep stacking.',
  'Small steps, real progress. Nice work today.',
  'You showed up — that is the hardest part. 👏',
  'Your future self just said thank you.',
  'Consistency beats intensity. You are proving it.',
];

function toDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function daysBetween(a: string, b: string): number {
  const first = Date.parse(`${a}T00:00:00Z`);
  const second = Date.parse(`${b}T00:00:00Z`);
  return Math.round((second - first) / 86_400_000);
}

export type StreakSnapshot = {
  currentStreak: number;
  longestStreak: number;
  totalPracticeDays: number;
  practicedToday: boolean;
  lastPracticeDate: string | null;
  week: Array<{ date: string; label: string; active: boolean; isToday: boolean }>;
};

export async function readStreak(pool: Pool, userId: string): Promise<StreakSnapshot> {
  const [streakResult, activityResult] = await Promise.all([
    pool.query(
      `SELECT current_streak, longest_streak, total_practice_days, last_practice_date
       FROM practice_streaks WHERE user_id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT DISTINCT practice_date FROM practice_activity_log
       WHERE user_id = $1 AND practice_date >= CURRENT_DATE - INTERVAL '60 days'`,
      [userId],
    ),
  ]);

  const row = streakResult.rows[0];
  const today = toDateKey();
  const lastDate = row?.last_practice_date ? toDateKey(new Date(row.last_practice_date)) : null;

  // A streak is only "current" if the last activity was today or yesterday.
  let currentStreak = Number(row?.current_streak ?? 0);
  if (lastDate) {
    const gap = daysBetween(lastDate, today);
    if (gap > 1) currentStreak = 0;
  } else {
    currentStreak = 0;
  }

  const activeDates = new Set(activityResult.rows.map((item) => toDateKey(new Date(item.practice_date))));
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = toDateKey(date);
    return {
      date: key,
      label: date.toLocaleDateString(undefined, { weekday: 'narrow' }),
      active: activeDates.has(key),
      isToday: index === 6,
    };
  });

  return {
    currentStreak,
    longestStreak: Number(row?.longest_streak ?? 0),
    totalPracticeDays: Number(row?.total_practice_days ?? 0),
    practicedToday: lastDate === today,
    lastPracticeDate: lastDate,
    week,
  };
}

export type DailyGoalSnapshot = {
  date: string;
  targetPoints: number;
  achievedPoints: number;
  completed: boolean;
  percent: number;
  suggestions: Array<{ label: string; points: number; section: string }>;
  cheer: string;
};

export async function readDailyGoal(pool: Pool, userId: string): Promise<DailyGoalSnapshot> {
  const today = toDateKey();
  const [goalResult, eventsResult] = await Promise.all([
    pool.query('SELECT target_points FROM daily_goals WHERE user_id = $1 AND goal_date = $2', [userId, today]),
    pool.query(
      `SELECT event_type, COALESCE(SUM(points), 0)::int AS points, count(*)::int AS times
       FROM engagement_events WHERE user_id = $1 AND event_date = $2 GROUP BY event_type`,
      [userId, today],
    ),
  ]);

  const targetPoints = Number(goalResult.rows[0]?.target_points ?? 30);
  const achievedPoints = eventsResult.rows.reduce((sum, row) => sum + Number(row.points), 0);
  const done = new Set(eventsResult.rows.map((row) => row.event_type as string));

  const catalogue: Array<{ type: EngagementAction; section: string }> = [
    { type: 'mock_test', section: 'Mock tests' },
    { type: 'mock_interview', section: 'Mock interviews' },
    { type: 'roadmap_task', section: 'Skill roadmap' },
    { type: 'coding_problem', section: 'Mock interviews' },
    { type: 'job_applied', section: 'Explore jobs' },
    { type: 'resume_analyzed', section: 'My resume' },
  ];

  return {
    date: today,
    targetPoints,
    achievedPoints,
    completed: achievedPoints >= targetPoints,
    percent: Math.min(100, Math.round((achievedPoints / targetPoints) * 100)),
    suggestions: catalogue
      .filter((item) => !done.has(item.type))
      .slice(0, 3)
      .map((item) => ({ label: ENGAGEMENT_LABELS[item.type], points: POINTS[item.type], section: item.section })),
    cheer: achievedPoints >= targetPoints
      ? 'Today’s goal is complete. Tomorrow we go again — your streak is waiting. 🎉'
      : achievedPoints > 0
        ? `${targetPoints - achievedPoints} more points to finish today’s goal.`
        : 'One small practice block is all it takes to start today’s streak.',
  };
}

export async function recordEngagement(
  pool: Pool,
  userId: string,
  action: EngagementAction,
  options: { detail?: string; metadata?: Record<string, unknown>; points?: number } = {},
): Promise<{ points: number; streak: StreakSnapshot; goal: DailyGoalSnapshot; newlyCompleted: boolean; milestone: number | null; cheer: string }> {
  const today = toDateKey();
  const points = options.points ?? POINTS[action];
  const label = options.detail ?? ENGAGEMENT_LABELS[action];
  const client = await pool.connect();
  let newlyCompleted = false;
  let milestone: number | null = null;
  try {
    await client.query('BEGIN');

    // 1. Ledger entry (powers XP, history and the weekly heatmap).
    await client.query(
      `INSERT INTO engagement_events (user_id, event_type, label, points, metadata, event_date)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, action, label, points, JSON.stringify(options.metadata ?? {}), today],
    );

    // 2. Practice activity (the existing streak table and its 90-day heatmap).
    await client.query(
      `INSERT INTO practice_activity_log (user_id, activity_type, practice_date)
       VALUES ($1, $2, $3)`,
      [userId, action, today],
    );

    // 3. Streak upsert, guarded by a row lock so concurrent actions cannot
    //    double-increment the same day.
    const existing = await client.query(
      `SELECT current_streak, longest_streak, total_practice_days, last_practice_date
       FROM practice_streaks WHERE user_id = $1 FOR UPDATE`,
      [userId],
    );
    let currentStreak = 1;
    let longestStreak = 1;
    let totalDays = 1;
    if (existing.rowCount) {
      const row = existing.rows[0];
      const last = row.last_practice_date ? toDateKey(new Date(row.last_practice_date)) : null;
      const gap = last ? daysBetween(last, today) : Number.POSITIVE_INFINITY;
      currentStreak = gap === 0 ? Number(row.current_streak) : gap === 1 ? Number(row.current_streak) + 1 : 1;
      longestStreak = Math.max(Number(row.longest_streak), currentStreak);
      totalDays = gap === 0 ? Number(row.total_practice_days) : Number(row.total_practice_days) + 1;
    }
    await client.query(
      `INSERT INTO practice_streaks (user_id, current_streak, longest_streak, total_practice_days, last_practice_date, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id) DO UPDATE SET
         current_streak = $2, longest_streak = $3, total_practice_days = $4,
         last_practice_date = $5, updated_at = now()`,
      [userId, currentStreak, longestStreak, totalDays, today],
    );
    if ((MILESTONES as readonly number[]).includes(currentStreak)) milestone = currentStreak;

    // 4. Daily goal roll-up.
    await client.query(
      `INSERT INTO daily_goals (user_id, goal_date, target_points, achieved_points)
       VALUES ($1, $2, 30, $3)
       ON CONFLICT (user_id, goal_date) DO UPDATE
         SET achieved_points = daily_goals.achieved_points + $3`,
      [userId, today, points],
    );
    const goalRow = await client.query(
      `UPDATE daily_goals SET completed_at = COALESCE(completed_at, now())
       WHERE user_id = $1 AND goal_date = $2 AND achieved_points >= target_points AND completed_at IS NULL
       RETURNING id`,
      [userId, today],
    );
    newlyCompleted = Boolean(goalRow.rowCount);

    // 5. Milestone notification so the bell has something real to show.
    if (milestone) {
      await client.query(
        `INSERT INTO notifications (user_id, notification_type, title, body)
         VALUES ($1, 'streak_milestone', $2, $3)`,
        [userId, `🔥 ${milestone}-day streak!`, `You have practised ${milestone} days in a row. Keep the chain alive.`],
      );
    }
    if (newlyCompleted) {
      await client.query(
        `INSERT INTO notifications (user_id, notification_type, title, body)
         VALUES ($1, 'daily_goal', $2, $3)`,
        [userId, 'Today’s goal is complete 🎯', `You earned ${points} XP on the final step. Come back tomorrow to keep the streak going.`],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => { });
    throw error;
  } finally {
    client.release();
  }

  const streak = await readStreak(pool, userId);
  const goal = await readDailyGoal(pool, userId);
  const cheer = newlyCompleted
    ? 'That was the final push — today is DONE. 🎉'
    : CHEERS[Math.abs(userId.charCodeAt(0) + goal.achievedPoints) % CHEERS.length];
  return { points, streak, goal, newlyCompleted, milestone, cheer };
}

export async function readXp(pool: Pool, userId: string): Promise<{ total: number; thisWeek: number; recent: Array<{ label: string; points: number; createdAt: string }> }> {
  const [totalResult, weekResult, recentResult] = await Promise.all([
    pool.query('SELECT COALESCE(SUM(points), 0)::int AS total FROM engagement_events WHERE user_id = $1', [userId]),
    pool.query(
      `SELECT COALESCE(SUM(points), 0)::int AS total FROM engagement_events
       WHERE user_id = $1 AND created_at >= date_trunc('week', now())`,
      [userId],
    ),
    pool.query(
      `SELECT label, points, created_at FROM engagement_events
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 12`,
      [userId],
    ),
  ]);
  return {
    total: Number(totalResult.rows[0]?.total ?? 0),
    thisWeek: Number(weekResult.rows[0]?.total ?? 0),
    recent: recentResult.rows.map((row) => ({ label: row.label, points: Number(row.points), createdAt: row.created_at })),
  };
}

export const ENGAGEMENT_POINTS = POINTS;
export const STREAK_MILESTONES = MILESTONES;
