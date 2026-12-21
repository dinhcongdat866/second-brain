// Flow translations share the diagram layout and source anchors with flows.js.
const englishFlows = {
  map: [
    'System architecture',
    'Where does a keystroke go in a signed-in notebook?',
    'If another device sees your edits but they disappear on reload, check /updates and /sync separately from the WebSocket connection.',
    [
      'React',
      'App chooses the document, resolves access and passes the editor container to the hook. React manages the surrounding interface.',
    ],
    [
      'ProseMirror',
      'Each edit produces a transaction. The editor applies it and updates the view. The ySync plugin connects ProseMirror to the prosemirror fragment. A separate path updates the search index when the content changes.',
    ],
    [
      'Y.Doc',
      'Each notebook has its own Y.Doc. The prosemirror XmlFragment holds editor content, while the aiThreads map holds conversations. The same change can reach all three destinations on the right through independent mechanisms.',
    ],
    [
      'IndexedDB',
      'IndexeddbPersistence attaches to the Y.Doc by database name. On the next visit, the editor waits for whenSynced before deciding whether it can render the local copy.',
      'Local copy',
    ],
    [
      'WebSocket',
      'The provider exchanges Yjs updates with peers in the same room through a relay. Awareness carries presence and cursor information. The relay validates the room token.',
      'Live collaboration',
    ],
    [
      'FastAPI',
      'The syncer batches changes and sends a delta over HTTP. The API stores a YjsUpdate. On the next read, /sync returns the base state and subsequent updates.',
    ],
  ],
  open: [
    'Opening a document',
    'Follow the ID in the address bar until the editor is ready to render.',
    'With an empty cache the editor waits for /sync. If the server has no state and the provider is still syncing, it waits up to two more seconds before considering initial content. See useNotebookEditor.ts at line 386.',
    [
      'Select document',
      'App reads the active ID and known IDs from the registry. Guests have their own in-memory list.',
    ],
    [
      'Resolve access',
      'Known IDs and guests resolve locally. For an unfamiliar ID, fetchShare checks ownership and write access. Tagging the result with the ID prevents a late response from opening the wrong document.',
    ],
    [
      'My document',
      'Guests work in memory. For signed-in users, pending imports take priority once IndexedDB is ready. Existing content renders immediately while server state merges in the background.',
    ],
    [
      'Shared with me',
      'SharedDocPage passes ownerId and readOnly to the editor hook. Shared documents use a separate local database name.',
    ],
    [
      'Missing',
      'A null fetchShare result displays DocNotFoundPage. On network failure, the hook assumes own to allow local access. The server checks permissions independently.',
    ],
  ],
  edit: [
    'Editing and cells',
    'Trace a slash command from selection to the rendered cell.',
    'If a cell exists in the document but looks wrong, compare its schema name with the nodeViews mapping in bindEditor.',
    [
      'Slash menu',
      'The plugin uses the slash position and current selection to remove the query, close the menu and run the chosen command.',
    ],
    [
      'Insert cell',
      'Commands use the schema to create nodes. When adding a cell type, check both insertion in the middle and appending at the end.',
    ],
    [
      'EditorView',
      'The editor maps node names to view classes. Shared documents use PersonalCellView for the three personal cell types.',
    ],
    [
      'Markdown',
      'Start with this NodeView for issues with the cell frame, focus or how content mounts in the DOM.',
    ],
    [
      'Conversation',
      'The cell receives the notebook Y.Doc and context functions. Each cell ID identifies its conversation thread.',
    ],
    [
      'Plan & money',
      'Both views receive a handle to the separate planner. Switching notebooks keeps the same week and wallets available.',
    ],
  ],
  save: [
    'Saving and syncing',
    'Three ways the client sends changes while editing, hiding a tab or closing the page.',
    'The save indicator has its own timer in wireSaveStatus. Check the HTTP response to confirm the server received a change.',
    [
      'Y.Doc change',
      'createYjsSyncer observes updates and skips the neon-sync origin so freshly fetched state is never echoed back.',
    ],
    [
      'Editing',
      'Each edit resets the timer. Without a baseline vector, persist may wait longer. It then encodes the missing changes and posts to /updates.',
      'After 4 idle seconds',
    ],
    [
      'Tab hidden',
      'The owner uses flush to read, merge and save full state. Link editors use flushAppend to append their changes.',
    ],
    [
      'Page closing',
      'flushBeacon makes a final attempt to send outstanding changes with a keepalive request.',
    ],
    [
      'Documents API',
      'Writers can append through /updates. Only owners can use /state to replace the base and clear merged updates through up_to.',
    ],
    [
      'Next read',
      'The server frames the base state and deltas. The client splits the frames, applies them to Y.Doc and lets the plugin refresh the editor.',
    ],
  ],
  share: [
    'Sharing and permissions',
    'Where does the application check read and write access for a shared link?',
    'Check the interface, relay and API independently. A placeholder for a personal cell describes what the view renders.',
    [
      'Owner',
      'The API checks that the caller holds the document before changing link access. Link editors cannot grant themselves more access.',
    ],
    [
      'Access policy',
      'The backend derives ownership and write access from the viewer and share settings. The /share response tells the UI how to open the page.',
    ],
    [
      'Interface',
      'The editor blocks editing for readers. AI, planner and money cells show placeholders on shared pages, even for link editors.',
    ],
    [
      'Yjs room',
      'The API issues a room token. The relay checks the room and signature, blocks write frames from readers and closes the connection on expiry.',
    ],
    [
      'Persistence',
      'The API verifies write access before appending a delta under owner_id. Only the owner can replace the base state.',
    ],
  ],
  history: [
    'Restoring a version',
    'How a historical snapshot becomes an edit that other devices receive.',
    'History belongs to the current Y.Doc. Restoring the notebook leaves the separate __weekly-planner__ document unchanged.',
    [
      'Take snapshot',
      'The notebook uses gc: false to retain historical content. Only the owner session enables automatic snapshots after five idle minutes.',
    ],
    [
      'Rebuild version',
      'The dialog decodes the snapshot, constructs a temporary document and converts its prosemirror fragment to editor content.',
    ],
    [
      'Restore maps',
      'The restore updates side data such as aiThreads first. Preserving observed object identities lets existing NodeViews receive changes.',
    ],
    [
      'Replace content',
      'The dialog replaces content through a regular transaction. ySyncPlugin forwards it to Yjs so connected peers receive the restore too.',
    ],
  ],
  chat: [
    'AI conversations',
    'How a question is saved, enriched with context and answered.',
    'If Agent is enabled but no tool steps appear, check image attachments, model selection and the user key before debugging the backend.',
    [
      'Send prompt',
      'The hook saves the user turn, requests indexing and creates the assistant turn up front. Y.Text lets other devices follow the answer as it streams.',
    ],
    [
      'Choose mode',
      'Demo takes priority. Agent requires the setting to be on, a user key, a non-Ollama model and a turn without images.',
    ],
    ['Demo', 'Stream a sample response into the same Y.Text and finish the turn.'],
    [
      'Regular chat',
      'Retrieve up to three results with scores above 0.3. After compressing history, the hook adds memory, analytics and the document if scope is doc. Claude uses /anthropic and Ollama uses /api/chat.',
      'RAG · history',
    ],
    [
      'Agent',
      'The client compresses history and sends the current prompt separately. The backend chooses notebook tools. See the Agent flow for the details.',
    ],
    [
      'Assistant turn',
      'Text deltas append to Y.Text. Agent also saves its steps as JSON. created_at signals that the turn has stopped streaming.',
    ],
  ],
  agent: [
    'Agent and tools',
    'Follow a question about unfinished tasks across several weeks.',
    'For missing tasks, check that planner deltas reached the server. The agent reads the store while the interface may still be showing a local copy.',
    [
      'Frontend',
      'The client posts the prompt, compressed history and local context to /agent/run. The SSE parser joins events split across network chunks.',
    ],
    [
      'FastAPI',
      'The router accepts the request. The runner builds instructions, converts history into messages and emits events while the model uses tools and writes its answer.',
    ],
    [
      'Tasks',
      'find_todos reads multiple weeks from the reconstructed Yjs planner. get_week_plan handles a single week.',
    ],
    [
      'Notes',
      'search_notes queries the semantic index. list_documents reads the registry and read_document opens a document by ID.',
    ],
    [
      'Spending',
      'The tool reads stored transactions for a date range through the store’s money_entries method.',
    ],
    [
      'SSE events',
      'The runner streams progress and text. The frontend merges steps by ID and updates the assistant turn. A question may use only some of the tool groups.',
    ],
  ],
  mcp: [
    'MCP server',
    'How external applications reuse the notebook’s read tools.',
    'To add a tool to both Agent and MCP, start in tools.py and check tool discovery in both modes.',
    [
      'MCP client',
      'The client starts a local Python process. serve selects a store and runs the protocol over standard input and output.',
    ],
    [
      'Fixtures',
      'FixtureStore uses a fixed date. The fallback DATABASE_URL satisfies import requirements without opening a database connection.',
    ],
    [
      'Live data',
      'Live mode requires SECOND_BRAIN_USER_ID. Without sentence_transformers the server omits search_notes.',
    ],
    [
      'Tool list',
      'The server reads names, descriptions and JSON Schemas directly from the agent toolset and advertises read-only tools.',
    ],
    [
      'Execution',
      'Each request is validated against its schema. A fresh AgentDeps prevents stale cache reuse. The server calls the function and returns JSON text.',
    ],
  ],
  planner: [
    'Weekly planner',
    'Why do two different notebooks show the same tasks?',
    'If the planner is blank on a new device, check publish and applyServerState before changing getWeeklyPlan. Creating an empty global plan too early can hide saved data.',
    [
      'App',
      'App opens a planner for the account and passes its handle to the editor. This hook takes no active notebook ID.',
    ],
    [
      'Planner doc',
      'After IndexedDB loads, the hook publishes immediately only when global already exists. Otherwise it waits for the server merge attempt to avoid seeding an empty plan too early.',
    ],
    [
      'Shared plan',
      'WeeklyPlannerCell reads the shared plan. If merging replaces the global object, the cell resolves it again to observe the right instance.',
    ],
    [
      'Add task',
      'Monday identifies a week. Each day from mon through sun has a Y.Array. addTodo appends to the selected day.',
    ],
    [
      'Week view',
      'weekStart selects the displayed week. The weeks map holds the data, so switching weeks only changes the lookup key.',
    ],
  ],
  money: [
    'Money log',
    'Follow a line such as “coffee 35k” from entry to parsed amount.',
    'If a stored transaction has no amount in the UI, compare raw_text, parsedFrom and taxonomy_version before calling the model again.',
    [
      'Record entry',
      'The planner stores the original line by ID in moneyLog. Wallets and budget settings have separate maps in the same Y.Doc.',
    ],
    [
      'Reconcile',
      'The hook runs when the planner is ready, then observes moneyLog with a 2.5 second delay. With a user key it checks entries from 365 days ago through today against /money/entries.',
    ],
    [
      'Reuse results',
      'If the text and taxonomy version are current but parsedFrom is stale, copy the server result. Skip entries when both sides agree.',
    ],
    [
      'Parse entries',
      'New lines, changed text and outdated taxonomy versions go to the parser in batches of up to 50.',
    ],
    [
      'Update cell',
      'The client checks the live map before writing a response. hasUnparsedEntry prevents a write from triggering another parse unnecessarily.',
    ],
  ],
  analytics: [
    'Task classification',
    'How the planner labels tasks and avoids repeated model calls.',
    'Unlike Money, this hook does not observe each keystroke. If labels look stale, check when sync ran and whether plannerReady was set.',
    [
      'Planner ready',
      'App enables the hook for signed-in users. It runs once the planner is ready and guards against concurrent runs.',
    ],
    [
      'Compare weeks',
      'The hook needs an API key. It groups tasks by week, loads saved labels and compares IDs, text and taxonomy versions.',
    ],
    [
      'Reuse labels',
      'When server labels are current, only tasks whose local labels differ require a copy.',
    ],
    [
      'Reclassify',
      'New or changed tasks are sent in batches of up to 50. Each batch is saved immediately so later failures preserve earlier work.',
    ],
    [
      'Write labels',
      'The hook joins results by todo_id and updates categories in a Yjs transaction. It skips nodes detached while the request was in flight.',
    ],
  ],
};
function translateFlows(original) {
  const result = structuredClone(original);
  for (const [id, f] of Object.entries(result)) {
    const [title, desc, note, ...nodes] = englishFlows[id];
    f[0] = title;
    f[1] = desc;
    f[3] = note;
    f[2].flat().forEach((node, i) => {
      const [title, body, sub = node.sub] = nodes[i];
      Object.assign(node, { title, body, sub });
    });
  }
  return result;
}
