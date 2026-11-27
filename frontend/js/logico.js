'use strict';

var nomeLoja = 'ELETRO URNAS';
var taxaDesconto = 0.10;
var taxaDescontoAutomatico = 0.10;
var valorMinimoDesconto = 300;
var campanhaBlackFriday = null;
var cupomAplicado = '';
var usuarioLogado = null;

const CHAVE_CARRINHO = 'eletro-urnas:carrinho';

const formatarMoeda = (valor) => {
  return Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
};

const formatarData = (valor) => {
  return new Date(valor).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

function escaparHtml(texto) {
  return String(texto === null || texto === undefined ? '' : texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class Produto {
  constructor(dados) {
    this.codigo = Number(dados.codigo);
    this.nome = dados.nome;
    this.categoria = dados.categoria;
    this.categoriaNome = dados.categoriaNome || dados.categoria;
    this.preco = Number(dados.preco);
    this.estoque = Number(dados.estoque);
    this.imagem = dados.imagem;
    this.descricao = dados.descricao || '';
    this.specs = Array.isArray(dados.specs) ? dados.specs : [];
    this.destaque = Boolean(dados.destaque);
  }

  temEstoque() {
    return this.estoque > 0;
  }

  correspondeABusca(termo) {
    return termo === '' || this.nome.toLowerCase().includes(termo);
  }

  pertenceACategoria(categoria) {
    return categoria === 'all' || this.categoria === categoria;
  }
}

class Carrinho {
  constructor() {
    this.itens = [];
  }

  obterItem(codigo) {
    for (let i = 0; i < this.itens.length; i++) {
      if (this.itens[i].produto.codigo === codigo) {
        return this.itens[i];
      }
    }
    return null;
  }

  adicionar(produto, quantidade = 1) {
    if (!produto || !produto.temEstoque()) {
      return { sucesso: false, mensagem: 'Produto indisponível no momento.' };
    }

    let itemExistente = this.obterItem(produto.codigo);

    if (itemExistente) {
      let novaQuantidade = itemExistente.quantidade + quantidade;
      if (novaQuantidade > produto.estoque) {
        return {
          sucesso: false,
          mensagem: 'Limite de estoque atingido (' + produto.estoque + ' unidades disponíveis).'
        };
      }
      itemExistente.quantidade = novaQuantidade;
    } else {
      if (quantidade > produto.estoque) {
        return {
          sucesso: false,
          mensagem: 'Quantidade solicitada maior que o estoque disponível.'
        };
      }
      this.itens.push({
        produto: produto,
        quantidade: quantidade
      });
    }

    this.salvar();
    return { sucesso: true, mensagem: produto.nome + ' adicionado ao carrinho!' };
  }

  aumentarQuantidade(codigo) {
    let item = this.obterItem(codigo);
    if (!item) return false;

    if (item.quantidade < item.produto.estoque) {
      item.quantidade++;
      this.salvar();
      return true;
    }
    return false;
  }

  diminuirQuantidade(codigo) {
    let item = this.obterItem(codigo);
    if (!item) return false;

    if (item.quantidade > 1) {
      item.quantidade--;
      this.salvar();
      return true;
    } else {
      return this.remover(codigo);
    }
  }

  remover(codigo) {
    let posicao = -1;
    for (let i = 0; i < this.itens.length; i++) {
      if (this.itens[i].produto.codigo === codigo) {
        posicao = i;
      }
    }

    if (posicao !== -1) {
      this.itens.splice(posicao, 1);
      this.salvar();
      return true;
    }
    return false;
  }

  obterQuantidadeTotal() {
    let total = 0;
    for (let i = 0; i < this.itens.length; i++) {
      total += this.itens[i].quantidade;
    }
    return total;
  }

  calcularSubtotal() {
    let subtotal = 0;
    for (let i = 0; i < this.itens.length; i++) {
      let item = this.itens[i];
      subtotal += item.produto.preco * item.quantidade;
    }
    return Math.round(subtotal * 100) / 100;
  }

  obterRegraDesconto() {
    let subtotal = this.calcularSubtotal();

    if (subtotal >= valorMinimoDesconto) {
      return 'automatico';
    } else if (cupomAplicado !== '') {
      return 'cupom';
    }
    return null;
  }

  obterTaxaDesconto() {
    let regra = this.obterRegraDesconto();
    if (regra === 'automatico') {
      return taxaDescontoAutomatico;
    } else if (regra === 'cupom') {
      return taxaDesconto;
    }
    return 0;
  }

  calcularDesconto() {
    return Math.round(this.calcularSubtotal() * this.obterTaxaDesconto() * 100) / 100;
  }

  calcularTotal() {
    let valorFinal = this.calcularSubtotal() - this.calcularDesconto();
    if (valorFinal > 0) {
      return Math.round(valorFinal * 100) / 100;
    }
    return 0;
  }

  paraRequisicao() {
    let itens = [];
    for (let i = 0; i < this.itens.length; i++) {
      itens.push({ codigo: this.itens[i].produto.codigo, quantidade: this.itens[i].quantidade });
    }
    return itens;
  }

  salvar() {
    try {
      localStorage.setItem(CHAVE_CARRINHO, JSON.stringify({ itens: this.paraRequisicao(), cupom: cupomAplicado }));
    } catch (erro) {
      return;
    }
  }

  lerSalvo() {
    try {
      let dados = JSON.parse(localStorage.getItem(CHAVE_CARRINHO) || 'null');
      if (dados && Array.isArray(dados.itens)) {
        return dados;
      }
    } catch (erro) {
      return { itens: [], cupom: '' };
    }
    return { itens: [], cupom: '' };
  }

  sincronizar(catalogo) {
    let referencia = this.itens.length > 0 ? this.paraRequisicao() : this.lerSalvo().itens;
    let avisos = [];

    this.itens = [];
    for (let i = 0; i < referencia.length; i++) {
      let produto = buscarProdutoPorCodigo(referencia[i].codigo, catalogo);
      let quantidade = Number(referencia[i].quantidade);

      if (!produto || !produto.temEstoque()) {
        avisos.push((produto ? produto.nome : 'Um produto') + ' não está mais disponível e foi removido do carrinho.');
      } else if (quantidade > produto.estoque) {
        this.itens.push({ produto: produto, quantidade: produto.estoque });
        avisos.push('A quantidade de ' + produto.nome + ' foi ajustada para ' + produto.estoque + ' (estoque atual).');
      } else if (quantidade > 0) {
        this.itens.push({ produto: produto, quantidade: quantidade });
      }
    }

    this.salvar();
    return avisos;
  }

  limpar() {
    while (this.itens.length > 0) {
      this.itens.pop();
    }
    this.salvar();
  }
}

let catalogoProdutos = [];
let categoriasLoja = [];

const meuCarrinho = new Carrinho();

function buscarProdutoPorCodigo(codigo, lista = catalogoProdutos) {
  let codigoNumero = Number(codigo);
  for (let i = 0; i < lista.length; i++) {
    if (lista[i].codigo === codigoNumero) {
      return lista[i];
    }
  }
  return null;
}

function obterProdutosFiltrados(categoria, termo) {
  let resultado = [];
  let termoNormalizado = (termo || '').trim().toLowerCase();

  for (let i = 0; i < catalogoProdutos.length; i++) {
    let p = catalogoProdutos[i];
    if (p.pertenceACategoria(categoria) && p.correspondeABusca(termoNormalizado)) {
      resultado.push(p);
    }
  }

  return resultado;
}

async function carregarCatalogo() {
  let dados = await api.get('/produtos');
  let lista = [];
  for (let i = 0; i < dados.length; i++) {
    lista.push(new Produto(dados[i]));
  }
  catalogoProdutos = lista;
  return lista;
}

async function carregarCategorias() {
  categoriasLoja = await api.get('/categorias');
  return categoriasLoja;
}

async function carregarRegraDesconto() {
  try {
    let regra = await api.get('/regras-desconto');
    valorMinimoDesconto = Number(regra.valorMinimo);
    taxaDesconto = Number(regra.taxa);
    taxaDescontoAutomatico = Number(regra.taxaAutomatica || regra.taxa);
    campanhaBlackFriday = regra.blackFriday && regra.blackFriday.ativa ? regra.blackFriday : null;
  } catch (erro) {
    return;
  }
}

async function validarCupom(codigo) {
  let resposta = await api.post('/cupons/validar', { cupom: codigo });
  cupomAplicado = resposta.cupom;
  meuCarrinho.salvar();
  return resposta;
}

function removerCupom() {
  cupomAplicado = '';
  meuCarrinho.salvar();
}

function restaurarCupomSalvo() {
  let salvo = meuCarrinho.lerSalvo();
  cupomAplicado = typeof salvo.cupom === 'string' ? salvo.cupom : '';
}

async function carregarSessao() {
  let resposta = await api.get('/auth/me');
  usuarioLogado = resposta.usuario;
  return usuarioLogado;
}

async function entrar(email, senha) {
  let resposta = await api.post('/auth/login', { email: email, senha: senha });
  usuarioLogado = resposta.usuario;
  return resposta;
}

async function cadastrar(dados) {
  let resposta = await api.post('/auth/cadastro', dados);
  usuarioLogado = resposta.usuario;
  return resposta;
}

async function sair() {
  await api.post('/auth/logout');
  usuarioLogado = null;
}

async function finalizarPedido(formaPagamento, endereco) {
  return api.post('/pedidos', {
    itens: meuCarrinho.paraRequisicao(),
    cupom: cupomAplicado,
    formaPagamento: formaPagamento,
    endereco: endereco
  });
}

async function carregarMeusPedidos() {
  return api.get('/pedidos/meus');
}

async function cancelarMeuPedido(pedidoId) {
  return api.post('/pedidos/' + pedidoId + '/cancelar');
}

async function buscarEnderecoPorCep(cep) {
  return api.get('/cep/' + cep.replace(/\D/g, ''));
}

async function carregarConta() {
  return api.get('/conta');
}

async function atualizarConta(dados) {
  let resposta = await api.put('/conta', dados);
  usuarioLogado = resposta.usuario;
  return resposta;
}

async function alterarSenha(dados) {
  return api.put('/conta/senha', dados);
}

const CRITERIOS_ORDENACAO = {
  relevancia: (a, b) => Number(b.destaque) - Number(a.destaque) || a.codigo - b.codigo,
  'menor-preco': (a, b) => a.preco - b.preco,
  'maior-preco': (a, b) => b.preco - a.preco,
  nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')
};

function ordenarProdutos(lista, criterio) {
  let comparador = CRITERIOS_ORDENACAO[criterio] || CRITERIOS_ORDENACAO.relevancia;
  return lista.slice().sort(comparador);
}

const CHAVE_ENDERECO = 'eletro-urnas:endereco';

function lerEnderecoSalvo() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_ENDERECO) || 'null');
  } catch (erro) {
    return null;
  }
}

function salvarEndereco(endereco) {
  try {
    localStorage.setItem(CHAVE_ENDERECO, JSON.stringify(endereco));
  } catch (erro) {
    return;
  }
}

function validarEndereco(endereco) {
  let erros = [];
  if (!/^\d{8}$/.test(endereco.cep.replace(/\D/g, ''))) erros.push('Informe um CEP válido com 8 dígitos.');
  if (endereco.logradouro.trim().length < 3) erros.push('Informe a rua / logradouro.');
  if (endereco.numero.trim() === '') erros.push('Informe o número (ou "S/N").');
  if (endereco.bairro.trim().length < 2) erros.push('Informe o bairro.');
  if (endereco.cidade.trim().length < 2) erros.push('Informe a cidade.');
  if (!/^[A-Za-z]{2}$/.test(endereco.uf.trim())) erros.push('Informe a UF com 2 letras (ex: SP).');
  return erros;
}

function validarFormularioSenha(dados) {
  let erros = [];
  if (dados.senhaAtual === '') erros.push('Informe a senha atual.');
  if (dados.novaSenha.length < 6) erros.push('A nova senha deve ter pelo menos 6 caracteres.');
  if (dados.novaSenha !== dados.confirmacaoSenha) erros.push('A confirmação da nova senha não confere.');
  return erros;
}

function validarFormularioCadastro(dados) {
  let erros = [];
  let regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (dados.nome.trim().split(/\s+/).length < 2 || dados.nome.trim().length < 3) {
    erros.push('Informe seu nome completo (nome e sobrenome).');
  }
  if (!regexEmail.test(dados.email.trim())) {
    erros.push('Informe um e-mail válido.');
  }
  if (dados.senha.length < 6) {
    erros.push('A senha deve ter pelo menos 6 caracteres.');
  }
  if (dados.senha !== dados.confirmacaoSenha) {
    erros.push('A confirmação da senha não confere.');
  }
  return erros;
}

function validarFormularioLogin(email, senha) {
  let erros = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
    erros.push('Informe um e-mail válido.');
  }
  if (senha.length === 0) {
    erros.push('Informe sua senha.');
  }
  return erros;
}

function confirmarAcao(opcoes) {
  let anterior = document.getElementById('confirm-dialog');
  if (anterior) anterior.remove();

  const tom = opcoes.tom === 'perigo' ? 'perigo' : 'normal';
  const caixa = document.createElement('div');
  caixa.className = 'confirm-dialog is-' + tom;
  caixa.id = 'confirm-dialog';
  caixa.setAttribute('role', 'alertdialog');
  caixa.setAttribute('aria-modal', 'true');
  caixa.setAttribute('aria-labelledby', 'confirm-dialog-titulo');
  caixa.setAttribute('aria-describedby', 'confirm-dialog-texto');
  caixa.innerHTML = `
    <div class="confirm-dialog__backdrop" data-resposta="nao"></div>
    <div class="confirm-dialog__box">
      <span class="confirm-dialog__icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="6" x2="12" y2="13"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
      </span>
      <h3 class="confirm-dialog__title" id="confirm-dialog-titulo">${escaparHtml(opcoes.titulo)}</h3>
      <p class="confirm-dialog__text" id="confirm-dialog-texto">${escaparHtml(opcoes.mensagem)}</p>
      <div class="confirm-dialog__actions">
        <button type="button" class="confirm-dialog__btn confirm-dialog__btn--ghost" data-resposta="nao">${escaparHtml(opcoes.textoCancelar || 'Voltar')}</button>
        <button type="button" class="confirm-dialog__btn confirm-dialog__btn--main" data-resposta="sim">${escaparHtml(opcoes.textoConfirmar || 'Confirmar')}</button>
      </div>
    </div>
  `;
  document.body.appendChild(caixa);

  return new Promise((resolver) => {
    const focoAnterior = document.activeElement;

    const responder = (resposta) => {
      document.removeEventListener('keydown', aoTeclar, true);
      caixa.classList.remove('is-open');
      setTimeout(() => caixa.remove(), 200);
      if (focoAnterior && typeof focoAnterior.focus === 'function') focoAnterior.focus();
      resolver(resposta);
    };

    const aoTeclar = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        responder(false);
      }
    };

    caixa.addEventListener('click', (e) => {
      const alvo = e.target.closest('[data-resposta]');
      if (alvo) responder(alvo.dataset.resposta === 'sim');
    });
    document.addEventListener('keydown', aoTeclar, true);

    requestAnimationFrame(() => {
      caixa.classList.add('is-open');
      caixa.querySelector('.confirm-dialog__btn--ghost').focus();
    });
  });
}
