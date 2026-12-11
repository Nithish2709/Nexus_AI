const API_BASE = '/api';

async function requestJson(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, options);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // ignore non-json error bodies
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchHealth() {
  return requestJson('/health');
}

export async function fetchAgents() {
  return requestJson('/agents');
}

export async function fetchModels() {
  return requestJson('/models');
}

export async function fetchConversations() {
  return requestJson('/conversations');
}

export async function createConversation(payload = {}) {
  return requestJson('/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchConversation(conversationId, agentId = null) {
  const query = agentId ? `?agent_id=${encodeURIComponent(agentId)}` : '';
  return requestJson(`/conversations/${conversationId}${query}`);
}

export async function updateConversation(conversationId, payload) {
  return requestJson(`/conversations/${conversationId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function deleteConversation(conversationId) {
  return requestJson(`/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  return requestJson('/upload', {
    method: 'POST',
    body: formData,
  });
}

export async function transcribeAudio(blob, filename = 'recording.webm') {
  const formData = new FormData();
  formData.append('file', blob, filename);
  return requestJson('/transcribe', {
    method: 'POST',
    body: formData,
  });
}

/**
 * Stream SSE events from /api/chat/stream or /api/chat/compare.
 */
export async function streamChatEvents(endpoint, payload, { onEvent, signal }) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let detail = `Stream request failed (${res.status})`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || detail;
    } catch {
      // ignore
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      if (!block.trim()) continue;
      let eventName = 'message';
      let dataStr = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }
      if (dataStr) {
        try {
          onEvent(eventName, JSON.parse(dataStr));
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  }
}
