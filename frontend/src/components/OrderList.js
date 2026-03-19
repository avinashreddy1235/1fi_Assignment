import React, { useState, useEffect } from 'react';
import { fetchOrders, cancelOrder } from '../api';

function OrderList() {
  const [orders, setOrders] = useState([]);
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [error, setError] = useState(null);

  const loadOrders = async () => {
    try {
      const data = await fetchOrders();
      setOrders(data);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleCancel = async (order) => {
    const confirmed = window.confirm(
      `Are you sure you want to cancel Order #${order.id}?\n\nProduct: ${order.product_name}\nQuantity: ${order.quantity}\nTotal: ₹${parseFloat(order.total_amount).toLocaleString()}\n\nThis will restore the inventory.`
    );
    if (!confirmed) return;

    try {
      await cancelOrder(order.id);
      await loadOrders();
    } catch (err) {
      alert('Failed to cancel order: ' + err.message);
    }
  };

  const sortedOrders = [...orders].sort((a, b) => {
    let aVal = a[sortField];
    let bVal = b[sortField];
    if (sortField === 'total_amount') {
      aVal = parseFloat(aVal);
      bVal = parseFloat(bVal);
    }
    if (sortDir === 'asc') return aVal > bVal ? 1 : -1;
    return aVal < bVal ? 1 : -1;
  });

  const handleSort = (field) => {
    if (field === sortField) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const canCancel = (status) => ['pending', 'confirmed'].includes(status);

  return (
    <div className="order-list">
      <h2>Orders ({orders.length})</h2>

      {error && <div className="message error">{error}</div>}

      <table className="order-table">
        <thead>
          <tr>
            <th onClick={() => handleSort('id')} style={{ cursor: 'pointer' }}>ID</th>
            <th>Customer</th>
            <th>Product</th>
            <th onClick={() => handleSort('quantity')} style={{ cursor: 'pointer' }}>Qty</th>
            <th onClick={() => handleSort('total_amount')} style={{ cursor: 'pointer' }}>Total</th>
            <th>Status</th>
            <th onClick={() => handleSort('created_at')} style={{ cursor: 'pointer' }}>Date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedOrders.map((order) => (
            <tr key={order.id}>
              <td>#{order.id}</td>
              <td>
                <div>{order.customer_name}</div>
                <small style={{ color: '#999' }}>{order.customer_email}</small>
              </td>
              <td>{order.product_name}</td>
              <td>{order.quantity}</td>
              <td>₹{parseFloat(order.total_amount).toLocaleString()}</td>
              <td>
                <span className={`status-badge status-${order.status}`}>
                  {order.status}
                </span>
              </td>
              <td>{new Date(order.created_at).toLocaleDateString()}</td>
              <td>
                {canCancel(order.status) ? (
                  <button
                    className="cancel-btn"
                    onClick={() => handleCancel(order)}
                  >
                    Cancel
                  </button>
                ) : (
                  <span style={{ color: '#ccc', fontSize: '0.85rem' }}>—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default OrderList;
