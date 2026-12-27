const $ = (id) => document.getElementById(id);

// ---------- Hero picture: a skyline of chart bars with a trend line ----------

const heights = [
  70, 96, 84, 120, 104, 138, 126, 160, 142, 172, 150, 186, 168, 196, 176, 150, 190, 166, 204, 182, 158, 194,
  212, 188,
];
const bars = heights.map((h, i) => `<rect x="${i * 50 + 4}" y="${300 - h}" width="42" height="${h}"/>`);
const points = heights.map((h, i) => `${i * 50 + 25},${268 - h}`);
$("city").innerHTML = bars.join("") + `<polyline points="${points.join(" ")}"/>`;

// ---------- SQL lab: the questions a visitor can pick ----------

const questions = [
  {
    title: "Which months sold best?",
    sql: `WITH monthly AS (
  SELECT strftime('%Y-%m', o.order_date) AS month,
         SUM(o.quantity * p.price) AS revenue
  FROM orders o
  JOIN products p ON p.product_id = o.product_id
  GROUP BY month
)
SELECT month,
       SUM(revenue) OVER (ORDER BY month)
         AS running_total,
       revenue
FROM monthly
ORDER BY month;`,
  },
  {
    title: "Which category leads?",
    sql: `WITH sales AS (
  SELECT p.category,
         COUNT(*) AS orders,
         SUM(o.quantity * p.price) AS revenue
  FROM orders o
  JOIN products p ON p.product_id = o.product_id
  GROUP BY p.category
)
SELECT category, orders,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1)
         AS share_pct,
       revenue
FROM sales
ORDER BY revenue DESC;`,
  },
  {
    title: "Who are the top customers?",
    sql: `SELECT c.name, c.city,
       COUNT(*) AS orders,
       SUM(o.quantity * p.price) AS revenue
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN products p ON p.product_id = o.product_id
GROUP BY c.customer_id
ORDER BY revenue DESC
LIMIT 8;`,
  },
  {
    title: "Best seller per category?",
    sql: `WITH sales AS (
  SELECT p.category, p.name,
         SUM(o.quantity * p.price) AS revenue
  FROM orders o
  JOIN products p ON p.product_id = o.product_id
  GROUP BY p.product_id
),
ranked AS (
  SELECT *,
         RANK() OVER (
           PARTITION BY category
           ORDER BY revenue DESC
         ) AS position
  FROM sales
)
SELECT category, name, revenue
FROM ranked
WHERE position = 1
ORDER BY revenue DESC;`,
  },
];

// ---------- SQL lab: the sample shop ----------

const customers =
  "Aarav Zoya Kiran Meera Imran Divya Rohan Sana Vikram Asha Farhan Nisha Arjun Leela Omar Priya Dev Hina Rahul Tara Yusuf Anita Karthik Noor".split(
    " ",
  );
const cities = ["Hyderabad", "Bengaluru", "Chennai", "Mumbai", "Pune", "Delhi"];
const products = [
  ["Headphones", "Electronics", 1799],
  ["Smart watch", "Electronics", 2999],
  ["Power bank", "Electronics", 1299],
  ["Pressure cooker", "Kitchen", 2199],
  ["Tea set", "Kitchen", 1150],
  ["Spice box", "Kitchen", 650],
  ["Cotton kurta", "Clothing", 1099],
  ["Silk scarf", "Clothing", 899],
  ["Running shoes", "Clothing", 2499],
  ["Table lamp", "Home", 1450],
  ["Bedsheet set", "Home", 1250],
  ["Wall clock", "Home", 799],
];
const ordersPerMonth = [30, 28, 34, 32, 36, 33, 38, 42, 46, 64, 58, 48];

// Random numbers from a fixed seed, so every visitor sees the same shop.
let seed = 42;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

// A whole number from 0 to n - 1. A higher skew favours the low numbers.
const pick = (n, skew = 1) => Math.floor(random() ** skew * n);

function fillShop(db) {
  db.run(`
    CREATE TABLE customers (
      customer_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL
    );
    CREATE TABLE products (
      product_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price > 0)
    );
    CREATE TABLE orders (
      order_id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers,
      product_id INTEGER NOT NULL REFERENCES products,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      order_date TEXT NOT NULL
    );`);

  for (const name of customers) {
    db.run("INSERT INTO customers (name, city) VALUES (?, ?)", [name, cities[pick(6, 1.4)]]);
  }
  for (const product of products) {
    db.run("INSERT INTO products (name, category, price) VALUES (?, ?, ?)", product);
  }
  ordersPerMonth.forEach((count, month) => {
    for (let i = 0; i < count; i++) {
      const date = new Date(Date.UTC(2025, month, 1 + pick(28))).toISOString().slice(0, 10);
      db.run("INSERT INTO orders (customer_id, product_id, quantity, order_date) VALUES (?, ?, ?, ?)", [
        1 + pick(24, 1.3),
        1 + pick(12),
        1 + pick(3, 2),
        date,
      ]);
    }
  });
}

// ---------- SQL lab: run a query and show the result ----------

let SQL; // the SQLite library, once it has loaded
let shop; // the finished sample database, saved as bytes

function showMessage(text, isError = false) {
  $("msg").textContent = text;
  $("msg").classList.toggle("err", isError);
}

function runQuery() {
  if (!SQL) return;
  $("res").replaceChildren();
  // Each run gets a fresh copy, so a DROP or DELETE can't break the next one.
  const db = new SQL.Database(shop);
  try {
    const result = db.exec($("query").value).pop();
    if (!result) return showMessage("The query ran and returned no rows.");
    const total = result.values.length;
    drawTable(result.columns, result.values.slice(0, 100));
    showMessage(total > 100 ? `First 100 of ${total} rows` : `${total} row${total === 1 ? "" : "s"}`);
  } catch (error) {
    showMessage(`SQL error: ${error.message}`, true);
  } finally {
    db.close();
  }
}

function drawTable(columns, rows) {
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  const body = table.createTBody();
  const isNumber = columns.map((_, i) => rows.every((row) => typeof row[i] === "number"));

  columns.forEach((name, i) => {
    const th = document.createElement("th");
    th.textContent = name;
    th.classList.toggle("n", isNumber[i]);
    head.append(th);
  });

  // The revenue column also gets a bar behind each number.
  const revenue = columns.indexOf("revenue");
  const highest = Math.max(1, ...rows.map((row) => row[revenue]).filter(Number.isFinite));

  for (const row of rows) {
    const tr = body.insertRow();
    row.forEach((value, i) => {
      const td = tr.insertCell();
      const isId = columns[i].endsWith("id");
      td.textContent = typeof value === "number" && !isId ? value.toLocaleString("en-IN") : (value ?? "NULL");
      td.classList.toggle("n", isNumber[i]);
      if (i === revenue && isNumber[i]) {
        td.classList.add("b");
        td.style.setProperty("--w", `${Math.max(0, (100 * value) / highest)}%`);
      }
    });
  }
  $("res").append(table);
}

// ---------- SQL lab: buttons and keyboard ----------

function markQuestion(selected) {
  [...$("qs").children].forEach((button, i) => button.setAttribute("aria-pressed", i === selected));
}

function askQuestion(i) {
  markQuestion(i);
  $("query").value = questions[i].sql;
  runQuery();
}

questions.forEach((question, i) => {
  const button = document.createElement("button");
  button.textContent = question.title;
  button.addEventListener("click", () => askQuestion(i));
  $("qs").append(button);
});

$("run").addEventListener("click", runQuery);
$("query").addEventListener("input", () => markQuestion(-1));
$("query").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    runQuery();
  }
});

askQuestion(0);

// ---------- Load SQLite last, so the rest of the page never waits for it ----------

async function startDatabase() {
  SQL = await initSqlJs();
  const db = new SQL.Database();
  fillShop(db);
  shop = db.export();
  db.close();
  $("run").disabled = false;
  runQuery();
}

const loadFailed = () =>
  showMessage("The SQL engine could not load. Check your connection and refresh the page.", true);

const library = document.createElement("script");
library.src = "https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js";
library.onload = () => startDatabase().catch(loadFailed);
library.onerror = loadFailed;
document.body.append(library);
