import assert from 'node:assert/strict';
import test from 'node:test';
import { answerLocally, type AssistantContext } from '../src/assistant/context.ts';
import { classifyError } from '../src/http.ts';

const emptyContext: AssistantContext = {
  name: 'Asha Verma',
  roles: ['candidate'],
  hasResume: false,
  resumeHealth: null,
  topRole: null,
  missingSkills: [],
  streak: 0,
  practicedToday: false,
  todayPoints: 0,
  goalPoints: 30,
  nextTask: null,
  openJobs: 0,
  inProgressInterviews: 0,
  completedInterviews: 0,
};

const richContext: AssistantContext = {
  ...emptyContext,
  hasResume: true,
  resumeHealth: 72,
  topRole: { name: 'Data Analyst', score: 64 },
  missingSkills: ['SQL', 'Statistics'],
  streak: 5,
  practicedToday: true,
  todayPoints: 35,
  nextTask: 'Learn SQL fundamentals (week 1)',
  openJobs: 42,
};

test('assistant explains that scores are zero without a resume', () => {
  const reply = answerLocally('why is my role fit low?', emptyContext);
  assert.equal(reply.intent, 'role_fit');
  assert.match(reply.answer, /0|zero/i);
  assert.match(reply.answer, /resume/i);
});

test('assistant uses the user real numbers when data exists', () => {
  const resume = answerLocally('How is my resume health?', richContext);
  assert.match(resume.answer, /72/);

  const streak = answerLocally('what about my streak?', richContext);
  assert.match(streak.answer, /5/);
  assert.match(streak.answer, /35/);

  const fit = answerLocally('which role fits me?', richContext);
  assert.match(fit.answer, /Data Analyst/);
  assert.match(fit.answer, /64/);
});

test('DSA questions route to the programming guidance', () => {
  const reply = answerLocally('please give me DSA practice', richContext);
  assert.equal(reply.intent, 'dsa');
  assert.ok(reply.bullets.length >= 2);
});

test('assistant falls back gracefully for unknown questions', () => {
  const reply = answerLocally('tell me a joke', richContext);
  assert.equal(reply.intent, 'fallback');
  assert.ok(reply.quickReplies.length > 0);
});

test('error classification maps a bad UUID to 400 instead of a generic 500', () => {
  assert.equal(classifyError({ code: '22P02' }).status, 400);
  assert.equal(classifyError({ code: '23505' }).status, 409);
  const missingTable = classifyError({ code: '42P01' });
  assert.equal(missingTable.status, 503);
  assert.match(missingTable.message, /migration/i);
  assert.equal(classifyError(new Error('boom')).status, 500);
});
