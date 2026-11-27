'use strict';

const $ = (seletor, contexto = document) => contexto.querySelector(seletor);
const $$ = (seletor, contexto = document) => [...contexto.querySelectorAll(seletor)];

const ROTULOS_TIPO = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste' };
const ROTULOS_SITUACAO = { normal: 'Normal', baixo: 'Estoque baixo', esgotado: 'Esgotado' };

let produtosAdmin = [];
let categoriasAdmin = [];
let temporizadorAviso = null;

function avisar(mensagem, tipo = 'sucesso') {
  const toast = $('#toast-notification');
  const texto = $('#toast-text');
  const icone = $('.toast-icon', toast);
  if (!toast || !texto) return;

  texto.textContent = mensagem;
  icone.textContent = tipo === 'erro' ? '!' : '✓';
  icone.style.color = tipo === 'erro' ? '#ff4757' : '#2ed573';
  icone.style.background = tipo === 'erro' ? 'rgba(255, 71, 87, 0.2)' : 'rgba(46, 213, 115, 0.2)';
  toast.classList.add('is-show');

  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => toast.classList.remove('is-show'), 4000);
}

function mostrarAlerta(mensagens, tipo) {
  const alerta = $('#admin-alert');
  if (!mensagens || mensagens.length === 0) {
    alerta.hidden = true;
    return;
  }

  let itens = '';
  for (let i = 0; i < mensagens.length; i++) {
    itens += '<li>' + escaparHtml(mensagens[i]) + '</li>';
  }
  alerta.className = 'form-feedback admin-alert' + (tipo === 'sucesso' ? ' is-success' : '');
  alerta.innerHTML = '<ul>' + itens + '</ul>';
  alerta.hidden = false;
  alerta.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function tratarErro(erro) {
  if (erro.status === 401 || erro.status === 403) {
    window.location.href = 'index.html?acesso=negado';
    return;
  }
  let mensagens = erro.detalhes && erro.detalhes.length > 0 ? erro.detalhes : [erro.message];
  mostrarAlerta(mensagens, 'erro');
  avisar(erro.message, 'erro');
}

function seloEstoque(produto) {
  return '<span class="admin-badge admin-badge--' + produto.situacaoEstoque + '">' +
    produto.estoque + ' un. · ' + ROTULOS_SITUACAO[produto.situacaoEstoque] + '</span>';
}

function trocarSecao(secao) {
  $$('.admin-tab').forEach(tab => tab.classList.toggle('is-active', tab.dataset.secao === secao));
  $$('.admin-section').forEach(elemento => {
    elemento.hidden = elemento.id !== 'secao-' + secao;
  });
  mostrarAlerta([]);

  if (secao === 'resumo') carregarResumo();
  if (secao === 'produtos') carregarProdutos();
  if (secao === 'estoque') carregarEstoque();
  if (secao === 'pedidos') carregarPedidos();
}

async function carregarResumo() {
  try {
    const resumo = await api.get('/admin/resumo');
    produtosAdmin = await api.get('/admin/produtos');

    const indicadores = [
      { rotulo: 'Produtos ativos', valor: resumo.produtosAtivos + ' / ' + resumo.produtosCadastrados },
      { rotulo: 'Estoque baixo', valor: resumo.produtosEstoqueBaixo, alerta: resumo.produtosEstoqueBaixo > 0 },
      { rotulo: 'Esgotados', valor: resumo.produtosEsgotados, alerta: resumo.produtosEsgotados > 0 },
      { rotulo: 'Unidades em estoque', valor: resumo.unidadesEmEstoque },
      { rotulo: 'Pedidos registrados', valor: resumo.pedidosRegistrados },
      { rotulo: 'Pedidos a enviar', valor: resumo.pedidosAEnviar, alerta: resumo.pedidosAEnviar > 0 },
      { rotulo: 'Pedidos cancelados', valor: resumo.pedidosCancelados },
      { rotulo: 'Faturamento', valor: formatarMoeda(resumo.faturamento) },
      { rotulo: 'Clientes', valor: resumo.clientesCadastrados }
    ];

    let html = '';
    for (const indicador of indicadores) {
      html += `
        <div class="admin-kpi ${indicador.alerta ? 'is-alert' : ''}">
          <span class="admin-kpi__label">${indicador.rotulo}</span>
          <strong class="admin-kpi__value">${escaparHtml(indicador.valor)}</strong>
        </div>
      `;
    }
    $('#admin-kpis').innerHTML = html;

    const criticos = produtosAdmin.filter(produto => produto.ativo && produto.situacaoEstoque !== 'normal');
    if (criticos.length === 0) {
      $('#admin-alertas-estoque').innerHTML = '<p class="orders-empty">Nenhum produto com estoque baixo ou esgotado.</p>';
      return;
    }

    let linhas = '';
    for (let i = 0; i < criticos.length; i++) {
      linhas += `
        <tr>
          <td>${criticos[i].codigo}</td>
          <td>${escaparHtml(criticos[i].nome)}</td>
          <td>${criticos[i].estoqueMinimo}</td>
          <td>${seloEstoque(criticos[i])}</td>
          <td><button type="button" class="btn-admin-small" data-repor="${criticos[i].codigo}">Repor</button></td>
        </tr>
      `;
    }
    $('#admin-alertas-estoque').innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Cód.</th><th>Produto</th><th>Mínimo</th><th>Saldo</th><th></th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    `;
  } catch (erro) {
    tratarErro(erro);
  }
}

async function carregarCategoriasAdmin() {
  categoriasAdmin = await api.get('/categorias');
  let opcoes = '<option value="">Selecione...</option>';
  for (const categoria of categoriasAdmin) {
    opcoes += '<option value="' + categoria.id + '">' + escaparHtml(categoria.nome) + '</option>';
  }
  $('#select-categoria').innerHTML = opcoes;
}

async function carregarProdutos() {
  try {
    produtosAdmin = await api.get('/admin/produtos');
    renderizarTabelaProdutos();
  } catch (erro) {
    tratarErro(erro);
  }
}

function renderizarTabelaProdutos() {
  const termo = $('#busca-produtos-admin').value.trim().toLowerCase();
  const lista = produtosAdmin.filter(produto => produto.nome.toLowerCase().includes(termo));

  if (lista.length === 0) {
    $('#tabela-produtos').innerHTML = '<p class="orders-empty">Nenhum produto encontrado.</p>';
    return;
  }

  let linhas = '';
  for (let i = 0; i < lista.length; i++) {
    let produto = lista[i];
    linhas += `
      <tr class="${produto.ativo ? '' : 'is-inactive'}">
        <td>${produto.codigo}</td>
        <td><img src="${escaparHtml(produto.imagem)}" alt="" class="admin-thumb" /></td>
        <td>${escaparHtml(produto.nome)}${produto.destaque ? ' <span class="admin-badge">Destaque</span>' : ''}</td>
        <td>${escaparHtml(produto.categoriaNome)}</td>
        <td>${formatarMoeda(produto.preco)}</td>
        <td>${seloEstoque(produto)}</td>
        <td>${produto.ativo ? 'Ativo' : 'Inativo'}</td>
        <td class="admin-actions">
          <button type="button" class="btn-admin-small" data-editar="${produto.codigo}">Editar</button>
          <button type="button" class="btn-admin-small" data-repor="${produto.codigo}">Estoque</button>
          <button type="button" class="btn-admin-small ${produto.ativo ? 'is-danger' : ''}" data-status="${produto.codigo}" data-ativo="${produto.ativo ? '0' : '1'}">
            ${produto.ativo ? 'Desativar' : 'Reativar'}
          </button>
        </td>
      </tr>
    `;
  }

  $('#tabela-produtos').innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Cód.</th><th></th><th>Nome</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Status</th><th>Ações</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
  `;
}

function validarFormularioProduto(dados, edicao) {
  let erros = [];
  if (dados.nome.length < 3) erros.push('Informe o nome do produto (mínimo 3 caracteres).');
  if (!dados.categoriaId) erros.push('Selecione a categoria.');
  if (!(dados.preco > 0)) erros.push('Informe um preço maior que zero.');
  if (!edicao && (!Number.isInteger(dados.estoque) || dados.estoque < 0)) erros.push('O estoque inicial deve ser um inteiro maior ou igual a zero.');
  if (!Number.isInteger(dados.estoqueMinimo) || dados.estoqueMinimo < 0) erros.push('O estoque mínimo deve ser um inteiro maior ou igual a zero.');
  if (dados.imagem === '') erros.push('Informe a imagem do produto.');
  return erros;
}

function lerFormularioProduto(form) {
  return {
    nome: form.nome.value.trim(),
    categoriaId: Number(form.categoriaId.value),
    preco: Number(form.preco.value),
    estoque: form.estoque.value === '' ? 0 : Number(form.estoque.value),
    estoqueMinimo: form.estoqueMinimo.value === '' ? 3 : Number(form.estoqueMinimo.value),
    imagem: form.imagem.value.trim(),
    descricao: form.descricao.value.trim(),
    specs: form.specs.value.split('\n'),
    destaque: form.destaque.checked
  };
}

function iniciarEdicaoProduto(codigo) {
  const produto = produtosAdmin.find(item => item.codigo === codigo);
  if (!produto) return;

  const form = $('#form-produto');
  form.codigo.value = produto.codigo;
  form.nome.value = produto.nome;
  form.categoriaId.value = produto.categoriaId;
  form.preco.value = produto.preco;
  form.estoqueMinimo.value = produto.estoqueMinimo;
  form.imagem.value = produto.imagem;
  atualizarPreviewImagem();
  form.descricao.value = produto.descricao;
  form.specs.value = produto.specs.join('\n');
  form.destaque.checked = produto.destaque;

  $('#campo-estoque-inicial').hidden = true;
  $('#form-produto-titulo').textContent = 'Editar produto #' + produto.codigo;
  $('#btn-salvar-produto').textContent = 'Salvar alterações';
  $('#btn-cancelar-edicao').hidden = false;
  mostrarAlerta([]);
  form.scrollIntoView({ behavior: 'smooth' });
}

function cancelarEdicaoProduto() {
  const form = $('#form-produto');
  form.reset();
  form.codigo.value = '';
  atualizarPreviewImagem();
  $('#upload-status').textContent = 'PNG, JPG ou WEBP de até 2 MB.';
  $('#campo-estoque-inicial').hidden = false;
  $('#form-produto-titulo').textContent = 'Cadastrar produto';
  $('#btn-salvar-produto').textContent = 'Cadastrar produto';
  $('#btn-cancelar-edicao').hidden = true;
}

function atualizarPreviewImagem() {
  const caminho = $('#form-produto').imagem.value.trim();
  const preview = $('#preview-imagem');
  preview.hidden = caminho === '';
  if (caminho !== '') preview.src = caminho;
}

async function enviarImagemProduto(e) {
  const arquivo = e.target.files[0];
  const status = $('#upload-status');
  if (!arquivo) return;

  if (arquivo.size > 2 * 1024 * 1024) {
    status.textContent = 'A imagem deve ter no máximo 2 MB.';
    e.target.value = '';
    return;
  }

  status.textContent = 'Enviando ' + arquivo.name + '...';
  try {
    const resposta = await api.enviarArquivo('/admin/uploads', 'imagem', arquivo);
    $('#form-produto').imagem.value = resposta.caminho;
    atualizarPreviewImagem();
    status.textContent = resposta.mensagem;
  } catch (erro) {
    status.textContent = erro.message;
  } finally {
    e.target.value = '';
  }
}

async function salvarProduto(e) {
  e.preventDefault();
  const form = e.target;
  const codigo = Number(form.codigo.value);
  const edicao = codigo > 0;
  const dados = lerFormularioProduto(form);

  const erros = validarFormularioProduto(dados, edicao);
  if (erros.length > 0) {
    mostrarAlerta(erros, 'erro');
    return;
  }

  const botao = $('#btn-salvar-produto');
  botao.disabled = true;
  try {
    const resposta = edicao ? await api.put('/admin/produtos/' + codigo, dados) : await api.post('/admin/produtos', dados);
    mostrarAlerta([resposta.mensagem + ' (' + resposta.produto.nome + ')'], 'sucesso');
    avisar(resposta.mensagem);
    cancelarEdicaoProduto();
    await carregarProdutos();
  } catch (erro) {
    tratarErro(erro);
  } finally {
    botao.disabled = false;
  }
}

async function alternarStatusProduto(codigo, ativar) {
  const produto = produtosAdmin.find(item => item.codigo === codigo);
  if (!ativar) {
    let confirmou = await confirmarAcao({
      titulo: 'Desativar produto?',
      mensagem: '"' + produto.nome + '" deixará de aparecer no catálogo. Você pode reativá-lo depois.',
      textoConfirmar: 'Desativar',
      textoCancelar: 'Voltar',
      tom: 'perigo'
    });
    if (!confirmou) {
      return;
    }
  }

  try {
    const resposta = await api.patch('/admin/produtos/' + codigo + '/status', { ativo: ativar });
    avisar(resposta.mensagem);
    mostrarAlerta([resposta.mensagem], 'sucesso');
    await carregarProdutos();
  } catch (erro) {
    tratarErro(erro);
  }
}

function preencherSelectsProdutos() {
  const ativos = produtosAdmin;
  let opcoesForm = '<option value="">Selecione o produto...</option>';
  let opcoesFiltro = '<option value="">Todos os produtos</option>';

  for (const produto of ativos) {
    let rotulo = '#' + produto.codigo + ' · ' + produto.nome + ' (saldo ' + produto.estoque + ')' + (produto.ativo ? '' : ' [inativo]');
    opcoesForm += '<option value="' + produto.codigo + '">' + escaparHtml(rotulo) + '</option>';
    opcoesFiltro += '<option value="' + produto.codigo + '">' + escaparHtml('#' + produto.codigo + ' · ' + produto.nome) + '</option>';
  }

  const selectForm = $('#select-produto-mov');
  const selecionado = selectForm.value;
  selectForm.innerHTML = opcoesForm;
  selectForm.value = selecionado;

  const selectFiltro = $('#filtro-mov-produto');
  const filtroAtual = selectFiltro.value;
  selectFiltro.innerHTML = opcoesFiltro;
  selectFiltro.value = filtroAtual;

  atualizarDicaSaldo();
}

function atualizarRotulosMovimentacao() {
  const tipo = $('#select-tipo-mov').value;
  const rotulosQuantidade = {
    entrada: 'Quantidade a adicionar *',
    saida: 'Quantidade a retirar *',
    ajuste: 'Novo saldo após contagem *'
  };
  $('#label-quantidade-mov').textContent = rotulosQuantidade[tipo];
  $('#label-motivo-mov').textContent = tipo === 'entrada' ? 'Motivo (opcional na entrada)' : 'Motivo * (obrigatório)';
  atualizarDicaSaldo();
}

function atualizarDicaSaldo() {
  const codigo = Number($('#select-produto-mov').value);
  const produto = produtosAdmin.find(item => item.codigo === codigo);
  $('#saldo-atual-mov').textContent = produto
    ? 'Saldo atual de ' + produto.nome + ': ' + produto.estoque + ' unidades (mínimo ' + produto.estoqueMinimo + ').'
    : '';
}

async function carregarEstoque() {
  try {
    produtosAdmin = await api.get('/admin/produtos');
    preencherSelectsProdutos();
    await carregarMovimentacoes();
  } catch (erro) {
    tratarErro(erro);
  }
}

async function carregarMovimentacoes() {
  const produtoId = $('#filtro-mov-produto').value;
  const tipo = $('#filtro-mov-tipo').value;
  const parametros = new URLSearchParams();
  if (produtoId) parametros.set('produtoId', produtoId);
  if (tipo) parametros.set('tipo', tipo);

  try {
    const movimentacoes = await api.get('/admin/estoque/movimentacoes?' + parametros.toString());
    if (movimentacoes.length === 0) {
      $('#tabela-movimentacoes').innerHTML = '<p class="orders-empty">Nenhuma movimentação encontrada.</p>';
      return;
    }

    let linhas = '';
    for (let i = 0; i < movimentacoes.length; i++) {
      let mov = movimentacoes[i];
      let sinal = mov.tipo === 'saida' ? '-' : (mov.quantidade > 0 ? '+' : '');
      linhas += `
        <tr>
          <td>${formatarData(mov.criadoEm)}</td>
          <td>${escaparHtml(mov.produto)}</td>
          <td><span class="admin-badge admin-badge--${mov.tipo}">${ROTULOS_TIPO[mov.tipo]}</span></td>
          <td>${sinal}${mov.quantidade}</td>
          <td>${mov.saldoAnterior} → <strong>${mov.saldoResultante}</strong></td>
          <td>${escaparHtml(mov.motivo || '-')}</td>
          <td>${escaparHtml(mov.usuario || '-')}</td>
        </tr>
      `;
    }

    $('#tabela-movimentacoes').innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Qtd.</th><th>Saldo</th><th>Motivo</th><th>Responsável</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    `;
  } catch (erro) {
    tratarErro(erro);
  }
}

async function registrarMovimentacaoEstoque(e) {
  e.preventDefault();
  const form = e.target;
  const dados = {
    produtoId: Number(form.produtoId.value),
    tipo: form.tipo.value,
    quantidade: form.quantidade.value === '' ? null : Number(form.quantidade.value),
    motivo: form.motivo.value.trim()
  };

  let erros = [];
  if (!dados.produtoId) erros.push('Selecione o produto.');
  if (dados.quantidade === null || !Number.isInteger(dados.quantidade)) {
    erros.push('Informe uma quantidade inteira.');
  } else if (dados.tipo !== 'ajuste' && dados.quantidade <= 0) {
    erros.push('A quantidade deve ser maior que zero.');
  } else if (dados.tipo === 'ajuste' && dados.quantidade < 0) {
    erros.push('O novo saldo não pode ser negativo.');
  }
  if (dados.tipo !== 'entrada' && dados.motivo === '') erros.push('Informe o motivo da movimentação.');

  if (erros.length > 0) {
    mostrarAlerta(erros, 'erro');
    return;
  }

  try {
    const resposta = await api.post('/admin/estoque/movimentacoes', dados);
    mostrarAlerta([resposta.mensagem], 'sucesso');
    avisar(resposta.mensagem);
    form.quantidade.value = '';
    form.motivo.value = '';
    await carregarEstoque();
  } catch (erro) {
    tratarErro(erro);
  }
}

function botoesPedido(pedido) {
  let html = '';
  if (pedido.proximaSituacao) {
    html += '<button type="button" class="btn-admin-small" data-avancar-pedido="' + pedido.id + '" data-situacao="' +
      escaparHtml(pedido.proximaSituacao) + '">Marcar como ' + escaparHtml(pedido.proximaSituacao) + '</button>';
  }
  if (pedido.situacao === 'Confirmado' || pedido.situacao === 'Em separação') {
    html += '<button type="button" class="btn-admin-small is-danger" data-cancelar-pedido="' + pedido.id + '">Cancelar pedido</button>';
  }
  return html || '<span class="admin-panel__hint">Sem ações</span>';
}

async function avancarPedido(pedidoId, situacao) {
  try {
    const resposta = await api.patch('/admin/pedidos/' + pedidoId + '/situacao', { situacao: situacao });
    avisar(resposta.mensagem);
    mostrarAlerta([resposta.mensagem], 'sucesso');
    await carregarPedidos();
  } catch (erro) {
    tratarErro(erro);
  }
}

async function cancelarPedidoAdmin(pedidoId) {
  let confirmou = await confirmarAcao({
    titulo: 'Cancelar pedido #' + pedidoId + '?',
    mensagem: 'Os itens voltarão ao estoque e o cliente verá o pedido como cancelado.',
    textoConfirmar: 'Sim, cancelar',
    textoCancelar: 'Voltar',
    tom: 'perigo'
  });
  if (!confirmou) {
    return;
  }
  try {
    const resposta = await api.post('/pedidos/' + pedidoId + '/cancelar');
    avisar(resposta.mensagem);
    mostrarAlerta([resposta.mensagem], 'sucesso');
    await carregarPedidos();
  } catch (erro) {
    tratarErro(erro);
  }
}

async function carregarPedidos() {
  try {
    const filtro = $('#filtro-pedidos-situacao').value;
    const todos = await api.get('/admin/pedidos');
    const pedidos = filtro === '' ? todos : todos.filter(pedido => pedido.situacao === filtro);
    if (pedidos.length === 0) {
      $('#tabela-pedidos').innerHTML = '<p class="orders-empty">Nenhum pedido encontrado.</p>';
      return;
    }

    let linhas = '';
    for (let i = 0; i < pedidos.length; i++) {
      let pedido = pedidos[i];
      let itens = '';
      for (let j = 0; j < pedido.itens.length; j++) {
        let item = pedido.itens[j];
        itens += '<li>' + item.quantidade + 'x ' + escaparHtml(item.nome) + ' · ' + formatarMoeda(item.precoUnitario) +
          ' = ' + formatarMoeda(item.subtotal) + '</li>';
      }

      linhas += `
        <tr>
          <td><strong>#${pedido.id}</strong></td>
          <td>${formatarData(pedido.criadoEm)}</td>
          <td>
            ${escaparHtml(pedido.cliente)}<br /><small>${escaparHtml(pedido.emailCliente)}</small>
            <div class="admin-endereco">${escaparHtml(pedido.endereco.logradouro + ', ' + pedido.endereco.numero + ' · ' +
              pedido.endereco.cidade + '/' + pedido.endereco.uf + ' · CEP ' + pedido.endereco.cep)}</div>
          </td>
          <td><ul class="admin-itens">${itens}</ul></td>
          <td>${formatarMoeda(pedido.subtotal)}</td>
          <td>- ${formatarMoeda(pedido.desconto)}</td>
          <td><strong>${formatarMoeda(pedido.total)}</strong></td>
          <td>${pedido.formaPagamento === 'cartao' ? 'Cartão' : 'Pix'}</td>
          <td><span class="admin-badge admin-badge--${pedido.situacao === 'Cancelado' ? 'esgotado' : (pedido.situacao === 'Entregue' ? 'normal' : 'baixo')}">${escaparHtml(pedido.situacao)}</span></td>
          <td><div class="admin-pedido-acoes">${botoesPedido(pedido)}</div></td>
        </tr>
      `;
    }

    $('#tabela-pedidos').innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Pedido</th><th>Data</th><th>Cliente / Entrega</th><th>Itens</th><th>Subtotal</th><th>Desconto</th><th>Total</th><th>Pagamento</th><th>Situação</th><th>Ações</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    `;
  } catch (erro) {
    tratarErro(erro);
  }
}

function abrirReposicao(codigo) {
  trocarSecao('estoque');
  setTimeout(() => {
    $('#select-produto-mov').value = String(codigo);
    $('#select-tipo-mov').value = 'entrada';
    atualizarRotulosMovimentacao();
    $('#form-movimentacao').quantidade.focus();
  }, 300);
}

async function iniciarPainel() {
  try {
    const usuario = await carregarSessao();
    if (!usuario || usuario.perfil !== 'admin') {
      window.location.href = 'index.html?acesso=negado';
      return;
    }
    $('#admin-user-name').textContent = usuario.nome;
    await carregarCategoriasAdmin();
    await carregarResumo();
  } catch (erro) {
    tratarErro(erro);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  iniciarPainel();

  $$('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => trocarSecao(tab.dataset.secao));
  });

  $('#form-produto').addEventListener('submit', salvarProduto);
  $('#btn-cancelar-edicao').addEventListener('click', cancelarEdicaoProduto);
  $('#busca-produtos-admin').addEventListener('input', renderizarTabelaProdutos);
  $('#form-movimentacao').addEventListener('submit', registrarMovimentacaoEstoque);
  $('#select-tipo-mov').addEventListener('change', atualizarRotulosMovimentacao);
  $('#select-produto-mov').addEventListener('change', atualizarDicaSaldo);
  $('#filtro-mov-produto').addEventListener('change', carregarMovimentacoes);
  $('#filtro-mov-tipo').addEventListener('change', carregarMovimentacoes);
  $('#filtro-pedidos-situacao').addEventListener('change', carregarPedidos);
  $('#input-upload').addEventListener('change', enviarImagemProduto);
  $('#form-produto').imagem.addEventListener('change', atualizarPreviewImagem);

  document.addEventListener('click', (e) => {
    const botaoEditar = e.target.closest('[data-editar]');
    const botaoRepor = e.target.closest('[data-repor]');
    const botaoStatus = e.target.closest('[data-status]');
    const botaoAvancar = e.target.closest('[data-avancar-pedido]');
    const botaoCancelar = e.target.closest('[data-cancelar-pedido]');

    if (botaoEditar) iniciarEdicaoProduto(Number(botaoEditar.dataset.editar));
    if (botaoRepor) abrirReposicao(Number(botaoRepor.dataset.repor));
    if (botaoStatus) alternarStatusProduto(Number(botaoStatus.dataset.status), botaoStatus.dataset.ativo === '1');
    if (botaoAvancar) avancarPedido(Number(botaoAvancar.dataset.avancarPedido), botaoAvancar.dataset.situacao);
    if (botaoCancelar) cancelarPedidoAdmin(Number(botaoCancelar.dataset.cancelarPedido));
  });

  $('#btn-admin-logout').addEventListener('click', async () => {
    try {
      await sair();
    } finally {
      window.location.href = 'index.html';
    }
  });
});
