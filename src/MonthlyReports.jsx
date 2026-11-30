import { useMemo, useState } from 'react';
import './MonthlyReports.css';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import * as XLSX from 'xlsx';

const monthToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const quantityOf = value => {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? quantity : 0;
};

const dateKeyOf = transaction => {
  const value = transaction?.createdAt;
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  return '';
};

const transactionType = transaction => String(transaction?.type || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
const isStockIn = transaction => ['STOCK_IN', 'IN'].includes(transactionType(transaction));
const isStockOut = transaction => ['STOCK_OUT', 'OUT'].includes(transactionType(transaction));
const productIdOf = transaction => transaction?.product?.id ?? transaction?.productId;
const productNameOf = transaction => transaction?.product?.name || transaction?.productName || 'Unknown product';

const formatCurrency = value =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);

const formatDay = value => {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}-${month}-${year}` : '—';
};

const getMonthTitle = month => {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  return Number.isNaN(date.getTime())
    ? month
    : new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
};

const downloadName = (extension, month) => `smart-inventory-${month}.${extension}`;

function makeDailyRows(month, monthlyTransactions) {
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    const date = `${month}-${day}`;
    const dayTransactions = monthlyTransactions.filter(transaction => dateKeyOf(transaction) === date);
    return {
      day,
      stockIn: dayTransactions.filter(isStockIn).reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0),
      stockOut: dayTransactions.filter(isStockOut).reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0),
      transactions: dayTransactions.length,
    };
  });
}

function makeProductRows(products, transactions, month) {
  const monthStart = `${month}-01`;
  const monthlyTransactions = transactions.filter(transaction => dateKeyOf(transaction).startsWith(`${month}-`));
  const transactionsSinceStart = transactions.filter(transaction => dateKeyOf(transaction) >= monthStart);

  return products.map(product => {
    const id = product.id;
    const currentStock = quantityOf(product.quantity);
    const signedMovementSinceStart = transactionsSinceStart
      .filter(transaction => String(productIdOf(transaction)) === String(id))
      .reduce((sum, transaction) => {
        const quantity = quantityOf(transaction.quantity);
        if (isStockIn(transaction)) return sum + quantity;
        if (isStockOut(transaction)) return sum - quantity;
        return sum;
      }, 0);
    const openingStock = currentStock - signedMovementSinceStart;
    const productTransactions = monthlyTransactions.filter(
      transaction => String(productIdOf(transaction)) === String(id),
    );
    const stockIn = productTransactions
      .filter(isStockIn)
      .reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0);
    const stockOut = productTransactions
      .filter(isStockOut)
      .reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0);

    return {
      id,
      name: product.name || 'Unnamed product',
      openingStock,
      stockIn,
      stockOut,
      closingStock: openingStock + stockIn - stockOut,
      currentStock,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function SummaryCard({ icon, label, value, detail, tone = 'blue' }) {
  return (
    <article className={`report-metric ${tone}`}>
      <span className="report-metric-icon"><i className={`bi bi-${icon}`} aria-hidden="true" /></span>
      <span className="report-metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function ChartPanel({ title, subtitle, children }) {
  return (
    <section className="panel report-panel">
      <div className="panel-title">
        <div><h3>{title}</h3><small>{subtitle}</small></div>
      </div>
      {children}
    </section>
  );
}

function EmptyChart({ children }) {
  return <div className="report-empty">{children}</div>;
}

export default function MonthlyReports({ products, lowStock, transactions, loading, reportError }) {
  const [month, setMonth] = useState(monthToday);
  const [typeFilter, setTypeFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');

  const productRows = useMemo(
    () => makeProductRows(products, transactions, month),
    [products, transactions, month],
  );

  const monthlyTransactions = useMemo(
    () => transactions
      .filter(transaction => dateKeyOf(transaction).startsWith(`${month}-`))
      .sort((a, b) => {
        const dateComparison = dateKeyOf(a).localeCompare(dateKeyOf(b));
        if (dateComparison !== 0) return dateComparison;
        return quantityOf(a.id) - quantityOf(b.id);
      }),
    [transactions, month],
  );

  const totals = useMemo(() => {
    const stockIn = monthlyTransactions
      .filter(isStockIn)
      .reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0);
    const stockOut = monthlyTransactions
      .filter(isStockOut)
      .reduce((sum, transaction) => sum + quantityOf(transaction.quantity), 0);
    const inventoryValue = products.reduce(
      (sum, product) => sum + quantityOf(product.price) * quantityOf(product.quantity),
      0,
    );

    return { stockIn, stockOut, transactionCount: monthlyTransactions.length, inventoryValue };
  }, [monthlyTransactions, products]);

  const filteredTransactions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return monthlyTransactions
      .filter(transaction => {
        if (typeFilter === 'in' && !isStockIn(transaction)) return false;
        if (typeFilter === 'out' && !isStockOut(transaction)) return false;
        if (productFilter !== 'all' && String(productIdOf(transaction)) !== productFilter) return false;

        const dateKey = dateKeyOf(transaction);
        if (startDate && dateKey < startDate) return false;
        if (endDate && dateKey > endDate) return false;
        if (!normalizedSearch) return true;

        return [
          productNameOf(transaction),
          transaction.note,
          transaction.type,
          dateKey,
        ].some(value => String(value || '').toLowerCase().includes(normalizedSearch));
      })
      .sort((a, b) => {
        const comparison = dateKeyOf(a).localeCompare(dateKeyOf(b));
        return sortOrder === 'newest' ? -comparison : comparison;
      });
  }, [monthlyTransactions, typeFilter, productFilter, startDate, endDate, search, sortOrder]);

  const dailyRows = useMemo(
    () => makeDailyRows(month, monthlyTransactions),
    [month, monthlyTransactions],
  );

  const movementRows = useMemo(
    () => productRows
      .map(product => ({ ...product, movement: product.stockIn + product.stockOut }))
      .filter(product => product.movement > 0)
      .sort((a, b) => b.movement - a.movement || a.name.localeCompare(b.name))
      .slice(0, 10),
    [productRows],
  );

  const exportRows = useMemo(
    () => monthlyTransactions.map(transaction => ({
      Date: formatDay(dateKeyOf(transaction)),
      'Product Name': productNameOf(transaction),
      'Transaction Type': transactionType(transaction).replace('_', ' '),
      Quantity: quantityOf(transaction.quantity),
      Note: transaction.note || '',
    })),
    [monthlyTransactions],
  );

  const exportProductRows = useMemo(
    () => productRows.map(({ name, openingStock, stockIn, stockOut, closingStock, currentStock }) => ({
      'Product Name': name,
      'Opening Stock': openingStock,
      'Total Stock IN': stockIn,
      'Total Stock OUT': stockOut,
      'Closing Stock': closingStock,
      'Current Stock': currentStock,
    })),
    [productRows],
  );

  const summaryRows = [
    { Metric: 'Total Stock IN quantity', Value: totals.stockIn },
    { Metric: 'Total Stock OUT quantity', Value: totals.stockOut },
    { Metric: 'Total Transactions', Value: totals.transactionCount },
    { Metric: 'Total Products (current)', Value: products.length },
    { Metric: 'Low Stock Products (current)', Value: lowStock.length },
    { Metric: 'Inventory Value (current)', Value: totals.inventoryValue },
  ];

  const exportExcel = () => {
    try {
      const workbook = XLSX.utils.book_new();
      const summarySheet = XLSX.utils.json_to_sheet([
        { Metric: 'Company / Application', Value: 'Smart Inventory Management System' },
        { Metric: 'Selected Month', Value: getMonthTitle(month) },
        { Metric: 'Generated', Value: new Date().toLocaleString('en-IN') },
        ...summaryRows,
      ]);
      const productSheet = XLSX.utils.json_to_sheet(exportProductRows);
      const transactionSheet = XLSX.utils.json_to_sheet(exportRows);
      summarySheet['!cols'] = [{ wch: 36 }, { wch: 28 }];
      productSheet['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
      transactionSheet['!cols'] = [{ wch: 16 }, { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 32 }];
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');
      XLSX.utils.book_append_sheet(workbook, productSheet, 'Products');
      XLSX.utils.book_append_sheet(workbook, transactionSheet, 'Transactions');
      XLSX.writeFile(workbook, downloadName('xlsx', month));
    } catch (error) {
      reportError(error);
    }
  };

  const exportPdf = async () => {
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const document = new jsPDF({ orientation: 'landscape' });
      document.setFontSize(18);
      document.text('Smart Inventory Management System', 14, 17);
      document.setFontSize(12);
      document.text(`Monthly Inventory Report — ${getMonthTitle(month)}`, 14, 25);
      document.setFontSize(9);
      document.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 31);

      autoTable(document, {
        startY: 37,
        head: [['Summary', 'Value']],
        body: summaryRows.map(row => [
          row.Metric,
          row.Metric.includes('Value') ? formatCurrency(row.Value) : String(row.Value),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [34, 57, 91] },
      });
      autoTable(document, {
        startY: document.lastAutoTable.finalY + 8,
        head: [['Product', 'Opening', 'Stock IN', 'Stock OUT', 'Closing', 'Current']],
        body: exportProductRows.map(row => [
          row['Product Name'],
          row['Opening Stock'],
          row['Total Stock IN'],
          row['Total Stock OUT'],
          row['Closing Stock'],
          row['Current Stock'],
        ]),
        theme: 'grid',
        headStyles: { fillColor: [34, 57, 91] },
      });
      autoTable(document, {
        startY: document.lastAutoTable.finalY + 8,
        head: [['Date', 'Product', 'Transaction Type', 'Quantity', 'Note']],
        body: exportRows.map(row => [
          row.Date,
          row['Product Name'],
          row['Transaction Type'],
          row.Quantity,
          row.Note,
        ]),
        theme: 'grid',
        headStyles: { fillColor: [34, 57, 91] },
      });
      document.save(downloadName('pdf', month));
    } catch (error) {
      reportError(error);
    }
  };

  const resetFilters = () => {
    setTypeFilter('all');
    setProductFilter('all');
    setStartDate('');
    setEndDate('');
    setSearch('');
    setSortOrder('newest');
  };

  const productsById = new Map(products.map(product => [String(product.id), product.name]));

  return (
    <div className="monthly-report">
      <section className="report-intro panel">
        <div>
          <span className="report-eyebrow">PERIODIC PERFORMANCE</span>
          <h2>Monthly Inventory Report</h2>
          <p>Review stock movement, product balances, and transaction activity.</p>
        </div>
        <label className="report-month">
          <span>Report month</span>
          <input
            className="form-control"
            type="month"
            value={month}
            onChange={event => setMonth(event.target.value || monthToday())}
          />
        </label>
      </section>

      <div className="report-export-toolbar">
        <span><i className="bi bi-calendar3" aria-hidden="true" /> {getMonthTitle(month)}</span>
        <div>
          <button className="btn btn-outline-secondary" onClick={exportPdf} disabled={loading}>
            <i className="bi bi-file-earmark-pdf" aria-hidden="true" /> Download PDF Report
          </button>
          <button className="btn btn-outline-secondary" onClick={exportExcel} disabled={loading}>
            <i className="bi bi-file-earmark-spreadsheet" aria-hidden="true" /> Export Excel
          </button>
          <button className="btn btn-primary" onClick={() => window.print()} disabled={loading}>
            <i className="bi bi-printer" aria-hidden="true" /> Print Report
          </button>
        </div>
      </div>

      <section className="report-metrics" aria-label="Monthly report summary">
        <SummaryCard icon="box-arrow-in-down" label="Total Stock IN" value={totals.stockIn.toLocaleString('en-IN')} detail="Selected month" tone="green" />
        <SummaryCard icon="box-arrow-up-right" label="Total Stock OUT" value={totals.stockOut.toLocaleString('en-IN')} detail="Selected month" tone="orange" />
        <SummaryCard icon="activity" label="Total transactions" value={totals.transactionCount.toLocaleString('en-IN')} detail="Selected month" tone="purple" />
        <SummaryCard icon="boxes" label="Total products" value={products.length.toLocaleString('en-IN')} detail="Current catalogue" />
        <SummaryCard icon="exclamation-triangle" label="Low stock products" value={lowStock.length.toLocaleString('en-IN')} detail="Current stock status" tone="red" />
        <SummaryCard icon="currency-rupee" label="Inventory value" value={formatCurrency(totals.inventoryValue)} detail="Current stock valuation" tone="teal" />
      </section>

      {loading && (
        <div className="report-loading" role="status">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Updating report data...
        </div>
      )}
      {!loading && !transactions.length && (
        <div className="alert alert-info" role="status">
          No stock transaction history was returned by the backend. The report will populate when transactions are available.
        </div>
      )}

      <section className="report-charts">
        <ChartPanel title="Stock IN vs Stock OUT" subtitle="Daily quantities for the selected month">
          {monthlyTransactions.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={dailyRows} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="stockIn" name="Stock IN" fill="#24a47a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="stockOut" name="Stock OUT" fill="#ec8a5d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChart>No stock movement recorded for this month.</EmptyChart>}
        </ChartPanel>
        <ChartPanel title="Daily transaction activity" subtitle="Number of recorded movements per day">
          {monthlyTransactions.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={dailyRows} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="transactions" name="Transactions" stroke="#547de5" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyChart>No daily activity to chart.</EmptyChart>}
        </ChartPanel>
        <ChartPanel title="Product-wise stock movement" subtitle="Top products by total monthly units moved">
          {movementRows.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={movementRows} layout="vertical" margin={{ top: 4, right: 16, left: 18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip />
                <Legend />
                <Bar dataKey="stockIn" name="Stock IN" fill="#24a47a" radius={[0, 4, 4, 0]} />
                <Bar dataKey="stockOut" name="Stock OUT" fill="#ec8a5d" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChart>No product movements recorded for this month.</EmptyChart>}
        </ChartPanel>
      </section>

      <section className="panel report-panel">
        <div className="panel-title">
          <div>
            <h3>Stock transaction summary</h3>
            <small>{filteredTransactions.length} of {monthlyTransactions.length} transactions · {getMonthTitle(month)}</small>
          </div>
        </div>
        <div className="report-filters">
          <label>
            <span>Transaction type</span>
            <select className="form-select" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
              <option value="all">All types</option>
              <option value="in">Stock IN</option>
              <option value="out">Stock OUT</option>
            </select>
          </label>
          <label>
            <span>Product</span>
            <select className="form-select" value={productFilter} onChange={event => setProductFilter(event.target.value)}>
              <option value="all">All products</option>
              {products.map(product => (
                <option key={product.id} value={String(product.id)}>{product.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>From date</span>
            <input className="form-control" type="date" value={startDate} max={endDate || undefined} onChange={event => setStartDate(event.target.value)} />
          </label>
          <label>
            <span>To date</span>
            <input className="form-control" type="date" value={endDate} min={startDate || undefined} onChange={event => setEndDate(event.target.value)} />
          </label>
          <label className="report-search">
            <span>Search</span>
            <input className="form-control" type="search" placeholder="Product, note, date..." value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <label>
            <span>Sort date</span>
            <select className="form-select" value={sortOrder} onChange={event => setSortOrder(event.target.value)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
          <button className="btn btn-light report-reset" onClick={resetFilters}>Reset filters</button>
        </div>
        <div className="table-responsive">
          <table className="table align-middle report-table">
            <thead>
              <tr><th>Date</th><th>Product Name</th><th>Transaction Type</th><th>Quantity</th><th>Note</th></tr>
            </thead>
            <tbody>
              {filteredTransactions.map((transaction, index) => {
                const incoming = isStockIn(transaction);
                const productId = productIdOf(transaction);
                return (
                  <tr key={transaction.id ?? `${dateKeyOf(transaction)}-${productId}-${index}`}>
                    <td>{formatDay(dateKeyOf(transaction))}</td>
                    <td>{productsById.get(String(productId)) || productNameOf(transaction)}</td>
                    <td>
                      <span className={`report-type ${incoming ? 'incoming' : 'outgoing'}`}>
                        <i className={`bi bi-${incoming ? 'arrow-down-left' : 'arrow-up-right'}`} aria-hidden="true" />
                        {transactionType(transaction).replace('_', ' ') || 'UNKNOWN'}
                      </span>
                    </td>
                    <td className="report-quantity">{quantityOf(transaction.quantity).toLocaleString('en-IN')}</td>
                    <td>{transaction.note || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filteredTransactions.length && (
            <EmptyChart>{monthlyTransactions.length ? 'No transactions match these filters.' : 'No transactions for the selected month.'}</EmptyChart>
          )}
        </div>
      </section>

      <section className="panel report-panel">
        <div className="panel-title">
          <div>
            <h3>Monthly product-wise report</h3>
            <small>Opening and closing balances are derived from current quantities and available transaction history.</small>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table align-middle report-table">
            <thead>
              <tr>
                <th>Product Name</th><th>Opening Stock</th><th>Total Stock IN</th>
                <th>Total Stock OUT</th><th>Closing Stock</th><th>Current Stock</th>
              </tr>
            </thead>
            <tbody>
              {productRows.map(product => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{product.openingStock.toLocaleString('en-IN')}</td>
                  <td className="report-positive">{product.stockIn.toLocaleString('en-IN')}</td>
                  <td className="report-negative">{product.stockOut.toLocaleString('en-IN')}</td>
                  <td>{product.closingStock.toLocaleString('en-IN')}</td>
                  <td className="report-quantity">{product.currentStock.toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!productRows.length && <EmptyChart>No products are available for this report.</EmptyChart>}
        </div>
      </section>
    </div>
  );
}
