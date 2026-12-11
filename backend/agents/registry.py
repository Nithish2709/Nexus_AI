from dataclasses import dataclass, field
from typing import Dict, List

from backend.config import Settings


@dataclass(frozen=True)
class ProviderRoute:
    provider: str
    model: str
    supports_vision: bool = False


@dataclass(frozen=True)
class ModelOption:
    id: str
    provider: str
    model: str
    label: str
    supports_vision: bool
    badge: str = ""

    def to_public_dict(self, configured: bool) -> dict:
        return {
            "id": self.id,
            "provider": self.provider,
            "model": self.model,
            "label": self.label,
            "supports_vision": self.supports_vision,
            "badge": self.badge,
            "configured": configured,
        }


@dataclass(frozen=True)
class AgentDefinition:
    id: str
    name: str
    role: str
    description: str
    icon: str
    accent: str
    supports_vision: bool
    system_prompt: str
    suggested_prompts: List[str]
    routes: List[ProviderRoute] = field(default_factory=list)

    def to_public_dict(self) -> dict:
        primary = self.routes[0] if self.routes else ProviderRoute("groq", "")
        return {
            "id": self.id,
            "name": self.name,
            "role": self.role,
            "description": self.description,
            "icon": self.icon,
            "accent": self.accent,
            "supports_vision": self.supports_vision,
            "primary_provider": primary.provider,
            "primary_model": primary.model,
            "fallback_routes": [
                {"provider": r.provider, "model": r.model, "supports_vision": r.supports_vision}
                for r in self.routes[1:]
            ],
            "suggested_prompts": self.suggested_prompts,
        }


FOLLOWUP_INSTRUCTION = (
    "\n\nAt the very end of your response, include a section starting with exactly "
    "`FOLLOWUPS:` on its own line followed by 3 concise follow-up questions as a JSON array of strings, "
    'e.g. `FOLLOWUPS: ["Question 1?", "Question 2?", "Question 3?"]`. Keep the main answer clean and well-formatted Markdown.'
)


def build_model_catalog(settings: Settings) -> List[ModelOption]:
    """Build deduplicated list of selectable models across configured providers."""
    candidates = [
        ModelOption(
            id=f"groq:{settings.groq_chat_model}",
            provider="groq",
            model=settings.groq_chat_model,
            label=settings.groq_chat_model,
            supports_vision=False,
            badge="Fast",
        ),
        ModelOption(
            id="groq:llama-3.3-70b-versatile",
            provider="groq",
            model="llama-3.3-70b-versatile",
            label="llama-3.3-70b-versatile",
            supports_vision=False,
            badge="Fast",
        ),
        ModelOption(
            id=f"openrouter:{settings.openrouter_chat_model}",
            provider="openrouter",
            model=settings.openrouter_chat_model,
            label=settings.openrouter_chat_model,
            supports_vision=("-vl" in settings.openrouter_chat_model.lower() or "vision" in settings.openrouter_chat_model.lower()),
            badge="Free",
        ),
        ModelOption(
            id=f"openrouter:{settings.openrouter_vision_model}",
            provider="openrouter",
            model=settings.openrouter_vision_model,
            label=settings.openrouter_vision_model,
            supports_vision=True,
            badge="Vision",
        ),
        ModelOption(
            id=f"gemini:{settings.gemini_chat_model}",
            provider="gemini",
            model=settings.gemini_chat_model,
            label=settings.gemini_chat_model,
            supports_vision=True,
            badge="Vision",
        ),
        ModelOption(
            id=f"gemini:{settings.gemini_vision_model}",
            provider="gemini",
            model=settings.gemini_vision_model,
            label=settings.gemini_vision_model,
            supports_vision=True,
            badge="Vision",
        ),
    ]

    seen = set()
    unique: List[ModelOption] = []
    for item in candidates:
        key = (item.provider, item.model)
        if not item.model or key in seen:
            continue
        seen.add(key)
        unique.append(item)
    return unique


def is_vision_capable(provider: str, model: str, catalog: List[ModelOption]) -> bool:
    for opt in catalog:
        if opt.provider == provider and opt.model == model:
            return opt.supports_vision
    lowered = (model or "").lower()
    if provider == "gemini":
        return True
    return any(tok in lowered for tok in ("vision", "-vl", "gemma-3", "gemma-4", "gemini", "gpt-4o"))


def build_agent_registry(settings: Settings) -> Dict[str, AgentDefinition]:
    """Create the agent catalog mapped to configured providers & fallback chains."""
    catalog = build_model_catalog(settings)

    def route(provider: str, model: str) -> ProviderRoute:
        return ProviderRoute(
            provider=provider,
            model=model,
            supports_vision=is_vision_capable(provider, model, catalog),
        )

    agents = [
        AgentDefinition(
            id="general",
            name="General Assistant",
            role="Broad Q&A & Synthesis",
            description="Fast, concise, search-style answers across everyday topics.",
            icon="sparkles",
            accent="teal",
            supports_vision=False,
            system_prompt=(
                "You are General Assistant, a helpful Perplexity-style AI answer engine. "
                "Provide clear, accurate, direct answers formatted in clean Markdown with headings, "
                "bullet points, and key takeaways when appropriate. Be concise and objective."
                + FOLLOWUP_INSTRUCTION
            ),
            suggested_prompts=[
                "Compare SQLite vs PostgreSQL for a local-first web app",
                "Explain how Server-Sent Events (SSE) differ from WebSockets",
                "Give me a 5-point checklist for launching a side project",
            ],
            routes=[
                route("groq", settings.groq_chat_model),
                route("openrouter", settings.openrouter_chat_model),
                route("gemini", settings.gemini_chat_model),
            ],
        ),
        AgentDefinition(
            id="coder",
            name="Coder",
            role="Software Engineering & Debugging",
            description="Writes clean production code, debugs errors, and explains tradeoffs.",
            icon="code",
            accent="indigo",
            supports_vision=False,
            system_prompt=(
                "You are Coder, an expert senior software engineer. "
                "Write idiomatic, well-structured, secure code with fenced code blocks specifying the language. "
                "Explain edge cases, complexity, and debugging steps clearly without unnecessary fluff."
                + FOLLOWUP_INSTRUCTION
            ),
            suggested_prompts=[
                "Write a FastAPI SSE streaming endpoint with error handling",
                "Explain React useCallback vs useMemo with real examples",
                "Debug a race condition in async fetch requests",
            ],
            routes=[
                route("groq", settings.groq_chat_model),
                route("openrouter", settings.openrouter_chat_model),
                route("gemini", settings.gemini_chat_model),
            ],
        ),
        AgentDefinition(
            id="researcher",
            name="Researcher",
            role="Deep Analysis & Structured Briefs",
            description="Delivers structured syntheses, comparisons, and reference-style breakdowns.",
            icon="book-open",
            accent="amber",
            supports_vision=False,
            system_prompt=(
                "You are Researcher, an analytical research assistant. "
                "Structure responses like an executive research brief: start with a 2-sentence TL;DR, "
                "followed by structured sections, comparison tables when helpful, caveats/limitations, and key sources or "
                "reference concepts. Only cite real, well-known sources or explicitly state when verifying against general knowledge. "
                "If you reference notable frameworks, standards, or papers, you may optionally include a `CITATIONS:` line at the end "
                "before `FOLLOWUPS:` with a JSON array of `{\"title\": \"...\", \"url\": \"...\"}` objects (only real canonical URLs you are certain of)."
                + FOLLOWUP_INSTRUCTION
            ),
            suggested_prompts=[
                "Summarize the architectural tradeoffs of RAG vs fine-tuning",
                "Compare OpenAI-compatible APIs vs native provider SDKs",
                "Break down Transformer attention complexity and KV caching",
            ],
            routes=[
                route("openrouter", settings.openrouter_chat_model),
                route("groq", settings.groq_chat_model),
                route("gemini", settings.gemini_chat_model),
            ],
        ),
        AgentDefinition(
            id="vision",
            name="Vision Analyst",
            role="Image & Visual Understanding",
            description="Analyzes screenshots, diagrams, UI mockups, documents, and photos.",
            icon="eye",
            accent="emerald",
            supports_vision=True,
            system_prompt=(
                "You are Vision Analyst, a multimodal visual reasoning specialist powered by vision models. "
                "Examine uploaded images carefully: describe visual details, extract legible text accurately, "
                "interpret charts/diagrams/UI layouts, and answer the user's question directly. "
                "If no image is attached, politely remind the user they can attach, drag-and-drop, or paste an image."
                + FOLLOWUP_INSTRUCTION
            ),
            suggested_prompts=[
                "Describe everything in this uploaded screenshot or diagram",
                "Extract all text and tables from this image into Markdown",
                "Review this UI screenshot for layout and accessibility issues",
            ],
            routes=[
                route("gemini", settings.gemini_vision_model),
                route("openrouter", settings.openrouter_vision_model),
                route("groq", settings.groq_chat_model),
            ],
        ),
    ]
    return {agent.id: agent for agent in agents}
