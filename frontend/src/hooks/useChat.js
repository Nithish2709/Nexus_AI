import { useCallback, useRef, useState } from 'react';
import { fetchConversation, streamChatEvents } from '../api/client';

export function useChat({ onConversationSync }) {
  const [messages, setMessages] = useState([]);
  const [agentCounts, setAgentCounts] = useState({});
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [activeStreamMeta, setActiveStreamMeta] = useState(null);
  const [compareRun, setCompareRun] = useState(null);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const loadThread = useCallback(async (conversationId, agentId) => {
    if (!conversationId) {
      setMessages([]);
      setAgentCounts({});
      setCompareRun(null);
      setError(null);
      return;
    }
    setIsLoadingThread(true);
    setError(null);
    setCompareRun(null);
    try {
      const data = await fetchConversation(conversationId, agentId);
      setMessages(data.messages || []);
      setAgentCounts(data.agent_counts || {});
    } catch (err) {
      setError(err.message || 'Failed to load conversation');
    } finally {
      setIsLoadingThread(false);
    }
  }, []);

  const resetChat = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setAgentCounts({});
    setCompareRun(null);
    setActiveStreamMeta(null);
    setError(null);
    setIsStreaming(false);
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const sendSingleMessage = useCallback(
    async ({ conversationId, agentId, message, images = [], preferredModel = null, onFirstResponseText }) => {
      setError(null);
      setCompareRun(null);
      setIsStreaming(true);

      const tempUserId = `temp-user-${Date.now()}`;
      const tempAssistantId = `temp-assistant-${Date.now()}`;
      const imageIds = images.map((img) => img.image_id);

      setMessages((prev) => [
        ...prev,
        {
          id: tempUserId,
          agent_id: agentId,
          role: 'user',
          content: message,
          image_ids: imageIds,
          created_at: new Date().toISOString(),
        },
        {
          id: tempAssistantId,
          agent_id: agentId,
          role: 'assistant',
          content: '',
          metadata: {},
          streaming: true,
          created_at: new Date().toISOString(),
        },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;
      let resolvedConversationId = conversationId;
      let finalText = '';

      try {
        await streamChatEvents(
          '/chat/stream',
          {
            conversation_id: conversationId,
            agent_id: agentId,
            message,
            image_ids: imageIds,
            preferred_provider: preferredModel?.provider || null,
            preferred_model: preferredModel?.model || null,
          },
          {
            signal: controller.signal,
            onEvent: (event, data) => {
              if (event === 'conversation') {
                resolvedConversationId = data.conversation?.id || resolvedConversationId;
                onConversationSync?.(data.conversation, true);
                if (data.user_message) {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === tempUserId ? data.user_message : m))
                  );
                }
              } else if (event === 'meta') {
                setActiveStreamMeta(data);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAssistantId
                      ? { ...m, metadata: { ...m.metadata, ...data } }
                      : m
                  )
                );
              } else if (event === 'token') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAssistantId
                      ? { ...m, content: (m.content || '') + (data.token || '') }
                      : m
                  )
                );
              } else if (event === 'done') {
                finalText = data.message?.content || '';
                if (data.conversation) {
                  onConversationSync?.(data.conversation, false);
                }
                if (data.agent_counts) {
                  setAgentCounts(data.agent_counts);
                }
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAssistantId ? { ...data.message, streaming: false } : m
                  )
                );
              } else if (event === 'error') {
                setError(data.detail || 'Provider error occurred');
                setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
              }
            },
          }
        );
        if (finalText && onFirstResponseText) {
          onFirstResponseText(finalText);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Streaming failed');
          setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAssistantId ? { ...m, streaming: false } : m))
          );
        }
      } finally {
        setIsStreaming(false);
      }

      return resolvedConversationId;
    },
    [onConversationSync]
  );

  const sendCompareMessage = useCallback(
    async ({ conversationId, agentIds, message, images = [], preferredModel = null }) => {
      setError(null);
      setIsStreaming(true);
      const imageIds = images.map((img) => img.image_id);

      const initialPanels = {};
      for (const aid of agentIds) {
        initialPanels[aid] = {
          agent_id: aid,
          content: '',
          metadata: {},
          streaming: true,
          error: null,
        };
      }
      setCompareRun({
        prompt: message,
        image_ids: imageIds,
        panels: initialPanels,
      });

      const controller = new AbortController();
      abortRef.current = controller;
      let resolvedConversationId = conversationId;

      try {
        await streamChatEvents(
          '/chat/compare',
          {
            conversation_id: conversationId,
            agent_ids: agentIds,
            message,
            image_ids: imageIds,
            preferred_provider: preferredModel?.provider || null,
            preferred_model: preferredModel?.model || null,
          },
          {
            signal: controller.signal,
            onEvent: (event, data) => {
              if (event === 'conversation') {
                resolvedConversationId = data.conversation?.id || resolvedConversationId;
                onConversationSync?.(data.conversation, true);
              } else if (event === 'meta') {
                setCompareRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        panels: {
                          ...prev.panels,
                          [data.agent_id]: {
                            ...prev.panels[data.agent_id],
                            metadata: data,
                          },
                        },
                      }
                    : prev
                );
              } else if (event === 'token') {
                setCompareRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        panels: {
                          ...prev.panels,
                          [data.agent_id]: {
                            ...prev.panels[data.agent_id],
                            content: (prev.panels[data.agent_id]?.content || '') + (data.token || ''),
                          },
                        },
                      }
                    : prev
                );
              } else if (event === 'agent_done') {
                setCompareRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        panels: {
                          ...prev.panels,
                          [data.agent_id]: {
                            ...prev.panels[data.agent_id],
                            content: data.message.content,
                            metadata: data.message.metadata || {},
                            streaming: false,
                          },
                        },
                      }
                    : prev
                );
              } else if (event === 'agent_error') {
                setCompareRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        panels: {
                          ...prev.panels,
                          [data.agent_id]: {
                            ...prev.panels[data.agent_id],
                            error: data.detail || 'Agent failed',
                            streaming: false,
                          },
                        },
                      }
                    : prev
                );
              } else if (event === 'done') {
                if (data.conversation) {
                  onConversationSync?.(data.conversation, false);
                }
                if (data.agent_counts) {
                  setAgentCounts(data.agent_counts);
                }
              } else if (event === 'error') {
                setError(data.detail || 'Compare failed');
              }
            },
          }
        );
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Compare stream failed');
        }
      } finally {
        setIsStreaming(false);
      }

      return resolvedConversationId;
    },
    [onConversationSync]
  );

  return {
    messages,
    agentCounts,
    isStreaming,
    isLoadingThread,
    activeStreamMeta,
    compareRun,
    error,
    setError,
    loadThread,
    resetChat,
    stopStreaming,
    sendSingleMessage,
    sendCompareMessage,
  };
}
