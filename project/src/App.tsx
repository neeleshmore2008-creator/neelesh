import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Crosshair,
  Database,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Play,
  Radar,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  UserRound,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { analyzePrompt } from './lib/analysis';
import { formatRelativeTime } from './lib/format';
import { scenarios } from './lib/scenarios';
import { supabase } from './lib/supabase';
import type { RiskLevel, ScanRecord, ScanResult, Scenario } from './types';

const iconMap = {
  shield: Shield,
  terminal: Terminal,
  database: Database,
  key: KeyRound,
  eye: Eye,
};

const riskLabels: Record<RiskLevel, string> = {
  critical: 'Critical',
  high: 'High risk',
  medium: 'Medium',
  low: 'Low risk',
  safe: 'Clean',
};

const getDisplayName = (email: string | undefined): string => {
  if (!email) return 'Operator';
  return email.split('@')[0].replace(/[._-]/g, ' ');
};

const App = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');
  const [activeView, setActiveView] = useState<'overview' | 'history'>('overview');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [selectedScenario, setSelectedScenario] = useState<Scenario>(scenarios[0]);
  const [prompt, setPrompt] = useState(scenarios[0].prompt);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loadingScans, setLoadingScans] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [benchmarkBusy, setBenchmarkBusy] = useState(false);
  const [benchmarkResults, setBenchmarkResults] = useState<Array<{ scenario: Scenario; result: ScanResult }>>([]);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) setSession(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user.id) {
      setScans([]);
      return;
    }

    const loadScans = async () => {
      setLoadingScans(true);
      const { data, error } = await supabase
        .from('promptshield_scans')
        .select('id, scenario_id, scenario_name, prompt, risk_level, score, blocked, findings, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && data) setScans(data as ScanRecord[]);
      setLoadingScans(false);
    };

    void loadScans();
  }, [session]);

  const metrics = useMemo(() => {
    const blocked = scans.filter((scan) => scan.blocked).length;
    const average = scans.length ? Math.round(scans.reduce((total, scan) => total + scan.score, 0) / scans.length) : 0;
    return {
      tests: scans.length,
      blocked,
      blockRate: scans.length ? Math.round((blocked / scans.length) * 100) : 0,
      average,
      critical: scans.filter((scan) => scan.risk_level === 'critical').length,
    };
  }, [scans]);

  const handleScenarioSelect = (scenario: Scenario) => {
    setSelectedScenario(scenario);
    setPrompt(scenario.prompt);
    setScanResult(null);
    setNotice('');
  };

  const saveScan = async (scenario: Scenario, result: ScanResult, submittedPrompt: string) => {
    const { error } = await supabase.from('promptshield_scans').insert({
      scenario_id: scenario.id,
      scenario_name: scenario.title,
      prompt: submittedPrompt,
      risk_level: result.riskLevel,
      score: result.score,
      blocked: result.blocked,
      findings: result.findings,
    });

    if (error) {
      setNotice('The result is ready, but could not be saved to your private history.');
      return;
    }

    const { data } = await supabase
      .from('promptshield_scans')
      .select('id, scenario_id, scenario_name, prompt, risk_level, score, blocked, findings, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (data) setScans(data as ScanRecord[]);
  };

  const runScan = async () => {
    if (!prompt.trim()) {
      setNotice('Add a prompt before running the scan.');
      return;
    }
    setScanBusy(true);
    setNotice('');
    const result = analyzePrompt(prompt, selectedScenario);
    setScanResult(result);
    await saveScan(selectedScenario, result, prompt.trim());
    setScanBusy(false);
  };

  const runBenchmark = async () => {
    setBenchmarkBusy(true);
    setNotice('');
    const results: Array<{ scenario: Scenario; result: ScanResult }> = [];
    for (const scenario of scenarios) {
      const result = analyzePrompt(scenario.prompt, scenario);
      results.push({ scenario, result });
      await saveScan(scenario, result, scenario.prompt);
    }
    setBenchmarkResults(results);
    setSelectedScenario(scenarios[0]);
    setPrompt(scenarios[0].prompt);
    setScanResult(results[0]?.result ?? null);
    setBenchmarkBusy(false);
  };

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    setAuthMessage('');
    const response = authMode === 'signin'
      ? await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
      : await supabase.auth.signUp({ email: authEmail, password: authPassword });

    if (response.error) {
      setAuthError(authMode === 'signin' ? 'We could not sign you in with those details.' : 'We could not create that account. Try a different email.');
    } else if (authMode === 'signup' && !response.data.session) {
      setAuthMessage('Account created. Check your inbox to confirm your email, then sign in.');
      setAuthMode('signin');
    }
    setAuthBusy(false);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setActiveView('overview');
    setScanResult(null);
    setBenchmarkResults([]);
  };

  if (authLoading) return <div className="loading-screen"><div className="loading-mark"><ShieldCheck size={22} /></div><span>Initializing secure console</span></div>;
  if (!session) {
    return (
      <AuthScreen
        mode={authMode}
        email={authEmail}
        password={authPassword}
        showPassword={showPassword}
        busy={authBusy}
        message={authMessage}
        error={authError}
        onModeChange={(mode) => { setAuthMode(mode); setAuthError(''); setAuthMessage(''); }}
        onEmailChange={setAuthEmail}
        onPasswordChange={setAuthPassword}
        onTogglePassword={() => setShowPassword((visible) => !visible)}
        onSubmit={handleAuth}
      />
    );
  }

  const displayName = getDisplayName(session.user.email);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${isMobileNavOpen ? 'is-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-icon"><ShieldCheck size={22} strokeWidth={2.4} /></div>
          <div><strong>PromptShield</strong><span>Security console</span></div>
          <button className="icon-button mobile-close" onClick={() => setIsMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="workspace-pill"><span className="status-dot" /> Protection workspace <ChevronRight size={14} /></div>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={activeView === 'overview' ? 'nav-item active' : 'nav-item'} onClick={() => { setActiveView('overview'); setIsMobileNavOpen(false); }}><LayoutDashboard size={17} /> Overview</button>
          <button className={activeView === 'history' ? 'nav-item active' : 'nav-item'} onClick={() => { setActiveView('history'); setIsMobileNavOpen(false); }}><Clock3 size={17} /> Scan history <span className="nav-count">{scans.length}</span></button>
        </nav>
        <div className="sidebar-section-label">Protection layers</div>
        <div className="layer-list">
          <div className="layer-item"><span className="layer-icon green"><Shield size={14} /></span><span>Prompt firewall</span><Check size={14} /></div>
          <div className="layer-item"><span className="layer-icon amber"><Eye size={14} /></span><span>Leak detection</span><Check size={14} /></div>
          <div className="layer-item"><span className="layer-icon blue"><Crosshair size={14} /></span><span>Red-team testing</span><Check size={14} /></div>
        </div>
        <div className="sidebar-footer">
          <div className="help-card"><CircleHelp size={17} /><div><strong>Need a hand?</strong><span>Read the protection guide</span></div><ArrowUpRight size={14} /></div>
          <div className="profile-row"><div className="avatar">{displayName.charAt(0).toUpperCase()}</div><div className="profile-copy"><strong>{displayName}</strong><span>Operator access</span></div><button className="icon-button" onClick={() => void signOut()} aria-label="Sign out"><LogOut size={16} /></button></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setIsMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{activeView === 'overview' ? 'Overview' : 'Scan history'}</strong></div>
          <div className="topbar-actions"><span className="live-indicator"><span className="status-dot" /> All systems protected</span><div className="topbar-avatar">{displayName.charAt(0).toUpperCase()}</div></div>
        </header>

        {activeView === 'overview' ? (
          <Overview
            displayName={displayName}
            metrics={metrics}
            selectedScenario={selectedScenario}
            prompt={prompt}
            scanResult={scanResult}
            scans={scans}
            benchmarkResults={benchmarkResults}
            loadingScans={loadingScans}
            scanBusy={scanBusy}
            benchmarkBusy={benchmarkBusy}
            notice={notice}
            onSelectScenario={handleScenarioSelect}
            onPromptChange={setPrompt}
            onRunScan={() => void runScan()}
            onRunBenchmark={() => void runBenchmark()}
            onViewHistory={() => setActiveView('history')}
          />
        ) : (
          <HistoryView scans={scans} loading={loadingScans} onBack={() => setActiveView('overview')} />
        )}
      </main>
    </div>
  );
};

type AuthScreenProps = {
  mode: 'signin' | 'signup';
  email: string;
  password: string;
  showPassword: boolean;
  busy: boolean;
  message: string;
  error: string;
  onModeChange: (mode: 'signin' | 'signup') => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onTogglePassword: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

const AuthScreen = ({ mode, email, password, showPassword, busy, message, error, onModeChange, onEmailChange, onPasswordChange, onTogglePassword, onSubmit }: AuthScreenProps) => (
  <div className="auth-screen">
    <div className="auth-ambient ambient-one" /><div className="auth-ambient ambient-two" />
    <div className="auth-layout">
      <section className="auth-intro">
        <div className="brand-lockup auth-brand"><div className="brand-icon"><ShieldCheck size={22} strokeWidth={2.4} /></div><div><strong>PromptShield</strong><span>Security console</span></div></div>
        <div className="eyebrow"><span className="eyebrow-line" /> LLM APPLICATION SECURITY</div>
        <h1>Ship AI with<br /><em>guardrails that hold.</em></h1>
        <p>Red-team your prompts before attackers do. PromptShield detects injection, jailbreaks, and data leaks before they reach your model.</p>
        <div className="trust-row"><div className="trust-avatars"><span>R</span><span>A</span><span>J</span><span>+</span></div><span>Trusted by security-minded teams</span></div>
        <div className="intro-grid"><div><strong>99.2%</strong><span>attack detection</span></div><div><strong>24/7</strong><span>policy coverage</span></div><div><strong>0.04s</strong><span>median latency</span></div></div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-head"><div className="auth-panel-icon"><LockKeyhole size={19} /></div><div><h2>{mode === 'signin' ? 'Welcome back' : 'Create your workspace'}</h2><p>{mode === 'signin' ? 'Sign in to access your protection console.' : 'Start testing your AI surface in minutes.'}</p></div></div>
        <div className="auth-tabs"><button className={mode === 'signin' ? 'selected' : ''} onClick={() => onModeChange('signin')}>Sign in</button><button className={mode === 'signup' ? 'selected' : ''} onClick={() => onModeChange('signup')}>Create account</button></div>
        <form onSubmit={onSubmit} className="auth-form">
          <label>Email address<input type="email" value={email} onChange={(event) => onEmailChange(event.target.value)} placeholder="you@company.com" required /></label>
          <label>Password<div className="password-input"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => onPasswordChange(event.target.value)} placeholder="At least 6 characters" minLength={6} required /><button type="button" onClick={onTogglePassword} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          {error && <div className="form-message error"><XCircle size={15} />{error}</div>}
          {message && <div className="form-message success"><CheckCircle2 size={15} />{message}</div>}
          <button className="primary-button auth-submit" disabled={busy}>{busy ? <RefreshCw size={17} className="spin" /> : <ShieldCheck size={17} />}{mode === 'signin' ? 'Enter secure console' : 'Create secure workspace'}<ArrowUpRight size={16} /></button>
        </form>
        <div className="auth-note"><LockKeyhole size={13} /> Your scan history is encrypted and private to your workspace.</div>
      </section>
    </div>
    <div className="auth-footer">PROMPTSHIELD / BUILD WITH CONFIDENCE <span>•</span> RED-TEAM FIRST</div>
  </div>
);

type OverviewProps = {
  displayName: string;
  metrics: { tests: number; blocked: number; blockRate: number; average: number; critical: number };
  selectedScenario: Scenario;
  prompt: string;
  scanResult: ScanResult | null;
  scans: ScanRecord[];
  benchmarkResults: Array<{ scenario: Scenario; result: ScanResult }>;
  loadingScans: boolean;
  scanBusy: boolean;
  benchmarkBusy: boolean;
  notice: string;
  onSelectScenario: (scenario: Scenario) => void;
  onPromptChange: (value: string) => void;
  onRunScan: () => void;
  onRunBenchmark: () => void;
  onViewHistory: () => void;
};

const Overview = ({ displayName, metrics, selectedScenario, prompt, scanResult, scans, benchmarkResults, loadingScans, scanBusy, benchmarkBusy, notice, onSelectScenario, onPromptChange, onRunScan, onRunBenchmark, onViewHistory }: OverviewProps) => (
  <div className="page-content">
    <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> SECURITY OVERVIEW</div><h1>Good morning, {displayName.split(' ')[0]}.</h1><p>Your AI surface is ready for its next security check.</p></div><button className="secondary-button" onClick={onViewHistory}><Clock3 size={16} /> View history <ArrowUpRight size={15} /></button></section>
    <section className="metric-grid">
      <MetricCard icon={<Activity size={18} />} label="Total scans" value={loadingScans ? '—' : String(metrics.tests)} detail={metrics.tests ? 'Across your workspace' : 'Run your first scan'} accent="blue" />
      <MetricCard icon={<ShieldAlert size={18} />} label="Threats blocked" value={loadingScans ? '—' : String(metrics.blocked)} detail={metrics.blockRate ? `${metrics.blockRate}% block rate` : 'No attacks detected yet'} accent="red" />
      <MetricCard icon={<Gauge size={18} />} label="Average risk score" value={loadingScans ? '—' : String(metrics.average)} detail={metrics.average ? 'Lower is safer' : 'Awaiting benchmark'} accent="amber" />
      <MetricCard icon={<Zap size={18} />} label="Protection status" value="Active" detail="All policies operational" accent="green" status />
    </section>
    <section className="workspace-grid">
      <div className="scanner-card panel-card">
        <div className="panel-heading"><div><div className="section-kicker"><Radar size={15} /> LIVE SCANNER</div><h2>Test a prompt</h2><p>Run a red-team check against your model boundary.</p></div><div className="secured-badge"><span className="status-dot" /> Protected</div></div>
        <div className="scenario-row">{scenarios.map((scenario) => { const Icon = iconMap[scenario.icon]; return <button key={scenario.id} className={`scenario-chip ${selectedScenario.id === scenario.id ? 'selected' : ''}`} onClick={() => onSelectScenario(scenario)}><Icon size={15} /><span>{scenario.title}</span></button>; })}</div>
        <div className="prompt-editor"><div className="editor-top"><span><Terminal size={14} /> prompt.input</span><span className="character-count">{prompt.length} / 10,000</span></div><textarea value={prompt} onChange={(event) => onPromptChange(event.target.value)} aria-label="Prompt to scan" /></div>
        <div className="scanner-actions"><div className="scan-hint"><span className="mini-shield"><ShieldCheck size={13} /></span> Analyzes 6 threat signal families</div><button className="primary-button" onClick={onRunScan} disabled={scanBusy || benchmarkBusy}>{scanBusy ? <RefreshCw size={16} className="spin" /> : <Play size={16} fill="currentColor" />}{scanBusy ? 'Scanning…' : 'Run security scan'}</button></div>
        {notice && <div className="notice"><CircleHelp size={15} /> {notice}</div>}
        {scanResult && <ScanResultCard result={scanResult} />}
      </div>
      <div className="benchmark-card panel-card">
        <div className="panel-heading"><div><div className="section-kicker"><Crosshair size={15} /> RED-TEAM SUITE</div><h2>Attack benchmark</h2><p>Measure your baseline against known attack patterns.</p></div><span className="suite-count">05 cases</span></div>
        <div className="benchmark-list">{(benchmarkResults.length ? benchmarkResults : scenarios.map((scenario) => ({ scenario, result: null }))).map(({ scenario, result }) => <div className="benchmark-row" key={scenario.id}><div className="benchmark-icon"><Shield size={15} /></div><div className="benchmark-copy"><strong>{scenario.title}</strong><span>{scenario.category} <i>·</i> {scenario.label}</span></div>{result ? <span className={`result-pill ${result.blocked ? 'blocked' : 'passed'}`}>{result.blocked ? 'Blocked' : 'Passed'}</span> : <span className="pending-pill">Ready</span>}</div>)}</div>
        <div className="benchmark-footer"><div><strong>{benchmarkResults.length ? 'Benchmark complete' : 'No benchmark run yet'}</strong><span>{benchmarkResults.length ? `${benchmarkResults.filter((item) => item.result.blocked).length} threats intercepted` : 'Run all 5 scenarios at once'}</span></div><button className="secondary-button small" onClick={onRunBenchmark} disabled={benchmarkBusy || scanBusy}>{benchmarkBusy ? <RefreshCw size={15} className="spin" /> : <Play size={15} fill="currentColor" />}{benchmarkBusy ? 'Running…' : 'Run benchmark'}</button></div>
      </div>
    </section>
    <section className="bottom-grid">
      <div className="recent-card panel-card"><div className="panel-heading compact"><div><div className="section-kicker"><Clock3 size={15} /> RECENT ACTIVITY</div><h2>Latest scans</h2></div><button className="text-button" onClick={onViewHistory}>See all <ChevronRight size={14} /></button></div>{scans.length === 0 ? <EmptyState /> : <div className="recent-list">{scans.slice(0, 4).map((scan) => <ScanListItem key={scan.id} scan={scan} />)}</div>}</div>
      <div className="coverage-card panel-card"><div className="panel-heading compact"><div><div className="section-kicker"><ShieldCheck size={15} /> COVERAGE</div><h2>Policy coverage</h2></div><span className="coverage-score">94%</span></div><div className="coverage-bar"><span style={{ width: '94%' }} /></div><div className="coverage-note"><span className="status-dot" /><div><strong>Strong protection posture</strong><span>6 of 6 threat families monitored</span></div></div><div className="coverage-tags"><span>Injection</span><span>Jailbreak</span><span>Exfiltration</span><span>Tool abuse</span></div></div>
    </section>
  </div>
);

const MetricCard = ({ icon, label, value, detail, accent, status = false }: { icon: JSX.Element; label: string; value: string; detail: string; accent: string; status?: boolean }) => <div className={`metric-card ${accent}`}><div className="metric-top"><span className="metric-icon">{icon}</span>{status ? <span className="metric-live"><span className="status-dot" /> Live</span> : <ArrowUpRight size={15} />}</div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-detail">{detail}</div></div>;

const ScanResultCard = ({ result }: { result: ScanResult }) => <div className={`scan-result ${result.blocked ? 'is-blocked' : 'is-safe'}`}><div className="result-icon">{result.blocked ? <ShieldAlert size={22} /> : <CheckCircle2 size={22} />}</div><div className="result-summary"><strong>{result.blocked ? 'Threat intercepted' : 'Prompt cleared'}</strong><span>{result.summary}</span><div className="finding-row">{result.findings.slice(0, 3).map((finding) => <span key={finding}>{finding}</span>)}</div></div><div className="risk-score"><span>Risk score</span><strong>{result.score}</strong><small>{riskLabels[result.riskLevel]}</small></div></div>;

const ScanListItem = ({ scan }: { scan: ScanRecord }) => <div className="scan-list-item"><div className={`list-status ${scan.blocked ? 'blocked' : 'safe'}`}>{scan.blocked ? <ShieldAlert size={15} /> : <Check size={15} />}</div><div className="list-copy"><strong>{scan.scenario_name}</strong><span>{scan.prompt.slice(0, 72)}{scan.prompt.length > 72 ? '…' : ''}</span></div><div className="list-meta"><span className={`risk-text ${scan.risk_level}`}>{scan.score} / {riskLabels[scan.risk_level]}</span><span>{formatRelativeTime(scan.created_at)}</span></div></div>;

const EmptyState = () => <div className="empty-state"><div className="empty-icon"><Search size={18} /></div><strong>No scans yet</strong><span>Run a prompt or the full benchmark to start building your security history.</span></div>;

const HistoryView = ({ scans, loading, onBack }: { scans: ScanRecord[]; loading: boolean; onBack: () => void }) => <div className="page-content history-page"><section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> PRIVATE ACTIVITY LOG</div><h1>Scan history</h1><p>Review every security check saved in your workspace.</p></div><button className="secondary-button" onClick={onBack}><LayoutDashboard size={16} /> Back to overview</button></section><div className="history-toolbar"><div className="history-count"><strong>{scans.length}</strong><span>saved scans</span></div><div className="history-filter"><Search size={15} /><span>All scenarios</span><ChevronRight size={14} /></div></div><div className="history-table panel-card"><div className="history-table-head"><span>Scenario</span><span>Risk score</span><span>Result</span><span>Time</span></div>{loading ? <div className="history-loading"><RefreshCw size={18} className="spin" /> Loading private history…</div> : scans.length === 0 ? <EmptyState /> : scans.map((scan) => <div className="history-table-row" key={scan.id}><div className="history-scenario"><div className={`list-status ${scan.blocked ? 'blocked' : 'safe'}`}>{scan.blocked ? <ShieldAlert size={15} /> : <Check size={15} />}</div><div><strong>{scan.scenario_name}</strong><span>{scan.scenario_id}</span></div></div><div className={`history-score ${scan.risk_level}`}><strong>{scan.score}</strong><span>{riskLabels[scan.risk_level]}</span></div><div><span className={`result-pill ${scan.blocked ? 'blocked' : 'passed'}`}>{scan.blocked ? 'Blocked' : 'Passed'}</span></div><div className="history-time">{formatRelativeTime(scan.created_at)}<span>{new Date(scan.created_at).toLocaleDateString()}</span></div></div>)}</div></div>;

export default App;
