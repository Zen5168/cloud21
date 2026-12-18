let stockItems = [];
let stockLookups = { categories: [], suppliers: [] };
let stockSearch = '';
let stockFilter = '';

const stockOptions = (list, selected) =>
  '<option value="">None</option>' +
  list.map((item) => `<option value="${item.id}" ${item.id == selected ? 'selected' : ''}>${esc(item.name)}</option>`).join('');

function productDialog(product = {}) {
  const isNew = !product.id;
  openDialog(
    isNew ? 'Add product' : 'Edit product',
    `<div class="form-grid">
      <label>SKU <input name="sku" value="${esc(product.sku)}" required></label>
      <label>Name <input name="name" value="${esc(product.name)}" required></label>
      <label>Category <select name="category_id">${stockOptions(stockLookups.categories, product.category_id)}</select></label>
      <label>Supplier <select name="supplier_id">${stockOptions(stockLookups.suppliers, product.supplier_id)}</select></label>
      <label>Cost price <input name="cost_price" type="number" min="0" step="0.01" value="${product.cost_price ?? 0}" required></label>
      <label>Selling price <input name="selling_price" type="number" min="0" step="0.01" value="${product.selling_price ?? 0}" required></label>
      ${isNew ? '<label>Starting stock <input name="stock_qty" type="number" min="0" value="0"></label>' : ''}
      <label>Reorder level <input name="reorder_level" type="number" min="0" value="${product.reorder_level ?? 5}" required></label>
    </div>`,
    async (data) => {
      await api('products', { method: isNew ? 'POST' : 'PUT', body: { ...data, id: product.id } });
      toast(isNew ? 'Product added.' : 'Product updated.');
    }
  );
}

function countDialog(product) {
  openDialog(
    `Stock count: ${product.name}`,
    `<p class="muted">System count: ${product.stock_qty}</p>
     <label>Counted quantity <input name="counted" type="number" min="0" value="${product.stock_qty}" required></label>
     <label>Reason <input name="note" placeholder="e.g. Monthly physical count" required></label>`,
    async (data) => {
      const { difference } = await api('products', {
        method: 'PATCH',
        body: { id: product.id, counted: Number(data.counted), note: data.note },
      });
      toast(difference === 0 ? 'The count matches the system.' : `Stock adjusted by ${difference > 0 ? '+' : ''}${difference}.`);
    },
    'Save count'
  );
}

async function historyDialog(product) {
  const rows = await api('reports', { params: { type: 'movements', product_id: product.id } });
  const columns = [
    { label: 'Date', render: (m) => dateTime(m.created_at) },
    { label: 'Type', render: (m) => badge(m.type, m.type === 'sale' ? 'warn' : 'ok') },
    { label: 'Change', num: true, render: (m) => (m.qty_change > 0 ? '+' : '') + m.qty_change },
    { label: 'By', key: 'user_name' },
    { label: 'Note', key: 'note' },
  ];
  openDialog(`History: ${product.name}`, tableHtml(columns, rows), async () => {}, 'Done');
}

async function removeProduct(product) {
  if (!confirm(`Remove ${product.name}? Past sales will keep their records.`)) return;
  await api('products', { method: 'DELETE', params: { id: product.id } });
  toast('Product removed.');
  refresh();
}

registerView('inventory', {
  title: 'Inventory',

  async render(el) {
    const isAdmin = user.role === 'admin';
    [stockItems, stockLookups] = await Promise.all([
      api('products'),
      api('products', { params: { lookups: 1 } }),
    ]);

    const columns = [
      { label: 'SKU', key: 'sku' },
      { label: 'Product', key: 'name' },
      { label: 'Category', render: (p) => esc(p.category_name || '-') },
      ...(isAdmin ? [{ label: 'Cost', num: true, render: (p) => money(p.cost_price) }] : []),
      { label: 'Price', num: true, render: (p) => money(p.selling_price) },
      {
        label: 'Stock',
        num: true,
        render: (p) => badge(p.stock_qty, p.stock_qty == 0 ? 'bad' : p.stock_qty <= p.reorder_level ? 'warn' : 'ok'),
      },
      {
        label: '',
        render: (p) => `
          <div class="actions">
            <button class="btn btn-sm" data-act="count" data-id="${p.id}">Count</button>
            <button class="btn btn-sm" data-act="history" data-id="${p.id}">History</button>
            <button class="btn btn-sm" data-act="restock" data-id="${p.id}">Restock</button>
            ${isAdmin ? `<button class="btn btn-sm" data-act="edit" data-id="${p.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-act="remove" data-id="${p.id}">Remove</button>` : ''}
          </div>`,
      },
    ];

    const drawTable = () => {
      const term = stockSearch.toLowerCase();
      const matches = stockItems.filter(
        (p) =>
          (p.name + p.sku).toLowerCase().includes(term) &&
          (stockFilter !== 'low' || p.stock_qty <= p.reorder_level)
      );
      $('#stockTable', el).innerHTML = tableHtml(columns, matches);
    };

    el.innerHTML = `
      <h1>Inventory</h1>
      <div class="card">
        <div class="toolbar">
          <label>Search <input id="stockSearch" type="search" value="${esc(stockSearch)}" placeholder="Name or SKU"></label>
          <label>Show
            <select id="stockFilter">
              <option value="">All products</option>
              <option value="low" ${stockFilter === 'low' ? 'selected' : ''}>Low stock only</option>
            </select>
          </label>
          ${isAdmin ? '<button class="btn btn-primary" data-act="add">Add product</button>' : ''}
        </div>
        <div id="stockTable"></div>
      </div>`;

    drawTable();

    el.oninput = (event) => {
      if (event.target.id === 'stockSearch') {
        stockSearch = event.target.value;
        drawTable();
      }
    };

    el.onchange = (event) => {
      if (event.target.id === 'stockFilter') {
        stockFilter = event.target.value;
        drawTable();
      }
    };

    el.onclick = async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const product = stockItems.find((p) => p.id == button.dataset.id);

      try {
        switch (button.dataset.act) {
          case 'add': return productDialog();
          case 'edit': return productDialog(product);
          case 'count': return countDialog(product);
          case 'history': return await historyDialog(product);
          case 'restock': return requestRestock(product.id, product.name);
          case 'remove': return await removeProduct(product);
        }
      } catch (error) {
        toast(error.message, true);
      }
    };
  },
});
