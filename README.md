# ELETRO URNAS — E-Commerce

Projeto da disciplina **Programação para Web (GPE02M30026)** — N2 / AT2.
**Professor:** Ranyelson Neres Carvalho — Centro Universitário Católica

Loja virtual de eletrônicos com arquitetura **cliente-servidor**:

| Camada | Tecnologia | Pasta |
|---|---|---|
| Frontend | HTML5, CSS3 e JavaScript puro (DOM + `fetch`) | `frontend/` |
| Backend | Node.js + Express (API REST em JSON) | `backend/` |
| Banco de dados | MySQL 8 (relacional) | `database/` |

O frontend nunca acessa o banco diretamente: tudo passa pela API em `/api`.

---

## Requisitos

- Node.js 18 ou superior
- MySQL 8 em execução (local ou remoto)

## Instalação e execução

```bash
git clone https://github.com/isaacalonco/ELETRO-URNAS.git
cd ELETRO-URNAS/backend
npm install
```

1. **Variáveis de ambiente:** copie `backend/.env.example` para `backend/.env` e preencha os dados do seu MySQL:

   ```env
   PORT=3000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=sua_senha_do_mysql
   DB_NAME=eletro_urnas
   JWT_SECRET=um_texto_longo_e_aleatorio
   ```

   Se a senha tiver `#`, coloque-a entre aspas: `DB_PASSWORD="abc#123"`.

2. **Banco de dados:** crie as tabelas e os dados iniciais com:

   ```bash
   npm run db:setup
   ```

   Ou execute `database/schema.sql` manualmente no MySQL Workbench. Se o banco já existir, o `db:setup` não altera nada, para proteger contas e pedidos já cadastrados. Para **apagar tudo** e voltar aos dados iniciais, use `npm run db:reset`.

3. **Iniciar:**

   ```bash
   npm start
   ```

   Acesse **http://localhost:3000**. O próprio Express serve o frontend e a API na mesma porta.

## Credenciais de demonstração

Valem apenas para o ambiente de avaliação.

| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | `admin@eletrournas.com` | `Admin@123` |
| Cliente | `cliente@eletrournas.com` | `Cliente@123` |

Novos clientes podem se cadastrar pela loja. O cadastro público sempre cria perfil **cliente**.

---

## Funcionalidades

**Loja (`index.html`)**
- Catálogo carregado da API, com busca por nome, filtro por categoria, ordenação (destaques, menor preço, maior preço, nome) e aviso quando não há resultados.
- Produtos com estoque zero aparecem como indisponíveis e não podem ser adicionados ao carrinho.
- Carrinho com aumento, redução e remoção de itens, limitado ao estoque disponível. Ele fica salvo no navegador, por isso continua igual depois do login.
- Cálculo automático de quantidade, subtotal, desconto e valor final.
- Login, cadastro, identificação do usuário e logout.
- A finalização exige login e endereço de entrega. O endereço é preenchido automaticamente pelo CEP (ViaCEP, consultado pelo backend). O backend recalcula tudo a partir do banco e grava o pedido numa transação.
- **Meus pedidos:** histórico com itens, endereço, valores e a etapa atual do pedido. O cliente pode cancelar enquanto o pedido estiver "Confirmado".
- **Minha conta:** alteração de nome, e-mail e senha (exige a senha atual).

**Painel administrativo (`admin.html`, só para administradores)**
- Indicadores: produtos ativos, estoque baixo, esgotados, unidades, pedidos, pedidos a enviar, cancelados, faturamento e clientes.
- Cadastro, edição, desativação e reativação de produtos, com envio de imagem do computador (PNG, JPG ou WEBP de até 2 MB).
- Movimentações de estoque (entrada, saída e ajuste) e histórico filtrável.
- Pedidos de todos os clientes, com filtro por situação, avanço de etapa e cancelamento.

## Regras de negócio

- **Desconto:** compras a partir de **R$ 300,00** ganham **10%**. Abaixo disso, o cupom `ORELHA10` também dá 10%. Os descontos não se somam. A mesma regra roda no frontend (`Carrinho.calcularDesconto`) e no backend (`CalculadoraPedido`).
- **Estoque mínimo:** cada produto tem um `estoque_minimo` (padrão 3). O produto aparece como **estoque baixo** quando `estoque <= estoque_minimo` e como **esgotado** quando `estoque = 0`.
- **Entrada:** soma ao saldo. **Saída administrativa:** subtrai e exige motivo. **Ajuste:** informa o novo saldo contado e exige motivo.
- **Venda:** baixa automática do estoque com registro de saída vinculado ao pedido.
- O estoque nunca fica negativo. Isso é validado na API e por `CHECK` no banco.
- **Concorrência:** a finalização usa `SELECT ... FOR UPDATE` dentro de uma transação. Duas compras simultâneas não vendem além do saldo, e qualquer falha desfaz tudo (rollback).
- Os preços enviados pelo frontend são ignorados. O backend usa apenas os preços do banco, e cada item do pedido guarda o preço unitário do momento da compra.
- **Etapas do pedido:** Confirmado → Em separação → Enviado → Entregue, sempre na ordem (não dá para pular etapa).
- **Cancelamento:** o cliente cancela só pedidos "Confirmado"; o administrador cancela até "Em separação". O cancelamento devolve os itens ao estoque com uma entrada "Cancelamento do pedido #X", na mesma transação. Pedidos cancelados não entram no faturamento.

## Segurança

- Senhas com hash bcrypt; sessão em cookie `httpOnly` + `sameSite=strict` com JWT de 8 horas.
- Permissões verificadas no backend em todas as rotas restritas (inclusive o acesso a `admin.html`).
- Limite de 10 tentativas de login sem sucesso a cada 15 minutos por IP (`express-rate-limit`).
- Cabeçalhos de segurança e Content-Security-Policy com `helmet`.
- Upload aceita apenas PNG, JPG ou WEBP de até 2 MB e confere a assinatura binária do arquivo, não só a extensão.
- Todo texto vindo do banco é escapado antes de ir para o HTML.

## Modelo de dados

`categorias` 1—N `produtos` · `usuarios` 1—N `pedidos` · `pedidos` 1—N `itens_pedido` N—1 `produtos` · `produtos` 1—N `movimentacoes_estoque` (com `usuario_id` e `pedido_id` opcionais)

O script completo está em [`database/schema.sql`](database/schema.sql).

## API

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/api/auth/cadastro` | público | Cadastro de cliente |
| POST | `/api/auth/login` | público | Login (cookie httpOnly com JWT) |
| POST | `/api/auth/logout` | público | Encerra a sessão |
| GET | `/api/auth/me` | público | Usuário da sessão atual |
| GET | `/api/categorias` | público | Lista categorias |
| GET | `/api/produtos?busca=&categoria=` | público | Lista produtos ativos |
| GET | `/api/produtos/:id` | público | Detalhe de um produto |
| GET | `/api/regras-desconto` | público | Valor mínimo e taxa de desconto |
| POST | `/api/cupons/validar` | público | Valida um cupom |
| GET | `/api/cep/:cep` | público | Busca endereço pelo CEP (ViaCEP) |
| GET/PUT | `/api/conta` | logado | Consulta / altera nome e e-mail |
| PUT | `/api/conta/senha` | logado | Altera a senha |
| POST | `/api/pedidos` | logado | Finaliza a compra |
| GET | `/api/pedidos/meus` | logado | Pedidos do usuário logado |
| GET | `/api/pedidos/:id` | dono ou admin | Detalhe de um pedido |
| POST | `/api/pedidos/:id/cancelar` | dono ou admin | Cancela e devolve o estoque |
| GET | `/api/admin/resumo` | admin | Indicadores do painel |
| GET/POST | `/api/admin/produtos` | admin | Lista (inclui inativos) / cadastra |
| GET/PUT | `/api/admin/produtos/:id` | admin | Consulta / edita |
| PATCH | `/api/admin/produtos/:id/status` | admin | Ativa ou desativa |
| POST | `/api/admin/uploads` | admin | Envia imagem de produto (multipart, campo `imagem`) |
| GET | `/api/admin/pedidos` | admin | Pedidos de todos os clientes |
| PATCH | `/api/admin/pedidos/:id/situacao` | admin | Avança a etapa do pedido |
| GET/POST | `/api/admin/estoque/movimentacoes` | admin | Histórico / registra movimentação |

Códigos de resposta: `200`/`201` sucesso · `400` dados inválidos · `401` não autenticado ou credenciais inválidas · `403` sem permissão · `404` não encontrado · `409` conflito (e-mail duplicado, estoque insuficiente, etapa inválida) · `429` tentativas demais · `503` banco ou serviço de CEP indisponível · `500` erro interno.

## Estrutura

```text
ELETRO-URNAS/
├── backend/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js
│       ├── config/db.js
│       ├── middlewares/   (auth, upload)
│       ├── routes/        (auth, conta, catalogo, pedidos, admin)
│       ├── services/      (CalculadoraPedido, pedidoService, estoqueService, produtoService)
│       ├── scripts/setup-db.js
│       └── utils/         (ErroApi, validacao)
├── database/
│   └── schema.sql
└── frontend/
    ├── index.html
    ├── admin.html
    ├── assets/          (imagens; uploads/ recebe as imagens enviadas pelo painel)
    ├── css/  (reset, tokens, styles, admin)
    └── js/
        ├── api.js     (classe ApiCliente: requisições HTTP/JSON)
        ├── logico.js  (classes Produto e Carrinho, regras e estado)
        ├── ui.js      (DOM da loja)
        └── admin.js   (DOM do painel)
```
