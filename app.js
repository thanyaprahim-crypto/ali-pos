// ============ أدوات ============
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

// ============ تحميل/ترحيل الحالة ============
let state = JSON.parse(localStorage.getItem('pos_data') || 'null');

if (!state || !state.branches) {
  const bid = uid();
  state = {
    branches: [{
      id: bid, name: 'محلّي', logo: '🏪',
      primary: '#0f766e', secondary: '#f59e0b', currency: 'ج.س',
      ingredients: [], products: [], orders: []
    }],
    currentBranchId: bid,
    users: [{ id:'u1', name:'مدير', pin:'1234', role:'admin', branchId:null }],
    currentUser: null
  };
  localStorage.setItem('pos_data', JSON.stringify(state));
}

let cart = [];
let lastOrderId = null;
let currentTab = 'pos';

function save(){ localStorage.setItem('pos_data', JSON.stringify(state)); }
function B(){ return state.branches.find(b => b.id === state.currentBranchId) || state.branches[0]; }
function money(n){ return (Math.round(n*100)/100).toLocaleString() + ' ' + B().currency; }

// ============ الصلاحيات ============
const PERMS = {
  admin: ['pos', 'orders', 'products', 'ingredients', 'reports', 'settings'],
  cashier: ['pos', 'orders']
};
function can(tab){
  if (!state.currentUser) return false;
  return (PERMS[state.currentUser.role] || []).includes(tab);
}
function applyPermissions(){
  document.querySelectorAll('.nav-btn').forEach(btn => {
    const tab = btn.dataset.tab;
    btn.classList.toggle('hidden', !can(tab));
  });
  const canSwitch = state.currentUser && state.currentUser.role === 'admin';
  document.getElementById('branch-switcher').classList.toggle('hidden', !canSwitch);
}

// ============ الثيم ============
function applyTheme(){
  const b = B();
  document.documentElement.style.setProperty('--primary', b.primary);
  document.documentElement.style.setProperty('--secondary', b.secondary);
}
function renderLogo(id, useBranch){
  const el = document.getElementById(id);
  if (!el) return;
  const b = useBranch || B();
  const l = b.logo;
  if (l && (l.startsWith('http') || l.startsWith('data:'))) {
    el.innerHTML = `<img src="${l}" class="w-14 h-14 mx-auto object-contain rounded">`;
  } else {
    el.textContent = l || '🏪';
  }
}

// ============ تسجيل الدخول ============
function refreshLogin(){
  const sel = document.getElementById('login-user');
  sel.innerHTML = state.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
  const b = B();
  document.getElementById('login-shop-name').textContent = b.name;
  renderLogo('login-logo', b);
  applyTheme();
}
function doLogin(){
  const uid2 = document.getElementById('login-user').value;
  const pin = document.getElementById('login-pin').value;
  const u = state.users.find(x => x.id===uid2 && x.pin===pin);
  if (!u){ document.getElementById('login-error').classList.remove('hidden'); return; }
  state.currentUser = u;
  if (u.role === 'cashier' && u.branchId) {
    if (!state.branches.find(b => b.id === u.branchId)) u.branchId = state.branches[0].id;
    state.currentBranchId = u.branchId;
  } else if (!state.branches.find(b => b.id === state.currentBranchId)) {
    state.currentBranchId = state.branches[0].id;
  }
  save();
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  initApp();
}
function logout(){ state.currentUser = null; save(); location.reload(); }

// ============ الهيدر ============
function renderHeader(){
  const b = B();
  document.getElementById('hdr-shop').textContent = b.name;
  renderLogo('hdr-logo', b);
  document.getElementById('hdr-user').textContent =
    state.currentUser.name + ' (' + (state.currentUser.role === 'admin' ? 'مدير' : 'كاشير') + ')';
  const sw = document.getElementById('branch-switcher');
  if (state.currentUser.role === 'admin') {
    sw.innerHTML = state.branches.map(b2 =>
      `<option value="${b2.id}" ${b2.id===b.id?'selected':''}>${b2.name}</option>`).join('');
  }
}

// ============ تبديل الفرع ============
function switchBranch(id){
  state.currentBranchId = id;
  save();
  applyTheme();
  renderHeader();
  go(currentTab);
}

// ============ التنقل ============
function go(tab){
  if (!can(tab)) { tab = 'pos'; }
  currentTab = tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.add('hidden'));
  document.getElementById('tab-'+tab).classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const btn = document.querySelector(`.nav-btn[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');
  if (tab === 'products') renderProducts();
  if (tab === 'ingredients') renderIngredients();
  if (tab === 'reports') renderReports();
  if (tab === 'orders') renderOrders();
  if (tab === 'settings') renderSettings();
  if (tab === 'pos') renderPos();
}

// ============ POS ============
function productCost(p){
  return (p.recipe || []).reduce((s, r) => {
    const ing = B().ingredients.find(i => i.id === r.ingId);
    return s + (ing ? ing.cost * r.qty : 0);
  }, 0);
}
function renderPos(){
  const box = document.getElementById('pos-products');
  const active = B().products.filter(p => p.active !== false);
  if (!active.length){
    box.innerHTML = '<p class="text-slate-500 col-span-full">لا توجد منتجات. أضف من شاشة المنتجات.</p>';
    return;
  }
  box.innerHTML = active.map(p => `
    <button onclick="addToCart('${p.id}')" class="card text-center hover:shadow-lg transition">
      <div class="font-bold">${p.name}</div>
      <div class="text-sm text-slate-500">${money(p.price)}</div>
    </button>
  `).join('');
}
function addToCart(pid){
  const p = B().products.find(x => x.id === pid);
  const ex = cart.find(c => c.pid === pid);
  if (ex) ex.qty++; else cart.push({ pid, qty:1, price:p.price, name:p.name, cost:productCost(p) });
  renderCart();
}
function renderCart(){
  const box = document.getElementById('cart-items');
  if (!cart.length) box.innerHTML = '<p class="text-slate-400 text-sm">فارغ</p>';
  else box.innerHTML = cart.map((c, i) => `
    <div class="flex items-center justify-between text-sm border-b pb-1">
      <span>${c.name} × ${c.qty}</span>
      <span>${money(c.price * c.qty)}</span>
      <button onclick="cart.splice(${i},1);renderCart()" class="text-red-600">✕</button>
    </div>`).join('');
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  document.getElementById('cart-total').textContent = money(total);
}
function clearCart(){
  cart = [];
  renderCart();
  document.getElementById('paid-amount').value = '';
  document.getElementById('cust-name').value = '';
}
function saveOrder(){
  if (!cart.length) return alert('السلة فارغة');
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const paid = parseFloat(document.getElementById('paid-amount').value) || total;
  const order = {
    id: uid(),
    items: cart.map(c => ({...c})),
    total, paid,
    customer: document.getElementById('cust-name').value.trim(),
    status: document.getElementById('order-status').value,
    date: new Date().toISOString(),
    user: state.currentUser.name
  };
  B().orders.push(order);
  order.items.forEach(it => {
    const p = B().products.find(x => x.id === it.pid);
    (p?.recipe || []).forEach(r => {
      const ing = B().ingredients.find(i => i.id === r.ingId);
      if (ing) ing.stock = (ing.stock || 0) - r.qty * it.qty;
    });
  });
  save();
  lastOrderId = order.id;
  clearCart();
  showInvoice(order.id);
}

// ============ الطلبات ============
function renderOrders(){
  const box = document.getElementById('orders-list');
  if (!B().orders.length){ box.innerHTML = '<p class="text-slate-500">لا توجد طلبات.</p>'; return; }
  const map = { open:'مفتوح', prep:'قيد التحضير', ready:'جاهز' };
  const cls = { open:'badge-open', prep:'badge-prep', ready:'badge-ready' };
  box.innerHTML = [...B().orders].reverse().map(o => `
    <div class="border rounded-lg p-3">
      <div class="flex justify-between items-start mb-2">
        <div>
          <div class="font-bold">${o.customer || 'عميل'} <span class="badge ${cls[o.status]}">${map[o.status]}</span></div>
          <div class="text-xs text-slate-500">${new Date(o.date).toLocaleString('ar-EG')} · ${o.user}</div>
        </div>
        <div class="text-left">
          <div class="font-bold">${money(o.total)}</div>
          <div class="text-xs ${o.paid < o.total ? 'text-red-600' : 'text-green-600'}">مدفوع: ${money(o.paid)}</div>
        </div>
      </div>
      <div class="text-sm text-slate-600 mb-2">${o.items.map(i => `${i.name} × ${i.qty}`).join(' · ')}</div>
      <div class="flex gap-2 flex-wrap">
        <select onchange="updateOrderStatus('${o.id}', this.value)" class="input text-sm">
          <option value="open" ${o.status==='open'?'selected':''}>مفتوح</option>
          <option value="prep" ${o.status==='prep'?'selected':''}>قيد التحضير</option>
          <option value="ready" ${o.status==='ready'?'selected':''}>جاهز</option>
        </select>
        <button class="btn btn-ghost text-sm" onclick="addPayment('${o.id}')">+ دفع</button>
        <button class="btn btn-ghost text-sm" onclick="showInvoice('${o.id}')">فاتورة</button>
      </div>
    </div>
  `).join('');
}
function updateOrderStatus(id, s){
  const o = B().orders.find(x => x.id === id);
  o.status = s; save(); renderOrders();
}
function addPayment(id){
  const o = B().orders.find(x => x.id === id);
  const remain = o.total - o.paid;
  const amt = parseFloat(prompt('المبلغ المدفوع:', remain));
  if (amt && amt > 0){
    o.paid = Math.min(o.total, o.paid + amt);
    save(); renderOrders();
  }
}

// ============ المنتجات ============
function renderProducts(){
  const tbody = document.getElementById('products-table');
  if (!B().products.length){
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-slate-500">لا توجد منتجات.</td></tr>';
    return;
  }
  tbody.innerHTML = B().products.map(p => {
    const cost = productCost(p);
    const profit = p.price - cost;
    return `<tr class="border-b">
      <td class="p-2 font-bold">${p.name}</td>
      <td class="p-2 text-center">${money(p.price)}</td>
      <td class="p-2 text-center">${money(cost)}</td>
      <td class="p-2 text-center ${profit >= 0 ? 'text-green-700' : 'text-red-700'}">${money(profit)}</td>
      <td class="p-2 text-center"><span class="badge ${p.active !== false ? 'badge-ready' : 'badge-prep'}">${p.active !== false ? 'مفعّل' : 'موقوف'}</span></td>
      <td class="p-2 text-center whitespace-nowrap">
        <button class="btn btn-ghost text-xs" onclick="openProductModal('${p.id}')">تعديل</button>
        <button class="btn btn-ghost text-xs" onclick="toggleProduct('${p.id}')">${p.active !== false ? 'إيقاف' : 'تفعيل'}</button>
        <button class="btn btn-danger text-xs" onclick="delProduct('${p.id}')">حذف</button>
      </td>
    </tr>`;
  }).join('');
}
function toggleProduct(id){
  const p = B().products.find(x => x.id === id);
  p.active = p.active === false; save(); renderProducts();
}
function delProduct(id){
  if (confirm('حذف المنتج؟')){
    B().products = B().products.filter(x => x.id !== id);
    save(); renderProducts();
  }
}
function openProductModal(id){
  const m = document.getElementById('modal-product');
  const p = id ? B().products.find(x => x.id === id) : null;
  document.getElementById('pm-title').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  document.getElementById('pm-id').value = p ? p.id : '';
  document.getElementById('pm-name').value = p ? p.name : '';
  document.getElementById('pm-price').value = p ? p.price : '';
  document.getElementById('pm-recipe').innerHTML = '';
  (p?.recipe || []).forEach(r => addRecipeRow(r.ingId, r.qty));
  m.classList.remove('hidden');
}
function addRecipeRow(ingId='', qty=''){
  const div = document.createElement('div');
  div.className = 'flex gap-2 recipe-row';
  div.innerHTML = `
    <select class="input flex-1 ing-select">
      <option value="">-- اختر مكوّن --</option>
      ${B().ingredients.map(i => `<option value="${i.id}" ${i.id===ingId?'selected':''}>${i.name} (${money(i.cost)}/${i.unit})</option>`).join('')}
    </select>
    <input type="number" step="0.01" class="input w-24 qty" placeholder="كمية" value="${qty}">
    <button class="btn btn-danger text-xs" onclick="this.parentElement.remove()">✕</button>
  `;
  document.getElementById('pm-recipe').appendChild(div);
}
function saveProduct(){
  const id = document.getElementById('pm-id').value;
  const name = document.getElementById('pm-name').value.trim();
  const price = parseFloat(document.getElementById('pm-price').value);
  if (!name || isNaN(price)) return alert('اسم وسعر مطلوب');
  const recipe = [...document.querySelectorAll('#pm-recipe .recipe-row')].map(r => ({
    ingId: r.querySelector('.ing-select').value,
    qty: parseFloat(r.querySelector('.qty').value) || 0
  })).filter(r => r.ingId && r.qty > 0);
  if (id){
    const p = B().products.find(x => x.id === id);
    Object.assign(p, { name, price, recipe });
  } else {
    B().products.push({ id:uid(), name, price, recipe, active:true });
  }
  save(); closeModal('modal-product'); renderProducts();
}

// ============ المكونات ============
function renderIngredients(){
  const tbody = document.getElementById('ingredients-table');
  if (!B().ingredients.length){
    tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-slate-500">لا توجد مكونات.</td></tr>';
    return;
  }
  tbody.innerHTML = B().ingredients.map(i => `
    <tr class="border-b">
      <td class="p-2 font-bold">${i.name}</td>
      <td class="p-2 text-center">${i.unit}</td>
      <td class="p-2 text-center">${money(i.cost)}</td>
      <td class="p-2 text-center">${i.stock || 0} ${i.unit}</td>
      <td class="p-2 text-center">
        <button class="btn btn-ghost text-xs" onclick="openIngModal('${i.id}')">تعديل</button>
        <button class="btn btn-danger text-xs" onclick="delIng('${i.id}')">حذف</button>
      </td>
    </tr>
  `).join('');
}
function openIngModal(id){
  const i = id ? B().ingredients.find(x => x.id === id) : null;
  document.getElementById('im-title').textContent = i ? 'تعديل مكوّن' : 'مكوّن جديد';
  document.getElementById('im-id').value = i ? i.id : '';
  document.getElementById('im-name').value = i ? i.name : '';
  document.getElementById('im-unit').value = i ? i.unit : '';
  document.getElementById('im-cost').value = i ? i.cost : '';
  document.getElementById('im-stock').value = i ? i.stock : '';
  document.getElementById('modal-ing').classList.remove('hidden');
}
function saveIng(){
  const id = document.getElementById('im-id').value;
  const name = document.getElementById('im-name').value.trim();
  const unit = document.getElementById('im-unit').value.trim();
  const cost = parseFloat(document.getElementById('im-cost').value);
  const stock = parseFloat(document.getElementById('im-stock').value) || 0;
  if (!name || !unit || isNaN(cost)) return alert('أكمل الحقول');
  if (id){
    Object.assign(B().ingredients.find(x => x.id === id), { name, unit, cost, stock });
  } else {
    B().ingredients.push({ id:uid(), name, unit, cost, stock });
  }
  save(); closeModal('modal-ing'); renderIngredients();
}
function delIng(id){
  if (confirm('حذف المكوّن؟')){
    B().ingredients = B().ingredients.filter(x => x.id !== id);
    save(); renderIngredients();
  }
}

// ============ التقارير ============
function renderReports(){
  let revenue = 0, cost = 0;
  const prodStats = {};
  B().orders.forEach(o => {
    o.items.forEach(it => {
      revenue += it.price * it.qty;
      cost += (it.cost || 0) * it.qty;
      if (!prodStats[it.pid]) prodStats[it.pid] = { name:it.name, qty:0, revenue:0, cost:0 };
      prodStats[it.pid].qty += it.qty;
      prodStats[it.pid].revenue += it.price * it.qty;
      prodStats[it.pid].cost += (it.cost || 0) * it.qty;
    });
  });
  document.getElementById('rep-revenue').textContent = money(revenue);
  document.getElementById('rep-cost').textContent = money(cost);
  document.getElementById('rep-profit').textContent = money(revenue - cost);
  const rows = Object.values(prodStats).sort((a, b) => (b.revenue - b.cost) - (a.revenue - a.cost));
  document.getElementById('rep-table').innerHTML = rows.map(r => `
    <tr class="border-b">
      <td class="p-2 font-bold">${r.name}</td>
      <td class="p-2 text-center">${r.qty}</td>
      <td class="p-2 text-center">${money(r.revenue)}</td>
      <td class="p-2 text-center">${money(r.cost)}</td>
      <td class="p-2 text-center text-green-700 font-bold">${money(r.revenue - r.cost)}</td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="p-4 text-center text-slate-500">لا توجد بيانات.</td></tr>';
}

// ============ الإعدادات ============
function renderSettings(){
  const b = B();
  document.getElementById('set-name').value = b.name;
  document.getElementById('set-logo').value = b.logo;
  document.getElementById('set-primary').value = b.primary;
  document.getElementById('set-secondary').value = b.secondary;
  document.getElementById('set-currency').value = b.currency;
  renderBranches();
  renderUsers();
}
function saveCurrentBranch(){
  const b = B();
  b.name = document.getElementById('set-name').value.trim() || 'محلّي';
  b.logo = document.getElementById('set-logo').value.trim() || '🏪';
  b.primary = document.getElementById('set-primary').value;
  b.secondary = document.getElementById('set-secondary').value;
  b.currency = document.getElementById('set-currency').value.trim() || 'ج.س';
  save(); applyTheme(); renderHeader();
  alert('تم الحفظ');
}

// ============ الفروع ============
function renderBranches(){
  const box = document.getElementById('branches-list');
  box.innerHTML = state.branches.map(b => `
    <div class="flex items-center justify-between border rounded p-2 ${b.id===state.currentBranchId?'bg-slate-50 border-slate-400':''}">
      <div class="flex items-center gap-2">
        <div class="text-2xl">${b.logo && (b.logo.startsWith('http')||b.logo.startsWith('data:')) ? `<img src="${b.logo}" class="w-8 h-8 object-contain">` : (b.logo || '🏪')}</div>
        <div>
          <div class="font-bold">${b.name} ${b.id===state.currentBranchId?'<span class="text-xs text-slate-500">(الحالي)</span>':''}</div>
          <div class="text-xs text-slate-500">${b.products.length} منتج · ${b.orders.length} طلب</div>
        </div>
      </div>
      <div class="flex gap-1">
        <button class="btn btn-ghost text-xs" onclick="openBranchModal('${b.id}')">تعديل</button>
        ${state.branches.length > 1 ? `<button class="btn btn-danger text-xs" onclick="delBranch('${b.id}')">حذف</button>` : ''}
      </div>
    </div>
  `).join('');
}
function openBranchModal(id){
  const b = id ? state.branches.find(x => x.id === id) : null;
  document.getElementById('bm-title').textContent = b ? 'تعديل فرع' : 'فرع جديد';
  document.getElementById('bm-id').value = b ? b.id : '';
  document.getElementById('bm-name').value = b ? b.name : '';
  document.getElementById('bm-logo').value = b ? b.logo : '🏪';
  document.getElementById('bm-primary').value = b ? b.primary : '#0f766e';
  document.getElementById('bm-secondary').value = b ? b.secondary : '#f59e0b';
  document.getElementById('bm-currency').value = b ? b.currency : 'ج.س';
  document.getElementById('modal-branch').classList.remove('hidden');
}
function saveBranch(){
  const id = document.getElementById('bm-id').value;
  const name = document.getElementById('bm-name').value.trim();
  if (!name) return alert('اسم الفرع مطلوب');
  const data = {
    name,
    logo: document.getElementById('bm-logo').value.trim() || '🏪',
    primary: document.getElementById('bm-primary').value,
    secondary: document.getElementById('bm-secondary').value,
    currency: document.getElementById('bm-currency').value.trim() || 'ج.س'
  };
  if (id){
    Object.assign(state.branches.find(x => x.id === id), data);
  } else {
    state.branches.push({ id:uid(), ...data, ingredients:[], products:[], orders:[] });
  }
  save(); closeModal('modal-branch'); renderBranches(); renderHeader(); applyTheme();
}
function delBranch(id){
  if (state.branches.length <= 1) return;
  if (!confirm('حذف الفرع وكل بياناته؟')) return;
  state.branches = state.branches.filter(x => x.id !== id);
  if (state.currentBranchId === id) state.currentBranchId = state.branches[0].id;
  state.users.forEach(u => { if (u.branchId === id) u.branchId = state.branches[0].id; });
  save(); renderBranches(); renderHeader(); applyTheme();
}

// ============ المستخدمين ============
function renderUsers(){
  document.getElementById('users-list').innerHTML = state.users.map(u => {
    const br = u.branchId ? state.branches.find(b => b.id === u.branchId) : null;
    return `
      <div class="flex items-center justify-between border rounded p-2">
        <div>
          <b>${u.name}</b>
          <span class="text-xs text-slate-500">(${u.role === 'admin' ? 'مدير' : 'كاشير'}${br ? ' · ' + br.name : ''})</span>
        </div>
        <div>
          <button class="btn btn-ghost text-xs" onclick="openUserModal('${u.id}')">تعديل</button>
          ${state.users.length > 1 ? `<button class="btn btn-danger text-xs" onclick="delUser('${u.id}')">حذف</button>` : ''}
        </div>
      </div>`;
  }).join('');
}
function openUserModal(id){
  const u = id ? state.users.find(x => x.id === id) : null;
  document.getElementById('um-title').textContent = u ? 'تعديل مستخدم' : 'مستخدم جديد';
  document.getElementById('um-id').value = u ? u.id : '';
  document.getElementById('um-name').value = u ? u.name : '';
  document.getElementById('um-pin').value = u ? u.pin : '';
  document.getElementById('um-role').value = u ? u.role : 'cashier';
  document.getElementById('modal-user').classList.remove('hidden');
}
function saveUser(){
  const id = document.getElementById('um-id').value;
  const name = document.getElementById('um-name').value.trim();
  const pin = document.getElementById('um-pin').value.trim();
  const role = document.getElementById('um-role').value;
  if (!name || pin.length < 3) return alert('اسم ورقم سري (3 خانات على الأقل)');
  const data = { name, pin, role, branchId: role === 'cashier' ? state.currentBranchId : null };
  if (id) Object.assign(state.users.find(x => x.id === id), data);
  else state.users.push({ id:uid(), ...data });
  save(); closeModal('modal-user'); renderUsers();
}
function delUser(id){
  if (confirm('حذف المستخدم؟')){
    state.users = state.users.filter(x => x.id !== id);
    save(); renderUsers();
  }
}

// ============ الفاتورة والطباعة ============
function applyPrintType(){
  const type = document.getElementById('print-type').value;
  const area = document.getElementById('print-area');
  area.className = 'receipt receipt-' + type;
}
function buildReceiptHTML(o){
  const b = B();
  const logoHtml = b.logo && (b.logo.startsWith('http') || b.logo.startsWith('data:'))
    ? `<img src="${b.logo}" style="width:48px;height:48px;object-fit:contain;display:block;margin:0 auto">`
    : `<div style="font-size:32px;text-align:center">${b.logo || '🏪'}</div>`;
  return `
    <div style="text-align:center">
      ${logoHtml}
      <div style="font-weight:bold;font-size:1.15em;margin-top:2px">${b.name}</div>
      <div style="font-size:.85em;opacity:.7">نقطة بيع</div>
    </div>
    <div class="line"></div>
    <div style="font-size:.85em">رقم: #${o.id.slice(-6)}</div>
    <div style="font-size:.85em">${new Date(o.date).toLocaleString('ar-EG')}</div>
    <div style="font-size:.85em">الكاشير: ${o.user}</div>
    ${o.customer ? `<div style="font-size:.85em">العميل: ${o.customer}</div>` : ''}
    <div class="line"></div>
    ${o.items.map(i => `
      <div class="item">
        <div>${i.name}</div>
        <div class="qty-line">
          <span>${i.qty} × ${i.price}</span>
          <span>${i.price * i.qty}</span>
        </div>
      </div>
    `).join('')}
    <div class="line"></div>
    <div class="row" style="font-weight:bold"><span>الإجمالي</span><span>${money(o.total)}</span></div>
    <div class="row"><span>المدفوع</span><span>${money(o.paid)}</span></div>
    ${o.paid < o.total ? `<div class="row" style="color:#dc2626;font-weight:bold"><span>المتبقي</span><span>${money(o.total - o.paid)}</span></div>` : ''}
    <div class="line"></div>
    <div style="text-align:center;font-size:.85em">شكراً لزيارتكم 🌟</div>
  `;
}
function showInvoice(orderId){
  const o = B().orders.find(x => x.id === orderId);
  if (!o) return;
  document.getElementById('print-area').innerHTML = buildReceiptHTML(o);
  applyPrintType();
  document.getElementById('modal-invoice').classList.remove('hidden');
  lastOrderId = orderId;
}
function shareInvoice(){
  const o = B().orders.find(x => x.id === lastOrderId);
  if (!o) return;
  const b = B();
  const text = `*${b.name}*\n` +
    `#${o.id.slice(-6)} · ${new Date(o.date).toLocaleString('ar-EG')}\n` +
    (o.customer ? `العميل: ${o.customer}\n` : '') +
    `----------\n` +
    o.items.map(i => `${i.name} × ${i.qty} = ${i.price * i.qty}`).join('\n') +
    `\n----------\n` +
    `الإجمالي: ${money(o.total)}\n` +
    `المدفوع: ${money(o.paid)}` +
    (o.paid < o.total ? `\nالمتبقي: ${money(o.total - o.paid)}` : '') +
    `\n\nشكراً لكم 🌟`;
  if (navigator.share){
    navigator.share({ title: 'فاتورة - ' + b.name, text }).catch(() => {});
  } else {
    navigator.clipboard.writeText(text).then(() => alert('تم نسخ الفاتورة')).catch(() => alert(text));
  }
}

// ============ النسخ الاحتياطي ============
function exportBackup(){
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
}
function importBackup(e){
  const f = e.target.files[0];
  if (!f) return;
  if (!confirm('استعادة النسخة ستستبدل كل البيانات الحالية. متابعة؟')){ e.target.value = ''; return; }
  const r = new FileReader();
  r.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data.branches || !data.users) throw 'ملف غير صالح';
      state = data; save(); location.reload();
    } catch(err){ alert('خطأ في الملف: ' + err); }
  };
  r.readAsText(f);
}

// ============ أدوات ============
function closeModal(id){ document.getElementById(id).classList.add('hidden'); }

// ============ تهيئة ============
function initApp(){
  applyTheme();
  renderHeader();
  applyPermissions();
  go('pos');
  renderCart();
}
refreshLogin();

// تسجيل service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch(() => {});
    
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js', { scope: '/ali-pos/' }).catch(() => {});
}
