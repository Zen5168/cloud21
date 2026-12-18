const views = {};
let user = null;

const $ = (selector, root = document) => root.querySelector(selector);

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

const money = (value) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value || 0);

const dateTime = (value) => new Date(value.replace(' ', 'T')).toLocaleString();

const today = () => new Date().toLocaleDateString('en-CA');

const badge = (text, kind = '') => `<span class="badge ${kind}">${esc(text)}</span>`;

function registerView(name, view) {
  views[name] = view;
}

async function api(path, { method = 'GET', params, body } = {}) {
  const query = params ? '?' + new URLSearchParams(params) : '';
  const response = await fetch(`api/${path}.php${query}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && path !== 'auth') {
      showLogin();
    }
    throw new Error(data.error || 'Something went wrong.');
  }
  return data;
}

function toast(message, isError = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 3000);
}

function tableHtml(columns, rows) {
  if (!rows.length) {
    return '<p class="muted">Nothing to show.</p>';
  }

  const head = columns
    .map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`)
    .join('');

  const body = rows
    .map((row) => {
      const cells = columns
        .map((c) => {
          const content = c.render ? c.render(row) : esc(row[c.key]);
          return `<td class="${c.num ? 'num' : ''}" data-label="${esc(c.label)}">${content}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  return `<div class="table-wrap"><table class="stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function openDialog(title, fieldsHtml, onSubmit, submitLabel = 'Save') {
  const dialog = $('#dialog');
  dialog.innerHTML = `
    <form>
      <h2>${esc(title)}</h2>
      ${fieldsHtml}
      <div class="actions">
        <button class="btn btn-primary" type="submit">${esc(submitLabel)}</button>
        <button class="btn" type="button" data-close>Cancel</button>
      </div>
    </form>`;

  const form = $('form', dialog);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await onSubmit(Object.fromEntries(new FormData(form)));
      dialog.close();
      refresh();
    } catch (error) {
      toast(error.message, true);
    }
  });
  $('[data-close]', dialog).addEventListener('click', () => dialog.close());
  dialog.showModal();
}

function canSee(view) {
  return !view.admin || user.role === 'admin';
}

function currentView() {
  const name = location.hash.slice(1);
  return views[name] && canSee(views[name]) ? name : 'dashboard';
}

async function refresh() {
  const name = currentView();
  const el = $('#view');

  document.querySelectorAll('#nav a').forEach((link) => {
    link.classList.toggle('active', link.dataset.view === name);
  });

  try {
    await views[name].render(el);
  } catch (error) {
    el.innerHTML = `<p class="card">${esc(error.message)}</p>`;
  }
}

function show(id) {
  ['loginView', 'appView'].forEach((view) => {
    $('#' + view).classList.toggle('hidden', view !== id);
  });
}

function showLogin() {
  user = null;
  show('loginView');
}

function showApp() {
  $('#nav').innerHTML = Object.entries(views)
    .filter(([, view]) => canSee(view))
    .map(([name, view]) => `<a href="#${name}" data-view="${name}">${esc(view.title)}</a>`)
    .join('');
  $('#who').textContent = user.name;
  show('appView');
  refresh();
}

$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    user = await api('auth', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
    form.reset();
    showApp();
  } catch (error) {
    toast(error.message, true);
  }
});

$('#logout').addEventListener('click', async () => {
  await api('auth', { method: 'DELETE' });
  location.hash = '';
  showLogin();
});

window.addEventListener('hashchange', () => user && refresh());

document.addEventListener('DOMContentLoaded', async () => {
  try {
    user = await api('auth');
    showApp();
  } catch {
    showLogin();
  }
});
