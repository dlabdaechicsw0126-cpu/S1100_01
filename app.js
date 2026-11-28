const dateNode = document.getElementById('today');
const weekdayNode = document.querySelector('.eyebrow');
const now = new Date();
const koDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short'
}).formatToParts(now);
const part = (type) => koDate.find((item) => item.type === type)?.value ?? '';
dateNode.textContent = `${part('year')}. ${part('month')}. ${part('day')} (${part('weekday')})`;
weekdayNode.innerHTML = `<span class="eyebrow-line"></span> ${part('weekday').toUpperCase()} · DAILY OVERVIEW`;

const toast = document.getElementById('toast');
let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

const modal = document.getElementById('modal');
const openModal = () => {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.getElementById('reportType').focus();
};
const closeModal = () => {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
};
document.getElementById('reportButton').addEventListener('click', openModal);
document.getElementById('modalClose').addEventListener('click', closeModal);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modal.classList.contains('open')) closeModal();
  if (event.key === 'Escape' && settingsModal.classList.contains('open')) closeSettings();
  if (event.key === 'Escape' && scheduleModal.classList.contains('open')) closeScheduleModal();
});
document.getElementById('submitReport').addEventListener('click', () => {
  const detail = document.getElementById('reportDetail').value.trim();
  if (!detail) {
    document.getElementById('reportDetail').focus();
    showToast('상황 내용을 입력해 주세요.');
    return;
  }
  closeModal();
  document.getElementById('reportDetail').value = '';
  showToast('상황 보고가 등록되었습니다.');
});

const settingsModal = document.getElementById('settingsModal');
const settings = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem('hallGuardSettings') || '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
})();
function firstCharacter(value, fallback) {
  return Array.from(value.trim())[0] || fallback;
}
function applySettings() {
  const school = settings.schoolName?.trim() || '';
  const admin = settings.adminName?.trim() || '';
  document.getElementById('schoolName').textContent = school || '학교 이름 미설정';
  document.getElementById('schoolInitial').textContent = firstCharacter(school, 'H');
  document.getElementById('adminName').textContent = admin || '관리자 이름 미설정';
  document.getElementById('adminInitial').textContent = firstCharacter(admin, '관');
  document.getElementById('welcomeAdmin').textContent = admin || '관리자';
}
function openSettings() {
  document.getElementById('schoolInput').value = settings.schoolName || '';
  document.getElementById('adminInput').value = settings.adminName || '';
  settingsModal.classList.add('open');
  settingsModal.setAttribute('aria-hidden', 'false');
  document.getElementById('schoolInput').focus();
}
function closeSettings() {
  settingsModal.classList.remove('open');
  settingsModal.setAttribute('aria-hidden', 'true');
}
applySettings();
document.getElementById('campusSettings').addEventListener('click', openSettings);
document.getElementById('profileSettings').addEventListener('click', openSettings);
document.getElementById('settingsClose').addEventListener('click', closeSettings);
settingsModal.addEventListener('click', (event) => {
  if (event.target === settingsModal) closeSettings();
});
document.getElementById('saveSettings').addEventListener('click', () => {
  settings.schoolName = document.getElementById('schoolInput').value.trim();
  settings.adminName = document.getElementById('adminInput').value.trim();
  try {
    localStorage.setItem('hallGuardSettings', JSON.stringify(settings));
  } catch {
    showToast('브라우저에 설정을 저장하지 못했습니다.');
    return;
  }
  applySettings();
  closeSettings();
  showToast('학교와 관리자 이름을 저장했습니다.');
});

const scheduleModal = document.getElementById('scheduleModal');
const scheduleStorageKey = 'hallGuardSchedules';
let schedules = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem(scheduleStorageKey) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
})();
let editingScheduleId = null;

function seoulDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function saveSchedules() {
  try {
    localStorage.setItem(scheduleStorageKey, JSON.stringify(schedules));
    return true;
  } catch {
    showToast('브라우저에 일정을 저장하지 못했습니다.');
    return false;
  }
}

function formatScheduleDate(value) {
  const date = new Date(`${value}T12:00:00+09:00`);
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', weekday: 'short' }).format(date);
}

function makeButton(label, className, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function renderSchedules() {
  const list = document.getElementById('scheduleList');
  const sorted = [...schedules].sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`));
  const todayCount = sorted.filter((item) => item.date === seoulDateString()).length;
  document.getElementById('scheduleSummary').textContent = `전체 ${sorted.length}건 · 오늘 ${todayCount}건`;
  list.replaceChildren();

  const preview = document.getElementById('overviewSchedulePreview');
  preview.replaceChildren();
  const todaySchedules = sorted.filter((item) => item.date === seoulDateString());
  if (todaySchedules.length === 0) {
    const emptyPreview = document.createElement('p');
    emptyPreview.textContent = '오늘 등록된 순찰 일정이 없습니다.';
    preview.append(emptyPreview);
  } else {
    for (const item of todaySchedules.slice(0, 3)) {
      const previewItem = document.createElement('div');
      previewItem.className = 'overview-schedule-item';
      const time = document.createElement('b');
      time.textContent = item.start;
      const details = document.createElement('span');
      details.textContent = item.title;
      const location = document.createElement('small');
      location.textContent = item.location || '위치 미지정';
      previewItem.append(time, details, location);
      preview.append(previewItem);
    }
    if (todaySchedules.length > 3) {
      const more = document.createElement('p');
      more.textContent = `외 ${todaySchedules.length - 3}건`;
      preview.append(more);
    }
  }

  if (sorted.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'schedule-empty';
    const title = document.createElement('b');
    title.textContent = '등록된 순찰 일정이 없습니다.';
    const hint = document.createElement('span');
    hint.textContent = '일정 추가를 눌러 첫 순찰을 계획해 보세요.';
    empty.append(title, hint);
    list.append(empty);
    return;
  }

  for (const schedule of sorted) {
    const row = document.createElement('article');
    row.className = 'schedule-row';
    const date = document.createElement('div');
    date.className = 'schedule-date';
    const dateText = document.createElement('b');
    const dateParts = formatScheduleDate(schedule.date).split(' ');
    dateText.textContent = dateParts.slice(0, 2).join(' ');
    const weekday = document.createElement('small');
    weekday.textContent = dateParts.slice(2).join(' ');
    date.append(dateText, weekday);

    const time = document.createElement('div');
    time.className = 'schedule-hours';
    const timeText = document.createElement('b');
    timeText.textContent = `${schedule.start} – ${schedule.end}`;
    const assignee = document.createElement('small');
    assignee.textContent = schedule.assignee || '담당자 미지정';
    time.append(timeText, assignee);

    const detail = document.createElement('div');
    detail.className = 'schedule-detail';
    const name = document.createElement('b');
    name.textContent = schedule.title;
    const location = document.createElement('span');
    location.textContent = schedule.location || '위치 미지정';
    detail.append(name, location);

    const actions = document.createElement('div');
    actions.className = 'schedule-row-actions';
    actions.append(
      makeButton('수정', 'schedule-action', () => openScheduleModal(schedule)),
      makeButton('삭제', 'schedule-action delete-action', () => deleteSchedule(schedule.id))
    );
    row.append(date, time, detail, actions);
    list.append(row);
  }
}

function openScheduleModal(schedule = null) {
  editingScheduleId = schedule?.id || null;
  document.getElementById('scheduleTitle').textContent = schedule ? '순찰 일정 수정' : '순찰 일정 추가';
  document.getElementById('scheduleName').value = schedule?.title || '';
  document.getElementById('scheduleDate').value = schedule?.date || seoulDateString();
  document.getElementById('scheduleStart').value = schedule?.start || '09:00';
  document.getElementById('scheduleEnd').value = schedule?.end || '09:30';
  document.getElementById('scheduleLocation').value = schedule?.location || '';
  document.getElementById('scheduleAssignee').value = schedule?.assignee || '';
  document.getElementById('saveSchedule').innerHTML = schedule ? '변경 내용 저장 <span>→</span>' : '일정 저장하기 <span>→</span>';
  scheduleModal.classList.add('open');
  scheduleModal.setAttribute('aria-hidden', 'false');
  document.getElementById('scheduleName').focus();
}

function closeScheduleModal() {
  scheduleModal.classList.remove('open');
  scheduleModal.setAttribute('aria-hidden', 'true');
  editingScheduleId = null;
}

document.getElementById('addScheduleButton').addEventListener('click', () => openScheduleModal());
document.getElementById('scheduleClose').addEventListener('click', closeScheduleModal);
scheduleModal.addEventListener('click', (event) => {
  if (event.target === scheduleModal) closeScheduleModal();
});
document.getElementById('saveSchedule').addEventListener('click', () => {
  const title = document.getElementById('scheduleName').value.trim();
  const date = document.getElementById('scheduleDate').value;
  const start = document.getElementById('scheduleStart').value;
  const end = document.getElementById('scheduleEnd').value;
  if (!title || !date || !start || !end) {
    showToast('일정 이름, 날짜, 시작·종료 시간을 입력해 주세요.');
    return;
  }
  if (end <= start) {
    showToast('종료 시간은 시작 시간보다 늦어야 합니다.');
    return;
  }
  const previous = schedules.find((item) => item.id === editingScheduleId);
  const schedule = {
    id: editingScheduleId || (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    title, date, start, end,
    location: document.getElementById('scheduleLocation').value.trim(),
    assignee: document.getElementById('scheduleAssignee').value.trim()
  };
  schedules = previous ? schedules.map((item) => item.id === schedule.id ? schedule : item) : [...schedules, schedule];
  if (!saveSchedules()) return;
  closeScheduleModal();
  renderSchedules();
  showToast(previous ? '순찰 일정을 수정했습니다.' : '순찰 일정을 추가했습니다.');
});

function deleteSchedule(id) {
  const schedule = schedules.find((item) => item.id === id);
  if (!schedule || !window.confirm(`“${schedule.title}” 일정을 삭제할까요?`)) return;
  schedules = schedules.filter((item) => item.id !== id);
  if (saveSchedules()) {
    renderSchedules();
    showToast('순찰 일정을 삭제했습니다.');
  }
}
renderSchedules();

const sidebar = document.getElementById('sidebar');
document.getElementById('menuToggle').addEventListener('click', () => sidebar.classList.toggle('open'));
function switchView(viewName, addHistory = true) {
  document.querySelectorAll('[data-app-view]').forEach((view) => {
    view.hidden = view.dataset.appView !== viewName;
  });
  document.querySelectorAll('.nav-item[data-view-target]').forEach((item) => {
    item.classList.toggle('active', item.dataset.viewTarget === viewName);
    if (item.dataset.viewTarget === viewName) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  document.getElementById('currentPageTitle').textContent = viewName === 'patrol' ? '순찰 관리' : '통합 관제';
  if (addHistory && window.location.hash !== `#${viewName}`) {
    window.history.pushState({ viewName }, '', `#${viewName}`);
  }
  sidebar.classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-view-target]').forEach((item) => {
  item.addEventListener('click', (event) => {
    event.preventDefault();
    switchView(item.dataset.viewTarget);
  });
});
document.getElementById('overviewPatrolButton').addEventListener('click', () => switchView('patrol'));
window.addEventListener('popstate', () => {
  switchView(window.location.hash === '#patrol' ? 'patrol' : 'overview', false);
});
document.querySelector('[data-action="settings"]').addEventListener('click', (event) => {
  event.preventDefault();
  sidebar.classList.remove('open');
  openSettings();
});
document.querySelectorAll('[data-placeholder]').forEach((item) => {
  item.addEventListener('click', (event) => {
    event.preventDefault();
    showToast('안전 리포트 화면은 아직 준비 중입니다. 이 메뉴에서는 안전 보고 내역과 처리 상태를 확인하게 됩니다.');
    sidebar.classList.remove('open');
  });
});
switchView(window.location.hash === '#patrol' ? 'patrol' : 'overview', false);
