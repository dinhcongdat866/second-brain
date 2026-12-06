"""
Read the notebook's Yjs documents from Python.

The browser is the only writer; this module only decodes what it stored. Each
function takes the raw updates (snapshot first, then pending deltas) and returns
plain data, so a caller can run it in a worker thread and never hold a Doc.
"""
import re
from datetime import date, timedelta

from pycrdt import Array, Doc, Map, Text, XmlElement, XmlFragment, XmlText

PLANNER_DOC_ID = "__weekly-planner__"
REGISTRY_DOC_ID = "__registry__"

DAY_KEYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")

# Weekly todos carry inline style markers: {c=red}text{/c}.
_STYLE_MARKER = re.compile(r"\{[cbs]=[^}]+\}|\{/[cbs]\}")


def build_doc(updates: list[bytes]) -> Doc:
    doc = Doc(skip_gc=True)
    for update in updates:
        doc.apply_update(update)
    return doc


def monday_of(day: date) -> str:
    return (day - timedelta(days=day.weekday())).isoformat()


def _plain(value):
    """Shared types to plain Python, recursively."""
    if isinstance(value, Map):
        return {k: _plain(value[k]) for k in value.keys()}
    if isinstance(value, Array):
        return [_plain(v) for v in value]
    if isinstance(value, Text):
        return str(value)
    return value


def read_week_plan(updates: list[bytes], week_start: str) -> dict:
    """Todos for the week starting on `week_start` (a Monday, 'YYYY-MM-DD')."""
    doc = build_doc(updates)
    plans = doc.get("weeklyPlans", type=Map)
    plan = plans["global"] if "global" in plans.keys() else None
    weeks = plan["weeks"] if plan is not None and "weeks" in plan.keys() else None
    stored = sorted(weeks.keys()) if weeks is not None else []
    days: dict[str, list[dict]] = {}
    if weeks is not None and week_start in weeks.keys():
        week = _plain(weeks[week_start])
        for key in DAY_KEYS:
            days[key] = [
                {
                    "text": _STYLE_MARKER.sub("", str(todo.get("text", ""))).strip(),
                    "done": bool(todo.get("done")),
                }
                for todo in week.get(key, [])
                if isinstance(todo, dict)
            ]
    return {"week_start": week_start, "days": days, "weeks_with_data": stored}


def read_all_todos(updates: list[bytes]) -> list[dict]:
    """Every todo of every week, oldest first: {date, text, done}."""
    doc = build_doc(updates)
    plans = doc.get("weeklyPlans", type=Map)
    plan = plans["global"] if "global" in plans.keys() else None
    weeks = _plain(plan["weeks"]) if plan is not None and "weeks" in plan.keys() else {}
    todos: list[dict] = []
    for week_start in sorted(weeks):
        try:
            monday = date.fromisoformat(week_start)
        except ValueError:
            continue
        week = weeks[week_start] if isinstance(weeks[week_start], dict) else {}
        for offset, key in enumerate(DAY_KEYS):
            for todo in week.get(key, []):
                if not isinstance(todo, dict):
                    continue
                text = _STYLE_MARKER.sub("", str(todo.get("text", ""))).strip()
                if text:
                    todos.append({
                        "date": (monday + timedelta(days=offset)).isoformat(),
                        "text": text,
                        "done": bool(todo.get("done")),
                    })
    return todos


def read_registry(updates: list[bytes]) -> list[dict]:
    """The user's documents: id, name and when each last changed."""
    doc = build_doc(updates)
    docs = _plain(doc.get("docs", type=Map))
    out = [
        {
            "doc_id": doc_id,
            "name": str(meta.get("name") or "Untitled"),
            "updated_at": str(meta.get("updatedAt") or ""),
        }
        for doc_id, meta in docs.items()
        if isinstance(meta, dict)
    ]
    out.sort(key=lambda d: d["updated_at"], reverse=True)
    return out


def _block_text(node) -> str:
    if isinstance(node, XmlText):
        return "".join(part for part, _ in node.diff() if isinstance(part, str))
    if not isinstance(node, XmlElement):
        return ""
    if node.tag == "hard_break":
        return "\n"
    if node.tag == "horizontal_rule":
        return "---"
    inner = [_block_text(child) for child in node.children]
    if node.tag == "heading":
        level = dict(node.attributes).get("level") or 1
        return "#" * int(level) + " " + "".join(inner)
    if node.tag == "blockquote":
        return "\n".join("> " + line for line in "\n".join(inner).splitlines())
    return "".join(inner)


def read_cells(updates: list[bytes]) -> list[dict]:
    """A document as an ordered list of cells: {cell_id, kind, text}."""
    doc = build_doc(updates)
    threads = _plain(doc.get("aiThreads", type=Map))
    cells: list[dict] = []
    for cell in doc.get("prosemirror", type=XmlFragment).children:
        if not isinstance(cell, XmlElement):
            continue
        cell_id = str(dict(cell.attributes).get("id") or "")
        if cell.tag == "markdown_cell":
            text = "\n".join(_block_text(block) for block in cell.children).strip()
        elif cell.tag == "ai_cell":
            turns = threads.get(cell_id) or []
            text = "\n".join(
                ("User: " if turn.get("role") == "user" else "AI: ") + str(turn.get("content", ""))
                for turn in turns
                if isinstance(turn, dict)
            )
        else:
            text = ""
        cells.append({"cell_id": cell_id, "kind": cell.tag, "text": text})
    return cells
