import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteConversation,
  fetchConversations,
  updateConversation,
} from '../api/client';

export function groupConversationsByDate(conversations) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  const startOfYesterday = startOfToday - oneDay;
  const startOfLast7Days = startOfToday - 7 * oneDay;

  const groups = {
    Today: [],
    Yesterday: [],
    'Previous 7 days': [],
    Older: [],
  };

  for (const conv of conversations) {
    const ts = new Date(conv.updated_at || conv.created_at).getTime();
    if (ts >= startOfToday) {
      groups.Today.push(conv);
    } else if (ts >= startOfYesterday) {
      groups.Yesterday.push(conv);
    } else if (ts >= startOfLast7Days) {
      groups['Previous 7 days'].push(conv);
    } else {
      groups.Older.push(conv);
    }
  }

  return Object.entries(groups).filter(([, items]) => items.length > 0);
}

export function useConversations() {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshConversations = useCallback(async () => {
    try {
      const data = await fetchConversations();
      setConversations(data.conversations || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to load history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  const upsertConversation = useCallback((conv) => {
    if (!conv) return;
    setConversations((prev) => {
      const filtered = prev.filter((item) => item.id !== conv.id);
      return [conv, ...filtered];
    });
  }, []);

  const renameConversation = useCallback(async (id, title) => {
    const data = await updateConversation(id, { title });
    upsertConversation(data.conversation);
    return data.conversation;
  }, [upsertConversation]);

  const removeConversation = useCallback(async (id) => {
    await deleteConversation(id);
    setConversations((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(conversations),
    [conversations]
  );

  return {
    conversations,
    groupedConversations,
    loading,
    error,
    refreshConversations,
    upsertConversation,
    renameConversation,
    removeConversation,
  };
}
