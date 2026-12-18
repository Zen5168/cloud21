let userList = [];

function accountDialog(account = {}) {
  const isNew = !account.id;
  const selected = (value, current) => (value === current ? 'selected' : '');

  openDialog(
    isNew ? 'Add user' : 'Edit user',
    `<div class="form-grid">
      <label>Full name <input name="name" value="${esc(account.name)}" required></label>
      ${isNew
        ? '<label>Username <input name="username" autocomplete="off" required></label>'
        : `<label>Username <input value="${esc(account.username)}" disabled></label>`}
      <label>Role
        <select name="role">
          <option value="staff" ${selected('staff', account.role)}>Staff</option>
          <option value="admin" ${selected('admin', account.role)}>Admin</option>
        </select>
      </label>
      ${isNew
        ? ''
        : `<label>Status
            <select name="is_active">
              <option value="1" ${selected('1', String(account.is_active))}>Active</option>
              <option value="0" ${selected('0', String(account.is_active))}>Disabled</option>
            </select>
          </label>`}
      <label>${isNew ? 'Password' : 'New password'}
        <input name="password" type="password" autocomplete="new-password" minlength="6" ${isNew ? 'required' : 'placeholder="Leave blank to keep"'}>
      </label>
    </div>`,
    async (data) => {
      await api('users', { method: isNew ? 'POST' : 'PUT', body: { ...data, id: account.id } });
      toast(isNew ? 'User added.' : 'User updated.');
    }
  );
}

registerView('users', {
  title: 'Users',
  admin: true,

  async render(el) {
    userList = await api('users');

    const columns = [
      { label: 'Name', key: 'name' },
      { label: 'Username', key: 'username' },
      { label: 'Role', render: (u) => badge(u.role, u.role === 'admin' ? 'warn' : '') },
      { label: 'Status', render: (u) => (u.is_active == 1 ? badge('Active', 'ok') : badge('Disabled', 'bad')) },
      { label: '', render: (u) => `<button class="btn btn-sm" data-id="${u.id}">Edit</button>` },
    ];

    el.innerHTML = `
      <h1>Users</h1>
      <div class="card">
        <div class="toolbar">
          <button class="btn btn-primary" data-add>Add user</button>
        </div>
        ${tableHtml(columns, userList)}
      </div>`;

    el.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      accountDialog('add' in button.dataset ? {} : userList.find((u) => u.id == button.dataset.id));
    };
  },
});
