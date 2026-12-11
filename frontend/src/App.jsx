import { useCallback, useEffect, useState } from 'react';
import { fetchAgents, fetchHealth, fetchModels, uploadImage } from './api/client';
import { ChatWindow } from './components/ChatWindow';
import { InputBar } from './components/InputBar';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import { useChat } from './hooks/useChat';
import { useConversations } from './hooks/useConversations';
import { useTheme } from './hooks/useTheme';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [agents, setAgents] = useState([]);
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState(null);
  const [health, setHealth] = useState(null);
  const [activeAgentId, setActiveAgentId] = useState('general');
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareAgentIds, setCompareAgentIds] = useState(['general', 'researcher']);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const {
    groupedConversations,
    refreshConversations,
    upsertConversation,
    renameConversation,
    removeConversation,
  } = useConversations();

  const handleConversationSync = useCallback(
    (conv, shouldSelect) => {
      if (!conv) return;
      upsertConversation(conv);
      if (shouldSelect) {
        setActiveConversationId(conv.id);
      }
    },
    [upsertConversation]
  );

  const chat = useChat({ onConversationSync: handleConversationSync });
  const voiceRecorder = useVoiceRecorder();

  const loadBootstrap = useCallback(async () => {
    try {
      const [agentsRes, modelsRes, healthRes] = await Promise.all([
        fetchAgents(),
        fetchModels(),
        fetchHealth(),
      ]);
      setAgents(agentsRes.agents || []);
      setModels(modelsRes.models || []);
      setHealth(healthRes);
    } catch (err) {
      chat.setError(err.message || 'Unable to connect to backend API.');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (voiceRecorder.error) {
      chat.setError(voiceRecorder.error);
      voiceRecorder.clearError();
    }
  }, [voiceRecorder.error]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (rawText) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (isSpeaking) {
        stopSpeaking();
        return;
      }
      const clean = rawText
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[`*_>#]/g, '')
        .trim();
      if (!clean) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [isSpeaking, stopSpeaking]
  );

  const handleSelectAgent = useCallback(
    async (newAgentId) => {
      setActiveAgentId(newAgentId);
      if (activeConversationId) {
        await chat.loadThread(activeConversationId, newAgentId);
      }
    },
    [activeConversationId, chat]
  );

  const handleNewThread = useCallback(() => {
    stopSpeaking();
    setActiveConversationId(null);
    chat.resetChat();
  }, [chat, stopSpeaking]);

  const handleSelectConversation = useCallback(
    async (convId, convAgentId) => {
      stopSpeaking();
      const targetAgent = convAgentId || activeAgentId;
      setActiveConversationId(convId);
      setActiveAgentId(targetAgent);
      await chat.loadThread(convId, targetAgent);
    },
    [activeAgentId, chat, stopSpeaking]
  );

  const handleDeleteConversation = useCallback(
    async (convId) => {
      await removeConversation(convId);
      if (convId === activeConversationId) {
        setActiveConversationId(null);
        chat.resetChat();
      }
    },
    [activeConversationId, chat, removeConversation]
  );

  const handleToggleCompareAgent = useCallback((agentId) => {
    setCompareAgentIds((prev) => {
      if (prev.includes(agentId)) {
        return prev.length <= 2 ? prev : prev.filter((id) => id !== agentId);
      }
      return [...prev, agentId];
    });
  }, []);

  const handleSend = useCallback(
    async ({ message, images = [] }) => {
      stopSpeaking();
      let newConvId = activeConversationId;

      if (compareMode && compareAgentIds.length >= 2) {
        newConvId = await chat.sendCompareMessage({
          conversationId: activeConversationId,
          agentIds: compareAgentIds,
          message,
          images,
          preferredModel: selectedModel,
        });
      } else {
        newConvId = await chat.sendSingleMessage({
          conversationId: activeConversationId,
          agentId: activeAgentId,
          message,
          images,
          preferredModel: selectedModel,
          onFirstResponseText: (reply) => {
            if (ttsEnabled) speakText(reply);
          },
        });
      }

      if (newConvId && !activeConversationId) {
        setActiveConversationId(newConvId);
      }
      refreshConversations();
    },
    [
      activeAgentId,
      activeConversationId,
      chat,
      compareAgentIds,
      compareMode,
      refreshConversations,
      selectedModel,
      speakText,
      stopSpeaking,
      ttsEnabled,
    ]
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Sidebar
        groupedConversations={groupedConversations}
        activeConversationId={activeConversationId}
        dbBackend={health?.database?.backend || 'sqlite'}
        onNewThread={handleNewThread}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={renameConversation}
        onDeleteConversation={handleDeleteConversation}
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full">
        <TopNav
          agents={agents}
          activeAgentId={activeAgentId}
          onSelectAgent={handleSelectAgent}
          agentCounts={chat.agentCounts}
          models={models}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          activeStreamMeta={chat.activeStreamMeta}
          theme={theme}
          onToggleTheme={toggleTheme}
          compareMode={compareMode}
          onToggleCompareMode={() => setCompareMode((m) => !m)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        <ChatWindow
          agents={agents}
          activeAgentId={activeAgentId}
          onSelectAgent={handleSelectAgent}
          messages={chat.messages}
          agentCounts={chat.agentCounts}
          isLoadingThread={chat.isLoadingThread}
          compareRun={chat.compareRun}
          error={chat.error}
          onDismissError={() => chat.setError(null)}
          onPromptSelect={(prompt) => handleSend({ message: prompt, images: [] })}
          onSpeak={speakText}
          isSpeaking={isSpeaking}
        />

        <InputBar
          agents={agents}
          activeAgentId={activeAgentId}
          onSelectAgent={handleSelectAgent}
          agentCounts={chat.agentCounts}
          compareMode={compareMode}
          compareAgentIds={compareAgentIds}
          isStreaming={chat.isStreaming}
          onStopStreaming={chat.stopStreaming}
          onSend={handleSend}
          onUploadImage={uploadImage}
          voiceRecorder={voiceRecorder}
          onError={(msg) => chat.setError(msg)}
        />
      </div>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        health={health}
        onRefreshHealth={loadBootstrap}
        ttsEnabled={ttsEnabled}
        onToggleTts={() => setTtsEnabled((v) => !v)}
        compareMode={compareMode}
        onToggleCompareMode={() => setCompareMode((m) => !m)}
        agents={agents}
        compareAgentIds={compareAgentIds}
        onToggleCompareAgent={handleToggleCompareAgent}
      />
    </div>
  );
}
