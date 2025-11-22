/* =============================================================
   app.js — Talentos Escolares (v2)
   Persistencia: localStorage key = ts_state_v2
   Funcionalidades: login simulado, publicaciones, aprobaciones,
   rechazar, editar, notificaciones, filtro por categoría, logros
   ============================================================= */

/* ---------- Estado inicial y persistencia ---------- */
const STORAGE_KEY = 'ts_state_v2';

const defaultState = {
  users: [
    {id:1,name:'Director',role:'director'},
    {id:2,name:'Docente',role:'docente'},
    {id:3,name:'Estudiante',role:'estudiante'}
  ],
  currentUser: null,
  posts: [
    {id: 1, title:'Huerta escolar', category:'Ciencia', body:'Proyecto de huerta...', image:'https://images.unsplash.com/photo-1503676260728-1c00da094a0b', authorId:2, authorName:'Docente', status:'aprobado', createdAt: new Date().toISOString()},
    {id: 2, title:'Festival musical', category:'Música', body:'Concierto estudiantil...', image:'https://images.unsplash.com/photo-1588072432836-e10032774350', authorId:3, authorName:'Estudiante', status:'pending', createdAt: new Date().toISOString()}
  ],
  achievements: [
    {id:101, title:'Medalla Olimpiada', category:'Matematicas', author:'Camila', image:'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f', description:'Primer puesto', comments:[], likes:3, createdAt:new Date().toISOString()}
  ],
  notifications: []
};

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : defaultState;
  }catch(e){
    console.error('loadState', e);
    return defaultState;
  }
}
function saveState(state){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
let state = loadState();

/* ---------- Helpers ---------- */
const $ = id => document.getElementById(id);
function uid(){ return Date.now() + Math.floor(Math.random()*1000); }
function fmtDate(iso){ return new Date(iso).toLocaleString(); }

/* ---------- Inicialización DOM ---------- */
function init(){
  // Navigation buttons
  $('bInicio').addEventListener('click', ()=>showSection('inicio'));
  $('bArticulos').addEventListener('click', ()=>showSection('articulos'));
  $('bLogros').addEventListener('click', ()=>showSection('logros'));
  $('bAcerca').addEventListener('click', ()=>showSection('acerca'));
  $('bAprobaciones').addEventListener('click', ()=>showSection('aprobaciones'));

  // Login controls
  $('btnAbrirLogin').addEventListener('click', ()=>{ $('loginModal').style.display='flex'; });
  $('btnCloseLogin').addEventListener('click', ()=>{ $('loginModal').style.display='none'; });
  $('btnLoginForm').addEventListener('click', loginSimulado);
  $('logoutBtn').addEventListener('click', logout);

  // Publish controls
  $('btnPublicar').addEventListener('click', createPost);
  $('btnClear').addEventListener('click', ()=>{ $('pubTitulo').value=''; $('pubDescripcion').value=''; $('pubImagen').value=''; $('publishMsg').textContent=''; });

  // Filter/search
  $('filterCategory').addEventListener('change', renderPosts);
  $('searchInput').addEventListener('input', debounce(renderPosts, 300));

  // Edit modal
  $('btnCancelEdit').addEventListener('click', ()=>{$('modalEdit').style.display='none'; currentEditId=null;});
  $('btnSaveEdit').addEventListener('click', saveEdit);

  // Logro modal actions
  $('cerrarLogro').addEventListener('click', ()=>{$('modalLogro').style.display='none';});
  $('btnComentar').addEventListener('click', postAchievementComment);
  $('btnLike').addEventListener('click', ()=>{ if(currentAchievement) toggleAchievementLike(currentAchievement.id); });

  // Initial render
  renderAll();
}
document.addEventListener('DOMContentLoaded', init);

/* ---------- UI: sections ---------- */
function showSection(id){
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('visible'));
  const sec = $(id);
  if(sec) sec.classList.add('visible');
  // update list when switching
  if(id === 'aprobaciones') renderPending();
}

/* ---------- AUTH (simulado) ---------- */
function loginSimulado(){
  const name = $('loginNombre').value.trim();
  const role = $('loginRol').value;
  if(!name) return alert('Ingrese nombre');
  state.currentUser = {id: uid(), name, role};
  // add user to state.users if not exists by name+role (simple)
  if(!state.users.find(u=> u.name===name && u.role===role)) state.users.push({id: state.currentUser.id, name, role});
  saveState(state);
  $('loginModal').style.display='none';
  $('btnAbrirLogin').style.display='none';
  $('logoutBtn').style.display='inline-block';
  renderAll();
  notifyAll(`Bienvenido ${name} (${role})`);
}

function logout(){
  state.currentUser = null;
  saveState(state);
  $('btnAbrirLogin').style.display='inline-block';
  $('logoutBtn').style.display='none';
  renderAll();
  showSection('inicio');
}

/* ---------- POSTS (CRUD + filtro + editar) ---------- */
function createPost(){
  if(!state.currentUser) return alert('Debes iniciar sesión');
  const title = $('pubTitulo').value.trim();
  const body = $('pubDescripcion').value.trim();
  const img = $('pubImagen').value.trim() || autoImageForCategory($('pubCategory').value);
  const category = $('pubCategory').value || 'Otros';
  if(!title || !body) return $('publishMsg').textContent='Completa título y descripción';

  const post = {
    id: uid(),
    title,
    category,
    body,
    image: img,
    authorId: state.currentUser.id,
    authorName: state.currentUser.name,
    status: (state.currentUser.role === 'estudiante') ? 'pending' : 'aprobado',
    createdAt: new Date().toISOString()
  };
  state.posts.unshift(post);
  saveState(state);

  // notify if student posted pending
  if(post.status === 'pending') {
    notifyUserByName(post.authorName, `Tu publicación "${post.title}" quedó en revisión.`);
  } else {
    notifyAll(`Nueva publicación: ${post.title}`);
  }

  $('pubTitulo').value=''; $('pubDescripcion').value=''; $('pubImagen').value='';
  renderAll();
}

/* Render posts (approved list) */
function renderPosts(){
  const cont = $('listaPublicaciones');
  cont.innerHTML = '';
  const filter = $('filterCategory').value;
  const search = $('searchInput').value.trim().toLowerCase();

  const visible = state.posts.filter(p => p.status === 'aprobado');
  const filtered = visible.filter(p => (filter === 'Todas' || p.category === filter) &&
      (p.title.toLowerCase().includes(search) || p.body.toLowerCase().includes(search)));

  if(filtered.length === 0) cont.innerHTML = '<div class="smallmuted">No hay publicaciones.</div>';
  filtered.forEach(p => {
    const card = document.createElement('div'); card.className='card';
    const tag = `<div style="display:flex;gap:8px;align-items:center"><span class="tag aprobado">Aprobado</span><span class="smallmuted" style="margin-left:auto">${fmtDate(p.createdAt)}</span></div>`;
    card.innerHTML = `
      <img src="${p.image}">
      <h3 class="card-title">${escape(p.title)}</h3>
      <div class="card-meta">${escape(p.category)} • ${escape(p.authorName)}</div>
      <p class="smallmuted">${escape(p.body).slice(0,200)}${p.body.length>200?'…':''}</p>
      ${tag}
      <div style="display:flex;gap:8px;margin-top:8px">
        ${canEdit(p) ? `<button class="btn-ghost" data-id="${p.id}" onclick="openEdit(${p.id})">Editar</button>` : ''}
      </div>
    `;
    cont.appendChild(card);
  });
}

/* Render latest (for inicio) */
function renderLatest(){
  const cont = $('ultimas-publicaciones');
  cont.innerHTML = '';
  const latest = state.posts.filter(p=>p.status==='aprobado').slice(0,4);
  if(latest.length===0) cont.innerHTML = '<div class="smallmuted">Sin publicaciones aún</div>';
  latest.forEach(p=>{
    const div = document.createElement('div'); div.className='card';
    div.innerHTML = `<img src="${p.image}"><h4>${escape(p.title)}</h4><div class="smallmuted">${escape(p.authorName)} • ${p.category}</div>`;
    cont.appendChild(div);
  });
}

/* ---------- Pending (Aprobaciones) ---------- */
function renderPending(){
  const cont = $('listaPendientes');
  cont.innerHTML = '';
  const pend = state.posts.filter(p=>p.status==='pending');
  if(pend.length===0){ cont.innerHTML = '<div class="smallmuted">No hay pendientes</div>'; return; }

  pend.forEach(p=>{
    const card = document.createElement('div'); card.className='card';
    card.innerHTML = `
      <img src="${p.image}">
      <h3>${escape(p.title)}</h3>
      <div class="smallmuted">${escape(p.category)} • ${escape(p.authorName)}</div>
      <p>${escape(p.body)}</p>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn-primary" data-id="${p.id}" onclick="approvePost('${p.id}')">Aprobar</button>
        <button class="btn-ghost" data-id="${p.id}" onclick="rejectPost('${p.id}')">Rechazar</button>
        ${canEdit(p) ? `<button class="btn-ghost" onclick="openEdit(${p.id})">Editar</button>` : ''}
      </div>
    `;
    cont.appendChild(card);
  });
}

/* Approve / reject */
function approvePost(id){
  const p = state.posts.find(x=>String(x.id)===String(id));
  if(!p) return;
  p.status = 'aprobado';
  saveState(state);
  notifyUserByName(p.authorName, `Tu publicación "${p.title}" ha sido aprovada.`);
  renderAll();
}
function rejectPost(id){
  const reason = prompt('Motivo de rechazo (opcional)');
  const p = state.posts.find(x=>String(x.id)===String(id));
  if(!p) return;
  p.status = 'rechazado';
  p.rejectionReason = reason || '';
  saveState(state);
  notifyUserByName(p.authorName, `Tu publicación "${p.title}" fue rechazada. ${reason||''}`);
  renderAll();
}

/* ---------- Edit post ---------- */
let currentEditId = null;
function openEdit(id){
  const p = state.posts.find(x=>x.id===id);
  if(!p) return alert('Publicación no encontrada');
  currentEditId = id;
  $('editTitulo').value = p.title;
  $('editCategory').value = p.category;
  $('editDescripcion').value = p.body;
  $('editImagen').value = p.image;
  $('modalEdit').style.display='flex';
}
function saveEdit(){
  if(!currentEditId) return;
  const p = state.posts.find(x=>x.id===currentEditId);
  if(!p) return;
  p.title = $('editTitulo').value.trim();
  p.category = $('editCategory').value;
  p.body = $('editDescripcion').value.trim();
  p.image = $('editImagen').value.trim() || p.image;
  // if edited by student, return to pending
  if(state.currentUser && state.currentUser.role === 'estudiante') p.status = 'pending';
  saveState(state);
  $('modalEdit').style.display='none';
  currentEditId = null;
  notifyUserByName(p.authorName, `Tu publicación "${p.title}" fue editada.`);
  renderAll();
}

/* ---------- Utilities for permissions ---------- */
function canEdit(post){
  if(!state.currentUser) return false;
  if(state.currentUser.role === 'director') return true;
  if(post.authorId && state.currentUser.id === post.authorId) return true;
  if(post.authorName && state.currentUser.name === post.authorName) return true;
  return false;
}

/* ---------- Notifications ---------- */
function notifyAll(text){
  const n = {id:uid(), text, date:new Date().toISOString()};
  state.notifications.unshift(n);
  saveState(state);
  renderNotifs();
}
function notifyUserByName(name, text){
  // For prototipo, notifications are global but mark text references
  const note = {id:uid(), text:`Para ${name}: ${text}`, date:new Date().toISOString()};
  state.notifications.unshift(note);
  saveState(state);
  renderNotifs();
}
function renderNotifs(){
  const box = $('notifList');
  box.innerHTML = '';
  if(!state.notifications || state.notifications.length===0){ box.innerHTML='<div class="smallmuted">No hay notificaciones</div>'; return; }
  state.notifications.slice(0,8).forEach(n=>{
    const div = document.createElement('div'); div.className='notif-item';
    div.innerHTML = `<div>${escape(n.text)}</div><div class="smallmuted">${fmtDate(n.date)}</div>`;
    box.appendChild(div);
  });
}

/* ---------- Achievements (logros) ---------- */
let currentAchievement = null;
function renderAchievements(){
  const cont = $('gridLogros');
  cont.innerHTML = '';
  state.achievements.forEach(a=>{
    const card = document.createElement('div'); card.className='card';
    card.innerHTML = `<img src="${a.image}"><h3>${escape(a.title)}</h3><div class="smallmuted">${escape(a.category)}</div>`;
    card.onclick = ()=> openAchievementDetail(a.id);
    cont.appendChild(card);
  });
}
function openAchievementDetail(id){
  const a = state.achievements.find(x=>x.id===id);
  if(!a) return;
  currentAchievement = a;
  $('logroTitulo').textContent = a.title;
  $('logroImagen').src = a.image;
  $('logroDescripcion').textContent = a.description;
  $('logroAutor').textContent = a.author;
  $('likeCount').textContent = a.likes || 0;
  $('logroComentarios').innerHTML = a.comments.map(c=>`<div class="card smallmuted"><strong>${escape(c.author)}</strong><div>${escape(c.text)}</div></div>`).join('');
  $('modalLogro').style.display='flex';
}
function postAchievementComment(){
  if(!state.currentUser) return alert('Inicia sesión para comentar');
  const txt = $('comentarioInput').value.trim();
  if(!txt) return;
  currentAchievement.comments.push({author: state.currentUser.name, text: txt, date:new Date().toISOString()});
  saveState(state);
  openAchievementDetail(currentAchievement.id);
  $('comentarioInput').value='';
  notifyAll(`${state.currentUser.name} comentó en logro "${currentAchievement.title}"`);
}
function toggleAchievementLike(id){
  const a = state.achievements.find(x=>x.id===id);
  if(!a) return;
  a.likes = (a.likes||0)+1;
  saveState(state);
  $('likeCount').textContent = a.likes;
}

/* ---------- Auto assign images by category ---------- */
function autoImageForCategory(cat){
  const map = {
    'Arte':'https://images.unsplash.com/photo-1588072432836-e10032774350',
    'Deportes':'https://images.unsplash.com/photo-1523050854058-8df90110c9f1',
    'Literatura':'https://images.unsplash.com/photo-1516979187457-637abb4f9353',
    'Ciencia':'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f',
    'Música':'https://images.unsplash.com/photo-1511379938547-c1f69419868d',
    'Tecnología':'https://images.unsplash.com/photo-1518770660439-4636190af475',
    'Matematicas':'https://images.unsplash.com/photo-1496307042754-b4aa456c4a2d'
  };
  return map[cat] || 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b';
}

/* ---------- Escape helper ---------- */
function escape(s=''){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ---------- Debounce ---------- */
function debounce(fn, wait){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), wait); } }

/* ---------- Render everything ---------- */
function renderAll(){
  // show/hide admin-only
  const adminButtons = document.querySelectorAll('.admin-only');
  adminButtons.forEach(b => b.style.display = (state.currentUser && (state.currentUser.role==='docente' || state.currentUser.role==='director')) ? 'block' : 'none');

  // show/hide login/logout
  if(state.currentUser){ $('btnAbrirLogin').style.display='none'; $('logoutBtn').style.display='inline-block'; } else { $('btnAbrirLogin').style.display='inline-block'; $('logoutBtn').style.display='none'; }

  renderPosts();
  renderLatest();
  renderPending();
  renderAchievements();
  renderNotifs();

  // show notifications badge? (simple)
}
renderAll();

