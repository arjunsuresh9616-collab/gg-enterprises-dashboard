// GG Enterprises — CEO company dashboard
// Data lives in Supabase (gg_ tables). Access rules are enforced by the database (RLS).
const SUPABASE_URL = 'https://nnbfsrptiqfqaifmvyfh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_GmfAU0c1bOUEkznAIHVifg_31kbV6I5'; // publishable key: safe in the browser
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const S = { session: null, appUser: null, core: null, bootedFor: undefined, myDepts: [], myMemberDepts: [] };

/* ---------- small helpers ---------- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const inr = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtTime = d => d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const label = s => String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
const initials = n => String(n || '?').split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const clean = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v]));
const isCEO = () => S.appUser?.app_role === 'ceo';
const isMgr = () => ['ceo', 'manager'].includes(S.appUser?.app_role);
const isHR = () => ['ceo', 'hr'].includes(S.appUser?.app_role);
const isPeopleAdmin = () => ['ceo', 'manager', 'hr'].includes(S.appUser?.app_role);
const managesDept = id => isCEO() || S.myDepts.includes(id);
const canCreateTasks = () => isCEO() || S.myDepts.length > 0;
// Like a real company: when a department has its own manager, that manager reviews the work, not the CEO.
const deptManager = id => S.core?.dept[id]?.manager_member_id || null;
const ceoLeavesReview = id => isCEO() && !!deptManager(id) && deptManager(id) !== myId();
const toLocalInput = d => { const x = d ? new Date(d) : new Date(); const p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isLate = t => t.planned_finish && !['verified', 'approved', 'live', 'cancelled', 'submitted'].includes(t.status) && new Date(t.planned_finish) < new Date();
const fmtScore = v => v == null ? '—' : `${Number(v).toFixed(1)} ★`;
const progressBar = (p, warn = false) => `<div class="bar ${warn ? 'warn' : ''}" style="margin-top:6px"><i style="width:${p || 0}%"></i></div>`;
const myId = () => S.appUser?.member_id;

function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + (kind === 'err' ? 'err' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3000);
}
async function run(q) {
  const { data, error } = await q;
  if (error) { toast(error.message, 'err'); throw error; }
  return data;
}

const PILL = {
  good: ['ready_for_client', 'paid', 'active', 'approved', 'verified', 'live', 'passed', 'received', 'completed', 'present', 'usable', 'quoted_supplier', 'hire'],
  warn: ['enquiry', 'revisions', 'pending', 'pending_approval', 'submitted', 'probation', 'paused', 'needs_info', 'waiting_input', 'on_hold', 'draft', 'attached', 'estimated_web', 'open'],
  bad: ['blocked', 'failed', 'rejected', 'deactivated', 'cancelled', 'reject'],
  info: ['in_production', 'delivered', 'in_progress', 'busy', 'sent', 'partially_received', 'accessible', 'planned', 'interpreted'],
};
function pill(s) {
  const k = Object.keys(PILL).find(k => PILL[k].includes(s)) || '';
  return `<span class="pill ${k}">${esc(label(s))}</span>`;
}
const DEPT_COLORS = ['#5b4bdb', '#e0742b', '#1f9d55', '#2a7de1', '#c0398a', '#0f9aa8', '#d4a017', '#7a5af8', '#e04b4b', '#3b8f6f', '#8a5a2b'];
const deptColor = d => DEPT_COLORS[(S.core?.departments.findIndex(x => x.id === d?.id) ?? 0) % DEPT_COLORS.length];

/* ---------- forms & modal ---------- */
function field(f) {
  const req = f.required ? 'required' : '';
  let input;
  if (f.type === 'select') {
    input = `<select name="${f.name}" ${req}>${f.empty === false ? '' : `<option value="">${esc(f.empty || '—')}</option>`}${f.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value ?? '') ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  } else if (f.type === 'textarea') {
    input = `<textarea name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}" ${req}>${esc(f.value || '')}</textarea>`;
  } else {
    input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${req}>`;
  }
  return `<label class="field"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
}
const fields = arr => arr.map(field).join('');
const opts = (arr, key = 'name') => arr.map(x => ({ value: x.id, label: x[key] }));
const choices = arr => arr.map(v => ({ value: v, label: label(v) }));

function modal(title, body, { onSubmit, submitLabel = 'Save', wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-back';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" type="button" data-close>✕</button></div>
    <form class="modal-body">${body}${onSubmit ? `<div class="modal-foot"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">${esc(submitLabel)}</button></div>` : ''}</form></div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  const form = $('form', wrap);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!onSubmit) return;
    const btn = $('.modal-foot .btn.primary', form);
    btn.disabled = true;
    try { const ok = await onSubmit(clean(Object.fromEntries(new FormData(form))), form); if (ok !== false) close(); }
    catch (err) { console.error(err); }
    finally { btn.disabled = false; }
  });
  return { wrap, close, form };
}
function menu(btnLabel, items) {
  const id = 'm' + Math.random().toString(36).slice(2, 8);
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    $('.menu-btn', el).onclick = e => { e.stopPropagation(); el.classList.toggle('open'); };
    $$('.menu-list button', el).forEach((b, i) => b.onclick = () => { el.classList.remove('open'); items[i].run(); });
    document.addEventListener('click', () => el.classList.remove('open'));
  });
  return `<div class="menu" id="${id}"><button type="button" class="btn primary menu-btn">${esc(btnLabel)} ▾</button><div class="menu-list">${items.map(i => `<button type="button">${esc(i.label)}</button>`).join('')}</div></div>`;
}

/* ---------- shared data ---------- */
async function loadCore() {
  const [departments, members, roles, seats] = await Promise.all([
    run(sb.from('gg_departments').select('*').order('sort_order')),
    run(sb.from('gg_members').select('*').order('full_name')),
    run(sb.from('gg_roles').select('*').order('title')),
    run(sb.from('gg_role_assignments').select('*').is('ended_at', null)),
  ]);
  const byId = a => Object.fromEntries(a.map(x => [x.id, x]));
  S.core = { departments, members, roles, seats, dept: byId(departments), member: byId(members), role: byId(roles) };
  return S.core;
}
const seatsOf = memberId => S.core.seats.filter(s => s.member_id === memberId).map(s => S.core.role[s.role_id]).filter(Boolean);
const occupantsOf = roleId => S.core.seats.filter(s => s.role_id === roleId).map(s => S.core.member[s.member_id]).filter(Boolean);
const deptOfMember = id => { const r = seatsOf(id)[0]; return r ? S.core.dept[r.department_id] : null; };
const memberName = id => S.core.member[id]?.full_name || 'Unassigned';
const deptName = id => S.core.dept[id]?.name || '—';
const activeMembers = () => S.core.members.filter(m => m.status !== 'deactivated');

function avatar(m, lg = false) {
  return `<div class="avatar ${m?.member_type === 'ai_agent' ? 'ai' : 'human'} ${lg ? 'lg' : ''}">${m?.member_type === 'ai_agent' ? 'AI' : esc(initials(m?.full_name))}</div>`;
}

/* ---------- auth ---------- */
function friendlyAuthError(m) {
  m = String(m || '');
  if (/invalid login credentials/i.test(m)) return 'Email or password is wrong. If you usually sign in with a code or link, click "Send me a sign-in link", or use "Forgot password?" to set a new password.';
  if (/email not confirmed/i.test(m)) return 'This email is not confirmed yet. Check your inbox for the confirmation email.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
  if (/signups not allowed|user not found/i.test(m)) return 'There is no login for this email in GG Enterprises.';
  if (/failed to fetch|network/i.test(m)) return 'Could not reach the server. Check your internet connection and try again.';
  return m;
}
function showLogin(msg, kind = 'info') {
  $('#app').innerHTML = `
  <div class="login-wrap"><div class="card login">
    <div class="brand"><div class="logo">GG</div><div><b>GG Enterprises</b><small>Company dashboard</small></div></div>
    <div id="loginMsg" class="notice ${kind === 'err' ? '' : 'info'}" style="margin-bottom:12px" ${msg ? '' : 'hidden'}>${esc(msg || '')}</div>
    <form id="loginForm">
      ${fields([{ name: 'email', label: 'Email', type: 'email', required: true }, { name: 'password', label: 'Password', type: 'password' }])}
      <button class="btn primary" id="loginBtn" style="width:100%;justify-content:center">Sign in</button>
    </form>
    <div class="row" style="justify-content:space-between;margin-top:12px">
      <button type="button" class="btn ghost sm" id="linkBtn">Send me a sign-in link</button>
      <button type="button" class="btn ghost sm" id="forgotBtn">Forgot password?</button>
    </div>
  </div></div>`;
  const form = $('#loginForm'), btn = $('#loginBtn'), box = $('#loginMsg');
  const say = (text, isErr) => { box.textContent = text; box.className = 'notice ' + (isErr ? '' : 'info'); box.hidden = false; };
  const busy = (on, text) => { btn.disabled = on; btn.textContent = on ? text : 'Sign in'; };
  const email = () => form.email.value.trim();
  form.onsubmit = async e => {
    e.preventDefault();
    if (!form.password.value) { say('Enter your password, or click "Send me a sign-in link".', true); return; }
    busy(true, 'Signing in…');
    try {
      const { error } = await sb.auth.signInWithPassword({ email: email(), password: form.password.value });
      if (error) throw error;
      say('Signed in. Loading your company…', false);
      await boot(true);
    } catch (err) { say(friendlyAuthError(err.message), true); busy(false); }
  };
  $('#linkBtn').onclick = async () => {
    if (!form.email.reportValidity()) return;
    busy(true, 'Sending link…');
    const { error } = await sb.auth.signInWithOtp({ email: email(), options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
    busy(false);
    if (error) say(friendlyAuthError(error.message), true); else say('Check your email for a sign-in link. Open it on this device.', false);
  };
  $('#forgotBtn').onclick = async () => {
    if (!form.email.reportValidity()) return;
    const { error } = await sb.auth.resetPasswordForEmail(email(), { redirectTo: location.origin + location.pathname });
    if (error) say(friendlyAuthError(error.message), true); else say('Check your email for a link to set a new password.', false);
  };
}
function showSetPassword() {
  $('#app').innerHTML = `<div class="login-wrap"><div class="card login">
    <div class="brand"><div class="logo">GG</div><div><b>Set a new password</b><small>GG Enterprises</small></div></div>
    <div id="pwMsg" class="notice" style="margin-bottom:12px" hidden></div>
    <form id="pwForm">${fields([{ name: 'p1', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters' }, { name: 'p2', label: 'Repeat new password', type: 'password', required: true }])}
    <button class="btn primary" style="width:100%;justify-content:center">Save password</button></form></div></div>`;
  $('#pwForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, box = $('#pwMsg');
    if (f.p1.value.length < 8 || f.p1.value !== f.p2.value) { box.textContent = 'Passwords must match and be at least 8 characters.'; box.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: f.p1.value });
    if (error) { box.textContent = friendlyAuthError(error.message); box.hidden = false; return; }
    toast('Password saved'); boot(true);
  };
}
function showNoAccess(email) {
  $('#app').innerHTML = `<div class="login-wrap"><div class="card login">
    <div class="brand"><div class="logo">GG</div><div><b>GG Enterprises</b><small>Company dashboard</small></div></div>
    <p>You're signed in as <b>${esc(email)}</b>, but this login isn't part of GG Enterprises yet.</p>
    <p class="muted">Ask the CEO to add you to the company.</p>
    <button class="btn" id="out">Sign out</button></div></div>`;
  $('#out').onclick = () => sb.auth.signOut();
}
async function boot(force = false) {
  try {
    const { data: { session } } = await sb.auth.getSession();
    const uid = session?.user?.id || null;
    if (!force && S.bootedFor === uid) return;
    S.bootedFor = uid;
    S.session = session;
    if (!session) return showLogin();
    const { data: au, error } = await sb.from('gg_app_users').select('*').eq('user_id', uid).maybeSingle();
    if (error) return showLogin('Signed in, but the company data could not be loaded: ' + error.message, 'err');
    if (!au) return showNoAccess(session.user.email);
    S.appUser = au;
    const [md, mmd] = await Promise.all([sb.rpc('gg_my_dept_ids'), sb.rpc('gg_my_member_dept_ids')]);
    S.myDepts = md.data || []; S.myMemberDepts = mmd.data || [];
    showApp();
  } catch (err) {
    console.error(err);
    showLogin('Something went wrong while loading: ' + friendlyAuthError(err.message), 'err');
  }
}
sb.auth.onAuthStateChange(evt => {
  if (evt === 'PASSWORD_RECOVERY') { S.bootedFor = 'recovery'; setTimeout(showSetPassword, 0); return; }
  if (evt === 'SIGNED_OUT') { S.bootedFor = undefined; S.appUser = null; }
  if (S.bootedFor === 'recovery' && evt !== 'SIGNED_OUT') return;
  setTimeout(boot, 0);
});
window.addEventListener('error', e => toast('Error: ' + (e.message || 'unknown'), 'err'));
window.addEventListener('unhandledrejection', e => toast('Error: ' + (e.reason?.message || e.reason || 'unknown'), 'err'));

/* ---------- shell & routing ---------- */
const NAV = [
  ['dashboard', '◧', 'Dashboard'], ['reports', '◉', 'Daily Reports'], ['overview', '▥', 'Team Overview'], ['assistant', '✦', 'Assistant'], ['projects', '▤', 'Projects'], ['tasks', '☑', 'Tasks'],
  ['approvals', '⚑', 'Approvals'], ['departments', '▦', 'Departments'], ['team', '☺', 'Team'], ['knowledge', '❖', 'Skills & Knowledge'],
  ['clients', '▶', 'Client Orders'], ['purchase', '₹', 'Purchase'], ['hr', '♥', 'HR'],
];
function showApp() {
  const me = S.appUser;
  $('#app').innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand"><div class="logo">GG</div><div><b>GG Enterprises</b><small>Everyday Living, Better Designed</small></div></div>
      <nav class="nav">${NAV.map(([r, i, t]) => `<a href="#/${r}" data-route="${r}"><span class="ic">${i}</span>${t}${r === 'approvals' ? '<span class="badge" id="apprBadge" hidden></span>' : ''}</a>`).join('')}</nav>
      <div class="side-foot"><div class="avatar human" id="meAvatar">?</div><div><b id="meName">…</b><small>${me.app_role === 'ceo' ? 'CEO' : esc(label(me.app_role))}</small></div><button id="signOut">Sign out</button></div>
    </aside>
    <main id="main"></main></div>`;
  $('#signOut').onclick = () => sb.auth.signOut();
  window.onhashchange = route;
  route();
}
async function refreshBadge() {
  let q = sb.from('gg_approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  q = isCEO() ? q.or('approver_level.eq.ceo,escalated.eq.true') : q.eq('approver_level', 'manager');
  const { count } = await q;
  const b = $('#apprBadge');
  if (b) { b.hidden = !count; b.textContent = count || ''; }
}
const ROUTES = {};
async function route() {
  const [name, id] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
  const fn = ROUTES[name] || ROUTES.dashboard;
  const navKey = { project: 'projects', department: 'departments', member: 'team' }[name] || name;
  $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === navKey));
  $$('.modal-back').forEach(m => m.remove());
  const main = $('#main');
  main.innerHTML = '<div class="loading">Loading…</div>';
  try {
    await loadCore();
    const me = S.core.member[myId()];
    if (me) { $('#meName').textContent = me.full_name; $('#meAvatar').textContent = initials(me.full_name); }
    main.innerHTML = '';
    await fn(main, id);
    refreshBadge();
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="card empty">Something went wrong: ${esc(e.message)}</div>`;
  }
}
const rerender = () => route();
const head = (title, crumb = '', actions = '') => `<div class="page-head"><div>${crumb ? `<div class="crumb">${crumb}</div>` : ''}<h1>${esc(title)}</h1></div><div class="spacer"></div>${actions}</div>`;

/* ================= DASHBOARD ================= */
ROUTES.dashboard = async el => {
  const c = S.core;
  const now = Date.now();
  const weekAgo = new Date(now - 7 * 864e5).toISOString();
  const month = new Date(); month.setDate(1);
  const monthStart = month.toISOString().slice(0, 10);
  const todayIst = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
  const [approvals, tasks, costs, budgets, wf, products, probation, todayReports] = await Promise.all([
    run(sb.from('gg_approvals').select('*').eq('status', 'pending').order('created_at')).then(l => l.filter(needsMe)),
    run(sb.from('gg_tasks').select('id,title,status,department_id,assignee_member_id,due_at,planned_finish,blocked_reason,completed_at,priority')),
    run(sb.from('gg_cost_entries').select('category,amount').gte('incurred_on', monthStart)),
    run(sb.from('gg_budgets').select('category,amount').eq('month', monthStart)),
    run(sb.from('gg_workflows').select('id,name').eq('name', 'New Product Launch').maybeSingle()),
    run(sb.from('gg_products').select('current_step_id,status').in('status', ['planned', 'in_progress', 'blocked'])),
    run(sb.from('gg_agent_probation').select('id').eq('status', 'in_progress')),
    run(sb.from('gg_dept_reports').select('id,status,needs_ceo').eq('report_date', todayIst)),
  ]);
  const steps = wf ? await run(sb.from('gg_workflow_steps').select('*').eq('workflow_id', wf.id).order('step_order')) : [];
  const done = ['verified', 'approved', 'live', 'cancelled'];
  const open = tasks.filter(t => !done.includes(t.status));
  const inProgress = tasks.filter(t => t.status === 'in_progress').length;
  const problems = tasks.filter(t => ['blocked', 'failed'].includes(t.status) || isLate(t) || (t.due_at && new Date(t.due_at) < now && !done.includes(t.status)));
  const doneWeek = tasks.filter(t => t.completed_at && t.completed_at >= weekAgo).length;
  const spent = costs.reduce((s, x) => s + Number(x.amount), 0);
  const budget = budgets.reduce((s, x) => s + Number(x.amount), 0);
  const byCat = {};
  costs.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + Number(x.amount));
  const humans = c.members.filter(m => m.member_type === 'human' && m.status !== 'deactivated').length;
  const agents = c.members.filter(m => m.member_type === 'ai_agent' && m.status !== 'deactivated').length;
  const openSeats = c.roles.filter(r => r.status !== 'deactivated' && !occupantsOf(r.id).length).length;
  const me = c.member[myId()];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const stepCounts = steps.map(s => ({ s, n: products.filter(p => p.current_step_id === s.id).length }));
  const maxStep = Math.max(1, ...stepCounts.map(x => x.n));
  const bottleneck = stepCounts.reduce((a, b) => (b.n > (a?.n || 0) ? b : a), null);

  el.innerHTML = `
  ${head(`${greet}, ${me?.full_name || 'CEO'}`, new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), `<a class="btn" href="#/projects">+ New project</a>`)}
  <div class="stack">
    ${assistantBar()}
    ${isCEO() ? `<div class="card clickable" onclick="location.hash='#/reports'" style="display:flex;align-items:center;gap:14px"><div class="ico" style="width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:var(--accent-soft)">◉</div><div class="grow"><b>Today's department reports</b><div class="small muted">${todayReports.length} of ${reportDepts().length} departments reported${todayReports.filter(r => r.needs_ceo).length ? ` · <span style="color:var(--bad);font-weight:600">${todayReports.filter(r => r.needs_ceo).length} need your decision</span>` : ''}${todayReports.filter(r => r.status !== 'on_track').length ? ` · ${todayReports.filter(r => r.status !== 'on_track').length} need attention` : ''}</div></div><span class="small">Open →</span></div>` : ''}
    <div class="grid g4">
      <div class="card stat ${approvals.length ? 'urgent' : ''}" onclick="location.hash='#/approvals'"><div class="ico" style="background:var(--warn-soft)">⚑</div><div><div class="num">${approvals.length}</div><div class="muted">Decisions waiting for you</div></div></div>
      <div class="card stat" onclick="location.hash='#/tasks'"><div class="ico" style="background:var(--info-soft)">▶</div><div><div class="num">${inProgress}</div><div class="muted">Tasks in progress · ${open.length} open</div></div></div>
      <div class="card stat" onclick="location.hash='#/tasks'"><div class="ico" style="background:var(--bad-soft)">!</div><div><div class="num">${problems.length}</div><div class="muted">Blocked, failed or late</div></div></div>
      <div class="card stat" onclick="location.hash='#/tasks'"><div class="ico" style="background:var(--good-soft)">✓</div><div><div class="num">${doneWeek}</div><div class="muted">Verified in the last 7 days</div></div></div>
    </div>
    ${isCEO() ? await companyOverview() : ''}
    <div class="grid g2">
      <div class="card">
        <div class="card-head"><h2>Decision inbox</h2><div class="spacer"></div><a href="#/approvals" class="small">View all →</a></div>
        <div class="list">${approvals.length ? approvals.slice(0, 5).map(approvalRow).join('') : '<div class="empty">Nothing waiting for your decision.</div>'}</div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Needs attention</h2><div class="spacer"></div><a href="#/tasks" class="small">All tasks →</a></div>
        <div class="list">${problems.length ? problems.slice(0, 6).map(t => `
          <div class="item clickable" data-task="${t.id}"><span class="dot ${t.status === 'failed' ? 'bad' : 'warn'}"></span>
            <div class="grow"><div class="title">${esc(t.title)}</div><div class="small muted">${esc(deptName(t.department_id))} · ${esc(memberName(t.assignee_member_id))}${t.blocked_reason ? ` · ${esc(t.blocked_reason)}` : ''}${t.due_at && new Date(t.due_at) < now ? ` · due ${fmtDate(t.due_at)}` : ''}</div></div>${pill(t.status)}</div>`).join('') : '<div class="empty">No blocked, failed or late work. 👍</div>'}</div>
      </div>
    </div>
    <div class="grid g3">
      <div class="card span2">
        <div class="card-head"><h2>Product pipeline</h2><span class="muted small">${esc(wf?.name || '')}</span><div class="spacer"></div>${bottleneck?.n ? `<span class="pill warn">Bottleneck: ${esc(bottleneck.s.name)}</span>` : ''}</div>
        ${products.length ? `<div class="pipe">${stepCounts.map(({ s, n }) => `<div class="pipe-row"><span>${s.step_order}. ${esc(s.name)}</span><div class="bar ${bottleneck && s.id === bottleneck.s.id ? 'warn' : ''}"><i style="width:${(n / maxStep) * 100}%"></i></div><b>${n}</b></div>`).join('')}</div>`
          : `<div class="empty">No products in the pipeline yet. <a href="#/projects">Create a project</a> and add products to see where work is piling up.</div>`}
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head"><h2>Money this month</h2></div>
          <div class="stat" style="cursor:default"><div><div class="num">${inr(spent)}</div><div class="muted">${budget ? `of ${inr(budget)} budget` : 'No budget set for this month'}</div></div></div>
          ${budget ? `<div class="bar ${spent > budget ? 'warn' : ''}" style="margin-top:10px"><i style="width:${Math.min(100, (spent / budget) * 100)}%"></i></div>` : ''}
          <div class="small muted" style="margin-top:10px">${Object.keys(byCat).length ? Object.entries(byCat).map(([k, v]) => `${label(k)}: ${inr(v)}`).join(' · ') : 'No costs recorded yet.'}</div>
        </div>
        <div class="card">
          <div class="card-head"><h2>People</h2><div class="spacer"></div><a href="#/team" class="small">Team →</a></div>
          <div class="row"><span class="pill">${humans} humans</span><span class="pill accent">${agents} AI agents</span><span class="pill warn">${openSeats} open seats</span><span class="pill info">${probation.length} on probation</span></div>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Departments</h2><div class="spacer"></div><a href="#/departments" class="small">Manage →</a></div>
      ${deptGroups(tasks)}
    </div>
  </div>`;
  wireAssistantBar(el);
  wireApprovalRows(el);
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
  $$('[data-dept]', el).forEach(n => n.onclick = () => location.hash = '#/department/' + n.dataset.dept);
};

function deptGroups(tasks = []) {
  const groups = [['product_pipeline', 'Product pipeline'], ['growth', 'Growth'], ['people', 'People'], ['other', 'Other']];
  return groups.map(([g, t]) => {
    const ds = S.core.departments.filter(d => d.group_name === g && d.status !== 'deactivated');
    if (!ds.length) return '';
    return `<div class="group-title">${t}</div><div class="dept-grid" style="margin-bottom:14px">${ds.map(d => {
      const people = S.core.roles.filter(r => r.department_id === d.id).flatMap(r => occupantsOf(r.id));
      const openT = tasks.filter(x => x.department_id === d.id && !['verified', 'approved', 'live', 'cancelled'].includes(x.status)).length;
      const mgr = d.manager_member_id ? memberName(d.manager_member_id) : null;
      return `<div class="card dept" data-dept="${d.id}"><div class="badge" style="background:${deptColor(d)}1a;color:${deptColor(d)}">${esc(initials(d.name))}</div>
        <div class="row" style="justify-content:space-between"><h3>${esc(d.name)}</h3>${d.status !== 'active' ? pill(d.status) : ''}</div>
        <div class="small muted">${mgr ? 'Manager: ' + esc(mgr) : 'Manager seat open'}</div>
        <div class="meta"><span>👥 ${people.length}</span><span>☑ ${openT} open</span></div></div>`;
    }).join('')}</div>`;
  }).join('');
}

/* ---------- Executive Assistant bar ---------- */
function assistantBar() {
  return `<div class="card assistant">
    <div class="assistant-head"><div class="ai-dot"></div><div><b>Executive AI Assistant</b><small>Tell it what you need, in Tamil, English or a mix</small></div></div>
    <form id="ask"><textarea name="text" rows="2" placeholder="e.g. Diwali-ku munnadi 50 kitchen products listing ready pannu, Amazon-la upload pannanum" required></textarea>
      <div class="ask-row"><select name="lang"><option value="en-IN">English / Tanglish</option><option value="ta-IN">தமிழ்</option></select>
      <button type="button" class="btn ghost" id="mic">🎤 Speak</button><div style="flex:1"></div><button class="btn primary">Send instruction</button></div></form>
    <p class="small muted" style="margin:10px 0 0">Your exact words are saved. At the next agent check (every 4 hours) the assistant turns them into a plan for you to approve on the Assistant page.</p>
  </div>`;
}
function wireAssistantBar(el) {
  const form = $('#ask', el);
  if (!form) return;
  let mode = 'text';
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    await run(sb.from('gg_instructions').insert({ raw_text: f.text.trim(), input_mode: mode, language: f.lang === 'ta-IN' ? 'tamil' : 'mixed' }));
    toast('Instruction saved for the assistant');
    form.reset(); mode = 'text';
  };
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('#mic', el);
  if (!Rec) { mic.hidden = true; return; }
  let rec = null;
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new Rec();
    rec.lang = form.lang.value;
    rec.interimResults = true;
    const base = form.text.value ? form.text.value + ' ' : '';
    rec.onresult = ev => { form.text.value = base + [...ev.results].map(r => r[0].transcript).join(' '); mode = 'voice'; };
    rec.onend = () => { rec = null; mic.classList.remove('mic-on'); mic.textContent = '🎤 Speak'; };
    rec.onerror = ev => toast('Voice input: ' + ev.error, 'err');
    rec.start();
    mic.classList.add('mic-on'); mic.textContent = '■ Stop';
  };
}

/* ================= ASSISTANT ================= */
ROUTES.assistant = async el => {
  const [list, cards, projects, runs] = isCEO() ? await Promise.all([
    run(sb.from('gg_instructions').select('*').order('created_at', { ascending: false }).limit(100)),
    run(sb.from('gg_interpretations').select('*').order('version', { ascending: false })),
    run(sb.from('gg_projects').select('id,name,instruction_id').not('instruction_id', 'is', null)),
    run(sb.from('gg_agent_runs').select('*').order('started_at', { ascending: false }).limit(8)),
  ]) : [[], [], [], await run(sb.from('gg_agent_runs').select('*').order('started_at', { ascending: false }).limit(8))];
  const latest = id => cards.find(c => c.instruction_id === id);
  const lastRun = runs[0];
  el.innerHTML = `${head('Executive AI Assistant')}
  <div class="stack">${isCEO() ? assistantBar() : ''}
    <div class="notice info">Agents check for new work every 4 hours. ${lastRun ? `Last check: ${fmtTime(lastRun.finished_at || lastRun.started_at)} (${esc(label(lastRun.status))}${lastRun.summary ? ' · ' + esc(lastRun.summary) : ''}).` : 'No check has run yet.'}</div>
    <div class="card"><div class="card-head"><h2>Your instructions</h2><span class="muted small">Exact words kept, linked to the work they became</span></div>
    <div class="list">${list.length ? list.map(i => {
      const p = projects.find(p => p.instruction_id === i.id);
      const c = latest(i.id);
      return `<div class="item" style="align-items:flex-start;flex-direction:column;gap:8px"><div class="row" style="width:100%"><div class="grow"><div class="title">“${esc(i.raw_text)}”</div>
        <div class="small muted">${fmtTime(i.created_at)} · ${esc(label(i.input_mode))} · ${esc(label(i.language))}${p ? ` · became project <a href="#/project/${p.id}">${esc(p.name)}</a>` : ''}${i.ceo_notes ? ` · your notes: ${esc(i.ceo_notes)}` : ''}</div></div>
        ${pill(i.status)}${!p && !c ? `<button class="btn sm" data-proj="${i.id}">Make project myself</button>` : ''}</div>
        ${c && !p && c.status !== 'rejected' ? interpretationCard(c) : ''}
        ${!c && i.status === 'received' ? '<div class="small muted">Waiting for the next agent check to plan this.</div>' : ''}</div>`;
    }).join('') : '<div class="empty">No instructions yet.</div>'}</div></div>
    <div class="card"><div class="card-head"><h2>Agent runs</h2></div><div class="list">${runs.map(r => `<div class="item"><div class="grow"><div class="title">${fmtTime(r.started_at)}</div><div class="small muted">${r.instructions_planned} planned · ${r.tasks_done} tasks done · ${r.tasks_blocked} blocked${r.summary ? ' · ' + esc(r.summary) : ''}${r.error ? ' · ' + esc(r.error) : ''}</div></div>${pill(r.status)}</div>`).join('') || '<div class="empty">No runs yet.</div>'}</div></div>
  </div>`;
  wireAssistantBar(el);
  const f = $('#ask', el); if (f) f.addEventListener('submit', () => setTimeout(rerender, 400));
  $$('[data-proj]', el).forEach(b => b.onclick = () => newProject(list.find(i => i.id === b.dataset.proj)));
  $$('[data-card-approve]', el).forEach(b => b.onclick = () => approvePlan(cards.find(c => c.id === b.dataset.cardApprove), list));
  $$('[data-card-reply]', el).forEach(b => b.onclick = () => {
    const c = cards.find(x => x.id === b.dataset.cardReply);
    modal('Answer & re-plan', fields([{ name: 'notes', label: 'Your answers or changes', type: 'textarea', rows: 4, required: true, hint: 'The assistant re-plans at the next check, keeping your original words' }]), {
      onSubmit: async v => {
        const i = list.find(x => x.id === c.instruction_id);
        await run(sb.from('gg_interpretations').update({ status: 'edited' }).eq('id', c.id));
        await run(sb.from('gg_instructions').update({ status: 'received', ceo_notes: [i.ceo_notes, v.notes].filter(Boolean).join(' | ') }).eq('id', c.instruction_id));
        toast('Sent back for re-planning'); rerender();
      }
    });
  });
  $$('[data-card-reject]', el).forEach(b => b.onclick = async () => {
    const c = cards.find(x => x.id === b.dataset.cardReject);
    await run(sb.from('gg_interpretations').update({ status: 'rejected' }).eq('id', c.id));
    await run(sb.from('gg_instructions').update({ status: 'rejected' }).eq('id', c.instruction_id));
    toast('Plan rejected'); rerender();
  });
};
function interpretationCard(c) {
  const u = c.understood || {};
  const plan = Array.isArray(c.plan) ? c.plan : [];
  const asm = Array.isArray(c.assumptions) ? c.assumptions : [];
  const apr = Array.isArray(c.approvals_needed) ? c.approvals_needed : [];
  const qs = Array.isArray(u.questions) ? u.questions : [];
  const decided = c.status === 'approved';
  return `<div class="card" style="width:100%;background:#fbfaff;border-color:#ddd7ff">
    <div class="card-head"><div class="ai-dot" style="width:22px;height:22px"></div><h3>Interpretation card</h3><span class="muted small">version ${c.version}</span><div class="spacer"></div>${pill(c.risk_level === 'low' ? 'low risk' : c.risk_level + ' risk')}</div>
    <dl class="kv">
      <dt>What I understood</dt><dd><b>${esc(u.objective || '')}</b>${u.project_name ? `<div class="small muted">Project: ${esc(u.project_name)}</div>` : ''}</dd>
      ${u.deliverables ? `<dt>Deliverables</dt><dd>${esc(Array.isArray(u.deliverables) ? u.deliverables.join(', ') : u.deliverables)}</dd>` : ''}
      ${u.deadline ? `<dt>Deadline</dt><dd>${esc(u.deadline)}</dd>` : ''}
      ${u.acceptance_criteria ? `<dt>Done means</dt><dd>${esc(Array.isArray(u.acceptance_criteria) ? u.acceptance_criteria.join('; ') : u.acceptance_criteria)}</dd>` : ''}
      ${asm.length ? `<dt>What I assumed</dt><dd>${asm.map(a => '• ' + esc(a)).join('<br>')}</dd>` : ''}
      ${qs.length ? `<dt>Questions for you</dt><dd>${qs.map(a => '• ' + esc(a)).join('<br>')}</dd>` : ''}
    </dl>
    <div class="section-label" style="margin-top:0">The plan (${plan.length} tasks)</div>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>Task</th><th>Department</th><th>Who</th><th>Why them</th></tr></thead><tbody>
    ${plan.map((t, n) => `<tr><td>${n + 1}</td><td><b>${esc(t.title)}</b>${t.depends_on && t.depends_on.length ? `<div class="small muted">after task ${t.depends_on.map(x => Number(x) + 1).join(', ')}</div>` : ''}</td><td>${esc(deptName(t.department_id))}</td><td>${esc(memberName(t.assignee_member_id))}</td><td class="small">${esc(t.assignment_reason || '')}</td></tr>`).join('')}
    </tbody></table></div>
    ${apr.length ? `<div class="notice" style="margin-top:10px"><b>Needs your approval:</b> ${apr.map(esc).join(' · ')}</div>` : ''}
    ${decided ? '' : `<div class="row" style="margin-top:12px"><button class="btn good" data-card-approve="${c.id}">Approve plan</button><button class="btn" data-card-reply="${c.id}">Answer & re-plan</button><button class="btn bad" data-card-reject="${c.id}">Reject</button></div>`}
  </div>`;
}
async function approvePlan(c, list) {
  const u = c.understood || {};
  const plan = Array.isArray(c.plan) ? c.plan : [];
  const i = list.find(x => x.id === c.instruction_id);
  const due = /^\d{4}-\d{2}-\d{2}$/.test(u.deadline || '') ? u.deadline : null;
  const p = await run(sb.from('gg_projects').insert({ name: u.project_name || i.raw_text.slice(0, 60), description: u.objective || i.raw_text, instruction_id: c.instruction_id, owner_member_id: myId(), status: 'active', priority: u.priority || 'medium', due_date: due, batch_size: 50 }).select().single());
  const created = [];
  for (const t of plan) {
    const row = await run(sb.from('gg_tasks').insert({
      title: t.title, objective: t.objective || null, deliverables: t.deliverables || null, acceptance_criteria: t.acceptance_criteria || null,
      project_id: p.id, instruction_id: c.instruction_id, department_id: S.core.dept[t.department_id] ? t.department_id : null,
      assignee_member_id: S.core.member[t.assignee_member_id] ? t.assignee_member_id : null, assigned_by_member_id: myId(),
      assignment_reason: t.assignment_reason || null, priority: t.priority || 'medium', risk_level: t.risk_level || 'low', status: 'planned',
    }).select().single());
    created.push(row);
  }
  const deps = [];
  plan.forEach((t, n) => (t.depends_on || []).forEach(d => { if (created[d] && created[n]) deps.push({ task_id: created[n].id, depends_on_task_id: created[d].id }); }));
  if (deps.length) await run(sb.from('gg_task_dependencies').insert(deps));
  await run(sb.from('gg_interpretations').update({ status: 'approved' }).eq('id', c.id));
  await run(sb.from('gg_instructions').update({ status: 'approved' }).eq('id', c.instruction_id));
  toast(`Plan approved: ${created.length} tasks created. Agents start at the next check.`);
  location.hash = '#/project/' + p.id;
}

/* ================= PROJECTS ================= */
async function newProject(instruction) {
  const wfs = await run(sb.from('gg_workflows').select('id,name').eq('status', 'active'));
  modal('New project', fields([
    { name: 'name', label: 'Project name', required: true, placeholder: 'e.g. Diwali 500 products', value: instruction ? instruction.raw_text.slice(0, 60) : '' },
    { name: 'description', label: 'Description', type: 'textarea', value: instruction?.raw_text || '' },
    { name: 'workflow_id', label: 'Workflow', type: 'select', options: opts(wfs), value: wfs[0]?.id, empty: 'No workflow (manual tasks)' },
    { name: 'due_date', label: 'Due date', type: 'date' },
    { name: 'priority', label: 'Priority', type: 'select', options: choices(['low', 'medium', 'high', 'urgent']), value: 'medium', empty: false },
    { name: 'batch_size', label: 'Batch size', type: 'number', value: 50, min: 1, hint: 'Products move through the pipeline in batches of this size' },
  ]), {
    submitLabel: 'Create project', onSubmit: async v => {
      const p = await run(sb.from('gg_projects').insert({ ...v, batch_size: Number(v.batch_size || 50), owner_member_id: myId(), instruction_id: instruction?.id || null, status: 'active' }).select().single());
      if (instruction) await sb.from('gg_instructions').update({ status: 'in_progress' }).eq('id', instruction.id);
      toast('Project created');
      location.hash = '#/project/' + p.id;
    }
  });
}
ROUTES.projects = async el => {
  const [projects, products] = await Promise.all([
    run(sb.from('gg_projects').select('*').order('created_at', { ascending: false })),
    run(sb.from('gg_products').select('project_id,status')),
  ]);
  el.innerHTML = `${head('Projects', '', isMgr() ? '<button class="btn primary" id="newP">+ New project</button>' : '')}
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Project</th><th>Status</th><th>Priority</th><th>Products</th><th>Live</th><th>Due</th></tr></thead><tbody>
  ${projects.length ? projects.map(p => {
    const ps = products.filter(x => x.project_id === p.id);
    return `<tr class="clickable" data-p="${p.id}"><td><b>${esc(p.name)}</b></td><td>${pill(p.status)}</td><td>${esc(label(p.priority))}</td><td>${ps.length}</td><td>${ps.filter(x => x.status === 'live').length}</td><td>${fmtDate(p.due_date)}</td></tr>`;
  }).join('') : '<tr><td colspan="6" class="empty">No projects yet. Start with a pilot: 50 real products through Catalogue → SEO → Upload.</td></tr>'}
  </tbody></table></div></div>`;
  const b = $('#newP', el); if (b) b.onclick = () => newProject();
  $$('[data-p]', el).forEach(r => r.onclick = () => location.hash = '#/project/' + r.dataset.p);
};
ROUTES.project = async (el, id) => {
  const p = await run(sb.from('gg_projects').select('*').eq('id', id).single());
  const [products, steps, tasks] = await Promise.all([
    run(sb.from('gg_products').select('*').eq('project_id', id).order('batch_no').order('name')),
    p.workflow_id ? run(sb.from('gg_workflow_steps').select('*').eq('workflow_id', p.workflow_id).order('step_order')) : [],
    run(sb.from('gg_tasks').select('*').eq('project_id', id).order('created_at')),
  ]);
  const stepName = sid => steps.find(s => s.id === sid)?.name || 'Not started';
  el.innerHTML = `${head(p.name, '<a href="#/projects">Projects</a> /', canCreateTasks() ? `<button class="btn" id="addTask">+ Task</button><button class="btn primary" id="addProd">+ Add products</button>` : '')}
  <div class="stack">
    <div class="card"><dl class="kv"><dt>Status</dt><dd>${pill(p.status)}</dd><dt>Priority</dt><dd>${esc(label(p.priority))}</dd><dt>Due</dt><dd>${fmtDate(p.due_date)}</dd><dt>Batch size</dt><dd>${p.batch_size}</dd>${p.description ? `<dt>Description</dt><dd>${esc(p.description)}</dd>` : ''}</dl></div>
    ${steps.length ? `<div class="card"><div class="card-head"><h2>Where the products are</h2></div><div class="pipe">${steps.map(s => {
      const n = products.filter(x => x.current_step_id === s.id).length;
      return `<div class="pipe-row"><span>${s.step_order}. ${esc(s.name)}${s.is_optional ? ' <span class="muted small">(optional)</span>' : ''}</span><div class="bar"><i style="width:${products.length ? (n / products.length) * 100 : 0}%"></i></div><b>${n}</b></div>`;
    }).join('')}</div></div>` : ''}
    <div class="card"><div class="card-head"><h2>Products (${products.length})</h2></div><div class="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Batch</th><th>Current step</th><th>Status</th><th></th></tr></thead><tbody>
    ${products.length ? products.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.sku || '—')}</td><td>${x.batch_no}</td><td>${esc(stepName(x.current_step_id))}</td><td>${pill(x.status)}</td>
      <td>${isMgr() && steps.length && x.status !== 'live' ? `<button class="btn sm" data-next="${x.id}">Next step →</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">No products yet.</td></tr>'}
    </tbody></table></div></div>
    <div class="card"><div class="card-head"><h2>Tasks (${tasks.length})</h2></div><div class="list">${tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">No tasks yet.</div>'}</div></div>
  </div>`;
  const ap = $('#addProd', el);
  if (ap) ap.onclick = () => modal('Add products', fields([
    { name: 'names', label: 'Products, one per line', type: 'textarea', rows: 8, required: true, placeholder: 'Steel water bottle 1L | SKU-001\nCotton kitchen towel set | SKU-002', hint: 'Optional SKU after a | sign. Products are split into batches automatically.' },
  ]), {
    submitLabel: 'Add', onSubmit: async v => {
      const lines = v.names.split('\n').map(s => s.trim()).filter(Boolean);
      const start = products.length;
      const rows = lines.map((l, i) => { const [name, sku] = l.split('|').map(s => s.trim()); return { project_id: id, name, sku: sku || null, batch_no: Math.floor((start + i) / p.batch_size) + 1, current_step_id: steps[0]?.id || null, status: 'planned' }; });
      await run(sb.from('gg_products').insert(rows));
      toast(`${rows.length} products added`); rerender();
    }
  });
  const at = $('#addTask', el); if (at) at.onclick = () => newTask({ project_id: id });
  $$('[data-next]', el).forEach(b => b.onclick = async () => {
    const x = products.find(q => q.id === b.dataset.next);
    const i = steps.findIndex(s => s.id === x.current_step_id);
    const next = steps[i + 1];
    await run(sb.from('gg_products').update(next ? { current_step_id: next.id, status: 'in_progress' } : { status: 'live' }).eq('id', x.id));
    toast(next ? `Moved to ${next.name}` : 'Marked live'); rerender();
  });
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
};

/* ================= TASKS ================= */
function taskRow(t) {
  return `<div class="item clickable" data-task="${t.id}"><div class="grow"><div class="title">${esc(t.title)}</div>
    <div class="small muted">${t.task_type === 'regular' ? '🔁 ' : ''}${esc(deptName(t.department_id))} · ${esc(memberName(t.assignee_member_id))}${t.planned_finish ? ' · finish ' + fmtTime(t.planned_finish) : t.due_at ? ' · due ' + fmtDate(t.due_at) : ''}</div>${t.status === 'in_progress' ? progressBar(t.progress_pct, isLate(t)) : ''}</div>${isLate(t) ? '<span class="pill bad">Late</span>' : ''}${t.score_overall != null ? `<span class="pill accent">${fmtScore(t.score_overall)}</span>` : ''}${pill(t.status)}</div>`;
}
const deptChoices = () => S.core.departments.filter(d => d.status !== 'deactivated' && managesDept(d.id));
const memberChoices = () => activeMembers().map(m => ({ value: m.id, label: `${m.full_name}${m.member_type === 'ai_agent' ? ' (AI)' : ''}` }));
function newTask(preset = {}) {
  if (!canCreateTasks()) { toast('Only managers and the CEO can create tasks', 'err'); return; }
  const m = modal('New task', `<p class="muted" style="margin-top:0">What kind of task is this?</p>
    <div class="choice-grid">
      <button type="button" class="choice" data-kind="one"><div class="choice-ic">①</div><b>One-time task</b><span>A single job with its own finish time.</span><small>e.g. Write the Episode 6 story</small></button>
      <button type="button" class="choice" data-kind="regular"><div class="choice-ic">🔁</div><b>Regular task</b><span>Repeats daily, weekly or monthly. A new copy is created automatically each time.</span><small>e.g. Daily price check</small></button>
    </div>`);
  $$('[data-kind]', m.wrap).forEach(b => b.onclick = () => { m.close(); b.dataset.kind === 'one' ? oneTimeForm(preset) : regularForm(preset); });
}
function oneTimeForm(preset = {}) {
  const ds = deptChoices();
  const due = new Date(); due.setDate(due.getDate() + 1); due.setHours(18, 0, 0, 0);
  modal('New one-time task', fields([
    { name: 'title', label: 'What needs to be done', required: true },
    { name: 'objective', label: 'Objective', type: 'textarea', rows: 2 },
    { name: 'acceptance_criteria', label: 'Done means…', type: 'textarea', rows: 2, hint: 'How the manager will know it is done right' },
  ]) + `<div class="two">${fields([
    { name: 'department_id', label: 'Department', type: 'select', required: true, options: opts(ds), value: preset.department_id || (ds.length === 1 ? ds[0].id : ''), empty: ds.length === 1 ? false : '—' },
    { name: 'assignee_member_id', label: 'Assign to', type: 'select', options: memberChoices(), empty: 'Unassigned' },
    { name: 'planned_finish', label: 'Planned finish', type: 'datetime-local', required: true, value: toLocalInput(due) },
    { name: 'estimated_hours', label: 'Estimated hours of work', type: 'number', step: '0.25', min: 0.25, required: true, value: 2 },
    { name: 'priority', label: 'Priority', type: 'select', options: choices(['low', 'medium', 'high', 'urgent']), value: 'medium', empty: false },
    { name: 'assignment_reason', label: 'Why this person', placeholder: 'e.g. has the skill' },
  ])}</div>`, {
    wide: true, submitLabel: 'Create task', onSubmit: async v => {
      await run(sb.from('gg_tasks').insert({ ...v, ...(preset.project_id ? { project_id: preset.project_id } : {}), task_type: 'one_time', planned_finish: new Date(v.planned_finish).toISOString(), estimated_hours: Number(v.estimated_hours), assigned_by_member_id: myId() }));
      if (v.assignee_member_id && v.assignee_member_id !== myId()) await sb.from('gg_notifications').insert({ recipient_member_id: v.assignee_member_id, kind: 'task_assigned', title: 'New task: ' + v.title, link_type: 'task' });
      toast('Task created'); rerender();
    }
  });
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function repeatText(r) {
  if (r.frequency === 'daily') return 'Every working day';
  if (r.frequency === 'weekly') return 'Every ' + r.weekdays.map(d => DAYS[d - 1]).join(', ');
  return `Monthly on day ${r.month_day}`;
}
function regularForm(preset = {}) {
  const ds = deptChoices();
  const m = modal('New regular task', fields([
    { name: 'title', label: 'What needs to be done each time', required: true, placeholder: 'e.g. Daily price check on Amazon' },
    { name: 'objective', label: 'Objective', type: 'textarea', rows: 2 },
    { name: 'acceptance_criteria', label: 'Done means…', type: 'textarea', rows: 2 },
  ]) + `<div class="two">${fields([
    { name: 'department_id', label: 'Department', type: 'select', required: true, options: opts(ds), value: preset.department_id || (ds.length === 1 ? ds[0].id : ''), empty: ds.length === 1 ? false : '—' },
    { name: 'assignee_member_id', label: 'Assign to', type: 'select', required: true, options: memberChoices() },
    { name: 'frequency', label: 'Repeats', type: 'select', options: [{ value: 'daily', label: 'Every working day' }, { value: 'weekly', label: 'Weekly, on chosen days' }, { value: 'monthly', label: 'Monthly, on a date' }], value: 'daily', empty: false },
    { name: 'due_time', label: 'Finish by (time of day)', type: 'time', value: '18:00', required: true },
  ])}</div>
  <div class="field wk" hidden><span>On these days</span><div class="row">${DAYS.map((d, i) => `<label class="daypick"><input type="checkbox" name="wd_${i + 1}"> ${d}</label>`).join('')}</div></div>
  <div class="wk-md" hidden>${field({ name: 'month_day', label: 'Day of the month', type: 'number', min: 1, value: 1, hint: 'If the month is shorter, it runs on the last day' })}</div>
  <div class="two">${fields([
    { name: 'estimated_hours', label: 'Cycle time (estimated hours each time)', type: 'number', step: '0.25', min: 0.25, required: true, value: 1 },
    { name: 'priority', label: 'Priority', type: 'select', options: choices(['low', 'medium', 'high', 'urgent']), value: 'medium', empty: false },
    { name: 'start_date', label: 'Starts on', type: 'date', required: true, value: ymd(new Date()) },
    { name: 'end_date', label: 'Ends on (optional)', type: 'date' },
  ])}</div>`, {
    wide: true, submitLabel: 'Create regular task', onSubmit: async v => {
      const weekdays = DAYS.map((_, i) => i + 1).filter(n => v['wd_' + n]);
      if (v.frequency === 'weekly' && !weekdays.length) { toast('Pick at least one day', 'err'); return false; }
      const row = { title: v.title, objective: v.objective, acceptance_criteria: v.acceptance_criteria, department_id: v.department_id, assignee_member_id: v.assignee_member_id, created_by_member_id: myId(), frequency: v.frequency, weekdays: v.frequency === 'weekly' ? weekdays : [], month_day: v.frequency === 'monthly' ? Math.min(31, Math.max(1, Number(v.month_day || 1))) : null, due_time: v.due_time, estimated_hours: Number(v.estimated_hours), priority: v.priority, start_date: v.start_date, end_date: v.end_date };
      await run(sb.from('gg_recurring_tasks').insert(row));
      const { data: n } = await sb.rpc('gg_generate_regular_tasks');
      toast(n ? "Regular task created. Today's copy is ready." : 'Regular task created. The first copy appears on its first due day.'); rerender();
    }
  });
  const sel = $('select[name=frequency]', m.wrap);
  const sync = () => { $('.wk', m.wrap).hidden = sel.value !== 'weekly'; $('.wk-md', m.wrap).hidden = sel.value !== 'monthly'; };
  sel.onchange = sync; sync();
}
function stars(name, value = 0) {
  return `<div class="stars" data-name="${name}">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="star ${i <= value ? 'on' : ''}" data-v="${i}" aria-label="${i} of 5">★</button>`).join('')}<input type="hidden" name="${name}" value="${value || ''}"><span class="star-label small muted"></span></div>`;
}
const STAR_WORDS = ['', 'Poor', 'Below expectations', 'Good', 'Very good', 'Excellent'];
function wireStars(root) {
  $$('.stars', root).forEach(s => $$('.star', s).forEach(b => b.onclick = () => {
    const v = +b.dataset.v; $('input', s).value = v; $('.star-label', s).textContent = STAR_WORDS[v];
    $$('.star', s).forEach(x => x.classList.toggle('on', +x.dataset.v <= v));
  }));
}
function scoreModal(t, onDone) {
  const ot = !t.planned_finish ? 'No planned finish was set, so On time is not scored.'
    : `On time is scored automatically: planned finish ${fmtTime(t.planned_finish)}, submitted ${fmtTime(t.submitted_at || new Date())}.`;
  const m = modal('Verify & score: ' + t.title, `
    <div class="field"><span>Quality: how good is the result?</span>${stars('q')}</div>
    <div class="field"><span>Effort: how much care and work went in?</span>${stars('e')}</div>
    ${field({ name: 'comment', label: 'Comment', type: 'textarea', rows: 2, hint: 'Needed if you give 1 or 2 stars. The person sees their scores.' })}
    <div class="notice info small">${esc(ot)}</div>`, {
    submitLabel: 'Verify & save scores', onSubmit: async v => {
      if (!v.q || !v.e) { toast('Give both Quality and Effort', 'err'); return false; }
      if ((+v.q <= 2 || +v.e <= 2) && !v.comment) { toast('A score of 1 or 2 needs a comment', 'err'); return false; }
      await run(sb.from('gg_tasks').update({ status: 'verified', score_quality: +v.q, score_effort: +v.e, score_comment: v.comment }).eq('id', t.id));
      if (onDone) await onDone();
      toast('Verified and scored'); rerender();
    }
  });
  wireStars(m.wrap);
}
function startModal(t) {
  const fin = t.planned_finish ? new Date(t.planned_finish) : new Date(Date.now() + (Number(t.estimated_hours) || 2) * 3600e3);
  modal('Start: ' + t.title, fields([
    { name: 'planned_finish', label: 'I will finish by', type: 'datetime-local', required: true, value: toLocalInput(fin) },
    { name: 'estimated_hours', label: 'Estimated hours of work', type: 'number', step: '0.25', min: 0.25, required: true, value: t.estimated_hours || '' },
  ]) + '<p class="small muted">On time is scored automatically against this finish time.</p>', {
    submitLabel: 'Start task', onSubmit: async v => {
      await run(sb.from('gg_tasks').update({ status: 'in_progress', planned_finish: new Date(v.planned_finish).toISOString(), estimated_hours: Number(v.estimated_hours), blocked_reason: null }).eq('id', t.id));
      toast('Started'); rerender();
    }
  });
}
ROUTES.tasks = async el => {
  const tasks = await run(sb.from('gg_tasks').select('*').order('created_at', { ascending: false }));
  const cols = [['planned', 'Planned'], ['in_progress', 'In progress'], ['submitted', 'Submitted'], ['done', 'Verified / Live'], ['problem', 'Blocked / Failed']];
  const bucket = t => ['verified', 'approved', 'live'].includes(t.status) ? 'done' : ['blocked', 'failed'].includes(t.status) ? 'problem' : t.status;
  const fDept = sessionStorage.getItem('ggTaskDept') || '';
  const fMine = sessionStorage.getItem('ggTaskMine') === '1';
  const shown = tasks.filter(t => t.status !== 'cancelled' && (!fDept || t.department_id === fDept) && (!fMine || t.assignee_member_id === myId()));
  el.innerHTML = `${head('Tasks', '', `<select id="fDept" style="width:auto"><option value="">All departments</option>${S.core.departments.map(d => `<option value="${d.id}" ${d.id === fDept ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
    <label class="row small"><input type="checkbox" id="fMine" style="width:auto" ${fMine ? 'checked' : ''}> Only mine</label>${canCreateTasks() ? '<button class="btn primary" id="newT">+ New task</button>' : ''}`)}
  <div class="board">${cols.map(([k, t]) => {
    const ts = shown.filter(x => bucket(x) === k);
    return `<div class="col"><h4>${t}<span>${ts.length}</span></h4>${ts.map(x => `<div class="tcard" data-task="${x.id}"><div class="title">${esc(x.title)}</div>
      <div class="meta">${pill(x.status)}${x.priority === 'urgent' || x.priority === 'high' ? `<span class="pill bad">${esc(label(x.priority))}</span>` : ''}<span>${esc(deptName(x.department_id))}</span></div>
      <div class="meta" style="margin-top:6px">${x.task_type === 'regular' ? '🔁 ' : ''}👤 ${esc(memberName(x.assignee_member_id))}${x.planned_finish ? ` · ${fmtTime(x.planned_finish)}` : x.due_at ? ` · ${fmtDate(x.due_at)}` : ''}${isLate(x) ? ' <span class="pill bad">Late</span>' : ''}</div>
      ${x.status === 'in_progress' ? progressBar(x.progress_pct, isLate(x)) + `<div class="small muted">${x.progress_pct}% done</div>` : ''}${x.score_overall != null ? `<div class="small" style="margin-top:4px">${fmtScore(x.score_overall)}</div>` : ''}</div>`).join('') || '<div class="small muted" style="padding:6px">Nothing here</div>'}</div>`;
  }).join('')}</div>`;
  $('#fDept', el).onchange = e => { sessionStorage.setItem('ggTaskDept', e.target.value); rerender(); };
  $('#fMine', el).onchange = e => { sessionStorage.setItem('ggTaskMine', e.target.checked ? '1' : ''); rerender(); };
  const nt = $('#newT', el); if (nt) nt.onclick = () => newTask();
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
};

async function openTask(id) {
  const [t, evidence, history, declines, outputs, tfiles] = await Promise.all([
    run(sb.from('gg_tasks').select('*').eq('id', id).single()),
    run(sb.from('gg_task_evidence').select('*').eq('task_id', id).order('created_at')),
    run(sb.from('gg_task_status_history').select('*').eq('task_id', id).order('created_at')),
    run(sb.from('gg_task_declines').select('*').eq('task_id', id).order('created_at')),
    run(sb.from('gg_task_outputs').select('*').eq('task_id', id).order('created_at', { ascending: false })),
    run(sb.from('gg_files').select('id,name,file_kind,content,external_url').eq('task_id', id).order('created_at')),
  ]);
  const mine = t.assignee_member_id && t.assignee_member_id === myId();
  const canWork = mine || managesDept(t.department_id);
  const isMgrHere = managesDept(t.department_id);
  const reviewer = isMgrHere && !ceoLeavesReview(t.department_id);
  const agentTask = S.core.member[t.assignee_member_id]?.member_type === 'ai_agent';
  const actions = [];
  const st = t.status;
  if (canWork && st === 'planned') actions.push(['in_progress', 'Start', 'primary']);
  if (canWork && st === 'in_progress') actions.push(['submitted', 'Submit for review', 'primary']);
  if (reviewer && st === 'submitted') { actions.push(['verified', 'Verify', 'good']); actions.push(['in_progress', 'Send back', '']); }
  if (reviewer && st === 'verified') actions.push(['approved', 'Approve', 'good']);
  if (reviewer && st === 'approved') actions.push(['live', 'Mark live', 'good']);
  if (canWork && st === 'blocked') actions.push(['in_progress', 'Unblock', 'primary']);
  if (canWork && ['planned', 'in_progress', 'submitted'].includes(st)) actions.push(['blocked', 'Blocked', 'bad']);
  if (reviewer && !['live', 'cancelled', 'failed'].includes(st)) actions.push(['failed', 'Failed', 'bad']);
  const needsEvidence = s => ['verified', 'approved', 'live'].includes(s) && !evidence.length;

  const m = modal(t.title, `
    <div class="row" style="margin-bottom:12px">${pill(t.status)}<span class="pill">${esc(label(t.priority))} priority</span><span class="pill">${esc(label(t.risk_level))} risk</span></div>
    <dl class="kv">
      <dt>Department</dt><dd>${esc(deptName(t.department_id))}</dd>
      <dt>Assigned to</dt><dd>${esc(memberName(t.assignee_member_id))}${t.assignment_reason ? ` <span class="muted small">— ${esc(t.assignment_reason)}</span>` : ''}</dd>
      <dt>Type</dt><dd>${t.task_type === 'regular' ? '🔁 Regular task' : 'One-time task'}</dd>
      <dt>Planned finish</dt><dd>${t.planned_finish ? fmtTime(t.planned_finish) : `<span class="muted">${st === 'planned' ? 'Set when the task starts' : 'Not set'}</span>`}${isLate(t) ? ' <span class="pill bad">Late</span>' : ''}${t.estimated_hours ? ` <span class="muted small">· ${t.estimated_hours} h estimated</span>` : ''}</dd>
      ${t.started_at ? `<dt>Started</dt><dd>${fmtTime(t.started_at)}${t.submitted_at ? ` · submitted ${fmtTime(t.submitted_at)}` : ''}</dd>` : ''}
      ${t.objective ? `<dt>Objective</dt><dd>${esc(t.objective)}</dd>` : ''}
      ${t.deliverables ? `<dt>Deliverables</dt><dd>${esc(t.deliverables)}</dd>` : ''}
      ${t.acceptance_criteria ? `<dt>Acceptance</dt><dd>${esc(t.acceptance_criteria)}</dd>` : ''}
      ${t.blocked_reason ? `<dt>Blocked because</dt><dd>${esc(t.blocked_reason)}</dd>` : ''}
    </dl>
    <div class="row">${actions.map(([s, l, k]) => `<button type="button" class="btn sm ${k}" data-to="${s}" ${needsEvidence(s) ? 'disabled title="Add evidence first"' : ''}>${esc(l)}</button>`).join('')}
      ${mine && !['verified', 'approved', 'live'].includes(st) ? '<button type="button" class="btn sm bad" id="decline">Decline task</button>' : ''}
      ${isMgrHere ? '<button type="button" class="btn sm" id="reassign">Reassign</button>' : ''}</div>
    ${ceoLeavesReview(t.department_id) && ['submitted', 'verified', 'approved'].includes(st) ? `<div class="notice info small" style="margin:10px 0">Reviewed by ${esc(memberName(deptManager(t.department_id)))}. The result reaches you in the <a href="#/reports">daily report</a>.</div>` : ''}
    ${actions.some(([s]) => needsEvidence(s)) ? '<p class="small muted">Verifying needs evidence: an output file, a check result or a live link.</p>' : ''}
    ${st === 'in_progress' ? `<div class="section-label">Progress</div><div class="row"><input type="range" id="prog" min="0" max="100" step="10" value="${t.progress_pct}" style="flex:1" ${canWork ? '' : 'disabled'}><b id="progVal" style="width:44px;text-align:right">${t.progress_pct}%</b>${canWork ? '<button type="button" class="btn sm" id="progSave">Save</button>' : ''}</div>` : ''}
    ${t.score_quality != null ? `<div class="section-label">Scores</div><div class="score-row"><div><small>Quality</small><b>${t.score_quality} ★</b></div><div><small>Effort</small><b>${t.score_effort} ★</b></div><div><small>On time</small><b>${t.score_on_time != null ? t.score_on_time + ' ★' : '—'}</b></div><div><small>Overall</small><b>${fmtScore(t.score_overall)}</b></div></div>${t.score_comment ? `<p class="small">“${esc(t.score_comment)}” <span class="muted">· ${esc(memberName(t.scored_by_member_id))}</span></p>` : ''}` : ''}
    ${t.handoff_from_task_id ? `<div class="notice info small" style="margin:10px 0">🔁 Handed over automatically by the work route. <a href="#" data-src="${t.handoff_from_task_id}">Open the previous step</a></div>` : ''}
    ${tfiles.length ? `<div class="section-label">Input files (${tfiles.length})</div>${tfiles.map(f => `<div class="item" style="flex-direction:column;align-items:stretch;gap:6px"><div class="row"><span class="title grow">📄 ${esc(f.name)}</span>${f.external_url ? `<a class="btn sm" href="${esc(f.external_url)}" target="_blank" rel="noopener">Open ↗</a>` : ''}${f.content ? `<button type="button" class="btn sm" data-fview="${f.id}">Read</button>` : ''}</div><div class="doc-text" id="tf-${f.id}" hidden>${esc(f.content || '')}</div></div>`).join('')}` : ''}
    ${outputs.length ? `<div class="section-label">Agent output</div>${outputs.map(o => `<div class="card" style="background:#fbfaff;margin-bottom:8px">${o.title ? `<b>${esc(o.title)}</b><br>` : ''}<div class="small muted" style="margin-bottom:6px">${esc(memberName(o.member_id))} · ${fmtTime(o.created_at)}</div><div style="white-space:pre-wrap;max-height:360px;overflow:auto">${esc(o.content)}</div></div>`).join('')}` : ''}
    <div class="section-label">Evidence (${evidence.length})</div>
    <div class="list">${evidence.map(e => `<div class="item"><span class="pill accent">${esc(label(e.evidence_type))}</span><div class="grow">${esc(e.summary || '')} ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">Open link ↗</a>` : ''}</div><span class="small muted">${fmtTime(e.created_at)}</span></div>`).join('') || '<div class="small muted">No evidence yet.</div>'}</div>
    <button type="button" class="btn sm" id="addEv" style="margin-top:8px">+ Add evidence</button>
    ${declines.length ? `<div class="section-label">Declines</div>${declines.map(d => `<div class="small">${esc(memberName(d.member_id))}: ${esc(d.reason || 'no reason given')} · ${fmtTime(d.created_at)}</div>`).join('')}` : ''}
    <div class="section-label">History</div>
    ${history.map(h => `<div class="small muted">${fmtTime(h.created_at)} · ${h.from_status ? esc(label(h.from_status)) + ' → ' : ''}<b>${esc(label(h.to_status))}</b></div>`).join('')}
  `, { wide: true });

  const done = () => { m.close(); rerender(); };
  $$('[data-fview]', m.wrap).forEach(b => b.onclick = () => { const d = $('#tf-' + b.dataset.fview, m.wrap); d.hidden = !d.hidden; b.textContent = d.hidden ? 'Read' : 'Hide'; });
  const srcLink = $('[data-src]', m.wrap); if (srcLink) srcLink.onclick = e => { e.preventDefault(); m.close(); openTask(srcLink.dataset.src); };
  const pr = $('#prog', m.wrap);
  if (pr) { pr.oninput = () => $('#progVal', m.wrap).textContent = pr.value + '%'; const ps = $('#progSave', m.wrap); if (ps) ps.onclick = async () => { await run(sb.from('gg_tasks').update({ progress_pct: Number(pr.value) }).eq('id', id)); toast('Progress saved'); done(); }; }
  $$('[data-to]', m.wrap).forEach(b => b.onclick = async () => {
    const to = b.dataset.to;
    if (to === 'in_progress' && st === 'planned' && !agentTask) { m.close(); startModal(t); return; }
    if (to === 'verified') { m.close(); scoreModal(t); return; }
    if (to === 'blocked') {
      modal('Why is it blocked?', fields([{ name: 'reason', label: 'Reason', type: 'textarea', required: true }]), {
        onSubmit: async v => { await run(sb.from('gg_tasks').update({ status: 'blocked', blocked_reason: v.reason }).eq('id', id)); toast('Marked blocked'); done(); }
      });
      return;
    }
    await run(sb.from('gg_tasks').update({ status: to, ...(to === 'in_progress' ? { blocked_reason: null } : {}) }).eq('id', id));
    toast('Status: ' + label(to)); done();
  });
  $('#addEv', m.wrap).onclick = () => modal('Add evidence', fields([
    { name: 'evidence_type', label: 'Type', type: 'select', options: choices(['output_file', 'check_result', 'live_link', 'note']), value: 'output_file', empty: false },
    { name: 'url', label: 'Link', type: 'url', placeholder: 'https://…' },
    { name: 'summary', label: 'Summary', type: 'textarea', required: true },
  ]), { onSubmit: async v => { await run(sb.from('gg_task_evidence').insert({ ...v, task_id: id })); toast('Evidence added'); m.close(); openTask(id); } });
  const dc = $('#decline', m.wrap);
  if (dc) dc.onclick = () => modal('Decline this task', fields([{ name: 'reason', label: 'Reason', type: 'textarea', required: true, hint: 'Your manager and the Executive Assistant will be notified' }]), {
    submitLabel: 'Decline', onSubmit: async v => { await run(sb.from('gg_task_declines').insert({ task_id: id, member_id: myId(), reason: v.reason })); toast('Declined. Your manager has been notified.'); done(); }
  });
  const ra = $('#reassign', m.wrap);
  if (ra) ra.onclick = () => modal('Reassign task', fields([
    { name: 'assignee_member_id', label: 'Assign to', type: 'select', options: activeMembers().map(x => ({ value: x.id, label: x.full_name })), value: t.assignee_member_id, required: true },
    { name: 'assignment_reason', label: 'Why', value: t.assignment_reason },
  ]), { onSubmit: async v => { await run(sb.from('gg_tasks').update(v).eq('id', id)); toast('Reassigned'); done(); } });
}

/* ================= APPROVALS ================= */
const needsMe = a => isCEO() ? (a.approver_level === 'ceo' || a.escalated) : (a.approver_level === 'manager' && isMgr());
const withWhom = a => a.approver_level === 'ceo' ? 'You (CEO decision)' : a.escalated ? 'You — no manager yet' : (memberName(S.core.seats.filter(x => S.core.role[x.role_id]?.is_manager && S.core.role[x.role_id]?.department_id === a.department_id).map(x => x.member_id)[0]) + ' (manager)');
function approvalRow(a) {
  return `<div class="item" ${a.related_type === 'task' && a.related_id ? `data-appr-related="${a.related_id}"` : ''}><div class="grow"><div class="title">${esc(a.title)}</div>
    <div class="small muted">${esc(label(a.approval_type))}${a.amount != null ? ' · <b>' + inr(a.amount) + '</b>' : ''} · from ${esc(memberName(a.requested_by_member_id))} · ${fmtTime(a.created_at)}${a.details?.note ? ' · ' + esc(a.details.note) : ''}</div>
    <div class="small" style="margin-top:3px">${a.department_id ? esc(deptName(a.department_id)) + ' · ' : ''}${a.escalated && a.status === 'pending' ? '<span class="pill warn">No manager yet</span>' : a.status === 'pending' && !needsMe(a) ? '<span class="muted">With ' + esc(withWhom(a)) + '</span>' : ''}</div></div>
    ${a.status === 'pending' && needsMe(a) ? `<button class="btn sm good" data-appr="${a.id}" data-to="approved">Approve</button><button class="btn sm" data-appr="${a.id}" data-to="needs_info">Ask why</button><button class="btn sm bad" data-appr="${a.id}" data-to="rejected">Reject</button>` : pill(a.status)}</div>`;
}
function wireApprovalRows(el) {
  $$('[data-appr]', el).forEach(b => b.onclick = () => {
    const to = b.dataset.to;
    const decide = async note => {
      const a = await run(sb.from('gg_approvals').update({ status: to, decided_by_user: S.session.user.id, decided_at: new Date().toISOString(), decision_note: note || null }).eq('id', b.dataset.appr).select().single());
      if (to === 'approved' && a.related_type === 'purchase_order' && a.related_id) await run(sb.from('gg_purchase_orders').update({ status: 'approved' }).eq('id', a.related_id));
      if (to === 'approved' && a.related_type === 'supplier' && a.related_id) await run(sb.from('gg_suppliers').update({ status: 'active' }).eq('id', a.related_id));
      if (a.related_type === 'task' && a.related_id) {
        // approving a task is done through the scoring window (Quality + Effort)
        if (to === 'rejected') await run(sb.from('gg_tasks').update({ status: 'in_progress', blocked_reason: null }).eq('id', a.related_id));
        if (to !== 'approved' && note) await sb.from('gg_task_evidence').insert({ task_id: a.related_id, evidence_type: 'note', summary: (to === 'rejected' ? 'CEO rejected: ' : 'CEO asked: ') + note });
      }
      toast(label(to)); rerender();
    };
    if (to === 'approved') {
      const ap = b.closest('[data-appr-related]');
      if (ap && ap.dataset.apprRelated) {
        return (async () => {
          const t = await run(sb.from('gg_tasks').select('*').eq('id', ap.dataset.apprRelated).single());
          if (t.status === 'submitted') return scoreModal(t, async () => { await run(sb.from('gg_approvals').update({ status: 'approved', decided_by_user: S.session.user.id, decided_at: new Date().toISOString() }).eq('id', b.dataset.appr)); });
          return decide();
        })();
      }
      return decide();
    }
    modal(to === 'rejected' ? 'Reject' : 'Ask for more information', fields([{ name: 'note', label: to === 'rejected' ? 'Reason' : 'Your question', type: 'textarea', required: true }]), { onSubmit: v => decide(v.note) });
  });
}
ROUTES.approvals = async el => {
  const tab = sessionStorage.getItem('ggApprTab') || 'pending';
  let q = sb.from('gg_approvals').select('*').order('created_at', { ascending: false }).limit(200);
  if (tab === 'pending' || tab === 'managers') q = q.in('status', ['pending', 'needs_info']);
  let list = await run(q);
  if (tab === 'pending') list = list.filter(a => a.status === 'needs_info' || needsMe(a));
  if (tab === 'managers') list = list.filter(a => a.status === 'pending' && !needsMe(a));
  el.innerHTML = `${head('Approvals', '', isMgr() ? '<button class="btn primary" id="newA">+ Request approval</button>' : '')}
  <div class="tabs" style="margin-bottom:14px"><button data-tab="pending" class="${tab === 'pending' ? 'on' : ''}">Waiting for you</button>${isCEO() ? `<button data-tab="managers" class="${tab === 'managers' ? 'on' : ''}">With managers</button>` : ''}<button data-tab="all" class="${tab === 'all' ? 'on' : ''}">All</button></div>
  ${isCEO() ? `<div class="notice info small" style="margin-bottom:12px">${tab === 'managers' ? 'Department managers approve and score their own team’s work. This list is for viewing only.' : 'Only CEO decisions come here: purchase orders, budgets, hiring, new agents, seats and skills — plus work from departments that have no manager yet.'}</div>` : ''}
  <div class="card"><div class="list">${list.length ? list.map(approvalRow).join('') : '<div class="empty">Nothing here.</div>'}</div></div>`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { sessionStorage.setItem('ggApprTab', b.dataset.tab); rerender(); });
  wireApprovalRows(el);
  const n = $('#newA', el);
  if (n) n.onclick = () => modal('Request approval', fields([
    { name: 'title', label: 'What needs approval', required: true },
    { name: 'approval_type', label: 'Type', type: 'select', options: choices(['spend', 'publish', 'price_change', 'delete_listing', 'new_agent', 'new_role', 'new_department', 'advance_payment', 'ad_budget', 'plan', 'other']), value: 'spend', empty: false },
    { name: 'amount', label: 'Amount (₹)', type: 'number', step: '0.01' },
    { name: 'note', label: 'Details', type: 'textarea' },
  ]), {
    submitLabel: 'Send for approval', onSubmit: async v => {
      await run(sb.from('gg_approvals').insert({ title: v.title, approval_type: v.approval_type, amount: v.amount, details: { note: v.note }, requested_by_member_id: myId() }));
      toast('Sent for approval'); rerender();
    }
  });
};

/* ================= DEPARTMENTS ================= */
ROUTES.departments = async el => {
  const tasks = await run(sb.from('gg_tasks').select('department_id,status'));
  el.innerHTML = `${head('Departments', '', isCEO() ? '<button class="btn primary" id="newD">+ Add department</button>' : '')}
  <div class="card"><div class="row" style="margin-bottom:14px"><div class="ai-dot" style="width:26px;height:26px"></div><div><b>Office of the CEO</b> <span class="muted small">· CEO and the Executive AI Assistant</span></div><div style="flex:1"></div><a class="btn sm" href="#/department/${S.core.departments.find(d => d.group_name === 'executive')?.id}">Open</a></div>${deptGroups(tasks)}${S.core.departments.some(d => d.status === 'deactivated') ? `<div class="small muted" style="margin-top:6px">Closed (history kept): ${S.core.departments.filter(d => d.status === 'deactivated').map(d => `<a href="#/department/${d.id}">${esc(d.name)}</a>`).join(', ')}</div>` : ''}</div>`;
  $$('[data-dept]', el).forEach(n => n.onclick = () => location.hash = '#/department/' + n.dataset.dept);
  const nd = $('#newD', el);
  if (nd) nd.onclick = () => modal('Add department', fields([
    { name: 'name', label: 'Name', required: true },
    { name: 'group_name', label: 'Group', type: 'select', options: choices(['product_pipeline', 'growth', 'people', 'other']), value: 'other', empty: false },
    { name: 'description', label: 'What it does', type: 'textarea' },
  ]) + '<p class="small muted">A manager seat is created automatically. Add more seats on the department page.</p>', {
    submitLabel: 'Create', onSubmit: async v => {
      const d = await run(sb.from('gg_departments').insert({ ...v, sort_order: 500 }).select().single());
      const ceoRole = S.core.roles.find(r => r.title === 'CEO');
      await run(sb.from('gg_roles').insert({ department_id: d.id, title: d.name + ' Manager', is_manager: true, status: 'open', reports_to_role_id: ceoRole?.id }));
      toast('Department created'); location.hash = '#/department/' + d.id;
    }
  });
};
ROUTES.department = async (el, id) => {
  const d = S.core.dept[id];
  if (!d) { el.innerHTML = '<div class="card empty">Department not found.</div>'; return; }
  const [rules, kpis, tasks, kpiVals] = await Promise.all([
    run(sb.from('gg_handoff_rules').select('*').eq('active', true)),
    run(sb.from('gg_kpis').select('*').eq('department_id', id).order('name')),
    run(sb.from('gg_tasks').select('*').eq('department_id', id).order('created_at', { ascending: false }).limit(50)),
    run(sb.from('gg_kpi_values').select('*').order('period_start', { ascending: false })),
  ]);
  const roles = S.core.roles.filter(r => r.department_id === id).sort((a, b) => (b.is_manager - a.is_manager) || a.title.localeCompare(b.title));
  el.innerHTML = `${head(d.name, '<a href="#/departments">Departments</a> /', `${isCEO() ? '<button class="btn" id="editD">Edit</button>' : ''}${isPeopleAdmin() ? '<button class="btn" id="addSeat">+ Seat</button>' : ''}${managesDept(id) ? '<button class="btn primary" id="addT">+ Task</button>' : ''}`)}
  <div class="stack">
    <div class="card"><div class="row">${pill(d.status)}<span class="pill">${esc(label(d.group_name))}</span></div><p style="margin:10px 0 0">${esc(d.description || '')}</p></div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>Seats</h2><span class="muted small">A seat is a role; a human or an AI agent fills it</span></div>
        <div class="list">${roles.map(r => {
          const occ = occupantsOf(r.id);
          return `<div class="item"><div class="grow"><div class="title">${esc(r.title)} ${r.is_manager ? '<span class="pill accent">Manager</span>' : ''}${r.is_team_lead ? '<span class="pill info">Team lead</span>' : ''}</div>
            <div class="small muted">${occ.length ? occ.map(m => `<a href="#/member/${m.id}">${esc(m.full_name)}</a>${m.member_type === 'ai_agent' ? ' (AI)' : ''}`).join(', ') : 'Open seat'}</div></div>
            ${isPeopleAdmin() ? `<button class="btn sm" data-fill="${r.id}">${occ.length ? 'Add person' : 'Fill seat'}</button>` : ''}</div>`;
        }).join('') || '<div class="empty">No seats yet.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>KPIs</h2></div>
        <div class="list">${kpis.map(k => { const v = kpiVals.find(x => x.kpi_id === k.id); return `<div class="item"><div class="grow"><div class="title">${esc(k.name)}</div><div class="small muted">${esc(k.definition)}</div></div><b>${v ? esc(v.value) + (k.unit === '%' ? '%' : ' ' + esc(k.unit)) : '—'}</b>${isMgr() ? `<button class="btn sm" data-kpi="${k.id}">Record</button>` : ''}</div>`; }).join('') || '<div class="empty">No KPIs yet.</div>'}</div></div>
    </div>
    ${routeCard(rules, id)}
    <div class="card"><div class="card-head"><h2>Tasks</h2></div><div class="list">${tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">No tasks for this department yet.</div>'}</div></div>
  </div>`;
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
  const at = $('#addT', el); if (at) at.onclick = () => newTask({ department_id: id });
  const as = $('#addSeat', el);
  if (as) as.onclick = () => modal('Add a seat', fields([
    { name: 'title', label: 'Role title', required: true, placeholder: 'e.g. Catalogue Writer' },
    { name: 'job_description', label: 'Job description', type: 'textarea' },
    { name: 'responsibilities', label: 'Responsibilities (one per line)', type: 'textarea' },
    { name: 'kind', label: 'Level', type: 'select', options: [{ value: 'member', label: 'Team member' }, { value: 'lead', label: 'Team lead' }, { value: 'manager', label: 'Manager' }], value: 'member', empty: false },
  ]), {
    onSubmit: async v => {
      const mgr = roles.find(r => r.is_manager);
      await run(sb.from('gg_roles').insert({ department_id: id, title: v.title, job_description: v.job_description, responsibilities: (v.responsibilities || '').split('\n').map(s => s.trim()).filter(Boolean), is_manager: v.kind === 'manager', is_team_lead: v.kind === 'lead', reports_to_role_id: v.kind === 'manager' ? null : mgr?.id || null, status: 'open' }));
      toast('Seat added'); rerender();
    }
  });
  $$('[data-fill]', el).forEach(b => b.onclick = () => fillSeat(S.core.role[b.dataset.fill]));
  $$('[data-kpi]', el).forEach(b => b.onclick = () => modal('Record KPI value', fields([
    { name: 'period_start', label: 'Period start', type: 'date', required: true, value: new Date(new Date().setDate(1)).toISOString().slice(0, 10) },
    { name: 'value', label: 'Value', type: 'number', step: 'any', required: true },
  ]), { onSubmit: async v => { await run(sb.from('gg_kpi_values').upsert({ kpi_id: b.dataset.kpi, ...v }, { onConflict: 'kpi_id,period_start' })); toast('Saved'); rerender(); } }));
  const ed = $('#editD', el);
  if (ed) ed.onclick = () => modal('Edit department', fields([
    { name: 'name', label: 'Name', required: true, value: d.name },
    { name: 'description', label: 'Description', type: 'textarea', value: d.description },
    { name: 'group_name', label: 'Group', type: 'select', options: choices(['executive', 'product_pipeline', 'growth', 'people', 'other']), value: d.group_name, empty: false },
    { name: 'status', label: 'Status', type: 'select', options: choices(['active', 'paused', 'deactivated']), value: d.status, empty: false, hint: 'Deactivating keeps all history' },
  ]), { onSubmit: async v => { await run(sb.from('gg_departments').update(v).eq('id', id)); toast('Saved'); rerender(); } });
};
function fillSeat(role) {
  modal('Fill seat: ' + role.title, fields([
    { name: 'member_id', label: 'Member', type: 'select', required: true, options: activeMembers().map(m => ({ value: m.id, label: `${m.full_name}${m.member_type === 'ai_agent' ? ' (AI)' : ''}` })) },
  ]) + '<p class="small muted">No one suitable? Add them on the Team page first.</p>', {
    onSubmit: async v => {
      await run(sb.from('gg_role_assignments').insert({ role_id: role.id, member_id: v.member_id }));
      await sb.from('gg_roles').update({ status: 'active' }).eq('id', role.id);
      if (role.is_manager && isCEO()) await sb.from('gg_departments').update({ manager_member_id: v.member_id }).eq('id', role.department_id);
      toast('Seat filled'); rerender();
    }
  });
}

/* ================= TEAM ================= */
function readiness(m, skillsCount) {
  const reasons = [];
  if (m.status === 'deactivated' || m.status === 'paused') return { level: 'bad', reasons: ['Account ' + m.status] };
  if (m.status === 'probation') reasons.push('On probation');
  if (!seatsOf(m.id).length) reasons.push('No seat assigned');
  if (!skillsCount) reasons.push('No skills added');
  if (m.member_type === 'ai_agent' && !m.provider) reasons.push('AI provider not chosen');
  return { level: reasons.length ? 'warn' : 'good', reasons };
}
ROUTES.team = async el => {
  const [skills, tasks] = await Promise.all([
    run(sb.from('gg_member_skills').select('member_id').eq('status', 'active')),
    run(sb.from('gg_tasks').select('assignee_member_id,status').in('status', ['planned', 'in_progress', 'submitted', 'blocked'])),
  ]);
  const f = sessionStorage.getItem('ggTeam') || 'all';
  const list = S.core.members.filter(m => f === 'all' || (f === 'human' ? m.member_type === 'human' : m.member_type === 'ai_agent'));
  el.innerHTML = `${head('Team', '', isPeopleAdmin() ? '<button class="btn primary" id="newM">+ Add employee or agent</button>' : '')}
  <div class="tabs" style="margin-bottom:14px">${[['all', 'Everyone'], ['human', 'Humans'], ['ai', 'AI agents']].map(([k, t]) => `<button data-f="${k}" class="${f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th></th><th>Name</th><th>Seat</th><th>Department</th><th>Status</th><th>Activity</th><th>Open tasks</th><th>Ready</th></tr></thead><tbody>
  ${list.map(m => {
    const r = readiness(m, skills.filter(s => s.member_id === m.id).length);
    const seats = seatsOf(m.id);
    return `<tr class="clickable" data-m="${m.id}"><td>${avatar(m)}</td><td><b>${esc(m.full_name)}</b><div class="small muted">${m.member_type === 'ai_agent' ? 'AI agent' + (m.provider ? ' · ' + esc(m.provider) : '') : 'Human'}</div></td>
      <td>${seats.map(s => esc(s.title)).join(', ') || '<span class="muted">—</span>'}</td><td>${esc(deptOfMember(m.id)?.name || '—')}</td><td>${pill(m.status)}</td><td>${pill(m.activity_status)}</td>
      <td>${tasks.filter(t => t.assignee_member_id === m.id).length}</td><td><span class="dot ${r.level}" title="${esc(r.reasons.join(', ') || 'Ready')}"></span></td></tr>`;
  }).join('') || '<tr><td colspan="8" class="empty">No one here yet.</td></tr>'}
  </tbody></table></div></div>`;
  $$('[data-f]', el).forEach(b => b.onclick = () => { sessionStorage.setItem('ggTeam', b.dataset.f); rerender(); });
  $$('[data-m]', el).forEach(r => r.onclick = () => location.hash = '#/member/' + r.dataset.m);
  const nm = $('#newM', el); if (nm) nm.onclick = () => memberForm();
};
function memberForm(m) {
  const humans = S.core.members.filter(x => x.member_type === 'human' && x.status !== 'deactivated');
  modal(m ? 'Edit ' + m.full_name : 'Add employee or AI agent', fields([
    { name: 'full_name', label: 'Name', required: true, value: m?.full_name, placeholder: 'e.g. Priya Sharma, or Catalogue Writer Agent 1' },
    { name: 'member_type', label: 'Type', type: 'select', options: [{ value: 'human', label: 'Human employee' }, { value: 'ai_agent', label: 'AI agent' }], value: m?.member_type || 'human', empty: false },
    { name: 'provider', label: 'AI provider (agents only)', type: 'select', options: choices(['claude', 'gemini', 'openai', 'other']), value: m?.provider, empty: 'Not chosen / human' },
    { name: 'model', label: 'Model (agents only)', value: m?.model },
    { name: 'accountable_member_id', label: 'Human who answers for this agent', type: 'select', options: opts(humans, 'full_name'), value: m?.accountable_member_id, hint: 'Every AI agent needs a responsible human' },
    { name: 'email', label: 'Email (humans)', type: 'email', value: m?.email },
    { name: 'status', label: 'Status', type: 'select', options: choices(['probation', 'active', 'paused', 'deactivated']), value: m?.status || 'active', empty: false, hint: 'New AI agents usually start on probation' },
    { name: 'notes', label: 'Instructions / notes', type: 'textarea', value: m?.notes },
  ]), {
    onSubmit: async v => {
      if (v.member_type === 'human') { v.provider = null; v.model = null; }
      if (v.member_type === 'ai_agent' && !v.accountable_member_id) { toast('Choose the human who answers for this agent', 'err'); return false; }
      if (m) { await run(sb.from('gg_members').update(v).eq('id', m.id)); toast('Saved'); rerender(); return; }
      const x = await run(sb.from('gg_members').insert(v).select().single());
      if (v.member_type === 'ai_agent' && v.status === 'probation') await sb.from('gg_agent_probation').insert({ member_id: x.id });
      toast('Added'); location.hash = '#/member/' + x.id;
    }
  });
}
ROUTES.member = async (el, id) => {
  const m = S.core.member[id];
  if (!m) { el.innerHTML = '<div class="card empty">Member not found.</div>'; return; }
  const [mskills, allSkills, tasks, access, folders, repos, probation] = await Promise.all([
    run(sb.from('gg_member_skills').select('*').eq('member_id', id)),
    run(sb.from('gg_skills').select('*').order('name')),
    run(sb.from('gg_tasks').select('*').eq('assignee_member_id', id).order('created_at', { ascending: false }).limit(30)),
    run(sb.from('gg_resource_access').select('*').eq('grantee_type', 'member').eq('grantee_id', id)),
    run(sb.from('gg_folders').select('*').order('name')),
    run(sb.from('gg_repositories').select('*').order('name')),
    run(sb.from('gg_agent_probation').select('*').eq('member_id', id).order('started_at', { ascending: false })),
  ]);
  const seats = seatsOf(id);
  const roleAccess = seats.length ? await run(sb.from('gg_resource_access').select('*').eq('grantee_type', 'role').in('grantee_id', seats.map(s => s.id))) : [];
  const r = readiness(m, mskills.filter(s => s.status === 'active').length);
  const skillName = sid => allSkills.find(s => s.id === sid)?.name || '?';
  const resName = a => a.resource_type === 'folder' ? (folders.find(f => f.id === a.resource_id)?.name || 'Folder') : a.resource_type === 'repository' ? (repos.find(f => f.id === a.resource_id)?.name || 'Repository') : label(a.resource_type);
  const open = tasks.filter(t => !['verified', 'approved', 'live', 'cancelled'].includes(t.status));
  const items = [];
  if (isPeopleAdmin()) items.push({ label: 'Add skill', run: () => addSkillTo(m, allSkills) }, { label: 'Assign to a seat', run: () => assignSeat(m) });
  if (isCEO()) items.push({ label: 'Give reference folder access', run: () => grantAccess(m, 'folder', folders) }, { label: 'Connect project or repository', run: () => grantAccess(m, 'repository', repos) });
  if (isPeopleAdmin()) items.push({ label: 'Add instructions', run: () => memberForm(m) }, { label: 'Edit profile / status', run: () => memberForm(m) });

  el.innerHTML = `${head(m.full_name, '<a href="#/team">Team</a> /', items.length ? menu('Add resources', items) : '')}
  <div class="stack">
    <div class="card"><div class="row" style="gap:16px">${avatar(m, true)}<div class="grow">
      <div class="row"><h2>${esc(m.full_name)}</h2>${pill(m.status)}${pill(m.activity_status)}</div>
      <div class="muted">${m.member_type === 'ai_agent' ? `AI agent · ${esc(m.provider || 'provider not chosen')}${m.model ? ' · ' + esc(m.model) : ''} · answers to ${esc(memberName(m.accountable_member_id))}` : `Human employee${m.email ? ' · ' + esc(m.email) : ''}`}</div>
      <div class="small" style="margin-top:6px">${seats.length ? seats.map(s => `<b>${esc(s.title)}</b> in ${esc(deptName(s.department_id))}`).join(' · ') : '<span class="muted">No seat yet</span>'}</div></div>
      <div style="text-align:right"><div class="row"><span class="dot ${r.level}"></span><b>${r.level === 'good' ? 'Ready' : r.level === 'warn' ? 'Not fully ready' : 'Blocked'}</b></div><div class="small muted">${esc(r.reasons.join(' · '))}</div></div></div>
      ${m.notes ? `<div class="notice info" style="margin-top:12px">${esc(m.notes)}</div>` : ''}</div>
    <div class="grid g3">
      <div class="card"><div class="card-head"><h2>Skills</h2></div><div class="list">${mskills.map(s => `<div class="item"><div class="grow"><div class="title">${esc(skillName(s.skill_id))}</div></div><span class="pill accent">${esc(label(s.level))}</span>${s.status !== 'active' ? pill(s.status) : ''}</div>`).join('') || '<div class="empty">No skills yet.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Access</h2><span class="muted small">Attached → Accessible → Usable</span></div><div class="list">
        ${[...roleAccess.map(a => ({ ...a, via: 'seat' })), ...access.map(a => ({ ...a, via: 'personal' }))].map(a => `<div class="item"><div class="grow"><div class="title">${esc(resName(a))}</div><div class="small muted">${esc(label(a.resource_type))} · ${esc(label(a.permission_level))} · via ${a.via}${a.expires_at ? ' · until ' + fmtDate(a.expires_at) : ''}</div></div>${pill(a.state)}</div>`).join('') || '<div class="empty">No folders or repositories yet.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Workload</h2></div><div class="stat" style="cursor:default"><div><div class="num">${open.length}</div><div class="muted">open tasks</div></div></div>
        ${probation[0] ? `<div class="section-label">Probation</div><div>${pill(probation[0].status)} <span class="small">${probation[0].tasks_passed} of ${probation[0].tasks_required} test tasks passed</span></div>` : ''}</div>
    </div>
    <div class="card"><div class="card-head"><h2>Tasks</h2></div><div class="list">${tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">No tasks yet.</div>'}</div></div>
  </div>`;
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
};
function addSkillTo(m, allSkills) {
  modal('Add skill to ' + m.full_name, fields([
    { name: 'skill_id', label: 'Existing skill', type: 'select', options: opts(allSkills.filter(s => s.status !== 'deactivated')), empty: '— or create a new one below —' },
    { name: 'new_name', label: 'New skill name', placeholder: 'e.g. Amazon Product Title' },
    { name: 'level', label: 'Level', type: 'select', options: choices(['beginner', 'skilled', 'expert']), value: 'skilled', empty: false },
  ]), {
    onSubmit: async v => {
      let sid = v.skill_id;
      if (!sid && v.new_name) {
        if (!isMgr()) { toast('Only managers can create new skills', 'err'); return false; }
        sid = (await run(sb.from('gg_skills').insert({ name: v.new_name, status: 'draft', owner_member_id: myId() }).select().single())).id;
      }
      if (!sid) { toast('Choose or name a skill', 'err'); return false; }
      await run(sb.from('gg_member_skills').upsert({ member_id: m.id, skill_id: sid, level: v.level, status: 'active' }));
      toast('Skill added'); rerender();
    }
  });
}
function assignSeat(m) {
  modal('Assign ' + m.full_name + ' to a seat', fields([
    { name: 'role_id', label: 'Seat', type: 'select', required: true, options: S.core.roles.filter(r => r.status !== 'deactivated').map(r => ({ value: r.id, label: `${deptName(r.department_id)} · ${r.title}${occupantsOf(r.id).length ? '' : ' (open)'}` })) },
  ]), {
    onSubmit: async v => {
      const role = S.core.role[v.role_id];
      await run(sb.from('gg_role_assignments').insert({ role_id: v.role_id, member_id: m.id }));
      await sb.from('gg_roles').update({ status: 'active' }).eq('id', v.role_id);
      if (role.is_manager && isCEO()) await sb.from('gg_departments').update({ manager_member_id: m.id }).eq('id', role.department_id);
      toast('Seat assigned'); rerender();
    }
  });
}
function grantAccess(m, type, items) {
  if (!items.length) { toast(`Add a ${type === 'folder' ? 'reference folder' : 'repository'} on the Skills & Knowledge page first`, 'err'); return; }
  modal(`Give ${type} access`, fields([
    { name: 'resource_id', label: type === 'folder' ? 'Folder' : 'Repository', type: 'select', required: true, options: opts(items) },
    { name: 'permission_level', label: 'Permission', type: 'select', options: choices(['view', 'use', 'edit', 'publish']), value: 'view', empty: false, hint: 'Publish is never given by default' },
    { name: 'state', label: 'State', type: 'select', options: [{ value: 'attached', label: 'Attached (linked only)' }, { value: 'accessible', label: 'Accessible (can open it)' }, { value: 'usable', label: 'Usable (checked and working)' }], value: 'attached', empty: false },
    { name: 'expires_at', label: 'Access ends (optional)', type: 'date' },
  ]) + '<p class="small muted">Tip: access is usually better given to the seat, so a replacement inherits it.</p>', {
    onSubmit: async v => {
      await run(sb.from('gg_resource_access').upsert({ ...v, resource_type: type, grantee_type: 'member', grantee_id: m.id, granted_by_member_id: myId() }, { onConflict: 'resource_type,resource_id,grantee_type,grantee_id' }));
      toast('Access saved'); rerender();
    }
  });
}

/* ================= SKILLS & KNOWLEDGE ================= */
ROUTES.knowledge = async el => {
  const [skills, holders, folders, repos, access] = await Promise.all([
    run(sb.from('gg_skills').select('*').order('name')),
    run(sb.from('gg_member_skills').select('skill_id').eq('status', 'active')),
    run(sb.from('gg_folders').select('*').order('name')),
    run(sb.from('gg_repositories').select('*').order('name')),
    run(sb.from('gg_resource_access').select('*').eq('resource_type', 'repository')),
  ]);
  const overdue = f => f.review_date && new Date(f.review_date) < new Date();
  el.innerHTML = `${head('Skills & Knowledge')}
  <div class="stack">
    <div class="card"><div class="card-head"><h2>Skills</h2><span class="muted small">A skill = instructions + reference folders + permissions + quality checklist</span><div class="spacer"></div>${isMgr() ? '<button class="btn sm primary" id="newS">+ Skill</button>' : ''}</div>
      <div class="table-wrap"><table><thead><tr><th>Skill</th><th>Department</th><th>Status</th><th>Held by</th><th>Checklist</th></tr></thead><tbody>
      ${skills.map(s => `<tr class="clickable" data-s="${s.id}"><td><b>${esc(s.name)}</b><div class="small muted">${esc(s.description || '')}</div></td><td>${esc(deptName(s.department_id))}</td><td>${pill(s.status)}</td><td>${holders.filter(h => h.skill_id === s.id).length}</td><td>${(s.quality_checklist || []).length} checks</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No skills yet.</td></tr>'}
      </tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>Reference folders</h2><div class="spacer"></div>${isMgr() ? '<button class="btn sm primary" id="newF">+ Folder</button>' : ''}</div>
        <div class="list">${folders.map(f => `<div class="item clickable" data-folder="${f.id}"><div class="grow"><div class="title">📁 ${esc(f.name)}</div><div class="small muted">${esc(deptName(f.department_id))} · owner ${esc(memberName(f.owner_member_id))}${f.review_date ? ' · review ' + fmtDate(f.review_date) : ''}</div></div>${overdue(f) ? '<span class="pill bad">Review overdue</span>' : ''}${pill(f.status)}</div>`).join('') || '<div class="empty">No folders yet. Add SOPs, brand guides, templates and past projects.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Projects & repositories</h2><span class="muted small">Access is given by role</span><div class="spacer"></div>${isCEO() ? '<button class="btn sm primary" id="newR">+ Repository</button>' : ''}</div>
        <div class="list">${repos.map(r => `<div class="item"><div class="grow"><div class="title">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)} ↗</a>` : esc(r.name)}</div><div class="small muted">${esc(r.purpose || '')} · ${esc(deptName(r.department_id))} · ${access.filter(a => a.resource_id === r.id).length} with access${r.latest_activity_at ? ' · active ' + fmtDate(r.latest_activity_at) : ''}</div></div>${pill(r.status)}${isCEO() ? `<button class="btn sm" data-repo="${r.id}">Give a seat access</button>` : ''}</div>`).join('') || '<div class="empty">No repositories connected yet.</div>'}</div></div>
    </div>
  </div>`;
  const ns = $('#newS', el); if (ns) ns.onclick = () => skillForm();
  $$('[data-folder]', el).forEach(n => n.onclick = () => openFolder(folders.find(f => f.id === n.dataset.folder)));
  $$('[data-s]', el).forEach(r => r.onclick = () => skillForm(skills.find(s => s.id === r.dataset.s), folders));
  const nf = $('#newF', el);
  if (nf) nf.onclick = () => modal('New reference folder', fields([
    { name: 'name', label: 'Name', required: true, placeholder: 'e.g. Brand guidelines' },
    { name: 'description', label: 'What is in it', type: 'textarea' },
    { name: 'department_id', label: 'Department', type: 'select', options: opts(S.core.departments), empty: 'Company-wide' },
    { name: 'owner_member_id', label: 'Owner', type: 'select', options: opts(activeMembers(), 'full_name'), value: myId() },
    { name: 'status', label: 'Status', type: 'select', options: choices(['draft', 'approved']), value: 'draft', empty: false },
    { name: 'review_date', label: 'Review by', type: 'date', hint: 'So agents never follow outdated rules' },
  ]), { onSubmit: async v => { await run(sb.from('gg_folders').insert(v)); toast('Folder added'); rerender(); } });
  const nr = $('#newR', el);
  if (nr) nr.onclick = () => modal('Connect a repository or project', fields([
    { name: 'name', label: 'Name', required: true },
    { name: 'url', label: 'Link', type: 'url', placeholder: 'https://github.com/…' },
    { name: 'purpose', label: 'Purpose' },
    { name: 'department_id', label: 'Department', type: 'select', options: opts(S.core.departments) },
  ]), { onSubmit: async v => { await run(sb.from('gg_repositories').insert(v)); toast('Connected'); rerender(); } });
  $$('[data-repo]', el).forEach(b => b.onclick = () => modal('Give a seat access', fields([
    { name: 'grantee_id', label: 'Seat', type: 'select', required: true, options: S.core.roles.map(r => ({ value: r.id, label: `${deptName(r.department_id)} · ${r.title}` })) },
    { name: 'permission_level', label: 'Permission', type: 'select', options: choices(['view', 'use', 'edit', 'publish']), value: 'view', empty: false },
  ]), {
    onSubmit: async v => {
      await run(sb.from('gg_resource_access').upsert({ ...v, resource_type: 'repository', resource_id: b.dataset.repo, grantee_type: 'role', state: 'accessible', granted_by_member_id: myId() }, { onConflict: 'resource_type,resource_id,grantee_type,grantee_id' }));
      toast('Access given to the seat'); rerender();
    }
  }));
};
async function skillForm(s, folders) {
  const linked = s ? await run(sb.from('gg_skill_folders').select('folder_id').eq('skill_id', s.id)) : [];
  const fl = folders || await run(sb.from('gg_folders').select('*').order('name'));
  modal(s ? s.name : 'New skill', fields([
    { name: 'name', label: 'Name', required: true, value: s?.name },
    { name: 'description', label: 'Description', value: s?.description },
    { name: 'department_id', label: 'Department', type: 'select', options: opts(S.core.departments), value: s?.department_id, empty: 'Company-wide (reusable)' },
    { name: 'instructions', label: 'Instructions (the playbook)', type: 'textarea', rows: 5, value: s?.instructions },
    { name: 'checklist', label: 'Quality checklist (one check per line)', type: 'textarea', rows: 4, value: (s?.quality_checklist || []).join('\n') },
    { name: 'status', label: 'Status', type: 'select', options: choices(['draft', 'approved', 'deactivated']), value: s?.status || 'draft', empty: false },
  ]) + (fl.length ? `<div class="field"><span>Reference folders included</span>${fl.map(f => `<label class="row small"><input type="checkbox" name="f_${f.id}" style="width:auto" ${linked.some(l => l.folder_id === f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div>` : ''), {
    wide: true, onSubmit: async v => {
      if (!isMgr()) { toast('Only managers can edit skills', 'err'); return false; }
      const row = { name: v.name, description: v.description, department_id: v.department_id, instructions: v.instructions, status: v.status, quality_checklist: (v.checklist || '').split('\n').map(x => x.trim()).filter(Boolean) };
      const saved = s ? await run(sb.from('gg_skills').update(row).eq('id', s.id).select().single()) : await run(sb.from('gg_skills').insert({ ...row, owner_member_id: myId() }).select().single());
      const chosen = fl.filter(f => v['f_' + f.id]).map(f => f.id);
      await run(sb.from('gg_skill_folders').delete().eq('skill_id', saved.id));
      if (chosen.length) await run(sb.from('gg_skill_folders').insert(chosen.map(folder_id => ({ skill_id: saved.id, folder_id }))));
      toast('Skill saved'); rerender();
    }
  });
}

/* ================= PURCHASE ================= */
const STYLES = { shorts: ['⚡', 'Shorts', '15–60 s vertical'], animation: ['🎨', 'Animation', '1–5 min animated'], inspiration: ['🌅', 'Inspiration', 'calm, uplifting story'], motivation: ['🔥', 'Motivation', 'energetic push'] };
const ORDER_STEPS = ['enquiry', 'in_production', 'ready_for_client', 'delivered', 'paid'];
ROUTES.clients = async el => {
  const [orders, tasks] = await Promise.all([
    run(sb.from('gg_client_orders').select('*').order('created_at', { ascending: false }).limit(200)),
    run(sb.from('gg_tasks').select('id,title,status,assignee_member_id,client_order_id,created_at').not('client_order_id', 'is', null).order('created_at', { ascending: false }).limit(500)),
  ]);
  const can = S.appUser?.app_role === 'ceo' || managesDept(S.core.departments.find(d => d.name === 'Video Editing')?.id);
  const current = o => tasks.find(t => t.client_order_id === o.id && t.status !== 'cancelled');
  const count = st => orders.filter(o => st.includes(o.status)).length;
  const due = orders.filter(o => ['delivered'].includes(o.status)).reduce((a, o) => a + Number(o.quoted_price || 0), 0);
  el.innerHTML = `${head('Client Orders', '', can ? '<button class="btn primary" id="newOrder">+ New order</button>' : '')}
  <div class="notice info" style="margin-bottom:16px">Paid video work for outside clients. You talk to the client, agree the price and send the finished video. Agents only write, plan and check — they never contact clients or take payments.</div>
  <div class="order-stats">
    <div class="card stat" style="cursor:default"><div><div class="num">${count(['enquiry'])}</div><div class="muted">Enquiries</div></div></div>
    <div class="card stat" style="cursor:default"><div><div class="num">${count(['in_production', 'revisions'])}</div><div class="muted">In production</div></div></div>
    <div class="card stat" style="cursor:default"><div><div class="num">${count(['ready_for_client'])}</div><div class="muted">Ready to send</div></div></div>
    <div class="card stat" style="cursor:default"><div><div class="num">${inr(due)}</div><div class="muted">Delivered, not paid yet</div></div></div>
  </div>
  <div class="card"><div class="list">${orders.length ? orders.map(o => {
    const st = STYLES[o.style] || ['', o.style, '']; const ct = current(o);
    const late = o.deadline && !['delivered', 'paid', 'cancelled'].includes(o.status) && new Date(o.deadline + 'T18:00:00+05:30') < new Date();
    return `<div class="item order-item" style="align-items:flex-start">
      <div class="style-ic">${st[0]}</div>
      <div class="grow">
        <div class="row" style="gap:8px;flex-wrap:wrap"><span class="title">${esc(o.client_name)}</span>${pill(o.status)}${late ? '<span class="pill bad">Late</span>' : ''}${o.revision_count ? `<span class="pill">${o.revision_count} revision${o.revision_count > 1 ? 's' : ''}</span>` : ''}</div>
        <div class="small muted">${esc(o.order_no)} · ${esc(st[1])} · ${esc(o.length_text || st[2])} · ${esc(o.language)} · due ${fmtDate(o.deadline)}</div>
        <div class="small" style="margin-top:4px">${esc(o.brief.length > 160 ? o.brief.slice(0, 160) + '…' : o.brief)}</div>
        ${ct ? `<div class="small" style="margin-top:6px">Now: <a href="#" data-otask="${ct.id}">${esc(ct.title.split(':')[0])}</a> · ${esc(memberName(ct.assignee_member_id) || 'no one in seat')} · ${pill(ct.status)}</div>` : ''}
        ${o.delivery_link ? `<div class="small" style="margin-top:4px">Sent: <a href="${esc(o.delivery_link)}" target="_blank" rel="noopener">video link ↗</a></div>` : ''}
        <div class="order-steps">${ORDER_STEPS.map(x => `<span class="${ORDER_STEPS.indexOf(x) <= ORDER_STEPS.indexOf(o.status === 'revisions' ? 'in_production' : o.status) ? 'done' : ''}">${esc(label(x))}</span>`).join('')}</div>
      </div>
      <div style="text-align:right;min-width:120px"><b>${o.quoted_price != null ? inr(o.quoted_price) : '—'}</b>
        ${can ? `<div class="row" style="gap:6px;justify-content:flex-end;margin-top:8px;flex-wrap:wrap">
          ${o.status === 'enquiry' ? `<button class="btn sm primary" data-ostart="${o.id}">Start production</button>` : ''}
          ${o.status === 'ready_for_client' ? `<button class="btn sm primary" data-odeliver="${o.id}">Mark sent</button>` : ''}
          ${['ready_for_client', 'delivered'].includes(o.status) ? `<button class="btn sm" data-orev="${o.id}">Client wants changes</button>` : ''}
          ${o.status === 'delivered' ? `<button class="btn sm primary" data-opaid="${o.id}">Mark paid</button>` : ''}
          ${!['paid', 'cancelled'].includes(o.status) ? `<button class="btn sm ghost" data-oedit="${o.id}">Edit</button>` : ''}
        </div>` : ''}</div>
    </div>`; }).join('') : `<div class="empty">No client orders yet.${can ? ' Press “+ New order” when a client agrees a video job.' : ''}</div>`}</div></div>`;

  const orderForm = (o = {}) => fields([
    { name: 'client_name', label: 'Client name', required: true, value: o.client_name },
    { name: 'client_contact', label: 'Client phone / email', value: o.client_contact, hint: 'Only you and the Video Editing team can see this' },
    { name: 'style', label: 'Video style', type: 'select', required: true, empty: false, value: o.style, options: Object.entries(STYLES).map(([k, v]) => ({ value: k, label: `${v[0]} ${v[1]} — ${v[2]}` })) },
    { name: 'brief', label: 'Brief', type: 'textarea', rows: 5, required: true, value: o.brief, placeholder: 'Who is it for, the main message, offer, what to show, logo/footage from the client, things to avoid…' },
    { name: 'length_text', label: 'Length', value: o.length_text, placeholder: 'e.g. 30 s' },
    { name: 'language', label: 'Language', type: 'select', empty: false, value: o.language || 'Tamil + English mix', options: ['Tamil + English mix', 'Tamil', 'English'].map(v => ({ value: v, label: v })) },
    { name: 'deliverables', label: 'Deliverables', value: o.deliverables, placeholder: 'e.g. 1 vertical reel + 1 square version' },
    { name: 'deadline', label: 'Deadline', type: 'date', value: o.deadline },
    { name: 'quoted_price', label: 'Agreed price (₹)', type: 'number', step: '0.01', min: 0, value: o.quoted_price },
  ]);
  const nb = $('#newOrder', el);
  if (nb) nb.onclick = () => modal('New client order', orderForm() + '<p class="small muted">It is saved as an enquiry. Press “Start production” when the client confirms.</p>', {
    wide: true, submitLabel: 'Save order', onSubmit: async v => {
      await run(sb.from('gg_client_orders').insert({ ...v, quoted_price: v.quoted_price === '' || v.quoted_price == null ? null : Number(v.quoted_price), created_by_member_id: myId() }));
      toast('Order saved'); rerender();
    } });
  $$('[data-oedit]', el).forEach(b => b.onclick = () => { const o = orders.find(x => x.id === b.dataset.oedit);
    modal('Edit order ' + o.order_no, orderForm(o) + '<label class="field"><span>Notes</span><textarea name="notes" rows="3">' + esc(o.notes || '') + '</textarea></label>' + (o.status === 'enquiry' ? '<p class="small"><a href="#" id="cancelOrder" style="color:var(--bad)">Cancel this order</a></p>' : ''), {
      wide: true, onSubmit: async v => { await run(sb.from('gg_client_orders').update({ ...v, quoted_price: v.quoted_price === '' || v.quoted_price == null ? null : Number(v.quoted_price) }).eq('id', o.id)); toast('Order updated'); rerender(); } });
    const c = $('#cancelOrder'); if (c) c.onclick = async e => { e.preventDefault(); await run(sb.from('gg_client_orders').update({ status: 'cancelled' }).eq('id', o.id)); $('.modal-back')?.remove(); toast('Order cancelled'); rerender(); };
  });
  $$('[data-ostart]', el).forEach(b => b.onclick = async () => { b.disabled = true;
    await run(sb.rpc('gg_start_client_order', { p_order: b.dataset.ostart }));
    toast('Production started — the Video Script Writer has the task'); rerender(); });
  $$('[data-odeliver]', el).forEach(b => b.onclick = () => modal('Mark as sent to client', fields([{ name: 'delivery_link', label: 'Link to the video you sent', placeholder: 'Drive / WeTransfer / YouTube unlisted link' }]), {
    submitLabel: 'Mark sent', onSubmit: async v => { await run(sb.from('gg_client_orders').update({ status: 'delivered', delivery_link: v.delivery_link || null }).eq('id', b.dataset.odeliver)); toast('Marked as sent'); rerender(); } }));
  $$('[data-orev]', el).forEach(b => b.onclick = () => modal('Client wants changes', fields([{ name: 'changes', label: 'What does the client want changed?', type: 'textarea', rows: 4, required: true, placeholder: 'Write each change with the time in the video, e.g. 0:12 make the offer text bigger' }]) + '<p class="small muted">A revision task goes to the Video Editor, then QC, then back to you.</p>', {
    submitLabel: 'Send for revision', onSubmit: async v => { await run(sb.rpc('gg_client_order_revision', { p_order: b.dataset.orev, p_changes: v.changes })); toast('Revision task created'); rerender(); } }));
  $$('[data-opaid]', el).forEach(b => b.onclick = async () => { await run(sb.from('gg_client_orders').update({ status: 'paid' }).eq('id', b.dataset.opaid)); toast('Marked as paid'); rerender(); });
  $$('[data-otask]', el).forEach(a => a.onclick = e => { e.preventDefault(); openTask(a.dataset.otask); });
};

ROUTES.purchase = async el => {
  const [suppliers, quotes, pos, lines, receipts] = await Promise.all([
    run(sb.from('gg_suppliers').select('*').order('name')),
    run(sb.from('gg_quotes').select('*').order('created_at', { ascending: false }).limit(100)),
    run(sb.from('gg_purchase_orders').select('*').order('created_at', { ascending: false }).limit(100)),
    run(sb.from('gg_po_lines').select('*')),
    run(sb.from('gg_goods_receipts').select('*')),
  ]);
  const sup = id => suppliers.find(s => s.id === id)?.name || '—';
  el.innerHTML = `${head('Purchase', '', isMgr() ? '<button class="btn" id="newSup">+ Supplier</button><button class="btn" id="newQ">+ Quote</button><button class="btn primary" id="newPO">+ Purchase order</button>' : '')}
  <div class="notice info" style="margin-bottom:16px">Every purchase order needs your approval. Only supplier quotes (not web estimates) can go on a PO, and the person who requested a purchase can't confirm its delivery.</div>
  <div class="stack">
    <div class="card"><div class="card-head"><h2>Purchase orders</h2></div><div class="table-wrap"><table><thead><tr><th>PO</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th>Requested by</th><th></th></tr></thead><tbody>
    ${pos.map(p => { const ls = lines.filter(l => l.po_id === p.id); const rc = receipts.filter(r => r.po_id === p.id); return `<tr><td><b>${esc(p.po_number || p.id.slice(0, 8))}</b><div class="small muted">${fmtDate(p.created_at)}</div></td><td>${esc(sup(p.supplier_id))}</td><td class="small">${ls.map(l => `${esc(l.item_name)} × ${l.quantity}`).join('<br>')}</td><td>${inr(p.total_amount)}</td><td>${pill(p.status)}</td><td>${esc(memberName(p.requested_by_member_id))}</td>
      <td>${isMgr() && ['approved', 'sent', 'partially_received'].includes(p.status) ? `<button class="btn sm" data-recv="${p.id}">Record delivery</button>` : ''}${rc.length ? `<div class="small muted">${rc.length} delivery check(s)</div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No purchase orders yet.</td></tr>'}
    </tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>Suppliers</h2></div><div class="list">${suppliers.map(s => `<div class="item"><div class="grow"><div class="title">${esc(s.name)}</div><div class="small muted">${esc([s.contact_name, s.phone, s.payment_terms, s.lead_time_days ? s.lead_time_days + ' days lead time' : ''].filter(Boolean).join(' · '))}${s.on_time_pct != null ? ` · ${s.on_time_pct}% on time` : ''}</div></div>${pill(s.status)}${isCEO() && s.status === 'pending_approval' ? `<button class="btn sm good" data-sup="${s.id}">Approve</button>` : ''}</div>`).join('') || '<div class="empty">No suppliers yet.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Quotes</h2></div><div class="list">${quotes.map(q => `<div class="item"><div class="grow"><div class="title">${esc(q.item_name)}</div><div class="small muted">${esc(sup(q.supplier_id))}${q.moq ? ' · MOQ ' + q.moq : ''}${q.lead_time_days ? ' · ' + q.lead_time_days + ' days' : ''}</div></div><b>${inr(q.unit_price)}</b>${pill(q.price_source)}</div>`).join('') || '<div class="empty">No quotes yet.</div>'}</div></div>
    </div>
  </div>`;
  const ns = $('#newSup', el);
  if (ns) ns.onclick = () => modal('New supplier', `<div class="two">${fields([
    { name: 'name', label: 'Name', required: true }, { name: 'contact_name', label: 'Contact person' }, { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'gstin', label: 'GSTIN' }, { name: 'payment_terms', label: 'Payment terms' }, { name: 'lead_time_days', label: 'Lead time (days)', type: 'number' }, { name: 'moq_notes', label: 'MOQ notes' },
  ])}</div>${field({ name: 'address', label: 'Address', type: 'textarea', rows: 2 })}<p class="small muted">New suppliers need CEO approval before use.</p>`, {
    wide: true, onSubmit: async v => {
      const s = await run(sb.from('gg_suppliers').insert({ ...v, status: isCEO() ? 'active' : 'pending_approval' }).select().single());
      if (!isCEO()) await run(sb.from('gg_approvals').insert({ approval_type: 'new_supplier', title: 'New supplier: ' + s.name, related_type: 'supplier', related_id: s.id, requested_by_member_id: myId() }));
      toast(isCEO() ? 'Supplier added' : 'Supplier sent for approval'); rerender();
    }
  });
  $$('[data-sup]', el).forEach(b => b.onclick = async () => { await run(sb.from('gg_suppliers').update({ status: 'active' }).eq('id', b.dataset.sup)); toast('Supplier approved'); rerender(); });
  const nq = $('#newQ', el);
  if (nq) nq.onclick = () => modal('New quote', fields([
    { name: 'supplier_id', label: 'Supplier', type: 'select', required: true, options: opts(suppliers) },
    { name: 'item_name', label: 'Item', required: true },
    { name: 'unit_price', label: 'Unit price (₹)', type: 'number', step: '0.01', required: true },
    { name: 'price_source', label: 'Where the price came from', type: 'select', options: [{ value: 'quoted_supplier', label: 'Quoted by the supplier' }, { value: 'estimated_web', label: 'Estimated from the web' }], value: 'quoted_supplier', empty: false },
    { name: 'moq', label: 'MOQ', type: 'number' }, { name: 'lead_time_days', label: 'Lead time (days)', type: 'number' }, { name: 'valid_until', label: 'Valid until', type: 'date' },
  ]), { onSubmit: async v => { await run(sb.from('gg_quotes').insert(v)); toast('Quote saved'); rerender(); } });
  const np = $('#newPO', el);
  if (np) np.onclick = () => {
    const active = suppliers.filter(s => s.status === 'active');
    if (!active.length) { toast('Add and approve a supplier first', 'err'); return; }
    const qOpts = quotes.filter(q => q.price_source === 'quoted_supplier').map(q => ({ value: q.id, label: `${q.item_name} · ${sup(q.supplier_id)} · ${inr(q.unit_price)}` }));
    modal('New purchase order', fields([
      { name: 'supplier_id', label: 'Supplier', type: 'select', required: true, options: opts(active) },
      { name: 'quote_id', label: 'Supplier quote', type: 'select', options: qOpts, empty: 'No quote (enter price below)' },
      { name: 'item_name', label: 'Item', hint: 'Filled from the quote if you pick one' },
      { name: 'quantity', label: 'Quantity', type: 'number', step: 'any', required: true, min: 0 },
      { name: 'unit_price', label: 'Unit price (₹)', type: 'number', step: '0.01', hint: 'Filled from the quote if you pick one' },
      { name: 'expected_date', label: 'Expected delivery', type: 'date' },
      { name: 'po_number', label: 'PO number', placeholder: 'e.g. PO-2026-001' },
    ]) + '<p class="small muted">This goes to your decision inbox for approval.</p>', {
      submitLabel: 'Send for approval', onSubmit: async v => {
        const q = quotes.find(x => x.id === v.quote_id);
        const item = q?.item_name || v.item_name, price = q ? q.unit_price : v.unit_price;
        if (!item || price == null) { toast('Pick a quote or enter item and price', 'err'); return false; }
        const po = await run(sb.from('gg_purchase_orders').insert({ supplier_id: v.supplier_id, po_number: v.po_number, expected_date: v.expected_date, requested_by_member_id: myId(), status: 'draft' }).select().single());
        await run(sb.from('gg_po_lines').insert({ po_id: po.id, quote_id: q?.id || null, item_name: item, quantity: Number(v.quantity), unit_price: Number(price) }));
        const total = Number(v.quantity) * Number(price);
        const ap = await run(sb.from('gg_approvals').insert({ approval_type: 'purchase_order', title: `PO: ${item} × ${v.quantity} from ${sup(v.supplier_id)}`, amount: total, approver_level: 'ceo', related_type: 'purchase_order', related_id: po.id, requested_by_member_id: myId(), details: { note: q ? 'Supplier quote attached' : 'No quote attached' } }).select().single());
        await run(sb.from('gg_purchase_orders').update({ approval_id: ap.id, status: 'pending_approval' }).eq('id', po.id));
        toast('Purchase order sent for approval'); rerender();
      }
    });
  };
  $$('[data-recv]', el).forEach(b => b.onclick = () => modal('Record delivery check', fields([
    { name: 'received_by_member_id', label: 'Checked by', type: 'select', required: true, options: activeMembers().filter(m => m.member_type === 'human').map(m => ({ value: m.id, label: m.full_name })), value: myId(), hint: 'Must be someone other than the requester' },
    { name: 'quantity_ok', label: 'Quantity OK', type: 'number', step: 'any', required: true },
    { name: 'quantity_rejected', label: 'Quantity rejected', type: 'number', step: 'any', value: 0 },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'complete', label: 'Delivery complete?', type: 'select', options: [{ value: 'received', label: 'Yes, fully received' }, { value: 'partially_received', label: 'Partly received' }], value: 'received', empty: false },
  ]), {
    onSubmit: async v => {
      const { complete, ...rc } = v;
      await run(sb.from('gg_goods_receipts').insert({ ...rc, po_id: b.dataset.recv }));
      await run(sb.from('gg_purchase_orders').update({ status: complete }).eq('id', b.dataset.recv));
      toast('Delivery recorded'); rerender();
    }
  }));
};

/* ================= HR ================= */
ROUTES.hr = async el => {
  const [probation, leaves, openings] = await Promise.all([
    run(sb.from('gg_agent_probation').select('*').order('started_at', { ascending: false })),
    run(sb.from('gg_leave_requests').select('*').order('created_at', { ascending: false }).limit(50)),
    run(sb.from('gg_job_openings').select('*').order('created_at', { ascending: false })),
  ]);
  const openSeats = S.core.roles.filter(r => r.status !== 'deactivated' && !occupantsOf(r.id).length);
  el.innerHTML = `${head('HR', '', `<button class="btn" id="leave">Request leave</button>${isPeopleAdmin() ? '<button class="btn primary" id="newOpen">+ Job opening</button>' : ''}`)}
  <div class="stack">
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>Open seats (${openSeats.length})</h2></div><div class="list">${openSeats.map(r => `<div class="item"><div class="grow"><div class="title">${esc(r.title)}</div><div class="small muted">${esc(deptName(r.department_id))}</div></div>${isPeopleAdmin() ? `<button class="btn sm" data-fill="${r.id}">Fill seat</button>` : ''}</div>`).join('') || '<div class="empty">Every seat is filled.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>AI agents on probation</h2><span class="muted small">Test tasks checked by a human</span></div><div class="list">${probation.map(p => `<div class="item"><div class="grow"><div class="title"><a href="#/member/${p.member_id}">${esc(memberName(p.member_id))}</a></div><div class="small muted">${p.tasks_passed} passed · ${p.tasks_failed} failed · ${p.tasks_required} needed</div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, (p.tasks_passed / p.tasks_required) * 100)}%"></i></div></div>${pill(p.status)}
        ${isPeopleAdmin() && p.status === 'in_progress' ? `<button class="btn sm good" data-pass="${p.id}">+ Pass</button><button class="btn sm bad" data-failp="${p.id}">+ Fail</button>` : ''}</div>`).join('') || '<div class="empty">No agents on probation.</div>'}</div></div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>Leave requests</h2></div><div class="list">${leaves.map(l => `<div class="item"><div class="grow"><div class="title">${esc(memberName(l.member_id))}</div><div class="small muted">${fmtDate(l.start_date)} → ${fmtDate(l.end_date)} · ${esc(label(l.leave_type))}${l.reason ? ' · ' + esc(l.reason) : ''}</div></div>
        ${isHR() && l.status === 'pending' ? `<button class="btn sm good" data-leave="${l.id}" data-to="approved">Approve</button><button class="btn sm bad" data-leave="${l.id}" data-to="rejected">Reject</button>` : pill(l.status)}</div>`).join('') || '<div class="empty">No leave requests.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Job openings</h2><span class="muted small">AI may screen; a human always decides</span></div><div class="list">${openings.map(o => `<div class="item"><div class="grow"><div class="title">${esc(o.title)}</div><div class="small muted">${esc(label(o.opening_type))}${o.role_id ? ' · ' + esc(S.core.role[o.role_id]?.title || '') : ''}</div></div>${pill(o.status)}</div>`).join('') || '<div class="empty">No openings.</div>'}</div></div>
    </div>
    ${isHR() ? '<div class="notice">Salary, attendance details, reviews and candidate data are private to HR and the CEO.</div>' : ''}
  </div>`;
  $$('[data-fill]', el).forEach(b => b.onclick = () => fillSeat(S.core.role[b.dataset.fill]));
  const bump = async (id, col) => {
    const p = probation.find(x => x.id === id);
    const upd = { [col]: p[col] + 1 };
    if (col === 'tasks_passed' && p.tasks_passed + 1 >= p.tasks_required) { upd.status = 'passed'; upd.finished_at = new Date().toISOString(); }
    await run(sb.from('gg_agent_probation').update({ ...upd, checked_by_member_id: myId() }).eq('id', id));
    if (upd.status === 'passed') { await sb.from('gg_members').update({ status: 'active' }).eq('id', p.member_id); toast('Probation passed: agent is now active'); }
    rerender();
  };
  $$('[data-pass]', el).forEach(b => b.onclick = () => bump(b.dataset.pass, 'tasks_passed'));
  $$('[data-failp]', el).forEach(b => b.onclick = () => bump(b.dataset.failp, 'tasks_failed'));
  $$('[data-leave]', el).forEach(b => b.onclick = async () => { await run(sb.from('gg_leave_requests').update({ status: b.dataset.to, decided_by_member_id: myId() }).eq('id', b.dataset.leave)); toast(label(b.dataset.to)); rerender(); });
  $('#leave', el).onclick = () => modal('Request leave', fields([
    { name: 'start_date', label: 'From', type: 'date', required: true }, { name: 'end_date', label: 'To', type: 'date', required: true },
    { name: 'leave_type', label: 'Type', type: 'select', options: choices(['casual', 'sick', 'earned', 'unpaid']), value: 'casual', empty: false }, { name: 'reason', label: 'Reason', type: 'textarea' },
  ]), { onSubmit: async v => { await run(sb.from('gg_leave_requests').insert({ ...v, member_id: myId() })); toast('Leave requested'); rerender(); } });
  const no = $('#newOpen', el);
  if (no) no.onclick = () => modal('New job opening', fields([
    { name: 'title', label: 'Title', required: true },
    { name: 'role_id', label: 'For seat', type: 'select', options: openSeats.map(r => ({ value: r.id, label: `${deptName(r.department_id)} · ${r.title}` })) },
    { name: 'opening_type', label: 'Hiring', type: 'select', options: [{ value: 'human', label: 'A human employee' }, { value: 'ai_agent', label: 'An AI agent' }], value: 'human', empty: false },
    { name: 'description', label: 'Description', type: 'textarea' },
  ]), {
    onSubmit: async v => {
      const o = await run(sb.from('gg_job_openings').insert({ ...v, status: isCEO() ? 'open' : 'pending_approval' }).select().single());
      if (!isCEO()) await run(sb.from('gg_approvals').insert({ approval_type: v.opening_type === 'ai_agent' ? 'new_agent' : 'new_role', title: 'New opening: ' + o.title, related_type: 'job_opening', related_id: o.id, requested_by_member_id: myId() }));
      toast('Opening created'); rerender();
    }
  });
};

/* ================= TEAM OVERVIEW ================= */
function periodRange(p) {
  const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  let from;
  if (p === 'week') { from = new Date(d); from.setDate(d.getDate() - ((d.getDay() + 6) % 7)); }
  else if (p === 'month') from = new Date(d.getFullYear(), d.getMonth(), 1);
  else { from = new Date(d); from.setDate(d.getDate() - 29); }
  return { from, to: d };
}
/* ---------- Daily Reports: managers report, the CEO reads the overview ---------- */
const reportDepts = () => S.core.departments.filter(d => d.status !== 'deactivated' && d.group_name !== 'executive');
const istToday = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const shiftDay = (ymdStr, n) => { const d = new Date(ymdStr + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const REPORT_STATUS = { on_track: ['On track', 'good'], attention: ['Needs attention', 'warn'], off_track: ['Off track', 'bad'] };
ROUTES.reports = async el => {
  const day = sessionStorage.getItem('ggRepDay') || istToday();
  const depts = reportDepts().filter(d => isCEO() || isHR() || S.myDepts.includes(d.id));
  const reports = await run(sb.from('gg_dept_reports').select('*').eq('report_date', day));
  const byDept = Object.fromEntries(reports.map(r => [r.department_id, r]));
  const needs = reports.filter(r => r.needs_ceo);
  const sum = k => reports.reduce((a, r) => a + (r[k] || 0), 0);
  const isToday = day === istToday();
  const dayText = new Date(day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const card = d => {
    const r = byDept[d.id]; const mgr = deptManager(d.id);
    const canWrite = managesDept(d.id) && !ceoLeavesReview(d.id);
    if (!r) return `<div class="card"><div class="card-head"><h2 style="font-size:15px">${esc(d.name)}</h2><div class="spacer"></div><span class="pill">No report yet</span></div>
      <div class="small muted">Manager: ${mgr ? esc(memberName(mgr)) : 'none — fill the manager seat'}</div>
      ${canWrite ? `<button class="btn sm primary" data-write="${d.id}" style="margin-top:10px">Write report</button>` : ''}</div>`;
    const [stTxt, stK] = REPORT_STATUS[r.status] || [label(r.status), ''];
    return `<div class="card"><div class="card-head"><h2 style="font-size:15px">${esc(d.name)}</h2><div class="spacer"></div><span class="pill ${stK}">${stTxt}</span></div>
      <p style="margin:0 0 10px">${esc(r.summary)}</p>
      <div class="row small" style="gap:14px;margin-bottom:8px"><span>✓ <b>${r.done_count}</b> done</span><span>▶ <b>${r.in_progress_count}</b> in progress</span><span style="${r.late_count ? 'color:var(--bad)' : ''}">⏱ <b>${r.late_count}</b> late</span><span style="${r.blocked_count ? 'color:var(--bad)' : ''}">⛔ <b>${r.blocked_count}</b> blocked</span></div>
      ${r.highlights ? `<div class="small"><b>Highlights:</b> ${esc(r.highlights)}</div>` : ''}
      ${r.problems ? `<div class="small" style="margin-top:4px"><b>Problems:</b> ${esc(r.problems)}</div>` : ''}
      ${r.needs_ceo ? `<div class="notice small" style="margin-top:8px"><b>Needs your decision:</b> ${esc(r.needs_ceo)}</div>` : ''}
      <div class="row small muted" style="margin-top:10px">${esc(memberName(r.manager_member_id))} · ${fmtTime(r.created_at)}<div class="spacer"></div><a href="#/department/${d.id}">Details →</a>${canWrite ? ` · <a href="#" data-write="${d.id}">Edit</a>` : ''}</div></div>`;
  };
  el.innerHTML = `${head('Daily Reports', '', `
    <button class="btn" id="prevDay">‹</button><button class="btn ${isToday ? 'primary' : ''}" id="today">Today</button><button class="btn" id="nextDay" ${isToday ? 'disabled' : ''}>›</button>`)}
  <div class="stack">
    <p class="muted" style="margin:0">${esc(dayText)} · Each department manager sends one short report a day. Open a department only when you need the details.</p>
    <div class="grid g4">
      <div class="card stat" style="cursor:default"><div class="ico" style="background:var(--accent-soft)">◉</div><div><div class="num">${reports.length}/${depts.length}</div><div class="muted">Departments reported</div></div></div>
      <div class="card stat" style="cursor:default"><div class="ico" style="background:var(--good-soft)">✓</div><div><div class="num">${sum('done_count')}</div><div class="muted">Tasks done</div></div></div>
      <div class="card stat" style="cursor:default"><div class="ico" style="background:var(--bad-soft)">!</div><div><div class="num">${sum('late_count') + sum('blocked_count')}</div><div class="muted">Late or blocked</div></div></div>
      <div class="card stat ${needs.length ? 'urgent' : ''}" style="cursor:default"><div class="ico" style="background:var(--warn-soft)">⚑</div><div><div class="num">${needs.length}</div><div class="muted">Need your decision</div></div></div>
    </div>
    ${needs.length ? `<div class="card"><div class="card-head"><h2>Needs your decision</h2><div class="spacer"></div><a href="#/approvals" class="small">Approvals →</a></div><div class="list">${needs.map(r => `<div class="item"><div class="grow"><div class="title">${esc(deptName(r.department_id))}</div><div class="small">${esc(r.needs_ceo)}</div></div></div>`).join('')}</div></div>` : ''}
    <div class="grid g2">${depts.map(card).join('') || '<div class="empty">No departments to show.</div>'}</div>
  </div>`;
  const go = d => { sessionStorage.setItem('ggRepDay', d); rerender(); };
  $('#prevDay', el).onclick = () => go(shiftDay(day, -1));
  $('#nextDay', el).onclick = () => go(shiftDay(day, 1));
  $('#today', el).onclick = () => { sessionStorage.removeItem('ggRepDay'); rerender(); };
  $$('[data-write]', el).forEach(b => b.onclick = e => { e.preventDefault(); writeReport(b.dataset.write, day, byDept[b.dataset.write]); });
};
async function writeReport(deptId, day, existing) {
  let r = existing;
  if (!r) {
    const tasks = await run(sb.from('gg_tasks').select('status,planned_finish,completed_at').eq('department_id', deptId).neq('status', 'cancelled'));
    const done = tasks.filter(t => t.completed_at && t.completed_at.slice(0, 10) === day).length;
    r = { status: 'on_track', done_count: done, in_progress_count: tasks.filter(t => t.status === 'in_progress').length,
      late_count: tasks.filter(isLate).length, blocked_count: tasks.filter(t => t.status === 'blocked').length };
  }
  modal(`Daily report · ${deptName(deptId)}`, fields([
    { name: 'status', label: 'How is the department doing?', type: 'select', empty: false, value: r.status, options: Object.entries(REPORT_STATUS).map(([v, [l]]) => ({ value: v, label: l })) },
    { name: 'summary', label: 'Summary for the CEO', type: 'textarea', rows: 3, required: true, value: r.summary || '', hint: '2–3 lines: what the team did today and the result' },
    { name: 'done_count', label: 'Tasks done', type: 'number', value: r.done_count },
    { name: 'in_progress_count', label: 'In progress', type: 'number', value: r.in_progress_count },
    { name: 'late_count', label: 'Late', type: 'number', value: r.late_count },
    { name: 'blocked_count', label: 'Blocked', type: 'number', value: r.blocked_count },
    { name: 'highlights', label: 'Highlights', type: 'textarea', rows: 2, value: r.highlights || '' },
    { name: 'problems', label: 'Problems', type: 'textarea', rows: 2, value: r.problems || '' },
    { name: 'needs_ceo', label: 'Needs the CEO’s decision', type: 'textarea', rows: 2, value: r.needs_ceo || '', hint: 'Leave empty if nothing' },
  ]), { submitLabel: 'Send to CEO', onSubmit: async v => {
    const row = { ...v, department_id: deptId, report_date: day, manager_member_id: myId() };
    ['done_count', 'in_progress_count', 'late_count', 'blocked_count'].forEach(k => row[k] = +row[k] || 0);
    ['highlights', 'problems', 'needs_ceo'].forEach(k => row[k] = row[k] || null);
    await run(sb.from('gg_dept_reports').upsert(row, { onConflict: 'department_id,report_date' }));
    toast('Report sent'); rerender();
  } });
}
const hrs = v => v == null ? '—' : `${Number(v).toFixed(1)} h`;
ROUTES.overview = async el => {
  const seeAll = isCEO() || isHR();
  const allowed = S.core.departments.filter(d => d.status !== 'deactivated' && d.group_name !== 'executive'
    && (seeAll || S.myDepts.includes(d.id) || S.myMemberDepts.includes(d.id)));
  let dept = sessionStorage.getItem('ggOvDept');
  if (dept === null || (dept === '' && !seeAll) || (dept && !allowed.some(d => d.id === dept))) dept = seeAll ? '' : (allowed[0]?.id || '');
  const per = sessionStorage.getItem('ggOvPer') || 'week';
  const { from, to } = periodRange(per);
  const toEnd = new Date(to); toEnd.setDate(toEnd.getDate() + 1);
  const managerView = seeAll || (dept && S.myDepts.includes(dept));

  let q = sb.from('gg_tasks').select('*').neq('status', 'cancelled').lt('created_at', toEnd.toISOString()).or(`completed_at.is.null,completed_at.gte.${from.toISOString()}`);
  if (dept) q = q.eq('department_id', dept);
  if (!managerView) q = q.eq('assignee_member_id', myId());
  let rq = sb.from('gg_recurring_tasks').select('*').order('title');
  if (dept) rq = rq.eq('department_id', dept);
  const [tasks, card, regs, wh] = await Promise.all([
    run(q),
    allowed.length || seeAll ? run(sb.rpc('gg_team_scorecard', { p_dept: dept || null, p_from: ymd(from), p_to: ymd(to) })) : [],
    run(rq),
    run(sb.from('gg_settings').select('value').eq('key', 'working_hours').maybeSingle()),
  ]);
  const doneSet = ['verified', 'approved', 'live'];
  const total = tasks.length, completed = tasks.filter(t => doneSet.includes(t.status)).length, pending = total - completed;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const active = tasks.filter(t => t.status === 'in_progress').sort((a, b) => new Date(a.planned_finish || 8.64e15) - new Date(b.planned_finish || 8.64e15));
  const waiting = tasks.filter(t => ['planned', 'blocked', 'submitted'].includes(t.status));
  const w = wh?.value || { days: [1, 2, 3, 4, 5, 6], start: '09:30', end: '18:30' };
  const whText = `${w.days.map(d => DAYS[d - 1]).join(', ')} · ${w.start}–${w.end}`;
  const rows = card || [];

  el.innerHTML = `${head(managerView ? 'Team Overview' : 'My Work', '', `
    <select id="ovDept" style="width:auto">${seeAll ? `<option value="" ${dept === '' ? 'selected' : ''}>All departments</option>` : ''}${allowed.map(d => `<option value="${d.id}" ${d.id === dept ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
    <div class="tabs">${[['week', 'This week'], ['month', 'This month'], ['30', 'Last 30 days']].map(([k, t]) => `<button data-per="${k}" class="${per === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${managerView && dept && managesDept(dept) ? '<button class="btn primary" id="ovNew">+ New task</button>' : ''}`)}
  <div class="stack">
    <div class="grid g3">
      <div class="card stat" style="cursor:default"><div class="ico" style="background:var(--accent-soft)">☰</div><div><div class="num">${total}</div><div class="muted">Total tasks</div></div></div>
      <div class="card stat" style="cursor:default"><div class="ico" style="background:var(--good-soft)">✓</div><div><div class="num">${completed}</div><div class="muted">Completed</div></div></div>
      <div class="card" style="display:flex;flex-direction:column;justify-content:center">
        <div class="row" style="justify-content:space-between"><div><div class="num" style="font-size:26px;font-weight:700">${pending}</div><div class="muted">Pending</div></div><b style="font-size:20px">${pct}%</b></div>
        <div class="bar" style="height:12px;margin-top:10px"><i style="width:${pct}%;background:var(--good)"></i></div>
        <div class="small muted" style="margin-top:6px">${completed} of ${total} completed</div>
      </div>
    </div>

    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>In progress now</h2><span class="muted small">Progress updated by the manager or the person doing it</span></div>
        <div class="list">${active.length ? active.map(t => `<div class="item clickable" data-task="${t.id}"><div class="grow">
          <div class="row" style="justify-content:space-between"><span class="title">${t.task_type === 'regular' ? '🔁 ' : ''}${esc(t.title)}</span><span class="small"><b>${t.progress_pct}%</b></span></div>
          <div class="small muted">${esc(memberName(t.assignee_member_id))}${t.planned_finish ? ' · finish ' + fmtTime(t.planned_finish) : ''}${isLate(t) ? ' · <span style="color:var(--bad);font-weight:600">late</span>' : ''}</div>
          ${progressBar(t.progress_pct, isLate(t))}</div></div>`).join('') : '<div class="empty">Nothing in progress right now.</div>'}</div></div>
      <div class="card"><div class="card-head"><h2>Waiting</h2><span class="muted small">Not started, blocked or waiting for review</span></div>
        <div class="list">${waiting.length ? waiting.slice(0, 8).map(taskRow).join('') : '<div class="empty">Nothing waiting.</div>'}</div></div>
    </div>

    <div class="card"><div class="card-head"><h2>${managerView ? 'Team performance' : 'My performance'}</h2><div class="spacer"></div><span class="small muted">Working hours: ${esc(whText)}${isCEO() ? ' · <a href="#" id="editWh">Edit</a>' : ''}</span></div>
      <div class="table-wrap"><table><thead><tr><th>Member</th><th>Tasks</th><th>Done</th><th>Pending</th><th>Quality</th><th>Effort</th><th>On time</th><th>On-time %</th><th>Busy</th><th>Idle: no work given</th><th>Idle: work not started</th></tr></thead><tbody>
      ${rows.length ? rows.map(r => {
        const human = r.member_type === 'human';
        const nw = Number(r.idle_no_work_hours || 0), ws = Number(r.idle_waiting_hours || 0);
        return `<tr class="clickable" data-m="${r.member_id}"><td><div class="row">${avatar({ member_type: r.member_type, full_name: r.full_name })}<b>${esc(r.full_name)}</b></div></td>
          <td>${r.total}</td><td>${r.completed}</td><td>${r.pending}</td>
          <td>${fmtScore(r.avg_quality)}</td><td>${fmtScore(r.avg_effort)}</td><td>${fmtScore(r.avg_on_time)}</td><td>${r.on_time_pct == null ? '—' : r.on_time_pct + '%'}</td>
          <td>${human ? hrs(r.busy_hours) : '<span class="muted small">AI</span>'}</td>
          <td>${human ? `<span class="${nw >= 8 ? 'pill warn' : ''}">${hrs(nw)}</span>` : '—'}</td>
          <td>${human ? `<span class="${ws >= 4 ? 'pill bad' : ''}">${hrs(ws)}</span>` : '—'}</td></tr>`;
      }).join('') : '<tr><td colspan="11" class="empty">No members in this view yet.</td></tr>'}
      </tbody></table></div>
      <p class="small muted" style="margin:10px 0 0"><b>Idle: no work given</b> = working hours with no task assigned (a planning issue for the manager). <b>Idle: work not started</b> = the person had tasks but none was in progress. Approved leave is never counted. On time is scored automatically from the planned finish.</p>
    </div>

    ${managerView ? `<div class="card"><div class="card-head"><h2>Regular tasks</h2><span class="muted small">A new copy is created automatically on each due day</span></div>
      <div class="list">${regs.length ? regs.map(r => `<div class="item"><div class="grow"><div class="title">🔁 ${esc(r.title)}</div>
        <div class="small muted">${esc(repeatText(r))} · finish by ${esc(String(r.due_time).slice(0, 5))} · ${r.estimated_hours} h · ${esc(memberName(r.assignee_member_id))}${dept ? '' : ' · ' + esc(deptName(r.department_id))}</div></div>
        ${pill(r.active ? 'active' : 'paused')}${managesDept(r.department_id) ? `<button class="btn sm" data-reg="${r.id}" data-on="${r.active}">${r.active ? 'Pause' : 'Resume'}</button>` : ''}</div>`).join('') : '<div class="empty">No regular tasks yet. Create one with + New task → Regular task.</div>'}</div></div>` : ''}
  </div>`;

  $('#ovDept', el).onchange = e => { sessionStorage.setItem('ggOvDept', e.target.value); rerender(); };
  $$('[data-per]', el).forEach(b => b.onclick = () => { sessionStorage.setItem('ggOvPer', b.dataset.per); rerender(); });
  $$('[data-task]', el).forEach(n => n.onclick = () => openTask(n.dataset.task));
  $$('[data-m]', el).forEach(n => n.onclick = () => location.hash = '#/member/' + n.dataset.m);
  const nb = $('#ovNew', el); if (nb) nb.onclick = () => newTask({ department_id: dept });
  $$('[data-reg]', el).forEach(b => b.onclick = async () => { await run(sb.from('gg_recurring_tasks').update({ active: b.dataset.on !== 'true' }).eq('id', b.dataset.reg)); toast(b.dataset.on === 'true' ? 'Paused' : 'Resumed'); rerender(); });
  const ew = $('#editWh', el);
  if (ew) ew.onclick = e => {
    e.preventDefault();
    modal('Working hours', `<div class="field"><span>Working days</span><div class="row">${DAYS.map((d, i) => `<label class="daypick"><input type="checkbox" name="d_${i + 1}" ${w.days.includes(i + 1) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
      <div class="two">${fields([{ name: 'start', label: 'Start', type: 'time', value: w.start, required: true }, { name: 'end', label: 'End', type: 'time', value: w.end, required: true }])}</div>
      <p class="small muted">Used to count idle time and to create "every working day" regular tasks.</p>`, {
      onSubmit: async v => {
        const days = DAYS.map((_, i) => i + 1).filter(n => v['d_' + n]);
        if (!days.length || v.start >= v.end) { toast('Pick at least one day, and an end after the start', 'err'); return false; }
        await run(sb.from('gg_settings').update({ value: { days, start: v.start, end: v.end, timezone: 'Asia/Kolkata' }, updated_at: new Date().toISOString() }).eq('key', 'working_hours'));
        toast('Working hours saved'); rerender();
      }
    });
  };
};

async function openFolder(f) {
  const [files, links] = await Promise.all([
    run(sb.from('gg_files').select('*').eq('folder_id', f.id).order('name')),
    run(sb.from('gg_skill_folders').select('skill_id').eq('folder_id', f.id)),
  ]);
  const skills = links.length ? await run(sb.from('gg_skills').select('id,name').in('id', links.map(l => l.skill_id))) : [];
  const canEdit = managesDept(f.department_id);
  const m = modal('📁 ' + f.name, `
    <div class="row" style="margin-bottom:8px">${pill(f.status)}<span class="pill">${esc(deptName(f.department_id))}</span>${f.review_date ? `<span class="pill">Review by ${fmtDate(f.review_date)}</span>` : ''}</div>
    <p class="muted" style="margin-top:0">${esc(f.description || '')}</p>
    ${skills.length ? `<p class="small">Used by skills: <b>${skills.map(x => esc(x.name)).join(', ')}</b></p>` : ''}
    ${f.status === 'draft' && canEdit ? '<div class="notice" style="margin-bottom:10px">This folder is a draft. Read the documents, correct anything, then approve it.</div>' : ''}
    <div class="list">${files.map(x => `<div class="item" style="flex-direction:column;align-items:stretch;gap:6px">
      <div class="row"><span class="title grow">📄 ${esc(x.name)}</span>${x.external_url ? `<a class="btn sm" href="${esc(x.external_url)}" target="_blank" rel="noopener">Open ↗</a>` : ''}${x.content ? `<button type="button" class="btn sm" data-view="${x.id}">Read</button>` : ''}${canEdit && x.content ? `<button type="button" class="btn sm" data-edit="${x.id}">Edit</button>` : ''}</div>
      <div class="doc-text" id="doc-${x.id}" hidden>${esc(x.content || '')}</div></div>`).join('') || '<div class="empty">No documents yet.</div>'}</div>
    <div class="row" style="margin-top:12px">${canEdit ? '<button type="button" class="btn sm" id="addDoc">+ Add document</button>' : ''}${canEdit && f.status === 'draft' ? '<button type="button" class="btn sm good" id="approveFolder">Approve folder</button>' : ''}</div>`, { wide: true });
  $$('[data-view]', m.wrap).forEach(b => b.onclick = () => { const d = $('#doc-' + b.dataset.view, m.wrap); d.hidden = !d.hidden; b.textContent = d.hidden ? 'Read' : 'Hide'; });
  const docForm = x => modal(x ? 'Edit: ' + x.name : 'New document', fields([
    { name: 'name', label: 'Title', required: true, value: x?.name },
    { name: 'content', label: 'Text', type: 'textarea', rows: 18, required: true, value: x?.content },
  ]), { wide: true, onSubmit: async v => {
    if (x) await run(sb.from('gg_files').update({ name: v.name, content: v.content }).eq('id', x.id));
    else await run(sb.from('gg_files').insert({ name: v.name, content: v.content, file_kind: 'reference', folder_id: f.id, mime_type: 'text/plain', uploaded_by_member_id: myId() }));
    toast('Saved'); m.close(); openFolder(f);
  } });
  $$('[data-edit]', m.wrap).forEach(b => b.onclick = () => docForm(files.find(x => x.id === b.dataset.edit)));
  const ad = $('#addDoc', m.wrap); if (ad) ad.onclick = () => docForm(null);
  const ap = $('#approveFolder', m.wrap);
  if (ap) ap.onclick = async () => { await run(sb.from('gg_folders').update({ status: 'approved' }).eq('id', f.id)); toast('Folder approved'); m.close(); rerender(); };
}

function routeCard(rules, deptId) {
  const R = S.core.role;
  const short = t => (t || '?').replace("Sandy's World – ", '').replace(' Agent', '');
  const build = scope => {
    const rs = rules.filter(r => r.applies_to === 'all' || r.applies_to === scope);
    const byFrom = {}; rs.forEach(r => { if (!byFrom[r.from_role_id] || r.applies_to !== 'all') byFrom[r.from_role_id] = r; });
    const targets = new Set(Object.values(byFrom).map(r => r.to_role_id));
    return Object.keys(byFrom).filter(f => !targets.has(f)).map(start => {
      const steps = [start]; let cur = start, guard = 0;
      while (byFrom[cur] && guard++ < 15) { steps.push(byFrom[cur].to_role_id); cur = byFrom[cur].to_role_id; }
      return { steps, byFrom, scope };
    });
  };
  const seen = new Set();
  const chains = [...build('client_orders').map(c => ({ ...c, tag: c.steps.some((rid, i) => c.byFrom[rid]?.applies_to === 'client_orders') ? 'Client orders' : '' })), ...build('internal').map(c => ({ ...c, tag: c.steps.some(rid => c.byFrom[rid]?.applies_to === 'internal') ? 'In-house' : '' }))]
    .filter(c => { const k = c.steps.join('>'); if (seen.has(k)) return false; seen.add(k); return c.steps.some(rid => R[rid]?.department_id === deptId); });
  if (!chains.length) return '';
  return `<div class="card"><div class="card-head"><h2>Work route</h2><span class="muted small">Finished work moves to the next seat automatically</span></div>
    ${chains.map(c => `${c.tag ? `<div class="small muted" style="margin:0 0 6px;font-weight:600">${c.tag}</div>` : ''}<div class="route" style="margin-bottom:14px">${c.steps.map((rid, i) => {
      const rule = c.byFrom[rid];
      const step = `<div class="route-step ${R[rid]?.department_id === deptId ? 'here' : ''}"><b>${esc(short(R[rid]?.title))}</b><small>${esc(deptName(R[rid]?.department_id))}</small></div>`;
      if (i < c.steps.length - 1) return step + `<div class="route-arrow ${rule.after_approval ? 'gate' : ''}">→<small>${rule.after_approval ? '✋ your OK' : esc(rule.title_prefix)}</small></div>`;
      return step + '<div class="route-arrow">→</div><div class="route-step end"><b>CEO approval</b><small>Decision inbox</small></div>';
    }).join('')}</div>`).join('')}
    <p class="small muted" style="margin:4px 0 0">✋ = the next step starts only after you approve this one. If QC finds problems, the work goes back with the fixes.</p></div>`;
}

async function companyOverview() {
  const rows = await run(sb.rpc('gg_company_overview', { p_from: new Date(Date.now() - 7 * 864e5).toISOString(), p_to: new Date().toISOString() }));
  const tot = k => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  const cell = (n, bad) => n ? `<b class="${bad ? 'bad-text' : ''}">${n}</b>` : '<span class="muted">0</span>';
  return `<div class="card">
    <div class="card-head"><h2>Company overview</h2><span class="muted small">Last 7 days · managers approve their team's work, you see the result</span></div>
    <div class="ov-sum"><span><b>${tot('done')}</b> done</span><span><b>${tot('open_tasks')}</b> open</span><span><b>${tot('waiting_manager')}</b> with managers</span><span class="${tot('late') + tot('blocked') ? 'bad-text' : ''}"><b>${tot('late') + tot('blocked')}</b> late or blocked</span></div>
    <div class="table-wrap"><table class="table ov-table"><thead><tr><th>Department</th><th>Manager</th><th>Done</th><th>Open</th><th>With manager</th><th>Late</th><th>Blocked</th><th>Quality</th><th>Approves in</th></tr></thead><tbody>
    ${rows.map(r => `<tr class="clickable" onclick="location.hash='#/department/${r.department_id}'">
      <td><b>${esc(r.department)}</b></td>
      <td>${r.has_manager ? esc(r.manager) : '<span class="pill warn">No manager — comes to you</span>'}</td>
      <td>${cell(r.done)}</td><td>${cell(r.open_tasks)}</td>
      <td>${cell(r.waiting_manager)}${r.oldest_waiting_hours > 24 ? ` <span class="small bad-text">oldest ${Math.round(r.oldest_waiting_hours / 24)}d</span>` : ''}</td>
      <td>${cell(r.late, true)}</td><td>${cell(r.blocked, true)}</td>
      <td>${r.avg_score != null ? fmtScore(r.avg_score) : '<span class="muted">—</span>'}</td>
      <td>${r.avg_hours_to_approve != null ? (r.avg_hours_to_approve < 24 ? Math.round(r.avg_hours_to_approve) + ' h' : Math.round(r.avg_hours_to_approve / 24) + ' d') : '<span class="muted">—</span>'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

boot();
