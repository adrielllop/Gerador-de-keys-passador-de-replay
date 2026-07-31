// ============================================================
// FF Replay Keys - Admin Dashboard (Firebase)
// ============================================================

// Firebase config
const firebaseConfig = {
    apiKey: "AIzaSyDcT7aQBTItMhx48llMD90iamdjDd6K2OY",
    authDomain: "gerador-de-passador-de-replay.firebaseapp.com",
    projectId: "gerador-de-passador-de-replay",
    storageBucket: "gerador-de-passador-de-replay.firebasestorage.app",
    messagingSenderId: "269260734210",
    appId: "1:269260734210:web:0feebdf25b7e420919cc1b",
    measurementId: "G-BPHBZ6KEXC"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// State
let allKeys = [];
let selectedIds = new Set();

// ============================================================
// AUTH
// ============================================================
auth.onAuthStateChanged(user => {
    if (user) {
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('adminScreen').style.display = 'flex';
        document.getElementById('userName').textContent = user.displayName || user.email?.split('@')[0] || 'Admin';
        document.getElementById('userEmail').textContent = user.email || '';
        loadKeys();
    } else {
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('adminScreen').style.display = 'none';
    }
});

async function doLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('loginError');
    const btn = document.getElementById('loginBtn');

    if (!email || !password) {
        errEl.textContent = 'Preencha email e senha';
        return;
    }

    btn.disabled = true;
    document.getElementById('loginBtnText').textContent = 'Entrando...';
    errEl.textContent = '';

    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (e) {
        errEl.textContent = e.code === 'auth/user-not-found' ? 'Usuário não encontrado' :
                           e.code === 'auth/wrong-password' ? 'Senha incorreta' :
                           'Erro: ' + e.message;
    } finally {
        btn.disabled = false;
        document.getElementById('loginBtnText').textContent = 'Entrar';
    }
}

document.getElementById('signupLink').addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('loginError');

    if (!email || !password) {
        errEl.textContent = 'Preencha email e senha primeiro';
        return;
    }
    if (password.length < 6) {
        errEl.textContent = 'Senha deve ter pelo menos 6 caracteres';
        return;
    }

    try {
        await auth.createUserWithEmailAndPassword(email, password);
        errEl.style.color = '#22c55e';
        errEl.textContent = 'Conta criada com sucesso!';
        errEl.style.color = '#22c55e';
    } catch (e) {
        errEl.style.color = '#ef4444';
        errEl.textContent = e.code === 'auth/email-already-in-use' ? 'Email já cadastrado' : 'Erro: ' + e.message;
    }
});

async function doLogout() {
    await auth.signOut();
}

// Enter key on login
document.getElementById('loginPassword').addEventListener('keypress', e => { if (e.key === 'Enter') doLogin(); });

// ============================================================
// KEYS CRUD
// ============================================================
function generateKeyString() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let result = "";
    for (let i = 0; i < 16; i++) {
        if (i > 0 && i % 4 === 0) result += "-";
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

async function loadKeys() {
    try {
        const snapshot = await db.collection('keys').orderBy('createdAt', 'desc').get();
        const now = new Date();
        allKeys = snapshot.docs.map(doc => {
            const data = doc.data();
            const expiresAt = data.expiresAt?.toDate?.() || new Date(data.expiresAt);
            // Auto-expire check
            let status = data.status;
            if (status === 'active' && expiresAt && now > expiresAt) {
                status = 'expired';
                // Update in Firestore (fire and forget)
                doc.ref.update({ status: 'expired' }).catch(() => {});
            }
            return {
                id: doc.id,
                key: data.key || doc.id,
                planDays: data.planDays || 1,
                status: status,
                createdAt: data.createdAt?.toDate?.() || new Date(data.createdAt),
                expiresAt: expiresAt,
                usedAt: data.usedAt?.toDate?.() || null,
            };
        });
        updateStats();
        renderKeys();
    } catch (e) {
        console.error('Erro ao carregar keys:', e);
        toast('Erro ao carregar keys: ' + e.message, 'error');
    }
}

function updateStats() {
    const total = allKeys.length;
    const active = allKeys.filter(k => k.status === 'active').length;
    const used = allKeys.filter(k => k.status === 'used').length;
    const expired = allKeys.filter(k => k.status === 'expired').length;

    document.getElementById('statTotal').textContent = total;
    document.getElementById('statActive').textContent = active;
    document.getElementById('statUsed').textContent = used;
    document.getElementById('statExpired').textContent = expired;

    // Plans
    const planMap = {};
    allKeys.forEach(k => { planMap[k.planDays] = (planMap[k.planDays] || 0) + 1; });
    const plansEl = document.getElementById('plansSection');
    const plansGrid = document.getElementById('plansGrid');
    if (Object.keys(planMap).length > 0) {
        plansEl.style.display = 'block';
        plansGrid.innerHTML = Object.entries(planMap)
            .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
            .map(([days, count]) => `
                <div class="plan-card">
                    <span class="days">${days} dia${parseInt(days) !== 1 ? 's' : ''}</span>
                    <span class="count">${count}</span>
                </div>
            `).join('');
    } else {
        plansEl.style.display = 'none';
    }
}

function getFilteredKeys() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    const statusFilter = document.getElementById('statusFilter').value;
    const planFilter = document.getElementById('planFilter').value;

    return allKeys.filter(k => {
        if (search && !k.key.toLowerCase().includes(search)) return false;
        if (statusFilter !== 'all' && k.status !== statusFilter) return false;
        if (planFilter !== 'all' && k.planDays !== parseInt(planFilter)) return false;
        return true;
    });
}

function renderKeys() {
    const keys = getFilteredKeys();
    const tbody = document.getElementById('keysTableBody');

    if (keys.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="7">
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777z"/></svg>
                    <p>Nenhuma key encontrada</p>
                </div>
            </td></tr>`;
        return;
    }

    tbody.innerHTML = keys.map(key => `
        <tr class="${selectedIds.has(key.id) ? 'selected-row' : ''}" style="${selectedIds.has(key.id) ? 'background:rgba(249,115,22,0.05)' : ''}">
            <td>
                <div class="checkbox ${selectedIds.has(key.id) ? 'checked' : ''}" onclick="toggleSelect('${key.id}')">
                    ${selectedIds.has(key.id) ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                </div>
            </td>
            <td class="key-cell">${formatKey(key.key)}</td>
            <td><span style="font-size:12px;padding:3px 8px;background:#27272a;border-radius:4px;color:#a1a1aa">${key.planDays} dia${key.planDays !== 1 ? 's' : ''}</span></td>
            <td><span class="badge badge-${key.status}">${statusIcon(key.status)} ${statusLabel(key.status)}</span></td>
            <td style="font-size:13px;color:#a1a1aa">${formatDate(key.createdAt)}</td>
            <td style="font-size:13px;color:#a1a1aa">${formatDate(key.expiresAt)}</td>
            <td>
                <button style="background:none;border:none;color:#71717a;cursor:pointer;padding:4px" onclick="copyKey('${key.key}')">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
            </td>
        </tr>
    `).join('');
}

function filterKeys() { renderKeys(); }

// Select
function toggleSelect(id) {
    if (selectedIds.has(id)) selectedIds.delete(id); else selectedIds.add(id);
    updateBulkBtn();
    renderKeys();
}

function toggleSelectAll() {
    const keys = getFilteredKeys();
    const allSelected = selectedIds.size === keys.length;
    if (allSelected) {
        selectedIds.clear();
    } else {
        keys.forEach(k => selectedIds.add(k.id));
    }
    updateBulkBtn();
    renderKeys();
}

function updateBulkBtn() {
    const btn = document.getElementById('bulkDeleteBtn');
    const count = document.getElementById('selectedCount');
    if (selectedIds.size > 0) {
        btn.style.display = 'inline-flex';
        count.textContent = selectedIds.size;
    } else {
        btn.style.display = 'none';
    }
}

// Generate
async function generateKeys() {
    const planDays = parseInt(document.getElementById('genPlan').value);
    const amount = parseInt(document.getElementById('genAmount').value);
    const btnText = document.getElementById('genBtnText');

    if (!planDays || !amount || amount < 1 || amount > 100) return;

    btnText.textContent = 'Gerando...';
    const btn = document.querySelector('#generateDialog .btn-primary');
    btn.disabled = true;

    try {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + planDays * 24 * 60 * 60 * 1000);
        const userId = auth.currentUser?.uid || 'unknown';

        const batch = db.batch();
        const generatedKeys = [];

        for (let i = 0; i < amount; i++) {
            const keyStr = generateKeyString();
            const ref = db.collection('keys').doc(keyStr);
            batch.set(ref, {
                key: keyStr,
                planDays: planDays,
                status: 'active',
                createdAt: now,
                expiresAt: expiresAt,
                usedAt: null,
                generatedBy: userId,
            });
            generatedKeys.push(keyStr);
        }

        await batch.commit();
        toast(`${amount} key(s) gerada(s) com sucesso!`, 'success');
        closeGenerateDialog();
        await loadKeys();
    } catch (e) {
        toast('Erro ao gerar keys: ' + e.message, 'error');
    } finally {
        btnText.textContent = 'Gerar';
        btn.disabled = false;
    }
}

// Delete
async function deleteKey(id) {
    if (!confirm('Remover esta key?')) return;
    try {
        await db.collection('keys').doc(id).delete();
        toast('Key removida', 'success');
        await loadKeys();
    } catch (e) {
        toast('Erro: ' + e.message, 'error');
    }
}

async function deleteSelected() {
    if (selectedIds.size === 0) return;
    if (!confirm(`Remover ${selectedIds.size} key(s)?`)) return;
    try {
        const batch = db.batch();
        selectedIds.forEach(id => batch.delete(db.collection('keys').doc(id)));
        await batch.commit();
        toast('Keys removidas', 'success');
        selectedIds.clear();
        updateBulkBtn();
        await loadKeys();
    } catch (e) {
        toast('Erro: ' + e.message, 'error');
    }
}

// Copy
function copyKey(key) {
    navigator.clipboard.writeText(key).then(() => toast('Key copiada!', 'success'));
}

// Helpers
function formatKey(key) {
    return key.replace(/(.{4})/g, '$1 ').trim();
}

function formatDate(date) {
    if (!date) return '-';
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function statusLabel(s) { return { active: 'Ativa', used: 'Usada', expired: 'Expirada' }[s] || s; }

function statusIcon(s) {
    return {
        active: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="10" height="10"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
        used: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="10" height="10"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
        expired: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="10" height="10"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
    }[s] || '';
}

// Dialog
function openGenerateDialog() { document.getElementById('generateDialog').classList.add('open'); }
function closeGenerateDialog() { document.getElementById('generateDialog').classList.remove('open'); }

// Navigation
function showSection(section) {
    document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
    event.currentTarget.classList.add('active');
    const titles = { dashboard: ['Dashboard', 'Visão geral das keys'], keys: ['Keys', 'Gerenciar todas as keys'], settings: ['Configurações', 'Configurações do sistema'] };
    document.getElementById('pageTitle').textContent = titles[section]?.[0] || section;
    document.getElementById('pageSubtitle').textContent = titles[section]?.[1] || '';
}

// Toast
function toast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}
