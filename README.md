<div align="center">

# 🛡️ Justiça Popular Digital

**Assistência jurídica gratuita para vítimas de crimes digitais, fraudes online e vazamento de dados, com estudantes de Direito e advogados voluntários.**

![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) ![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?logo=tailwindcss&logoColor=white) ![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black)

<img src="docs/tela.png" alt="Página inicial" width="85%">

</div>

---

## O que tem

**Site público**
- Explica o projeto, como funciona o atendimento e quem são os padrinhos (advogados que orientam).
- **Formulário de pedido de assistência**, gravado no Firestore.
- Artigos, mídias, página de apoio e política de privacidade.

**Painel administrativo** (`/admin`)
- Login da equipe e acompanhamento dos pedidos recebidos.

## Como rodar

```bash
cp .env.example .env      # preencha com os dados do seu projeto Firebase
npm install
npm run dev
```

As regras de segurança do banco estão em `firestore.rules`. Publique com `firebase deploy --only firestore:rules,hosting`.


---

<div align="center"><sub>Feito por <a href="https://github.com/wellogtonf9-prog">Wellington Ferreira</a></sub></div>
