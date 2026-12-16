"""Pydantic schemas for Agent API requests and responses."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class AgentMessageSchema(BaseModel):
    id: str | None = None
    role: str  # user, assistant, system, tool
    content: str = ""
    tool_call_id: str | None = None
    tool_calls: list[dict[str, Any]] | None = None


class AgentChatRequest(BaseModel):
    messages: list[AgentMessageSchema]
    provider: str | None = None  # 'ollama', 'openai', 'anthropic', 'openrouter', 'backend'
    model: str | None = None
    apiKey: str | None = None
    baseUrl: str | None = None
    stream: bool = True
    session_id: str | None = None
    # Client-executed tool schemas. When present the backend forwards these
    # instead of its own (smaller) list, so the model sees the same tools the
    # browser actually implements.
    tools: list[dict[str, Any]] | None = None
    systemPrompt: str | None = None


class FileItem(BaseModel):
    name: str
    content: str


class DiagnoseRequest(BaseModel):
    errorMessage: str
    files: list[FileItem]
    boardKind: str = "arduino-uno"
    provider: str | None = None
    model: str | None = None
    apiKey: str | None = None
    baseUrl: str | None = None


class PromptToCircuitRequest(BaseModel):
    prompt: str
    boardKind: str = "arduino-uno"
    provider: str | None = None
    model: str | None = None
    apiKey: str | None = None


class PromptToCircuitResponse(BaseModel):
    success: bool
    boardKind: str
    components: list[dict[str, Any]] = Field(default_factory=list)
    wires: list[dict[str, Any]] = Field(default_factory=list)
    files: list[FileItem] = Field(default_factory=list)
    explanation: str = ""
    error: str | None = None


class SessionSummary(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str
    message_count: int = 0
