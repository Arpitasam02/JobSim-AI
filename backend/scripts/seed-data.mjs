// Realistic, deterministic resume content for the seeded demo candidates.
//
// Each profile describes one candidate persona. `parsedResumeFor` returns the
// structured shape the AI service (`POST /resume/parse`) produces and the
// analyzer consumes, so seeded resumes behave exactly like uploaded ones. The
// skills and projects are also used to build assessment answers and interview
// responses, so every record for a candidate tells the same story.

export const personas = [
  {
    slug: 'software-engineer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 8.4,
    location: 'Bangalore, India',
    targetRoles: ['Software Engineer'],
    summary: 'Final-year computer science student focused on backend services and reliable APIs.',
    skills: {
      languages: ['Python', 'JavaScript', 'SQL'],
      frameworks: ['Node.js', 'React'],
      tools: ['Git', 'Docker', 'Linux'],
      databases: ['PostgreSQL', 'Redis'],
      softSkills: ['Communication', 'Collaboration'],
    },
    projects: [
      'Built a campus library API with Node.js and PostgreSQL that served 1,200 records and reduced search time to 80 ms.',
      'Designed a Python scraping pipeline that collected 3,000 job listings and deduplicated them with 98% accuracy.',
    ],
    experience: ['Backend intern at a small fintech for two months, delivering 4 REST endpoints with tests and a Git workflow.'],
    certifications: ['AWS Cloud Practitioner'],
    achievements: ['Runner-up in the college coding contest'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 8.4/10.',
  },
  {
    slug: 'frontend-developer',
    degree: 'BCA',
    branch: 'Computer Applications',
    cgpa: 7.9,
    location: 'Pune, India',
    targetRoles: ['Frontend Developer'],
    summary: 'Frontend developer who builds accessible, responsive interfaces in React.',
    skills: {
      languages: ['JavaScript', 'TypeScript'],
      frameworks: ['React'],
      tools: ['Git', 'Figma'],
      databases: ['SQLite'],
      softSkills: ['Communication', 'Problem solving'],
    },
    projects: [
      'Built a React dashboard with reusable components and keyboard navigation that cut page load time by 40%.',
      'Improved the accessibility of a student portal to a Lighthouse score of 96 by fixing labels and contrast.',
    ],
    experience: ['Freelance web developer for two student clubs, delivering 3 responsive sites in 6 weeks.'],
    certifications: ['Meta Front-End Developer'],
    achievements: ['Won the campus UI hackathon'],
    education: 'BCA Computer Applications, PlacePrep Demo University, 2026. CGPA 7.9/10.',
  },
  {
    slug: 'data-analyst',
    degree: 'B.Sc',
    branch: 'Statistics',
    cgpa: 8.1,
    location: 'Hyderabad, India',
    targetRoles: ['Data Analyst'],
    summary: 'Statistics graduate who turns messy data into clear, decision-ready analysis.',
    skills: {
      languages: ['Python', 'SQL'],
      frameworks: [],
      tools: ['Excel', 'Power BI', 'Tableau'],
      databases: ['PostgreSQL'],
      softSkills: ['Communication'],
    },
    projects: [
      'Analyzed 12 months of sales data in SQL and Power BI, surfacing 5 trends that increased repeat orders by 12%.',
      'Built a Python report that automated 6 hours of weekly manual data cleaning.',
    ],
    experience: ['Analytics intern for 3 months, maintaining 20 weekly reports for an operations team.'],
    certifications: ['Google Data Analytics'],
    achievements: ['Best data story award in a college case competition'],
    education: 'B.Sc Statistics, PlacePrep Demo University, 2026. CGPA 8.1/10.',
  },
  {
    slug: 'data-scientist',
    degree: 'B.Tech',
    branch: 'Artificial Intelligence',
    cgpa: 8.7,
    location: 'Bangalore, India',
    targetRoles: ['Data Scientist'],
    summary: 'Machine learning student focused on careful evaluation and explainable models.',
    skills: {
      languages: ['Python', 'SQL'],
      frameworks: [],
      tools: ['Git', 'Jupyter'],
      databases: ['PostgreSQL'],
      softSkills: ['Problem solving', 'Collaboration'],
    },
    projects: [
      'Trained a churn classifier in Python with scikit-learn that reached 0.86 F1 and documented its limitations.',
      'Wrote a reproducible SQL and pandas pipeline to clean 50,000 rows and publish weekly model metrics.',
    ],
    experience: ['Machine learning research assistant for one semester, reproducing 2 published experiments.'],
    certifications: ['DeepLearning.AI Machine Learning Specialization'],
    achievements: ['Published a college paper on fair feature selection'],
    education: 'B.Tech Artificial Intelligence, PlacePrep Demo University, 2026. CGPA 8.7/10.',
  },
  {
    slug: 'devops-engineer',
    degree: 'B.Tech',
    branch: 'Information Technology',
    cgpa: 7.6,
    location: 'Chennai, India',
    targetRoles: ['DevOps Engineer'],
    summary: 'IT student who automates delivery pipelines and loves reliable infrastructure.',
    skills: {
      languages: ['Python', 'Bash'],
      frameworks: [],
      tools: ['Docker', 'Git', 'Linux', 'Kubernetes'],
      databases: ['PostgreSQL'],
      softSkills: ['Communication', 'Teamwork'],
    },
    projects: [
      'Containerized a 3-service app with Docker Compose and added a CI pipeline that ran 40 tests on every push.',
      'Automated server setup on Linux with shell scripts, cutting manual setup time from 2 hours to 15 minutes.',
    ],
    experience: ['IT support intern for 2 months, scripting routine maintenance tasks for 30 workstations.'],
    certifications: ['Linux Foundation Kubernetes Fundamentals'],
    achievements: ['Volunteered as infrastructure lead for a college tech fest'],
    education: 'B.Tech Information Technology, PlacePrep Demo University, 2026. CGPA 7.6/10.',
  },
  {
    slug: 'cybersecurity-analyst',
    degree: 'B.Tech',
    branch: 'Cyber Security',
    cgpa: 8.0,
    location: 'Mumbai, India',
    targetRoles: ['Cybersecurity Analyst'],
    summary: 'Security student with hands-on practice in threat detection and network defense.',
    skills: {
      languages: ['Python', 'Bash'],
      frameworks: [],
      tools: ['Linux', 'Wireshark', 'Burp Suite'],
      databases: ['SQLite'],
      softSkills: ['Communication', 'Problem solving'],
    },
    projects: [
      'Built a Python log analyzer that flagged 15 suspicious login patterns with fewer than 3% false positives.',
      'Completed a lab exercise that captured and explained 20 network attack signatures in Wireshark.',
    ],
    experience: ['Security operations shadowing for 6 weeks, reviewing 100+ alerts under supervision.'],
    certifications: ['CompTIA Security+'],
    achievements: ['Top 5 in a college capture-the-flag event'],
    education: 'B.Tech Cyber Security, PlacePrep Demo University, 2026. CGPA 8.0/10.',
  },
  {
    slug: 'qa-engineer',
    degree: 'B.Sc',
    branch: 'Information Systems',
    cgpa: 7.2,
    location: 'Noida, India',
    targetRoles: ['QA Engineer'],
    summary: 'Quality-focused graduate who writes clear test plans and automation scripts.',
    skills: {
      languages: ['JavaScript', 'Python'],
      frameworks: ['Playwright'],
      tools: ['Jest', 'Git'],
      databases: ['SQLite'],
      softSkills: ['Attention to detail', 'Communication'],
    },
    projects: [
      'Wrote 60 automated end-to-end tests in Playwright that caught 8 regressions before release.',
      'Reduced a manual checklist from 2 hours to a 10-minute automated suite with clear failure messages.',
    ],
    experience: ['QA intern for 2 months, testing 3 features per sprint and filing 25 reproducible defects.'],
    certifications: ['ISTQB Foundation Level'],
    achievements: ['Recognized for the most thorough bug report in a college workshop'],
    education: 'B.Sc Information Systems, PlacePrep Demo University, 2026. CGPA 7.2/10.',
  },
  {
    slug: 'backend-developer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 7.4,
    location: 'Hyderabad, India',
    targetRoles: ['Backend Developer'],
    summary: 'Backend developer building data-backed services with a strong SQL foundation.',
    skills: {
      languages: ['Java', 'SQL'],
      frameworks: ['Spring'],
      tools: ['Git', 'Docker'],
      databases: ['PostgreSQL', 'MySQL'],
      softSkills: ['Collaboration'],
    },
    projects: [
      'Built a Spring Boot inventory service with 12 endpoints and a test suite that covered 80% of the code.',
      'Optimized 5 SQL queries on a 100,000-row dataset, reducing report time from 4 seconds to 400 ms.',
    ],
    experience: ['Software intern for 2 months, fixing 15 defects in a booking service.'],
    certifications: [],
    achievements: ['Finalist in a college database design contest'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 7.4/10.',
  },
  {
    slug: 'software-engineer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 9.1,
    location: 'Bangalore, India',
    targetRoles: ['Software Engineer', 'Backend Developer'],
    summary: 'High-performing student with strong data structures and algorithm practice.',
    skills: {
      languages: ['C++', 'Python', 'JavaScript'],
      frameworks: ['Node.js'],
      tools: ['Git', 'Linux'],
      databases: ['PostgreSQL'],
      softSkills: ['Problem solving', 'Mentoring'],
    },
    projects: [
      'Implemented 150 data structures and algorithms problems and documented each solution approach.',
      'Built a Python grader that checked 1,000 student submissions in under 60 seconds.',
    ],
    experience: ['Teaching assistant for a data structures course for one semester, mentoring 40 students.'],
    certifications: ['Algorithms Stanford Online'],
    achievements: ['Ranked in the top 3 in the department for two semesters'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 9.1/10.',
  },
  {
    slug: 'backend-developer',
    degree: 'MCA',
    branch: 'Computer Applications',
    cgpa: 8.3,
    location: 'Pune, India',
    targetRoles: ['Backend Developer', 'Software Engineer'],
    summary: 'MCA student with internship experience building REST services and SQL reports.',
    skills: {
      languages: ['Python', 'SQL', 'Java'],
      frameworks: ['FastAPI', 'Django'],
      tools: ['Docker', 'Git'],
      databases: ['PostgreSQL', 'Redis'],
      softSkills: ['Communication', 'Teamwork'],
    },
    projects: [
      'Built a REST API with FastAPI and Redis caching that handled 500 requests per second in load tests.',
      'Wrote a Django dashboard that gave 8 teams self-serve access to their own metrics.',
    ],
    experience: ['Backend intern for 3 months, shipping 6 endpoints and writing their integration tests.'],
    certifications: ['Python Institute PCEP'],
    achievements: ['Best project award in a college software exhibition'],
    education: 'MCA Computer Applications, PlacePrep Demo University, 2026. CGPA 8.3/10.',
  },
  {
    slug: 'data-analyst',
    degree: 'B.Com',
    branch: 'Business Analytics',
    cgpa: 7.7,
    location: 'Delhi, India',
    targetRoles: ['Data Analyst'],
    summary: 'Business analytics graduate who connects data to commercial decisions.',
    skills: {
      languages: ['SQL', 'Python'],
      frameworks: [],
      tools: ['Excel', 'Power BI'],
      databases: ['MySQL'],
      softSkills: ['Communication', 'Presentation'],
    },
    projects: [
      'Built a marketing attribution dashboard in Power BI that explained a 9% lift in campaign ROI.',
      'Cleaned and joined 4 messy spreadsheets with SQL into one 10,000-row analysis table.',
    ],
    experience: ['Business analyst intern for 2 months, preparing 3 investor-facing summaries.'],
    certifications: ['Microsoft Power BI Data Analyst'],
    achievements: ['Winner of a college business case competition'],
    education: 'B.Com Business Analytics, PlacePrep Demo University, 2026. CGPA 7.7/10.',
  },
  {
    slug: 'frontend-developer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 6.8,
    location: 'Kolkata, India',
    targetRoles: ['Frontend Developer'],
    summary: 'Frontend-focused student learning modern JavaScript and component design.',
    skills: {
      languages: ['JavaScript'],
      frameworks: ['React'],
      tools: ['Git'],
      databases: [],
      softSkills: ['Communication'],
    },
    projects: [
      'Built a React expenses tracker with 5 screens and local persistence for 200 test users.',
      'Improved the mobile layout of a college club site and raised its usability score by 15 points.',
    ],
    experience: ['Open-source contributor with 4 merged documentation pull requests.'],
    certifications: [],
    achievements: [],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 6.8/10.',
  },
  {
    slug: 'software-engineer',
    degree: 'B.Tech',
    branch: 'Electronics',
    cgpa: 7.1,
    location: 'Jaipur, India',
    targetRoles: ['Software Engineer'],
    summary: 'Electronics graduate transitioning into software with strong fundamentals practice.',
    skills: {
      languages: ['C', 'Python'],
      frameworks: [],
      tools: ['Git', 'Linux'],
      databases: ['SQLite'],
      softSkills: ['Problem solving'],
    },
    projects: [
      'Wrote an embedded temperature logger in C that sampled 5 sensors every 10 seconds.',
      'Built a Python CLI that converted 2,000 sensor readings into a simple CSV report.',
    ],
    experience: ['Hardware testing intern for 2 months, documenting 30 test cases.'],
    certifications: [],
    achievements: ['Presented a paper at a college technical symposium'],
    education: 'B.Tech Electronics, PlacePrep Demo University, 2026. CGPA 7.1/10.',
  },
  {
    slug: 'data-analyst',
    degree: 'B.Tech',
    branch: 'Information Technology',
    cgpa: 8.5,
    location: 'Ahmedabad, India',
    targetRoles: ['Data Analyst', 'Product Analyst'],
    summary: 'IT student who enjoys exploratory analysis and clear data storytelling.',
    skills: {
      languages: ['Python', 'SQL'],
      frameworks: [],
      tools: ['Excel', 'Tableau', 'Git'],
      databases: ['PostgreSQL'],
      softSkills: ['Communication', 'Curiosity'],
    },
    projects: [
      'Explored 3 open datasets and published 4 charts that explained trends to a non-technical panel.',
      'Automated a weekly Excel report with Python, saving 3 hours every week.',
    ],
    experience: ['Data intern for 2 months, building 10 SQL views for a reporting team.'],
    certifications: ['Tableau Desktop Specialist'],
    achievements: ['Runner-up in a data visualization contest'],
    education: 'B.Tech Information Technology, PlacePrep Demo University, 2026. CGPA 8.5/10.',
  },
  {
    slug: 'devops-engineer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 6.5,
    location: 'Coimbatore, India',
    targetRoles: ['DevOps Engineer', 'Backend Developer'],
    summary: 'Student building foundational Linux and cloud automation skills.',
    skills: {
      languages: ['Bash', 'Python'],
      frameworks: [],
      tools: ['Docker', 'Linux', 'Git'],
      databases: ['MySQL'],
      softSkills: ['Teamwork'],
    },
    projects: [
      'Deployed a small web app with Docker and documented a 10-step reproducible setup guide.',
      'Wrote Bash scripts that backed up 20 folders nightly with clear logs.',
    ],
    experience: ['IT support volunteer for a college lab, resolving 50 routine tickets.'],
    certifications: [],
    achievements: [],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 6.5/10.',
  },
  {
    slug: 'qa-engineer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 7.8,
    location: 'Gurugram, India',
    targetRoles: ['QA Engineer'],
    summary: 'Detail-oriented student who practices exploratory and automated testing.',
    skills: {
      languages: ['Python', 'JavaScript'],
      frameworks: ['Playwright'],
      tools: ['Git', 'Postman'],
      databases: ['PostgreSQL'],
      softSkills: ['Attention to detail', 'Collaboration'],
    },
    projects: [
      'Api-tested 25 endpoints with Postman collections and reported 6 issues with reproducible steps.',
      'Built a Playwright smoke suite for a sample shop app that ran 30 checks in 90 seconds.',
    ],
    experience: ['QA shadowing for 6 weeks, reviewing test plans for 4 features.'],
    certifications: ['ISTQB Foundation Level'],
    achievements: ['Perfect attendance in a testing bootcamp'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 7.8/10.',
  },
  {
    slug: 'backend-developer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 8.9,
    location: 'Bangalore, India',
    targetRoles: ['Backend Developer', 'Software Engineer'],
    summary: 'Backend-focused student with strong algorithms and database work.',
    skills: {
      languages: ['Go', 'Python', 'SQL'],
      frameworks: ['Node.js'],
      tools: ['Docker', 'Git', 'Linux'],
      databases: ['PostgreSQL', 'Redis'],
      softSkills: ['Problem solving', 'Communication'],
    },
    projects: [
      'Built a URL shortener in Go with PostgreSQL that handled 2,000 requests per minute in a benchmark.',
      'Implemented a caching layer with Redis that reduced average response time by 65%.',
    ],
    experience: ['Backend intern for 3 months, improving 4 production endpoints and their tests.'],
    certifications: ['MongoDB Associate Developer'],
    achievements: ['Solved 300 competitive programming problems'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 8.9/10.',
  },
  {
    slug: 'data-scientist',
    degree: 'M.Sc',
    branch: 'Data Science',
    cgpa: 8.2,
    location: 'Chennai, India',
    targetRoles: ['Data Scientist', 'Data Analyst'],
    summary: 'Data science graduate focused on clean experiments and honest reporting.',
    skills: {
      languages: ['Python', 'R', 'SQL'],
      frameworks: [],
      tools: ['Jupyter', 'Git', 'Tableau'],
      databases: ['PostgreSQL'],
      softSkills: ['Communication', 'Critical thinking'],
    },
    projects: [
      'Built a demand forecasting model in Python that reduced weekly stockouts by 18% on a simulated dataset.',
      'Documented 6 A/B test analyses with confidence intervals and clear decision notes.',
    ],
    experience: ['Research assistant for one year, operating 2 data collection studies.'],
    certifications: ['Google Advanced Data Analytics'],
    achievements: ['Presented findings at a student data science meetup'],
    education: 'M.Sc Data Science, PlacePrep Demo University, 2025. CGPA 8.2/10.',
  },
  {
    slug: 'cybersecurity-analyst',
    degree: 'B.Tech',
    branch: 'Information Technology',
    cgpa: 7.3,
    location: 'Pune, India',
    targetRoles: ['Cybersecurity Analyst', 'QA Engineer'],
    summary: 'IT student building a security mindset through labs and practice.',
    skills: {
      languages: ['Python', 'SQL'],
      frameworks: [],
      tools: ['Linux', 'Git'],
      databases: ['MySQL'],
      softSkills: ['Communication', 'Teamwork'],
    },
    projects: [
      'Set up a home lab with 3 virtual machines to practice 10 common attack and defense scenarios.',
      'Wrote a security report reviewing 5 access-control issues in a sample app.',
    ],
    experience: ['IT intern for 2 months, documenting 15 security hygiene checks.'],
    certifications: [],
    achievements: ['Completed a network defense challenge'],
    education: 'B.Tech Information Technology, PlacePrep Demo University, 2026. CGPA 7.3/10.',
  },
  {
    slug: 'software-engineer',
    degree: 'B.Tech',
    branch: 'Computer Science',
    cgpa: 7.9,
    location: 'Hyderabad, India',
    targetRoles: ['Software Engineer', 'Frontend Developer'],
    summary: 'Full-stack student who enjoys connecting React interfaces to reliable APIs.',
    skills: {
      languages: ['JavaScript', 'Python', 'SQL'],
      frameworks: ['React', 'Node.js'],
      tools: ['Git', 'Figma'],
      databases: ['PostgreSQL'],
      softSkills: ['Communication'],
    },
    projects: [
      'Built a notes app with a React frontend and Node.js API that supported 300 active test students.',
      'Improved form validation to reduce failed submissions by 25% in a class project.',
    ],
    experience: ['Full-stack intern for 2 months, delivering 2 features end to end with tests.'],
    certifications: ['freeCodeCamp Full Stack Certification'],
    achievements: ['Led a 4-person team in a 24-hour hackathon'],
    education: 'B.Tech Computer Science, PlacePrep Demo University, 2026. CGPA 7.9/10.',
  },
];

// Concise senior-quality answers. Each answer names a concrete action and a
// verified outcome, which is exactly what the interview rubric rewards.
const interviewAnswerTemplates = {
  technical: {
    difficulty:
      'I would first state the algorithm and the data structure I rely on, then explain the edge cases. I tested my approach against an empty array and duplicate values, compared the time and space cost, and reduced the lookup from n squared to linear time using a hash map. Because I explained the tradeoff before coding, the reviewer could follow the reasoning.',
    concept:
      'I have used this concept in a real project, so I would explain it in three steps: what problem it solves, how it works internally, and where it breaks down. In my project I implemented it, measured the result, and documented one limitation. That evidence let me discuss the tradeoff honestly instead of only repeating definitions.',
    fundamentals:
      'The most important fundamentals for an entry-level role are data structures, complexity analysis, and clear debugging. I practiced them by solving problems regularly and building small projects, then reviewed my mistakes to confirm I actually understood each fix.',
  },
  behavioral: {
    feedback:
      'In my project, my mentor noted that my code comments were vague. First I asked for a specific example, then I rewrote the comments for three modules and added a short style guide. As a result, two teammates adopted the same format, and later reviews needed far fewer clarification round-trips.',
    disagreement:
      'On a group project we disagreed about database design. I listened first, restated both options, and suggested we test each one on a small dataset. The test showed one option was faster, and we chose it together. The result was a smoother integration because we settled it with evidence, not opinion.',
    pride:
      'The work I am most proud of is an API I built for a class project. I designed three endpoints, wrote integration tests, and measured response time after adding an index. My contribution reduced search latency substantially, and the project is documented so another student could rerun it.',
  },
  situational: {
    case: 'First I would clarify the unclear requirement with the stakeholder and identify what is blocking the team. Then I would break the remaining work into the smallest deliverable, communicate the tradeoffs in writing, and agree on a testable next step. That keeps the schedule honest while protecting quality.',
  },
  generic: 'I would describe the context, the specific action I took, the decision I made, and the measured outcome. I would also name one thing I would do differently so the answer shows reflection rather than hindsight.',
};

export function buildInterviewAnswers(type) {
  const answers = [];
  if (type === 'project_deep_dive' || type === 'full_simulation') {
    answers.push(`I worked on this project to solve a real problem for its users. ${interviewAnswerTemplates.behavioral.pride}`);
  }
  if (type === 'hr_behavioral' || type === 'managerial' || type === 'full_simulation') {
    answers.push(interviewAnswerTemplates.behavioral.feedback, interviewAnswerTemplates.behavioral.disagreement);
  }
  if (type === 'case_situational') {
    answers.push(interviewAnswerTemplates.situational.case);
  }
  if (type === 'technical' || type === 'project_deep_dive' || type === 'full_simulation') {
    answers.push(interviewAnswerTemplates.technical.difficulty, interviewAnswerTemplates.technical.concept);
  }
  if (!answers.length) answers.push(interviewAnswerTemplates.generic);
  return [...new Set(answers)].slice(0, 6);
}

/** Structured parsed resume for the persona at `index` in the persona list. */
export function parsedResumeFor(personaIndex) {
  const persona = personas[personaIndex];
  return {
    contact: { email: `candidate.${personaIndex + 1}@example.test`, phone: '+91 90000 00000' },
    summary: persona.summary,
    education: persona.education,
    skills: persona.skills,
    projects: persona.projects,
    experience: persona.experience,
    certifications: persona.certifications,
    achievements: persona.achievements,
    rawSections: {
      summary: persona.summary,
      education: persona.education,
      skills: Object.values(persona.skills).flat().join(', '),
      projects: persona.projects.join('\n'),
      experience: persona.experience.join('\n'),
      certifications: persona.certifications.join('\n'),
      achievements: persona.achievements.join('\n'),
    },
    metadata: {
      pageCount: 1,
      characterCount: 1200,
      usedOcr: false,
      readable: true,
      warnings: [],
    },
  };
}

// Deterministic PRNG (mulberry32) so a re-seed produces the same answer
// pattern, but the pattern is spread evenly instead of clustering.
function seededRandom(seed) {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic assessment answers for a target share of correct questions
 * (`seed` varies the pattern per candidate, `weakShare` applies to one topic).
 *
 * Every answer stored in the database exactly matches the question's
 * correct_answer, so a real submit scores the same way and re-running the seed
 * never changes a stored score. It returns the answer (or null) per question.
 */
export function buildAssessmentAnswers({ questions, seed, correctShare, weakTopic = null, weakShare = null }) {
  const random = seededRandom(seed);
  return questions.map((question) => {
    const share = weakTopic && question.topic === weakTopic && weakShare !== null ? weakShare : correctShare;
    return random() < share ? question.correct_answer : null;
  });
}

/** Deterministic strong/weak answer for an interview question. */
export function interviewAnswerFor(answers, index, strong) {
  if (strong) return answers[index % answers.length];
  return answers[Math.min(index, answers.length - 1)];
}
