import { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Check, ChevronDown, Cpu, Eye, Sparkles } from 'lucide-react';

export function ModelSelector({
  models,
  selectedModel,
  onSelectModel,
  activeAgent,
  activeStreamMeta,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const displayModel =
    activeStreamMeta?.model ||
    selectedModel?.model ||
    activeAgent?.primary_model ||
    'Auto';
  const displayProvider =
    activeStreamMeta?.provider ||
    selectedModel?.provider ||
    activeAgent?.primary_provider ||
    'auto';

  const shortModel =
    displayModel.length > 26 ? `${displayModel.slice(0, 24)}…` : displayModel;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
          activeStreamMeta?.fallback_used
            ? 'bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400'
            : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-primary)]'
        }`}
        title={
          activeStreamMeta?.fallback_reason
            ? `Auto-switched: ${activeStreamMeta.fallback_reason}`
            : `Model: ${displayProvider} / ${displayModel}`
        }
        aria-label="Select LLM model"
      >
        {activeStreamMeta?.fallback_used ? (
          <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        ) : (
          <Cpu className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        )}
        <span className="hidden sm:inline capitalize font-medium opacity-75">
          {selectedModel ? displayProvider : 'Auto'}
        </span>
        <span className="hidden md:inline text-[var(--text-secondary)]">·</span>
        <span className="hidden md:inline font-medium truncate max-w-44">
          {shortModel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-80 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl p-1.5">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Model Selection (Auto-switches on failure)
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectModel(null);
              setOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
              !selectedModel ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-secondary)]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  Auto (Agent default)
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  Uses {activeAgent?.primary_model || 'primary model'} with smart fallback
                </div>
              </div>
            </div>
            {!selectedModel && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
          </button>

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <div className="max-h-64 overflow-y-auto space-y-0.5">
            {models.map((item) => {
              const isSelected = selectedModel?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.configured}
                  onClick={() => {
                    onSelectModel(item);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                    !item.configured
                      ? 'opacity-45 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[var(--accent-soft)] cursor-pointer'
                      : 'hover:bg-[var(--bg-secondary)] cursor-pointer'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          item.configured ? 'bg-emerald-500' : 'bg-neutral-400'
                        }`}
                      />
                      <span className="text-[11px] uppercase font-semibold text-[var(--text-secondary)]">
                        {item.provider}
                      </span>
                      {item.supports_vision && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <Eye className="w-2.5 h-2.5" />
                          Vision
                        </span>
                      )}
                      {item.badge && !item.supports_vision && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate mt-0.5">
                      {item.label}
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
