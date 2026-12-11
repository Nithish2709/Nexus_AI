import { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { AlertCircle, ArrowUpRight, Loader2, Sparkles } from 'lucide-react';
import { AgentIcon, getAgentAccentClass } from './AgentIcon';
import { MessageBubble } from './MessageBubble';

export function ChatWindow({
  agents,
  activeAgentId,
  onSelectAgent,
  messages,
  agentCounts,
  isLoadingThread,
  compareRun,
  error,
  onDismissError,
  onPromptSelect,
  onSpeak,
  isSpeaking,
}) {
  const bottomRef = useRef(null);
  const agentMap = Object.fromEntries(agents.map((a) => [a.id, a]));
  const activeAgent = agentMap[activeAgentId];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, compareRun]);

  const otherAgentsWithHistory = agents.filter(
    (a) => a.id !== activeAgentId && (agentCounts[a.id] || 0) > 0
  );

  return (
    <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-3xl mx-auto">
        {error && (
          <div className="mb-4 flex items-start justify-between gap-3 p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-500">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {otherAgentsWithHistory.length > 0 && !compareRun && (
          <div className="mb-4 flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            <span>Other agents with context in this thread:</span>
            {otherAgentsWithHistory.map((agent) => (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelectAgent(agent.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-primary)] cursor-pointer"
              >
                <AgentIcon icon={agent.icon} className="w-3 h-3" />
                <span>{agent.name}</span>
                <span className="opacity-60">({agentCounts[agent.id]})</span>
              </button>
            ))}
          </div>
        )}

        {isLoadingThread ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Loading conversation...</span>
          </div>
        ) : compareRun ? (
          <div className="space-y-4 pb-4">
            <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {compareRun.prompt}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(compareRun.panels).map((panel) => {
                const panelAgent = agentMap[panel.agent_id];
                return (
                  <div
                    key={panel.agent_id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 flex flex-col gap-3 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2">
                        <span
                          className={`p-1 rounded-lg border ${getAgentAccentClass(panelAgent?.accent)}`}
                        >
                          <AgentIcon icon={panelAgent?.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {panelAgent?.name}
                        </span>
                      </div>
                      {panel.metadata?.provider && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                          {panel.metadata.provider}
                        </span>
                      )}
                    </div>

                    {panel.error ? (
                      <div className="text-xs text-red-500">{panel.error}</div>
                    ) : panel.streaming && !panel.content ? (
                      <div className="space-y-2 animate-pulse">
                        <div className="h-3 bg-[var(--bg-secondary)] rounded w-5/6" />
                        <div className="h-3 bg-[var(--bg-secondary)] rounded w-3/4" />
                      </div>
                    ) : (
                      <div className="markdown-body text-sm text-[var(--text-primary)]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                          {panel.content || ''}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="py-10 md:py-16 flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center mb-4">
              {activeAgent ? (
                <AgentIcon icon={activeAgent.icon} className="w-6 h-6 text-[var(--accent)]" />
              ) : (
                <Sparkles className="w-6 h-6 text-[var(--accent)]" />
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              {activeAgent ? `Ask ${activeAgent.name}` : 'Where knowledge begins'}
            </h1>
            <p className="mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
              {activeAgent?.description ||
                'Select an AI specialist above, attach an image, or speak with your microphone.'}
            </p>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl text-left">
              {(activeAgent?.suggested_prompts || []).map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onPromptSelect(prompt)}
                  className="group p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] transition-all flex items-start justify-between gap-2 cursor-pointer"
                >
                  <span className="text-xs md:text-sm text-[var(--text-primary)] leading-snug">
                    {prompt}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--accent)] shrink-0 mt-0.5" />
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgent(agent.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                    agent.id === activeAgentId
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <AgentIcon icon={agent.icon} className="w-3.5 h-3.5" />
                  <span>{agent.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                agent={agentMap[msg.agent_id] || activeAgent}
                onFollowupClick={onPromptSelect}
                onSpeak={onSpeak}
                isSpeaking={isSpeaking}
              />
            ))}
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </main>
  );
}
