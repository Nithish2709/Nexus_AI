Build a full-stack multi-agent AI web application with a Perplexity-style UI.

## Core Requirements

1. **Multiple agents, user-selectable**
   - Implement 4 AI agents (minimum 3, maximum 5), each with a distinct role and system prompt:
     - General Assistant (broad Q&A, search-style answers)
     - Coder (code writing, debugging, explanations)
     - Researcher (summaries, structured answers with sources when available)
     - Vision Analyst (describes and analyzes uploaded images)
   - The user can switch the active agent at any time from the top navigation bar.
   - Each agent keeps its own conversation history, so switching agents does not mix contexts.
   - The user can select agents while keeping a single chat view (simultaneous choice, one active agent per message), or optionally send the same message to multiple agents and compare answers side by side.

2. **Image and voice processing**
   - Image input: upload via drag-and-drop, file picker, or paste. Image previews appear in the input area before sending. The Vision Analyst (Gemini) handles image questions.
   - Voice input: record in the browser with MediaRecorder, transcribe with Groq Whisper, and send the transcript as a message. Show a recording indicator and a stop button.
   - Optional: text-to-speech for agent replies, with a toggle.

3. **Integrated frontend and backend**
   - One project with a clear frontend/backend split.
   - Backend exposes REST endpoints (plus SSE streaming for token-by-token replies): chat, image upload, transcription.
   - Frontend streams responses and renders Markdown with code highlighting.

4. **LLM providers**
   - Abstract providers behind a common interface so any agent can be mapped to any provider/model via config.
   - Suggested mapping:
     - General, Coder, Researcher: Groq (fast Llama models) or OpenRouter free models
     - Vision Analyst: Gemini (multimodal)
     - Speech-to-text: Groq Whisper
   - Read all keys from environment variables. Provide a .env.example with GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY. Never hardcode keys.

## UI/UX Requirements (Perplexity-style)

- **Left sidebar (history):**
  - Lists past conversations grouped by date (Today, Yesterday, Previous 7 days).
  - Each item shows a title (auto-generated from the first message) and supports rename and delete.
  - "New thread" button at the top of the sidebar.
  - Collapsible on mobile.

- **Top navigation bar:**
  - Logo/app name on the left.
  - Agent selector (pill or dropdown) in the center or right, showing the active agent's name and icon.
  - Model/provider indicator, theme toggle (light/dark), and a settings button (voice output toggle, API status).

- **Main chat area:**
  - Clean, centered column with generous whitespace.
  - User questions displayed as headings or bold prompts; agent answers below with Markdown, code blocks, and lists.
  - Source/citation chips when the Researcher uses web search (optional).
  - Follow-up suggestions shown as clickable chips below the answer.
  - Empty state: centered greeting and suggested prompts, similar to Perplexity's home screen.

- **Bottom input bar (fixed to the bottom):**
  - Rounded, elevated text box anchored at the bottom of the viewport.
  - Left side: attach image button and agent quick-switch.
  - Right side: microphone button (voice input) and send button.
  - Auto-growing textarea; Enter sends, Shift+Enter adds a new line.
  - Image previews appear above the text box before sending.

- **General styling:**
  - Tailwind CSS, minimal and modern, with a neutral palette and one accent color.
  - Smooth transitions, skeleton/typing indicators while the agent responds.
  - Responsive: sidebar collapses to a drawer on small screens; input bar stays fixed at the bottom.

## Suggested Tech Stack (adjust with justification if needed)
- Backend: Python with FastAPI
- Frontend: React + Vite + Tailwind CSS
- Markdown: react-markdown with a code highlighter
- Storage: SQLite for conversations, messages, and agent histories

## Project Structure
/backend
  main.py
  agents/        (agent definitions: name, role, system prompt, provider, model)
  providers/     (gemini.py, groq.py, openrouter.py with a shared interface)
  routes/        (chat, upload, transcribe, conversations)
  services/      (vision, speech-to-text, tts)
  db/            (SQLite models and access)
/frontend
  src/components/ (Sidebar, TopNav, AgentSelector, ChatWindow, MessageBubble, InputBar, ImagePreview, VoiceRecorder)
  src/hooks/      (useChat, useVoiceRecorder, useConversations)
  src/api/        (client functions)
.env.example
README.md

## Behavior Requirements
- Switching agents keeps each agent's history intact.
- Sidebar conversations persist across page reloads.
- Clear loading, error, and rate-limit states.
- Validate uploads on client and server (png/jpg/webp, max 5 MB).
- If a provider fails, fall back to another configured provider.

## Deliverables
1. Working backend and frontend code.
2. .env.example, and a README with setup and run steps.
3. A short architecture note and instructions for adding a new agent.

## Process
- First outline the plan and folder structure.
- Build the backend and test each endpoint, then build the UI shell (sidebar, top nav, bottom input bar), then wire chat, image, and voice.
- At the end, verify: chat with 2+ agents, switch agents with history preserved, image to Vision Analyst, voice transcription, sidebar history persistence.