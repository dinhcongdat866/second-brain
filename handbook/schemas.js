// Representative fields, not serialized payloads. Keep identifiers in source spelling.
function schemaGuide(t) {
  const models = 'backend/app/db/models.py';
  return {
    map: [
      t('Ba lớp của một notebook', 'Three layers of a notebook'),
      [
        'ProseMirror · doc → cell+',
        t(
          'Editor yêu cầu ít nhất một ô ở cấp gốc. Mỗi ô thuộc nhóm cell.',
          'The editor requires at least one top-level cell. Every cell belongs to the cell group.',
        ),
        'src/schema.ts',
        33,
      ],
      [
        'Y.Doc → prosemirror : Y.XmlFragment',
        t(
          'Plugin gắn cây nội dung với fragment này. aiThreads và snapshots là hai map cùng cấp trong Y.Doc.',
          'The plugin binds the editor tree to this fragment. aiThreads and snapshots are sibling maps in the same Y.Doc.',
        ),
        yd,
        146,
      ],
      [
        'yjs_documents (doc_id, user_id) → state',
        t(
          'Khóa chính gồm hai cột. state chứa dữ liệu nhị phân Yjs. Muốn dựng bản mới nhất cần đọc thêm các delta trong yjs_updates.',
          'The primary key spans both columns. state holds binary Yjs data. Rebuilding the latest version also requires deltas from yjs_updates.',
        ),
        models,
        10,
      ],
    ],
    open: [
      t('Từ ID đến phiên tài liệu', 'From ID to document session'),
      [
        '__registry__ → docs[docId] → Y.Map',
        t(
          'docId là khóa. writeMeta ghi name, createdAt và updatedAt. Ví dụ đổi tên chỉ thay metadata của mục này.',
          'docId is the key. writeMeta stores name, createdAt and updatedAt. Renaming changes the metadata for this entry.',
        ),
        'src/collab/registry.ts',
        86,
      ],
      [
        'DocSession.kind = loading | own | shared | missing',
        t(
          'Đây là trạng thái xử lý ở frontend. Chỉ nhánh shared mang thêm ownerId, canWrite và name.',
          'This is a frontend state. Only the shared variant carries ownerId, canWrite and name.',
        ),
        'src/hooks/useDocSession.ts',
        11,
      ],
    ],
    edit: [
      t('Cây ProseMirror và thuộc tính ô', 'ProseMirror tree and cell attributes'),
      [
        'doc → cell+ → markdown_cell → block+',
        t(
          'Dấu + nghĩa là một hoặc nhiều. Ví dụ một markdown_cell có thể chứa heading và paragraph. Ô không lồng trong ô.',
          'The plus sign means one or more. A markdown_cell might contain a heading and paragraph. Cells cannot nest inside cells.',
        ),
        'src/schema.ts',
        33,
      ],
      [
        'attrs { id, created_at, updated_at }',
        t(
          'Cả bốn loại ô đều có ba trường này. makeCellAttrs tạo UUID và thời gian ISO vì mặc định của schema là chuỗi rỗng.',
          'All four cell types share these fields. makeCellAttrs supplies a UUID and ISO timestamps because the schema defaults are empty strings.',
        ),
        'src/schema.ts',
        168,
      ],
      [
        'atom: true → ai_cell | weekly_planner_cell | money_cell',
        t(
          'Ba node này không có nội dung con trong editor. NodeView đọc hội thoại theo ID ô hoặc lấy planner qua handle.',
          'These three nodes have no editor children. Their views use a cell ID for the thread or a handle for the planner.',
        ),
        'src/schema.ts',
        62,
      ],
      [
        'image { src, alt } · text_color { color }',
        t(
          'Ảnh là block trỏ tới URL, alt mặc định null. text_color là mark áp dụng lên chữ. bg_color và font_size cũng là mark.',
          'An image is a block with a URL and nullable alt text. text_color, bg_color and font_size are marks on text.',
        ),
        'src/schema.ts',
        111,
      ],
    ],
    save: [
      t('Bản nền và nhật ký delta', 'Base state and delta log'),
      [
        'yjs_documents → doc_id + user_id · state · updated_at',
        t(
          'Mỗi cặp ID có một bản nền. Khi ghi lại, chủ tài liệu chỉ dọn các delta đã gộp qua mốc up_to.',
          'Each ID pair identifies one base state. On replacement, the owner clears only deltas merged through up_to.',
        ),
        docs,
        208,
      ],
      [
        'yjs_updates → id · doc_id · user_id · update · created_at',
        t(
          'id là khóa chính tự tăng. Một cặp doc_id và user_id có thể có nhiều dòng update nhị phân đang chờ gộp.',
          'id is an auto-incrementing primary key. A doc_id and user_id pair may have many pending binary updates.',
        ),
        models,
        28,
      ],
      [
        'GET /sync → [uint32 length][bytes] × N',
        t(
          'Mỗi khung bắt đầu bằng độ dài 4 byte. Khi gặp khung thiếu dữ liệu, parser giữ các khung hoàn chỉnh đã đọc.',
          'Each frame starts with a four-byte length. On a truncated frame the parser keeps the complete frames already read.',
        ),
        sync,
        127,
      ],
    ],
    share: [
      t('Bản ghi chia sẻ và quyền thực tế', 'Share record and effective access'),
      [
        'document_shares → doc_id · user_id · link_access · name',
        t(
          'doc_id là khóa chính, user_id là chủ tài liệu. name cho phép hiển thị tên trong trang chia sẻ.',
          'doc_id is the primary key and user_id identifies the owner. name supplies the title of the shared page.',
        ),
        models,
        55,
      ],
      [
        'link_access = none | read | write',
        t(
          'Với người khác, none ẩn tài liệu, read chỉ đọc, write cho phép sửa. Chủ sở hữu vẫn có quyền ghi khi đặt none.',
          'For other viewers, none hides the document, read permits viewing and write permits editing. The owner retains write access even with none.',
        ),
        'backend/app/access.py',
        50,
      ],
    ],
    history: [
      t('Giải mã một mốc lịch sử', 'Decoding a history entry'),
      [
        'snapshots[id] → { id, label, created_at, encoded }',
        t(
          'Mỗi khóa dẫn tới một Y.Map. label dùng để hiển thị, created_at là thời điểm tạo và encoded chứa snapshot đã mã hóa bằng Yjs.',
          'Each key points to a Y.Map. label is display text, created_at records the time and encoded contains a Yjs-encoded snapshot.',
        ),
        snap,
        62,
      ],
      [
        'Y.decodeSnapshot(encoded) → Y.createDocFromSnapshot',
        t(
          'Để dựng lại cây cũ cần cả mốc và Y.Doc còn giữ lịch sử. Chỉ sao chép encoded sang tài liệu trắng sẽ không đủ.',
          'Reconstruction needs both the snapshot and the Y.Doc retaining its history. Copying encoded into a blank document is insufficient.',
        ),
        'src/components/SnapshotModal.tsx',
        86,
      ],
    ],
    chat: [
      t('Từ ô AI đến từng lượt trò chuyện', 'From an AI cell to individual turns'),
      [
        'aiThreads[cellId] → Y.Array → Y.Map',
        t(
          'ID của ai_cell chọn một thread. Mảng giữ thứ tự lượt, mỗi phần tử là một map riêng.',
          'The ai_cell ID selects a thread. The array preserves turn order, with a separate map for each turn.',
        ),
        'src/collab/aiThreads.ts',
        32,
      ],
      [
        'role · content: Y.Text · created_at?',
        t(
          'Lượt user có timestamp ngay khi tạo. Lượt assistant có thể chưa có created_at trong khi nhận từng đoạn vào content. Dấu ? chỉ trường có thể vắng mặt.',
          'A user turn gets its timestamp immediately. An assistant turn may lack created_at while chunks arrive in content. A question mark denotes an optional field.',
        ),
        'src/collab/aiThreads.ts',
        49,
      ],
      [
        'cell_embeddings → id · user_id · doc_id · content · embedding',
        t(
          'Bảng tìm kiếm lưu văn bản và vector để tra cứu theo ngữ nghĩa. Muốn xem thứ tự hội thoại thì đọc aiThreads.',
          'The search table holds text and a vector for semantic retrieval. Read aiThreads to recover conversation order.',
        ),
        models,
        117,
      ],
    ],
    agent: [
      t('Yêu cầu và sự kiện của Agent', 'Agent request and events'),
      [
        'RunRequest → prompt · model · doc_id · cell_id',
        t(
          'prompt dài từ 1 đến 8.000 ký tự. history có tối đa 60 lượt gồm role và content. today cho biết ngày tại máy người dùng, context tối đa 12.000 ký tự.',
          'prompt takes 1–8,000 characters. history accepts up to 60 turns with role and content. today is the client’s local date and context is capped at 12,000 characters.',
        ),
        'backend/app/routers/agent.py',
        28,
      ],
      [
        'AgentEvent.type = step | text | done | error',
        t(
          'step mang id, tool và status. text mang delta. done trả chi phí và usage, còn error mang message.',
          'step carries id, tool and status. text carries a delta. done includes cost and usage, while error carries a message.',
        ),
        'src/collab/agentStream.ts',
        15,
      ],
    ],
    mcp: [
      t('Schema công cụ MCP', 'MCP tool schema'),
      [
        'Tool → name · description · input_schema',
        t(
          'Máy chủ lấy parameters_json_schema từ định nghĩa công cụ Agent. Client dùng schema này để biết các tham số được chấp nhận.',
          'The server takes parameters_json_schema from the agent tool definition. Clients use it to discover accepted arguments.',
        ),
        mcp,
        55,
      ],
      [
        'call_tool → name + arguments → TextContent',
        t(
          'Ví dụ get_spending nhận date_from và date_to. Máy chủ kiểm tra arguments theo JSON Schema rồi trả kết quả dạng văn bản JSON.',
          'For example, get_spending takes date_from and date_to. The server validates arguments against JSON Schema and returns JSON text.',
        ),
        mcp,
        69,
      ],
    ],
    planner: [
      t('Cấu trúc một tuần', 'Inside a week'),
      [
        'weeklyPlans.global → { weekStart, weeks }',
        t(
          'weekStart chọn tuần đang xem. weeks giữ dữ liệu theo ngày thứ Hai ở dạng YYYY-MM-DD trong tài liệu __weekly-planner__.',
          'weekStart selects the displayed week. weeks stores data by Monday in YYYY-MM-DD format inside __weekly-planner__.',
        ),
        plan,
        116,
      ],
      [
        'weeks["2026-12-14"].mon → Y.Array',
        t(
          'Ví dụ ngày 14/12/2026 là thứ Hai. Mỗi tuần có bảy khóa từ mon tới sun. Mỗi khóa trỏ tới danh sách việc trong ngày.',
          'For example, 14 December 2026 is a Monday. Each week has seven keys from mon through sun, each pointing to its own task list.',
        ),
        plan,
        131,
      ],
      [
        'YTodo → { id, text, done }',
        t(
          'addTodo tạo UUID, bỏ khoảng trắng ở hai đầu và đặt done là false. categories có thể được thêm sau khi phân loại.',
          'addTodo creates a UUID, trims the text and sets done to false. Classification may add categories later.',
        ),
        plan,
        184,
      ],
    ],
    money: [
      t('Dòng gốc và kết quả phân tích', 'Original entry and parsed result'),
      [
        'moneyLog[entryId] → text · date · walletId · amount',
        t(
          'Mỗi dòng có khóa UUID riêng. Dòng mới có amount và parsedFrom bằng null, status bằng needs_amount. walletId có thể trống.',
          'Each line has a UUID key. New lines start with null amount and parsedFrom, and status needs_amount. walletId may be null.',
        ),
        plan,
        637,
      ],
      [
        'money_entries.entry_id ↔ moneyLog[entryId]',
        t(
          'Khóa chính entry_id khớp ID trong Yjs. raw_text giữ câu đã phân tích. amount có thể null và debt_delta ghi biến động nợ.',
          'The entry_id primary key matches the Yjs ID. raw_text preserves the parsed input. amount is nullable and debt_delta records the change in debt.',
        ),
        models,
        150,
      ],
      [
        'raw_text ↔ text · taxonomy_version · parsedFrom',
        t(
          'Ví dụ sửa “35k” thành “45k” khiến raw_text cũ lệch với text. Nếu máy chủ đã có “45k” và đúng phiên bản, client có thể sao chép kết quả.',
          'Changing “35k” to “45k” makes the old raw_text stale. If the server already has “45k” and a current taxonomy, the client can copy its result.',
        ),
        money,
        153,
      ],
    ],
    analytics: [
      t('Đối chiếu nhãn công việc', 'Matching task labels'),
      [
        'todo_classifications → todo_id · week_start · todo_text',
        t(
          'Khóa chính todo_id khớp id của YTodo. week_start dùng để truy vấn theo tuần. todo_text lưu nội dung lúc phân loại.',
          'The todo_id primary key matches the YTodo id. week_start supports weekly queries. todo_text preserves the text at classification time.',
        ),
        models,
        132,
      ],
      [
        'categories: Text → JSON array · taxonomy_version: Integer',
        t(
          'PostgreSQL lưu mảng nhãn dưới dạng chuỗi JSON. Nếu nội dung hoặc phiên bản đã cũ, hook sẽ yêu cầu phân loại lại.',
          'PostgreSQL stores labels as a JSON array encoded in text. Stale text or a superseded taxonomy triggers reclassification.',
        ),
        cls,
        142,
      ],
      [
        'YTodo.categories ← results[todo_id]',
        t(
          'Client lập bảng tra theo ID từ kết quả trả về rồi ghi nhãn vào đúng Y.Map. Thứ tự phản hồi không quyết định việc nào nhận nhãn.',
          'The client indexes results by ID before writing labels to the matching Y.Map. Response order does not determine which task gets a label.',
        ),
        cls,
        177,
      ],
    ],
  };
}
