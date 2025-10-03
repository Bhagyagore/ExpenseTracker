// main.js
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

let db;
let mainWindow;

function dbPath() {
  // Keep DB inside userData so it's writable and persists across OSs
  return path.join(app.getPath('userData'), 'expenses.db');
}

function openDatabase() {
  const p = dbPath();
  console.log('SQLite DB path:', p);
  db = new sqlite3.Database(p, (err) => {
    if (err) {
      console.error('Failed to open DB:', err);
    } else {
      console.log('Opened DB successfully');
    }
  });
}

function runAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this); // this.lastID available
    });
  });
}

function allAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function ensureSchema() {
  const create = `CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    amount INTEGER NOT NULL
  )`;
  return runAsync(create);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.webContents.openDevTools({ mode: 'detach' }); // useful for debugging
}

app.whenReady().then(async () => {
  openDatabase();
  try {
    await ensureSchema();
    console.log('DB schema ensured');
  } catch (err) {
    console.error('Schema error', err);
  }
  createWindow();
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});

/* ---------- IPC handlers ---------- */

// Get all expenses
ipcMain.handle('get-expenses', async () => {
  try {
    const rows = await allAsync('SELECT * FROM expenses ORDER BY id');
    return { success: true, data: rows };
  } catch (err) {
    console.error('get-expenses error', err);
    return { success: false, error: err.message };
  }
});

// Add expense
ipcMain.handle('add-expense', async (event, { name, amount }) => {
  try {
    const res = await runAsync('INSERT INTO expenses (name, amount) VALUES (?, ?)', [name, amount]);
    const lastId = res.lastID;
    return { success: true, data: { id: lastId, name, amount } };
  } catch (err) {
    console.error('add-expense error', err);
    return { success: false, error: err.message };
  }
});

// Delete expense
ipcMain.handle('delete-expense', async (event, id) => {
  try {
    await runAsync('DELETE FROM expenses WHERE id = ?', [id]);
    return { success: true, id };
  } catch (err) {
    console.error('delete-expense error', err);
    return { success: false, error: err.message };
  }
});

// Update expense
ipcMain.handle('update-expense', async (event, { id, name, amount }) => {
  try {
    await runAsync('UPDATE expenses SET name = ?, amount = ? WHERE id = ?', [name, amount, id]);
    return { success: true, data: { id, name, amount } };
  } catch (err) {
    console.error('update-expense error', err);
    return { success: false, error: err.message };
  }
});

// Export CSV (saves to Desktop)
ipcMain.handle('export-csv', async () => {
  try {
    const rows = await allAsync('SELECT * FROM expenses ORDER BY id');
    if (!rows || rows.length === 0) return { success: false, error: 'No data to export' };

    const desktop = app.getPath('desktop');
    const filePath = path.join(desktop, 'expense_report.csv');

    const header = 'ID,Name,Amount\n';
    const lines = rows.map(r => `${r.id},"${(r.name || '').replace(/"/g, '""')}",${r.amount}`).join('\n');
    fs.writeFileSync(filePath, header + lines, 'utf8');

    return { success: true, filePath };
  } catch (err) {
    console.error('export-csv error', err);
    return { success: false, error: err.message };
  }
});
