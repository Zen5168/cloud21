let purchaseStatus = '';

async function createPurchaseRequest(productId, qty) {
  await api('purchases', { method: 'POST', body: { product_id: Number(productId), qty: Number(qty) } });
  toast('Purchase request created.');
}

function requestRestock(productId, productName) {
  openDialog(
    'Request restock',
    `<p class="muted">${esc(productName)}</p>
     <label>Quantity <input name="qty" type="number" min="1" required></label>`,
    (data) => createPurchaseRequest(productId, data.qty),
    'Create request'
  );
}

async function newRequestDialog() {
  const products = await api('products');
  const options = products.map((p) => `<option value="${p.id}">${esc(p.name)} (${p.stock_qty} in stock)</option>`).join('');
  openDialog(
    'New purchase request',
    `<label>Product <select name="product_id" required>${options}</select></label>
     <label>Quantity <input name="qty" type="number" min="1" required></label>`,
    (data) => createPurchaseRequest(data.product_id, data.qty),
    'Create request'
  );
}

async function updatePurchase(request, status) {
  const message = status === 'received'
    ? `Mark as received? Stock will increase by ${request.qty}.`
    : 'Cancel this request?';
  if (!confirm(message)) return;

  await api('purchases', { method: 'PATCH', body: { id: request.id, status } });
  toast(status === 'received' ? 'Stock updated.' : 'Request cancelled.');
  refresh();
}

registerView('purchases', {
  title: 'Purchases',

  async render(el) {
    const isAdmin = user.role === 'admin';
    const requests = await api('purchases', { params: purchaseStatus ? { status: purchaseStatus } : undefined });
    const statusKinds = { pending: 'warn', received: 'ok', cancelled: 'bad' };

    const columns = [
      { label: '#', key: 'id' },
      { label: 'Date', render: (r) => dateTime(r.created_at) },
      { label: 'Product', render: (r) => `${esc(r.product_name)}<br><small class="muted">${esc(r.sku)}</small>` },
      { label: 'Qty', key: 'qty', num: true },
      { label: 'Requested by', key: 'requested_by' },
      { label: 'Status', render: (r) => badge(r.status, statusKinds[r.status]) },
      {
        label: '',
        render: (r) =>
          r.status !== 'pending'
            ? ''
            : `<div class="actions">
                <button class="btn btn-sm btn-primary" data-act="received" data-id="${r.id}">Receive</button>
                ${isAdmin ? `<button class="btn btn-sm" data-act="cancelled" data-id="${r.id}">Cancel</button>` : ''}
              </div>`,
      },
    ];

    el.innerHTML = `
      <h1>Purchases</h1>
      <div class="card">
        <div class="toolbar">
          <label>Show
            <select id="purchaseStatus">
              ${['', 'pending', 'received', 'cancelled']
                .map((s) => `<option value="${s}" ${s === purchaseStatus ? 'selected' : ''}>${s ? s[0].toUpperCase() + s.slice(1) : 'All requests'}</option>`)
                .join('')}
            </select>
          </label>
          <button class="btn btn-primary" data-act="new">New request</button>
        </div>
        ${tableHtml(columns, requests)}
      </div>`;

    el.onchange = (event) => {
      if (event.target.id === 'purchaseStatus') {
        purchaseStatus = event.target.value;
        refresh();
      }
    };

    el.onclick = async (event) => {
      const button = event.target.closest('button');
      if (!button) return;

      try {
        if (button.dataset.act === 'new') return await newRequestDialog();
        const request = requests.find((r) => r.id == button.dataset.id);
        await updatePurchase(request, button.dataset.act);
      } catch (error) {
        toast(error.message, true);
      }
    };
  },
});
