import { CheckCircle2, Columns2, RefreshCw, Volume2, X, XCircle } from 'lucide-react';

export function SettingsModal({
  isOpen,
  onClose,
  health,
  onRefreshHealth,
  ttsEnabled,
  onToggleTts,
  compareMode,
  onToggleCompareMode,
  agents,
  compareAgentIds,
  onToggleCompareAgent,
}) {
  if (!isOpen) return null;

  const providers = health?.providers || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Settings & Provider Status
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-4 h-4 text-[var(--accent)]" />
              <div>
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  Voice output (TTS)
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Read completed agent replies aloud
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTts}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                ttsEnabled ? 'bg-[var(--accent)]' : 'bg-neutral-400/40'
              }`}
              aria-label="Toggle text-to-speech"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  ttsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Columns2 className="w-4 h-4 text-[var(--accent)]" />
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    Compare Mode
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Query multiple agents side by side
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleCompareMode}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  compareMode ? 'bg-[var(--accent)]' : 'bg-neutral-400/40'
                }`}
                aria-label="Toggle compare mode"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    compareMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {compareMode && (
              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                {agents.map((agent) => {
                  const active = compareAgentIds.includes(agent.id);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => onToggleCompareAgent(agent.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-medium'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {agent.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              API Configuration
            </span>
            <button
              type="button"
              onClick={onRefreshHealth}
              className="flex items-center gap-1 text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh
            </button>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
            {['groq', 'openrouter', 'gemini'].map((name) => {
              const configured = providers[name]?.configured;
              return (
                <div
                  key={name}
                  className="px-3 py-2.5 bg-[var(--bg-secondary)]/50 flex items-center justify-between text-sm"
                >
                  <span className="capitalize font-medium text-[var(--text-primary)]">
                    {name === 'groq' ? 'Groq (Chat + Whisper STT)' : name}
                  </span>
                  {configured ? (
                    <span className="flex items-center gap-1 text-xs text-emerald-500 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Configured
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-amber-500 font-medium">
                      <XCircle className="w-3.5 h-3.5" />
                      Missing key
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Active database:{' '}
            <strong className="text-[var(--text-primary)]">
              {health?.database?.backend === 'postgresql' ? 'PostgreSQL' : 'SQLite'}
            </strong>
            {health?.database?.connected === false ? ' (disconnected)' : ''}. Configure keys and{' '}
            <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)]">DATABASE_URL</code> in{' '}
            <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)]">.env</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
