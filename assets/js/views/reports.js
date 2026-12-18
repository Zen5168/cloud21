let reportFrom = new Date(Date.now() - 6 * 86400000).toLocaleDateString('en-CA');
let reportTo = today();

registerView('reports', {
  title: 'Reports',

  async render(el) {
    const isAdmin = user.role === 'admin';
    const [sales, movements] = await Promise.all([
      api('reports', { params: { type: 'sales', from: reportFrom, to: reportTo } }),
      api('reports', { params: { type: 'movements' } }),
    ]);

    const sum = (key) => sales.daily.reduce((total, row) => total + Number(row[key] || 0), 0);
    const stats = [
      ['Transactions', sum('transactions')],
      ['Revenue', money(sum('revenue'))],
      ...(isAdmin ? [['Profit', money(sum('profit'))]] : []),
    ];

    const dailyColumns = [
      { label: 'Date', key: 'day' },
      { label: 'Transactions', key: 'transactions', num: true },
      { label: 'Revenue', num: true, render: (r) => money(r.revenue) },
      ...(isAdmin ? [{ label: 'Profit', num: true, render: (r) => money(r.profit) }] : []),
    ];

    const topColumns = [
      { label: 'Product', key: 'name' },
      { label: 'Qty sold', key: 'qty_sold', num: true },
      { label: 'Revenue', num: true, render: (r) => money(r.revenue) },
    ];

    const movementColumns = [
      { label: 'Date', render: (m) => dateTime(m.created_at) },
      { label: 'Product', key: 'product_name' },
      { label: 'Type', render: (m) => badge(m.type, m.type === 'sale' ? 'warn' : 'ok') },
      { label: 'Change', num: true, render: (m) => (m.qty_change > 0 ? '+' : '') + m.qty_change },
      { label: 'By', key: 'user_name' },
      { label: 'Note', key: 'note' },
    ];

    el.innerHTML = `
      <h1>Reports</h1>
      <div class="card">
        <div class="toolbar">
          <label>From <input id="reportFrom" type="date" value="${reportFrom}"></label>
          <label>To <input id="reportTo" type="date" value="${reportTo}"></label>
          <button class="btn btn-primary" data-filter>Show</button>
        </div>
        <div class="grid">
          ${stats
            .map(([label, value]) => `<div class="card stat"><div class="value">${value}</div><div class="label">${label}</div></div>`)
            .join('')}
        </div>
        <h2>Daily sales</h2>
        ${tableHtml(dailyColumns, sales.daily)}
      </div>
      <div class="card">
        <h2>Top products</h2>
        ${tableHtml(topColumns, sales.top_products)}
      </div>
      <div class="card">
        <h2>Recent stock movements</h2>
        ${tableHtml(movementColumns, movements)}
      </div>`;

    el.onclick = (event) => {
      if (!event.target.closest('[data-filter]')) return;
      reportFrom = $('#reportFrom', el).value || reportFrom;
      reportTo = $('#reportTo', el).value || reportFrom;
      refresh();
    };
  },
});
