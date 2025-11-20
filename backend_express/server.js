// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./db');
const bcrypt = require('bcrypt');

const app = express();
app.use(cors());
app.use(express.json());

const SALT_ROUNDS = 10;
const PORT = process.env.PORT ? Number(process.env.PORT) : 5001;

function toCamel(row) {
  if (!row) return row;
  return {
    id: row.id,
    name: row.name,
    roll_number: row.roll_number || row.rollNumber || null,
    type: row.type,
    desc: row.desc,
    status: row.status,
    assigned_to: row.assigned_to || row.assignedTo || null,
    assigned_time: row.assigned_time || row.assignedTime || null,
    date: row.date || null
  };
}

// Ensure employees table has password column (safe if exists)
async function ensurePasswordColumn() {
  try {
    await db.promise().query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS password VARCHAR(255) DEFAULT NULL`);
  } catch (err) {
    // Some MySQL versions don't support IF NOT EXISTS for ALTER ADD COLUMN.
    // Fallback: check columns and add if not present.
    try {
      const [cols] = await db.promise().query(`SHOW COLUMNS FROM employees LIKE 'password'`);
      if (!cols || cols.length === 0) {
        await db.promise().query(`ALTER TABLE employees ADD COLUMN password VARCHAR(255) DEFAULT NULL`);
      }
    } catch (err2) {
      console.error("Unable to ensure password column:", err2.message);
    }
  }
}

// Health
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// GET complaints
app.get('/api/complaints', async (req, res) => {
  try {
    const [rows] = await db.promise().query("SELECT * FROM complaints ORDER BY id DESC");
    res.json(rows.map(toCamel));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// POST complaint (student files complaint)
app.post('/api/complaints', async (req, res) => {
  try {
    const { name, roll_number, type, desc } = req.body;
    const date = new Date().toISOString().slice(0,19).replace('T',' ');
    const [result] = await db.promise().query(
      "INSERT INTO complaints (`name`,`roll_number`,`type`,`desc`,`status`,`assigned_to`,`date`) VALUES (?,?,?,?,?,?,?)",
      [name, roll_number || null, type || null, desc || null, "Submitted", null, date]
    );
    const [rows] = await db.promise().query("SELECT * FROM complaints WHERE id = ?", [result.insertId]);
    res.status(201).json(toCamel(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// DELETE complaint
app.delete('/api/complaints/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const [result] = await db.promise().query("DELETE FROM complaints WHERE id = ?", [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Not found" });
    res.json({ message: "Deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// PUT complaint update (status or assigned_to)
app.put('/api/complaints/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const { status, assigned_to } = req.body;

    if (assigned_to) {
      await db.promise().query(
        "UPDATE complaints SET status=?, assigned_to=?, assigned_time=NOW() WHERE id=?",
        [status || 'Assigned', assigned_to, id]
      );
    } else if (status) {
      await db.promise().query(
        "UPDATE complaints SET status=? WHERE id=?",
        [status, id]
      );
    } else {
      return res.status(400).json({ error: "Nothing to update" });
    }

    const [rows] = await db.promise().query("SELECT * FROM complaints WHERE id=?", [id]);
    res.json(toCamel(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// Get employees list
app.get('/api/employees', async (req, res) => {
  try {
    const [rows] = await db.promise().query("SELECT id, name, email, role, emp_id, dept, created_at FROM employees ORDER BY name");
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// Get employees with active load (Assigned or Pending)
app.get('/api/employees-with-load', async (req, res) => {
  try {
    const sql = `
      SELECT e.id, e.name, e.email, e.emp_id, e.dept, COUNT(c.id) AS active_load
      FROM employees e
      LEFT JOIN complaints c
        ON c.assigned_to = e.name AND c.status IN ('Assigned','Pending')
      GROUP BY e.id, e.name, e.email, e.emp_id, e.dept
      ORDER BY active_load ASC;
    `;
    const [rows] = await db.promise().query(sql);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// POST /api/complaints/:id/assign - assign complaint to employee name or auto-pick
app.post('/api/complaints/:id/assign', async (req, res) => {
  try {
    const id = req.params.id;
    const { employeeName, onlyFree } = req.body || {};
    let chosen = null;

    if (employeeName) {
      // validate exists
      const [emps] = await db.promise().query("SELECT * FROM employees WHERE name = ?", [employeeName]);
      if (!emps || emps.length === 0) return res.status(400).json({ error: "Employee not found" });
      chosen = employeeName;
    } else {
      // pick least busy or free
      let chooseSql;
      if (onlyFree) {
        chooseSql = `
          SELECT e.name FROM employees e
          LEFT JOIN complaints c ON c.assigned_to = e.name AND c.status IN ('Assigned','Pending')
          GROUP BY e.id, e.name HAVING COUNT(c.id)=0 LIMIT 1
        `;
      } else {
        chooseSql = `
          SELECT e.name, COUNT(c.id) AS load
          FROM employees e
          LEFT JOIN complaints c ON c.assigned_to = e.name AND c.status IN ('Assigned','Pending')
          GROUP BY e.id, e.name
          ORDER BY load ASC
          LIMIT 1
        `;
      }
      const [rows] = await db.promise().query(chooseSql);
      if (!rows || rows.length === 0) return res.status(400).json({ error: "No available employee" });
      chosen = rows[0].name;
    }

    await db.promise().query(
      "UPDATE complaints SET status = ?, assigned_to = ?, assigned_time = NOW() WHERE id = ?",
      ["Assigned", chosen, id]
    );

    const [rows] = await db.promise().query("SELECT * FROM complaints WHERE id = ?", [id]);
    res.json(toCamel(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// POST /api/employees - register a new employee
app.post('/api/employees', async (req, res) => {
  try {
    await ensurePasswordColumn();
    const { name, email, role = 'Employee', emp_id, dept, password } = req.body;
    if (!name || !email || !emp_id || !password) return res.status(400).json({ error: "Missing fields" });

    // hash password
    const hashed = await bcrypt.hash(password, SALT_ROUNDS);

    // Insert or update if emp_id exists (use INSERT ... ON DUPLICATE KEY if emp_id unique)
    // Ensure emp_id has a unique index - if not there, we will try to insert then fallback
    try {
      // Try simple insert
      const [result] = await db.promise().query(
        "INSERT INTO employees (name, email, role, emp_id, dept, password) VALUES (?, ?, ?, ?, ?, ?)",
        [name, email, role, emp_id, dept || null, hashed]
      );
      const [rows] = await db.promise().query("SELECT id, name, email, role, emp_id, dept, created_at FROM employees WHERE id = ?", [result.insertId]);
      return res.status(201).json(rows[0]);
    } catch (errInsert) {
      // If it's a duplicate emp_id or other, try an upsert by emp_id
      console.warn("Insert employee failed, trying upsert:", errInsert.message);
      // try update where emp_id matches
      const [existing] = await db.promise().query("SELECT id FROM employees WHERE emp_id = ? LIMIT 1", [emp_id]);
      if (existing && existing.length > 0) {
        const id = existing[0].id;
        await db.promise().query("UPDATE employees SET name=?, email=?, role=?, dept=?, password=? WHERE id=?", [name, email, role, dept || null, hashed, id]);
        const [rows] = await db.promise().query("SELECT id, name, email, role, emp_id, dept, created_at FROM employees WHERE id = ?", [id]);
        return res.status(200).json(rows[0]);
      } else {
        console.error("Employee insert/upsert error:", errInsert);
        return res.status(500).json({ error: "DB error" });
      }
    }
  } catch (err) {
    console.error("Error in POST /api/employees:", err);
    res.status(500).json({ error: 'DB error' });
  }
});

// POST /api/employees/login
app.post('/api/employees/login', async (req, res) => {
  try {
    await ensurePasswordColumn();
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Missing" });
    const [rows] = await db.promise().query("SELECT * FROM employees WHERE email = ? LIMIT 1", [email]);
    if (!rows || rows.length === 0) return res.status(401).json({ error: "Invalid credentials" });
    const user = rows[0];
    if (!user.password) return res.status(401).json({ error: "No password registered" });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    // respond sanitized
    const safe = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emp_id: user.emp_id,
      dept: user.dept,
      created_at: user.created_at
    };
    res.json(safe);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// start server
(async () => {
  try {
    await ensurePasswordColumn();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
  }
})();
