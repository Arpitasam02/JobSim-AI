/**
 * Level-aware interview question bank.
 *
 * Every question carries an explicit `level` (1–5) so a session can be built
 * "basic → advanced" and so the UI can show how far a practice set reaches:
 *
 *   1 Fundamentals  — define / recall the core idea
 *   2 Applied       — use it on a concrete case, explain the steps
 *   3 Tradeoffs     — compare approaches, reason about constraints
 *   4 Optimisation  — debug, measure, improve an existing solution
 *   5 Design        — architect at scale, defend decisions
 *
 * `kind` distinguishes conceptual answers from coding/DSA/SQL prompts so the
 * candidate can be asked to write or trace code where that is the real skill.
 */

export type QuestionLevel = 1 | 2 | 3 | 4 | 5;

export type QuestionKind =
  | 'conceptual'
  | 'coding'
  | 'dsa'
  | 'behavioral'
  | 'situational'
  | 'system_design'
  | 'sql'
  | 'aptitude'
  | 'project';

export type BankQuestion = {
  level: QuestionLevel;
  kind: QuestionKind;
  topic: string;
  skill: string;
  question: string;
  outline: string;
  sampleAnswer?: string;
};

const dsa = (level: QuestionLevel, topic: string, question: string, outline: string, sampleAnswer: string): BankQuestion => ({
  level, kind: 'dsa', topic, skill: 'Data Structures', question, outline, sampleAnswer,
});
const code = (level: QuestionLevel, topic: string, skill: string, question: string, outline: string, sampleAnswer: string): BankQuestion => ({
  level, kind: 'coding', topic, skill, question, outline, sampleAnswer,
});
const concept = (level: QuestionLevel, topic: string, skill: string, question: string, outline: string, sampleAnswer?: string): BankQuestion => ({
  level, kind: 'conceptual', topic, skill, question, outline, sampleAnswer,
});
const sql = (level: QuestionLevel, topic: string, question: string, outline: string, sampleAnswer: string): BankQuestion => ({
  level, kind: 'sql', topic, skill: 'SQL', question, outline, sampleAnswer,
});
const design = (level: QuestionLevel, topic: string, skill: string, question: string, outline: string, sampleAnswer?: string): BankQuestion => ({
  level, kind: 'system_design', topic, skill, question, outline, sampleAnswer,
});
const behavior = (level: QuestionLevel, topic: string, question: string, outline: string): BankQuestion => ({
  level, kind: 'behavioral', topic, skill: 'Communication', question, outline,
});

/**
 * Data structures & algorithms, basic → advanced.
 *
 * This is deliberately the largest bank because request #5 asks for a
 * programming track that starts at the basics and reaches advanced DSA.
 */
export const DSA_BANK: BankQuestion[] = [
  // ── Level 1: fundamentals ────────────────────────────────────────────────
  dsa(1, 'Arrays', 'What is an array, and why is reading `arr[i]` O(1) while inserting in the middle is O(n)?',
    'Describe contiguous memory, the base address + index * element size calculation, and the shifting cost on insertion.',
    'An array stores elements in contiguous memory, so the address of arr[i] is base + i * size — one arithmetic step, O(1). Inserting in the middle must shift every later element one slot to the right, which is O(n) in the worst case.'),
  dsa(1, 'Strings', 'How are strings represented in memory, and why does repeated string concatenation in a loop become slow?',
    'Explain immutability in many languages and the copy cost of each concatenation; mention a StringBuilder / list-join alternative.',
    'In most languages a string is immutable, so each concatenation allocates a new string and copies both parts. Doing that in a loop is O(n²) total copying. A mutable builder or joining a list once is O(n).'),
  dsa(1, 'Time complexity', 'Rank these from fastest to slowest for large n: O(1), O(log n), O(n), O(n log n), O(n²). Give one example operation of each.',
    'Give the ordering and a concrete example: hash lookup, binary search, linear scan, merge sort, nested loop.',
    'O(1) hash lookup, O(log n) binary search, O(n) linear scan, O(n log n) merge sort, O(n²) nested loops.'),
  dsa(1, 'Space complexity', 'What is the difference between time and space complexity, and what does "in-place" mean?',
    'Define both, explain auxiliary space, and define in-place as O(1) extra space excluding input/output.',
    'Time complexity counts operations as input grows; space complexity counts extra memory. In-place means the algorithm uses O(1) auxiliary space and rearranges the input itself.'),

  // ── Level 2: applied ─────────────────────────────────────────────────────
  dsa(2, 'Hash maps', 'Given an array of integers and a target, find two indices whose values sum to the target. Describe the optimal algorithm and its complexity.',
    'Use a hash map from value → index. For each element check whether target − value has already been seen. One pass, O(n) time, O(n) space.',
    'Walk the array once. For each value v at index i, compute need = target − v. If need is already in the map, return [map[need], i]; otherwise store v → i. One pass, O(n) time, O(n) space.'),
  dsa(2, 'Two pointers', 'Given a sorted array, remove duplicates in place and return the new length. Explain your two-pointer approach.',
    'Slow pointer marks the last unique element; fast pointer scans. Copy forward when a new value appears. O(n) time, O(1) space.',
    'Keep a write pointer at index 1 and a read pointer at index 1. When arr[read] differs from arr[write-1], copy it to arr[write] and increment write. Return write. O(n) time, O(1) space.'),
  dsa(2, 'Sliding window', 'Given a string, find the length of the longest substring without repeating characters. Explain the sliding window.',
    'Expand the right edge, shrink the left edge when a duplicate appears, track the max window length. O(n) time.',
    'Maintain a window [left, right] and a set of characters inside it. Move right forward and add the character; if it already exists, move left forward and remove characters until the duplicate is gone. Track the maximum window size. O(n) time, O(min(n, alphabet)) space.'),
  dsa(2, 'Stacks', 'Given a string of brackets, determine whether it is balanced. Which data structure do you use and why?',
    'Push opening brackets, pop and compare on closing brackets. A stack matches the most recent unmatched opener — LIFO is exactly the nesting order.',
    'Use a stack. Push every opening bracket. On a closing bracket, the stack top must be the matching opener; otherwise it is invalid. At the end the stack must be empty. O(n) time, O(n) space.'),
  dsa(2, 'Queues', 'Explain how to implement a queue using two stacks and give the amortised complexity of each operation.',
    'Use an in-stack for enqueue and an out-stack for dequeue; move all elements across only when out is empty. Amortised O(1) per operation.',
    'Push into the in-stack for enqueue. For dequeue, if the out-stack is empty, pop everything from in and push into out, then pop from out. Each element moves at most twice, so operations are amortised O(1).'),
  dsa(2, 'Linked lists', 'How do you reverse a singly linked list in place? Walk through the pointer updates.',
    'Keep prev, curr, next. Save next, point curr.next to prev, advance prev and curr. O(n) time, O(1) space.',
    'Start with prev = null, curr = head. While curr exists: store next = curr.next, set curr.next = prev, move prev = curr, curr = next. Return prev as the new head. O(n) time, O(1) space.'),

  // ── Level 3: tradeoffs ───────────────────────────────────────────────────
  dsa(3, 'Sorting', 'Compare quicksort and merge sort on time, space, stability, and worst-case behaviour. When would you pick each?',
    'Quicksort: O(n log n) average, O(n²) worst, in-place, unstable. Merge sort: O(n log n) guaranteed, O(n) space, stable. Pick quicksort for memory-sensitive in-memory sorts, merge sort for stability or linked lists or guaranteed bounds.',
    'Quicksort is average O(n log n) and in-place but degrades to O(n²) on bad pivots and is unstable. Merge sort is always O(n log n), stable, but needs O(n) extra space. Choose merge sort when you need stable ordering, predictable worst case, or are sorting a linked list; choose quicksort/dual-pivot quicksort for tight memory and typical arrays.'),
  dsa(3, 'Binary search', 'How would you binary search a rotated sorted array? What invariant makes it work?',
    'At each step at least one half is sorted. Detect which half is sorted, check whether the target lies in it, then discard the other half.',
    'Compare arr[mid] with arr[lo]. If arr[lo] ≤ arr[mid] the left half is sorted; if the target lies between arr[lo] and arr[mid] search left, else search right. Otherwise the right half is sorted; check whether the target lies between arr[mid] and arr[hi]. O(log n) time.'),
  dsa(3, 'Trees', 'Compare an array, a hash map, a balanced binary search tree, and a B-tree for indexing one million records by key. Which would you choose for a database index and why?',
    'Discuss O(1) vs O(log n) lookup, ordered range queries, cache locality, and disk block size for B-trees.',
    'A hash map gives O(1) exact lookup but no ordering, so range queries are expensive. A balanced BST gives O(log n) and ordered traversal but has poor disk locality. A B-tree keeps many keys per node to match disk pages, giving few I/O reads per lookup and fast range scans — which is why relational databases use B-trees for indexes.'),
  dsa(3, 'Heaps', 'How would you find the k largest elements in a stream of n numbers in O(n log k) time? Why not sort everything?',
    'Maintain a min-heap of size k. Push each element; if size exceeds k, pop the smallest. Sorting is O(n log n) and keeps everything in memory.',
    'Keep a min-heap of size k. For each new value push it; when the heap exceeds k, pop the minimum. The heap then holds the k largest, with the smallest of them on top. O(n log k) time, O(k) space — better than O(n log n) sorting and O(n) memory when k is small.'),
  dsa(3, 'Graphs', 'Explain the difference between BFS and DFS, and give one problem where each is the right choice.',
    'BFS explores by distance and finds shortest paths in unweighted graphs; DFS explores depth and suits cycle detection, topological order, and connectivity.',
    'BFS uses a queue and explores in layers, so it finds the shortest path in an unweighted graph and the minimum number of moves in a puzzle. DFS uses a stack/recursion and naturally supports cycle detection, topological sorting, and connected-component labelling.'),

  // ── Level 4: optimisation ────────────────────────────────────────────────
  dsa(4, 'Dynamic programming', 'Given a set of coin denominations and an amount, find the minimum number of coins. Explain the DP state, recurrence, and how you would optimise memory.',
    'dp[a] = min coins for amount a; dp[a] = min(dp[a − c] + 1) over coins c. O(amount × coins) time, O(amount) space; only the current row is needed.',
    'Let dp[a] be the minimum coins to make amount a, with dp[0] = 0 and dp[a] = min over coins c ≤ a of dp[a − c] + 1. Fill bottom-up. Time O(amount × coins), space O(amount) — a single array is enough because each state depends only on smaller amounts.'),
  dsa(4, 'Dynamic programming', 'Given two strings, compute the length of their longest common subsequence. Derive the recurrence and explain how to reconstruct the actual subsequence.',
    'dp[i][j] = dp[i−1][j−1] + 1 when characters match, else max(dp[i−1][j], dp[i][j−1]). Reconstruct by walking back from dp[m][n].',
    'Define dp[i][j] as the LCS length of the first i and j characters. If s1[i−1] == s2[j−1], dp[i][j] = dp[i−1][j−1] + 1; otherwise dp[i][j] = max(dp[i−1][j], dp[i][j−1]). The answer is dp[m][n]. To rebuild the subsequence, walk from (m, n) backwards following the chosen branch. O(mn) time and space.'),
  dsa(4, 'Graphs', 'You need to find the shortest path in a graph with non-negative edge weights. Compare Dijkstra, Bellman-Ford, and A*. When does each break or win?',
    'Dijkstra: O(E log V) with a heap, fails on negative weights. Bellman-Ford: O(VE), handles negatives and detects negative cycles. A*: Dijkstra with a heuristic, optimal if the heuristic is admissible.',
    'Dijkstra with a binary heap is O(E log V) and fastest for non-negative weights. Bellman-Ford is O(VE) but handles negative edges and detects negative cycles. A* adds a heuristic and is optimal when the heuristic never overestimates, which is ideal for grids and maps.'),
  dsa(4, 'Recursion', 'A recursive solution works but hits a stack overflow on large inputs. How do you diagnose and fix it?',
    'Identify missing base cases, deep recursion, and repeated work. Convert to iteration, add memoisation, or increase tail-call friendliness.',
    'First confirm the base case terminates and that recursion depth matches input size. If the depth is genuinely large, convert the recursion to an explicit stack/loop, or memoise to cut repeated branches. If the language optimises tail calls, restructure into tail-recursive form; otherwise an iterative version is the reliable fix.'),
  dsa(4, 'Bit manipulation', 'Given an array where every element appears twice except one, find the single element in O(n) time and O(1) space.',
    'XOR all elements; pairs cancel to zero and the remaining value is the unique element.',
    'XOR every element together. Since x XOR x = 0 and XOR is commutative and associative, all pairs cancel and the result is the single element. O(n) time, O(1) space.'),

  // ── Level 5: design ──────────────────────────────────────────────────────
  dsa(5, 'Design', 'Design an LRU cache that supports get and put in O(1). Which data structures do you combine and why?',
    'Hash map key → node plus a doubly linked list for recency order. Move a node to the front on access; evict from the tail.',
    'Combine a hash map (key → list node) with a doubly linked list ordered from most to least recently used. get moves the node to the front; put inserts at the front and, when over capacity, removes the tail node and its map entry. Both operations are O(1).'),
  dsa(5, 'Design', 'Design an autocomplete system for 10 million search terms with prefix suggestions in under 50 ms.',
    'A trie (or radix tree) with cached top-k at each node, sharded by prefix, plus a ranking cache. Discuss memory and updates.',
    'Store terms in a trie; each node keeps the top-k most popular completions for its prefix so a lookup is O(prefix length + k) with no subtree scan. Shard the trie by first letters across machines to fit memory, keep counters in a write-behind store, and rebuild or incrementally update rankings as popularity changes. Cache hot prefixes in front of the trie for sub-50 ms reads.'),
  dsa(5, 'Design', 'Design a rate limiter used by an API gateway that must stay accurate across many servers.',
    'Token bucket or sliding-window counter in a shared store (Redis), with atomic Lua scripts, per-key TTLs, and a local pre-check.',
    'Use a token-bucket per API key stored in Redis, decremented atomically with a Lua script so concurrent gateway nodes cannot over-admit. Give each bucket a TTL for automatic cleanup, keep a small local cache for hot keys, and return Retry-After with the remaining quota. If Redis is unavailable, fail closed for write endpoints and degrade gracefully for reads.'),
];

/**
 * Field-specific banks. Keyed by a lowercase keyword that is matched against
 * the role name / industry, so a new role automatically inherits a relevant
 * bank without a new code path.
 */
export const FIELD_BANK: Record<string, BankQuestion[]> = {
  software: [
    concept(1, 'Programming fundamentals', 'Programming', 'Explain the difference between a compiled and an interpreted language. Give one advantage of each.', 'Define both, name an example, and discuss startup time vs runtime flexibility.', 'A compiled language (C++, Go) is translated ahead of time to machine code, giving fast execution but a build step per platform. An interpreted language (Python, JS) runs through an interpreter or JIT, giving faster iteration and portability at some runtime cost.'),
    concept(2, 'APIs', 'Programming', 'What makes an HTTP API RESTful, and when would you choose GraphQL or gRPC instead?', 'Cover resources, statelessness, HTTP verbs, and compare payload efficiency and typing.', 'A REST API models resources addressed by URLs, uses HTTP verbs and status codes, and keeps each request stateless. GraphQL lets the client ask for exactly the fields it needs, which helps with many small, varying consumers. gRPC uses typed protobuf contracts over HTTP/2 for low-latency service-to-service calls.'),
    concept(3, 'Concurrency', 'Programming', 'Compare threads, processes, and async/await for handling 10,000 concurrent connections. What are the failure modes of each?', 'Threads share memory but cost context switches; processes isolate but cost memory; async scales on one thread but blocks on CPU-bound work.', 'Ten thousand threads means ten thousand stacks and heavy scheduler pressure. Processes isolate faults but multiply memory. An async event loop keeps one thread busy on I/O with tiny per-connection cost, but a single CPU-bound task stalls every connection unless it is offloaded to a worker pool.'),
    design(4, 'Reliability', 'Programming', 'A service occasionally returns duplicate writes under retries. How do you make the write path idempotent?', 'Discuss idempotency keys, unique constraints, and deduplication windows.', 'Require an idempotency key per logical request, store it with the result in a unique index, and return the stored result on replay. At the database layer a unique constraint turns a duplicate insert into a no-op. Give keys a TTL long enough to cover client retry windows.'),
    design(5, 'System design', 'Programming', 'Design the backend for a job board that must serve 50k read requests per second and stay fresh within one minute.', 'Cover caching layers, read replicas, search index, and invalidation strategy.', 'Serve job pages from a CDN and an in-memory cache with short TTLs; back it with read replicas of the primary database. Publish job changes to an event stream that updates a search index and busts the cache keys for the affected pages. Accept up to one minute of staleness and add an ETag so clients can revalidate cheaply.'),
  ],
  data: [
    sql(1, 'SQL basics', 'Write a query that returns each department and its average salary, ordered from highest to lowest average.', 'Use GROUP BY department with AVG(salary), then ORDER BY the aggregate DESC.', 'SELECT department, AVG(salary) AS avg_salary FROM employees GROUP BY department ORDER BY avg_salary DESC;'),
    sql(2, 'Window functions', 'For each employee, return their salary and their rank within their department. Which function do you use?', 'Use RANK() or DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC).', 'SELECT name, department, salary, RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS dept_rank FROM employees;'),
    sql(3, 'Query performance', 'A report that joins three tables takes 40 seconds. Walk me through how you would find and fix the bottleneck.', 'Read the EXPLAIN ANALYZE plan, check sequential scans, missing indexes, row estimates, and join order; then add indexes or rewrite.', 'Run EXPLAIN ANALYZE to see actual row counts and time per node. Look for sequential scans on large tables, missing join indexes, and misestimated cardinality. Add composite indexes on the join and filter columns, filter earlier, and consider a materialised view for the heavy aggregation. Re-measure after each change.'),
    concept(2, 'Statistics', 'Statistics', 'Explain the difference between correlation and causation with an example from analytics.', 'Correlation is a co-movement; causation needs a mechanism or controlled experiment. Give a concrete spurious example.', 'Ice-cream sales and drowning deaths rise together, but heat drives both — correlation without causation. To argue causation you need a mechanism plus a controlled experiment or a causal design such as difference-in-differences.'),
    concept(4, 'Experimentation', 'Statistics', 'Design an A/B test to measure whether a new recommendation widget increases clicks. What could invalidate your result?', 'Cover randomisation unit, sample size, power, guardrail metrics, novelty effects, and peeking.', 'Randomise users, define a primary metric (click-through rate) and guardrails (latency, revenue), compute the sample size for the desired power before launch, and do not peek early. Watch for novelty effects, sample-ratio mismatch, and interference between users in the same session.'),
    concept(5, 'Data architecture', 'Data Visualization', 'Design a reporting pipeline that gives analysts fresh dashboards hourly without slowing the transactional database.', 'Cover CDC/ETL into a warehouse, incremental models, partitioning, and orchestration.', 'Stream change-data-capture from the primary into a warehouse, build incremental models partitioned by day, and orchestrate hourly with dependency checks. Dashboards query the warehouse, never the transactional database, and the pipeline publishes data-quality checks before refreshing the dashboard layer.'),
  ],
  design: [
    concept(1, 'Design principles', 'Communication', 'Walk me through how you approach a design brief from first principles to a final artefact.', 'Cover research, constraints, divergent sketches, critique, and iteration.', 'I start by clarifying the user, the problem, and the constraints, then research comparable patterns. I sketch several divergent directions before committing, share them early for critique, and iterate on the one that best meets the constraints with clear rationale for the tradeoffs.'),
    concept(3, 'Design systems', 'Communication', 'How do you decide what belongs in a design system versus what stays local to a feature?', 'Discuss reuse frequency, stability, and the cost of premature abstraction.', 'A component earns a place in the system when it is reused across teams and its contract is stable. One-off layouts stay local. Premature abstraction is worse than duplication because it locks in a wrong shape; I promote patterns once two or three real consumers prove the need.'),
    design(4, 'Accessibility', 'Communication', 'A design looks great but fails a keyboard-only user. How do you audit and fix it?', 'Cover focus order, visible focus, semantic roles, contrast, and screen-reader testing.', 'Tab through every flow to check focus order and visibility, verify semantic roles and labels with a screen reader, and confirm colour contrast meets WCAG AA. Fix the markup first — native elements over ARIA — then adjust focus styles and add skip links where needed.'),
  ],
  management: [
    concept(1, 'Stakeholders', 'Communication', 'How do you build a project plan when requirements are still shifting?', 'Cover discovery, milestones, buffers, and explicit assumptions.', 'I lock down what is known, record assumptions, and plan in short milestones with explicit checkpoints. I keep a visible risk register and a buffer for the most uncertain work, and I re-plan at each checkpoint rather than pretending the first estimate is fixed.'),
    concept(3, 'Prioritisation', 'Communication', 'Two teams want your only senior engineer this quarter. How do you decide?', 'Frame both requests in business impact, reversibility, and cost of delay; make the tradeoff explicit to stakeholders.', 'I quantify expected impact, cost of delay, and reversibility for each request, then make the tradeoff explicit to both stakeholders rather than silently choosing. I look for a smaller unblocking option first, and I document the decision and its rationale so it can be revisited.'),
    concept(5, 'Org design', 'Communication', 'How would you structure a 40-person engineering organisation around two products?', 'Discuss team topology, ownership boundaries, platform vs stream teams, and communication overhead.', 'I would split into stream-aligned teams per product that own delivery end to end, plus a small platform team that provides shared infrastructure and guardrails. Clear ownership boundaries and interfaces keep coupling low, and I keep the number of cross-team dependencies small to reduce coordination overhead.'),
  ],
  healthcare: [
    concept(1, 'Patient safety', 'Communication', 'What is the first thing you do when you notice a possible medication error?', 'Immediately ensure patient safety, escalate per protocol, document, and report.', 'Patient safety comes first: I would stop and assess the patient, escalate immediately to the supervising clinician, follow the reporting protocol, and document the facts accurately so the incident can be reviewed without blame.'),
    concept(3, 'Clinical reasoning', 'Communication', 'A patient’s symptoms do not match the initial diagnosis. How do you reason through it?', 'Re-take history, broaden the differential, order targeted tests, and involve seniors.', 'I would re-take a focused history and examination, widen the differential to include less common causes, order targeted investigations rather than a shotgun panel, and involve a senior clinician early if red flags are present.'),
  ],
  commerce: [
    concept(1, 'Accounting', 'Communication', 'Explain the difference between cash flow and profit, and why a profitable company can still run out of cash.', 'Cover accrual vs cash timing, working capital, and receivables.', 'Profit is an accrual measure of revenue minus expenses in a period; cash flow tracks actual money movement. A profitable company can run out of cash if it sells on credit, ties money up in inventory, or invests heavily before receivables arrive.'),
    concept(3, 'Valuation', 'Communication', 'Walk me through how you would value a company using DCF and what assumptions matter most.', 'Cover free cash flow projection, discount rate, terminal value, and sensitivity.', 'Project free cash flow for five to ten years, discount it at the weighted average cost of capital, and add a terminal value. The discount rate, growth assumptions, and terminal value dominate the result, so I always run sensitivity analysis rather than presenting a single number.'),
  ],
  legal: [
    concept(1, 'Contract basics', 'Communication', 'What makes a contract legally enforceable?', 'Cover offer, acceptance, consideration, intention, and capacity.', 'An enforceable contract needs an offer, acceptance of that offer, consideration (something of value exchanged), an intention to create legal relations, and parties with capacity.'),
    concept(3, 'Risk', 'Communication', 'How do you identify and mitigate legal risk in a new product launch?', 'Cover regulatory review, IP clearance, data protection, and contractual terms.', 'I map the regulatory surface, clear IP and trademarks, review data-protection obligations and consent flows, and draft terms and disclaimers. Each risk gets an owner and a mitigation with a deadline before launch.'),
  ],
  education: [
    concept(1, 'Learning design', 'Communication', 'How do you adapt a lesson for students with very different starting levels?', 'Cover diagnosis, tiered tasks, scaffolding, and formative checks.', 'I diagnose starting points with a short formative check, then tier the core task with scaffolds for students who need them and extensions for those ready to go further, checking understanding continuously rather than only at the end.'),
    concept(3, 'Assessment', 'Communication', 'How do you make sure an assessment measures understanding rather than memorisation?', 'Use novel problems, transfer tasks, and rubric-based scoring over recall.', 'I design items that require applying a concept to an unfamiliar situation, use rubrics that reward reasoning and transfer, and include a few transfer tasks so a student cannot pass on recall alone.'),
  ],
  media: [
    concept(1, 'Storytelling', 'Communication', 'How do you decide what angle a story should take?', 'Cover audience, news value, evidence, and the most consequential fact.', 'I start from the audience and what actually changed for them, identify the most consequential verified fact, and build the angle around that, keeping the evidence chain tight enough that every claim is attributable.'),
    concept(3, 'Ethics', 'Communication', 'A source offers compelling information but asks for anonymity without a clear reason. What do you do?', 'Weigh public interest against verification; require a reason, corroborate, and disclose the process to the editor.', 'I would ask why anonymity is needed, look for independent corroboration, and discuss with the editor. If the public interest is strong and the source’s safety genuinely requires it, I would grant it with an explained process; otherwise I would push for attribution.'),
  ],
  government: [
    concept(1, 'Public administration', 'Communication', 'How would you balance efficiency and fairness in delivering a public service?', 'Cover eligibility rules, transparency, accessibility, and appeal mechanisms.', 'I would make eligibility rules transparent and simple, keep the process accessible to people with low digital literacy, measure turnaround time, and provide a clear appeal path so efficiency never silently excludes people who qualify.'),
    concept(3, 'Policy', 'Communication', 'How do you evaluate whether a new policy actually worked?', 'Define outcomes up front, choose a comparison group, and watch for unintended effects.', 'I define the intended outcomes and a counterfactual before launch, track leading and lagging indicators against a comparison group, and explicitly monitor for unintended side effects or displacement before declaring success.'),
  ],
};

export const BEHAVIORAL_BANK: BankQuestion[] = [
  behavior(1, 'Introduction', 'Tell me about yourself in 90 seconds, focused on what is relevant to this role.', 'Context, one or two concrete strengths with evidence, and why this role is the logical next step.'),
  behavior(2, 'Ownership', 'Describe a project where you owned the outcome end to end. What did you decide that no one told you to decide?', 'Situation, your specific decisions, the tradeoff you accepted, and the measurable result.'),
  behavior(3, 'Conflict', 'Tell me about a disagreement with a teammate that changed your mind. What evidence moved you?', 'The shared goal, the positions, the evidence that settled it, and how you kept the relationship intact.'),
  behavior(3, 'Failure', 'Describe a time you missed a deadline or shipped a bug. What did you change afterwards?', 'Own the outcome without blaming, show the root cause, and describe the durable process change.'),
  behavior(4, 'Ambiguity', 'You are given a vague goal with no spec. Walk me through your first week.', 'Clarify the decision-maker and success metric, propose a small first slice, and create feedback loops.'),
  behavior(5, 'Leadership', 'How do you raise the bar for a team without becoming a bottleneck?', 'Delegation, written standards, review mechanisms, and growing others’ judgement.'),
];

export const SITUATIONAL_BANK: BankQuestion[] = [
  { level: 2, kind: 'situational', topic: 'Prioritisation', skill: 'Communication', question: 'Two high-priority tasks land on the same day and both have a hard deadline. How do you decide what to do?', outline: 'Clarify impact and true deadlines with stakeholders, sequence or delegate, and communicate the tradeoff before it bites.' },
  { level: 3, kind: 'situational', topic: 'Incident response', skill: 'Communication', question: 'A production incident is affecting users and you are the on-call engineer. Walk me through the first ten minutes.', outline: 'Assess severity, stop the bleeding, communicate status, then investigate and follow up with a blameless postmortem.' },
  { level: 4, kind: 'situational', topic: 'Scope', skill: 'Communication', question: 'Halfway through a project you realise the original estimate was wrong. How do you handle it?', outline: 'Re-estimate with evidence, present options with tradeoffs, and renegotiate scope or timeline early rather than silently slipping.' },
];

const normalize = (value: string) => value.toLowerCase();

/**
 * Pick the field bank whose key appears in the role name or industry. The keys
 * are ordered from most to least specific so "data engineer" does not fall
 * through to the generic software bank first.
 */
export function fieldBankFor(roleName: string, industry?: string | null): BankQuestion[] {
  const haystack = `${normalize(roleName)} ${normalize(industry ?? '')}`;
  const ordered: Array<[string, RegExp]> = [
    ['data', /data|analytic|machine learning|ml |statistic|business intelligence|bi /],
    ['software', /software|developer|engineer|programmer|sde|full.?stack|backend|frontend|devops|cloud|qa|test|security|cyber|mobile|android|ios/],
    ['design', /design|ux|ui|product design|graphic|visual/],
    ['management', /manager|product manager|project|operations|consult|analyst|business/],
    ['healthcare', /health|medical|nurse|clinical|pharma/],
    ['commerce', /finance|account|commerce|bank|audit|tax|econom/],
    ['legal', /legal|law|compliance|advocate/],
    ['education', /teach|education|professor|tutor|lecturer/],
    ['media', /media|journal|content|writer|editor|marketing|advertis/],
    ['government', /government|public|policy|civil service|administrat/],
  ];
  for (const [key, pattern] of ordered) {
    if (pattern.test(haystack)) return FIELD_BANK[key] ?? [];
  }
  return [];
}

export function isComputerScienceRole(roleName: string, skills: string[] = []): boolean {
  return /software|computer|developer|engineer|sde|programmer|backend|frontend|full.?stack|devops|data engineer|qa|test automation/i.test(roleName)
    || skills.some((skill) => /programming|data structures|algorithms|data structures|coding/i.test(skill));
}

export type BuildOptions = {
  roleName: string;
  industry?: string | null;
  skills?: string[];
  maxLevel?: 1 | 2 | 3 | 4 | 5;
  count?: number;
  includeDsa?: boolean;
  includeBehavioral?: boolean;
  includeSituational?: boolean;
  project?: string | null;
};

/**
 * Build a level-graded set. Questions are drawn level by level (1 → maxLevel)
 * so the candidate always starts with fundamentals and climbs, and DSA is
 * interleaved for computer-science roles rather than dumped at the end.
 */
export function buildQuestionSet(options: BuildOptions): BankQuestion[] {
  const {
    roleName,
    industry = null,
    skills = [],
    maxLevel = 3,
    count = 6,
    includeDsa = isComputerScienceRole(roleName, skills),
    includeBehavioral = true,
    includeSituational = false,
    project = null,
  } = options;

  const field = fieldBankFor(roleName, industry);
  const selected: BankQuestion[] = [];

  const takeFrom = (pool: BankQuestion[], level: number, limit: number) => {
    const matches = pool.filter((item) => item.level === level);
    for (const item of matches.slice(0, limit)) {
      if (!selected.some((existing) => existing.question === item.question)) selected.push(item);
    }
  };

  if (project) {
    selected.push({
      level: 2,
      kind: 'project',
      topic: 'Project deep-dive',
      skill: 'Communication',
      question: `Walk me through this project from your resume: "${project.slice(0, 220)}". What problem were you solving, what did you personally build, and how did you verify the result?`,
      outline: 'Explain the user or technical problem, your specific contribution, the key choices, how you tested or validated it, and an accurate outcome.',
    });
  }

  for (let level = 1 as QuestionLevel; level <= maxLevel; level += 1) {
    // Alternate the source so one level is never dominated by a single bank.
    if (level % 2 === 0 && includeDsa) takeFrom(DSA_BANK, level, 2);
    takeFrom(field, level, 2);
    if (level % 2 === 1 && includeDsa) takeFrom(DSA_BANK, level, 1);
    if (includeBehavioral) takeFrom(BEHAVIORAL_BANK, Math.min(level, 5) as QuestionLevel, 1);
    if (includeSituational) takeFrom(SITUATIONAL_BANK, Math.min(level, 5) as QuestionLevel, 1);
  }

  // Skill-specific conceptual prompts fill any remaining slots.
  const seenSkill = new Set(selected.map((item) => item.skill.toLowerCase()));
  for (const skill of skills) {
    if (selected.length >= count) break;
    if (seenSkill.has(skill.toLowerCase())) continue;
    selected.push({
      level: Math.min(maxLevel, 3) as QuestionLevel,
      kind: 'conceptual',
      topic: skill,
      skill,
      question: `At ${['fundamental', 'applied', 'tradeoff', 'optimisation', 'design'][Math.min(maxLevel, 5) - 1]} level, explain a ${skill} concept relevant to a ${roleName}. How would you apply it, and what limitation should you consider?`,
      outline: `Explain the ${skill} concept at the requested depth, give a practical application, compare alternatives, and describe how you would validate the choice.`,
    });
  }

  // Guarantee a minimum: if the role matched no field bank (or a short one),
  // fall back to behavioural prompts with a role-specific twist. A session must
  // never be created with a single question.
  if (selected.length < Math.max(count, 4)) {
    const filler: BankQuestion[] = [
      { level: 2, kind: 'behavioral' as const, topic: 'Motivation', skill: 'Communication', question: `Why does a ${roleName} role interest you, and what have you done so far to prepare for it?`, outline: 'Connect a concrete reason to specific evidence — a course, project, or piece of work.' },
      { level: 2, kind: 'conceptual' as const, topic: 'Fundamentals', skill: 'Communication', question: `What fundamentals matter most for an entry-level ${roleName} role, and how have you practised them?`, outline: 'Name the relevant fundamentals, describe a concrete practice example, and explain how you measured your understanding.' },
      { level: 3, kind: 'situational' as const, topic: 'Problem solving', skill: 'Communication', question: `Describe a problem in ${roleName} work that looks simple but is not. How would you break it down?`, outline: 'Clarify constraints, list what you would verify, and propose a testable next step.' },
      { level: 3, kind: 'behavioral' as const, topic: 'Learning', skill: 'Communication', question: 'Tell me about something you learned recently and how you proved you had actually learned it.', outline: 'Context, the specific thing learned, how you tested your understanding, and the result.' },
      { level: 4, kind: 'conceptual' as const, topic: 'Improvement', skill: 'Communication', question: `If you joined a ${roleName} team tomorrow, what would you improve first and how would you measure it?`, outline: 'Pick something observable, state a baseline and a metric, and explain the risk.' },
    ];
    for (const item of filler) {
      if (selected.length >= Math.max(count, 4)) break;
      if (!selected.some((existing) => existing.question === item.question)) selected.push(item);
    }
  }

  return selected
    .sort((left, right) => left.level - right.level)
    .slice(0, Math.max(count, 4));
}
