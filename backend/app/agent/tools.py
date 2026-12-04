"""
The notebook agent and its read-only tools.

Every tool reads through `ctx.deps.store`, which is bound to the signed-in
user. Results are capped here, because whatever a tool returns is paid for
again on every later step of the same run.
"""
import asyncio
from dataclasses import dataclass, field
from datetime import date, timedelta

from pydantic_ai import Agent, RunContext

from app.agent import ydocs
from app.agent.store import NotebookStore

SEARCH_SNIPPET_CHARS = 500
DOCUMENT_CHARS = 8000
MAX_SPENDING_DAYS = 366


@dataclass
class AgentDeps:
    store: NotebookStore
    today: date
    # Per-run cache, so a second tool call does not decode the registry again.
    cache: dict = field(default_factory=dict)


agent: Agent[AgentDeps, str] = Agent(deps_type=AgentDeps, name="notebook")


def _parse_day(value: str) -> date | None:
    try:
        return date.fromisoformat(value.strip()[:10])
    except ValueError:
        return None


async def _documents(deps: AgentDeps) -> list[dict]:
    if "documents" not in deps.cache:
        updates = await deps.store.doc_updates(ydocs.REGISTRY_DOC_ID)
        deps.cache["documents"] = (
            await asyncio.to_thread(ydocs.read_registry, updates) if updates else []
        )
    return deps.cache["documents"]


async def _doc_name(deps: AgentDeps, doc_id: str) -> str:
    for doc in await _documents(deps):
        if doc["doc_id"] == doc_id:
            return doc["name"]
    return "Untitled"


@agent.tool
async def search_notes(ctx: RunContext[AgentDeps], query: str, limit: int = 5) -> dict:
    """Find notes by meaning across all of the user's documents.

    Returns short excerpts. Call read_document to see a whole document.

    Args:
        query: what to look for, in the user's own words and language.
        limit: how many excerpts to return, 1 to 10.
    """
    rows = await ctx.deps.store.search(query, max(1, min(limit, 10)))
    return {
        "results": [
            {
                "doc_id": r["doc_id"],
                "doc_name": await _doc_name(ctx.deps, r["doc_id"]),
                "cell_id": r["cell_id"],
                "score": round(r["score"], 2),
                "text": r["content"][:SEARCH_SNIPPET_CHARS],
            }
            for r in rows
        ]
    }


@agent.tool
async def list_documents(ctx: RunContext[AgentDeps]) -> dict:
    """List the user's documents with their ids, most recently changed first."""
    return {"documents": (await _documents(ctx.deps))[:100]}


@agent.tool
async def read_document(ctx: RunContext[AgentDeps], doc_id: str) -> dict:
    """Read one document, cell by cell, in order.

    Args:
        doc_id: an id from list_documents or search_notes.
    """
    updates = [] if doc_id.startswith("__") else await ctx.deps.store.doc_updates(doc_id)
    if not updates:
        return {"found": False, "hint": "No such document. Use an id from list_documents."}
    cells = await asyncio.to_thread(ydocs.read_cells, updates)
    out: list[dict] = []
    used = 0
    truncated = False
    for cell in cells:
        if not cell["text"]:
            continue
        room = DOCUMENT_CHARS - used
        if room <= 0:
            truncated = True
            break
        text = cell["text"]
        if len(text) > room:
            text, truncated = text[:room], True
        out.append({"cell_id": cell["cell_id"], "kind": cell["kind"], "text": text})
        used += len(text)
    return {
        "found": True,
        "doc_id": doc_id,
        "name": await _doc_name(ctx.deps, doc_id),
        "cells": out,
        "truncated": truncated,
    }


@agent.tool
async def get_week_plan(ctx: RunContext[AgentDeps], day: str | None = None) -> dict:
    """Read the weekly planner: every todo of one week, by day, with done or not.

    Args:
        day: any date inside the week wanted, as YYYY-MM-DD. Omit for this week.
    """
    target = ctx.deps.today if not day else _parse_day(day)
    if target is None:
        return {"found": False, "hint": "day must be a date like 2026-12-04."}
    week_start = ydocs.monday_of(target)
    updates = await ctx.deps.store.doc_updates(ydocs.PLANNER_DOC_ID)
    if not updates:
        return {"found": False, "hint": "The planner is empty."}
    plan = await asyncio.to_thread(ydocs.read_week_plan, updates, week_start)
    todos = [todo for day_todos in plan["days"].values() for todo in day_todos]
    monday = date.fromisoformat(week_start)
    # Dated and named: given bare keys like "fri", a model mislabels the day.
    days = [
        {
            "date": (monday + timedelta(days=i)).isoformat(),
            "weekday": (monday + timedelta(days=i)).strftime("%A"),
            "todos": plan["days"].get(key, []),
        }
        for i, key in enumerate(ydocs.DAY_KEYS)
    ]
    return {
        "found": bool(plan["days"]),
        "week_start": week_start,
        "days": days if plan["days"] else [],
        "total": len(todos),
        "open": sum(1 for todo in todos if not todo["done"]),
        "recent_weeks_with_data": plan["weeks_with_data"][-8:],
    }


@agent.tool
async def get_spending(ctx: RunContext[AgentDeps], date_from: str, date_to: str) -> dict:
    """Summarise the money log between two dates, inclusive. Amounts are in VND.

    Args:
        date_from: first day, YYYY-MM-DD.
        date_to: last day, YYYY-MM-DD.
    """
    start, end = _parse_day(date_from), _parse_day(date_to)
    if start is None or end is None or end < start:
        return {"found": False, "hint": "Give two dates like 2026-12-01, in order."}
    if end - start > timedelta(days=MAX_SPENDING_DAYS):
        return {"found": False, "hint": f"Ask for at most {MAX_SPENDING_DAYS} days at a time."}
    entries = await ctx.deps.store.money_entries(start.isoformat(), end.isoformat())
    expenses = [e for e in entries if e["amount"] < 0]
    by_category: dict[str, int] = {}
    for entry in expenses:
        by_category[entry["category"]] = by_category.get(entry["category"], 0) - entry["amount"]
    largest = sorted(expenses, key=lambda e: e["amount"])[:8]
    return {
        "found": bool(entries),
        "date_from": start.isoformat(),
        "date_to": end.isoformat(),
        "entries": len(entries),
        "spent": -sum(e["amount"] for e in expenses),
        "income": sum(e["amount"] for e in entries if e["amount"] > 0),
        "spent_by_category": dict(sorted(by_category.items(), key=lambda kv: -kv[1])),
        "largest_expenses": [
            {"date": e["date"], "amount": -e["amount"], "text": (e["text"] or "")[:120]}
            for e in largest
        ],
    }
