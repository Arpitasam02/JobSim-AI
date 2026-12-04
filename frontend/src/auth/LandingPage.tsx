import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BarChart3, BriefcaseBusiness, Building2, CheckCircle2, Compass, FileSearch,
  GraduationCap, HeartHandshake, LineChart, Lock, Mic2, ShieldCheck, Sparkles, Target, X,
} from 'lucide-react';
import { PRODUCT_NAME, PUBLIC_SPACES, type RoleSpace } from '../shared/roles';

/**
 * Public marketing page — the product's front door.
 *
 * It sells the platform (what it does, for whom, why it is trustworthy) and
 * gives one call to action: "Get started". That opens a dialog where the visitor
 * picks who they are, and only then is sent to that account type's sign-in.
 * No internal paths are ever shown — the page reads as a product, not as a set
 * of URLs.
 */

const SERVICES = [
  {
    icon: FileSearch,
    title: 'Resume intelligence',
    body: 'Upload a resume and get a scored, ATS-aware review — section by section, with specific fixes and before/after rewrites.',
    tag: 'Candidate',
  },
  {
    icon: Target,
    title: 'Role fit & skill roadmaps',
    body: 'See how you match any role, what you are missing, and a 12-week plan that closes the gap with curated practice.',
    tag: 'Candidate',
  },
  {
    icon: Mic2,
    title: 'Mock tests & interviews',
    body: 'Timed assessments and level-graded mock interviews across HR, technical, project and managerial rounds.',
    tag: 'Candidate',
  },
  {
    icon: BriefcaseBusiness,
    title: 'Talent pipelines',
    body: 'Post roles, review ranked applicants by fit and test scores, and move candidates through every stage in one place.',
    tag: 'Recruiters',
  },
  {
    icon: Building2,
    title: 'Campus placement',
    body: 'Manage students and batches, launch drives, assign assessments and track offers through to placement outcomes.',
    tag: 'Placement teams',
  },
  {
    icon: HeartHandshake,
    title: 'Mentorship',
    body: 'Give assigned mentees focused feedback, approve resume reviews and steer practice where it matters most.',
    tag: 'Mentors',
  },
  {
    icon: LineChart,
    title: 'Placement readiness',
    body: 'Turn every resume, test and interview into a clear readiness score with the strongest fit and the biggest gaps.',
    tag: 'Everyone',
  },
  {
    icon: BarChart3,
    title: 'Institution analytics',
    body: 'Readiness funnels, weakest topics and department performance — the evidence to direct coaching where it helps.',
    tag: 'Placement teams',
  },
];

const STEPS = [
  { title: 'Pick who you are', body: 'Choose candidate, recruiter, placement team or mentor — each has its own dedicated workspace.' },
  { title: 'Prepare with real feedback', body: 'Every resume, test and interview is scored and explained, so improvement is concrete, not guesswork.' },
  { title: 'Get hired or hire better', body: 'Candidates apply with evidence of readiness; teams decide with match scores, not guesswork.' },
];

const ROLE_ICONS: Record<string, ReactNode> = {
  candidate: <GraduationCap size={20} />,
  recruiter: <BriefcaseBusiness size={20} />,
  placement_team: <Building2 size={20} />,
  mentor: <HeartHandshake size={20} />,
};

export default function LandingPage() {
  const navigate = useNavigate();
  const [pickerOpen, setPickerOpen] = useState(false);

  const openPicker = (event?: React.MouseEvent) => {
    event?.preventDefault();
    setPickerOpen(true);
  };

  return (
    <main className="landing">
      <header className="landing-nav">
        <Link className="landing-brand" to="/">
          <span className="brand-mark"><GraduationCap size={20} strokeWidth={2.2} /></span>
          <span>{PRODUCT_NAME}</span>
        </Link>
        <nav aria-label="Site links">
          <a className="landing-link" href="#services">Services</a>
          <a className="landing-link" href="#how-it-works">How it works</a>
          <button className="landing-link landing-link--button" onClick={openPicker} type="button">Sign in</button>
          <button className="ui-btn ui-btn--primary ui-btn--sm" onClick={openPicker} type="button">
            Get started <ArrowRight size={14} />
          </button>
        </nav>
      </header>

      <section className="landing-hero">
        <span className="landing-eyebrow"><Sparkles size={13} /> CAREER READINESS, END TO END</span>
        <h1>Prepare for placement, <i>then prove it.</i></h1>
        <p>
          PlacePrep brings resume scoring, role matching, mock interviews and campus hiring into one
          platform — so candidates arrive ready and teams hire with confidence.
        </p>
        <div className="landing-actions">
          <button className="ui-btn ui-btn--primary" onClick={openPicker} type="button">
            Get started <ArrowRight size={15} />
          </button>
          <a className="ui-btn ui-btn--ghost" href="#services">Explore what we offer</a>
        </div>
        <ul className="landing-proof">
          <li><CheckCircle2 size={16} /> Scored, explained feedback</li>
          <li><CheckCircle2 size={16} /> Freshers &amp; experienced roles</li>
          <li><CheckCircle2 size={16} /> Your data stays yours</li>
        </ul>
      </section>

      <section className="landing-services" id="services" aria-labelledby="services-heading">
        <div className="landing-section-head">
          <div>
            <span className="ui-kicker">WHAT WE OFFER</span>
            <h2 id="services-heading">One platform for the whole placement journey</h2>
          </div>
          <p>Purpose-built tools for candidates, recruiters, placement teams and mentors — connected through the same data.</p>
        </div>
        <ul className="landing-services-grid">
          {SERVICES.map((service) => (
            <li key={service.title}>
              <article className="landing-service">
                <span className="landing-service-icon" aria-hidden="true"><service.icon size={20} /></span>
                <span className="landing-service-tag">{service.tag}</span>
                <h3>{service.title}</h3>
                <p>{service.body}</p>
              </article>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-steps" id="how-it-works" aria-labelledby="steps-heading">
        <div className="landing-section-head">
          <div>
            <span className="ui-kicker">HOW IT WORKS</span>
            <h2 id="steps-heading">From first upload to signed offer</h2>
          </div>
        </div>
        <ol className="landing-steps-list">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="landing-step-number">{String(index + 1).padStart(2, '0')}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-cta" aria-labelledby="cta-heading">
        <div className="landing-cta-copy">
          <span className="landing-eyebrow landing-eyebrow--dark"><Lock size={13} /> PRIVATE BY DESIGN</span>
          <h2 id="cta-heading">Ready to get started?</h2>
          <p>Pick your workspace and sign in. New candidates can create an account in under a minute.</p>
        </div>
        <button className="ui-btn ui-btn--primary ui-btn--lg" onClick={openPicker} type="button">
          Get started <ArrowRight size={16} />
        </button>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-brand">
          <span className="brand-mark"><GraduationCap size={18} strokeWidth={2.2} /></span>
          <div>
            <strong>{PRODUCT_NAME}</strong>
            <span>Your resume and practice data stay yours.</span>
          </div>
        </div>
        <div className="landing-footer-meta">
          <span><ShieldCheck size={14} /> Trusted by candidates, recruiters and placement teams</span>
        </div>
      </footer>

      {pickerOpen && (
        <RolePickerDialog
          onClose={() => setPickerOpen(false)}
          onChoose={(space) => navigate(space.selfService ? '/register' : space.loginPath)}
        />
      )}
    </main>
  );
}

/**
 * "Get started" dialog: the visitor chooses who they are, then goes to that
 * account type's sign-in (or candidate sign-up). Mounted as a modal <dialog>
 * so focus is trapped, Esc closes it, and the backdrop click dismisses it.
 */
function RolePickerDialog({ onClose, onChoose }: { onClose: () => void; onChoose: (space: RoleSpace) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <dialog
      className="role-dialog"
      ref={dialogRef}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialogRef.current) onClose(); }}
    >
      <div className="role-dialog-card">
        <div className="role-dialog-head">
          <span className="ui-kicker">GET STARTED</span>
          <h2>Who are you signing in as?</h2>
          <button className="role-dialog-close" onClick={onClose} type="button" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="role-dialog-grid">
          {PUBLIC_SPACES.map((space) => (
            <button
              className="role-choice"
              key={space.role}
              onClick={() => onChoose(space)}
              type="button"
            >
              <span className="role-choice-icon">{ROLE_ICONS[space.role] ?? space.icon}</span>
              <span className="role-choice-body">
                <strong>{space.label}</strong>
                <span>{space.description}</span>
              </span>
              {space.selfService && <span className="ui-chip ui-chip--brand">Sign up</span>}
              {!space.selfService && <span className="ui-chip">Invite only</span>}
              <ArrowRight className="role-choice-arrow" size={16} />
            </button>
          ))}
        </div>

        <p className="role-dialog-foot">
          <Compass size={14} /> Already have an account? Pick your workspace above.
          Not a candidate? Staff access is provisioned by your organisation.
        </p>
      </div>
    </dialog>
  );
}
