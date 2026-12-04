import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildQuestionSet,
  DSA_BANK,
  fieldBankFor,
  isComputerScienceRole,
} from '../src/interviews/bank.ts';

test('DSA bank covers levels 1 through 5', () => {
  const levels = new Set(DSA_BANK.map((question) => question.level));
  for (const level of [1, 2, 3, 4, 5]) {
    assert.ok(levels.has(level as 1 | 2 | 3 | 4 | 5), `expected DSA questions at level ${level}`);
  }
  assert.ok(DSA_BANK.length >= 20, 'DSA bank should be large enough for a full practice set');
});

test('computer-science roles receive DSA questions', () => {
  assert.equal(isComputerScienceRole('Software Engineer'), true);
  assert.equal(isComputerScienceRole('Data Analyst', ['SQL', 'Statistics']), false);

  const questions = buildQuestionSet({ roleName: 'Software Engineer', skills: ['Programming', 'Data Structures'], maxLevel: 5, count: 8 });
  const dsaCount = questions.filter((question) => question.kind === 'dsa').length;
  assert.ok(dsaCount >= 2, 'a software role set should include DSA prompts');
  assert.ok(questions.some((question) => question.kind === 'coding') || dsaCount > 0);
});

test('non-technical roles draw from their own field bank', () => {
  assert.ok(fieldBankFor('Registered Nurse', 'Healthcare').length > 0);
  assert.ok(fieldBankFor('Financial Analyst', 'Finance').length > 0);
  assert.ok(fieldBankFor('Legal Associate', 'Legal').length > 0);

  const nurse = buildQuestionSet({ roleName: 'Registered Nurse', industry: 'Healthcare', maxLevel: 3, count: 5 });
  assert.ok(nurse.length >= 4);
  assert.equal(nurse.some((question) => question.kind === 'dsa'), false, 'nursing sessions should not ask DSA');
});

test('question levels never exceed the requested maximum and climb from easy', () => {
  const questions = buildQuestionSet({ roleName: 'Data Scientist', industry: 'Data & AI', maxLevel: 3, count: 6 });
  assert.ok(questions.every((question) => question.level <= 3));
  const levels = questions.map((question) => question.level);
  assert.deepEqual(levels, [...levels].sort((left, right) => left - right), 'questions must be ordered easy → hard');
  assert.equal(levels[0], 1, 'the set should open with a fundamentals question');
});

test('a project prompt is injected when a resume project is available', () => {
  const questions = buildQuestionSet({
    roleName: 'Backend Developer',
    maxLevel: 2,
    count: 5,
    project: 'Built a payment reconciliation service',
  });
  assert.ok(questions.some((question) => question.question.includes('payment reconciliation')));
});

test('an unknown role still produces a usable fallback set', () => {
  const questions = buildQuestionSet({ roleName: 'Underwater Basket Weaver', maxLevel: 2, count: 4 });
  assert.ok(questions.length >= 4);
  assert.ok(questions.every((question) => question.question.length > 10));
});
