"""SQLAlchemy models for AI Agent sessions and message history."""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class AgentSession(Base):
    __tablename__ = "agent_sessions"

    id = Column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(255), default="Hardware Assistant Chat", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # lazy="selectin" prevents MissingGreenlet in async queries
    messages = relationship(
        "AgentMessage",
        back_populates="session",
        lazy="selectin",
        cascade="all, delete-orphan",
        order_by="AgentMessage.timestamp",
    )


class AgentMessage(Base):
    __tablename__ = "agent_messages"

    id = Column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    session_id = Column(String(64), ForeignKey("agent_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(32), nullable=False)  # user, assistant, system, tool
    content = Column(Text, default="", nullable=False)
    tool_calls = Column(Text, nullable=True)  # JSON-encoded array of tool calls
    tool_results = Column(Text, nullable=True)  # JSON-encoded tool results
    timestamp = Column(Integer, default=lambda: int(time.time() * 1000), nullable=False)

    session = relationship("AgentSession", back_populates="messages")
