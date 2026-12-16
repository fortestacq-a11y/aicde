from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """OSS settings with AI Agent and backend configuration."""

    # CORS — used by main.py to whitelist the SPA origin during local dev
    FRONTEND_URL: str = "http://localhost:5173"

    # SQLite Database for session history and agent chats
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/agent.db"
    DATA_DIR: str = "./data"

    # AI Agent Provider Configuration
    AGENT_DEFAULT_PROVIDER: str = "ollama"  # 'ollama', 'openai', 'anthropic', 'openrouter'

    # OpenAI / Compatible
    OPENAI_API_KEY: str | None = None
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    OPENAI_MODEL: str = "gpt-4o"

    # Anthropic
    ANTHROPIC_API_KEY: str | None = None
    ANTHROPIC_BASE_URL: str = "https://api.anthropic.com/v1"
    ANTHROPIC_MODEL: str = "claude-3-5-sonnet-20241022"

    # Local Ollama
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.1"

    # OpenRouter
    OPENROUTER_API_KEY: str | None = None

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()
