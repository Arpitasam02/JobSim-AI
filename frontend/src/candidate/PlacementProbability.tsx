import { useEffect, useState } from 'react';
import { ArrowRight, LoaderCircle, Sparkles, Target } from 'lucide-react';
import { api, describeError } from '../shared/client';
import { Alert, Empty, Loading, Meter, Panel } from '../shared/ui';

type Factor = { key: 'resume' | 'roleFit' | 'assessments' | 'interviews' | 'profile'; label: string; score: number; impact: number; reason: string };
type Result = { probability: number | null; confidence: string; dataPoints: number; weightedScore: number | null; factors: Factor[] };
type Snapshot = Result & { role: { id: string; name: string } | null; components: Record<string, number | null> };

const scenarioOverrides = {
  stretch: { assessments: 85, interviews: 80 },
  launch: { resume: 90, roleFit: 90, assessments: 90, interviews: 90, profile: 90 },
} as const;

const nextMoves: Record<Factor['key'], { title: string; section: string }> = {
  resume: { title: 'Sharpen one project story', section: 'My resume' },
  roleFit: { title: 'Close a must-have skill gap', section: 'Skill roadmap' },
  assessments: { title: 'Try a timed assessment', section: 'Mock tests' },
  interviews: { title: 'Rehearse one role-specific answer', section: 'Mock interviews' },
  profile: { title: 'Complete your candidate profile', section: 'My resume' },
};

export default function PlacementProbability({ onNavigate }: { onNavigate: (section: string) => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [summary, setSummary] = useState<Result | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [scenario, setScenario] = useState<keyof typeof scenarioOverrides | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<Snapshot>('/api/v1/me/placement-probability')
      .then((result) => {
        if (!active) return;
        setSnapshot(result);
        setSummary({ ...result, probability: result.probability === null ? null : Number(result.probability) });
      })
      .catch((cause) => { if (active) setError(describeError(cause, 'Placement probability could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function simulate(key: keyof typeof scenarioOverrides) {
    setBusy(true);
    setError('');
    setScenario(key);
    try {
      const result = await api<{ after: Result; delta: number }>('/api/v1/me/placement-probability/simulate', {
        method: 'POST',
        body: scenarioOverrides[key],
      });
      setSummary(result.after);
      setDelta(Number(result.delta));
    } catch (cause) {
      setError(describeError(cause, 'That scenario could not be simulated.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Calculating your estimate" />;

  const weakest = summary?.factors.length
    ? summary.factors.reduce((low, factor) => (factor.score < low.score ? factor : low))
    : null;

  return (
    <section className="ui-stack" style={{ gap: 20 }}>
      <header>
        <div className="ui-kicker">RULE-BASED PLACEMENT ESTIMATE</div>
        <h1 style={{ margin: '6px 0 4px', fontFamily: 'Manrope, sans-serif', fontSize: 'var(--text-lg)' }}>
          {snapshot?.role ? `Shortlist outlook · ${snapshot.role.name}` : 'Shortlist outlook'}
        </h1>
        <p className="ui-muted" style={{ margin: 0, maxWidth: '70ch' }}>
          A practice estimate built only from your own artefacts — resume, role fit, tests, interviews and profile. It is not a hiring prediction.
        </p>
      </header>

      {error && <Alert tone="error" title="Something went wrong" onRetry={() => window.location.reload()}>{error}</Alert>}

      <div className="ui-grid ui-grid--narrow">
        <Panel title="Your estimate" kicker="Signal strength">
          <div className="ui-inline" style={{ justifyContent: 'center', gap: 24, flexWrap: 'wrap' }}>
            <div className="goal-ring" style={{ '--value': summary?.probability ?? 0 } as React.CSSProperties}>
              <div>
                {summary?.probability ?? '—'}
                <small>{summary?.probability !== null && summary?.probability !== undefined ? '%' : 'no data'}</small>
              </div>
            </div>
            <div className="ui-stack" style={{ gap: 6 }}>
              <span className={`ui-chip ${summary?.dataPoints && summary.dataPoints >= 3 ? 'ui-chip--brand' : 'ui-chip--accent'}`}>{summary?.confidence ?? 'Low'} confidence</span>
              <span className="ui-muted" style={{ fontSize: 'var(--text-sm)' }}>{summary?.dataPoints ?? 0} of 5 signals available</span>
              {delta !== null && <span className="ui-chip ui-chip--info">{delta >= 0 ? '+' : ''}{delta.toFixed(1)} pts from scenario</span>}
            </div>
          </div>
          <div className="ui-divider" />
          <div className="ui-toolbar" style={{ gap: 8 }}>
            {(Object.keys(scenarioOverrides) as Array<keyof typeof scenarioOverrides>).map((key) => (
              <button
                key={key}
                className={`ui-btn ui-btn--sm ${scenario === key ? 'ui-btn--primary' : 'ui-btn--ghost'}`}
                disabled={busy || !snapshot?.dataPoints}
                onClick={() => { void simulate(key); }}
                type="button"
              >
                {busy && scenario === key ? <LoaderCircle className="spinner" size={14} /> : <Sparkles size={14} />}
                {key === 'stretch' ? 'If tests improve' : 'If everything lands'}
              </button>
            ))}
          </div>
          {snapshot?.dataPoints === 0 && (
            <p className="ui-muted" style={{ fontSize: 'var(--text-sm)', marginTop: 10 }}>
              No scores yet. Run a resume analysis, mock assessment or interview to start the estimate. It stays empty rather than showing a made-up number.
            </p>
          )}
        </Panel>

        <Panel title="What moves the number" kicker="Factor breakdown">
          {(summary?.factors ?? []).length === 0 ? <Empty title="No factors yet">Complete an activity to create the first signal.</Empty> : (
            <div className="ui-stack" style={{ gap: 16 }}>
              {summary!.factors.map((factor) => (
                <div key={factor.key}>
                  <div className="ui-progress-label"><span>{factor.label}</span><span>{factor.score}%</span></div>
                  <Meter value={factor.score} accent={factor.key === 'roleFit'} />
                  <p className="ui-muted" style={{ fontSize: 'var(--text-xs)', margin: '4px 0 0' }}>{factor.reason}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {weakest && (
        <Panel title="The fastest way to raise it" kicker={`Weakest signal · ${weakest.label}`}>
          <div className="ui-inline" style={{ justifyContent: 'space-between', gap: 16 }}>
            <div className="ui-inline"><Target size={18} color="var(--brand-500)" /><strong>{nextMoves[weakest.key].title}</strong></div>
            <button className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => onNavigate(nextMoves[weakest.key].section)} type="button">
              Go there <ArrowRight size={14} />
            </button>
          </div>
        </Panel>
      )}
    </section>
  );
}
