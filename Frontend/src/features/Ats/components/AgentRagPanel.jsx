import { useCallback, useEffect, useState } from 'react';
import StatusPill from '../../../components/StatusPill';
import { useRealtimeEvents } from '../../../hooks/useRealtimeEvents';
import { atsApi } from '../ats.api';

export default function AgentRagPanel() {
  const [goal, setGoal] = useState('React Full Stack Engineer');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [autoSave, setAutoSave] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);
  const [agentSteps, setAgentSteps] = useState([]);
  const [agentResult, setAgentResult] = useState(null);
  const [agentError, setAgentError] = useState('');

  const [ragStats, setRagStats] = useState({ totalChunks: 0, dimensions: 256, provider: 'local-tfidf-256' });
  const [ragQuery, setRagQuery] = useState('React Express SQLite security');
  const [ragMatches, setRagMatches] = useState([]);
  const [ragBusy, setRagBusy] = useState(false);
  const [ragMsg, setRagMsg] = useState('');

  const [evalReport, setEvalReport] = useState(null);
  const [ftMsg, setFtMsg] = useState('');

  const handleWsEvent = useCallback((msg) => {
    if (msg.event === 'agent:step' && msg.data) {
      setAgentSteps((prev) => {
        if (prev.some((s) => s.step === msg.data.step && s.tool === msg.data.tool)) return prev;
        return [...prev, msg.data];
      });
    }
  }, []);

  const { status: wsStatus } = useRealtimeEvents(handleWsEvent, true);

  useEffect(() => {
    atsApi.getRagStats().then((res) => {
      if (res.ok && res.data) setRagStats(res.data);
    });
    atsApi.getFinetuneEval().then((res) => {
      if (res.ok && res.data) setEvalReport(res.data);
    });
  }, []);

  const handleRunAgent = async (e) => {
    e.preventDefault();
    setAgentError('');
    setAgentSteps([]);
    setAgentResult(null);
    setRunningAgent(true);
    const res = await atsApi.runAgent({ goal: goal.trim(), remoteOnly, autoSave, topMatches: 3 });
    setRunningAgent(false);
    if (!res.ok) {
      setAgentError(res.error || 'Agent run failed.');
      return;
    }
    setAgentResult(res.data);
    if (Array.isArray(res.data?.steps)) setAgentSteps(res.data.steps);
  };

  const handleIndexProfile = async () => {
    setRagBusy(true);
    setRagMsg('');
    const res = await atsApi.indexRagDocument({ source_type: 'profile', title: 'Profile & Resume Vault' });
    setRagBusy(false);
    if (!res.ok) {
      setRagMsg(res.error || 'Indexing failed.');
      return;
    }
    if (res.data?.stats) setRagStats(res.data.stats);
    setRagMsg(`Indexed ${res.data?.indexed || 0} chunk(s) into private vector store.`);
  };

  const handleQueryRag = async (e) => {
    e.preventDefault();
    setRagBusy(true);
    setRagMsg('');
    const res = await atsApi.queryRag({ query: ragQuery.trim(), topK: 4 });
    setRagBusy(false);
    if (!res.ok) {
      setRagMsg(res.error || 'Query failed.');
      return;
    }
    setRagMatches(res.data?.matches || []);
    if (res.data?.stats) setRagStats(res.data.stats);
  };

  const handleExportJsonl = async () => {
    setFtMsg('');
    const res = await atsApi.exportFinetuneJsonl();
    if (!res.ok) {
      setFtMsg(res.error || 'Could not export JSONL dataset.');
      return;
    }
    const text = typeof res.data === 'string' ? res.data : '';
    const count = res.headers?.get('x-record-count') || '0';
    if (!text.trim()) {
      setFtMsg('Generate at least 1 ATS report first to build an SFT JSONL dataset.');
      return;
    }
    const blob = new Blob([text], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'job-grid-sft-dataset.jsonl';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFtMsg(`Exported ${count} PII-scrubbed SFT record(s).`);
  };

  return (
    <div className="space-y-6 animate-jg-in">
      {/* 1. Multi-Step AI Career Agent (Live WebSocket Stream) */}
      <section className="jg-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">AI Career Agent</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Runs allowlisted tools in sequence: <code className="font-mono">rag_retrieve → search_jobs → score_job_fit → draft_outreach → save_application</code>
            </p>
          </div>
          <StatusPill tone={wsStatus === 'connected' ? 'signal' : 'neutral'} pulse={wsStatus === 'connected'}>
            WS: {wsStatus}
          </StatusPill>
        </div>

        <form onSubmit={handleRunAgent} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Target role / stack (e.g. React Node.js Engineer)..."
              className="jg-input flex-1"
            />
            <button type="submit" disabled={runningAgent} className="jg-btn-primary px-6 text-xs">
              {runningAgent ? 'Running Agent…' : 'Run Agent →'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Remote only
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSave}
                onChange={(e) => setAutoSave(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Auto-save top match to SQLite tracker (explicit opt-in)
            </label>
          </div>
        </form>

        {agentError && (
          <div className="p-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs">
            {agentError}
          </div>
        )}

        {agentSteps.length > 0 && (
          <div className="jg-panel p-4 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-tertiary)]">
              Live Tool Execution Trace
            </div>
            <ol className="space-y-1.5 text-xs">
              {agentSteps.map((s) => (
                <li key={`${s.step}-${s.tool}`} className="flex items-start gap-2.5">
                  <span className="font-mono text-[var(--accent)] shrink-0">0{s.step}</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] shrink-0">{s.tool}</span>
                  <span className="text-[var(--text-secondary)]">{s.summary}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {Array.isArray(agentResult?.recommendations) && agentResult.recommendations.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {agentResult.recommendations.map((rec) => (
              <div key={rec.id} className="jg-panel p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill tone={rec.match_score >= 70 ? 'signal' : 'warn'}>{rec.match_score}%</StatusPill>
                    <span className="text-[10px] font-mono uppercase text-[var(--text-tertiary)]">{rec.source}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)] line-clamp-2 pt-1">{rec.title}</h3>
                  <p className="text-xs text-[var(--accent)] font-medium">{rec.company}</p>
                  <p className="text-[11px] text-[var(--text-tertiary)]">{rec.location}</p>
                </div>
                <a
                  href={rec.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="jg-btn-secondary py-1.5 text-xs w-full"
                >
                  Open Posting ↗
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Private RAG / Vector DB */}
      <section className="jg-card p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Private RAG Vector Store</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Owner-scoped 256-dim L2-normalized chunk embeddings in SQLite (mirrors <code className="font-mono">pgvector</code> schema).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill tone="accent">{ragStats.totalChunks} chunks</StatusPill>
            <button type="button" onClick={handleIndexProfile} disabled={ragBusy} className="jg-btn-secondary text-xs py-1.5 px-4">
              {ragBusy ? 'Indexing…' : 'Index Profile & Resume'}
            </button>
          </div>
        </div>

        <form onSubmit={handleQueryRag} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={ragQuery}
            onChange={(e) => setRagQuery(e.target.value)}
            placeholder="Semantic search across your resume, profile, and ATS reports..."
            className="jg-input flex-1 text-xs sm:text-sm"
          />
          <button type="submit" disabled={ragBusy} className="jg-btn-secondary px-5 text-xs">
            Retrieve Top-K
          </button>
        </form>

        {ragMsg && <p className="text-xs font-mono text-[var(--accent)]">{ragMsg}</p>}

        {ragMatches.length > 0 && (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
            {ragMatches.map((m) => (
              <div key={m.id} className="p-4 space-y-1 bg-[var(--bg-subtle)]/40">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[var(--text-primary)] font-semibold">{m.title} ({m.source_type})</span>
                  <span className="text-[var(--accent)]">score: {m.score}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{m.content}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Fine-Tuning SFT Dataset & Evaluation Harness */}
      <section className="jg-card p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">LLM Fine-Tuning Dataset &amp; Eval</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Exports PII-scrubbed chat JSONL for offline LoRA training (<code className="font-mono">Backend/ml/finetune_lora.py</code>).
            </p>
          </div>
          <button type="button" onClick={handleExportJsonl} className="jg-btn-secondary text-xs py-1.5 px-4">
            Export SFT JSONL
          </button>
        </div>

        {evalReport && (
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="jg-panel p-3">
              <div className="text-[10px] font-mono uppercase text-[var(--text-tertiary)]">Precision</div>
              <div className="text-xl font-bold font-mono">{(evalReport.precision * 100).toFixed(1)}%</div>
            </div>
            <div className="jg-panel p-3">
              <div className="text-[10px] font-mono uppercase text-[var(--text-tertiary)]">Recall</div>
              <div className="text-xl font-bold font-mono">{(evalReport.recall * 100).toFixed(1)}%</div>
            </div>
            <div className="jg-panel p-3">
              <div className="text-[10px] font-mono uppercase text-[var(--text-tertiary)]">F1 Score</div>
              <div className="text-xl font-bold font-mono text-[var(--accent)]">{(evalReport.f1 * 100).toFixed(1)}%</div>
            </div>
          </div>
        )}

        {ftMsg && <p className="text-xs font-mono text-[var(--accent)]">{ftMsg}</p>}
      </section>
    </div>
  );
}
