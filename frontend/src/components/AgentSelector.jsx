import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AgentIcon, getAgentAccentClass } from './AgentIcon';

export function AgentSelector({
  agents,
  activeAgentId,
  onSelectAgent,
  agentCounts = {},
  compact = false,
  upward = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const activeAgent = agents.find((a) => a.id === activeAgentId) || agents[0];

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!activeAgent) return null;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm shadow-xs'
        }`}
        aria-label="Select AI agent"
      >
        <span className={`p-1 rounded-full border ${getAgentAccentClass(activeAgent.accent)}`}>
          <AgentIcon icon={activeAgent.icon} className="w-3.5 h-3.5" />
        </span>
        <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
          {activeAgent.name}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl p-1.5 ${
            upward ? 'bottom-full mb-2 left-0' : 'top-full mt-2 left-1/2 -translate-x-1/2 md:left-0 md:translate-x-0'
          }`}
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Switch Agent (isolated context)
          </div>
          {agents.map((agent) => {
            const isSelected = agent.id === activeAgentId;
            const msgCount = agentCounts[agent.id] || 0;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => {
                  onSelectAgent(agent.id);
                  setOpen(false);
                }}
                className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent-soft)]'
                    : 'hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <span className={`mt-0.5 p-1.5 rounded-lg border ${getAgentAccentClass(agent.accent)}`}>
                  <AgentIcon icon={agent.icon} className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {agent.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msgCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                          {msgCount}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                    {agent.role}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
