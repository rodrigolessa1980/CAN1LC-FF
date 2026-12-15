# CAN1L eSports — Portal

Site oficial da guilda, construído a partir do **Mapeamento Estratégico V1.4**.
Visual preto profundo, vermelho intenso e prata, derivados do logo original.

## Como rodar no seu computador

1. Instale o **Node.js LTS** (https://nodejs.org).
2. Dê dois cliques em **`INICIAR.bat`**. Na primeira vez ele instala as dependências.
3. O navegador abre em **http://localhost:3000**.

Ou pelo terminal: `npm install` e depois `npm start`.

## Acesso de administrador

O administrador inicial é criado na primeira execução a partir do arquivo **`config.env`**
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`). A senha é gravada apenas como hash (bcrypt).

> Depois do primeiro login, troque a senha em **Meu perfil** e apague a linha
> `ADMIN_PASSWORD` do `config.env`. Nunca envie o `config.env` nem a pasta `data/` para o GitHub.

## O que já funciona

| Área | Conteúdo |
|---|---|
| **Site público** (`/`) | Hero "A matilha não recua", pilares, Matilha (DOG/CAT com contagem real), Arena, Ranking & Hall da Fama, CAN1L TV, Academy × Training Center, Store, Recrutamento (formulário funcional), Patrocinadores |
| **Entrar / Cadastro** (`/entrar`) | Login e cadastro de membro com escolha de classe **DOG (masculino)** ou **CAT (feminino)**. Todo cadastro entra como *pendente* |
| **Área do membro** (`/membros`) | Liberada só após aprovação. Painel, 6 trilhas do Training Center com progresso salvo, agenda com confirmação de presença/ausência, rotina semanal, lista da matilha, perfil e troca de senha |
| **Administração** (`/admin`) | Resumo, vídeos das trilhas (link do YouTube por módulo), aprovação/recusa de cadastros, edição de classe, função, papel e status, cadastro manual de membros, candidaturas do recrutamento com notas privadas, agenda de treinos (com público DOG/CAT/todos) e trilha de auditoria |

Papéis: administrador, gestor, treinador, capitão e membro. Status: pendente, ativo, recusado, desligado
(desligar revoga o acesso na hora).

Seguindo o mapeamento, o site **não publica números fictícios**: ranking, TV e loja aparecem como
"em breve" até existirem dados reais, e o line-up público mostra só membros aprovados que autorizaram.

## Tipos de usuário

- **ADM**: acesso total (administração, galeria, Pontos de Honra, agenda, todas as trilhas).
- **Membro**: Área do membro, Vídeos das trilhas (somente as da sua função), Ver o site e Sair.
- Não existe autocadastro: as contas são criadas pelo ADM em *Administração → Membros*, que também redefine senhas.

## Primeiro acesso, e-mail e recuperação de senha

- Login com **nick** (com ou sem DOG/CAT) ou e-mail. Contas novas usam a senha padrão `123456`.
- No primeiro acesso o membro cria uma senha nova e cadastra o e-mail (obrigatório).
- Um link de confirmação é enviado ao e-mail. Quem não confirmou vê um aviso, mas não é bloqueado.
- "Esqueci minha senha" envia um link (válido por 1 h) somente para e-mails confirmados.
- Envio de e-mails (confirmações, avisos e recuperação): Gmail da guilda via SMTP.
  Na Vercel: `SMTP_USER` = can1lfreefire@gmail.com, `MAIL_FROM` = can1lfreefire@gmail.com e
  `SMTP_PASS` = **senha de app** do Google (Conta Google → Segurança → Verificação em duas etapas →
  Senhas de app). A senha normal da conta não funciona. Alternativas: `BREVO_API_KEY` ou `RESEND_API_KEY`.
- ADM envia avisos em *Administração → Avisos por e-mail* e pode avisar ao criar um treino.

## Meu perfil (privado)

Cada membro tem *Meu perfil*: foto, e-mail, telefone/WhatsApp, localidade, etiquetas, UID, dispositivo e
até 3 links de vídeo. Somente o próprio membro vê e altera esses dados.

## Galeria de membros

*Administração → Galeria*: adicionar foto, editar, ocultar e excluir. As fotos são reduzidas no navegador
e guardadas no Supabase Storage (bucket público `galeria`), ou em `public/uploads/galeria` quando roda localmente.

## Vídeos de treinamento (YouTube)

Os vídeos **não ficam no site nem no servidor**. Em **Administração → Vídeos das trilhas**, cole o link
do YouTube de cada aula (`youtube.com/watch?v=…`, `youtu.be/…` ou `/shorts/…`). O site guarda só o ID
do vídeo e o membro assiste incorporado dentro do Training Center (player `youtube-nocookie`).
Dica: publique as aulas internas como **não listadas** no YouTube — elas tocam no site, mas não aparecem
em buscas nem no seu canal.

## Publicar na Vercel (demonstração)

Configure em *Settings → Environment Variables*: `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
`SESSION_SECRET` (texto longo aleatório) e `COOKIE_SECURE=true`.
Sem banco, na Vercel os dados ficam em `/tmp` e **são apagados periodicamente**.
Para dados permanentes: Vercel → *Storage* → *Create* → **Upstash for Redis** (plano grátis) →
conecte ao projeto. A Vercel cria `KV_REST_API_URL` e `KV_REST_API_TOKEN` e o site passa a gravar tudo
no banco automaticamente (cadastros, agenda, Pontos de Honra). Faça *Redeploy* depois de conectar.
As semanas em `seed/honra.json` são sempre carregadas.

## Estrutura

```
server.js        servidor (API, login, permissões)
trilhas.js       conteúdo das trilhas do Training Center
config.env       configuração local (copie de config.env.exemplo)
data/            banco de dados (db.json) e chave de sessão — faça backup
public/          páginas, estilos, scripts e logo
```

## Segurança aplicada

Senhas com bcrypt · cookie de sessão HttpOnly assinado · limite de tentativas de login ·
API só aceita JSON · cabeçalhos de segurança (CSP etc.) · área interna validada no servidor ·
registro de auditoria.

## Próximos passos (roadmap do mapeamento)

- **Store + InfinitePay**: a seção da loja já está preparada (camisetas, bonés, moletons e cursos).
  A integração de pagamento entra com rotas de checkout e webhook de confirmação no `server.js`,
  liberando cursos digitais após o pagamento.
- Publicar online (VPS ou serviço Node) com HTTPS e `COOKIE_SECURE=true` no `config.env`.
- Fase 2 do mapeamento: Arena com inscrições, ranking homologado, avaliações e VOD.
- Migração futura para Next.js + Supabase, conforme o Módulo 17, quando o volume crescer.
- Validar o uso comercial das marcas Garena/Free Fire presentes no logo (Módulo 19).
