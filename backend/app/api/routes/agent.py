"""FastAPI routes for the AICDE AI Agent & Copilot backend."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.database.session import get_db
from app.models.agent import AgentMessage, AgentSession
from app.schemas.agent import (
    AgentChatRequest,
    DiagnoseRequest,
    PromptToCircuitRequest,
    PromptToCircuitResponse,
    SessionSummary,
)
from app.services.agent_service import agent_service

logger = logging.getLogger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Status & Capabilities
# ---------------------------------------------------------------------------


@router.get("/status")
async def get_agent_status() -> dict[str, Any]:
    """Returns AI Agent configuration, active provider, and server readiness."""
    provider, model, base_url, api_key = agent_service.resolve_provider_config()
    # "Configured" only means the server knows *where* to send requests and,
    # for remote hosts, has a credential. It does not prove the model is
    # loaded — Copilot's Test Connection button does that from the browser.
    remote = "api.openai.com" in base_url or "openrouter.ai" in base_url
    configured = bool(base_url) and (bool(api_key) if remote else True)
    return {
        "status": "online",
        "provider": provider,
        "model": model,
        "baseUrl": base_url,
        "configured": configured,
        "needsApiKey": remote and not api_key,
        "capabilities": [
            "chat-stream",
            "autonomous-tools",
            "prompt-to-circuit",
            "compile-diagnose",
            "session-persistence",
        ],
    }


# ---------------------------------------------------------------------------
# Streaming Chat
# ---------------------------------------------------------------------------


@router.post("/chat")
async def chat_stream(
    req: AgentChatRequest,
    db: AsyncSession = Depends(get_db),
):
    """Streams Server-Sent Events (SSE) from the LLM with tool calling support."""
    messages_payload = [m.model_dump() for m in req.messages]

    # Optionally persist latest user message if session_id is active
    if req.session_id and req.messages:
        last_msg = req.messages[-1]
        if last_msg.role == "user":
            user_rec = AgentMessage(
                id=str(uuid.uuid4()),
                session_id=req.session_id,
                role=last_msg.role,
                content=last_msg.content,
            )
            db.add(user_rec)
            try:
                await db.commit()
            except Exception as exc:
                logger.warning("Failed to persist user message: %s", exc)

    stream_gen = agent_service.stream_chat(
        messages=messages_payload,
        provider=req.provider,
        model=req.model,
        api_key=req.apiKey,
        base_url=req.baseUrl,
        tools=req.tools,
        system_prompt=req.systemPrompt,
    )

    return StreamingResponse(
        stream_gen,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Compile Error Diagnosis & Auto-Fix
# ---------------------------------------------------------------------------


@router.post("/diagnose")
async def diagnose_error(req: DiagnoseRequest) -> dict[str, Any]:
    """Analyzes a compilation error and returns corrected code and explanation."""
    files_payload = [f.model_dump() for f in req.files]
    result = await agent_service.diagnose_compile_error(
        error_message=req.errorMessage,
        files=files_payload,
        board_kind=req.boardKind,
        provider=req.provider,
        model=req.model,
        api_key=req.apiKey,
        base_url=req.baseUrl,
    )
    return result


# ---------------------------------------------------------------------------
# Prompt to Circuit
# ---------------------------------------------------------------------------


@router.post("/prompt-to-circuit", response_model=PromptToCircuitResponse)
async def prompt_to_circuit(req: PromptToCircuitRequest) -> PromptToCircuitResponse:
    """Synthesizes board, components, wires, and code from a natural language prompt."""
    data = await agent_service.generate_prompt_to_circuit(
        prompt=req.prompt,
        board_kind=req.boardKind,
    )
    return PromptToCircuitResponse(**data)


# ---------------------------------------------------------------------------
# Session History Persistence
# ---------------------------------------------------------------------------


@router.get("/sessions", response_model=list[SessionSummary])
async def list_sessions(db: AsyncSession = Depends(get_db)) -> list[SessionSummary]:
    """Lists saved conversation sessions ordered by most recent."""
    stmt = select(AgentSession).order_by(desc(AgentSession.updated_at)).limit(50)
    result = await db.execute(stmt)
    sessions = result.scalars().all()

    summaries: list[SessionSummary] = []
    for s in sessions:
        summaries.append(
            SessionSummary(
                id=s.id,
                title=s.title,
                created_at=s.created_at.isoformat(),
                updated_at=s.updated_at.isoformat(),
                message_count=len(s.messages) if s.messages else 0,
            )
        )
    return summaries


@router.post("/sessions", response_model=SessionSummary)
async def create_session(
    title: str = "Hardware Assistant Chat",
    db: AsyncSession = Depends(get_db),
) -> SessionSummary:
    """Creates a new agent chat session."""
    session_id = str(uuid.uuid4())
    new_session = AgentSession(id=session_id, title=title)
    db.add(new_session)
    await db.commit()
    await db.refresh(new_session)

    return SessionSummary(
        id=new_session.id,
        title=new_session.title,
        created_at=new_session.created_at.isoformat(),
        updated_at=new_session.updated_at.isoformat(),
        message_count=0,
    )


@router.get("/sessions/{session_id}")
async def get_session_messages(
    session_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Fetches all messages for a given session."""
    stmt = select(AgentSession).where(AgentSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    msg_stmt = (
        select(AgentMessage)
        .where(AgentMessage.session_id == session_id)
        .order_by(AgentMessage.timestamp)
    )
    msg_result = await db.execute(msg_stmt)
    messages = msg_result.scalars().all()

    return {
        "id": session.id,
        "title": session.title,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "timestamp": m.timestamp,
            }
            for m in messages
        ],
    }


@router.delete("/sessions/{session_id}")
async def delete_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    """Deletes an agent chat session."""
    stmt = select(AgentSession).where(AgentSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    await db.delete(session)
    await db.commit()
    return {"success": True}
