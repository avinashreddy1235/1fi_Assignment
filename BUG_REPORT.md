# Bug Report — Order Management System

## Issue 1: SQL Injection in Customer Search (CRITICAL)

**What:** The customer search endpoint constructs SQL queries using raw string concatenation, making it vulnerable to SQL injection attacks.

**Where:** `backend/src/routes/customers.js`, line 19

```js
const query = "SELECT * FROM customers WHERE name ILIKE '%" + name + "%'";
```

**Why:** An attacker can inject arbitrary SQL via the `name` query parameter. For example, sending `name='; DROP TABLE customers; --` would execute destructive SQL. This is the most severe class of web vulnerability (OWASP Top 10 #1).

**How to fix:** Use parameterized queries:
```js
const result = await pool.query(
  "SELECT * FROM customers WHERE name ILIKE '%' || $1 || '%'",
  [name]
);
```

---

## Issue 2: N+1 Query Problem in GET /orders (PERFORMANCE)

**What:** The `GET /orders` endpoint fetches all orders, then runs **2 additional queries per order** (one for customer, one for product) inside a loop. With 100 orders this becomes 201 queries.

**Where:** `backend/src/routes/orders.js`, lines 13–24

```js
for (const order of orders) {
  const customerResult = await pool.query('SELECT name, email FROM customers WHERE id = $1', [order.customer_id]);
  const productResult = await pool.query('SELECT name, price FROM products WHERE id = $1', [order.product_id]);
  // ...
}
```

**Why:** This causes severe performance degradation as the number of orders grows. Each query has network + parsing overhead. Response times grow linearly with order count.

**How to fix:** Use a single `JOIN` query (the `GET /orders/:id` endpoint already does this correctly):
```sql
SELECT o.*, c.name as customer_name, c.email as customer_email,
       p.name as product_name, p.price as product_price
FROM orders o
JOIN customers c ON o.customer_id = c.id
JOIN products p ON o.product_id = p.id
ORDER BY o.created_at DESC
```

---

## Issue 3: No Transaction in Order Creation (DATA INTEGRITY)

**What:** Order creation performs two separate database operations (INSERT order, UPDATE inventory) without a transaction. If the second query fails, inventory is not decremented but the order exists — or vice versa.

**Where:** `backend/src/routes/orders.js`, lines 73–83

**Why:** This creates data integrity issues:
- If the INSERT succeeds but the UPDATE fails, an order exists but inventory was never decremented (overselling).
- If the server crashes between operations, the data is left in an inconsistent state.
- There's also a race condition: two concurrent requests could both pass the inventory check but together exceed available stock.

**How to fix:** Wrap both operations in a database transaction using `BEGIN`, `COMMIT`, and `ROLLBACK`. Use `SELECT ... FOR UPDATE` to lock the product row and prevent race conditions.

---

## Issue 4: Global Error Handler Returns 200 OK (CORRECTNESS)

**What:** The Express global error handler catches all errors but responds with HTTP `200 OK` and `{ success: true }`, hiding real server errors from the client.

**Where:** `backend/src/index.js`, lines 23–26

```js
app.use((err, req, res, next) => {
  console.log('Something happened');
  res.status(200).json({ success: true });
});
```

**Why:** 
- Clients cannot detect server errors since they always receive `200 OK`.
- The error is only logged with a useless message (`"Something happened"`) — no stack trace, no error details.
- This makes debugging production issues nearly impossible.

**How to fix:** Return `500` status with an error message, and log the actual error:
```js
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.stack || err);
  res.status(500).json({ error: 'Internal server error' });
});
```

---

## Issue 5: Hardcoded Database Credentials (SECURITY)

**What:** Database username, password, host, and database name are hardcoded directly in the source code.

**Where:** `backend/src/config/db.js`, lines 4–10

```js
const pool = new Pool({
  user: 'admin',
  password: 'admin123',
  host: 'db',
  port: 5432,
  database: 'orderdb',
});
```

**Why:** Credentials committed to source control can be leaked if the repository is exposed. Different environments (dev, staging, production) require different credentials, and hardcoding makes environment-specific configuration impossible.

**How to fix:** Read from environment variables:
```js
const pool = new Pool({
  user: process.env.DB_USER || 'admin',
  password: process.env.DB_PASSWORD || 'admin123',
  host: process.env.DB_HOST || 'db',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'orderdb',
});
```

---

## Issue 6: Missing useEffect Dependency (CORRECTNESS)

**What:** The `useEffect` that updates `selectedProductData` only depends on `[products]` but also reads `selectedProduct`. When the user changes the product dropdown, the product info panel does not update.

**Where:** `frontend/src/components/CreateOrder.js`, line 25

```js
useEffect(() => {
  if (selectedProduct) {
    const product = products.find(p => p.id === parseInt(selectedProduct));
    setSelectedProductData(product);
  }
}, [products]); // Missing: selectedProduct
```

**Why:** The product preview panel (showing price × quantity calculation) won't update when the user selects a different product. It only updates if the `products` array itself changes, which doesn't happen during normal interaction.

**How to fix:** Add `selectedProduct` to the dependency array: `[products, selectedProduct]`.

---

## Issue 7: Array Index Used as React Key (CORRECTNESS)

**What:** The order list table uses array index (`index`) as the React key for each row instead of the order's unique `id`.

**Where:** `frontend/src/components/OrderList.js`, line 60

```jsx
{sortedOrders.map((order, index) => (
  <tr key={index}>
```

**Why:** When the user sorts the table, the array order changes but the keys remain the same (0, 1, 2...). React may incorrectly reuse DOM elements, causing visual glitches with the status dropdown — a row's dropdown might show the wrong status value after re-sorting.

**How to fix:** Use `order.id` as the key: `<tr key={order.id}>`.

---

## Issue 8: No Validation on Status Update Endpoint (DATA INTEGRITY)

**What:** The `PATCH /orders/:id/status` endpoint accepts any string value for status without validation.

**Where:** `backend/src/routes/orders.js`, lines 92–106

**Why:** A client could set the status to any arbitrary value (e.g., `"foo"`, or an empty string), corrupting the data. There's also no enforcement of valid status transitions (e.g., a `delivered` order should not be set back to `pending`).

**How to fix:** Validate the status against the allowed values (`pending`, `confirmed`, `shipped`, `delivered`, `cancelled`) before executing the update.

---

## Issue 9: Frontend API Functions Don't Check Response Status (RELIABILITY)

**What:** All API functions in the frontend call `res.json()` without first checking `res.ok`. If the server returns a 4xx/5xx error, `fetch` does not throw — it resolves normally, and the error response body is treated as success data.

**Where:** `frontend/src/api/index.js` — all functions (e.g., lines 4–6, 9–11, etc.)

```js
export async function fetchOrders() {
  const res = await fetch(`${API_BASE}/orders`);
  return res.json(); // No check for res.ok
}
```

**Why:** Frontend components silently process error responses as if they were valid data. For example, `fetchOrders()` returning `{ error: 'Failed to fetch orders' }` would be passed to `setOrders()`, breaking the UI without any user-visible error message.

**How to fix:** Check `res.ok` and throw on errors:
```js
if (!res.ok) {
  const err = await res.json();
  throw new Error(err.error || 'Request failed');
}
```
