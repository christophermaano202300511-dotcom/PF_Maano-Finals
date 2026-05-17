const taskForm = document.getElementById('taskForm');
const taskInput = document.getElementById('taskInput');
const categorySelect = document.getElementById('categorySelect');
const prioritySelect = document.getElementById('prioritySelect');
const timerInput = document.getElementById('timerInput');
const filterCategory = document.getElementById('filterCategory');
const searchInput = document.getElementById('searchInput');
const taskList = document.getElementById('taskList');
const totalCount = document.getElementById('totalCount');
const completedCount = document.getElementById('completedCount');
const pendingCount = document.getElementById('pendingCount');
const notification = document.getElementById('notification');
const themeToggle = document.getElementById('themeToggle');
const exportBtn = document.getElementById('exportBtn');
const loadingState = document.getElementById('loadingState');

const state = {
  tasks: [],
  filter: 'All',
  search: '',
  isDarkMode: false,
  categories: ['Work', 'Personal', 'Study', 'Student']
};

const timerIntervals = new Map();
let searchDebounce = null;
let notificationTimeout = null;

const storage = {
  async save(key, value) {
    return new Promise((resolve) => {
      setTimeout(() => {
        localStorage.setItem(key, JSON.stringify(value));
        resolve();
      }, 120);
    });
  },
  async load(key) {
    return new Promise((resolve) => {
      setTimeout(() => {
        const raw = localStorage.getItem(key);
        resolve(raw ? JSON.parse(raw) : null);
      }, 120);
    });
  }
};

function showLoading(show) {
  loadingState.classList.toggle('hidden', !show);
}

function notify(message, type = 'info') {
  if (notificationTimeout) {
    clearTimeout(notificationTimeout);
  }
  notification.textContent = message;
  notification.className = `notification show ${type}`;
  notificationTimeout = setTimeout(() => {
    notification.className = 'notification';
  }, 3000);
}

function getCategoryOptions() {
  return state.categories.map((category) => `<option value="${category}">${category}</option>`).join('');
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function getTaskById(taskId) {
  return state.tasks.find((task) => task.id === taskId);
}

function saveState() {
  const storedTasks = state.tasks.map((task) => ({
    id: task.id,
    text: task.text,
    category: task.category,
    priority: task.priority,
    completed: task.completed,
    timerInitial: task.timerInitial,
    timerRemaining: task.timerRemaining,
    timerRunning: task.timerRunning
  }));
  storage.save('taskManagerTasks', {
    tasks: storedTasks,
    isDarkMode: state.isDarkMode
  });
}

async function loadState() {
  const saved = await storage.load('taskManagerTasks');
  if (saved && Array.isArray(saved.tasks)) {
    state.tasks = saved.tasks.map((task) => ({
      ...task,
      timerInitial: task.timerInitial ?? task.timerRemaining,
      timerRunning: task.timerRunning || false
    }));
    state.isDarkMode = saved.isDarkMode || false;
    document.body.classList.toggle('dark', state.isDarkMode);
    themeToggle.textContent = state.isDarkMode ? 'Light Mode' : 'Dark Mode';
  }
}

function updateCounts() {
  totalCount.textContent = state.tasks.length;
  const completed = state.tasks.filter((task) => task.completed).length;
  completedCount.textContent = completed;
  pendingCount.textContent = state.tasks.length - completed;
}

function filterTasks() {
  return state.tasks.filter((task) => {
    const matchesCategory = state.filter === 'All' || task.category === state.filter;
    const matchesSearch = task.text.toLowerCase().includes(state.search.toLowerCase());
    return matchesCategory && matchesSearch;
  });
}

function renderTasks() {
  updateCounts();
  const visibleTasks = filterTasks();
  if (visibleTasks.length === 0) {
    taskList.innerHTML = '<li class="task-item"><p>No tasks found. Add a task or adjust the filters.</p></li>';
    return;
  }
  taskList.innerHTML = visibleTasks.map((task) => {
    const completedClass = task.completed ? 'completed' : '';
    const timerLabel = task.timerRemaining != null ? formatTime(task.timerRemaining) : '00:00';
    const timerButton = task.timerRunning ? 'Pause' : 'Start';
    return `
      <li class="task-item ${completedClass}" data-id="${task.id}">
        <div class="task-main">
          <p class="task-title ${completedClass}" data-action="toggle">${escapeHtml(task.text)}</p>
          <div class="task-badges">
            <span class="badge ${task.category}">${task.category}</span>
            <span class="badge ${task.priority}">${task.priority}</span>
          </div>
        </div>
        <div class="task-actions">
          <div class="timer-panel">
            <span data-action="timerDisplay">${timerLabel}</span>
            <div class="timer-controls">
              <button class="secondary-btn" type="button" data-action="toggleTimer">${timerButton}</button>
              <button class="secondary-btn" type="button" data-action="resetTimer">Reset</button>
            </div>
          </div>
          <button class="secondary-btn" type="button" data-action="delete">Delete</button>
        </div>
      </li>
    `;
  }).join('');
}

function escapeHtml(text) {
  const element = document.createElement('div');
  element.textContent = text;
  return element.innerHTML;
}

function setupTimer(task) {
  if (timerIntervals.has(task.id)) {
    clearInterval(timerIntervals.get(task.id));
    timerIntervals.delete(task.id);
  }

  if (!task.timerRunning || task.timerRemaining <= 0) {
    return;
  }

  const interval = setInterval(() => {
    const currentTask = getTaskById(task.id);
    if (!currentTask) {
      clearInterval(interval);
      timerIntervals.delete(task.id);
      return;
    }

    currentTask.timerRemaining -= 1000;
    if (currentTask.timerRemaining <= 0) {
      currentTask.timerRemaining = 0;
      currentTask.timerRunning = false;
      clearInterval(interval);
      timerIntervals.delete(task.id);
      notify(`Timer finished for "${currentTask.text}"`, 'success');
    }
    renderTasks();
    saveState();
  }, 1000);

  timerIntervals.set(task.id, interval);
}

function startAllTimers() {
  state.tasks.forEach((task) => {
    if (task.timerRunning && task.timerRemaining > 0) {
      setupTimer(task);
    }
  });
}

function createTask(text, category, priority, timerMinutes) {
  const timerMs = Math.max(0, parseInt(timerMinutes, 10) || 0) * 60 * 1000;
  const task = {
    id: `task-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text: text.trim(),
    category,
    priority,
    completed: false,
    timerInitial: timerMs,
    timerRemaining: timerMs,
    timerRunning: timerMs > 0
  };
  state.tasks.unshift(task);
  saveState();
  setupTimer(task);
  renderTasks();
  notify('Task added successfully!', 'success');
}

function toggleTaskCompletion(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  task.completed = !task.completed;
  saveState();
  renderTasks();
  notify(`Task ${task.completed ? 'completed' : 'marked pending'}.`, 'info');
}

function deleteTask(taskId) {
  state.tasks = state.tasks.filter((task) => task.id !== taskId);
  if (timerIntervals.has(taskId)) {
    clearInterval(timerIntervals.get(taskId));
    timerIntervals.delete(taskId);
  }
  saveState();
  renderTasks();
  notify('Task deleted.', 'error');
}

function toggleTimer(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  if (task.timerRemaining <= 0) {
    task.timerRemaining = 0;
    task.timerRunning = false;
    notify('Timer already finished, reset to start again.', 'info');
  } else {
    task.timerRunning = !task.timerRunning;
    notify(task.timerRunning ? 'Timer started.' : 'Timer paused.', 'info');
  }
  saveState();
  setupTimer(task);
  renderTasks();
}

function resetTimer(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  const initial = typeof task.timerInitial === 'number' ? task.timerInitial : task.timerRemaining;
  if (initial > 0) {
    task.timerRunning = false;
    task.timerRemaining = initial;
    task.timerInitial = initial;
    setupTimer(task);
    saveState();
    renderTasks();
    notify('Timer reset.', 'info');
  } else {
    notify('No timer to reset.', 'error');
  }
}

function handleTaskListClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const taskItem = event.target.closest('.task-item');
  if (!taskItem) return;
  const taskId = taskItem.dataset.id;
  const action = button.dataset.action;

  switch (action) {
    case 'toggle':
      toggleTaskCompletion(taskId);
      break;
    case 'delete':
      deleteTask(taskId);
      break;
    case 'toggleTimer':
      toggleTimer(taskId);
      break;
    case 'resetTimer':
      resetTimer(taskId);
      break;
    default:
      break;
  }
}

function handleTaskEdit(event) {
  const taskTitle = event.target.closest('.task-title');
  if (!taskTitle) return;
  const taskItem = taskTitle.closest('.task-item');
  const taskId = taskItem.dataset.id;
  const task = getTaskById(taskId);
  if (!task) return;

  const input = document.createElement('input');
  input.type = 'text';
  input.value = task.text;
  input.className = 'edit-input';
  input.addEventListener('keydown', (keydownEvent) => {
    if (keydownEvent.key === 'Enter') {
      input.blur();
    }
  });
  input.addEventListener('blur', () => {
    const newText = input.value.trim();
    if (newText) {
      task.text = newText;
      saveState();
      renderTasks();
      notify('Task updated.', 'success');
    } else {
      notify('Task text cannot be empty.', 'error');
      renderTasks();
    }
  });

  taskTitle.replaceWith(input);
  input.focus();
}

function applyTheme() {
  document.body.classList.toggle('dark', state.isDarkMode);
  themeToggle.textContent = state.isDarkMode ? 'Light Mode' : 'Dark Mode';
  saveState();
}

function exportTasks() {
  const data = JSON.stringify(state.tasks, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tasks-export.json';
  link.click();
  URL.revokeObjectURL(url);
  notify('Tasks exported as JSON.', 'success');
}

async function fetchCategories() {
  showLoading(true);
  try {
    const response = await fetch('https://api.publicapis.org/categories');
    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }
    const categories = await response.json();
    if (!Array.isArray(categories)) {
      throw new Error('Unexpected API format');
    }
    const customCategories = categories.slice(0, 4).map((category) => category || 'Student');
    state.categories = Array.from(new Set(['Work', 'Personal', 'Study', ...customCategories, 'Student']));
    categorySelect.innerHTML = getCategoryOptions();
    filterCategory.innerHTML = `<option value="All">All Categories</option>${getCategoryOptions()}`;
    notify('Fetched category data from API.', 'success');
  } catch (error) {
    notify('Could not load categories from API. Using defaults.', 'error');
  } finally {
    showLoading(false);
  }
}

taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();
  if (!text) {
    notify('Please enter a task description.', 'error');
    return;
  }
  createTask(text, categorySelect.value, prioritySelect.value, timerInput.value);
  taskForm.reset();
});

filterCategory.addEventListener('change', (event) => {
  state.filter = event.target.value;
  renderTasks();
});

searchInput.addEventListener('input', (event) => {
  state.search = event.target.value;
  if (searchDebounce) {
    clearTimeout(searchDebounce);
  }
  searchDebounce = setTimeout(() => {
    renderTasks();
  }, 300);
});

taskList.addEventListener('click', handleTaskListClick);
taskList.addEventListener('dblclick', handleTaskEdit);

themeToggle.addEventListener('click', () => {
  state.isDarkMode = !state.isDarkMode;
  applyTheme();
});

exportBtn.addEventListener('click', exportTasks);

window.addEventListener('beforeunload', () => {
  saveState();
});

(async function init() {
  await loadState();
  renderTasks();
  await fetchCategories();
  startAllTimers();
})();
