import Quill from 'quill';
import {
  collection,
  doc,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  serverTimestamp,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateEmail,
  updatePassword,
} from 'firebase/auth';
import { db, auth, paths } from '../shared/firebase.js';

// --- ELEMENTOS PRINCIPAIS ---
const loginView = document.getElementById('login-view');
const forgotPasswordView = document.getElementById('forgot-password-view');
const appView = document.getElementById('app-view');
const registerView = document.getElementById('register-view');

// --- ESTADO ---
let currentUser = null;
let currentUserData = null;
let allUsers = [];
let allCasos = [];
let allRequests = [];
let allArtigos = [];
let allPadrinhosRequests = [];

let unsubscribeUsers = null;
let unsubscribeRequests = null;
let unsubscribeCasos = null;
let unsubscribeArtigos = null;
let unsubscribePadrinhosRequests = null;
let unsubscribeCasoUpdates = null;

let isRegistering = false;
let userIdToBlock = null;
let userIdToEdit = null;
let articleToRejectId = null;

let itemToDelete = { id: null, type: null };
const deleteConfirmModal = document.getElementById('delete-confirm-modal');
const deleteTitle = document.getElementById('delete-title');
const deleteMessage = document.getElementById('delete-message');

let quill;

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type === 'success' ? 'toast-success' : 'toast-error'} show`;
  setTimeout(() => {
    toast.classList.remove('show');
  }, 5000);
}

if (!db || !auth) {
  document.body.innerHTML = `<div class="jpd-loader"><p class="text-center text-red-600 font-semibold p-8">Erro de configuração do Firebase. Verifique o arquivo .env do projeto.</p></div>`;
  throw new Error('Firebase não inicializado — verifique o .env');
}

// --- LOGIN ---
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    signInWithEmailAndPassword(
      auth,
      document.getElementById('login-email').value,
      document.getElementById('login-password').value
    ).catch((error) => showToast(`Erro de login: ${error.message}`, 'error'));
  });
}

const forgotPasswordLink = document.getElementById('forgot-password-link');
if (forgotPasswordLink) {
  forgotPasswordLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.navigateTo('#forgot');
  });
}

const resetPasswordForm = document.getElementById('reset-password-form');
if (resetPasswordForm) {
  resetPasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('reset-email').value;
    if (!email) {
      showToast('Por favor, insira um e-mail.', 'error');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      showToast('Link de redefinição enviado! Verifique sua caixa de entrada.', 'success');
      window.navigateTo('#login');
    } catch (error) {
      showToast(`Erro ao enviar link: ${error.message}`, 'error');
    }
  });
}

const logoutButton = document.getElementById('logout-button');
if (logoutButton) {
  logoutButton.addEventListener('click', () => signOut(auth));
}

function sanitizeText(html) {
  const temp = document.createElement('div');
  temp.textContent = html;
  return temp.innerHTML;
}

onAuthStateChanged(auth, async (user) => {
  if (isRegistering) return;
  if (user && !user.isAnonymous) {
    const userDocSnap = await getDoc(doc(db, paths.users, user.uid));
    if (userDocSnap.exists() && userDocSnap.data().status === 'approved') {
      currentUserData = userDocSnap.data();
      currentUser = user;
      setupUIForUser(currentUserData.role);
      listenToDataChanges(currentUserData.role);
      loginView.classList.add('hidden');
      registerView.classList.add('hidden');
      forgotPasswordView.classList.add('hidden');
      appView.classList.remove('hidden');
      navigateTo(window.location.hash || '#dashboard');
    } else {
      if (userDocSnap.exists()) showToast('A sua conta está pendente ou foi bloqueada.', 'error');
      signOut(auth);
    }
  } else {
    currentUser = null;
    currentUserData = null;
    if (unsubscribeUsers) unsubscribeUsers();
    if (unsubscribeRequests) unsubscribeRequests();
    if (unsubscribeCasos) unsubscribeCasos();
    if (unsubscribeArtigos) unsubscribeArtigos();
    if (unsubscribePadrinhosRequests) unsubscribePadrinhosRequests();
    if (unsubscribeCasoUpdates) unsubscribeCasoUpdates();

    appView.classList.add('hidden');

    const currentHash = window.location.hash;

    loginView.classList.add('hidden');
    registerView.classList.add('hidden');
    forgotPasswordView.classList.add('hidden');

    if (currentHash === '#register') {
      registerView.classList.remove('hidden');
    } else if (currentHash === '#forgot') {
      forgotPasswordView.classList.remove('hidden');
    } else {
      loginView.classList.remove('hidden');
    }
  }
  hideStartupLoader();
});

// --- CADASTRO ---
const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    isRegistering = true;
    const userData = {
      nome: document.getElementById('register-nome').value,
      email: document.getElementById('register-email').value,
      telefone: document.getElementById('register-telefone').value,
      cpf: document.getElementById('register-cpf').value,
      role: document.getElementById('register-role').value,
      status: 'pending',
      createdAt: new Date(),
    };
    if (userData.role === 'aluno') {
      userData.matricula = document.getElementById('register-matricula').value;
      userData.semestre = document.getElementById('register-semestre').value;
    } else {
      userData.oab = document.getElementById('register-oab').value;
      userData.uf = document.getElementById('register-uf').value;
    }
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        userData.email,
        document.getElementById('register-password').value
      );
      await setDoc(doc(db, paths.users, cred.user.uid), userData);
      showToast('Registo bem-sucedido! A sua conta aguarda aprovação.');
      await signOut(auth);
      navigateTo('#login');
    } catch (error) {
      showToast(`Erro no registo: ${error.message}`, 'error');
    } finally {
      isRegistering = false;
    }
  });
}

const registerRoleSelect = document.getElementById('register-role');
if (registerRoleSelect) {
  registerRoleSelect.addEventListener('change', (e) => {
    const isAluno = e.target.value === 'aluno';
    const alunoFields = document.getElementById('aluno-fields');
    const padrinhoFields = document.getElementById('padrinho-fields');
    if (alunoFields) alunoFields.classList.toggle('hidden', !isAluno);
    if (padrinhoFields) padrinhoFields.classList.toggle('hidden', isAluno);
  });
}

function setupUIForUser(role) {
  document.getElementById('user-name').textContent = currentUserData.nome;
  document.getElementById('user-role').textContent = role.charAt(0).toUpperCase() + role.slice(1);
  const isMaster = role === 'master';
  const isPadrinho = role === 'padrinho';
  document.getElementById('nav-usuarios').style.display = isMaster || isPadrinho ? 'flex' : 'none';
  document.getElementById('nav-solicitacoes').style.display = isMaster ? 'flex' : 'none';
  document.getElementById('nav-padrinhos-solicitacoes').style.display = isMaster || isPadrinho ? 'flex' : 'none';
}

// --- NAVEGAÇÃO ---
function navigateTo(hash) {
  window.closeModal();
  const content = document.getElementById('content');
  const pageTitle = document.getElementById('page-title');

  document.querySelectorAll('.nav-link').forEach((link) => link.classList.remove('bg-gray-700', 'font-semibold'));
  const activeLink = document.querySelector(`.nav-link[href="${hash}"]`);
  if (activeLink) activeLink.classList.add('bg-gray-700', 'font-semibold');

  if (window.location.hash !== hash) history.pushState(null, '', hash);

  loginView.classList.add('hidden');
  registerView.classList.add('hidden');
  forgotPasswordView.classList.add('hidden');
  appView.classList.add('hidden');

  switch (hash) {
    case '#dashboard':
      pageTitle.textContent = 'Dashboard';
      content.innerHTML = renderDashboard();
      appView.classList.remove('hidden');
      break;
    case '#casos':
      pageTitle.textContent = 'Casos';
      content.innerHTML = renderCasos(allCasos);
      appView.classList.remove('hidden');
      break;
    case '#artigos':
      pageTitle.textContent = 'Artigos';
      content.innerHTML = renderArtigos();
      appView.classList.remove('hidden');
      break;
    case '#padrinhos-solicitacoes':
      if (['master', 'padrinho'].includes(currentUserData.role)) {
        pageTitle.textContent = 'Solicitações de Apadrinhamento';
        content.innerHTML = renderPadrinhosSolicitacoes(allPadrinhosRequests);
        appView.classList.remove('hidden');
      }
      break;
    case '#solicitacoes':
      if (currentUserData.role === 'master') {
        pageTitle.textContent = 'Solicitações';
        content.innerHTML = renderSolicitacoes(allRequests);
        appView.classList.remove('hidden');
      }
      break;
    case '#usuarios':
      if (['master', 'padrinho'].includes(currentUserData.role)) {
        pageTitle.textContent = 'Utilizadores';
        content.innerHTML = renderUsuarios(allUsers);
        appView.classList.remove('hidden');
      }
      break;
    case '#perfil':
      pageTitle.textContent = 'Meu Perfil';
      content.innerHTML = renderPerfil();
      setupPerfilListeners();
      appView.classList.remove('hidden');
      break;
    case '#register':
      registerView.classList.remove('hidden');
      break;
    case '#forgot':
      forgotPasswordView.classList.remove('hidden');
      break;
    case '#login':
    default:
      loginView.classList.remove('hidden');
      if (currentUser) {
        navigateTo('#dashboard');
      }
  }
  closeMobileSidebar();
}
window.navigateTo = navigateTo;
window.addEventListener('hashchange', () => navigateTo(window.location.hash));

// --- SIDEBAR MOBILE (novo) ---
const appSidebar = document.getElementById('app-sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const sidebarToggle = document.getElementById('sidebar-toggle');

function openMobileSidebar() {
  appSidebar.classList.add('sidebar-open');
  sidebarOverlay.classList.remove('hidden');
  sidebarToggle?.setAttribute('aria-expanded', 'true');
}
function closeMobileSidebar() {
  appSidebar.classList.remove('sidebar-open');
  sidebarOverlay.classList.add('hidden');
  sidebarToggle?.setAttribute('aria-expanded', 'false');
}
sidebarToggle?.addEventListener('click', () => {
  const isOpen = appSidebar.classList.contains('sidebar-open');
  isOpen ? closeMobileSidebar() : openMobileSidebar();
});
sidebarOverlay?.addEventListener('click', closeMobileSidebar);

// --- LOADER INICIAL ---
function hideStartupLoader() {
  const loader = document.getElementById('startup-loader');
  if (loader) loader.remove();
}

// --- LISTENERS DE DADOS ---
function listenToDataChanges(role) {
  if (unsubscribeUsers) unsubscribeUsers();
  unsubscribeUsers = onSnapshot(query(collection(db, paths.users), where('status', '==', 'approved')), (snapshot) => {
    allUsers = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (window.location.hash === '#usuarios') document.getElementById('content').innerHTML = renderUsuarios(allUsers);
  });

  if (unsubscribeCasos) unsubscribeCasos();
  const casosCollection = collection(db, paths.casos);
  const casosQuery = role === 'aluno' ? query(casosCollection, where('responsavelJr', '==', currentUser.uid)) : casosCollection;
  unsubscribeCasos = onSnapshot(casosQuery, (snapshot) => {
    allCasos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (window.location.hash === '#casos') document.getElementById('content').innerHTML = renderCasos(allCasos);
    if (window.location.hash === '#dashboard') document.getElementById('content').innerHTML = renderDashboard();
  });

  if (unsubscribeArtigos) unsubscribeArtigos();
  unsubscribeArtigos = onSnapshot(collection(db, paths.articles), (snapshot) => {
    allArtigos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (window.location.hash === '#artigos') document.getElementById('content').innerHTML = renderArtigos();
  });

  if (role === 'master') {
    if (unsubscribeRequests) unsubscribeRequests();
    unsubscribeRequests = onSnapshot(query(collection(db, paths.users), where('status', '==', 'pending')), (snapshot) => {
      allRequests = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (window.location.hash === '#solicitacoes') document.getElementById('content').innerHTML = renderSolicitacoes(allRequests);
    });
  }

  if (['master', 'padrinho'].includes(role)) {
    if (unsubscribePadrinhosRequests) unsubscribePadrinhosRequests();
    unsubscribePadrinhosRequests = onSnapshot(
      collection(db, paths.padrinhoCandidatos),
      (snapshot) => {
        allPadrinhosRequests = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (window.location.hash === '#padrinhos-solicitacoes') {
          document.getElementById('content').innerHTML = renderPadrinhosSolicitacoes(allPadrinhosRequests);
        }
      },
      (error) => console.error('Error listening to padrinho requests: ', error)
    );
  }
}

// --- RENDERIZAÇÃO: DASHBOARD ---
function renderDashboard() {
  return `<div class="grid grid-cols-1 md:grid-cols-3 gap-6"><div class="bg-white p-6 rounded-lg shadow-md flex items-center"><div class="bg-blue-100 p-4 rounded-full mr-4"><i class="fas fa-gavel text-blue-500 text-2xl"></i></div><div><p class="text-gray-500">Total de Casos</p><p class="text-3xl font-bold">${allCasos.length}</p></div></div><div class="bg-white p-6 rounded-lg shadow-md flex items-center"><div class="bg-yellow-100 p-4 rounded-full mr-4"><i class="fas fa-hourglass-half text-yellow-500 text-2xl"></i></div><div><p class="text-gray-500">Em Andamento</p><p class="text-3xl font-bold">${allCasos.filter((c) => c.status === 'em-andamento').length}</p></div></div><div class="bg-white p-6 rounded-lg shadow-md flex items-center"><div class="bg-green-100 p-4 rounded-full mr-4"><i class="fas fa-check-circle text-green-500 text-2xl"></i></div><div><p class="text-gray-500">Finalizados</p><p class="text-3xl font-bold">${allCasos.filter((c) => c.status === 'concluido').length}</p></div></div></div>`;
}

// --- RENDERIZAÇÃO: CASOS ---
function renderCasos(casos = []) {
  const isDeletable = ['master', 'padrinho'].includes(currentUserData.role);

  const list =
    casos.length > 0
      ? casos
          .map((c) => {
            const deleteButton = isDeletable
              ? `<button onclick="window.openDeleteConfirmModal('${c.id}', 'caso', '${sanitizeText(c.nome)}')" class="text-red-500 hover:text-red-700 ml-4"><i class="fas fa-trash"></i></button>`
              : '';

            return `<tr class="border-b hover:bg-gray-50">
                    <td class="p-4 font-medium">${c.nome}</td>
                    <td class="p-4">${c.areaDireito}</td>
                    <td class="p-4 text-gray-600">${c.dataEnvio?.toDate().toLocaleDateString('pt-BR') || ''}</td>
                    <td class="p-4"><span class="px-2 py-1 text-xs font-semibold rounded-full capitalize bg-blue-100 text-blue-800">${c.status}</span></td>
                    <td class="p-4">
                        <button onclick="window.openCasoModal('${c.id}')" class="text-blue-500 hover:text-blue-700">Ver Detalhes</button>
                        ${deleteButton}
                    </td>
                </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" class="text-center p-6 text-gray-500">Nenhum caso encontrado.</td></tr>`;

  return `<div class="bg-white p-6 rounded-lg shadow-md"><h2 class="text-xl font-bold mb-4">Casos Recebidos</h2><div class="overflow-x-auto"><table class="w-full text-left"><thead><tr class="border-b bg-gray-50"><th class="p-4 font-semibold">CLIENTE</th><th class="p-4 font-semibold">ÁREA</th><th class="p-4 font-semibold">DATA</th><th class="p-4 font-semibold">STATUS</th><th class="p-4 font-semibold">AÇÕES</th></tr></thead><tbody>${list}</tbody></table></div></div>`;
}

// --- RENDERIZAÇÃO: SOLICITAÇÕES DE CADASTRO ---
function renderSolicitacoes(requests = []) {
  const list =
    requests.length > 0
      ? requests
          .map(
            (req) =>
              `<tr class="border-b"><td class="p-4">${req.nome}</td><td class="p-4">${req.email}</td><td class="p-4 capitalize">${req.role}</td><td class="p-4"><button onclick="window.handleApproval('${req.id}', true)" class="text-green-500 hover:text-green-700 mr-4">Aprovar</button><button onclick="window.handleApproval('${req.id}', false)" class="text-red-500 hover:text-red-700">Negar</button></td></tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="text-center p-6 text-gray-500">Nenhuma solicitação pendente.</td></tr>';
  return `<div class="bg-white p-6 rounded-lg shadow-md"><h2 class="text-xl font-bold mb-4">Solicitações de Cadastro Pendentes</h2><div class="overflow-x-auto"><table class="w-full text-left"><thead><tr class="border-b"><th class="p-4">NOME</th><th class="p-4">EMAIL</th><th class="p-4">PERFIL SOLICITADO</th><th class="p-4">AÇÕES</th></tr></thead><tbody>${list}</tbody></table></div></div>`;
}

window.handleApproval = async (userId, approve) => {
  const userRef = doc(db, paths.users, userId);
  if (approve) {
    await updateDoc(userRef, { status: 'approved' });
    showToast('Utilizador aprovado!');
  } else {
    await updateDoc(userRef, { status: 'denied' });
    showToast('Solicitação negada.');
  }
};

// --- RENDERIZAÇÃO: CANDIDATOS A PADRINHO ---
function renderPadrinhosSolicitacoes(requests = []) {
  const list =
    requests.length > 0
      ? requests
          .map(
            (req) => `
                <tr class="border-b hover:bg-gray-50">
                    <td class="p-4 font-medium">${req.nome}</td>
                    <td class="p-4"><a href="mailto:${req.email}" class="text-blue-500 hover:underline">${req.email}</a></td>
                    <td class="p-4"><a href="tel:${req.telefone}" class="text-blue-500 hover:underline">${req.telefone}</a></td>
                    <td class="p-4">${req.oab}</td>
                    <td class="p-4">${req.area}</td>
                    <td class="p-4">${req.dataEnvio?.toDate().toLocaleDateString('pt-BR') || 'N/A'}</td>
                </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="text-center p-6 text-gray-500">Nenhuma solicitação de apadrinhamento encontrada.</td></tr>`;

  return `
                <div class="bg-white p-6 rounded-lg shadow-md">
                    <h2 class="text-xl font-bold mb-4">Candidatos a Padrinho/Madrinha</h2>
                    <p class="text-gray-600 mb-6">Esta lista contém as informações de advogados que se voluntariaram para apadrinhar casos. Os padrinhos existentes e administradores podem visualizar e entrar em contato com os candidatos.</p>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead>
                                <tr class="border-b bg-gray-50">
                                    <th class="p-4 font-semibold">NOME</th>
                                    <th class="p-4 font-semibold">EMAIL</th>
                                    <th class="p-4 font-semibold">TELEFONE</th>
                                    <th class="p-4 font-semibold">OAB</th>
                                    <th class="p-4 font-semibold">ÁREA DE ESPECIALIDADE</th>
                                    <th class="p-4 font-semibold">DATA DE ENVIO</th>
                                </tr>
                            </thead>
                            <tbody>${list}</tbody>
                        </table>
                    </div>
                </div>`;
}

// --- RENDERIZAÇÃO: USUÁRIOS ---
function renderUsuarios(users = []) {
  const list = users
    .map(
      (user) =>
        `<tr class="border-b"><td class="p-4">${user.nome}</td><td class="p-4">${user.email}</td><td class="p-4 capitalize">${user.role}</td><td class="p-4">${
          currentUserData.role === 'master'
            ? `<button onclick="window.openEditModal('${user.id}')" class="text-blue-500 hover:text-blue-700">Editar</button><button onclick="window.openBlockModal('${user.id}')" class="text-yellow-600 hover:text-yellow-800 ml-4">Bloquear</button>`
            : ''
        }</td></tr>`
    )
    .join('');
  return `<div class="bg-white p-6 rounded-lg shadow-md"><div class="flex justify-between items-center mb-6"><h2 class="text-xl font-bold">Utilizadores do Sistema</h2></div><div class="overflow-x-auto"><table class="w-full text-left"><thead><tr class="border-b"><th class="p-4">NOME</th><th class="p-4">EMAIL</th><th class="p-4">PERFIL</th><th class="p-4">AÇÕES</th></tr></thead><tbody>${
    users.length > 0 ? list : '<tr><td colspan="4" class="text-center p-6 text-gray-500">Nenhum utilizador encontrado.</td></tr>'
  }</tbody></table></div></div>`;
}

// --- RENDERIZAÇÃO: PERFIL ---
function renderPerfil() {
  return `<div class="grid grid-cols-1 lg:grid-cols-2 gap-8"><div class="bg-white p-6 rounded-lg shadow-md"><h2 class="text-xl font-bold mb-4">Dados Pessoais</h2><form id="profile-form"><div class="space-y-4"><div><label class="block text-sm font-medium">Nome</label><input type="text" id="profile-nome" value="${currentUserData.nome}" class="w-full px-3 py-2 border rounded"></div><div><label class="block text-sm font-medium">Telefone</label><input type="tel" id="profile-telefone" value="${currentUserData.telefone}" class="w-full px-3 py-2 border rounded"></div><button type="submit" class="w-full px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600">Salvar Alterações</button></div></form></div><div class="space-y-8"><div class="bg-white p-6 rounded-lg shadow-md"><h2 class="text-xl font-bold mb-4">Alterar Email</h2><form id="email-form"><div class="space-y-4"><div><label class="block text-sm font-medium">Novo Email</label><input type="email" id="profile-email" placeholder="Digite o novo email" required class="w-full px-3 py-2 border rounded"></div><button type="submit" class="w-full px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600">Alterar Email</button></div></form></div><div class="bg-white p-6 rounded-lg shadow-md"><h2 class="text-xl font-bold mb-4">Alterar Senha</h2><form id="password-form"><div class="space-y-4"><div><label class="block text-sm font-medium">Nova Senha</label><input type="password" id="profile-password" placeholder="Mínimo 6 caracteres" required class="w-full px-3 py-2 border rounded"></div><button type="submit" class="w-full px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600">Alterar Senha</button></div></form></div></div></div>`;
}

function setupPerfilListeners() {
  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = document.getElementById('profile-nome').value;
    const telefone = document.getElementById('profile-telefone').value;
    try {
      await updateDoc(doc(db, paths.users, currentUser.uid), { nome, telefone });
      currentUserData.nome = nome;
      currentUserData.telefone = telefone;
      document.getElementById('user-name').textContent = nome;
      showToast('Perfil atualizado com sucesso!');
    } catch (error) {
      showToast('Erro ao atualizar perfil.', 'error');
    }
  });
  document.getElementById('email-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newEmail = document.getElementById('profile-email').value;
    if (!newEmail) return;
    try {
      await updateEmail(currentUser, newEmail);
      await updateDoc(doc(db, paths.users, currentUser.uid), { email: newEmail });
      showToast('Email atualizado! Faça login novamente.');
      await signOut(auth);
    } catch (error) {
      showToast(`Erro ao alterar email: ${error.message}`, 'error');
    }
  });
  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('profile-password').value;
    if (!newPassword || newPassword.length < 6) {
      showToast('A nova senha deve ter pelo menos 6 caracteres.', 'error');
      return;
    }
    try {
      await updatePassword(currentUser, newPassword);
      showToast('Senha alterada com sucesso!');
      document.getElementById('profile-password').value = '';
    } catch (error) {
      showToast(`Erro ao alterar senha: ${error.message}`, 'error');
    }
  });
}

// --- ARTIGOS ---
function renderArtigos() {
  const isPrivileged = ['master', 'padrinho'].includes(currentUserData.role);

  let tabs = `<button class="tab-button active" data-tab="meus-artigos">Meus Artigos</button>`;
  if (isPrivileged) {
    tabs += `<button class="tab-button" data-tab="aprovacao">Para Aprovação</button>`;
    tabs += `<button class="tab-button" data-tab="publicados">Publicados</button>`;
  }

  const myArticles = allArtigos.filter((a) => a.authorId === currentUser.uid);
  const pendingArticles = allArtigos.filter((a) => a.status === 'pending');
  const approvedArticles = allArtigos.filter((a) => a.status === 'approved');

  let content = `
                <div class="bg-white p-6 rounded-lg shadow-md">
                    <div class="flex flex-col sm:flex-row justify-between sm:items-center mb-4 border-b gap-4">
                        <nav class="flex space-x-6 -mb-px overflow-x-auto" aria-label="Tabs">
                            ${tabs}
                        </nav>
                        <button onclick="window.openArtigoModal()" class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 flex-shrink-0">
                            <i class="fas fa-plus mr-2"></i>Novo Artigo
                        </button>
                    </div>

                    <div id="tab-meus-artigos" class="tab-content active">${renderArtigosTable(myArticles, 'meus-artigos')}</div>
                    ${
                      isPrivileged
                        ? `
                    <div id="tab-aprovacao" class="tab-content">${renderArtigosTable(pendingArticles, 'aprovacao')}</div>
                    <div id="tab-publicados" class="tab-content">${renderArtigosTable(approvedArticles, 'publicados')}</div>
                    `
                        : ''
                    }
                </div>
            `;

  setTimeout(() => {
    document.querySelectorAll('.tab-button').forEach((button) => {
      button.onclick = (e) => {
        document.querySelectorAll('.tab-button').forEach((btn) => btn.classList.remove('active'));
        e.target.classList.add('active');
        document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
        document.getElementById(`tab-${e.target.dataset.tab}`).classList.add('active');
      };
    });
  }, 0);

  return content;
}

function renderArtigosTable(articles, context) {
  if (!articles || articles.length === 0) return `<p class="text-center text-gray-500 py-8">Nenhum artigo encontrado.</p>`;

  const isPrivileged = ['master', 'padrinho'].includes(currentUserData.role);

  const rows = articles
    .map((artigo) => {
      let actions = '';
      const title = sanitizeText(artigo.title);
      const isPublished = artigo.published === true;

      if (context === 'meus-artigos') {
        const canEdit = artigo.status === 'draft' || artigo.status === 'rejected' || (artigo.status === 'approved' && artigo.published === false);

        if (canEdit) {
          actions += `<button onclick="window.openArtigoModal('${artigo.id}')" class="text-blue-500 hover:text-blue-700">Editar</button>`;
        } else {
          actions += `<span class="text-gray-500">Aguardando...</span>`;
        }

        if (artigo.status === 'rejected') {
          actions += `<button onclick="window.showRejectReason('${artigo.rejectionReason}')" class="text-red-500 hover:text-red-700 ml-4">Ver Motivo</button>`;
        }

        if (artigo.status === 'draft' || artigo.status === 'rejected') {
          actions += `<button onclick="window.openDeleteConfirmModal('${artigo.id}', 'artigo', '${title}')" class="text-red-500 hover:text-red-700 ml-4"><i class="fas fa-trash"></i></button>`;
        }
      } else if (context === 'aprovacao' && isPrivileged) {
        actions += `<button onclick="window.openArtigoModal('${artigo.id}', true)" class="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 mr-2">Ver Artigo</button>`;
        actions += `
                        <button onclick="window.handleArticleApproval('${artigo.id}', true)" class="px-3 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600">Aprovar</button>
                        <button onclick="window.openRejectModal('${artigo.id}')" class="px-3 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 ml-2">Rejeitar</button>
                    `;
        actions += `<button onclick="window.openDeleteConfirmModal('${artigo.id}', 'artigo', '${title}')" class="text-red-500 hover:text-red-700 ml-4"><i class="fas fa-trash"></i></button>`;
      } else if (context === 'publicados' && isPrivileged) {
        actions += `<button onclick="window.openArtigoModal('${artigo.id}', true)" class="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 mr-2">Ver Artigo</button>`;

        if (isPublished) {
          actions += `<button onclick="window.handleArticlePublishing('${artigo.id}', false)" class="px-3 py-1 text-xs bg-yellow-600 text-white rounded hover:bg-yellow-700">Retirar do Ar</button>`;
        } else {
          actions += `<button onclick="window.handleArticlePublishing('${artigo.id}', true)" class="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700">Colocar no Ar</button>`;
        }

        actions += `<button onclick="window.openDeleteConfirmModal('${artigo.id}', 'artigo', '${title}')" class="text-red-500 hover:text-red-700 ml-4"><i class="fas fa-trash"></i></button>`;
      }

      const statusColors = {
        draft: 'bg-gray-100 text-gray-800',
        pending: 'bg-yellow-100 text-yellow-800',
        approved: 'bg-green-100 text-green-800',
        rejected: 'bg-red-100 text-red-800',
      };

      let displayedStatus = artigo.status;
      let statusClass = statusColors[artigo.status];

      if (context === 'publicados' && artigo.status === 'approved') {
        if (isPublished) {
          displayedStatus = 'Publicado';
          statusClass = 'bg-green-500 text-white';
        } else {
          displayedStatus = 'Arquivado';
          statusClass = 'bg-gray-400 text-white';
        }
      } else if (context === 'meus-artigos' && artigo.status === 'approved' && !isPublished) {
        displayedStatus = 'Pronto para Editar/Reenviar';
        statusClass = 'bg-blue-200 text-blue-800';
      }

      return `
                <tr class="border-b hover:bg-gray-50">
                    <td class="p-4 font-medium">${title}</td>
                    ${context !== 'meus-artigos' ? `<td class="p-4">${artigo.authorName}</td>` : ''}
                    <td class="p-4"><span class="px-2 py-1 text-xs font-semibold rounded-full ${statusClass}">${displayedStatus}</span></td>
                    <td class="p-4">${artigo.submittedAt?.toDate().toLocaleDateString('pt-BR') || 'N/A'}</td>
                    <td class="p-4">${actions}</td>
                </tr>`;
    })
    .join('');

  return `
            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead>
                        <tr class="border-b bg-gray-50">
                            <th class="p-4 font-semibold">TÍTULO</th>
                             ${context !== 'meus-artigos' ? `<th class="p-4 font-semibold">AUTOR</th>` : ''}
                            <th class="p-4 font-semibold">STATUS</th>
                            <th class="p-4 font-semibold">DATA</th>
                            <th class="p-4 font-semibold">AÇÕES</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;
}

window.showRejectReason = (reason) => {
  showToast(`Motivo da Rejeição: ${reason}`, 'error');
};

window.openArtigoModal = (artigoId = null, isReviewMode = false) => {
  const isPrivileged = ['master', 'padrinho'].includes(currentUserData.role);

  const artigoTitleInput = document.getElementById('artigo-title');
  const saveDraftButton = document.getElementById('save-draft-button');
  const sendApprovalButton = document.getElementById('send-approval-button');
  const publishDirectButton = document.getElementById('publish-direct-button');
  const revisorButtonsContainer = document.getElementById('revisor-buttons');

  document.getElementById('artigo-form').reset();
  if (!quill) {
    const toolbarOptions = [
      [{ font: [] }],
      [{ header: [1, 2, 3, 4, 5, 6, false] }],
      [{ size: ['small', false, 'large', 'huge'] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ color: [] }, { background: [] }],
      [{ script: 'sub' }, { script: 'super' }],
      [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
      [{ direction: 'rtl' }],
      [{ align: [] }],
      ['link', 'blockquote', 'code-block'],
      ['clean'],
    ];

    quill = new Quill('#editor-container', {
      theme: 'snow',
      modules: { toolbar: toolbarOptions },
    });
  }
  quill.setContents([]);

  let isPending = false;
  if (artigoId) {
    const artigo = allArtigos.find((a) => a.id === artigoId);
    document.getElementById('artigo-id').value = artigo.id;
    artigoTitleInput.value = artigo.title;
    quill.root.innerHTML = artigo.content;
    isPending = artigo.status === 'pending';
  } else {
    document.getElementById('artigo-id').value = '';
  }

  const readonlyMode = isReviewMode && isPending && isPrivileged;

  quill.enable(!readonlyMode);
  artigoTitleInput.readOnly = readonlyMode;

  if (readonlyMode) {
    saveDraftButton.classList.add('hidden');
    sendApprovalButton.classList.add('hidden');
    publishDirectButton.classList.add('hidden');
    revisorButtonsContainer.classList.remove('hidden');
  } else if (artigoId) {
    saveDraftButton.classList.remove('hidden');
    sendApprovalButton.classList.remove('hidden');
    publishDirectButton.classList.toggle('hidden', !isPrivileged);
    revisorButtonsContainer.classList.add('hidden');
  } else {
    saveDraftButton.classList.remove('hidden');
    sendApprovalButton.classList.remove('hidden');
    publishDirectButton.classList.toggle('hidden', !isPrivileged);
    revisorButtonsContainer.classList.add('hidden');
  }

  if (readonlyMode) {
    document.getElementById('revisor-approve-button').onclick = () => window.handleArticleApproval(artigoId, true);
    document.getElementById('revisor-reject-button').onclick = () => window.openRejectModal(artigoId);
  }

  document.getElementById('artigo-editor-modal').classList.add('flex');
};

const saveArticle = async (status) => {
  const artigoId = document.getElementById('artigo-id').value;
  const title = document.getElementById('artigo-title').value;
  const content = quill.root.innerHTML;

  if (!title.trim()) return showToast('O título é obrigatório.', 'error');
  if (content.trim() === '<p><br></p>') return showToast('O conteúdo é obrigatório.', 'error');

  const articlesCollection = collection(db, paths.articles);

  const data = {
    title: sanitizeText(title),
    content: content,
    authorId: currentUser.uid,
    authorName: currentUserData.nome,
    authorRole: currentUserData.role,
    status,
    published: status === 'approved',
  };

  try {
    if (artigoId) {
      const updateData = { ...data, updatedAt: serverTimestamp() };
      if (status === 'pending') updateData.submittedAt = serverTimestamp();
      if (status === 'approved') {
        updateData.published = true;
        updateData.approvedAt = serverTimestamp();
        updateData.rejectionReason = deleteField();
      }
      await updateDoc(doc(articlesCollection, artigoId), updateData);
    } else {
      data.createdAt = serverTimestamp();
      if (status === 'pending') data.submittedAt = serverTimestamp();
      if (status === 'approved') {
        data.published = true;
        data.approvedAt = serverTimestamp();
      }
      await addDoc(articlesCollection, data);
    }
    showToast(`Artigo salvo com sucesso como '${status}'!`);
    window.closeModal();
  } catch (error) {
    showToast(`Erro ao salvar artigo: ${error.message}`, 'error');
  }
};

document.getElementById('save-draft-button')?.addEventListener('click', () => saveArticle('draft'));
document.getElementById('send-approval-button')?.addEventListener('click', () => saveArticle('pending'));
document.getElementById('publish-direct-button')?.addEventListener('click', () => saveArticle('approved'));

window.handleArticleApproval = async (artigoId, approve) => {
  const docRef = doc(db, paths.articles, artigoId);
  try {
    if (approve) {
      await updateDoc(docRef, {
        status: 'approved',
        published: true,
        approvedAt: serverTimestamp(),
        rejectionReason: deleteField(),
      });
      showToast('Artigo aprovado e publicado!');
    } else {
      const reason = document.getElementById('rejection-reason').value;
      if (!reason.trim()) return showToast('O motivo da rejeição é obrigatório.', 'error');

      await updateDoc(docRef, {
        status: 'rejected',
        published: false,
        rejectionReason: sanitizeText(reason),
      });
      showToast('Artigo rejeitado com sucesso.');
      window.closeModal();
    }
  } catch (error) {
    showToast(`Erro: ${error.message}`, 'error');
  }
};

window.openRejectModal = (artigoId) => {
  articleToRejectId = artigoId;
  document.getElementById('rejection-reason').value = '';
  document.getElementById('reject-reason-modal').classList.add('flex');
};
document.getElementById('confirm-rejection-button')?.addEventListener('click', () => {
  if (articleToRejectId) window.handleArticleApproval(articleToRejectId, false);
});

window.handleArticlePublishing = async (artigoId, publish) => {
  const docRef = doc(db, paths.articles, artigoId);
  try {
    if (publish) {
      await updateDoc(docRef, { published: true, status: 'approved' });
      showToast('Artigo publicado!');
    } else {
      await updateDoc(docRef, { published: false, status: 'draft' });
      showToast('Artigo retirado do ar. Status revertido para Rascunho.');
    }
  } catch (error) {
    showToast(`Erro: ${error.message}`, 'error');
  }
};

// --- DELEÇÃO DE CASOS/ARTIGOS ---
window.openDeleteConfirmModal = (id, type, name) => {
  if (!['master', 'padrinho'].includes(currentUserData.role)) {
    return showToast('Você não tem permissão para deletar itens.', 'error');
  }

  itemToDelete.id = id;
  itemToDelete.type = type;

  if (type === 'caso') {
    deleteTitle.textContent = 'Excluir Caso Jurídico';
    deleteMessage.innerHTML = `Tem a certeza de que deseja deletar o caso de <strong>${name}</strong>? Esta ação é irreversível e removerá todos os dados do cliente e andamentos.`;
  } else if (type === 'artigo') {
    deleteTitle.textContent = 'Excluir Artigo';
    deleteMessage.innerHTML = `Tem a certeza de que deseja deletar o artigo "<strong>${name}</strong>"? Esta ação é irreversível.`;
  }
  deleteConfirmModal.classList.add('flex');
};

document.getElementById('cancel-delete')?.addEventListener('click', () => {
  deleteConfirmModal.classList.remove('flex');
  itemToDelete = { id: null, type: null };
});

document.getElementById('confirm-delete')?.addEventListener('click', async () => {
  const { id, type } = itemToDelete;
  if (!id || !type) return;

  deleteConfirmModal.classList.remove('flex');
  showToast('Deletando item...', 'error');

  try {
    if (type === 'caso') {
      await deleteDoc(doc(db, paths.casos, id));
      showToast('Caso deletado com sucesso!');
    } else if (type === 'artigo') {
      await deleteDoc(doc(db, paths.articles, id));
      showToast('Artigo deletado com sucesso!');
    }
  } catch (error) {
    console.error(`Erro ao deletar ${type}: `, error);
    showToast(`Erro ao deletar ${type}. Verifique as regras do Firestore.`, 'error');
  } finally {
    itemToDelete = { id: null, type: null };
  }
});

// --- MODAL DE CASOS ---
window.openCasoModal = (casoId) => {
  const caso = allCasos.find((c) => c.id === casoId);
  if (!caso) return showToast('Caso não encontrado.', 'error');

  const canManageResponsibles = ['master', 'padrinho'].includes(currentUserData.role);
  const canUpdateStatusAndNotes = ['master', 'padrinho', 'aluno'].includes(currentUserData.role);

  document.getElementById('caso-id').value = caso.id;
  document.getElementById('caso-nome').textContent = caso.nome || 'N/A';
  document.getElementById('caso-cpf').textContent = caso.cpf || 'N/A';
  document.getElementById('caso-email').textContent = caso.email || 'N/A';
  document.getElementById('caso-telefone').textContent = caso.telefone || 'N/A';
  document.getElementById('caso-endereco').textContent = `${caso.endereco || ''}, ${caso.numero || ''} - ${caso.bairro || ''}`;
  document.getElementById('caso-area').textContent = caso.areaDireito || 'N/A';
  document.getElementById('caso-risco').textContent = caso.riscoImediato || 'N/A';
  document.getElementById('caso-bo').textContent = caso.boletimOcorrencia || 'N/A';
  document.getElementById('caso-descricao').textContent = caso.descricao || 'N/A';

  document.getElementById('caso-status').disabled = !canUpdateStatusAndNotes;
  document.getElementById('caso-responsavel-padrinho').disabled = !canManageResponsibles;
  document.getElementById('caso-responsavel-jr').disabled = !canManageResponsibles;
  document.getElementById('add-update-container').style.display = canUpdateStatusAndNotes ? 'block' : 'none';
  document.getElementById('modal-footer').style.display = canUpdateStatusAndNotes ? 'flex' : 'none';

  const statusSelect = document.getElementById('caso-status');
  statusSelect.innerHTML = '';
  ['recebido', 'em-analise', 'aguardando-documentos', 'em-andamento', 'concluido', 'arquivado'].forEach(
    (s) => (statusSelect.innerHTML += `<option value="${s}">${s.replace('-', ' ')}</option>`)
  );
  statusSelect.value = caso.status || 'recebido';

  const padrinhoSelect = document.getElementById('caso-responsavel-padrinho');
  padrinhoSelect.innerHTML = '<option value="">Nenhum</option>';
  allUsers.filter((u) => u.role === 'padrinho').forEach((p) => (padrinhoSelect.innerHTML += `<option value="${p.id}">${p.nome}</option>`));
  padrinhoSelect.value = caso.responsavelPadrinho || '';

  const jrSelect = document.getElementById('caso-responsavel-jr');
  jrSelect.innerHTML = '<option value="">Nenhum</option>';
  allUsers.filter((u) => u.role === 'aluno').forEach((a) => (jrSelect.innerHTML += `<option value="${a.id}">${a.nome}</option>`));
  jrSelect.value = caso.responsavelJr || '';

  if (unsubscribeCasoUpdates) unsubscribeCasoUpdates();
  unsubscribeCasoUpdates = onSnapshot(collection(db, paths.casoUpdates(casoId)), (snapshot) => {
    const updates = snapshot.docs.map((d) => d.data());
    updates.sort((a, b) => (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0));
    renderCasoUpdates(updates);
  });

  document.getElementById('add-update-button').onclick = async () => {
    const text = document.getElementById('caso-new-update').value;
    if (!text.trim()) return;
    try {
      await addDoc(collection(db, paths.casoUpdates(casoId)), {
        text: sanitizeText(text),
        authorName: currentUserData.nome,
        authorId: currentUser.uid,
        timestamp: serverTimestamp(),
      });
      document.getElementById('caso-new-update').value = '';
    } catch (error) {
      showToast(`Erro ao adicionar andamento: ${error.message}`, 'error');
    }
  };

  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');
  tabButtons.forEach(
    (button) =>
      (button.onclick = () => {
        tabButtons.forEach((btn) => btn.classList.remove('active'));
        button.classList.add('active');
        tabContents.forEach((c) => c.classList.remove('active'));
        document.getElementById(`tab-${button.dataset.tab}`).classList.add('active');
      })
  );

  document.getElementById('caso-detalhes-modal').classList.add('flex');
};

function renderCasoUpdates(updates) {
  const container = document.getElementById('caso-updates-container');
  container.innerHTML =
    updates.length > 0
      ? updates
          .map(
            (up) =>
              `<div class="bg-white p-2 rounded border-l-4 border-blue-300"><p class="text-gray-800">${sanitizeText(up.text)}</p><p class="text-xs text-gray-500 mt-1 text-right">- ${up.authorName} em ${
                up.timestamp?.toDate().toLocaleString('pt-BR') || ''
              }</p></div>`
          )
          .join('')
      : '<p class="text-gray-500 text-sm p-2">Nenhum andamento registrado.</p>';
}

window.closeModal = () => {
  document.querySelectorAll('.modal').forEach((m) => m.classList.remove('flex'));
  if (unsubscribeCasoUpdates) {
    unsubscribeCasoUpdates();
    unsubscribeCasoUpdates = null;
  }
  userIdToBlock = null;
  userIdToEdit = null;
  articleToRejectId = null;
  itemToDelete = { id: null, type: null };
};

document.getElementById('caso-detalhes-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const casoId = document.getElementById('caso-id').value;
  try {
    await updateDoc(doc(db, paths.casos, casoId), {
      status: document.getElementById('caso-status').value,
      responsavelPadrinho: document.getElementById('caso-responsavel-padrinho').value,
      responsavelJr: document.getElementById('caso-responsavel-jr').value,
    });
    showToast('Caso atualizado com sucesso!');
    window.closeModal();
  } catch (error) {
    showToast(`Erro ao salvar o caso: ${error.message}`, 'error');
  }
});

// --- GESTÃO DE USUÁRIOS ---
window.openEditModal = async (userId) => {
  const userDocSnap = await getDoc(doc(db, paths.users, userId));
  if (!userDocSnap.exists()) return showToast('Utilizador não encontrado', 'error');
  const user = { id: userDocSnap.id, ...userDocSnap.data() };
  userIdToEdit = user.id;
  if (user.role === 'aluno') openAlunoModal(user);
  else if (user.role === 'padrinho') openPadrinhoModal(user);
};

function openAlunoModal(user = null) {
  document.getElementById('aluno-form').reset();
  const title = user ? 'Editar Aluno' : 'Adicionar Novo Aluno';
  document.getElementById('aluno-modal-title').textContent = title;
  document.getElementById('aluno-email').disabled = !!user;
  if (user) {
    document.getElementById('aluno-id').value = user.id;
    document.getElementById('aluno-nome').value = user.nome;
    document.getElementById('aluno-email').value = user.email;
    document.getElementById('aluno-cpf').value = user.cpf;
    document.getElementById('aluno-telefone').value = user.telefone;
    document.getElementById('aluno-matricula').value = user.matricula;
    document.getElementById('aluno-semestre').value = user.semestre;
  }
  document.getElementById('aluno-modal').classList.add('flex');
}

function openPadrinhoModal(user = null) {
  document.getElementById('padrinho-form').reset();
  const title = user ? 'Editar Padrinho' : 'Adicionar Novo Padrinho';
  document.getElementById('padrinho-modal-title').textContent = title;
  document.getElementById('padrinho-email').disabled = !!user;
  if (user) {
    document.getElementById('padrinho-id').value = user.id;
    document.getElementById('padrinho-nome').value = user.nome;
    document.getElementById('padrinho-email').value = user.email;
    document.getElementById('padrinho-cpf').value = user.cpf;
    document.getElementById('padrinho-telefone').value = user.telefone;
    document.getElementById('padrinho-oab').value = user.oab;
    document.getElementById('padrinho-uf').value = user.uf;
  }
  document.getElementById('padrinho-modal').classList.add('flex');
}

document.getElementById('aluno-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const userData = {
    nome: document.getElementById('aluno-nome').value,
    cpf: document.getElementById('aluno-cpf').value,
    telefone: document.getElementById('aluno-telefone').value,
    matricula: document.getElementById('aluno-matricula').value,
    semestre: document.getElementById('aluno-semestre').value,
  };
  if (userIdToEdit) {
    await updateDoc(doc(db, paths.users, userIdToEdit), userData);
    showToast('Aluno atualizado com sucesso!');
  }
  window.closeModal();
});

document.getElementById('padrinho-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const userData = {
    nome: document.getElementById('padrinho-nome').value,
    cpf: document.getElementById('padrinho-cpf').value,
    telefone: document.getElementById('padrinho-telefone').value,
    oab: document.getElementById('padrinho-oab').value,
    uf: document.getElementById('padrinho-uf').value,
  };
  if (userIdToEdit) {
    await updateDoc(doc(db, paths.users, userIdToEdit), userData);
    showToast('Padrinho atualizado com sucesso!');
  }
  window.closeModal();
});

window.openBlockModal = (userId) => {
  userIdToBlock = userId;
  document.getElementById('block-confirm-modal').classList.add('flex');
};
document.getElementById('cancel-block')?.addEventListener('click', () => window.closeModal());
document.getElementById('confirm-block')?.addEventListener('click', async () => {
  if (!userIdToBlock) return;
  await updateDoc(doc(db, paths.users, userIdToBlock), { status: 'pending' });
  showToast('Utilizador bloqueado com sucesso.');
  window.closeModal();
});
