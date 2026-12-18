registerView('dashboard', {
  title: 'Dashboard',

  async render(el) {
    const data = await api('reports');
    const { today: totals } = data;

    const stats = [
      ['Sales today', totals.transactions],
      ['Revenue today', money(totals.revenue)],
      ...(totals.profit !== undefined ? [['Profit today', money(totals.profit)]] : []),
      ['Pending purchases', data.pending_purchases],
      ['Low stock items', data.low_stock_count],
    ];

    const columns = [
      { label: 'SKU', key: 'sku' },
      { label: 'Product', key: 'name' },
      {
        label: 'In stock',
        num: true,
        render: (p) => badge(p.stock_qty, p.stock_qty == 0 ? 'bad' : 'warn'),
      },
      { label: 'Reorder level', key: 'reorder_level', num: true },
      {
        label: '',
        num: true,
        render: (p) => `<button class="btn btn-sm" data-id="${p.id}" data-name="${esc(p.name)}">Request restock</button>`,
      },
    ];

    el.innerHTML = `
      <h1>Dashboard</h1>
      <div class="grid">
        ${stats
          .map(([label, value]) => `<div class="card stat"><div class="value">${value}</div><div class="label">${label}</div></div>`)
          .join('')}
      </div>
      <div class="card">
        <h2>Low stock alerts</h2>
        ${tableHtml(columns, data.low_stock)}
      </div>`;

    el.onclick = (event) => {
      const button = event.target.closest('[data-id]');
      if (button) {
        requestRestock(button.dataset.id, button.dataset.name);
      }
    };
  },
});
