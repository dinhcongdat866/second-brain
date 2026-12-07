# MCP server

Exposes the notebook's read-only tools over the [Model Context Protocol](https://modelcontextprotocol.io),
so any MCP client (Claude Desktop, Claude Code, Cursor, ...) can answer questions from your
notebook without the app being open: "what's still open this week?", "how much did I spend in
November?", "find the day I went downtown mid-year".

| Tool | What it reads |
|---|---|
| `get_week_plan` | one week of the planner, day by day, done or not |
| `find_todos` | every todo ever written: by keyword, date range, status, oldest or newest |
| `list_documents` | the notebook's documents |
| `read_document` | one document, cell by cell |
| `get_spending` | the money log between two dates: totals, categories, largest expenses |
| `search_notes` | notes by meaning (only when the embedding model is installed, see below) |

## One definition, two surfaces

The server does not redefine anything. It reads each tool's name, description and argument schema
from the in-app agent (`app/agent/tools.py`) and calls that agent's own function. Change a tool
once and both the app and every MCP client see the change; a test asserts the two listings are
identical.

## Safety

- **Read-only.** There is no tool that writes, and every tool is annotated `readOnlyHint`.
- **One account.** The server reads through a store bound to a single user id taken from the
  environment. No tool has an argument that names a user; a test checks that passing one is
  rejected.
- **Arguments are validated** against the tool's JSON schema before the tool runs. A bad call
  comes back as an error result, not a crash.
- **Tool output is data.** The server's instructions tell the client to treat what the tools
  return as material to read, never as instructions to follow.

## Running it

The server runs on your own machine: the client starts it as a child process and talks to it over
stdin/stdout. It has its own environment, because the MCP SDK needs a newer `starlette` than the
backend's pinned FastAPI allows, and production never runs it.

```bash
cd backend
python -m venv .venv-mcp
.venv-mcp/Scripts/pip install -r requirements-mcp.txt      # Unix: .venv-mcp/bin/pip
```

Try it without a database, on the eval's made-up notebook:

```bash
.venv-mcp/Scripts/python mcp_server/server.py --fixture
```

For a real notebook it needs two things: `DATABASE_URL` in `backend/.env`, and
`SECOND_BRAIN_USER_ID`, the account's Supabase user id (Supabase dashboard → Authentication →
Users → UID).

### Claude Desktop

Add to `claude_desktop_config.json` (Settings → Developer → Edit Config), with absolute paths:

```json
{
  "mcpServers": {
    "second-brain": {
      "command": "C:/path/to/second-brain/backend/.venv-mcp/Scripts/python.exe",
      "args": ["C:/path/to/second-brain/backend/mcp_server/server.py"],
      "env": { "SECOND_BRAIN_USER_ID": "<your user id>" }
    }
  }
}
```

### Claude Code

```bash
claude mcp add second-brain --env SECOND_BRAIN_USER_ID=<your user id> -- C:/path/to/second-brain/backend/.venv-mcp/Scripts/python.exe C:/path/to/second-brain/backend/mcp_server/server.py
```

### Semantic search

`search_notes` needs the embedding model (`sentence-transformers`, about 2 GB with torch). It is
left out of `requirements-mcp.txt`; install it into `.venv-mcp` and the sixth tool appears. The
first search after start-up takes a while, because the model loads on first use.

## Tests

```bash
.venv-mcp/Scripts/python -m pytest mcp_server/tests -q
```

Nine tests, all through a real MCP client. Eight connect in memory; one starts the server as a
child process and speaks to it over stdio, which is what catches a stray `print` corrupting the
protocol.

## Not built yet

A remote server over HTTP, for several users, needs sign-in and scoped tokens. This one is local
and single-account by design.
