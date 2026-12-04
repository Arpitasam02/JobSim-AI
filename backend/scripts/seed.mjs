import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import {
  assertLocalTestDatabase,
  postgresConnectionOptions,
  seedConnectionOptions,
  testPostgresConnectionOptions,
} from '../src/postgres-connection.mjs';
import { analyzeResume } from '../src/resumes/analyzer.ts';
import { evaluateTextInterview } from '../src/interviews/evaluator.ts';
import { scoreAssessment } from '../src/assessments/scoring.ts';
import {
  personas,
  parsedResumeFor,
  buildAssessmentAnswers,
  buildInterviewAnswers,
  interviewAnswerFor,
} from './seed-data.mjs';
import { lockSeedWorkspace, unlockSeedWorkspace } from './seed-lock.mjs';

// The seed runs through tsx (see the db:seed script) so it can reuse the same
// analyzer, interview evaluator and scorer the API uses. Seeded scores are
// therefore identical to the scores a real submit would record.
const CANDIDATES_PER_INSTITUTION = 10;
const PLACEMENT_USERS = 2;
const MENTORS = 2;
const RECRUITERS = 2;

/** FNV-1a hash, used to derive deterministic per-row pseudo-random seeds. */
function hashSeed(text) {
  let hash = 2166136261;
  for (const character of String(text)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

// Seeded timestamps are anchored to the start of the current UTC day. Using
// Date.now() directly would bake the run's wall-clock time-of-day into every
// row, so re-running the seed produced new timestamps and the attempt upsert
// (keyed on started_at) inserted duplicates instead of matching.
const seedAnchor = (() => {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
})();
const dayOffset = (days) => new Date(seedAnchor + days * 24 * 60 * 60 * 1000).toISOString();

// A timestamp on a stable UTC day at a fixed hour. Re-running the seed maps the
// same logical event to the same instant, which is what makes ON CONFLICT work.
const stableDay = (daysAgo, hourUtc) => {
  const date = new Date(seedAnchor - daysAgo * 24 * 60 * 60 * 1000);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date.toISOString();
};

const { Client } = pg;
const useTestDatabase = process.argv.includes('--test');
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
if (useTestDatabase) {
  dotenv.config({ path: fileURLToPath(new URL('../.env.test', import.meta.url)), override: true });
}
let client;
const dbHost = (() => {
  try { return new URL(process.env.DATABASE_URL).host; } catch { return 'DATABASE_URL'; }
})();

const roleDefinitions = [
  { slug: 'candidate', name: 'Candidate' },
  { slug: 'recruiter', name: 'Recruiter' },
  { slug: 'placement_team', name: 'Placement Team' },
  { slug: 'mentor', name: 'Mentor' },
  { slug: 'super_admin', name: 'Super Admin' },
];

const permissionDefinitions = {
  candidate: {
    profiles: ['create', 'read', 'update', 'delete'], resumes: ['create', 'read', 'update', 'delete'],
    resume_analyses: ['create', 'read'], role_fit_results: ['read'], assessments: ['read'],
    assessment_attempts: ['create', 'read', 'update'], interview_sessions: ['create', 'read', 'update'],
    jobs: ['read'], applications: ['create', 'read'], placement_probability_snapshots: ['read'],
    notifications: ['read', 'update'], consent_records: ['create', 'read', 'update'],
  },
  recruiter: {
    profiles: ['create', 'read', 'update', 'delete'], company_profiles: ['create', 'read', 'update'],
    jobs: ['create', 'read', 'update', 'delete'], applications: ['read', 'update'],
    assessments: ['create', 'read', 'update', 'delete'], questions: ['create', 'read', 'update'],
    interview_schedules: ['create', 'read', 'update', 'delete'], notifications: ['read', 'update'],
  },
  placement_team: {
    profiles: ['create', 'read', 'update', 'delete'], institutions: ['read', 'update'], batches: ['create', 'read', 'update', 'delete'],
    resumes: ['read'], resume_analyses: ['read'], role_fit_results: ['read'], assessments: ['create', 'read', 'update'],
    assessment_assignments: ['create', 'read', 'update', 'delete'], interview_sessions: ['read'], jobs: ['read'], applications: ['read'],
  },
  mentor: {
    profiles: ['create', 'read', 'update', 'delete'], resumes: ['read'], resume_analyses: ['read'],
    interview_sessions: ['read', 'update'], interview_evaluations: ['create', 'read', 'update'], roadmap_tasks: ['create', 'read', 'update'],
  },
  super_admin: {
    users: ['create', 'read', 'update', 'delete'], roles: ['create', 'read', 'update', 'delete'],
    permissions: ['create', 'read', 'update', 'delete'], institutions: ['create', 'read', 'update', 'delete'],
    company_profiles: ['create', 'read', 'update', 'delete'], resumes: ['read'], resume_analyses: ['read'],
    role_catalog: ['create', 'read', 'update', 'delete'], skills: ['create', 'read', 'update', 'delete'],
    questions: ['create', 'read', 'update', 'delete'], assessments: ['create', 'read', 'update', 'delete'],
    jobs: ['create', 'read', 'update', 'delete'], placement_probability_snapshots: ['read'],
    scoring_weight_sets: ['create', 'read', 'update', 'delete'], audit_logs: ['read'], feature_flags: ['create', 'read', 'update', 'delete'],
  },
};

const catalogRoles = [
  { slug: 'software-engineer', name: 'Software Engineer', description: 'Build, test, and maintain software applications.', skills: ['Programming', 'Data Structures', 'Algorithms', 'Git', 'SQL'] },
  { slug: 'frontend-developer', name: 'Frontend Developer', description: 'Build accessible, responsive web interfaces.', skills: ['JavaScript', 'React', 'Programming', 'Git', 'Communication'] },
  { slug: 'backend-developer', name: 'Backend Developer', description: 'Build APIs, services, and data-backed systems.', skills: ['Programming', 'SQL', 'Node.js', 'Data Structures', 'Git'] },
  { slug: 'data-analyst', name: 'Data Analyst', description: 'Turn data into reliable analysis and useful decisions.', skills: ['SQL', 'Python', 'Statistics', 'Data Visualization', 'Communication'] },
  { slug: 'data-scientist', name: 'Data Scientist', description: 'Use statistics and machine learning to answer complex questions.', skills: ['Python', 'Statistics', 'Machine Learning', 'SQL', 'Data Visualization'] },
  { slug: 'devops-engineer', name: 'DevOps Engineer', description: 'Automate reliable software delivery and cloud operations.', skills: ['Docker', 'Cloud Computing', 'Programming', 'Linux', 'Git'] },
  { slug: 'cybersecurity-analyst', name: 'Cybersecurity Analyst', description: 'Identify security risks and protect systems and data.', skills: ['Cybersecurity', 'Linux', 'Programming', 'Networking', 'Communication'] },
  { slug: 'qa-engineer', name: 'QA Engineer', description: 'Design and execute tests to improve software quality.', skills: ['Testing', 'Automation', 'Programming', 'Git', 'Communication'] },
];

const skills = [
  ['Programming', 'language'], ['Data Structures', 'computer_science'], ['Algorithms', 'computer_science'],
  ['Git', 'tool'], ['SQL', 'database'], ['Python', 'language'], ['Statistics', 'analytics'],
  ['Data Visualization', 'analytics'], ['Communication', 'soft_skill'], ['Testing', 'quality'], ['Automation', 'quality'],
  ['JavaScript', 'language'], ['React', 'framework'], ['Node.js', 'framework'], ['Machine Learning', 'analytics'],
  ['Docker', 'tool'], ['Cloud Computing', 'tool'], ['Linux', 'tool'], ['Cybersecurity', 'computer_science'], ['Networking', 'computer_science'],
];

const learningResources = [
  ['Programming', 'freeCodeCamp Curriculum', 'https://www.freecodecamp.org/learn/', 'freeCodeCamp'],
  ['Data Structures', 'Visualizing Data Structures and Algorithms', 'https://visualgo.net/en', 'VisuAlgo'],
  ['Algorithms', 'Algorithms course', 'https://www.khanacademy.org/computing/computer-science/algorithms', 'Khan Academy'],
  ['Git', 'Pro Git Book', 'https://git-scm.com/book/en/v2', 'Git'],
  ['SQL', 'SQLBolt Interactive Lessons', 'https://sqlbolt.com/', 'SQLBolt'],
  ['Python', 'The Python Tutorial', 'https://docs.python.org/3/tutorial/', 'Python Software Foundation'],
  ['Statistics', 'OpenIntro Statistics', 'https://www.openintro.org/book/os/', 'OpenIntro'],
  ['Data Visualization', 'From Data to Viz', 'https://www.data-to-viz.com/', 'From Data to Viz'],
  ['Communication', 'Toastmasters Public Speaking Tips', 'https://www.toastmasters.org/resources/public-speaking-tips', 'Toastmasters'],
  ['Testing', 'Playwright Documentation', 'https://playwright.dev/docs/intro', 'Playwright'],
  ['Automation', 'Playwright Documentation', 'https://playwright.dev/docs/intro', 'Playwright'],
];

// Open job board. Each job points at a career role from `catalogRoles`, so the
// candidate job list, the role-fit engine and the placement drives all agree.
const jobSeedData = [
  { company: 'Northstar Software', roleSlug: 'software-engineer', title: 'Graduate Software Engineer', description: 'Entry-level software role focused on building and testing web services with a mentor-supported team.', skills: ['Programming', 'Data Structures', 'Git'], cgpa: 6.5, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 600000, packageMax: 900000, rounds: ['Online Test', 'Technical Interview', 'HR Round'] },
  { company: 'Northstar Software', roleSlug: 'backend-developer', title: 'Backend Engineer (Node.js)', description: 'Design and build REST APIs, work with PostgreSQL and Redis, and own services end to end.', skills: ['Node.js', 'SQL', 'Programming'], cgpa: 6.5, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 700000, packageMax: 1000000, rounds: ['DSA Round', 'System Design', 'HR'] },
  { company: 'Greenfield Analytics', roleSlug: 'data-analyst', title: 'Junior Data Analyst', description: 'Entry-level analytics role focused on SQL, Python, and communicating data insights.', skills: ['SQL', 'Python', 'Data Visualization'], cgpa: 6.5, location: 'Hyderabad, India', expLevel: 'freshers', packageMin: 500000, packageMax: 800000, rounds: ['Aptitude Test', 'Case Study', 'HR Round'] },
  { company: 'Greenfield Analytics', roleSlug: 'data-scientist', title: 'Data Scientist', description: 'Build and evaluate ML models for forecasting and customer insights.', skills: ['Python', 'Machine Learning', 'Statistics'], cgpa: 7.0, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 1600000, packageMax: 2600000, rounds: ['ML Test', 'Technical x2', 'HR'] },
  { company: 'TechCorp India', roleSlug: 'frontend-developer', title: 'Frontend Developer Trainee', description: 'Build responsive UIs using React and modern CSS with an accessibility-first review process.', skills: ['JavaScript', 'React', 'Git'], cgpa: 6.0, location: 'Pune, India', expLevel: 'freshers', packageMin: 550000, packageMax: 850000, rounds: ['Coding Round', 'Technical Interview', 'HR'] },
  { company: 'TechCorp India', roleSlug: 'qa-engineer', title: 'QA Engineer Trainee', description: 'Test enterprise software products and build automation frameworks.', skills: ['Testing', 'Automation', 'Communication'], cgpa: 6.0, location: 'Noida, India', expLevel: 'freshers', packageMin: 380000, packageMax: 450000, rounds: ['Aptitude Test', 'Technical Interview', 'HR'] },
  { company: 'SecureLayer Systems', roleSlug: 'devops-engineer', title: 'DevOps Engineer', description: 'Manage cloud infrastructure and CI/CD pipelines for a security product team.', skills: ['Docker', 'Cloud Computing', 'Linux'], cgpa: 6.5, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 1000000, packageMax: 1600000, rounds: ['Technical Test', 'DevOps Interview', 'HR'] },
  { company: 'SecureLayer Systems', roleSlug: 'cybersecurity-analyst', title: 'Cybersecurity Analyst', description: 'Identify vulnerabilities and protect client systems and data.', skills: ['Cybersecurity', 'Networking', 'Communication'], cgpa: 6.5, location: 'Mumbai, India', expLevel: 'freshers', packageMin: 600000, packageMax: 900000, rounds: ['Technical Test', 'Security Interview', 'HR'] },
  { company: 'Infosys', roleSlug: 'software-engineer', title: 'Systems Engineer', description: 'Work on enterprise software projects across domains with structured training.', skills: ['Programming', 'Communication', 'Git'], cgpa: 6.0, location: 'Multiple Locations, India', expLevel: 'freshers', packageMin: 330000, packageMax: 380000, rounds: ['InfyTQ Test', 'Technical Interview', 'HR'] },
  { company: 'Tata Consultancy Services', roleSlug: 'software-engineer', title: 'Assistant System Engineer', description: 'Join a large-scale enterprise delivery team as a fresher.', skills: ['Programming', 'Data Structures', 'Communication'], cgpa: 6.0, location: 'Pan India', expLevel: 'freshers', packageMin: 360000, packageMax: 420000, rounds: ['TCS NQT', 'Technical Interview', 'HR'] },
  { company: 'Accenture', roleSlug: 'software-engineer', title: 'Associate Software Engineer', description: 'Work on digital transformation projects for global clients.', skills: ['Programming', 'Communication', 'Git'], cgpa: 6.0, location: 'Bangalore / Mumbai, India', expLevel: 'freshers', packageMin: 450000, packageMax: 500000, rounds: ['Cognitive Test', 'Technical Interview', 'HR'] },
  { company: 'Zeta Payments', roleSlug: 'backend-developer', title: 'Software Engineer (Payments)', description: 'Build reliable payment infrastructure with strong testing and observability practices.', skills: ['Programming', 'SQL', 'Node.js'], cgpa: 7.0, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 1500000, packageMax: 2500000, rounds: ['Coding Round', 'System Design', 'Technical', 'HR'] },
  { company: 'Zeta Payments', roleSlug: 'software-engineer', title: 'SDE-1 (New Grad)', description: 'Build scalable distributed systems alongside senior engineers.', skills: ['Algorithms', 'Data Structures', 'Programming'], cgpa: 7.0, location: 'Hyderabad, India', expLevel: 'freshers', packageMin: 2000000, packageMax: 3500000, rounds: ['OA Round', 'DSA Interview', 'Hiring Manager'] },
  { company: 'Meridian Consulting', roleSlug: 'data-analyst', title: 'Business Technology Analyst', description: 'Analyze business data and build dashboards for consulting clients.', skills: ['SQL', 'Data Visualization', 'Communication'], cgpa: 6.5, location: 'Multiple Locations, India', expLevel: 'freshers', packageMin: 700000, packageMax: 900000, rounds: ['Aptitude Test', 'Case Interview', 'HR'] },
  { company: 'Meridian Consulting', roleSlug: 'cybersecurity-analyst', title: 'Technology Risk Associate', description: 'Review client access controls and support security assessments.', skills: ['Cybersecurity', 'Communication', 'Networking'], cgpa: 6.5, location: 'Gurugram, India', expLevel: 'freshers', packageMin: 600000, packageMax: 850000, rounds: ['Aptitude Test', 'Technical Interview', 'HR'] },
  { company: 'CloudWorks Labs', roleSlug: 'devops-engineer', title: 'Associate DevOps Engineer', description: 'Automate deployments on a hybrid cloud platform for enterprise clients.', skills: ['Docker', 'Cloud Computing', 'Linux'], cgpa: 6.5, location: 'Pune, India', expLevel: 'freshers', packageMin: 500000, packageMax: 750000, rounds: ['Aptitude', 'Technical', 'HR'] },
  { company: 'PixelCraft Studio', roleSlug: 'frontend-developer', title: 'Frontend Engineer', description: 'Craft fast, accessible interfaces for a consumer product used daily.', skills: ['JavaScript', 'React', 'Communication'], cgpa: 7.0, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 1400000, packageMax: 2200000, rounds: ['Take-home Assignment', 'Technical x2', 'Culture'] },
  { company: 'PixelCraft Studio', roleSlug: 'qa-engineer', title: 'QA Automation Engineer', description: 'Own end-to-end automation for a fast-moving product team.', skills: ['Testing', 'Automation', 'Programming'], cgpa: 6.5, location: 'Remote, India', expLevel: 'freshers', packageMin: 700000, packageMax: 1100000, rounds: ['Automation Test', 'Technical Interview', 'HR'] },
  { company: 'Insight Data Co', roleSlug: 'data-analyst', title: 'Data Analyst', description: 'Analyze marketplace data to drive growth decisions.', skills: ['SQL', 'Python', 'Data Visualization'], cgpa: 6.5, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 900000, packageMax: 1400000, rounds: ['SQL Test', 'Case Study', 'HR'] },
  { company: 'Insight Data Co', roleSlug: 'data-scientist', title: 'Junior Data Scientist', description: 'Build ML models for fraud detection and personalization with clear evaluation.', skills: ['Python', 'Machine Learning', 'Statistics'], cgpa: 7.0, location: 'Bangalore, India', expLevel: 'freshers', packageMin: 1200000, packageMax: 1800000, rounds: ['ML Test', 'Technical x2', 'HR'] },
];

const questions = [
  ['technical_mcq', 'Data Structures', 'arrays', 'easy', 'What is the time complexity of accessing an array element by index?', ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], 0, 'Array indexing uses a direct offset from the base address.'],
  ['technical_mcq', 'Data Structures', 'stacks', 'easy', 'Which operation removes the most recently added item from a stack?', ['Dequeue', 'Pop', 'Peek', 'Sort'], 1, 'A stack follows last-in, first-out order; pop removes its top item.'],
  ['technical_mcq', 'Data Structures', 'queues', 'easy', 'Which ordering rule does a standard queue follow?', ['Last-in, first-out', 'First-in, first-out', 'Random access', 'Sorted order'], 1, 'A queue removes items in the order they were added.'],
  ['technical_mcq', 'Data Structures', 'hash tables', 'medium', 'What is the average-case lookup time for a well-distributed hash table?', ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], 0, 'Hashing maps a key to a bucket in constant expected time.'],
  ['technical_mcq', 'Databases', 'sql', 'easy', 'Which SQL clause filters rows before grouping?', ['HAVING', 'ORDER BY', 'WHERE', 'LIMIT'], 2, 'WHERE filters input rows before GROUP BY is applied.'],
  ['technical_mcq', 'Databases', 'sql', 'easy', 'Which SQL join returns only rows with matching keys in both tables?', ['LEFT JOIN', 'INNER JOIN', 'FULL OUTER JOIN', 'CROSS JOIN'], 1, 'INNER JOIN keeps rows that satisfy the join condition on both sides.'],
  ['technical_mcq', 'Databases', 'transactions', 'medium', 'Which ACID property ensures committed data survives a system failure?', ['Atomicity', 'Consistency', 'Isolation', 'Durability'], 3, 'Durability means committed transaction changes persist.'],
  ['technical_mcq', 'Databases', 'normalization', 'medium', 'What is a primary goal of database normalization?', ['Increase duplicate data', 'Reduce update anomalies', 'Remove all indexes', 'Store every value as text'], 1, 'Normalization organizes data to reduce redundancy and modification anomalies.'],
  ['technical_mcq', 'Object-Oriented Programming', 'polymorphism', 'easy', 'What does method overriding allow a subclass to do?', ['Change a superclass method implementation', 'Create a database index', 'Prevent object creation', 'Delete a parent class'], 0, 'Overriding supplies a subclass-specific implementation of an inherited method.'],
  ['technical_mcq', 'Object-Oriented Programming', 'encapsulation', 'easy', 'Which concept bundles state with methods and controls access to that state?', ['Inheritance', 'Encapsulation', 'Compilation', 'Recursion'], 1, 'Encapsulation groups data and behavior behind a controlled interface.'],
  ['technical_mcq', 'Object-Oriented Programming', 'inheritance', 'easy', 'What is inheritance primarily used to express in object-oriented programming?', ['A subtype relationship', 'A network connection', 'A sorting order', 'A database transaction'], 0, 'Inheritance lets a subtype reuse or extend behavior from a base type.'],
  ['technical_mcq', 'Object-Oriented Programming', 'interfaces', 'medium', 'What does an interface primarily define?', ['A contract of operations', 'An object memory address', 'A database row', 'A runtime thread'], 0, 'An interface describes operations that implementing types agree to provide.'],
  ['technical_mcq', 'Operating Systems', 'processes', 'easy', 'What is a process?', ['A program currently executing', 'A file extension', 'A network protocol', 'A database schema'], 0, 'A process is an instance of a program in execution.'],
  ['technical_mcq', 'Operating Systems', 'synchronization', 'medium', 'What can a mutex help prevent when threads share mutable data?', ['Race conditions', 'Page faults', 'Compilation errors', 'DNS failures'], 0, 'A mutex provides mutual exclusion around a critical section.'],
  ['technical_mcq', 'Operating Systems', 'memory', 'medium', 'What is virtual memory used for?', ['Presenting processes with an isolated address space', 'Encrypting network packets', 'Sorting files', 'Scheduling database queries'], 0, 'Virtual memory maps process addresses to physical memory and storage.'],
  ['technical_mcq', 'Operating Systems', 'deadlocks', 'medium', 'Which condition is required for a deadlock?', ['Circular wait', 'Compression', 'Caching', 'Preemption only'], 0, 'Circular wait is one of the four Coffman conditions for deadlock.'],
  ['technical_mcq', 'Computer Networks', 'http', 'easy', 'Which protocol is commonly used to transfer web pages?', ['HTTP', 'FTP only', 'SMTP', 'SSH'], 0, 'HTTP is the application protocol used by web clients and servers.'],
  ['technical_mcq', 'Computer Networks', 'dns', 'easy', 'What does DNS primarily translate?', ['Domain names to IP addresses', 'Files to packets', 'Passwords to hashes', 'Ports to processes'], 0, 'DNS resolves human-readable domain names to network records such as IP addresses.'],
  ['technical_mcq', 'Computer Networks', 'tcp', 'medium', 'Which TCP feature provides ordered, reliable byte delivery?', ['Acknowledgments and retransmissions', 'Broadcast-only delivery', 'No connection state', 'Fixed-size files'], 0, 'TCP uses sequence numbers, acknowledgments, and retransmissions to provide reliable ordered delivery.'],
  ['technical_mcq', 'Computer Networks', 'tls', 'medium', 'What security property does TLS provide for data in transit?', ['Confidentiality and integrity', 'Database normalization', 'CPU scheduling', 'File compression'], 0, 'TLS encrypts transport and authenticates integrity, with peer authentication depending on configuration.'],
];

const generatedQuestions = [];
const vocabulary = [
  ['abundant', 'plentiful', 'scarce'], ['accurate', 'precise', 'uncertain'], ['adapt', 'adjust', 'resist'],
  ['brief', 'concise', 'lengthy'], ['cautious', 'careful', 'reckless'], ['complex', 'intricate', 'simple'],
  ['confirm', 'verify', 'dispute'], ['decline', 'decrease', 'increase'], ['essential', 'necessary', 'optional'],
  ['expand', 'enlarge', 'shrink'], ['frequent', 'regular', 'rare'], ['genuine', 'authentic', 'artificial'],
  ['hinder', 'obstruct', 'assist'], ['improve', 'enhance', 'worsen'], ['initial', 'beginning', 'final'],
  ['maintain', 'preserve', 'abandon'], ['obvious', 'evident', 'hidden'], ['rapid', 'swift', 'slow'],
  ['reliable', 'dependable', 'untrustworthy'], ['select', 'choose', 'reject'],
];

for (let index = 1; index <= 20; index += 1) {
  const totalQuestions = 100 + index * 10;
  const percent = 20 + (index % 7) * 10;
  const answer = (totalQuestions * percent) / 100;
  generatedQuestions.push([
    'aptitude', 'Quantitative Aptitude', 'percentages', 'easy',
    `A practice set has ${totalQuestions} questions. What is ${percent}% of the set?`,
    [String(answer), String(answer + 2), String(answer - 2), String(answer + 5)], 0,
    `${percent}% of ${totalQuestions} is ${answer}.`,
  ]);

  const firstTerm = index + 2;
  const difference = (index % 8) + 2;
  const sequence = [0, 1, 2, 3].map((step) => firstTerm + difference * step);
  const nextTerm = firstTerm + difference * 4;
  generatedQuestions.push([
    'aptitude', 'Logical Reasoning', 'number series', 'easy',
    `What number comes next in this sequence: ${sequence.join(', ')}, ...?`,
    [String(nextTerm), String(nextTerm + difference), String(nextTerm - 1), String(nextTerm * 2)], 0,
    `Each term increases by ${difference}, so the next term is ${nextTerm}.`,
  ]);

  const left = index * 3 + 4;
  const right = index + 7;
  generatedQuestions.push([
    'technical_mcq', 'Programming', 'expression evaluation', 'easy',
    `A program sets value = ${left}, then adds ${right} to value. What is value afterward?`,
    [String(left + right), String(left * right), String(left - right), String(left + right + 1)], 0,
    `Adding ${right} to ${left} produces ${left + right}.`,
  ]);

  const [word, synonym, antonym] = vocabulary[index - 1];
  generatedQuestions.push([
    'aptitude', 'Verbal Reasoning', 'vocabulary', 'easy',
    `Which option is closest in meaning to "${word}"?`,
    [synonym, antonym, 'unrelated', 'unclear'], 0,
    `"${synonym}" is a synonym of "${word}".`,
  ]);
}

async function seed() {
  const connection = useTestDatabase
    ? testPostgresConnectionOptions(process.env.DATABASE_URL, process.env.DATABASE_URL_TEST)
    : seedConnectionOptions(process.env.DATABASE_URL);
  if (useTestDatabase) {
    const target = assertLocalTestDatabase(process.env.DATABASE_URL_TEST, process.env.ALLOW_REMOTE_TEST_DB === 'true');
    console.info('Test database target:', target);
  }
  client = new Client(connection);
  // Without this, a dropped connection or the pooler's idle timeout surfaces as an
  // unhandled 'error' event and the process dies mid-seed. Fail the transaction
  // instead so the rollback + retry path runs.
  client.on('error', (error) => {
    console.error(`Seed connection error (${dbHost}):`, error.message);
  });
  await client.connect();
  // One seed at a time: a second seed (or the role harness) waits here instead
  // of reading a half-written workspace. A session-level advisory lock dies with
  // the connection, so a dropped link can never leave the workspace locked. A
  // Neon transaction pooler drops session state on COMMIT, so seedConnectionOptions
  // points the seed at the direct endpoint when DATABASE_URL is pooled.
  if (Boolean(process.env.SEED_SKIP_LOCK) !== true) await lockSeedWorkspace(client);
  await client.query('BEGIN');

  const roleIds = new Map();
  for (const role of roleDefinitions) {
    const result = await client.query(
      'INSERT INTO roles (slug, name) VALUES ($1, $2) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id',
      [role.slug, role.name],
    );
    roleIds.set(role.slug, result.rows[0].id);
  }

  const permissionIds = new Map();
  for (const grants of Object.values(permissionDefinitions)) {
    for (const [resource, actions] of Object.entries(grants)) {
      for (const action of actions) {
        const result = await client.query(
          'INSERT INTO permissions (resource, action) VALUES ($1, $2) ON CONFLICT (resource, action) DO UPDATE SET resource = EXCLUDED.resource RETURNING id',
          [resource, action],
        );
        permissionIds.set(`${resource}:${action}`, result.rows[0].id);
      }
    }
  }

  for (const [slug, grants] of Object.entries(permissionDefinitions)) {
    for (const [resource, actions] of Object.entries(grants)) {
      for (const action of actions) {
        await client.query(
          'INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [roleIds.get(slug), permissionIds.get(`${resource}:${action}`)],
        );
      }
    }
  }

  const institution = await client.query(
    `INSERT INTO institutions (name, domain) VALUES ('PlacePrep Demo University', 'example.test')
     ON CONFLICT DO NOTHING RETURNING id`,
  );
  let institutionId = institution.rows[0]?.id;
  if (!institutionId) {
    const existing = await client.query('SELECT id FROM institutions WHERE name = $1 LIMIT 1', ['PlacePrep Demo University']);
    institutionId = existing.rows[0].id;
  }
  const batchResult = await client.query(
    `INSERT INTO batches (institution_id, name, graduation_year, department)
     VALUES ($1, 'Class of 2026', 2026, 'Computer Science')
     ON CONFLICT (institution_id, name) DO UPDATE SET graduation_year = EXCLUDED.graduation_year RETURNING id`,
    [institutionId],
  );

  const seedPassword = process.env.SEED_USER_PASSWORD || 'PlacePrep-Dev-2026!';
  const passwordHash = await bcrypt.hash(seedPassword, 12);
  const seedUsers = new Map();

  async function upsertSeedUser(roleSlug, key, email, name, roleId) {
    const userResult = await client.query(
      `INSERT INTO users (email, password_hash, name, email_verified_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [email, passwordHash, name],
    );
    const userId = userResult.rows[0].id;
    seedUsers.set(key, userId);
    await client.query(
      'INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, roleId],
    );
    return userId;
  }

  // Every account role gets a small cast so each console can be opened and used
  // without first creating data by hand. Addresses stay stable (`role.N@`)
  // because the QA scripts and docs sign in with them.
  for (const role of roleDefinitions) {
    const count = role.slug === 'candidate' ? CANDIDATES_PER_INSTITUTION
      : role.slug === 'placement_team' ? PLACEMENT_USERS
        : role.slug === 'mentor' ? MENTORS
          : role.slug === 'recruiter' ? RECRUITERS
            : 2;
    for (let index = 1; index <= count; index += 1) {
      await upsertSeedUser(
        role.slug,
        `${role.slug}:${index}`,
        `${role.slug}.${index}@example.test`,
        `${role.name} ${index}`,
        roleIds.get(role.slug),
      );
    }
  }

  // A suspended account and an unapproved question give the admin console real
  // moderation work to show on first sign-in.
  await client.query('UPDATE users SET suspended_at = now() WHERE id = $1', [seedUsers.get('candidate:10')]);
  await client.query(
    "UPDATE questions SET approved_at = NULL WHERE id = (SELECT id FROM questions ORDER BY created_at DESC LIMIT 1)",
  );

  const skillIds = new Map();
  for (const [name, category] of skills) {
    const result = await client.query(
      'INSERT INTO skills (name, category) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category RETURNING id',
      [name, category],
    );
    skillIds.set(name, result.rows[0].id);
  }

  for (const [skill, title, url, provider] of learningResources) {
    await client.query(
      `INSERT INTO skill_resources (skill_id, title, url, provider, free, approved_at)
       VALUES ($1, $2, $3, $4, true, now()) ON CONFLICT (skill_id, url) DO NOTHING`,
      [skillIds.get(skill), title, url, provider],
    );
  }

  const roleCatalogIds = new Map();
  for (const role of catalogRoles) {
    const result = await client.query(
      `INSERT INTO role_catalog (slug, name, description, experience_level, assessment_types, interview_topics)
       VALUES ($1, $2, $3, 'entry', ARRAY['aptitude', 'technical_mcq', 'coding'], ARRAY['fundamentals', 'projects', 'problem_solving'])
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description RETURNING id`,
      [role.slug, role.name, role.description],
    );
    const roleId = result.rows[0].id;
    roleCatalogIds.set(role.slug, roleId);
    for (const [index, skill] of role.skills.entries()) {
      await client.query(
        `INSERT INTO role_skill_weights (role_id, skill_id, weight, must_have)
         VALUES ($1, $2, $3, $4) ON CONFLICT (role_id, skill_id) DO UPDATE SET weight = EXCLUDED.weight, must_have = EXCLUDED.must_have`,
        [roleId, skillIds.get(skill), 100 / role.skills.length, index < 3],
      );
    }
  }

  for (const [type, topic, subtopic, difficulty, prompt, options, answer, explanation] of [...questions, ...generatedQuestions]) {
    const existing = await client.query('SELECT id FROM questions WHERE prompt = $1 LIMIT 1', [prompt]);
    if (existing.rowCount) continue;
    await client.query(
      `INSERT INTO questions (question_type, topic, subtopic, difficulty, prompt, options, correct_answer, explanation, visibility, approved_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'global', now())`,
      [type, topic, subtopic, difficulty, prompt, JSON.stringify(options), JSON.stringify({ index: answer }), explanation],
    );
  }

  // ---------------------------------------------------------------------
  // Companies, recruiter memberships and the job board.
  // ---------------------------------------------------------------------

  const companies = [...new Set(jobSeedData.map((job) => job.company))];
  const companyIds = new Map();
  // Recruiters alternate between companies so both recruiter consoles have
  // jobs to manage. A company is only visible to recruiters who are members.
  for (const [index, company] of companies.entries()) {
    const companyResult = await client.query(
      `INSERT INTO company_profiles (name, website, verified_at)
       VALUES ($1, $2, now()) ON CONFLICT (name) DO UPDATE SET verified_at = COALESCE(company_profiles.verified_at, now())
       RETURNING id`,
      [company, `https://example.test/company-${index + 1}`],
    );
    const companyId = companyResult.rows[0].id;
    companyIds.set(company, companyId);
    const recruiterIndex = (index % RECRUITERS) + 1;
    await client.query(
      `INSERT INTO company_members (user_id, company_id, member_role)
       VALUES ($1, $2, 'admin') ON CONFLICT (user_id, company_id) DO UPDATE SET member_role = EXCLUDED.member_role`,
      [seedUsers.get(`recruiter:${recruiterIndex}`), companyId],
    );
  }

  const jobIds = new Map();
  for (const job of jobSeedData) {
    const companyId = companyIds.get(job.company);
    const createdBy = seedUsers.get('recruiter:1');
    const jobResult = await client.query(
      `INSERT INTO jobs (
        company_id, created_by, role_id, title, description, required_skills, minimum_cgpa,
        eligible_branches, graduation_years, location, package_min, package_max, deadline,
        rounds, status, experience_level
      ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, 'open', $15)
      ON CONFLICT (company_id, title) DO UPDATE SET
        role_id = EXCLUDED.role_id, description = EXCLUDED.description,
        required_skills = EXCLUDED.required_skills, minimum_cgpa = EXCLUDED.minimum_cgpa,
        location = EXCLUDED.location, package_min = EXCLUDED.package_min,
        package_max = EXCLUDED.package_max, deadline = EXCLUDED.deadline,
        rounds = EXCLUDED.rounds, status = 'open', experience_level = EXCLUDED.experience_level,
        updated_at = now()
      RETURNING id`,
      [
        companyId, createdBy, roleCatalogIds.get(job.roleSlug), job.title, job.description,
        JSON.stringify(job.skills), job.cgpa, [], [], job.location, job.packageMin, job.packageMax,
        new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
        JSON.stringify(job.rounds), job.expLevel,
      ],
    );
    jobIds.set(job.title, jobResult.rows[0].id);
  }

  const seededTest = await client.query(
    'SELECT id FROM assessments WHERE creator_id = $1 AND title = $2 LIMIT 1',
    [seedUsers.get('super_admin:1'), 'PlacePrep Core Skills Check'],
  );
  let coreAssessmentId = seededTest.rows[0]?.id;
  if (!coreAssessmentId) {
    const sampleQuestions = await client.query(
      'SELECT id FROM questions WHERE visibility = $1 ORDER BY created_at, id LIMIT 20',
      ['global'],
    );
    const assessment = await client.query(
      `INSERT INTO assessments (
        creator_id, title, description, duration_seconds, passing_score,
        attempt_limit, randomized, published, visibility
      ) VALUES ($1, 'PlacePrep Core Skills Check', 'A short local practice assessment across aptitude and computing fundamentals.', 1800, 60, 3, true, true, 'global')
      RETURNING id`,
      [seedUsers.get('super_admin:1')],
    );
    coreAssessmentId = assessment.rows[0].id;
    await client.query(
      `INSERT INTO assessment_sections (assessment_id, title, position, duration_seconds, passing_score, question_ids)
       VALUES ($1, 'Core skills', 0, 1800, 60, $2)`,
      [coreAssessmentId, sampleQuestions.rows.map((row) => row.id)],
    );
  }

  // ---------------------------------------------------------------------
  // Role workspace data: placement scope, mentor assignments, drives, settings.
  // ---------------------------------------------------------------------

  // Every placement team member administers the demo institution so the console is
  // populated on first sign-in.
  for (let index = 1; index <= PLACEMENT_USERS; index += 1) {
    await client.query(
      `INSERT INTO placement_institutions (user_id, institution_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [seedUsers.get(`placement_team:${index}`), institutionId],
    );
  }

  const candidateIds = [];
  for (let index = 1; index <= CANDIDATES_PER_INSTITUTION; index += 1) {
    const id = seedUsers.get(`candidate:${index}`);
    if (id) candidateIds.push(id);
  }

  // End the reference-data phase (roles, skills, catalog, jobs, scopes) before
  // the per-candidate history, which checkpoints after every candidate.
  await client.query('COMMIT');
  await client.query('BEGIN');

  // Each mentor gets a stable slice of the candidate pool so the review desk
  // has work and every mentee belongs to exactly one mentor.
  for (const [offset, candidateId] of candidateIds.entries()) {
    const mentorIndex = (offset % MENTORS) + 1;
    await client.query(
      `INSERT INTO mentor_assignments (mentor_id, candidate_id, assigned_by, focus, status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (mentor_id, candidate_id) DO UPDATE SET focus = EXCLUDED.focus, status = EXCLUDED.status`,
      [seedUsers.get(`mentor:${mentorIndex}`), candidateId, seedUsers.get('placement_team:1'),
        offset % 3 === 0 ? 'Interview confidence and structure' : 'Resume and role-fit readiness',
        offset % 9 === 8 ? 'archived' : 'active'],
    );
  }

  // ---------------------------------------------------------------------
  // Candidate practice history: profile, resume, analysis, assessments,
  // interviews, applications, roadmap, notifications and activity.
  // ---------------------------------------------------------------------

  const globalQuestions = (await client.query(
    `SELECT id, topic, marks::float8 AS marks, negative_marks::float8 AS negative_marks, correct_answer
     FROM questions WHERE visibility = 'global' ORDER BY created_at, id`,
  )).rows;

  // Role catalog + skill weights are identical for every candidate, so read them
  // once instead of once per candidate.
  const rolesForAnalysis = (await client.query(
    `SELECT rc.id, rc.name,
      COALESCE(json_agg(json_build_object('name', s.name, 'weight', rsk.weight, 'mustHave', rsk.must_have))
        FILTER (WHERE s.id IS NOT NULL), '[]') AS skills
     FROM role_catalog rc LEFT JOIN role_skill_weights rsk ON rsk.role_id = rc.id
     LEFT JOIN skills s ON s.id = rsk.skill_id
     WHERE rc.active = true GROUP BY rc.id ORDER BY rc.name`,
  )).rows.map((role) => ({
    id: role.id,
    name: role.name,
    skills: role.skills.map((skill) => ({ ...skill, weight: Number(skill.weight) })),
  }));

  for (const [offset, candidateId] of candidateIds.entries()) {
    const persona = personas[offset % personas.length];
    const personaIndex = offset % personas.length;
    const rowSeed = hashSeed(candidateId);
    const createdAt = dayOffset(-(120 - offset * 4));
    const isArchived = offset === candidateIds.length - 1;

    await client.query('UPDATE users SET created_at = $2 WHERE id = $1', [candidateId, createdAt]);
    await client.query(
      `INSERT INTO candidate_profiles (
        user_id, institution_id, batch_id, degree, branch, graduation_year, cgpa,
        phone, location, links, target_roles, preferred_job_type, recruiter_visibility
      ) VALUES ($1, $2, $3, $4, $5, 2026, $6, $7, $8, $9::jsonb, $10, 'full_time', true)
      ON CONFLICT (user_id) DO UPDATE SET
        institution_id = EXCLUDED.institution_id, batch_id = EXCLUDED.batch_id,
        degree = EXCLUDED.degree, branch = EXCLUDED.branch, cgpa = EXCLUDED.cgpa,
        location = EXCLUDED.location, links = EXCLUDED.links,
        target_roles = EXCLUDED.target_roles, recruiter_visibility = true,
        updated_at = now()`,
      [candidateId, institutionId, batchResult.rows[0].id, persona.degree, persona.branch, persona.cgpa,
        `+91 90000 ${String(10000 + offset).slice(-5)}`, persona.location,
        JSON.stringify({ github: `https://github.com/demo-candidate-${offset + 1}` }), persona.targetRoles],
    );

    // --- Resume + analysis ------------------------------------------------
    const parsedResume = parsedResumeFor(personaIndex);
    parsedResume.contact.email = `${`candidate.${offset + 1}`}@example.test`;
    const analysis = analyzeResume(parsedResume, rolesForAnalysis, { cgpa: persona.cgpa });

    const resumeResult = await client.query(
      `INSERT INTO resumes (candidate_id, title, is_primary, created_at)
       VALUES ($1, $2, true, $3)
       ON CONFLICT (candidate_id) WHERE is_primary DO UPDATE SET title = EXCLUDED.title
       RETURNING id`,
      [candidateId, `${persona.degree} ${persona.branch} resume`, createdAt],
    );
    const resumeId = resumeResult.rows[0].id;
    const versionResult = await client.query(
      `INSERT INTO resume_versions (
        resume_id, version_number, storage_key, original_filename, mime_type,
        file_size_bytes, sha256, parsed_data, parse_status, created_at
      ) VALUES ($1, 1, $2, $3, 'application/pdf', $4, $5, $6::jsonb, 'complete', $7)
      ON CONFLICT (resume_id, version_number) DO UPDATE SET parsed_data = EXCLUDED.parsed_data
      RETURNING id`,
      [resumeId, `seed-${candidateId}.pdf`, `candidate-${offset + 1}-resume.pdf`, 24_000 + offset * 137,
        `seed-sha-${candidateId}`, JSON.stringify(parsedResume), createdAt],
    );
    const versionId = versionResult.rows[0].id;
    const analysisResult = await client.query(
      `INSERT INTO resume_analyses (
        resume_version_id, target_role, overall_score, sub_scores, verdict,
        critical_issue, analysis_version, limited_analysis, created_at
      )
      SELECT $1, $2, $3, $4::jsonb, $5, $6, $7, false, $8
      WHERE NOT EXISTS (
        SELECT 1 FROM resume_analyses WHERE resume_version_id = $1 AND analysis_version = $7
      ) RETURNING id`,
      [versionId, rolesForAnalysis[0]?.name ?? null, analysis.score, JSON.stringify(analysis.subScores),
        analysis.verdict, analysis.criticalIssue, analysis.modelVersion, dayOffset(-(100 - offset * 4))],
    );
    if (analysisResult.rowCount) {
      const analysisId = analysisResult.rows[0].id;
      for (const issue of analysis.issues) {
        await client.query(
          `INSERT INTO resume_issues (
            analysis_id, severity, category, issue, why_it_matters, location,
            suggested_fix, before_text, after_text, evidence
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
          [analysisId, issue.severity, issue.category, issue.issue, issue.whyItMatters, issue.location,
            issue.suggestedFix, issue.beforeText, issue.afterText, JSON.stringify(issue.evidence)],
        );
      }
    }

    // Role-fit results drive the candidate dashboard's top role match and the
    // probability engine's roleFit component.
    await client.query(
      `DELETE FROM role_fit_results WHERE candidate_id = $1 AND resume_version_id = $2`,
      [candidateId, versionId],
    );
    for (const fit of analysis.roleMatches) {
      await client.query(
        `INSERT INTO role_fit_results (candidate_id, resume_version_id, role_id, fit_score, matched_skills, missing_skills, explanation, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)`,
        [candidateId, versionId, fit.roleId, fit.score, JSON.stringify(fit.matchedSkills),
          JSON.stringify(fit.missingSkills), fit.explanation, dayOffset(-(99 - offset * 4))],
      );
    }

    // --- Assessment history ----------------------------------------------
    const attemptQuestionCount = Math.min(globalQuestions.length, 12);
    const attemptQuestions = globalQuestions.slice(0, attemptQuestionCount);
    const attemptsToSeed = offset === candidateIds.length - 1 ? 0 : offset % 4 === 3 ? 1 : 2;
    const weakTopic = persona.targetRoles.some((role) => /data/i.test(role)) ? 'Quantitative Aptitude' : 'Databases';
    for (let attempt = 0; attempt < attemptsToSeed; attempt += 1) {
      // A stable identity per candidate+slot: `today - N days` at a fixed hour.
      // Keying on a fresh `now` timestamp made every re-seed insert a new copy
      // of each attempt, so practice history grew on every run.
      const startedAt = stableDay(60 - offset * 3 - attempt * 10, 8 + attempt);
      // dayOffset keeps sub-millisecond digits; Postgres keeps microseconds, so
      // send the already-rounded value or the ON CONFLICT key never matches.
      const startedAtKey = new Date(startedAt).toISOString();
      const answers = buildAssessmentAnswers({
        questions: attemptQuestions,
        seed: rowSeed + attempt,
        correctShare: attempt === 0 ? 0.82 : 0.62,
        weakTopic,
        weakShare: attempt === 0 ? 0.5 : 0.25,
      });
      const scored = scoreAssessment(
        attemptQuestions.map((question) => ({
          id: question.id, topic: question.topic, marks: question.marks,
          negativeMarks: question.negative_marks, correctAnswer: question.correct_answer,
        })),
        new Map(attemptQuestions.map((question, index) => [question.id, answers[index]]).filter(([, answer]) => answer !== null)),
      );
      const attemptResult = await client.query(
        `INSERT INTO assessment_attempts (
          assessment_id, candidate_id, started_at, deadline_at, submitted_at, total_score, status
        ) VALUES ($1, $2, $3, $4, $5, $6, 'submitted')
        ON CONFLICT (assessment_id, candidate_id, started_at) DO UPDATE SET
          deadline_at = EXCLUDED.deadline_at, submitted_at = EXCLUDED.submitted_at,
          total_score = EXCLUDED.total_score, status = EXCLUDED.status
        RETURNING id`,
        [coreAssessmentId, candidateId, startedAtKey, dayOffset(-(59 - offset * 3 - attempt * 10)),
          dayOffset(-(59 - offset * 3 - attempt * 10)), scored.percentage],
      );
      const attemptId = attemptResult.rows[0].id;
      for (const [index, question] of attemptQuestions.entries()) {
        await client.query(
          'INSERT INTO attempt_question_order (attempt_id, question_id, position) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [attemptId, question.id, index],
        );
        await client.query(
          `INSERT INTO attempt_answers (attempt_id, question_id, answer, is_correct, score, time_spent_seconds)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6)
           ON CONFLICT (attempt_id, question_id) DO UPDATE SET is_correct = EXCLUDED.is_correct, score = EXCLUDED.score`,
          [attemptId, question.id, JSON.stringify(answers[index]), scored.answers[index].isCorrect,
            scored.answers[index].score, 25 + ((rowSeed + index) % 60)],
        );
      }
      await client.query(
        `INSERT INTO assessment_assignments (assessment_id, candidate_id, assigned_by, due_at, created_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (assessment_id, candidate_id) DO UPDATE SET due_at = EXCLUDED.due_at`,
        [coreAssessmentId, candidateId, seedUsers.get('placement_team:1'),
          dayOffset(-(40 - offset * 3)), startedAt],
      );
    }

    // --- Interview history -----------------------------------------------
    const interviewTypes = ['technical', 'hr_behavioral', 'full_simulation'];
    const interviewType = interviewTypes[offset % interviewTypes.length];
    const interviewRoleId = roleCatalogIds.get(persona.slug) ?? roleCatalogIds.get('software-engineer');
    const interviewStrong = offset % 5 !== 4;
    const sessionResult = await client.query(
      `INSERT INTO interview_sessions (candidate_id, role_id, interview_type, mode, difficulty, status, started_at, finished_at)
       SELECT $1, $2, $3, 'text', $4, 'completed', $5, $6
       WHERE NOT EXISTS (
         SELECT 1 FROM interview_sessions WHERE candidate_id = $1 AND interview_type = $3
       ) RETURNING id`,
      [candidateId, interviewRoleId, interviewType, interviewStrong ? 'medium' : 'hard',
        dayOffset(-(50 - offset * 2)), dayOffset(-(50 - offset * 2))],
    );
    const sessionId = sessionResult.rows[0]?.id;
    if (sessionId) {
      const answers = buildInterviewAnswers(interviewType);
      const prompts = [
        { question: `Tell me about a project relevant to ${persona.targetRoles[0]}.`, outline: 'Explain the problem, your contribution, the decisions you made, and a verified outcome.' },
        { question: 'Describe a time you received difficult feedback and what you changed.', outline: 'Use context, the feedback, the specific change, and the result.' },
        { question: 'Explain a core concept from your target role and a tradeoff you have seen.', outline: 'State the concept, apply it, compare an alternative, and name a limitation.' },
      ];
      const promptRows = [];
      for (const [position, prompt] of prompts.entries()) {
        const inserted = await client.query(
          'INSERT INTO interview_questions (session_id, question, ideal_answer_outline, position) VALUES ($1, $2, $3, $4) RETURNING id',
          [sessionId, prompt.question, prompt.outline, position],
        );
        promptRows.push({ id: inserted.rows[0].id, question: prompt.question, idealAnswerOutline: prompt.outline });
        await client.query(
          'INSERT INTO interview_answers (question_id, answer_text) VALUES ($1, $2)',
          [inserted.rows[0].id, interviewAnswerFor(answers, position, interviewStrong)],
        );
      }
      const evaluation = evaluateTextInterview(
        promptRows,
        promptRows.map((prompt, index) => ({ questionId: prompt.id, answerText: interviewAnswerFor(answers, index, interviewStrong) })),
      );
      await client.query(
        `INSERT INTO interview_evaluations (
          session_id, evaluation_type, overall_score, rubric, strengths, improvements, shortlist_recommendation
        ) VALUES ($1, 'rule_based', $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)
        ON CONFLICT (session_id, evaluation_type) DO UPDATE SET overall_score = EXCLUDED.overall_score`,
        [sessionId, evaluation.overallScore, JSON.stringify({ modelVersion: evaluation.modelVersion, questions: evaluation.questions }),
          JSON.stringify(evaluation.strengths), JSON.stringify(evaluation.improvements), evaluation.shortlistRecommendation],
      );
    }

    // --- Applications, decisions and outcomes ----------------------------
    const appliedJobTitle = offset % 3 === 0 ? 'Graduate Software Engineer' : offset % 3 === 1 ? 'Junior Data Analyst' : 'Frontend Developer Trainee';
    const appliedJobId = jobIds.get(appliedJobTitle);
    if (appliedJobId && !isArchived) {
      const applicationResult = await client.query(
        `INSERT INTO applications (job_id, candidate_id, resume_version_id, status, applied_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (job_id, candidate_id) DO UPDATE SET status = EXCLUDED.status
         RETURNING id`,
        [appliedJobId, candidateId, versionId, offset % 4 === 0 ? 'shortlisted' : offset % 4 === 1 ? 'rejected' : 'applied',
          dayOffset(-(30 - offset))],
      );
      if (offset % 4 === 0) {
        await client.query(
          `INSERT INTO shortlist_decisions (application_id, decided_by, decision, match_score, explanation, reason)
           SELECT $1, $2, 'shortlist', $3, $4::jsonb, 'Strong project evidence and clear outcomes.'
           WHERE NOT EXISTS (SELECT 1 FROM shortlist_decisions WHERE application_id = $1)`,
          [applicationResult.rows[0].id, seedUsers.get('recruiter:1'), 78 + offset,
            JSON.stringify({ matchedSkills: persona.skills.languages }),
          ],
        );
      }
      const outcome = offset % 4 === 0 ? 'oa_cleared' : offset % 4 === 1 ? 'rejected' : 'applied';
      await client.query(
        `INSERT INTO outcome_records (candidate_id, job_id, outcome, recorded_by, recorded_at)
         SELECT $1, $2, $3, $4, $5
         WHERE NOT EXISTS (
           SELECT 1 FROM outcome_records WHERE candidate_id = $1 AND job_id = $2 AND outcome = $3
         )`,
        [candidateId, appliedJobId, outcome, seedUsers.get('placement_team:1'), dayOffset(-(20 - offset))],
      );
    }

    // --- Roadmap ---------------------------------------------------------
    const roadmapRoleId = roleCatalogIds.get(persona.slug) ?? roleCatalogIds.get('software-engineer');
    const planResult = await client.query(
      `INSERT INTO skill_gap_plans (candidate_id, role_id, created_at)
       SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM skill_gap_plans WHERE candidate_id = $1 AND role_id = $2)
       RETURNING id`,
      [candidateId, roadmapRoleId, dayOffset(-(90 - offset * 3))],
    );
    let planId = planResult.rows[0]?.id;
    if (!planId) {
      planId = (await client.query(
        'SELECT id FROM skill_gap_plans WHERE candidate_id = $1 AND role_id = $2 LIMIT 1',
        [candidateId, roadmapRoleId],
      )).rows[0].id;
    }
    const roadmapTasks = [
      ['Close the top skill gap', 'Practice the must-have skill from your latest analysis with a small, verifiable exercise.', 1],
      ['Ship one project improvement', 'Add one honest, measurable improvement to an existing project and document it.', 2],
      ['Complete a mock interview', 'Run a text interview and revise the answer that scored lowest.', 3],
      ['Refine the resume summary', 'Rewrite the summary around your strongest, evidence-backed skills.', 4],
    ];
    for (const [index, [title, description, week]] of roadmapTasks.entries()) {
      const completed = offset % 5 !== 0 && index < 2;
      await client.query(
        `INSERT INTO roadmap_tasks (plan_id, title, description, week_number, estimated_hours, completed_at, due_at, assigned_by)
         SELECT $1, $2, $3, $4, 4, $5, $6, $7
         WHERE NOT EXISTS (SELECT 1 FROM roadmap_tasks WHERE plan_id = $1 AND title = $2)`,
        [planId, title, description, week, completed ? dayOffset(-(10 + index)) : null,
          dayOffset(3 + index * 7), seedUsers.get(`mentor:${(offset % MENTORS) + 1}`)],
      );
    }

    // --- Mentor reviews (only for assigned mentees) ----------------------
    const mentorId = seedUsers.get(`mentor:${(offset % MENTORS) + 1}`);
    if (!isArchived) {
      const decisions = ['approved', 'needs_work', 'flagged'];
      for (const [index, decision] of decisions.entries()) {
        if (index === 0 && offset % 2 === 1) continue; // some mentees still need a first review
        await client.query(
          `INSERT INTO resume_reviews (mentor_id, candidate_id, resume_id, decision, summary, comments, created_at)
           SELECT $1, $2, $3, $4, $5, $6::jsonb, $7
           WHERE NOT EXISTS (
             SELECT 1 FROM resume_reviews WHERE mentor_id = $1 AND candidate_id = $2 AND decision = $4
           )`,
          [mentorId, candidateId, resumeId, decision,
            decision === 'approved' ? 'Clear structure and measurable project outcomes.' : 'Needs sharper evidence and fewer generic claims.',
            JSON.stringify([{ section: 'projects', note: decision === 'approved' ? 'Keep the quantified results.' : 'Add a verified metric or a concrete outcome.' }]),
            dayOffset(-(15 - index * 2))],
        );
      }
    }

    // --- Notifications, streak, points, activity, consent ----------------
    // Bodies match what the placement/mentor routes actually insert, so the
    // (user, type, title, body) dedupe index treats a real event and its seed
    // twin as the same notification instead of showing a duplicate.
    for (const [type, title, body] of [
      ['resume_review', 'Your mentor reviewed your resume', 'Review result: approved.'],
      ['assessment_assigned', 'New practice assessment assigned', 'Your placement cell assigned a practice assessment.'],
      ['streak_milestone', '3-Day Streak', 'You practiced three days in a row.'],
    ]) {
      await client.query(
        `INSERT INTO notifications (user_id, notification_type, title, body, payload, created_at)
         VALUES ($1, $2, $3, $4, '{}'::jsonb, $5)
         ON CONFLICT (user_id, notification_type, title, body) DO NOTHING`,
        [candidateId, type, title, body, dayOffset(-(5 + offset % 3))],
      );
    }
    const currentStreak = 2 + (offset % 6);
    await client.query(
      `INSERT INTO practice_streaks (user_id, current_streak, longest_streak, total_practice_days, last_practice_date)
       VALUES ($1, $2, $3, $4, CURRENT_DATE)
       ON CONFLICT (user_id) DO UPDATE SET
         current_streak = EXCLUDED.current_streak, longest_streak = EXCLUDED.longest_streak,
         total_practice_days = EXCLUDED.total_practice_days, last_practice_date = EXCLUDED.last_practice_date`,
      [candidateId, currentStreak, currentStreak + 2, currentStreak * 4],
    );
    for (let day = 0; day < currentStreak; day += 1) {
      await client.query(
        `INSERT INTO practice_activity_log (user_id, activity_type, practice_date)
         SELECT $1, 'mock_test', CURRENT_DATE - $2::int
         WHERE NOT EXISTS (
           SELECT 1 FROM practice_activity_log
           WHERE user_id = $1 AND activity_type = 'mock_test'
             AND practice_date = CURRENT_DATE - $2::int AND activity_id IS NULL
         )`,
        [candidateId, day],
      );
    }
    await client.query(
      `INSERT INTO user_points (user_id, total_points) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET total_points = EXCLUDED.total_points`,
      [candidateId, 40 + currentStreak * 15],
    );
    const achievement = await client.query("SELECT id FROM achievements WHERE slug = 'streak_3'");
    if (achievement.rowCount && currentStreak >= 3) {
      await client.query(
        'INSERT INTO user_achievements (user_id, achievement_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [candidateId, achievement.rows[0].id],
      );
    }
    await client.query(
      `INSERT INTO user_access_events (user_id, event_type, occurred_at) VALUES ($1, 'login', $2)
       ON CONFLICT DO NOTHING`,
      [candidateId, dayOffset(-(offset % 7))],
    );
    for (const [type, granted] of [['ai_analysis', true], ['recruiter_sharing', true], ['audio_recording', false]]) {
      await client.query(
        `INSERT INTO consent_records (user_id, consent_type, granted, policy_version)
         SELECT $1, $2, $3, '2026-01' WHERE NOT EXISTS (
           SELECT 1 FROM consent_records WHERE user_id = $1 AND consent_type = $2 AND policy_version = '2026-01'
         )`,
        [candidateId, type, granted],
      );
    }

    // Checkpoint after each candidate. A single 15-minute transaction to a hosted
    // database gets terminated mid-run; committing per candidate bounds the
    // transaction size. Every write above is an upsert or a guarded insert, so a
    // re-run resumes instead of duplicating.
    await client.query('COMMIT');
    await client.query('BEGIN');
  }

  // Access events for every role, so the admin activity metrics are non-zero.
  for (const [key, userId] of seedUsers.entries()) {
    if (key.startsWith('candidate:')) continue;
    await client.query(
      `INSERT INTO user_access_events (user_id, event_type, occurred_at)
       SELECT $1, 'login', $2 WHERE NOT EXISTS (
         SELECT 1 FROM user_access_events WHERE user_id = $1 AND occurred_at = $2
       )`,
      [userId, dayOffset(-(hashSeed(key) % 5))],
    );
  }

  // A live drive per company, so the placement console shows several drives.
  const driveCandidates = await client.query(
    `SELECT DISTINCT ON (j.company_id) j.id AS job_id, j.title, cp.name AS company
     FROM jobs j JOIN company_profiles cp ON cp.id = j.company_id
     ORDER BY j.company_id, j.created_at, j.id`,
  );
  for (const [index, job] of driveCandidates.rows.entries()) {
    await client.query(
      `INSERT INTO placement_drives (
        institution_id, job_id, created_by, title, status, minimum_cgpa,
        eligible_branches, graduation_years, opens_at, closes_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (institution_id, job_id) DO UPDATE SET status = EXCLUDED.status, title = EXCLUDED.title`,
      [institutionId, job.job_id, seedUsers.get('placement_team:1'), `${job.company} campus drive`,
        index === 0 ? 'open' : index === 1 ? 'draft' : 'open',
        index === 0 ? 6.5 : null, index === 0 ? ['Computer Science', 'Information Technology'] : [],
        [2026], dayOffset(-(index * 3)), dayOffset(30 - index * 2)],
    );
  }

  // Default scoring weights, so the admin console opens with a valid model.
  await client.query(
    `INSERT INTO platform_settings (key, value, description)
     VALUES ('scoring_weights', $1::jsonb, 'Placement probability component weights (must total 100).')
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ resume: 25, roleFit: 20, assessments: 25, interviews: 20, profile: 10 })],
  );
  await client.query(
    `INSERT INTO platform_settings (key, value, description)
     VALUES ('resume_thresholds', $1::jsonb, 'Resume readiness buckets used by placement dashboards.')
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ ready: 80, almost: 65, needsWork: 45 })],
  );

  // Audit trail entries, so the admin audit log is populated on first load.
  const auditRows = [
    ['settings.updated', 'platform_settings', { keys: ['scoring_weights'] }],
    ['role_catalog.created', 'role_catalog', { slug: 'software-engineer' }],
    ['institution.verified', 'institution', {}],
    ['company.verified', 'company_profile', {}],
    ['question.approved', 'question', {}],
    ['user.role_changed', 'user', { role: 'mentor' }],
  ];
  for (const [action, resourceType, details] of auditRows) {
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, details)
       SELECT $1, $2, $3, $4::jsonb WHERE NOT EXISTS (
         SELECT 1 FROM audit_logs WHERE action = $2 AND actor_id = $1
       )`,
      [seedUsers.get('super_admin:1'), action, resourceType, JSON.stringify(details)],
    );
  }

  await client.query('COMMIT');
  const totals = await client.query(
    `SELECT
       (SELECT count(*) FROM users)::int AS users,
       (SELECT count(*) FROM candidate_profiles WHERE institution_id IS NOT NULL)::int AS students,
       (SELECT count(*) FROM jobs WHERE status = 'open')::int AS open_jobs,
       (SELECT count(*) FROM resume_analyses)::int AS analyses,
       (SELECT count(*) FROM assessment_attempts)::int AS attempts,
       (SELECT count(*) FROM interview_sessions)::int AS interviews,
       (SELECT count(*) FROM placement_drives)::int AS drives`,
  );
  console.info('Seed complete:', totals.rows[0]);
  console.info(`Demo accounts: <role>.<n>@example.test for candidate/recruiter/placement_team/mentor/super_admin.`);
  console.info('Set SEED_USER_PASSWORD to choose a local development account password.');
}

try {
  await seed();
} catch (error) {
  if (client) await client.query('ROLLBACK').catch(() => {});
  console.error('Database seed failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (client) {
    await unlockSeedWorkspace(client);
    await client.end().catch(() => {});
  }
}

// Release is a no-op on a dead connection, but never let it mask a real failure.
process.on('SIGINT', () => { if (client) client.end().catch(() => {}).finally(() => process.exit(130)); });