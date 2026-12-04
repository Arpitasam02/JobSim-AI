import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, GraduationCap,
  LoaderCircle, LogOut, Menu, Minus, Plus, Sparkles, X,
} from 'lucide-react';
import type { SessionUser } from './session';

/* ==========================================================================
   Console frame
   ========================================================================== */

/**
 * One sidebar entry. `path` is a real URL, so every screen is linkable, the
 * browser back/forward buttons work, and a refresh keeps the user where they were.
 */
export type NavItem = {
  key: string;
  path: string;
  label: string;
  icon: ReactNode;
  badge?: number | string;
  hint?: string;
  end?: boolean;
};

export type ConsoleShellProps = {
  user: SessionUser;
  productName: string;
  workspaceName: string;
  subtitle: string;
  nav: NavItem[];
  /** Path of the active screen, used for the header title and aria-current. */
  activePath: string;
  onSignOut: () => void;
  headerActions?: ReactNode;
  footNote?: ReactNode;
  children: ReactNode;
};

/**
 * One frame for every role. It replaces the previous mix of a fixed 246px
 * sidebar (candidate), a bare top bar (placement team/mentor/admin) and a top bar with
 * no navigation at all (recruiter), so all five consoles feel like one product.
 */
export function ConsoleShell({
  user, productName, workspaceName, subtitle, nav, activePath, onSignOut,
  headerActions, footNote, children,
}: ConsoleShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [fontScale, setFontScale] = useState(() => {
    const value = Number(getComputedStyle(document.documentElement).getPropertyValue('--app-font-scale').replace('px', ''));
    return Number.isFinite(value) && value > 0 ? value : 17;
  });

  useEffect(() => {
    document.documentElement.style.setProperty('--app-font-scale', `${fontScale}px`);
    try { localStorage.setItem('placeprep_font_scale', String(fontScale)); } catch { /* ignore */ }
  }, [fontScale]);

  // A missing or trailing slash would make an item never match (('/jobs/new/')
  // or ('/jobs/' are not the URLs the router serves). Normalise once here so a
  // nav item and the route that renders its screen always agree.
  const items = nav.map((item) => ({ ...item, path: item.path.replace(/\/+$/, '') || '/', end: item.end ?? true }));
  const current = items.find((item) => (item.end ? item.path === activePath : activePath === item.path || activePath.startsWith(`${item.path}/`)));

  return (
    <div className="console-shell">
      <aside className={`console-sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
        <Link className="console-brand" to={items[0]?.path ?? '/'}>
          <span className="brand-mark"><GraduationCap size={21} strokeWidth={2.2} /></span>
          <span>
            {productName}
            <small>{workspaceName}</small>
          </span>
        </Link>

        <div className="console-profile">
          <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
          <div style={{ minWidth: 0 }}>
            <strong>{user.name}</strong>
            <small title={user.email}>{user.email}</small>
          </div>
        </div>

        <nav className="console-nav">
          <div className="console-nav-label">{workspaceName}</div>
          {items.map((item) => (
            <NavLink
              key={item.key}
              className={({ isActive }) => `console-nav-item ${isActive ? 'is-active' : ''}`}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              title={item.hint}
              to={item.path}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== 0 && (
                <span className="console-nav-badge">{item.badge}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="console-sidebar-foot">
          {footNote ?? (
            <div className="console-hint">
              <strong>Tip</strong>
              Use this menu to move between your workspaces. Your progress saves automatically.
            </div>
          )}
          <button className="console-nav-item" onClick={onSignOut} type="button">
            <LogOut size={18} strokeWidth={1.8} /><span>Sign out</span>
          </button>
        </div>
      </aside>

      {menuOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setMenuOpen(false)} type="button" />}

      <div className="console-main" id="top">
        <header className="console-header">
          {/* Below 860px visual-kit.css turns the sidebar into an off-canvas
              drawer; this is the only control that opens it, so it must stay
              visible (a previous inline display:none left small screens with
              no navigation at all). */}
          <button
            className="ui-btn ui-btn--ghost ui-btn--sm console-menu-toggle"
            onClick={() => setMenuOpen(true)}
            type="button"
            aria-label="Open navigation"
            aria-expanded={menuOpen}
          >
            <Menu size={18} />
          </button>
          <div>
            <h1>{current?.label ?? 'Workspace'}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="console-header-actions">
            <div className="font-scale-control" role="group" aria-label="Text size">
              <button onClick={() => setFontScale((value) => Math.max(14, value - 1))} type="button" aria-label="Smaller text"><Minus size={13} /></button>
              <span aria-live="polite">{Math.round((fontScale / 16) * 100)}%</span>
              <button onClick={() => setFontScale((value) => Math.min(22, value + 1))} type="button" aria-label="Larger text"><Plus size={13} /></button>
            </div>
            {headerActions}
            <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={onSignOut} type="button" title="Sign out">
              <LogOut size={15} />
            </button>
          </div>
        </header>
        <div className="console-body">{children}</div>
      </div>
    </div>
  );
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

/* ==========================================================================
   Building blocks
   ========================================================================== */

export function Panel({ title, kicker, description, actions, children, soft }: {
  title?: ReactNode; kicker?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; soft?: boolean;
}) {
  return (
    <section className={`ui-panel ${soft ? 'ui-panel--soft' : ''}`}>
      {(title || actions) && (
        <div className="ui-panel-head">
          <div>
            {kicker && <div className="ui-kicker">{kicker}</div>}
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, note, tone = 'default', icon }: {
  label: string; value: ReactNode; unit?: string; note?: ReactNode; tone?: 'default' | 'brand' | 'accent' | 'dark'; icon?: ReactNode;
}) {
  return (
    <article className={`ui-stat ${tone !== 'default' ? `ui-stat--${tone}` : ''}`}>
      <div className="ui-stat-label">{icon}{label}</div>
      <div className="ui-stat-value">{value}{unit && <small>{unit}</small>}</div>
      {note && <div className="ui-stat-note">{note}</div>}
    </article>
  );
}

export function Meter({ value, accent }: { value: number; accent?: boolean }) {
  const safe = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div className={`ui-meter ${accent ? 'ui-meter--accent' : ''}`} role="progressbar" aria-valuenow={Math.round(safe)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${safe}%` }} />
    </div>
  );
}

export function Alert({ tone = 'info', title, children, onRetry }: {
  tone?: 'error' | 'warn' | 'success' | 'info'; title?: string; children: ReactNode; onRetry?: () => void;
}) {
  return (
    <div className={`ui-alert ui-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <AlertTriangle size={18} /> : tone === 'success' ? <CheckCircle2 size={18} /> : <Sparkles size={18} />}
      <div style={{ flex: 1 }}>
        {title && <strong style={{ display: 'block', marginBottom: 2 }}>{title}</strong>}
        <span>{children}</span>
      </div>
      {onRetry && <button className="ui-btn ui-btn--sm ui-btn--ghost" onClick={onRetry} type="button">Retry</button>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <Sparkles size={26} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="ui-inline ui-muted" style={{ fontSize: 'var(--text-sm)' }}>
        <LoaderCircle className="spinner" size={18} /> {label}…
      </div>
      <div className="ui-skeleton" style={{ height: 92 }} />
      <div className="ui-skeleton" style={{ height: 92, opacity: 0.7 }} />
      <div className="ui-skeleton" style={{ height: 92, opacity: 0.45 }} />
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      <div id={id}>{children}</div>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: {
  tabs: Array<{ key: T; label: string; count?: number }>; active: T; onChange: (key: T) => void;
}) {
  return (
    <div className="ui-toolbar" role="tablist" style={{ gap: 6 }}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={active === tab.key}
          className={`ui-btn ui-btn--sm ${active === tab.key ? 'ui-btn--primary' : 'ui-btn--ghost'}`}
          onClick={() => onChange(tab.key)}
          type="button"
        >
          {tab.label}{tab.count !== undefined && ` (${tab.count})`}
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, total, pageSize, onChange }: { page: number; total: number; pageSize: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="ui-inline" style={{ justifyContent: 'space-between', marginTop: 12 }}>
      <span className="ui-muted" style={{ fontSize: 'var(--text-sm)' }}>Page {page} of {pages} · {total} total</span>
      <div className="ui-inline">
        <button className="ui-btn ui-btn--ghost ui-btn--sm" disabled={page <= 1} onClick={() => onChange(page - 1)} type="button"><ArrowLeft size={14} /> Previous</button>
        <button className="ui-btn ui-btn--ghost ui-btn--sm" disabled={page >= pages} onClick={() => onChange(page + 1)} type="button">Next <ArrowRight size={14} /></button>
      </div>
    </div>
  );
}

export function Select({ value, onChange, options, ariaLabel, placeholder }: {
  value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }>; ariaLabel?: string; placeholder?: string;
}) {
  return (
    <div style={{ position: 'relative' }}>
      <select aria-label={ariaLabel} className="ui-select" style={{ appearance: 'none', paddingRight: 38 }} value={value} onChange={(event) => onChange(event.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown size={15} style={{ position: 'absolute', right: 13, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--muted-legible)' }} />
    </div>
  );
}

/* ==========================================================================
   Voice input — shared by the assistant and the search box (request #10)
   ========================================================================== */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechCtor = new () => SpeechRecognitionLike;

export function speechRecognitionAvailable() {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function useVoiceInput(onText: (text: string) => void, lang?: string) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef<SpeechRecognitionLike | null>(null);

  function start() {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Voice input is not supported in this browser. Chrome or Edge work best.');
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.lang = lang ?? navigator.language ?? 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let transcript = '';
        for (let index = 0; index < event.results.length; index += 1) {
          transcript += event.results[index][0]?.transcript ?? '';
        }
        onText(transcript.trim());
      };
      recognition.onerror = () => setError('Microphone access was blocked. Allow the microphone and try again.');
      recognition.onend = () => setListening(false);
      recognition.start();
      ref.current = recognition;
      setError('');
      setListening(true);
    } catch {
      setError('Voice input could not start. Try typing instead.');
      setListening(false);
    }
  }

  function stop() {
    ref.current?.stop();
    setListening(false);
  }

  return { listening, error, start, stop, supported: speechRecognitionAvailable(), clearError: () => setError('') };
}

export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

export function useCelebrationToast() {
  const [toast, setToast] = useState<{ id: number; text: string; points?: number } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const show = (text: string, points?: number) => setToast({ id: Date.now(), text, points });
  const node = toast ? (
    <div className="xp-toast" role="status" key={toast.id}>
      <Sparkles size={20} />
      <span>{toast.text}{toast.points ? ` · +${toast.points} XP` : ''}</span>
      <button aria-label="Dismiss" onClick={() => setToast(null)} type="button" style={{ marginLeft: 'auto', background: 'none', border: 0, color: '#fff', cursor: 'pointer' }}><X size={16} /></button>
    </div>
  ) : null;
  return { show, node };
}
