// renderer.js
const { ipcRenderer } = require('electron');

let expenses = [];

const expenseList = document.getElementById('expenseList');
const totalSpan = document.getElementById('total');
const nameInput = document.getElementById('expenseName');
const amountInput = document.getElementById('expenseAmount');
const addBtn = document.getElementById('addBtn');
const exportBtn = document.getElementById('exportBtn');

function formatAmount(n) { return Number(n); }

async function loadExpenses() {
  const res = await ipcRenderer.invoke('get-expenses');
  if (res.success) {
    expenses = res.data;
    render();
  } else {
    console.error('Failed to load expenses:', res.error);
    alert('Error loading expenses. Check console.');
  }
}

function render() {
  expenseList.innerHTML = '';
  let total = 0;
  expenses.forEach(exp => {
    total += Number(exp.amount);

    const li = document.createElement('li');

    const left = document.createElement('div');
    left.className = 'left';
    left.innerHTML = `<div><strong>${escapeHtml(exp.name)}</strong></div><div>₹${formatAmount(exp.amount)}</div>`;

    const actions = document.createElement('div');
    actions.className = 'actions';

    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.onclick = async () => {
      const newName = prompt('New name:', exp.name);
      const newAmountStr = prompt('New amount:', exp.amount);
      const newAmount = parseInt(newAmountStr);
      if (newName && !isNaN(newAmount)) {
        const upd = await ipcRenderer.invoke('update-expense', { id: exp.id, name: newName, amount: newAmount });
        if (upd.success) {
          // update local list
          expenses = expenses.map(e => e.id === exp.id ? upd.data : e);
          render();
        } else {
          alert('Update failed: ' + upd.error);
        }
      }
    };

    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.onclick = async () => {
      if (!confirm('Delete this expense?')) return;
      const d = await ipcRenderer.invoke('delete-expense', exp.id);
      if (d.success) {
        expenses = expenses.filter(e => e.id !== exp.id);
        render();
      } else {
        alert('Delete failed: ' + d.error);
      }
    };

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(left);
    li.appendChild(actions);

    expenseList.appendChild(li);
  });

  totalSpan.textContent = total;
}

function escapeHtml(unsafe) {
  return unsafe ? unsafe.replace(/[&<"'>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c])) : '';
}

addBtn.addEventListener('click', async () => {
  const name = nameInput.value.trim();
  const amount = parseInt(amountInput.value);
  if (!name) { alert('Please enter a name'); return; }
  if (isNaN(amount)) { alert('Please enter a valid amount'); return; }

  const res = await ipcRenderer.invoke('add-expense', { name, amount });
  if (res.success) {
    expenses.push(res.data);
    render();
    nameInput.value = '';
    amountInput.value = '';
  } else {
    alert('Failed to add: ' + res.error);
  }
});

exportBtn.addEventListener('click', async () => {
  const res = await ipcRenderer.invoke('export-csv');
  if (res.success) {
    alert('Exported to: ' + res.filePath);
  } else {
    alert('Export failed: ' + res.error);
  }
});

// initial load
window.addEventListener('DOMContentLoaded', () => {
  loadExpenses();
});
