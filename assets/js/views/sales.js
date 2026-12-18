let cart = [];
let productSearch = '';
let salesFrom = today();
let salesTo = today();

registerView('sales', {
  title: 'Sales',

  async render(el) {
    const [products, sales] = await Promise.all([
      api('products'),
      api('sales', { params: { from: salesFrom, to: salesTo } }),
    ]);

    const productColumns = [
      { label: 'Product', render: (p) => `${esc(p.name)}<br><small class="muted">${esc(p.sku)}</small>` },
      { label: 'Price', num: true, render: (p) => money(p.selling_price) },
      { label: 'Stock', num: true, render: (p) => badge(p.stock_qty, p.stock_qty > p.reorder_level ? 'ok' : 'warn') },
      {
        label: '',
        num: true,
        render: (p) => `<button class="btn btn-sm" data-add="${p.id}" ${p.stock_qty < 1 ? 'disabled' : ''}>Add</button>`,
      },
    ];

    const historyColumns = [
      { label: '#', key: 'id' },
      { label: 'Date', render: (s) => dateTime(s.created_at) },
      { label: 'Cashier', key: 'cashier' },
      { label: 'Items', num: true, render: (s) => s.item_count || 0 },
      { label: 'Total', num: true, render: (s) => money(s.total) },
      { label: '', num: true, render: (s) => `<button class="btn btn-sm" data-sale="${s.id}">View</button>` },
    ];

    const drawProducts = () => {
      const term = productSearch.toLowerCase();
      const matches = products.filter((p) => (p.name + p.sku).toLowerCase().includes(term));
      $('#productList', el).innerHTML = tableHtml(productColumns, matches);
    };

    const drawCart = () => {
      const total = cart.reduce((sum, line) => sum + line.price * line.qty, 0);
      const lines = cart
        .map(
          (line) => `
          <div class="cart-line">
            <span class="name">${esc(line.name)}<br><small class="muted">${money(line.price)}</small></span>
            <input type="number" min="1" max="${line.stock}" value="${line.qty}" data-qty="${line.id}">
            <button class="btn btn-sm" data-remove="${line.id}" aria-label="Remove">&times;</button>
          </div>`
        )
        .join('');

      $('#cart', el).innerHTML = `
        ${lines || '<p class="muted">The cart is empty.</p>'}
        <div class="cart-total"><span>Total</span><span>${money(total)}</span></div>
        <button class="btn btn-primary" data-checkout ${cart.length ? '' : 'disabled'}>Complete sale</button>`;
    };

    const addToCart = (id) => {
      const product = products.find((p) => p.id == id);
      const line = cart.find((l) => l.id == id);

      if (!line) {
        cart.push({ id: product.id, name: product.name, price: Number(product.selling_price), qty: 1, stock: product.stock_qty });
      } else if (line.qty < line.stock) {
        line.qty++;
      }
      drawCart();
    };

    const checkout = async (button) => {
      button.disabled = true;
      try {
        const items = cart.map((line) => ({ product_id: line.id, qty: line.qty }));
        const result = await api('sales', { method: 'POST', body: { items } });
        cart = [];
        toast(`Sale recorded: ${money(result.total)}`);
        refresh();
      } catch (error) {
        button.disabled = false;
        toast(error.message, true);
      }
    };

    const showSale = async (id) => {
      const { sale, items } = await api('sales', { params: { id } });
      const columns = [
        { label: 'Product', key: 'name' },
        { label: 'Qty', key: 'qty', num: true },
        { label: 'Price', num: true, render: (i) => money(i.unit_price) },
        { label: 'Subtotal', num: true, render: (i) => money(i.subtotal) },
      ];
      openDialog(
        `Sale #${sale.id}`,
        `<p class="muted">${dateTime(sale.created_at)} &middot; ${esc(sale.cashier)}</p>
         ${tableHtml(columns, items)}
         <p class="cart-total"><span>Total</span><span>${money(sale.total)}</span></p>`,
        async () => {},
        'Done'
      );
    };

    el.innerHTML = `
      <h1>Sales</h1>
      <div class="pos">
        <div class="card">
          <label>Search product
            <input id="productSearch" type="search" value="${esc(productSearch)}" placeholder="Name or SKU">
          </label>
          <div id="productList"></div>
        </div>
        <div class="card">
          <h2>Cart</h2>
          <div id="cart"></div>
        </div>
      </div>
      <div class="card">
        <h2>Sales history</h2>
        <div class="toolbar">
          <label>From <input id="from" type="date" value="${salesFrom}"></label>
          <label>To <input id="to" type="date" value="${salesTo}"></label>
          <button class="btn" data-filter>Show</button>
        </div>
        ${tableHtml(historyColumns, sales)}
      </div>`;

    drawProducts();
    drawCart();

    el.oninput = (event) => {
      if (event.target.id === 'productSearch') {
        productSearch = event.target.value;
        drawProducts();
      }
    };

    el.onchange = (event) => {
      const input = event.target.closest('[data-qty]');
      if (!input) return;
      const line = cart.find((l) => l.id == input.dataset.qty);
      line.qty = Math.min(Math.max(1, parseInt(input.value) || 1), line.stock);
      drawCart();
    };

    el.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { add, remove, sale } = button.dataset;

      if (add) addToCart(add);
      if (remove) {
        cart = cart.filter((l) => l.id != remove);
        drawCart();
      }
      if ('checkout' in button.dataset) checkout(button);
      if (sale) showSale(sale);
      if ('filter' in button.dataset) {
        salesFrom = $('#from', el).value || today();
        salesTo = $('#to', el).value || salesFrom;
        refresh();
      }
    };
  },
});
