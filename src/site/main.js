import feather from 'feather-icons';
import {
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  signInAnonymously,
  onAuthStateChanged,
  signInWithCustomToken,
} from 'firebase/auth';
import { db, auth, paths } from '../shared/firebase.js';

// --- ESTADO ---
let userId = null;
let articlesListenerAttached = false;

// --- ELEMENTOS ---
const statusModal = document.getElementById('status-modal');
const modalIcon = document.getElementById('modal-icon');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');

const assistanceForm = document.getElementById('assistance-form');
const submitButton = document.getElementById('submit-button');

const lightboxModal = document.getElementById('lightbox-modal');
const lightboxImage = document.getElementById('lightbox-image');
const lightboxCaption = document.getElementById('lightbox-caption');

// --- AUTENTICAÇÃO (anônima, apenas para permitir escrita nas regras do Firestore) ---
if (auth) {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      userId = user.uid;
      if (!articlesListenerAttached) {
        listenToArticles();
        articlesListenerAttached = true;
      }
    } else {
      try {
        if (typeof window.__initial_auth_token !== 'undefined' && window.__initial_auth_token) {
          await signInWithCustomToken(auth, window.__initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error('Falha na autenticação anônima:', error);
      }
    }
  });
} else {
  console.error('Firebase não inicializado — verifique o arquivo .env.');
}

// --- FORMULÁRIO DE ASSISTÊNCIA ---
if (assistanceForm) {
  assistanceForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!validateCPF(assistanceForm.cpf.value)) {
      showModal('error', 'Erro de Validação', 'O CPF inserido é inválido.');
      return;
    }
    if (!validatePhone(assistanceForm.telefone.value)) {
      showModal('error', 'Erro de Validação', 'O número de telefone inserido é inválido.');
      return;
    }
    if (!db) {
      showModal('error', 'Erro de Conexão', 'O banco de dados não está disponível.');
      return;
    }
    if (!assistanceForm['lgpd-assistencia'].checked) {
      showModal('error', 'Termos não aceitos', 'Você precisa aceitar os termos de compartilhamento de dados para continuar.');
      return;
    }

    submitButton.disabled = true;
    submitButton.innerHTML = spinnerSVG('Enviando...');

    const formData = {
      nome: assistanceForm.nome.value,
      cpf: assistanceForm.cpf.value,
      nascimento: assistanceForm.nascimento.value,
      telefone: assistanceForm.telefone.value,
      email: assistanceForm.email.value,
      cep: assistanceForm.cep.value,
      endereco: assistanceForm.endereco.value,
      numero: assistanceForm.numero.value,
      complemento: assistanceForm.complemento.value,
      bairro: assistanceForm.bairro.value,
      cidade: assistanceForm.cidade.value,
      estado: assistanceForm.estado.value,
      areaDireito: assistanceForm['area-direito'].value,
      descricao: assistanceForm['descricao-caso'].value,
      riscoImediato: assistanceForm['risco-imediato'].value,
      boletimOcorrencia: assistanceForm['boletim-ocorrencia'].value,
      status: 'recebido',
      dataEnvio: serverTimestamp(),
      enviadoPor: userId || 'nao-autenticado',
    };

    try {
      await addDoc(collection(db, paths.casos), formData);
      showModal('success', 'Enviado com Sucesso!', 'Sua solicitação foi recebida. Entraremos em contato em até 48 horas.');
      assistanceForm.reset();
    } catch (error) {
      console.error('Erro ao adicionar documento: ', error);
      showModal('error', 'Erro ao Enviar', 'Não foi possível enviar sua solicitação. Tente novamente.');
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Enviar Solicitação';
    }
  });
}

// --- MÁSCARAS DE INPUT ---
function formatCPF(value) {
  value = value.replace(/\D/g, '');
  value = value.replace(/(\d{3})(\d)/, '$1.$2');
  value = value.replace(/(\d{3})(\d)/, '$1.$2');
  value = value.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  return value.substring(0, 14);
}

function formatTelefone(value) {
  value = value.replace(/\D/g, '');
  if (value.length > 10) {
    value = value.replace(/^(\d\d)(\d{5})(\d{4}).*/, '($1) $2-$3');
  } else if (value.length > 6) {
    value = value.replace(/^(\d\d)(\d{4})(\d{0,4}).*/, '($1) $2-$3');
  } else if (value.length > 2) {
    value = value.replace(/^(\d\d)(\d{0,5})/, '($1) $2');
  } else {
    value = value.replace(/^(\d*)/, '($1');
  }
  return value.substring(0, 15);
}

document.getElementById('cpf')?.addEventListener('input', (e) => {
  e.target.value = formatCPF(e.target.value);
});
document.getElementById('telefone')?.addEventListener('input', (e) => {
  e.target.value = formatTelefone(e.target.value);
});

function validateCPF(cpf) {
  cpf = cpf.replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  return true;
}

function validatePhone(phone) {
  phone = phone.replace(/\D/g, '');
  return phone.length === 10 || phone.length === 11;
}

// --- MODAL E FORMULÁRIO DE PADRINHO ---
const padrinhoModal = document.getElementById('padrinho-modal');
const padrinhoForm = document.getElementById('padrinho-form');
const padrinhoSubmitButton = document.getElementById('padrinho-submit-button');

document.getElementById('open-padrinho-modal-button')?.addEventListener('click', () => padrinhoModal.classList.remove('hidden'));
document.getElementById('padrinho-modal-close-button')?.addEventListener('click', () => padrinhoModal.classList.add('hidden'));

document.getElementById('padrinho-telefone')?.addEventListener('input', (e) => {
  e.target.value = formatTelefone(e.target.value);
});

if (padrinhoForm) {
  padrinhoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!db) {
      showModal('error', 'Erro de Conexão', 'O banco de dados não está disponível.');
      return;
    }
    if (!padrinhoForm['lgpd-padrinho'].checked) {
      showModal('error', 'Termos não aceitos', 'Você precisa aceitar a Política de Privacidade para continuar.');
      return;
    }
    if (!validatePhone(padrinhoForm['padrinho-telefone'].value)) {
      showModal('error', 'Erro de Validação', 'O número de telefone inserido é inválido.');
      return;
    }

    padrinhoSubmitButton.disabled = true;
    padrinhoSubmitButton.innerHTML = spinnerSVG('Enviando...');

    const formData = {
      nome: padrinhoForm['padrinho-nome'].value,
      oab: padrinhoForm['padrinho-oab'].value,
      email: padrinhoForm['padrinho-email'].value,
      telefone: padrinhoForm['padrinho-telefone'].value,
      area: padrinhoForm['padrinho-area'].value,
      status: 'pendente',
      dataEnvio: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, paths.padrinhoCandidatos), formData);
      padrinhoModal.classList.add('hidden');
      showModal('success', 'Candidatura Enviada!', 'Agradecemos seu interesse! Sua candidatura foi enviada e será analisada pela nossa equipe.');
      padrinhoForm.reset();
    } catch (error) {
      console.error('Erro ao enviar candidatura de padrinho: ', error);
      showModal('error', 'Erro ao Enviar', 'Não foi possível enviar sua candidatura. Tente novamente.');
    } finally {
      padrinhoSubmitButton.disabled = false;
      padrinhoSubmitButton.textContent = 'Enviar Candidatura';
    }
  });
}

// --- ARTIGOS ---
function listenToArticles() {
  if (!db) return;
  const articlesRef = collection(db, paths.articles);
  const q = query(articlesRef, where('published', '==', true));

  onSnapshot(
    q,
    (snapshot) => {
      let articles = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      articles.sort((a, b) => {
        const timeA = a.approvedAt ? a.approvedAt.toMillis() : 0;
        const timeB = b.approvedAt ? b.approvedAt.toMillis() : 0;
        return timeB - timeA;
      });
      renderArticles(articles);
    },
    (error) => {
      console.error('Erro ao buscar artigos: ', error);
      const container = document.getElementById('articles-container');
      if (container) {
        container.innerHTML = `<p class="col-span-full text-center text-red-500">Não foi possível carregar os artigos.</p>`;
      }
    }
  );
}

function renderArticles(articles) {
  const container = document.getElementById('articles-container');
  if (!container) return;

  if (articles.length === 0) {
    container.innerHTML = `<p class="col-span-full text-center text-gray-500 py-8">Nenhum artigo publicado no momento.</p>`;
    return;
  }

  container.innerHTML = articles
    .map((article) => {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = article.content;
      const sanitizedContent = tempDiv.textContent || tempDiv.innerText || '';
      const previewText = sanitizedContent.substring(0, 120);
      const approvedDate = article.approvedAt ? article.approvedAt.toDate().toLocaleDateString('pt-BR') : 'N/A';

      const articleData = encodeURIComponent(
        JSON.stringify({
          title: article.title,
          content: article.content,
          authorName: article.authorName,
          approvedAt: article.approvedAt ? article.approvedAt.toMillis() : null,
        })
      );

      return `
                <div class="bg-white rounded-xl overflow-hidden card-shadow flex flex-col cursor-pointer" onclick="window.openArticleModal(event, '${articleData}')">
                     <div class="p-6 flex-grow">
                        <h3 class="text-xl font-bold mt-4 text-[#102A43] hover:text-[#D4AF37] transition">
                           ${article.title}
                        </h3>
                        <p class="mt-2 text-gray-600">${previewText}...</p>
                     </div>
                     <div class="p-6 pt-0 mt-auto text-sm text-gray-500 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <span class="flex items-center space-x-2">
                            <i data-feather="user" class="w-4 h-4"></i>
                            <span>${article.authorName}</span>
                        </span>
                        <span class="flex items-center space-x-2">
                            <i data-feather="calendar" class="w-4 h-4"></i>
                            <span>${approvedDate}</span>
                        </span>
                    </div>
                 </div>`;
    })
    .join('');
  feather.replace();
}

// Estado de carregamento inicial (evita a seção "Artigos" aparecer vazia por um instante)
const articlesContainer = document.getElementById('articles-container');
if (articlesContainer) {
  articlesContainer.innerHTML = Array(3).fill('<div class="skeleton-card"></div>').join('');
}

const articleViewModal = document.getElementById('article-view-modal');
window.openArticleModal = (event, articleJSONEncoded) => {
  try {
    const article = JSON.parse(decodeURIComponent(articleJSONEncoded));
    const approvedDate = article.approvedAt ? new Date(article.approvedAt).toLocaleDateString('pt-BR') : 'N/A';

    document.getElementById('article-modal-title').textContent = article.title;
    document.getElementById('article-modal-content').innerHTML = article.content;
    document.getElementById('article-modal-meta').innerHTML = `
                    <span class="flex items-center space-x-2">
                        <i data-feather="user" class="w-4 h-4"></i>
                        <span>Por ${article.authorName}</span>
                    </span>
                    <span class="flex items-center space-x-2">
                        <i data-feather="calendar" class="w-4 h-4"></i>
                        <span>Publicado em ${approvedDate}</span>
                    </span>
                `;
    feather.replace();
    articleViewModal.classList.remove('hidden');
  } catch (e) {
    console.error('Erro ao processar JSON do artigo:', e);
    showModal('error', 'Erro de Leitura', 'Não foi possível carregar o conteúdo completo do artigo devido a um erro de formatação.');
  }
};

document.getElementById('article-modal-close-button')?.addEventListener('click', () => {
  articleViewModal.classList.add('hidden');
});

// --- LIGHTBOX ---
window.openLightbox = (src, alt) => {
  lightboxImage.src = src;
  lightboxImage.alt = alt;
  lightboxCaption.textContent = alt;
  lightboxModal.classList.remove('hidden');
  lightboxModal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  feather.replace();
};

document.getElementById('lightbox-close-button')?.addEventListener('click', () => {
  lightboxModal.classList.add('hidden');
  lightboxModal.classList.remove('flex');
  document.body.style.overflow = '';
});

// Fecha o lightbox com a tecla Esc (melhoria de acessibilidade)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && lightboxModal.classList.contains('flex')) {
    lightboxModal.classList.add('hidden');
    lightboxModal.classList.remove('flex');
    document.body.style.overflow = '';
  }
});

// --- MODAL DE STATUS ---
function showModal(type, title, message) {
  modalTitle.textContent = title;
  modalMessage.textContent = message;

  modalIcon.innerHTML = '';
  if (type === 'success') {
    modalIcon.className = 'mx-auto w-16 h-16 rounded-full flex items-center justify-center bg-green-100';
    modalIcon.innerHTML = `<i data-feather="check" class="w-10 h-10 text-green-600"></i>`;
  } else {
    modalIcon.className = 'mx-auto w-16 h-16 rounded-full flex items-center justify-center bg-red-100';
    modalIcon.innerHTML = `<i data-feather="x" class="w-10 h-10 text-red-600"></i>`;
  }
  feather.replace();
  statusModal.classList.remove('hidden');
}

document.getElementById('modal-close-button')?.addEventListener('click', () => {
  statusModal.classList.add('hidden');
});

function spinnerSVG(label) {
  return `<svg class="animate-spin -ml-1 mr-3 h-5 w-5 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>${label}`;
}

// --- NAVEGAÇÃO, ANIMAÇÕES E CARROSSEL ---
feather.replace();

document.addEventListener('DOMContentLoaded', () => {
  const sections = document.querySelectorAll('.section');
  const navLinks = document.querySelectorAll('.nav-link');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileMenuButton = document.getElementById('mobile-menu-button');

  const animatedElements = document.querySelectorAll('[data-animate]');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    },
    { threshold: 0.1 }
  );
  animatedElements.forEach((el) => observer.observe(el));

  const switchPage = (hash) => {
    const targetId = hash ? hash.substring(1) : 'inicio';

    let foundPage = false;
    sections.forEach((section) => {
      const isActive = section.id === targetId;
      section.classList.toggle('active', isActive);
      if (isActive) foundPage = true;
    });

    if (!foundPage) {
      document.getElementById('inicio').classList.add('active');
    }

    navLinks.forEach((link) => {
      const linkHash = link.getAttribute('href');
      const isActive = (foundPage && linkHash === hash) || (!foundPage && linkHash === '#inicio');
      link.classList.toggle('active', isActive);
    });

    const targetSection = document.getElementById(targetId);
    if (targetSection) {
      window.scrollTo({
        top: targetSection.offsetTop - document.getElementById('header').offsetHeight,
        behavior: 'smooth',
      });
    }

    mobileMenu.classList.add('hidden');
  };

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', function (e) {
      e.preventDefault();
      const hash = this.getAttribute('href');
      if (hash === '#') return;
      switchPage(hash);
      history.pushState(null, null, hash);
    });
  });

  mobileMenuButton.addEventListener('click', () => {
    const isHidden = mobileMenu.classList.toggle('hidden');
    mobileMenuButton.setAttribute('aria-expanded', String(!isHidden));
  });

  const initialHash = window.location.hash || '#inicio';
  switchPage(initialHash);

  // --- CARROSSEL ---
  function setupCarousels() {
    const carousels = document.querySelectorAll('.carousel-container');

    carousels.forEach((carousel) => {
      const slides = carousel.querySelectorAll('.carousel-slide');
      const prevButton = carousel.querySelector('.carousel-prev');
      const nextButton = carousel.querySelector('.carousel-next');

      if (slides.length <= 1) {
        if (prevButton) prevButton.style.display = 'none';
        if (nextButton) nextButton.style.display = 'none';
        if (slides.length === 1) slides[0].classList.add('active');
        return;
      }

      let currentSlideIndex = 0;

      function showSlide(index) {
        slides.forEach((slide, i) => {
          slide.classList.toggle('active', i === index);
        });
      }

      prevButton.addEventListener('click', () => {
        currentSlideIndex = (currentSlideIndex - 1 + slides.length) % slides.length;
        showSlide(currentSlideIndex);
      });

      nextButton.addEventListener('click', () => {
        currentSlideIndex = (currentSlideIndex + 1) % slides.length;
        showSlide(currentSlideIndex);
      });

      showSlide(currentSlideIndex);
    });
  }

  setupCarousels();
  feather.replace();
});
