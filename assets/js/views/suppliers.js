let supplierList = [];

function supplierDialog(supplier = {}) {
  const isNew = !supplier.id;
  openDialog(
    isNew ? 'Add supplier' : 'Edit supplier',
    `<label>Name <input name="name" value="${esc(supplier.name)}" required></label>
     <label>Contact <input name="contact" value="${esc(supplier.contact)}" placeholder="Phone, email or address"></label>`,
    async (data) => {
      await api('suppliers', { method: isNew ? 'POST' : 'PUT', body: { ...data, id: supplier.id } });
      toast(isNew ? 'Supplier added.' : 'Supplier updated.');
    }
  );
}

async function removeSupplier(supplier) {
  if (!confirm(`Delete ${supplier.name}? Its products will have no supplier.`)) return;
  await api('suppliers', { method: 'DELETE', params: { id: supplier.id } });
  toast('Supplier deleted.');
  refresh();
}

registerView('suppliers', {
  title: 'Suppliers',
  admin: true,

  async render(el) {
    supplierList = await api('suppliers');

    const columns = [
      { label: 'Name', key: 'name' },
      { label: 'Contact', render: (s) => esc(s.contact || '-') },
      {
        label: '',
        render: (s) => `
          <div class="actions">
            <button class="btn btn-sm" data-act="edit" data-id="${s.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-act="remove" data-id="${s.id}">Delete</button>
          </div>`,
      },
    ];

    el.innerHTML = `
      <h1>Suppliers</h1>
      <div class="card">
        <div class="toolbar">
          <button class="btn btn-primary" data-act="add">Add supplier</button>
        </div>
        ${tableHtml(columns, supplierList)}
      </div>`;

    el.onclick = async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const supplier = supplierList.find((s) => s.id == button.dataset.id);

      try {
        switch (button.dataset.act) {
          case 'add': return supplierDialog();
          case 'edit': return supplierDialog(supplier);
          case 'remove': return await removeSupplier(supplier);
        }
      } catch (error) {
        toast(error.message, true);
      }
    };
  },
});
