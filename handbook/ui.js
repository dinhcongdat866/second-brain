const paths = {
  layout: 'M3 4h18v16H3z M3 9h18M9 9v11',
  edit: 'M4 16 17 3l4 4-13 13-5 1z M14 6l4 4 M14 20h7',
  layers: 'm2 7 10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
  radio:
    'M12 10a2 2 0 1 0 .01 4A2 2 0 0 0 12 10 M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14',
  server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h1M7 17h1',
  db: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  spark: 'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9z M19 2v6m-3-3h6',
  terminal: 'm4 6 6 6-6 6m9 0h7',
  menu: 'M3 5h18M3 12h18M3 19h18',
  calendar: 'M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M8 14h2M14 14h2M8 17h2',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  map: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  branch: 'M6 3v12M6 15a3 3 0 1 0 .01 6A3 3 0 0 0 6 15M18 9a3 3 0 1 0 .01-6A3 3 0 0 0 18 9q0 7-9 8',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15v-4h-5v-4h5V8',
  chart: 'M4 20V10M12 20V4M20 20v-7',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  agent: 'M4 8h16v12H4zM12 8V4M10 4h4M9 13v2M15 13v2M2 12v4M22 12v4',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  close: 'M5 5l14 14M5 19 19 5',
  link: 'M7 17 19 5M8 5h11v11',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  expand: 'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 8v.2',
  folder: 'M3 5h7l2 3h9v12H3z',
  sync: 'M4 11a8 8 0 0 1 14-5l2 3m0-5v5h-5M20 13a8 8 0 0 1-14 5l-2-3m0 5v-5h5',
};
const $ = (s) => document.querySelector(s);
const icon = (k) =>
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
document.querySelectorAll('[data-i]').forEach((e) => (e.innerHTML = icon(e.dataset.i)));
function start(lang) {
  const english = lang === 'en';
  const t = (vi, en) => (english ? en : vi);
  const flows = english ? translateFlows(vietnameseFlows) : vietnameseFlows;
  const schemas = schemaGuide(t);
  document.documentElement.lang = lang;
  $('.brand small').textContent = t('Sổ tay dự án', 'Developer handbook');
  $('#version').textContent = t('Phiên bản', 'Revision');
  $('#find-label').textContent = t('Tìm trong sổ tay', 'Search handbook');
  $('#toggle').ariaLabel = t('Danh mục', 'Navigation');
  $('.query input').ariaLabel = $('#find-label').textContent;
  $('.query input').placeholder = t(
    'Tìm luồng, tên hàm, đường dẫn…',
    'Search flows, functions, paths…',
  );
  $('.query button').ariaLabel = t('Đóng', 'Close');
  $('.languages').ariaLabel = t('Ngôn ngữ', 'Language');
  for (const code of ['vi', 'en']) {
    const button = $('#' + code);
    button.setAttribute('aria-pressed', code === lang);
    button.onclick = () => {
      if (code === lang) return;
      const y = scrollY,
        navTop = $('nav').scrollTop,
        query = $('#filter')?.value;
      try {
        localStorage.setItem('handbook-language', code);
      } catch {}
      start(code);
      if (query) {
        $('#filter').value = query;
        $('#filter').dispatchEvent(new Event('input'));
      }
      $('nav').scrollTop = navTop;
      window.scrollTo(0, y);
    };
  }
  const groups = {
    'Tổng quan': {
      map: ['Bản đồ hệ thống', 'map'],
      data: ['Bản đồ dữ liệu', 'db'],
      schema: ['Cấu trúc schema', 'layers'],
      files: ['Tra cứu mã nguồn', 'code'],
      decisions: ['Quyết định thiết kế', 'layers'],
      timeline: ['Lịch sử dự án', 'branch'],
    },
    Notebook: {
      open: ['Mở tài liệu', 'folder'],
      edit: ['Soạn thảo', 'edit'],
      save: ['Lưu & đồng bộ', 'sync'],
      share: ['Chia sẻ & quyền', 'lock'],
      history: ['Phiên bản', 'clock'],
    },
    'Trí tuệ nhân tạo': {
      chat: ['Hội thoại AI', 'spark'],
      agent: ['Agent & công cụ', 'agent'],
      mcp: ['Máy chủ MCP', 'terminal'],
    },
    'Cá nhân': {
      planner: ['Kế hoạch tuần', 'calendar'],
      money: ['Sổ thu chi', 'wallet'],
      analytics: ['Phân loại công việc', 'chart'],
    },
  };
  const pages = Object.assign({}, ...Object.values(groups));
  const groupName = (g) =>
    english
      ? {
          'Tổng quan': 'Overview',
          'Trí tuệ nhân tạo': 'Artificial intelligence',
          'Cá nhân': 'Personal',
        }[g] || g
      : g;
  if (english) {
    const labels = {
      map: 'System map',
      data: 'Data map',
      schema: 'Schemas',
      files: 'Source explorer',
      decisions: 'Design decisions',
      timeline: 'Project history',
      open: 'Open document',
      edit: 'Editing',
      save: 'Save & sync',
      share: 'Sharing & access',
      history: 'Version history',
      chat: 'AI conversations',
      agent: 'Agent & tools',
      mcp: 'MCP server',
      planner: 'Weekly planner',
      money: 'Money log',
      analytics: 'Task classification',
    };
    for (const [id, item] of Object.entries(pages)) item[0] = labels[id];
  }
  const git = 'https://github.com/dinhcongdat866/second-brain/';
  const blob = git + 'blob/5ebca13bb7e5fe4f5e1a77dd670d6131307f4e9b/';
  const source = (file, line) =>
    '<a class="source" target="_blank" rel="noopener" href="' +
    blob +
    file +
    (line ? '#L' + line : '') +
    '">' +
    icon('code') +
    file +
    (line ? ':' + line : '') +
    icon('link') +
    '</a>';
  const refs = (node) =>
    node.refs.map((file, i, a) => (i % 2 ? '' : source(file, a[i + 1]))).join('');
  const records = [
    [
      'Giao diện',
      'React · Zustand',
      'Trạng thái mở panel thuộc App. useUIStore giữ trạng thái menu lệnh và chỉ báo lưu.',
      'src/stores/uiStore.ts',
      1,
      'edit',
    ],
    [
      'Danh mục',
      '__registry__ → docs',
      'Y.Map lưu thông tin từng tài liệu theo ID. Đổi tên ở thanh bên thì bắt đầu từ registry.',
      'src/collab/registry.ts',
      50,
      'open',
    ],
    [
      'Nội dung',
      'docId → prosemirror',
      'Một XmlFragment cho phần nội dung editor của từng notebook. IndexedDB giữ bản trên máy.',
      yd,
      146,
      'map',
    ],
    [
      'Hội thoại',
      'aiThreads → cellId',
      'Y.Array chứa các lượt Y.Map. Mỗi lượt có content dạng Y.Text để nhận từng đoạn trả lời.',
      'src/collab/aiThreads.ts',
      32,
      'chat',
    ],
    [
      'Lịch sử',
      'snapshots',
      'Các mốc Yjs ở trong notebook. Bản nền của API /state phục vụ đồng bộ, có vòng đời riêng.',
      snap,
      39,
      'history',
    ],
    [
      'Bộ nhớ AI',
      '__memory__ → memoryLog',
      'Y.Doc dùng chung giữa các notebook của tài khoản. Hook useMemory cung cấp ngữ cảnh cho ô AI.',
      'src/collab/memory.ts',
      31,
      'chat',
    ],
    [
      'Công việc',
      '__weekly-planner__ → weeklyPlans → global',
      'Trong weeks, tra thứ Hai của tuần rồi tới mảng công việc của ngày. Mỗi việc có thể mang categories.',
      plan,
      116,
      'planner',
    ],
    [
      'Tài chính',
      'moneyLog · moneyWallets · moneySettings',
      'Các map trong planner lưu giao dịch, ví và ngân sách. API có thêm các dòng đã phân tích.',
      plan,
      602,
      'money',
    ],
    [
      'Máy chủ',
      'YjsDocument · YjsUpdate',
      'PostgreSQL lưu trạng thái nền và nhật ký thay đổi theo chủ sở hữu cùng ID tài liệu.',
      docs,
      138,
      'save',
    ],
    [
      'Tìm kiếm',
      '/embeddings/upsert',
      'Chỉ mục phục vụ tìm kiếm được cập nhật riêng. createDocSyncer xử lý nội dung editor, upsertUserTurn xử lý câu hỏi.',
      sync,
      38,
      'chat',
    ],
  ];
  const events = [
    ['12/05', 'a5edd23', 'Khởi tạo dự án', 'map'],
    ['13/05', '3b77047', 'Định nghĩa schema, ô và lệnh chèn đầu tiên', 'edit'],
    ['20/05', '2d71f4d', 'Cộng tác Yjs, lưu ngoại tuyến và con trỏ nhiều người', 'save'],
    ['24/05', '0b5cecf', 'Xem trước và khôi phục phiên bản', 'history'],
    ['26/05', 'a3488c3', 'Thêm thanh bên quản lý nhiều tài liệu', 'open'],
    ['02/06', 'b56e009', 'Đưa proxy Claude lên Fly.io', 'chat'],
    ['14/08', '8addba5', 'Phân tích dòng thu chi trong planner', 'money'],
    ['14/08', '6042b52', 'Lưu nhãn công việc để đối chiếu với chi tiêu', 'analytics'],
    ['15/08', '9a0c030', 'Thêm URL tài liệu, quyền liên kết và relay xác thực', 'share'],
    ['04/12', '0907911', 'Agent đọc dữ liệu notebook qua công cụ', 'agent'],
    ['06/12', '70e7dcf', 'Tìm việc qua nhiều tuần', 'planner'],
    ['07/12', 'd1303e4', 'Đưa công cụ Agent sang MCP cục bộ', 'mcp'],
  ];
  const all = Object.entries(flows).flatMap(([id, f]) =>
    f[2].flat().map((node, i) => ({ id, node, i })),
  );
  const home = (id) => '#' + id;
  const decisions = [
    [
      'Hiển thị trước khi tải xong',
      'Nếu IndexedDB đã có nội dung, editor có thể hiện bản cục bộ ngay trong lúc FastAPI khởi động. Với cache trống, tạo sẵn một ô sẽ khiến Yjs ghép ô đó vào nội dung tải về và có thể tạo ô thừa.',
      ed,
      372,
      'open',
    ],
    [
      'Giữ lịch sử trong Yjs',
      'gc: false giữ lại các thao tác đã bị xóa để Yjs dựng lại phiên bản cũ. Khi tối ưu kích thước tài liệu, cần kiểm tra lại khả năng xem trước và khôi phục.',
      yd,
      148,
      'history',
    ],
    [
      'Giới hạn quyền thay bản nền',
      'Ghi trạng thái đầy đủ có thể loại bỏ các delta đã hợp nhất. Vì thế người sửa qua liên kết chỉ được nối thay đổi. Chủ sở hữu mới có quyền thay bản nền.',
      docs,
      208,
      'share',
    ],
    [
      'Chờ kế hoạch hiện có',
      'Nếu hai thiết bị cùng tạo khóa global, Y.Map có thể chọn kế hoạch rỗng khi hợp nhất. Hook chỉ công bố sớm khi cache đã chứa khóa này.',
      ph,
      67,
      'planner',
    ],
    [
      'Tận dụng kết quả đã trả phí',
      'Tab có thể đóng sau khi máy chủ phân tích xong nhưng trước khi trình duyệt nhận kết quả. So sánh nội dung gốc và phiên bản taxonomy giúp khôi phục kết quả đã có mà không tốn thêm một lượt gọi.',
      money,
      143,
      'money',
    ],
    [
      'Dùng chung định nghĩa công cụ',
      'MCP lấy schema và hàm từ toolset của Agent. Mỗi lần gọi tạo AgentDeps mới để tránh dùng lại cache của lần trước. Thay đổi tham số tool sẽ ảnh hưởng cả client MCP.',
      mcp,
      46,
      'mcp',
    ],
  ];
  if (english) {
    const entries = [
      [
        'Interface',
        'App controls open panels. useUIStore holds the slash menu state and save indicator.',
      ],
      ['Registry', 'A Y.Map holds document metadata by ID. Start here for sidebar renaming.'],
      [
        'Editor content',
        'Each notebook uses one XmlFragment for editor content. IndexedDB holds a local copy.',
      ],
      [
        'Conversations',
        'A Y.Array holds Y.Map turns. Each turn has a Y.Text content field for streamed responses.',
      ],
      [
        'History',
        'Yjs snapshots live inside the notebook. The /state base used for sync has a separate lifecycle.',
      ],
      [
        'AI memory',
        'One account-level Y.Doc spans notebooks. useMemory supplies context to AI cells.',
      ],
      [
        'Tasks',
        'Look up a Monday in weeks and then the task array for a day. Tasks can have categories.',
      ],
      [
        'Finances',
        'Planner maps store transactions, wallets and budgets. The API also stores parsed rows.',
      ],
      ['Server', 'PostgreSQL stores base states and update logs by owner and document ID.'],
      [
        'Search',
        'The search index updates independently. createDocSyncer handles editor content and upsertUserTurn handles prompts.',
      ],
    ];
    records.forEach((row, i) => {
      [row[0], row[2]] = entries[i];
    });
    const rationale = [
      [
        'Render cached content early',
        'With cached content, the editor can render while FastAPI starts. With an empty cache, seeding a cell before the server responds can leave an extra cell after the merge.',
      ],
      [
        'Keep Yjs history',
        'gc: false retains deleted operations for historical reconstruction. Check preview and restore when optimizing document size.',
      ],
      [
        'Limit base replacement',
        'Saving a full state can remove merged deltas. Link editors can only append changes. Only the owner can replace the base.',
      ],
      [
        'Wait for an existing plan',
        'If two devices create global at once, an empty plan can win the Y.Map conflict. The hook publishes early only when the key is cached.',
      ],
      [
        'Reuse paid results',
        'A tab can close after parsing but before the browser receives the response. Comparing raw text and taxonomy version recovers saved results without another model call.',
      ],
      [
        'Share tool definitions',
        'MCP reads schemas and functions from the agent toolset. A fresh AgentDeps prevents stale cache reuse. Changes to tool arguments also affect MCP clients.',
      ],
    ];
    decisions.forEach((row, i) => {
      [row[0], row[1]] = rationale[i];
    });
    const milestones = [
      'Project initialized',
      'First schema, cells and insert commands',
      'Yjs collaboration, offline storage and multiplayer cursors',
      'Version preview and restore',
      'Multi-document sidebar',
      'Claude proxy deployed to Fly.io',
      'Free-text transaction parsing in the planner',
      'Task labels cached for spending analysis',
      'Document URLs, link access and authenticated relay',
      'Agent reads the notebook through tools',
      'Task search across weeks',
      'Local MCP server for agent tools',
    ];
    events.forEach((row, i) => {
      row[2] = milestones[i];
    });
  }
  function modules() {
    return (
      '<h2>' +
      t('Khám phá theo chức năng', 'Explore by feature') +
      '</h2><div class="modules">' +
      Object.keys(flows)
        .filter((id) => id !== 'map')
        .map(
          (id) =>
            '<a href="#' +
            id +
            '">' +
            icon(pages[id][1]) +
            '<b>' +
            flows[id][0] +
            '</b><small>' +
            flows[id][1] +
            '</small></a>',
        )
        .join('') +
      '</div>'
    );
  }
  const jump = (id, label = pages[id][0]) =>
    '<a class="jump" href="' + home(id) + '">' + label + icon('right') + '</a>';
  $('nav').innerHTML = Object.entries(groups)
    .map(
      ([group, items]) =>
        '<h3>' +
        groupName(group) +
        '</h3>' +
        Object.entries(items)
          .map(([id, [label, k]]) => '<a href="#' + id + '">' + icon(k) + label + '</a>')
          .join(''),
    )
    .join('');
  const btn = (id, k, title) =>
    '<button id="' +
    id +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    icon(k) +
    '</button>';
  const badge = (node) => '<span class="badge ' + node.icon + '">' + icon(node.icon) + '</span>';
  let page,
    index,
    zoom,
    expanded = false;
  function graph(f) {
    const nodes = f[2].flat(),
      current = nodes[index];
    const columns = f[2]
      .map(
        (col) =>
          '<div class="col">' +
          col
            .map((node) => {
              const i = nodes.indexOf(node);
              return (
                '<a class="node" aria-current="' +
                (index === i) +
                '" href="#' +
                page +
                '/' +
                i +
                '">' +
                badge(node) +
                '<span>' +
                node.title +
                '<small>' +
                node.sub +
                '</small></span></a>'
              );
            })
            .join('') +
          '</div>',
      )
      .join('');
    return (
      '<section class="board"><div class="bar"><b>' +
      icon('map') +
      t('Sơ đồ luồng', 'Flow diagram') +
      '</b><div class="tools">' +
      btn('less', 'minus', t('Thu nhỏ', 'Zoom out')) +
      '<button id="reset" title="' +
      t('Kích thước gốc', 'Reset zoom') +
      '">' +
      zoom +
      '%</button>' +
      btn('more', 'plus', t('Phóng to', 'Zoom in')) +
      btn('expand', 'expand', expanded ? t('Thu gọn', 'Collapse') : t('Mở rộng', 'Expand')) +
      '</div></div><div class="viewport"><div class="diagram"><svg id="edges" aria-hidden="true"></svg>' +
      columns +
      '</div></div><div class="legend"><span><i></i>' +
      t('Đang chọn', 'Selected') +
      '</span><span><em>⟶</em>' +
      t('Hướng xử lý', 'Flow direction') +
      '</span><span>' +
      t('Chọn một khối để xem chi tiết', 'Select a node for details') +
      '</span></div></section>' +
      '<section class="detail"><div class="bar">' +
      badge(current) +
      '<h2>' +
      current.title +
      '</h2><div class="tools">' +
      btn('prev', 'left', t('Khối trước', 'Previous node')) +
      '<span>' +
      (index + 1) +
      ' / ' +
      nodes.length +
      '</span>' +
      btn('next', 'right', t('Khối sau', 'Next node')) +
      '</div></div><p>' +
      current.body +
      '</p><h3>' +
      t('Mã nguồn', 'Source code') +
      '</h3>' +
      refs(current) +
      '</section>' +
      schemaCard(page) +
      '<section class="note">' +
      icon('info') +
      '<div><b>' +
      t('Điểm cần nhớ', 'Keep in mind') +
      '</b><p>' +
      f[3] +
      '</p>' +
      source(f[4]) +
      '</div></section>'
    );
  }
  function schemaCard(id) {
    const [title, ...rows] = schemas[id];
    return (
      '<section class="schema" id="guide-' +
      id +
      '"><h3>' +
      icon('layers') +
      ' Schema · ' +
      pages[id][0] +
      '</h3><h2>' +
      title +
      '</h2>' +
      rows
        .map(
          ([key, body, file, line]) =>
            '<div class="field"><code>' +
            key +
            '</code><p>' +
            body +
            '</p>' +
            source(file, line) +
            '</div>',
        )
        .join('') +
      (page === 'schema'
        ? jump(id, t('Xem sơ đồ', 'View flow'))
        : jump('schema/' + id, t('Tra cứu các schema', 'Browse all schemas'))) +
      '</section>'
    );
  }
  function draw() {
    const svg = $('#edges');
    if (!svg) return;
    const rect = svg.getBoundingClientRect(),
      cols = [...document.querySelectorAll('.col')],
      vertical = matchMedia('(max-width: 760px)').matches;
    let html = '';
    function connect(a, b) {
      const r = a.getBoundingClientRect(),
        s = b.getBoundingClientRect();
      const x = (vertical ? r.left + r.width / 2 : r.right) - rect.left,
        y = (vertical ? r.bottom : r.top + r.height / 2) - rect.top;
      const X = (vertical ? s.left + s.width / 2 : s.left) - rect.left,
        Y = (vertical ? s.top : s.top + s.height / 2) - rect.top;
      const dx = (X - x) / 2,
        dy = (Y - y) / 2;
      const color = [a, b].some((e) => e.ariaCurrent === 'true') ? '#7763df' : '#9ca7bc';
      html +=
        '<path fill="none" stroke="' +
        color +
        '" stroke-width="1.7" d="M' +
        x +
        ' ' +
        y +
        ' c' +
        (vertical ? [0, dy, 2 * dx, dy] : [dx, 0, dx, 2 * dy]).join(' ') +
        ' ' +
        2 * dx +
        ' ' +
        2 * dy +
        '"/><circle fill="' +
        color +
        '" cx="' +
        x +
        '" cy="' +
        y +
        '" r="3"/><path fill="' +
        color +
        '" d="M' +
        X +
        ' ' +
        Y +
        (vertical ? 'l-4 -8h8z' : 'l-8 -4v8z') +
        '"/>';
    }
    cols
      .slice(1)
      .forEach((c, i) =>
        [...cols[i].children].forEach((a) => [...c.children].forEach((b) => connect(a, b))),
      );
    svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
    svg.innerHTML = html;
  }
  function scale() {
    const diagram = $('.diagram');
    diagram.style.zoom = zoom / 100;
    $('#reset').textContent = zoom + '%';
    draw();
  }
  function render() {
    const [id, num] = location.hash.slice(1).split('/');
    const old = page;
    page = Object.hasOwn(pages, id) ? id : 'map';
    const f = flows[page];
    index = f && Number.isInteger(+num) && f[2].flat()[+num] ? +num : f?.[5] || 0;
    if (old !== page) {
      zoom = 100;
      expanded = false;
      window.scrollTo(0, 0);
    }
    document.body.classList.remove('show');
    document.body.classList.toggle('wide', expanded);
    $('nav a[aria-current]')?.removeAttribute('aria-current');
    $('nav a[href="#' + page + '"]').setAttribute('aria-current', 'page');
    const group = Object.keys(groups).find((g) => groups[g][page]);
    $('#crumb').innerHTML = groupName(group) + icon('right') + '<b>' + pages[page][0] + '</b>';
    const [title, desc] = f || [
      pages[page][0],
      {
        schema: t(
          'Các trường chính theo từng luồng. Chọn một chủ đề để xem kiểu dữ liệu, ý nghĩa và vị trí khai báo.',
          'Key fields by flow. Select a topic to see types, meanings and source definitions.',
        ),
        decisions: t(
          'Sáu lựa chọn có ảnh hưởng đến cách sửa và kiểm thử dự án.',
          'Six choices that affect how you change and test the project.',
        ),
        data: t(
          'Tìm nơi lưu dữ liệu theo phạm vi và cấu trúc.',
          'Find where data lives by scope and structure.',
        ),
        files: t(
          'Chọn thao tác cần sửa để mở đúng vị trí trong mã nguồn.',
          'Choose a task to find the relevant source lines.',
        ),
        timeline: t(
          'Các mốc phát triển trong năm 2026, trích từ lịch sử Git.',
          'Selected milestones from the 2026 Git history, shown as day/month.',
        ),
      }[page],
    ];
    document.title = title + ' · Second Brain';
    $('main').innerHTML =
      '<h1>' + title + '</h1><p class="intro">' + desc + '</p>' + (f ? graph(f) : reference());
    if (page === 'map') $('main').insertAdjacentHTML('beforeend', modules());
    if (!f) {
      if (page === 'files') {
        $('#filter').oninput = (e) => filterFiles(e.target.value);
        filterFiles('');
      }
      return;
    }
    const nodes = f[2].flat();
    $('#prev').onclick = () =>
      (location.hash = page + '/' + ((index + nodes.length - 1) % nodes.length));
    $('#next').onclick = () => (location.hash = page + '/' + ((index + 1) % nodes.length));
    $('#less').onclick = () => {
      zoom = Math.max(70, zoom - 10);
      scale();
    };
    $('#more').onclick = () => {
      zoom = Math.min(160, zoom + 10);
      scale();
    };
    $('#reset').onclick = () => {
      zoom = 100;
      scale();
    };
    $('#expand').onclick = () => {
      expanded = !expanded;
      render();
    };
    scale();
    if (old === page && num !== undefined) {
      const view = $('.viewport'),
        el = $('.node[aria-current=true]');
      view.scrollLeft = ((el.offsetLeft + el.offsetWidth / 2) * zoom) / 100 - view.clientWidth / 2;
      if (innerWidth <= 760) $('.detail').scrollIntoView({ block: 'nearest' });
    }
  }
  function reference() {
    if (page === 'schema')
      return (
        '<div class="topics">' +
        Object.keys(schemas)
          .map((id) => jump('schema/' + id, pages[id][0]))
          .join('') +
        '</div>' +
        Object.keys(schemas).map(schemaCard).join('')
      );
    if (page === 'decisions')
      return decisions
        .map(
          ([name, body, file, line, id]) =>
            '<section class="detail"><h2>' +
            name +
            '</h2><p>' +
            body +
            '</p>' +
            source(file, line) +
            jump(id) +
            '</section>',
        )
        .join('');
    if (page === 'data')
      return records
        .map(
          ([name, key, body, file, line, id]) =>
            '<section class="detail"><h2>' +
            name +
            '</h2><code>' +
            key +
            '</code><p>' +
            body +
            '</p>' +
            source(file, line) +
            jump(id) +
            '</section>',
        )
        .join('');
    if (page === 'timeline')
      return (
        '<section class="timeline">' +
        events
          .map(
            ([day, hash, title, id]) =>
              '<article><time>' +
              day +
              '</time><div><a target="_blank" rel="noopener" href="' +
              git +
              'commit/' +
              hash +
              '">' +
              hash +
              icon('link') +
              '</a><h2>' +
              title +
              '</h2>' +
              jump(id) +
              '</div></article>',
          )
          .join('') +
        '</section>'
      );
    return (
      '<input type="search" id="filter" placeholder="' +
      t('Lọc theo tên file, chức năng hoặc hàm…', 'Filter by file, feature or function…') +
      '" aria-label="' +
      t('Lọc mã nguồn', 'Filter source code') +
      '"><div id="list"></div>'
    );
  }
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replaceAll('đ', 'd');
  const matches = (s, q) =>
    norm(q)
      .trim()
      .split(/\s+/)
      .every((word) => norm(s).includes(word));
  const found = (q) =>
    all.filter(({ id, node }) =>
      matches([pages[id][0], node.title, node.sub, node.body, ...node.refs].join(' '), q),
    );
  const empty =
    '<p>' +
    t(
      'Không có kết quả. Thử tên file hoặc từ khóa ngắn hơn.',
      'No results. Try a file name or shorter keyword.',
    ) +
    '</p>';
  function filterFiles(q) {
    $('#list').innerHTML =
      found(q)
        .map(
          ({ id, node, i }) =>
            '<section class="detail">' +
            jump(id + '/' + i, pages[id][0]) +
            '<h2>' +
            node.title +
            ' · ' +
            node.sub +
            '</h2>' +
            refs(node) +
            '</section>',
        )
        .join('') || empty;
  }
  const dialog = $('dialog');
  function search(q) {
    const results = Object.entries(pages)
      .filter(([id, [name]]) => matches(name + ' ' + (flows[id]?.[0] || ''), q))
      .map(([id, [name]]) => jump(id, name));
    if (q.trim()) {
      for (const [id, fields] of Object.entries(schemas)) {
        if (matches(fields.flat().join(' '), q))
          results.push(jump('schema/' + id, 'Schema · ' + fields[0]));
      }
      decisions.forEach(([name, body], i) => {
        if (matches(name + ' ' + body, q)) results.push(jump('decisions/' + i, name));
      });
      records.forEach(([name, key, body], i) => {
        if (matches(name + ' ' + key + ' ' + body, q))
          results.push(jump('data/' + i, name + ' · ' + key));
      });
      found(q).forEach(({ id, node, i }) =>
        results.push(jump(id + '/' + i, pages[id][0] + ' · ' + node.title + ' · ' + node.sub)),
      );
    }
    $('#results').innerHTML = results.join('') || empty;
    $('#results').scrollTop = 0;
  }
  $('#find').onclick = () => {
    dialog.showModal();
    $('.query input').value = '';
    search('');
    $('.query input').focus();
  };
  $('.query input').oninput = (e) => search(e.target.value);
  dialog.onclick = (e) => {
    if (e.target.closest('a,button') || e.target === dialog) dialog.close();
  };
  $('#toggle').onclick = () => document.body.classList.toggle('show');
  $('#shade').onclick = $('nav').onclick = () => document.body.classList.remove('show');
  document.onkeydown = (e) => {
    if (e.key === 'Escape') {
      document.body.classList.remove('show');
      if (expanded && !dialog.open) {
        expanded = false;
        render();
      }
    }
    if (e.key === 'Enter' && e.target.matches('.query input')) $('#results a')?.click();
    if (
      !dialog.open &&
      e.target.tagName !== 'INPUT' &&
      (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key === 'k'))
    ) {
      e.preventDefault();
      $('#find').click();
    }
  };
  window.onhashchange = window.onload = () => {
    render();
    if (page === 'schema')
      document.getElementById('guide-' + location.hash.split('/')[1])?.scrollIntoView();
    if (['decisions', 'data'].includes(page) && location.hash.includes('/'))
      document.querySelectorAll('.detail')[+location.hash.split('/')[1]]?.scrollIntoView();
  };
  window.onresize = draw;
  render();
}
let initialLanguage = 'vi';
try {
  if (localStorage.getItem('handbook-language') === 'en') initialLanguage = 'en';
} catch {}
start(initialLanguage);
