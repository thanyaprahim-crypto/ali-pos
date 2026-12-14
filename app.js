// ============ تسجيل الـ Service Worker (عمل بدون إنترنت) ============
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch(()=>{});
}

// ============ أدوات ============
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

// ============ تحميل/ترحيل الحالة ============
let state = JSON.parse(localStorage.getItem('pos_data') || 'null');

if (!state || !state.branches) {
  if (state && state.settings) {
    const bid = uid();
    state = {
      branches: [{
        id: bid,
        name: state.settings.shopName || 'محلّي',
        logo: state.settings.logo || '🏪',
        primary: state.settings.primary || '#0f766e',
        secondary: state.settings.secondary || '#f59e0b',
        currency: state.settings.currency || 'ج.س',
        ingredients: state.ingredients || [],
        products: state.products || [],
        orders: state.orders || []
      }],
      currentBranchId: bid,
      users: state.users || [{ id:'u1', name:'مدير', pin:'1234', role:'admin', branchId:null }],
      currentUser: null
    };
  } else {
    const bid = uid();
    state = {
      branches: [{
        id: bid, name: 'محلّي', logo: '🏪',
        primary: '#0f766e',
