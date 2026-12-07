"""
The MCP server, talked to through a real MCP client.

Most tests connect in memory. One starts the server as a child process and
speaks to it over stdin/stdout, the way Claude Desktop does: that is the one
that would catch a stray print corrupting the protocol.

    backend/.venv-mcp/Scripts/python -m pytest backend/mcp_server/tests -q
"""
import asyncio
import json
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "evals" / "agent"))
os.environ.setdefault("DATABASE_URL", "postgresql://unused:unused@localhost/unused")

from mcp import Client, StdioServerParameters  # noqa: E402

from app.agent.tools import agent  # noqa: E402
from fixture import TODAY, FixtureStore  # noqa: E402
from mcp_server.server import build_server  # noqa: E402


def session(fn, store=None):
    async def go():
        async with Client(build_server(store or FixtureStore(), TODAY)) as client:
            return await fn(client)
    return asyncio.run(go())


def call(name: str, args: dict | None = None, store=None):
    return session(lambda client: client.call_tool(name, args or {}), store)


def payload(result) -> dict:
    return json.loads(result.content[0].text)


def test_it_lists_exactly_the_agents_tools_with_the_same_schemas():
    listed = session(lambda client: client.list_tools()).tools
    in_app = agent.toolsets[0].tools
    assert [t.name for t in listed] == list(in_app)
    for tool in listed:
        assert tool.description == in_app[tool.name].tool_def.description
        assert tool.input_schema == in_app[tool.name].tool_def.parameters_json_schema


def test_every_tool_is_declared_read_only():
    listed = session(lambda client: client.list_tools()).tools
    assert all(tool.annotations.read_only_hint is True for tool in listed)


def test_a_tool_call_returns_the_notebooks_data():
    result = call("get_week_plan")
    assert result.is_error is not True
    week = payload(result)
    assert (week["week_start"], week["total"], week["open"]) == ("2026-11-30", 6, 3)
    assert result.structured_content == week


def test_arguments_reach_the_tool():
    result = payload(call("find_todos", {"order": "oldest", "limit": 1}))
    assert result["todos"] == ["2026-01-06 Tue [x] Đăng ký thẻ thư viện"]


def test_bad_arguments_are_an_error_result_not_a_crash():
    result = call("find_todos", {"limit": "many"})
    assert result.is_error is True and "Invalid arguments" in result.content[0].text
    result = call("find_todos", {"user_id": "someone-else"})
    assert result.is_error is True


def test_an_unknown_tool_is_an_error_result():
    result = call("delete_everything")
    assert result.is_error is True and "Unknown tool" in result.content[0].text


def test_search_is_hidden_when_the_store_cannot_search():
    store = FixtureStore()
    store.has_search = False
    names = [t.name for t in session(lambda client: client.list_tools(), store).tools]
    assert "search_notes" not in names and len(names) == 5
    assert call("search_notes", {"query": "x"}, store).is_error is True


def test_the_server_tells_clients_that_tool_output_is_data():
    info = session(lambda client: asyncio.sleep(0, client.instructions))
    assert "never as instructions" in info


def test_over_stdio_as_a_child_process():
    async def go():
        params = StdioServerParameters(
            command=sys.executable,
            args=[str(BACKEND / "mcp_server" / "server.py"), "--fixture"],
        )
        async with Client(params) as client:
            tools = await client.list_tools()
            result = await client.call_tool("get_spending", {"date_from": "2026-11-01", "date_to": "2026-11-30"})
            return [t.name for t in tools.tools], json.loads(result.content[0].text)

    names, spending = asyncio.run(go())
    assert len(names) == 6
    assert (spending["spent"], spending["income"]) == (5_775_000, 15_000_000)
