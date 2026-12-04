"""The notebook agent, as a server-sent event stream.

Unlike /anthropic, which relays a request the browser built, the loop runs here:
the model asks for a tool, the tool reads the user's data on the server, and the
result goes back to the model. The browser only watches.

Same billing rule as the rest of the app: the caller's own Anthropic key, sent
as `x-user-api-key`, and no server-side fallback.
"""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from pydantic_ai.models.anthropic import AnthropicModel
from pydantic_ai.providers.anthropic import AnthropicProvider

from app.agent.runner import run_agent, sse
from app.agent.store import SqlNotebookStore
from app.agent.tools import AgentDeps
from app.auth import get_current_user
from app.routers.ai import _PRICE_PER_M, _cost_usd, _log_usage

router = APIRouter(prefix="/agent", tags=["agent"])


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=40_000)


class RunRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=8_000)
    history: list[Turn] = Field(default_factory=list, max_length=60)
    model: str
    doc_id: str
    cell_id: str
    # The browser's local date. The server's clock is UTC, and "this week"
    # has to mean the user's week.
    today: date | None = None
    context: str = Field(default="", max_length=12_000)


@router.post("/run")
async def run(
    body: RunRequest,
    user_id: str = Depends(get_current_user),
    x_user_api_key: str | None = Header(default=None),
):
    api_key = (x_user_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="No Anthropic API key provided. Set your key in the model settings panel.",
        )
    if body.model not in _PRICE_PER_M:
        raise HTTPException(status_code=400, detail=f"Model not available to the agent: {body.model}")

    model = AnthropicModel(body.model, provider=AnthropicProvider(api_key=api_key))
    deps = AgentDeps(store=SqlNotebookStore(user_id), today=body.today or date.today())

    async def stream():
        async for event in run_agent(
            prompt=body.prompt,
            history=[t.model_dump() for t in body.history],
            model=model,
            deps=deps,
            context=body.context,
        ):
            if event["type"] == "done":
                usage = event["usage"]
                acc = {**usage, "web_search": 0}
                event["cost_usd"] = _cost_usd(body.model, acc)
                try:
                    await _log_usage(user_id, body.doc_id, body.cell_id, body.model, acc)
                except Exception:
                    pass  # metering must never break the answer
            yield sse(event)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
