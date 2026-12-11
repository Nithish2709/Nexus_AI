import asyncio
import json
import re
from typing import Any, AsyncIterator, Dict, List, Optional, Tuple

from backend.agents.registry import (
    AgentDefinition,
    ModelOption,
    ProviderRoute,
    is_vision_capable,
)
from backend.db.repository import Repository
from backend.providers.base import BaseProvider, ChatMessage, ImagePayload, ProviderError
from backend.services.vision import VisionService


def sse_event(event: str, payload: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def generate_title_from_message(message: str, has_images: bool = False) -> str:
    cleaned = " ".join(message.strip().split())
    if not cleaned:
        return "Image analysis" if has_images else "New thread"
    if len(cleaned) <= 56:
        return cleaned
    truncated = cleaned[:53].rsplit(" ", 1)[0]
    return f"{truncated}..."


def extract_structured_suffix(raw_text: str) -> Tuple[str, List[str], List[Dict[str, str]]]:
    """Extract optional CITATIONS and FOLLOWUPS lines from the end of an LLM response."""
    content = raw_text.rstrip()
    followups: List[str] = []
    citations: List[Dict[str, str]] = []

    followup_match = re.search(r"(?:^|\n)FOLLOWUPS:\s*(\[[\s\S]*?\])\s*$", content)
    if followup_match:
        try:
            parsed = json.loads(followup_match.group(1))
            if isinstance(parsed, list):
                followups = [str(item).strip() for item in parsed if str(item).strip()][:4]
                content = content[: followup_match.start()].rstrip()
        except json.JSONDecodeError:
            pass

    citation_match = re.search(r"(?:^|\n)CITATIONS:\s*(\[[\s\S]*?\])\s*$", content)
    if citation_match:
        try:
            parsed = json.loads(citation_match.group(1))
            if isinstance(parsed, list):
                valid_citations = []
                for item in parsed:
                    if isinstance(item, dict) and item.get("title"):
                        valid_citations.append({
                            "title": str(item["title"]).strip(),
                            "url": str(item.get("url", "")).strip(),
                        })
                citations = valid_citations[:6]
                content = content[: citation_match.start()].rstrip()
        except json.JSONDecodeError:
            pass

    return content, followups, citations


class ChatService:
    """Orchestrates agent-isolated chat history, model selection, capability routing, and SSE streaming."""

    def __init__(
        self,
        repo: Repository,
        vision_service: VisionService,
        providers: Dict[str, BaseProvider],
        agents: Dict[str, AgentDefinition],
        models: Optional[List[ModelOption]] = None,
    ):
        self.repo = repo
        self.vision_service = vision_service
        self.providers = providers
        self.agents = agents
        self.models = models or []

    def ensure_conversation(
        self,
        conversation_id: Optional[str],
        agent_id: str,
        first_message: str,
        has_images: bool = False,
    ) -> Tuple[Dict[str, Any], bool]:
        if conversation_id:
            existing = self.repo.get_conversation(conversation_id)
            if existing:
                is_untitled = existing["title"] == "New thread"
                if is_untitled and (first_message.strip() or has_images):
                    new_title = generate_title_from_message(first_message, has_images=has_images)
                    existing = self.repo.update_conversation(conversation_id, title=new_title) or existing
                return existing, False

        title = generate_title_from_message(first_message, has_images=has_images)
        created = self.repo.create_conversation(
            title=title,
            active_agent_id=agent_id,
            conversation_id=conversation_id,
        )
        return created, True

    def _build_history(
        self,
        conversation_id: str,
        agent_id: str,
        current_images: List[ImagePayload],
    ) -> List[ChatMessage]:
        """Build LLM message history strictly isolated to (conversation_id, agent_id)."""
        rows = self.repo.get_messages(conversation_id=conversation_id, agent_id=agent_id)
        history: List[ChatMessage] = []
        last_idx = len(rows) - 1
        for idx, row in enumerate(rows):
            imgs: List[ImagePayload] = []
            if idx == last_idx and current_images:
                imgs = current_images
            elif row.get("image_ids"):
                imgs = self.vision_service.load_image_payloads(row["image_ids"])
            history.append(
                ChatMessage(
                    role=row["role"],
                    content=row["content"],
                    images=imgs,
                )
            )
        return history

    def _build_candidate_routes(
        self,
        agent: AgentDefinition,
        has_images: bool,
        preferred_provider: Optional[str] = None,
        preferred_model: Optional[str] = None,
    ) -> Tuple[List[ProviderRoute], Optional[str], Optional[str]]:
        """Order candidate routes, honor manual model choice, and auto-switch on capability mismatch."""
        raw_routes: List[ProviderRoute] = []
        if preferred_provider and preferred_model:
            raw_routes.append(
                ProviderRoute(
                    provider=preferred_provider,
                    model=preferred_model,
                    supports_vision=is_vision_capable(preferred_provider, preferred_model, self.models),
                )
            )
        raw_routes.extend(agent.routes)
        for opt in self.models:
            raw_routes.append(
                ProviderRoute(
                    provider=opt.provider,
                    model=opt.model,
                    supports_vision=opt.supports_vision,
                )
            )

        deduped: List[ProviderRoute] = []
        seen = set()
        for r in raw_routes:
            key = (r.provider, r.model)
            if not r.model or key in seen:
                continue
            if r.provider not in self.providers or not self.providers[r.provider].is_configured():
                continue
            seen.add(key)
            deduped.append(r)

        if not deduped:
            return [], None, None

        initial_model = deduped[0].model
        pre_switch_reason: Optional[str] = None

        if has_images:
            vision_routes = [r for r in deduped if r.supports_vision]
            if vision_routes:
                if not deduped[0].supports_vision:
                    pre_switch_reason = f"{deduped[0].model} does not support image analysis"
                return vision_routes, initial_model, pre_switch_reason

        return deduped, initial_model, None

    async def _run_agent_with_fallback(
        self,
        agent: AgentDefinition,
        history: List[ChatMessage],
        has_images: bool = False,
        preferred_provider: Optional[str] = None,
        preferred_model: Optional[str] = None,
    ) -> AsyncIterator[Tuple[str, Dict[str, Any]]]:
        """Try preferred/primary route, switching automatically if incompatible or failing."""
        configured_routes, initial_model, pre_switch_reason = self._build_candidate_routes(
            agent=agent,
            has_images=has_images,
            preferred_provider=preferred_provider,
            preferred_model=preferred_model,
        )

        if not configured_routes:
            raise ProviderError(
                "No API keys are configured for this agent's providers. Add GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY in .env.",
                provider="none",
                status_code=503,
                retryable=False,
            )

        attempt_errors: List[str] = []
        if pre_switch_reason:
            attempt_errors.append(pre_switch_reason)

        for idx, route in enumerate(configured_routes):
            provider = self.providers[route.provider]
            emitted_any = False
            fallback_used = bool(pre_switch_reason) or idx > 0
            fallback_reason = " | ".join(attempt_errors) if fallback_used and attempt_errors else None
            fallback_from = initial_model if fallback_used and initial_model != route.model else None
            try:
                yield (
                    "meta",
                    {
                        "agent_id": agent.id,
                        "provider": route.provider,
                        "model": route.model,
                        "fallback_used": fallback_used,
                        "fallback_from": fallback_from,
                        "fallback_reason": fallback_reason,
                    },
                )
                async for chunk in provider.stream_chat(
                    messages=history,
                    model=route.model,
                    system_prompt=agent.system_prompt,
                ):
                    if chunk.token:
                        emitted_any = True
                        yield ("token", {"agent_id": agent.id, "token": chunk.token})
                if not emitted_any:
                    raise ProviderError(
                        f"Model '{route.model}' returned an empty response.",
                        provider=route.provider,
                        status_code=502,
                    )
                yield (
                    "complete",
                    {
                        "agent_id": agent.id,
                        "provider": route.provider,
                        "model": route.model,
                        "fallback_used": fallback_used,
                        "fallback_from": fallback_from,
                        "fallback_reason": fallback_reason,
                    },
                )
                return
            except ProviderError as exc:
                attempt_errors.append(f"{route.model}: {exc}")
                if emitted_any or idx == len(configured_routes) - 1:
                    raise ProviderError(
                        " | ".join(attempt_errors),
                        provider=route.provider,
                        status_code=exc.status_code,
                    ) from exc

    async def stream_single(
        self,
        conversation_id: Optional[str],
        agent_id: str,
        message: str,
        image_ids: Optional[List[str]] = None,
        preferred_provider: Optional[str] = None,
        preferred_model: Optional[str] = None,
    ) -> AsyncIterator[str]:
        agent = self.agents.get(agent_id)
        if not agent:
            yield sse_event("error", {"detail": f"Unknown agent '{agent_id}'.", "status_code": 400})
            return

        img_ids = image_ids or []
        images = self.vision_service.load_image_payloads(img_ids)
        conv, created = self.ensure_conversation(
            conversation_id=conversation_id,
            agent_id=agent_id,
            first_message=message,
            has_images=bool(images),
        )

        user_msg = self.repo.add_message(
            conversation_id=conv["id"],
            agent_id=agent_id,
            role="user",
            content=message,
            image_ids=img_ids,
        )

        yield sse_event(
            "conversation",
            {
                "conversation": self.repo.get_conversation(conv["id"]),
                "created": created,
                "user_message": user_msg,
            },
        )

        history = self._build_history(conv["id"], agent_id, images)
        has_any_images = bool(images) or any(bool(m.images) for m in history)
        buffer: List[str] = []
        used_meta: Dict[str, Any] = {}

        try:
            async for kind, payload in self._run_agent_with_fallback(
                agent,
                history,
                has_images=has_any_images,
                preferred_provider=preferred_provider,
                preferred_model=preferred_model,
            ):
                if kind == "meta":
                    used_meta = payload
                    yield sse_event("meta", payload)
                elif kind == "token":
                    buffer.append(payload["token"])
                    yield sse_event("token", payload)
                elif kind == "complete":
                    used_meta = payload
        except ProviderError as exc:
            yield sse_event(
                "error",
                {
                    "agent_id": agent_id,
                    "detail": str(exc),
                    "status_code": exc.status_code or 502,
                },
            )
            return

        raw_text = "".join(buffer)
        clean_text, followups, citations = extract_structured_suffix(raw_text)
        metadata = {
            "provider": used_meta.get("provider"),
            "model": used_meta.get("model"),
            "fallback_used": used_meta.get("fallback_used", False),
            "fallback_from": used_meta.get("fallback_from"),
            "fallback_reason": used_meta.get("fallback_reason"),
            "followups": followups,
            "citations": citations,
        }
        assistant_msg = self.repo.add_message(
            conversation_id=conv["id"],
            agent_id=agent_id,
            role="assistant",
            content=clean_text,
            metadata=metadata,
        )
        yield sse_event(
            "done",
            {
                "agent_id": agent_id,
                "message": assistant_msg,
                "conversation": self.repo.get_conversation(conv["id"]),
                "agent_counts": self.repo.get_agent_counts(conv["id"]),
            },
        )

    async def stream_compare(
        self,
        conversation_id: Optional[str],
        agent_ids: List[str],
        message: str,
        image_ids: Optional[List[str]] = None,
        preferred_provider: Optional[str] = None,
        preferred_model: Optional[str] = None,
    ) -> AsyncIterator[str]:
        valid_agents = [self.agents[aid] for aid in agent_ids if aid in self.agents]
        if len(valid_agents) < 2:
            yield sse_event(
                "error",
                {"detail": "Select at least 2 valid agents to compare.", "status_code": 400},
            )
            return

        img_ids = image_ids or []
        images = self.vision_service.load_image_payloads(img_ids)
        primary_agent = valid_agents[0]
        conv, created = self.ensure_conversation(
            conversation_id=conversation_id,
            agent_id=primary_agent.id,
            first_message=message,
            has_images=bool(images),
        )

        user_messages = {}
        for agent in valid_agents:
            user_messages[agent.id] = self.repo.add_message(
                conversation_id=conv["id"],
                agent_id=agent.id,
                role="user",
                content=message,
                image_ids=img_ids,
            )

        yield sse_event(
            "conversation",
            {
                "conversation": self.repo.get_conversation(conv["id"]),
                "created": created,
                "user_messages": user_messages,
            },
        )

        event_queue: asyncio.Queue = asyncio.Queue()

        async def _worker(agent: AgentDefinition) -> None:
            history = self._build_history(conv["id"], agent.id, images)
            has_any_images = bool(images) or any(bool(m.images) for m in history)
            buffer: List[str] = []
            used_meta: Dict[str, Any] = {}
            try:
                async for kind, payload in self._run_agent_with_fallback(
                    agent,
                    history,
                    has_images=has_any_images,
                    preferred_provider=preferred_provider,
                    preferred_model=preferred_model,
                ):
                    if kind == "meta":
                        used_meta = payload
                        await event_queue.put(("meta", payload))
                    elif kind == "token":
                        buffer.append(payload["token"])
                        await event_queue.put(("token", payload))
                    elif kind == "complete":
                        used_meta = payload

                clean_text, followups, citations = extract_structured_suffix("".join(buffer))
                assistant_msg = self.repo.add_message(
                    conversation_id=conv["id"],
                    agent_id=agent.id,
                    role="assistant",
                    content=clean_text,
                    metadata={
                        "provider": used_meta.get("provider"),
                        "model": used_meta.get("model"),
                        "fallback_used": used_meta.get("fallback_used", False),
                        "fallback_from": used_meta.get("fallback_from"),
                        "fallback_reason": used_meta.get("fallback_reason"),
                        "followups": followups,
                        "citations": citations,
                    },
                )
                await event_queue.put(
                    (
                        "agent_done",
                        {
                            "agent_id": agent.id,
                            "message": assistant_msg,
                        },
                    )
                )
            except ProviderError as exc:
                await event_queue.put(
                    (
                        "agent_error",
                        {
                            "agent_id": agent.id,
                            "detail": str(exc),
                            "status_code": exc.status_code or 502,
                        },
                    )
                )

        tasks = [asyncio.create_task(_worker(agent)) for agent in valid_agents]
        remaining = len(tasks)
        while remaining > 0:
            kind, payload = await event_queue.get()
            if kind in ("agent_done", "agent_error"):
                remaining -= 1
            yield sse_event(kind, payload)

        await asyncio.gather(*tasks, return_exceptions=True)
        yield sse_event(
            "done",
            {
                "conversation": self.repo.get_conversation(conv["id"]),
                "agent_counts": self.repo.get_agent_counts(conv["id"]),
            },
        )
