// Configuração central do Firebase.
// As credenciais vêm do .env (via Vite `import.meta.env`) em vez de ficarem
// hardcoded no código-fonte. Veja .env.example para a lista de variáveis.
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const appId = import.meta.env.VITE_APP_ID || 'default-app-id';

let app;
try {
  app = initializeApp(firebaseConfig);
} catch (e) {
  console.error('Erro ao inicializar o Firebase. Verifique o arquivo .env:', e);
}

export const db = app ? getFirestore(app) : null;
export const auth = app ? getAuth(app) : null;

// Caminhos de coleção usados em todo o projeto (site público + plataforma).
// Centralizados aqui para evitar strings mágicas espalhadas pelo código.
export const paths = {
  casos: `/artifacts/${appId}/public/data/casos`,
  casoUpdates: (casoId) => `/artifacts/${appId}/public/data/casos/${casoId}/updates`,
  articles: `/artifacts/${appId}/public/data/articles`,
  padrinhoCandidatos: `/artifacts/${appId}/public/data/padrinho-candidatos`,
  users: 'users',
};
