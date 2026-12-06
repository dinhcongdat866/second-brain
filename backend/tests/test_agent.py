"""
The notebook agent, without a network: a scripted model stands in for Claude
and an in-memory store stands in for Postgres.

What is pinned here: the Yjs readers return what the browser wrote, the event
stream comes out in the order the UI relies on, a runaway run is cut off, and
no tool can be talked into reading another user's data.

    pytest backend/tests/test_agent.py
"""
import asyncio
import os
import sys
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("DATABASE_URL", "postgresql://unused:unused@localhost/unused")

from pycrdt import Array, Doc, Map, Text, XmlElement, XmlFragment, XmlText  # noqa: E402
from pydantic_ai.messages import ModelRequest, ModelResponse, ToolReturnPart  # noqa: E402
from pydantic_ai.models.function import AgentInfo, DeltaToolCall, FunctionModel  # noqa: E402

from app.agent import ydocs  # noqa: E402
from app.agent.runner import MAX_MODEL_REQUESTS, run_agent, summarize, to_history  # noqa: E402
from app.agent.tools import AgentDeps, agent  # noqa: E402

ALICE = "alice-uuid"
BOB = "bob-uuid"
TODAY = date(2026, 12, 4)  # a Friday; its week starts 2026-11-30


# --------------------------------------------------------------------------
# Fixtures: documents written the way the browser writes them
# --------------------------------------------------------------------------

def planner_update(todos: dict[str, list[tuple[str, bool]]], week: str = "2026-11-30") -> bytes:
    doc = Doc()
    days = {
        day: Array([Map({"id": f"{day}-{i}", "text": text, "done": done})
                    for i, (text, done) in enumerate(todos.get(day, []))])
        for day in ydocs.DAY_KEYS
    }
    doc.get("weeklyPlans", type=Map)["global"] = Map(
        {"weekStart": week, "weeks": Map({week: Map(days)})}
    )
    return doc.get_update()


def registry_update(names: dict[str, str]) -> bytes:
    doc = Doc()
    docs = doc.get("docs", type=Map)
    for doc_id, name in names.items():
        docs[doc_id] = Map({"name": name, "createdAt": "2026-12-01", "updatedAt": "2026-12-02"})
    return doc.get_update()


def notebook_update() -> bytes:
    doc = Doc()
    cells = doc.get("prosemirror", type=XmlFragment).children
    cells.append(XmlElement("markdown_cell", {"id": "c1"}, [
        XmlElement("heading", {"level": "2"}, [XmlText("Kế hoạch")]),
        XmlElement("paragraph", {}, [XmlText("Dòng một"), XmlElement("hard_break"), XmlText("dòng hai")]),
        XmlElement("blockquote", {}, [XmlElement("paragraph", {}, [XmlText("trích")])]),
    ]))
    cells.append(XmlElement("ai_cell", {"id": "c2"}))
    cells.append(XmlElement("weekly_planner_cell", {"id": "c3"}))
    doc.get("aiThreads", type=Map)["c2"] = Array([
        Map({"role": "user", "content": Text("Hỏi")}),
        Map({"role": "assistant", "content": Text("Đáp")}),
    ])
    return doc.get_update()


class MemoryStore:
    """Same shape as SqlNotebookStore: bound to one user, no way to name another."""

    def __init__(self, user_id: str, docs: dict, money: dict | None = None) -> None:
        self._user_id = user_id
        self._docs = docs
        self._money = money or {}

    async def doc_updates(self, doc_id: str) -> list[bytes]:
        return self._docs.get((self._user_id, doc_id), [])

    async def search(self, query: str, limit: int) -> list[dict]:
        hits = [
            {"cell_id": "c1", "doc_id": doc_id, "content": f"note about {query}", "score": 0.91}
            for (user, doc_id) in self._docs
            if user == self._user_id and not doc_id.startswith("__")
        ]
        return hits[:limit]

    async def money_entries(self, date_from: str, date_to: str) -> list[dict]:
        return [e for e in self._money.get(self._user_id, []) if date_from <= e["date"] <= date_to]


def world() -> dict:
    return {
        (ALICE, ydocs.PLANNER_DOC_ID): [planner_update({
            "mon": [("Viết báo cáo", True)],
            "thu": [("{c=red}Gọi ngân hàng{/c}", False), ("Tập gym", False)],
        })],
        (ALICE, ydocs.REGISTRY_DOC_ID): [registry_update({"doc-alice": "Nhật ký"})],
        (ALICE, "doc-alice"): [notebook_update()],
        (BOB, ydocs.REGISTRY_DOC_ID): [registry_update({"doc-bob": "Bob's notes"})],
        (BOB, "doc-bob"): [notebook_update()],
    }


def deps_for(user: str, money: dict | None = None) -> AgentDeps:
    return AgentDeps(store=MemoryStore(user, world(), money), today=TODAY)


# --------------------------------------------------------------------------
# A scripted model: call these tools in turn, then answer
# --------------------------------------------------------------------------

def scripted(calls: list[tuple[str, str]], answer: str = "Xong.") -> FunctionModel:
    async def stream(messages: list, info: AgentInfo):
        returned = sum(
            1 for m in messages if isinstance(m, ModelRequest)
            for part in m.parts if isinstance(part, ToolReturnPart)
        )
        if returned < len(calls):
            name, args = calls[returned]
            yield {0: DeltaToolCall(name=name, json_args=args, tool_call_id=f"call-{returned}")}
        else:
            for word in answer.split(" "):
                yield word + " "

    return FunctionModel(stream_function=stream)


def collect(model, deps: AgentDeps, prompt: str = "hỏi") -> list[dict]:
    async def go():
        return [e async for e in run_agent(prompt=prompt, history=[], model=model, deps=deps)]
    return asyncio.run(go())


def tool_result(tool: str, args: str, deps: AgentDeps) -> dict:
    """Run one tool through the agent and hand back what the model was shown."""
    seen: dict = {}

    async def stream(messages: list, info: AgentInfo):
        for m in messages:
            if isinstance(m, ModelRequest):
                for part in m.parts:
                    if isinstance(part, ToolReturnPart):
                        seen["content"] = part.content
        if "content" in seen:
            yield "ok"
        else:
            yield {0: DeltaToolCall(name=tool, json_args=args, tool_call_id="call-0")}

    collect(FunctionModel(stream_function=stream), deps)
    return seen["content"]


# --------------------------------------------------------------------------
# Yjs readers
# --------------------------------------------------------------------------

def test_week_plan_strips_style_markers_and_keeps_done_flags():
    plan = ydocs.read_week_plan(world()[(ALICE, ydocs.PLANNER_DOC_ID)], "2026-11-30")
    assert plan["days"]["mon"] == [{"text": "Viết báo cáo", "done": True}]
    assert plan["days"]["thu"] == [
        {"text": "Gọi ngân hàng", "done": False},
        {"text": "Tập gym", "done": False},
    ]
    assert plan["weeks_with_data"] == ["2026-11-30"]


def test_week_plan_for_a_week_never_opened_is_empty_not_an_error():
    plan = ydocs.read_week_plan(world()[(ALICE, ydocs.PLANNER_DOC_ID)], "2026-01-05")
    assert plan["days"] == {}


def test_monday_of():
    assert ydocs.monday_of(TODAY) == "2026-11-30"
    assert ydocs.monday_of(date(2026, 11, 30)) == "2026-11-30"
    assert ydocs.monday_of(date(2026, 12, 6)) == "2026-11-30"


def test_cells_come_out_in_order_with_readable_text():
    cells = ydocs.read_cells([notebook_update()])
    assert [c["kind"] for c in cells] == ["markdown_cell", "ai_cell", "weekly_planner_cell"]
    assert cells[0]["text"] == "## Kế hoạch\nDòng một\ndòng hai\n> trích"
    assert cells[1]["text"] == "User: Hỏi\nAI: Đáp"
    assert cells[2]["text"] == ""


def test_snapshot_plus_delta_reads_like_the_merged_document():
    doc = Doc()
    docs = doc.get("docs", type=Map)
    docs["a"] = Map({"name": "First", "updatedAt": "2026-12-01"})
    snapshot = doc.get_update()
    before = doc.get_state()
    docs["b"] = Map({"name": "Second", "updatedAt": "2026-12-03"})
    delta = doc.get_update(before)
    assert [d["name"] for d in ydocs.read_registry([snapshot, delta])] == ["Second", "First"]


# --------------------------------------------------------------------------
# The run, as the browser sees it
# --------------------------------------------------------------------------

def test_events_arrive_as_step_running_step_done_text_done():
    events = collect(scripted([("get_week_plan", "{}")], "Còn 2 việc."), deps_for(ALICE))
    kinds = [(e["type"], e.get("status")) for e in events]
    assert kinds[0] == ("step", "running")
    assert kinds[1] == ("step", "done")
    assert kinds[-1] == ("done", None)
    assert all(k == ("text", None) for k in kinds[2:-1])
    assert "".join(e["delta"] for e in events if e["type"] == "text").strip() == "Còn 2 việc."

    running, finished = events[0], events[1]
    assert running["tool"] == "get_week_plan" and running["args"] == {}
    assert finished["id"] == running["id"]
    assert finished["summary"] == "week 2026-11-30: 3 todos, 2 open"
    assert events[-1]["usage"]["requests"] == 2


def test_a_question_needing_two_tools_runs_both():
    events = collect(
        scripted([("list_documents", "{}"), ("read_document", '{"doc_id": "doc-alice"}')]),
        deps_for(ALICE),
    )
    done = [e for e in events if e["type"] == "step" and e["status"] == "done"]
    assert [e["tool"] for e in done] == ["list_documents", "read_document"]
    assert done[1]["summary"].startswith("Nhật ký: 2 cells")


def test_a_run_that_never_answers_is_cut_off():
    forever = scripted([("list_documents", "{}")] * 50)
    events = collect(forever, deps_for(ALICE))
    assert events[-1]["type"] == "error"
    assert str(MAX_MODEL_REQUESTS) in events[-1]["message"]
    assert not any(e["type"] == "done" for e in events)


def test_a_failing_model_ends_the_stream_with_an_error_event():
    async def stream(messages: list, info: AgentInfo):
        raise RuntimeError("invalid x-api-key")
        yield ""  # pragma: no cover

    events = collect(FunctionModel(stream_function=stream), deps_for(ALICE))
    assert events == [{"type": "error", "message": "invalid x-api-key"}]


# --------------------------------------------------------------------------
# Tools
# --------------------------------------------------------------------------

def test_week_plan_defaults_to_the_users_current_week():
    result = tool_result("get_week_plan", "{}", deps_for(ALICE))
    assert result["week_start"] == "2026-11-30"
    assert (result["total"], result["open"]) == (3, 2)
    thursday = result["days"][3]
    assert (thursday["date"], thursday["weekday"]) == ("2026-12-03", "Thursday")
    assert [todo["text"] for todo in thursday["todos"]] == ["Gọi ngân hàng", "Tập gym"]


def test_week_plan_accepts_any_day_inside_the_week():
    result = tool_result("get_week_plan", '{"day": "2026-12-06"}', deps_for(ALICE))
    assert result["week_start"] == "2026-11-30" and result["found"] is True


def test_bad_arguments_come_back_as_a_hint_not_a_crash():
    assert tool_result("get_week_plan", '{"day": "next week"}', deps_for(ALICE))["found"] is False
    backwards = '{"date_from": "2026-12-05", "date_to": "2026-12-01"}'
    assert tool_result("get_spending", backwards, deps_for(ALICE))["found"] is False


def test_search_results_carry_the_document_name():
    result = tool_result("search_notes", '{"query": "ngân hàng"}', deps_for(ALICE))
    assert result["results"][0]["doc_name"] == "Nhật ký"
    assert result["results"][0]["doc_id"] == "doc-alice"


def test_spending_totals_separate_expenses_from_income():
    money = {ALICE: [
        {"date": "2026-12-01", "amount": -45_000, "category": "Food & Drink", "counterparty": None, "text": "cà phê"},
        {"date": "2026-12-02", "amount": -300_000, "category": "Shopping", "counterparty": None, "text": "áo"},
        {"date": "2026-12-03", "amount": 10_000_000, "category": "Salary", "counterparty": None, "text": "lương"},
        {"date": "2026-11-20", "amount": -999_000, "category": "Shopping", "counterparty": None, "text": "ngoài khoảng"},
    ]}
    args = '{"date_from": "2026-12-01", "date_to": "2026-12-04"}'
    result = tool_result("get_spending", args, deps_for(ALICE, money))
    assert result["spent"] == 345_000 and result["income"] == 10_000_000
    assert result["spent_by_category"] == {"Shopping": 300_000, "Food & Drink": 45_000}
    assert result["largest_expenses"][0]["text"] == "áo"


def test_a_long_document_is_cut_and_says_so():
    doc = Doc()
    cells = doc.get("prosemirror", type=XmlFragment).children
    for i in range(5):
        cells.append(XmlElement("markdown_cell", {"id": f"c{i}"},
                                [XmlElement("paragraph", {}, [XmlText("x" * 3000)])]))
    docs = {(ALICE, "big"): [doc.get_update()]}
    deps = AgentDeps(store=MemoryStore(ALICE, docs), today=TODAY)
    result = tool_result("read_document", '{"doc_id": "big"}', deps)
    assert result["truncated"] is True
    assert sum(len(c["text"]) for c in result["cells"]) == 8000


# --------------------------------------------------------------------------
# find_todos: the whole planner, not one week
# --------------------------------------------------------------------------

def year_planner() -> bytes:
    """Three weeks, months apart, written like the browser writes them."""
    doc = Doc()
    weeks = {
        "2026-01-05": {"tue": [("Đăng ký phòng gym", True)]},
        "2026-06-15": {
            "mon": [("Cafe với Mai", True)],
            "sat": [("Ra quận 1 hít thở không khí", True), ("Go to cafe, đọc sách", False)],
        },
        "2026-11-30": {"thu": [("Gọi ngân hàng", False)], "fri": [("Bank statement", True)]},
    }
    doc.get("weeklyPlans", type=Map)["global"] = Map({
        "weekStart": "2026-11-30",
        "weeks": Map({
            week: Map({
                day: Array([Map({"id": f"{week}-{day}-{i}", "text": text, "done": done})
                            for i, (text, done) in enumerate(days.get(day, []))])
                for day in ydocs.DAY_KEYS
            })
            for week, days in weeks.items()
        }),
    })
    return doc.get_update()


def year_deps(user: str = ALICE) -> AgentDeps:
    docs = {(ALICE, ydocs.PLANNER_DOC_ID): [year_planner()]}
    return AgentDeps(store=MemoryStore(user, docs), today=TODAY)


def find(args: str, deps: AgentDeps | None = None) -> dict:
    return tool_result("find_todos", args, deps or year_deps())


def test_all_todos_come_out_oldest_first_with_their_real_dates():
    todos = ydocs.read_all_todos([year_planner()])
    assert [t["date"] for t in todos] == [
        "2026-01-06", "2026-06-15", "2026-06-20", "2026-06-20", "2026-12-03", "2026-12-04",
    ]
    assert todos[2] == {"date": "2026-06-20", "text": "Ra quận 1 hít thở không khí", "done": True}


def test_the_oldest_todo_is_one_call_away():
    result = find('{"order": "oldest", "limit": 1}')
    assert result["todos"] == ["2026-01-06 Tue [x] Đăng ký phòng gym"]
    assert result["total_matching"] == 6 and result["truncated"] is True
    assert result["planner_covers"] == ["2026-01-06", "2026-12-04"]


def test_keywords_ignore_accents_and_case():
    result = find('{"keywords": ["hit tho", "KHÔNG KHÍ"]}')
    assert result["todos"] == ["2026-06-20 Sat [x] Ra quận 1 hít thở không khí"]


def test_any_keyword_matches_and_more_matches_rank_first():
    result = find('{"keywords": ["cafe", "đọc sách", "coffee"]}')
    assert result["todos"] == [
        "2026-06-20 Sat [ ] Go to cafe, đọc sách",
        "2026-06-15 Mon [x] Cafe với Mai",
    ]


def test_keywords_match_whole_words_only():
    assert find('{"keywords": ["an"]}')["found"] is False       # not inside "ngân" or "Bank"
    assert find('{"keywords": ["bank"]}')["total_matching"] == 1


def test_dates_and_status_narrow_the_list():
    result = find('{"date_from": "2026-06-01", "date_to": "2026-06-30", "status": "open"}')
    assert result["todos"] == ["2026-06-20 Sat [ ] Go to cafe, đọc sách"]
    assert find('{"status": "open"}')["open_matching"] == 2


def test_without_keywords_a_period_is_listed_for_the_model_to_read():
    result = find('{"date_from": "2026-06-01", "date_to": "2026-06-30", "order": "oldest"}')
    assert len(result["todos"]) == 3 and result["truncated"] is False


def test_find_todos_bad_date_and_empty_planner():
    assert find('{"date_from": "June"}')["found"] is False
    assert find("{}", year_deps(BOB)) == {"found": False, "hint": "The planner is empty."}


# --------------------------------------------------------------------------
# One user cannot reach another's data
# --------------------------------------------------------------------------

def test_no_tool_takes_an_argument_that_names_a_user():
    for name, tool in agent._function_toolset.tools.items():
        params = tool.tool_def.parameters_json_schema.get("properties", {})
        assert not any("user" in p.lower() for p in params), (name, list(params))


def test_another_users_document_id_reads_as_not_found():
    result = tool_result("read_document", '{"doc_id": "doc-alice"}', deps_for(BOB))
    assert result == {"found": False, "hint": "No such document. Use an id from list_documents."}


def test_each_user_lists_and_searches_only_their_own_documents():
    assert [d["doc_id"] for d in tool_result("list_documents", "{}", deps_for(BOB))["documents"]] == ["doc-bob"]
    hits = tool_result("search_notes", '{"query": "x"}', deps_for(BOB))["results"]
    assert {h["doc_id"] for h in hits} == {"doc-bob"}


def test_a_user_without_a_planner_does_not_see_someone_elses():
    result = tool_result("get_week_plan", "{}", deps_for(BOB))
    assert result == {"found": False, "hint": "The planner is empty."}


def test_internal_documents_are_not_readable_as_documents():
    result = tool_result("read_document", '{"doc_id": "__weekly-planner__"}', deps_for(ALICE))
    assert result["found"] is False


# --------------------------------------------------------------------------
# Small pieces
# --------------------------------------------------------------------------

def test_history_maps_roles_and_drops_empty_turns():
    history = to_history([
        {"role": "user", "content": "một"},
        {"role": "assistant", "content": ""},
        {"role": "assistant", "content": "hai"},
    ])
    assert [type(m) for m in history] == [ModelRequest, ModelResponse]


def test_summaries_read_as_one_short_line():
    assert summarize("search_notes", {"results": [1, 2]}) == "2 excerpts"
    assert summarize("read_document", {"found": False}) == "nothing found"
    assert summarize("find_todos", {"todos": ["a", "b"], "total_matching": 9}) == "2 of 9 todos"
    assert summarize("unknown", "text") == ""
