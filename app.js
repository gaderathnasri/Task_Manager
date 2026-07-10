// ==================== STATE ====================
const COLS = [
  { id: 'todo',       label: 'To Do',       color: '#6c63ff' },
  { id: 'inprogress', label: 'In Progress',  color: '#f97316' },
  { id: 'review',     label: 'Review',       color: '#a78bfa' },
  { id: 'done',       label: 'Done',         color: '#22c55e' },
];

const PRIO_COLORS = {
  urgent: '#ef4444', high: '#f97316', medium: '#eab308', low: '#22c55e'
};

let tasks = JSON.parse(localStorage.getItem('taskflow_tasks') || '[]');
let currentFilter = 'all';
let currentView = 'board';
let searchQuery = '';
let dragSrcId = null;
let deleteTargetId = null;

// ==================== PERSISTENCE ====================
function save() {
  localStorage.setItem('taskflow_tasks', JSON.stringify(tasks));
}

// ==================== SEED DATA ====================
function seedData() {
  if (tasks.length > 0) return;
  const samples = [
    { title: 'Design homepage mockup', desc: 'Create wireframes and high-fidelity designs for the new landing page.', priority: 'high', column: 'inprogress', due: futureDue(2) },
    { title: 'Fix login bug on mobile', desc: 'Token expiry causes silent logout on iOS Safari.', priority: 'urgent', column: 'todo', due: futureDue(1) },
    { title: 'Write API documentation', desc: 'Document all public endpoints with examples.', priority: 'medium', column: 'review', due: futureDue(5) },
    { title: 'Set up CI/CD pipeline', desc: 'GitHub Actions for automatic deployments.', priority: 'high', column: 'done', due: futureDue(-2) },
    { title: 'User testing session', desc: 'Recruit 5 users for usability testing on flows.', priority: 'medium', column: 'todo', due: futureDue(7) },
    { title: 'Optimise database queries', desc: 'Profile slow queries and add missing indexes.', priority: 'low', column: 'inprogress', due: futureDue(4) },
    { title: 'Update dependencies', desc: 'Audit and upgrade all npm packages.', priority: 'low', column: 'done', due: futureDue(-1) },
  ];
  tasks = samples.map((t, i) => ({ ...t, id: `task_${Date.now()}_${i}`, createdAt: new Date().toISOString() }));
  save();
}

function futureDue(days) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

// ==================== FILTER ====================
function getFilteredTasks() {
  return tasks.filter(t => {
    const matchPrio = currentFilter === 'all' || t.priority === currentFilter;
    const matchSearch = !searchQuery || t.title.toLowerCase().includes(searchQuery) || (t.desc || '').toLowerCase().includes(searchQuery);
    return matchPrio && matchSearch;
  });
}

// ==================== RENDER BOARD ====================
function renderBoard() {
  const board = document.getElementById('board');
  board.innerHTML = '';
  const filtered = getFilteredTasks();

  COLS.forEach(col => {
    const colTasks = filtered.filter(t => t.column === col.id);

    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.col = col.id;

    colEl.innerHTML = `
      <div class="column-header">
        <div class="col-title-wrap">
          <div class="col-bar" style="background:${col.color}"></div>
          <span class="col-title">${col.label}</span>
          <span class="col-count">${colTasks.length}</span>
        </div>
        <button class="col-add" title="Add task to ${col.label}" data-col="${col.id}">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
      <div class="task-list" id="list_${col.id}" data-col="${col.id}"></div>
    `;

    const listEl = colEl.querySelector('.task-list');

    if (colTasks.length === 0) {
      listEl.innerHTML = `<div class="empty-col"><i class="fa-solid fa-inbox"></i>No tasks here</div>`;
    } else {
      colTasks.forEach(task => {
        listEl.appendChild(buildCard(task));
      });
    }

    // Drag events on list
    listEl.addEventListener('dragover', onDragOver);
    listEl.addEventListener('dragleave', onDragLeave);
    listEl.addEventListener('drop', onDrop);

    board.appendChild(colEl);
  });

  // Col add buttons
  document.querySelectorAll('.col-add').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('taskColumn').value = btn.dataset.col;
      openModal();
    });
  });
}

// ==================== BUILD CARD ====================
function buildCard(task) {
  const card = document.createElement('div');
  card.className = 'task-card';
  card.draggable = true;
  card.dataset.id = task.id;

  const dueStr = task.due ? formatDue(task.due) : '';
  const isOverdue = task.due && new Date(task.due) < new Date() && task.column !== 'done';

  card.innerHTML = `
    <div class="task-prio-line" style="background:${PRIO_COLORS[task.priority]}"></div>
    <div class="task-title">${escHtml(task.title)}</div>
    ${task.desc ? `<div class="task-desc">${escHtml(task.desc)}</div>` : ''}
    <div class="task-meta">
      <div class="task-badges">
        <span class="badge badge-${task.priority}">${task.priority}</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        ${dueStr ? `<span class="task-due${isOverdue?' overdue':''}"><i class="fa-regular fa-calendar"></i>${dueStr}</span>` : ''}
        <div class="task-actions">
          <button class="btn-icon edit-btn" title="Edit" data-id="${task.id}"><i class="fa-solid fa-pen"></i></button>
          <button class="btn-icon delete-btn" title="Delete" data-id="${task.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    </div>
  `;

  // Drag
  card.addEventListener('dragstart', e => {
    dragSrcId = task.id;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  card.querySelector('.edit-btn').addEventListener('click', e => { e.stopPropagation(); openModal(task); });
  card.querySelector('.delete-btn').addEventListener('click', e => { e.stopPropagation(); confirmDelete(task.id); });

  return card;
}

// ==================== DRAG & DROP ====================
function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}
function onDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}
function onDrop(e) {
  e.preventDefault();
  const listEl = e.currentTarget;
  listEl.classList.remove('drag-over');
  const newCol = listEl.dataset.col;
  if (!dragSrcId) return;
  const task = tasks.find(t => t.id === dragSrcId);
  if (task && task.column !== newCol) {
    task.column = newCol;
    save();
    renderBoard();
    renderList();
    updateStats();
    showToast(`Moved to ${COLS.find(c=>c.id===newCol).label}`);
  }
  dragSrcId = null;
}

// ==================== LIST VIEW ====================
function renderList() {
  const container = document.getElementById('listItems');
  const filtered = getFilteredTasks();
  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-col" style="padding:40px"><i class="fa-solid fa-inbox"></i>No tasks found</div>`;
    return;
  }
  container.innerHTML = '';
  filtered.forEach(task => {
    const col = COLS.find(c => c.id === task.column);
    const row = document.createElement('div');
    row.className = 'list-item';
    row.innerHTML = `
      <div class="list-task-title">${escHtml(task.title)}</div>
      <span class="badge badge-${task.priority}">${task.priority}</span>
      <span class="list-col-chip" style="background:${col.color}22;color:${col.color}">${col.label}</span>
      <div class="list-actions">
        <button class="btn-icon edit-btn" data-id="${task.id}"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete-btn" data-id="${task.id}"><i class="fa-solid fa-trash"></i></button>
      </div>
    `;
    row.querySelector('.edit-btn').addEventListener('click', () => openModal(task));
    row.querySelector('.delete-btn').addEventListener('click', () => confirmDelete(task.id));
    container.appendChild(row);
  });
}

// ==================== ANALYTICS ====================
function updateStats() {
  const total = tasks.length;
  const done = tasks.filter(t => t.column === 'done').length;
  const urgent = tasks.filter(t => t.priority === 'urgent').length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDone').textContent = done;
  document.getElementById('statUrgent').textContent = urgent;
  document.getElementById('statProgress').textContent = pct + '%';
  document.getElementById('taskCountBadge').textContent = `${tasks.length} task${tasks.length!==1?'s':''}`;

  renderBarChart();
  renderDonut();
}

function renderBarChart() {
  const chart = document.getElementById('barChart');
  const max = Math.max(...COLS.map(c => tasks.filter(t=>t.column===c.id).length), 1);
  chart.innerHTML = COLS.map(col => {
    const count = tasks.filter(t => t.column === col.id).length;
    const pct = Math.round((count / max) * 100);
    return `
      <div class="bar-row">
        <span class="bar-label">${col.label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col.color}"></div></div>
        <span class="bar-val">${count}</span>
      </div>
    `;
  }).join('');
}

function renderDonut() {
  const wrap = document.getElementById('donutChart');
  const prioMap = { urgent: { color: '#ef4444', label: 'Urgent' }, high: { color: '#f97316', label: 'High' }, medium: { color: '#eab308', label: 'Medium' }, low: { color: '#22c55e', label: 'Low' } };
  const total = tasks.length || 1;

  const rows = Object.entries(prioMap).map(([key, { color, label }]) => {
    const count = tasks.filter(t => t.priority === key).length;
    const pct = Math.round((count / total) * 100);
    return `
      <div class="legend-row">
        <span class="legend-dot" style="background:${color}"></span>
        <span class="legend-label">${label}</span>
        <span class="legend-val">${count} <span style="color:var(--text-muted);font-weight:400">(${pct}%)</span></span>
      </div>
    `;
  }).join('');

  // Build simple SVG donut
  const segments = [];
  let offset = 0;
  const r = 50, cx = 60, cy = 60, strokeW = 18;
  const circ = 2 * Math.PI * r;

  Object.entries(prioMap).forEach(([key, { color }]) => {
    const count = tasks.filter(t => t.priority === key).length;
    const pct = count / (tasks.length || 1);
    const dash = pct * circ;
    segments.push({ color, dash, offset });
    offset += dash;
  });

  const svg = `<svg viewBox="0 0 120 120" width="120" height="120" style="transform:rotate(-90deg)">
    ${segments.map(s => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${strokeW}" stroke-dasharray="${s.dash} ${circ - s.dash}" stroke-dashoffset="${-s.offset}" />`).join('')}
  </svg>`;

  wrap.innerHTML = `${svg}<div class="donut-legend">${rows}</div>`;
}

// ==================== MODAL ====================
let selectedPrio = 'medium';

function openModal(task = null) {
  document.getElementById('modalTitle').textContent = task ? 'Edit Task' : 'New Task';
  document.getElementById('taskTitle').value = task ? task.title : '';
  document.getElementById('taskDesc').value = task ? (task.desc || '') : '';
  document.getElementById('taskColumn').value = task ? task.column : 'todo';
  document.getElementById('taskDue').value = task ? (task.due || '') : '';
  document.getElementById('editingTaskId').value = task ? task.id : '';

  selectedPrio = task ? task.priority : 'medium';
  updatePrioUI();

  document.getElementById('modalOverlay').classList.remove('hidden');
  document.getElementById('taskTitle').focus();
}

function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

function updatePrioUI() {
  document.querySelectorAll('.prio-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.p === selectedPrio);
  });
}

function saveTask() {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { shake(document.getElementById('taskTitle')); return; }

  const id = document.getElementById('editingTaskId').value;
  const taskData = {
    title,
    desc: document.getElementById('taskDesc').value.trim(),
    priority: selectedPrio,
    column: document.getElementById('taskColumn').value,
    due: document.getElementById('taskDue').value,
  };

  if (id) {
    const idx = tasks.findIndex(t => t.id === id);
    if (idx > -1) tasks[idx] = { ...tasks[idx], ...taskData };
    showToast('Task updated');
  } else {
    tasks.unshift({ ...taskData, id: `task_${Date.now()}`, createdAt: new Date().toISOString() });
    showToast('Task created');
  }

  save();
  closeModal();
  renderAll();
}

// ==================== DELETE ====================
function confirmDelete(id) {
  deleteTargetId = id;
  document.getElementById('confirmOverlay').classList.remove('hidden');
}

document.getElementById('confirmDelete').addEventListener('click', () => {
  tasks = tasks.filter(t => t.id !== deleteTargetId);
  save();
  renderAll();
  document.getElementById('confirmOverlay').classList.add('hidden');
  showToast('Task deleted');
  deleteTargetId = null;
});

document.getElementById('confirmCancel').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.add('hidden');
});

// ==================== VIEW SWITCHING ====================
function switchView(view) {
  currentView = view;
  const titles = { board: 'Board View', list: 'List View', analytics: 'Analytics' };
  document.getElementById('pageTitle').textContent = titles[view];
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  document.getElementById(view + 'View').classList.remove('hidden');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === view));
  if (view === 'analytics') updateStats();
  if (view === 'list') renderList();
}

// ==================== TOAST ====================
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
}

// ==================== HELPERS ====================
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDue(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < 0) return `${Math.abs(diff)}d ago`;
  return `${diff}d`;
}

function shake(el) {
  el.style.animation = 'none';
  el.style.borderColor = 'var(--danger)';
  setTimeout(() => { el.style.borderColor = ''; }, 600);
}

function renderAll() {
  renderBoard();
  renderList();
  updateStats();
}

// ==================== EVENTS ====================
document.getElementById('addTaskBtn').addEventListener('click', () => openModal());
document.getElementById('saveTaskBtn').addEventListener('click', saveTask);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('modalClose').addEventListener('click', closeModal);

document.getElementById('modalOverlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
});

document.querySelectorAll('.prio-btn').forEach(btn => {
  btn.addEventListener('click', () => { selectedPrio = btn.dataset.p; updatePrioUI(); });
});

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => { e.preventDefault(); switchView(item.dataset.view); });
});

document.querySelectorAll('.label-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentFilter = btn.dataset.filter;
    document.querySelectorAll('.label-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderAll();
  });
});

document.getElementById('searchInput').addEventListener('input', e => {
  searchQuery = e.target.value.trim().toLowerCase();
  renderAll();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    document.getElementById('confirmOverlay').classList.add('hidden');
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveTask();
});

// ==================== INIT ====================
seedData();
renderAll();