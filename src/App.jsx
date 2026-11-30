import { useCallback, useEffect, useState } from 'react';
import { categories, dashboard, errorText, products, stock, suppliers } from './api';
import MonthlyReports from './MonthlyReports.jsx';

const blankProduct = {
  name: '',
  sku: '',
  description: '',
  price: '',
  quantity: 0,
  minStockLevel: 5,
  categoryId: '',
  supplierId: '',
};

const navItems = [
  ['dashboard', 'grid-1x2', 'Overview'],
  ['products', 'box-seam', 'Products'],
  ['categories', 'tags', 'Categories'],
  ['suppliers', 'truck', 'Suppliers'],
  ['stock', 'arrow-left-right', 'Stock movement'],
  ['reports', 'calendar2-week', 'Monthly Reports'],
];

const money = value =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value || 0));

const formatDate = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN');
};

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [productList, setProductList] = useState([]);
  const [categoryList, setCategoryList] = useState([]);
  const [supplierList, setSupplierList] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [summary, setSummary] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [today] = useState(() => new Date().toLocaleDateString('en-IN'));

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [productResponse, categoryResponse, supplierResponse, stockResponse, summaryResponse, lowResponse] =
        await Promise.all([
          products.all(),
          categories.all(),
          suppliers.all(),
          stock.history(),
          dashboard(),
          products.low(),
        ]);
      setProductList(productResponse.data);
      setCategoryList(categoryResponse.data);
      setSupplierList(supplierResponse.data);
      setTransactions(stockResponse.data);
      setSummary(summaryResponse.data);
      setLowStock(lowResponse.data);
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadWorkspace);
  }, [loadWorkspace]);

  const notify = useCallback(message => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3000);
  }, []);

  const reportError = useCallback(requestError => {
    setError(errorText(requestError));
  }, []);

  const currentPage = navItems.find(([id]) => id === page)?.[2];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span><Icon name="boxes" /></span>
          <b>stockwise<small>INVENTORY WORKSPACE</small></b>
        </div>
        <p className="side-label">WORKSPACE</p>
        {navItems.map(([id, icon, label]) => (
          <button
            key={id}
            className={`nav ${page === id ? 'active' : ''}`}
            onClick={() => {
              setPage(id);
              setError('');
            }}
          >
            <Icon name={icon} />
            {label}
            {id === 'products' && <em>{productList.length}</em>}
          </button>
        ))}
        <div className="side-foot">
          <span className="dot" /> Inventory Control<br />
          <small>Smart Inventory Management</small>
        </div>
      </aside>

      <main>
        <header>
          <span className="crumb">Workspace / {currentPage}</span>
          <button className="refresh" onClick={loadWorkspace} aria-label="Refresh data">
            <Icon name="arrow-clockwise" />
          </button>
        </header>
        <div className="content">
          <div className="heading">
            <div>
              <small>INVENTORY CONTROL CENTER</small>
              <h1>{page === 'dashboard' ? 'Good day, Admin' : currentPage}</h1>
              <p>Manage and monitor your inventory operations.</p>
            </div>
            <span className="date"><Icon name="calendar3" /> {today}</span>
          </div>
          {notice && <div className="alert alert-success py-2" role="status">{notice}</div>}
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          {loading && (
            <div className="progress mb-3" style={{ height: 3 }} aria-label="Loading inventory data">
              <div className="progress-bar progress-bar-striped progress-bar-animated w-50" />
            </div>
          )}

          {page === 'dashboard' && (
            <Dashboard summary={summary} lowStock={lowStock} transactions={transactions} products={productList} navigate={setPage} />
          )}
          {page === 'products' && (
            <Products
              products={productList}
              categories={categoryList}
              suppliers={supplierList}
              reload={loadWorkspace}
              notify={notify}
              reportError={reportError}
            />
          )}
          {page === 'categories' && (
            <SimpleList
              title="Category"
              items={categoryList}
              reload={loadWorkspace}
              notify={notify}
              reportError={reportError}
              create={categories.create}
              update={categories.update}
              remove={categories.remove}
              fields={[['name', 'Category name'], ['description', 'Description']]}
            />
          )}
          {page === 'suppliers' && (
            <SimpleList
              title="Supplier"
              items={supplierList}
              reload={loadWorkspace}
              notify={notify}
              reportError={reportError}
              create={suppliers.create}
              update={suppliers.update}
              remove={suppliers.remove}
              fields={[
                ['name', 'Supplier name'],
                ['email', 'Email'],
                ['phone', 'Phone'],
                ['address', 'Address'],
              ]}
            />
          )}
          {page === 'stock' && (
            <Stock
              products={productList}
              transactions={transactions}
              reload={loadWorkspace}
              notify={notify}
              reportError={reportError}
            />
          )}
          {page === 'reports' && (
            <MonthlyReports
              products={productList}
              lowStock={lowStock}
              transactions={transactions}
              loading={loading}
              reportError={reportError}
            />
          )}
          <footer>Stockwise · Inventory operations made clearer.</footer>
        </div>
      </main>
    </div>
  );
}

function Icon({ name }) {
  return <i className={`bi bi-${name}`} aria-hidden="true" />;
}

function Dashboard({ summary, lowStock, transactions, products, navigate }) {
  const cards = [
    ['Total products', summary.totalProducts || 0, 'box-seam'],
    ['Stock units', summary.totalStockUnits || 0, 'layers'],
    ['Categories', summary.totalCategories || 0, 'tags'],
    ['Low stock items', summary.lowStockProducts || 0, 'exclamation-triangle'],
  ];

  return (
    <>
      <div className="stats">
        {cards.map(([label, value, icon]) => (
          <div className="stat" key={label}>
            <span><Icon name={icon} /></span>
            <small>{label}</small>
            <strong>{Number(value).toLocaleString('en-IN')}</strong>
          </div>
        ))}
      </div>
      <div className="columns">
        <section className="panel">
          <PanelTitle title="Low stock watchlist" sub="Products at or below minimum stock" />
          <Table
            heads={['PRODUCT', 'SKU', 'AVAILABLE', 'MINIMUM', 'STATUS']}
            rows={lowStock.slice(0, 7).map(product => [
              product.name,
              product.sku,
              product.quantity,
              product.minStockLevel,
              <StatusBadge key={`low-stock-${product.id}`} danger>Low stock</StatusBadge>,
            ])}
          />
          {!lowStock.length && <Empty>All products are sufficiently stocked.</Empty>}
        </section>
        <section className="panel">
          <PanelTitle title="Quick actions" sub="Common inventory tasks" />
          {[
            ['Add a product', 'plus-lg', 'products'],
            ['Update stock', 'arrow-down-up', 'stock'],
            ['Manage suppliers', 'truck', 'suppliers'],
          ].map(([label, icon, target]) => (
            <button className="quick" key={target} onClick={() => navigate(target)}>
              <Icon name={icon} />{label}<Icon name="chevron-right" />
            </button>
          ))}
        </section>
        <section className="panel">
          <PanelTitle title="Recent stock activity" sub="Latest inventory movements" />
          <Table
            heads={['PRODUCT', 'TYPE', 'QUANTITY', 'DATE']}
            rows={transactions.slice(0, 6).map(transaction => [
              transaction.product?.name || 'Product',
              <StatusBadge key={`transaction-type-${transaction.id}`} danger={transaction.type === 'STOCK_OUT'}>
                {transaction.type === 'STOCK_IN' ? 'Stock in' : 'Stock out'}
              </StatusBadge>,
              transaction.quantity,
              formatDate(transaction.createdAt),
            ])}
          />
          {!transactions.length && <Empty>No stock movements yet.</Empty>}
        </section>
        <section className="panel">
          <PanelTitle title="Inventory snapshot" sub="Catalogue overview" />
          <p className="snapshot">Active products <b>{products.length}</b></p>
          <p className="snapshot">Healthy stock <b>{Math.max(products.length - lowStock.length, 0)}</b></p>
          <p className="snapshot">Needs attention <b className="text-danger">{lowStock.length}</b></p>
        </section>
      </div>
    </>
  );
}

function PanelTitle({ title, sub }) {
  return (
    <div className="panel-title">
      <div><h3>{title}</h3><small>{sub}</small></div>
    </div>
  );
}

function StatusBadge({ children, danger = false }) {
  return <span className={`badge-status ${danger ? 'danger' : 'good'}`}>{children}</span>;
}

function Empty({ children }) {
  return <div className="empty"><Icon name="inbox" /><p>{children}</p></div>;
}

function Table({ heads, rows }) {
  return (
    <div className="table-responsive">
      <table className="table align-middle">
        <thead><tr>{heads.map(heading => <th key={heading}>{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>{row.map((value, cellIndex) => <td key={cellIndex}>{value}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Products({ products: productList, categories: categoryList, suppliers: supplierList, reload, notify, reportError }) {
  const [query, setQuery] = useState('');
  const [serverResults, setServerResults] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(blankProduct);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const search = query.trim();
    if (!search) return undefined;

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await products.all(search);
        if (active) setServerResults({ query: search, products: response.data });
      } catch (requestError) {
        if (active) reportError(requestError);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, reportError]);

  const localResults = productList.filter(product =>
    `${product.name} ${product.sku}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const visibleProducts = serverResults?.query === query.trim() ? serverResults.products : localResults;

  const openForm = product => {
    setEditingProduct(product || null);
    setForm(product
      ? {
          name: product.name || '',
          sku: product.sku || '',
          description: product.description || '',
          price: product.price ?? '',
          quantity: product.quantity ?? 0,
          minStockLevel: product.minStockLevel ?? 0,
          categoryId: product.category?.id ?? product.categoryId ?? '',
          supplierId: product.supplier?.id ?? product.supplierId ?? '',
        }
      : { ...blankProduct });
    setShowModal(true);
  };

  const saveProduct = async event => {
    event.preventDefault();
    setSaving(true);
    const payload = {
      ...form,
      price: Number(form.price),
      quantity: Number(form.quantity),
      minStockLevel: Number(form.minStockLevel),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      supplierId: form.supplierId ? Number(form.supplierId) : null,
    };
    try {
      if (editingProduct) {
        await products.update(editingProduct.id, payload);
      } else {
        await products.create(payload);
      }
      setShowModal(false);
      setServerResults(null);
      setQuery('');
      notify(editingProduct ? 'Product updated.' : 'Product added.');
      await reload();
    } catch (requestError) {
      reportError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async product => {
    if (!window.confirm(`Delete ${product.name}?`)) return;
    try {
      await products.remove(product.id);
      notify('Product deleted.');
      await reload();
    } catch (requestError) {
      reportError(requestError);
    }
  };

  return (
    <>
      <div className="toolbar">
        <input
          className="form-control search"
          placeholder="Search product or SKU..."
          aria-label="Search products"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
        <button className="btn btn-primary" onClick={() => openForm()}>
          <Icon name="plus-lg" /> Add product
        </button>
      </div>
      <section className="panel">
        <PanelTitle title="Product catalogue" sub={`${visibleProducts.length} products listed`} />
        <Table
          heads={['PRODUCT', 'SKU', 'CATEGORY', 'PRICE', 'STOCK', 'STATUS', 'ACTIONS']}
          rows={visibleProducts.map(product => [
            <b key={`product-name-${product.id}`}>{product.name}</b>,
            product.sku,
            product.category?.name || '—',
            money(product.price),
            product.quantity,
            <StatusBadge key={`product-status-${product.id}`} danger={product.quantity <= product.minStockLevel}>
              {product.quantity <= product.minStockLevel ? 'Low stock' : 'In stock'}
            </StatusBadge>,
            <span className="actions" key={`product-actions-${product.id}`}>
              <button onClick={() => openForm(product)} title="Edit product" aria-label={`Edit ${product.name}`}>
                <Icon name="pencil" />
              </button>
              <button onClick={() => deleteProduct(product)} title="Delete product" aria-label={`Delete ${product.name}`}>
                <Icon name="trash3" />
              </button>
            </span>,
          ])}
        />
        {!visibleProducts.length && <Empty>No products found. Add your first product.</Empty>}
      </section>

      {showModal && (
        <Modal title={editingProduct ? 'Edit product' : 'Add product'} close={() => setShowModal(false)}>
          <form onSubmit={saveProduct}>
            <div className="form-grid">
              {[
                ['name', 'Product name', 'text'],
                ['sku', 'SKU', 'text'],
                ['price', 'Price (INR)', 'number'],
                ['quantity', 'Quantity', 'number'],
                ['minStockLevel', 'Minimum stock level', 'number'],
              ].map(([key, label, type]) => (
                <Field key={key} label={label}>
                  <input
                    className="form-control"
                    type={type}
                    min={type === 'number' ? 0 : undefined}
                    step={key === 'price' ? '0.01' : undefined}
                    required
                    value={form[key]}
                    onChange={event => setForm({ ...form, [key]: event.target.value })}
                  />
                </Field>
              ))}
              <Field label="Category">
                <select
                  className="form-select"
                  value={form.categoryId}
                  onChange={event => setForm({ ...form, categoryId: event.target.value })}
                >
                  <option value="">None</option>
                  {categoryList.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </Field>
              <Field label="Supplier">
                <select
                  className="form-select"
                  value={form.supplierId}
                  onChange={event => setForm({ ...form, supplierId: event.target.value })}
                >
                  <option value="">None</option>
                  {supplierList.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </select>
              </Field>
              <Field label="Description">
                <textarea
                  className="form-control"
                  value={form.description}
                  onChange={event => setForm({ ...form, description: event.target.value })}
                />
              </Field>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save product'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function Modal({ title, close, children }) {
  useEffect(() => {
    const closeOnEscape = event => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [close]);

  return (
    <div className="overlay" onMouseDown={event => event.target === event.currentTarget && close()}>
      <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-head">
          <h3 id="modal-title">{title}</h3>
          <button type="button" onClick={close} aria-label="Close dialog"><Icon name="x-lg" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function SimpleList({ title, items, reload, notify, reportError, create, update, remove, fields }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key]) => [key, ''])));
  const [editingItem, setEditingItem] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const openForm = item => {
    setEditingItem(item || null);
    setForm(item
      ? Object.fromEntries(fields.map(([key]) => [key, item[key] ?? '']))
      : Object.fromEntries(fields.map(([key]) => [key, ''])));
    setShowModal(true);
  };

  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editingItem) {
        await update(editingItem.id, form);
      } else {
        await create(form);
      }
      setShowModal(false);
      notify(`${title} ${editingItem ? 'updated' : 'added'}.`);
      await reload();
    } catch (requestError) {
      reportError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async item => {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try {
      await remove(item.id);
      notify(`${title} deleted.`);
      await reload();
    } catch (requestError) {
      reportError(requestError);
    }
  };

  return (
    <div className="columns two">
      <section className="panel">
        <PanelTitle title={`Add ${title.toLowerCase()}`} sub="Enter the details below" />
        <button className="btn btn-primary" onClick={() => openForm()}>
          <Icon name="plus-lg" /> Add {title.toLowerCase()}
        </button>
      </section>
      <section className="panel">
        <PanelTitle title={`${title} directory`} sub={`${items.length} records`} />
        {items.map(item => (
          <div className="list-row" key={item.id}>
            <div className="list-icon"><Icon name={title === 'Supplier' ? 'truck' : 'tag'} /></div>
            <div>
              <b>{item.name}</b>
              <small>{item.email || item.description || item.phone || item.address || ' '}</small>
            </div>
            <div className="actions">
              <button onClick={() => openForm(item)} title={`Edit ${title.toLowerCase()}`} aria-label={`Edit ${item.name}`}>
                <Icon name="pencil" />
              </button>
              <button onClick={() => deleteItem(item)} title={`Delete ${title.toLowerCase()}`} aria-label={`Delete ${item.name}`}>
                <Icon name="trash3" />
              </button>
            </div>
          </div>
        ))}
        {!items.length && <Empty>No {title.toLowerCase()} records yet.</Empty>}
      </section>

      {showModal && (
        <Modal title={`${editingItem ? 'Edit' : 'Add'} ${title.toLowerCase()}`} close={() => setShowModal(false)}>
          <form className="stack" onSubmit={submit}>
            {fields.map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  className="form-control"
                  required={key === 'name'}
                  type={key === 'email' ? 'email' : 'text'}
                  value={form[key]}
                  onChange={event => setForm({ ...form, [key]: event.target.value })}
                />
              </Field>
            ))}
            <div className="modal-actions">
              <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : `${editingItem ? 'Save' : 'Add'} ${title.toLowerCase()}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Stock({ products: productList, transactions, reload, notify, reportError }) {
  const [type, setType] = useState('in');
  const [form, setForm] = useState({ productId: '', quantity: 1, note: '' });
  const [saving, setSaving] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    const payload = {
      ...form,
      productId: Number(form.productId),
      quantity: Number(form.quantity),
    };
    try {
      if (type === 'in') {
        await stock.in(payload);
      } else {
        await stock.out(payload);
      }
      setForm({ productId: '', quantity: 1, note: '' });
      notify(`Stock ${type} recorded.`);
      await reload();
    } catch (requestError) {
      reportError(requestError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="columns two">
        <section className="panel">
          <PanelTitle title="Record stock movement" sub="Adjust available quantity" />
          <div className="switch">
            <button type="button" className={type === 'in' ? 'chosen' : ''} onClick={() => setType('in')}>Stock in</button>
            <button type="button" className={type === 'out' ? 'chosen out' : ''} onClick={() => setType('out')}>Stock out</button>
          </div>
          <form className="stack" onSubmit={submit}>
            <Field label="Product">
              <select
                className="form-select"
                required
                value={form.productId}
                onChange={event => setForm({ ...form, productId: event.target.value })}
              >
                <option value="">Select product</option>
                {productList.map(product => (
                  <option key={product.id} value={product.id}>{product.name} ({product.quantity} available)</option>
                ))}
              </select>
            </Field>
            <Field label="Quantity">
              <input
                className="form-control"
                type="number"
                min="1"
                required
                value={form.quantity}
                onChange={event => setForm({ ...form, quantity: event.target.value })}
              />
            </Field>
            <Field label="Note">
              <textarea
                className="form-control"
                value={form.note}
                onChange={event => setForm({ ...form, note: event.target.value })}
              />
            </Field>
            <button className="btn btn-primary" disabled={saving || !productList.length}>
              {saving ? 'Saving...' : `Confirm stock ${type}`}
            </button>
          </form>
          <small className="hint">Stock out cannot reduce quantity below zero.</small>
        </section>
        <section className="panel">
          <PanelTitle title="Current stock levels" sub="Live product quantities" />
          {productList.map(product => (
            <div className="level" key={product.id}>
              <span>{product.name}<small>{product.sku}</small></span>
              <b>{product.quantity}</b>
              <em className={product.quantity <= product.minStockLevel ? 'low' : ''}>
                {product.quantity <= product.minStockLevel ? 'LOW' : 'OK'}
              </em>
            </div>
          ))}
          {!productList.length && <Empty>No products to show.</Empty>}
        </section>
      </div>
      <section className="panel mt-4">
        <PanelTitle title="Movement history" sub={`${transactions.length} recorded transactions`} />
        <Table
          heads={['PRODUCT', 'TYPE', 'QUANTITY', 'NOTE', 'DATE']}
          rows={transactions.map(transaction => [
            transaction.product?.name || 'Product',
            <StatusBadge key={`stock-history-type-${transaction.id}`} danger={transaction.type === 'STOCK_OUT'}>
              {transaction.type === 'STOCK_IN' ? 'Stock in' : 'Stock out'}
            </StatusBadge>,
            transaction.quantity,
            transaction.note || '—',
            formatDate(transaction.createdAt),
          ])}
        />
        {!transactions.length && <Empty>No stock movement history.</Empty>}
      </section>
    </>
  );
}
