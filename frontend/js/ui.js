'use strict';

const $ = (seletor, contexto = document) => contexto.querySelector(seletor);
const $$ = (seletor, contexto = document) => [...contexto.querySelectorAll(seletor)];

let categoriaFiltroAtual = 'all';
let termoBuscaAtual = '';
let ordenacaoAtual = 'relevancia';

function filtrarProdutos() {
  let produtosFiltrados = obterProdutosFiltrados(categoriaFiltroAtual, termoBuscaAtual);
  renderizarCatalogo(ordenarProdutos(produtosFiltrados, ordenacaoAtual));
}

function atualizarContagemCatalogo() {
  const contador = $('#catalog-count');
  if (!contador) return;

  let disponiveis = 0;
  for (let i = 0; i < catalogoProdutos.length; i++) {
    if (catalogoProdutos[i].temEstoque()) disponiveis++;
  }
  contador.textContent = catalogoProdutos.length + ' DISPOSITIVOS // ' + disponiveis + ' DISPONÍVEIS';
}

function atualizarVitrine() {
  const botao = $('#btn-buy-hero-phone');
  const preco = $('#showcase-price');
  if (!botao || !preco) return;

  let produto = buscarProdutoPorCodigo(botao.dataset.codigo);
  if (!produto) return;

  preco.textContent = formatarMoeda(produto.preco).replace(',00', '');
  botao.disabled = !produto.temEstoque();
  $('span', botao).textContent = produto.temEstoque() ? 'ADQUIRIR ' + produto.nome.toUpperCase() : 'ESGOTADO NO MOMENTO';
}

function renderizarErroCatalogo(mensagem) {
  const container = $('#product-grid');
  if (!container) return;

  container.innerHTML = `
    <div class="catalog-empty-state">
      <h3 class="catalog-empty-title">Não foi possível carregar o catálogo</h3>
      <p class="catalog-empty-desc">${escaparHtml(mensagem)}</p>
      <button class="btn-reset-filters" id="btn-retry-catalog">Tentar novamente</button>
    </div>
  `;

  const btnRetry = $('#btn-retry-catalog');
  if (btnRetry) btnRetry.addEventListener('click', recarregarCatalogo);
}

function renderizarFiltros() {
  const barra = $('#filter-bar');
  if (!barra) return;

  let html = '<button class="filter-pill" data-filter="all" role="tab">TODOS</button>';
  for (let i = 0; i < categoriasLoja.length; i++) {
    let categoria = categoriasLoja[i];
    html += '<button class="filter-pill" data-filter="' + escaparHtml(categoria.slug) + '" role="tab">' +
      escaparHtml(categoria.nome.toUpperCase()) + '</button>';
  }
  barra.innerHTML = html;
  marcarFiltroAtivo(categoriaFiltroAtual);
}

function marcarFiltroAtivo(filtro) {
  $$('.filter-pill').forEach(pill => {
    let ativa = pill.dataset.filter === filtro;
    pill.classList.toggle('is-active', ativa);
    pill.setAttribute('aria-selected', ativa ? 'true' : 'false');
  });
}

async function recarregarCatalogo() {
  try {
    await carregarCatalogo();
    let avisos = meuCarrinho.sincronizar(catalogoProdutos);
    atualizarContagemCatalogo();
    atualizarVitrine();
    filtrarProdutos();
    atualizarCarrinhoUI();
    if (avisos.length > 0) {
      exibirToast(avisos.join(' '), 'erro');
    }
  } catch (erro) {
    renderizarErroCatalogo(mensagemDeErro(erro));
  }
}

function renderizarCatalogo(lista) {
  const container = $('#product-grid');
  if (!container) return;

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="catalog-empty-state">
        <div class="catalog-empty-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        </div>
        <h3 class="catalog-empty-title">Nenhum produto encontrado</h3>
        <p class="catalog-empty-desc">Não localizamos produtos correspondentes aos filtros ou à pesquisa informada.</p>
        <button class="btn-reset-filters" id="btn-reset-filters">Limpar Filtros e Busca</button>
      </div>
    `;

    const btnReset = $('#btn-reset-filters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        categoriaFiltroAtual = 'all';
        termoBuscaAtual = '';

        const inputBusca = $('#catalog-search-input');
        if (inputBusca) inputBusca.value = '';

        const clearBtn = $('#catalog-search-clear');
        if (clearBtn) clearBtn.style.display = 'none';

        marcarFiltroAtivo('all');
        filtrarProdutos();
      });
    }
    return;
  }

  let htmlCards = '';

  for (let i = 0; i < lista.length; i++) {
    let prod = lista[i];
    let temEstoque = prod.temEstoque();
    let iconeEstoque = temEstoque
      ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>'
      : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    let textoEstoque = temEstoque ? iconeEstoque + ' Em Estoque (' + prod.estoque + ' un.)' : iconeEstoque + ' Indisponível';
    let classeEstoque = temEstoque ? 'is-available' : 'is-out';
    let classeCardExtra = prod.destaque ? 'cat-card--featured' : '';
    if (!temEstoque) classeCardExtra += ' is-unavailable';

    let nomeCategoria = escaparHtml(prod.categoriaNome.toUpperCase());
    let badgeTopo = !temEstoque ? 'ESGOTADO' : (prod.destaque ? 'DESTAQUE' : nomeCategoria);

    let specsHtml = '';
    for (let s = 0; s < prod.specs.length; s++) {
      specsHtml += '<li>' + escaparHtml(prod.specs[s]) + '</li>';
    }

    let botaoTexto = temEstoque ? 'Adicionar' : 'Indisponível';
    let botaoClasse = temEstoque ? 'btn-card-add' : 'btn-card-add is-disabled';
    let botaoDisabled = temEstoque ? '' : 'disabled';

    htmlCards += `
      <article class="cat-card ${classeCardExtra}" data-category="${escaparHtml(prod.categoria)}" id="card-prod-${prod.codigo}">
        <div class="cat-card__badge">${badgeTopo}</div>
        <div class="cat-card__img-container">
          <div class="cat-card__glow" aria-hidden="true"></div>
          <img src="${escaparHtml(prod.imagem)}" alt="${escaparHtml(prod.nome)}" class="cat-card__img" loading="lazy" />
        </div>
        <div class="cat-card__info">
          <div class="cat-card__meta">
            <span class="cat-card__tag">${nomeCategoria}</span>
            <span class="cat-card__stock ${classeEstoque}">${textoEstoque}</span>
          </div>
          <h3 class="cat-card__title">${escaparHtml(prod.nome)}</h3>
          <p class="cat-card__desc">${escaparHtml(prod.descricao)}</p>
          <ul class="cat-card__specs">
            ${specsHtml}
          </ul>
          <div class="cat-card__footer">
            <div class="cat-card__price-box">
              <span class="cat-card__price">${formatarMoeda(prod.preco)}</span>
            </div>
            <div class="cat-card__btns">
              <button class="${botaoClasse}" data-codigo="${prod.codigo}" aria-label="Adicionar ${escaparHtml(prod.nome)}" ${botaoDisabled}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                <span>${botaoTexto}</span>
              </button>
              <button class="btn-card-details" data-codigo="${prod.codigo}" aria-label="Detalhes ${escaparHtml(prod.nome)}">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <span>Info</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  container.innerHTML = htmlCards;

  $$('.btn-card-add', container).forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      let codigo = Number(btn.dataset.codigo);
      adicionarAoCarrinho(codigo);
    });
  });

  $$('.btn-card-details', container).forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      let codigo = Number(btn.dataset.codigo);
      abrirModalProduto(codigo);
    });
  });
}

function adicionarAoCarrinho(codigo) {
  let prod = buscarProdutoPorCodigo(codigo);
  if (!prod) return;

  let resultado = meuCarrinho.adicionar(prod, 1);
  if (resultado.sucesso) {
    atualizarCarrinhoUI();
    exibirToast(resultado.mensagem, 'sucesso', 'Adicionado ao carrinho');
    abrirCarrinho();
  } else {
    exibirToast(resultado.mensagem, 'erro');
  }
}

function atualizarCarrinhoUI() {
  const badge = $('#cart-badge');
  const countHeader = $('#cart-drawer-count');
  const containerItens = $('#cart-drawer-body');
  const qtyTotalElem = $('#cart-summary-qty');
  const subtotalElem = $('#cart-summary-subtotal');
  const discountElem = $('#cart-summary-discount');
  const discountRow = $('#cart-summary-discount-row');
  const totalElem = $('#cart-summary-total');
  const bannerDesconto = $('#cart-discount-banner');
  const feedbackCupom = $('#cart-coupon-feedback');
  const inputCupom = $('#cart-coupon-input');
  const btnApplyCoupon = $('#btn-apply-coupon');

  let totalItens = meuCarrinho.obterQuantidadeTotal();
  let subtotal = meuCarrinho.calcularSubtotal();
  let desconto = meuCarrinho.calcularDesconto();
  let valorFinal = meuCarrinho.calcularTotal();

  if (badge) {
    badge.textContent = totalItens;
    badge.style.transform = 'scale(1.25)';
    setTimeout(() => { badge.style.transform = 'scale(1)'; }, 200);
  }

  if (countHeader) {
    countHeader.textContent = '(' + totalItens + ')';
  }

  if (qtyTotalElem) {
    qtyTotalElem.textContent = totalItens + (totalItens === 1 ? ' item' : ' itens');
  }

  if (subtotalElem) {
    subtotalElem.textContent = formatarMoeda(subtotal);
  }

  if (discountElem) {
    discountElem.textContent = '- ' + formatarMoeda(desconto);
  }

  let regraDesconto = meuCarrinho.obterRegraDesconto();
  let taxaAtual = regraDesconto === null ? taxaDescontoAutomatico : meuCarrinho.obterTaxaDesconto();
  let percentual = Math.round(taxaAtual * 100) + '%';
  let nomeAutomatico = campanhaBlackFriday ? 'Black Friday' : 'Desconto Automático';

  if (discountRow) {
    discountRow.style.display = desconto > 0 ? 'flex' : 'none';
    const labelDiscount = discountRow.querySelector('.cart-summary-label');
    if (labelDiscount) {
      if (regraDesconto === 'automatico') {
        labelDiscount.textContent = nomeAutomatico + ' (' + percentual + ')';
      } else if (regraDesconto === 'cupom') {
        labelDiscount.textContent = 'Cupom ' + cupomAplicado + ' (' + percentual + ')';
      } else {
        labelDiscount.textContent = 'Desconto (' + percentual + ')';
      }
    }
  }

  if (totalElem) {
    totalElem.textContent = formatarMoeda(valorFinal);
  }

  if (bannerDesconto) {
    if (regraDesconto === 'automatico') {
      bannerDesconto.className = 'cart-discount-banner is-active';
      bannerDesconto.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        <span><strong>${campanhaBlackFriday ? 'Black Friday: ' : ''}${percentual} de desconto aplicado!</strong> (Compras a partir de ${formatarMoeda(valorMinimoDesconto)})</span>
      `;
      bannerDesconto.style.display = 'flex';
    } else if (regraDesconto === 'cupom' && totalItens > 0) {
      bannerDesconto.className = 'cart-discount-banner is-active';
      bannerDesconto.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        <span><strong>Cupom ${escaparHtml(cupomAplicado)} ativo:</strong> ${percentual} de desconto aplicado com sucesso!</span>
      `;
      bannerDesconto.style.display = 'flex';
    } else {
      let falta = valorMinimoDesconto - subtotal;
      bannerDesconto.className = 'cart-discount-banner is-notice';
      bannerDesconto.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        <span>Adicione mais <strong>${formatarMoeda(falta)}</strong> para ganhar ${percentual} de desconto${campanhaBlackFriday ? ' de Black Friday' : ' automático'}!</span>
      `;
      bannerDesconto.style.display = totalItens > 0 ? 'flex' : 'none';
    }
  }

  if (feedbackCupom) {
    if (cupomAplicado !== '') {
      let percentualCupom = Math.round(taxaDesconto * 100) + '%';
      let situacaoCupom;
      if (regraDesconto === 'automatico') {
        feedbackCupom.className = 'cart-coupon-feedback is-notice';
        situacaoCupom = `Cupom <strong>${escaparHtml(cupomAplicado)}</strong> não acumula: o ${nomeAutomatico.toLowerCase() === 'black friday' ? 'Black Friday' : 'desconto automático'} de ${percentual} já é maior.`;
      } else if (totalItens === 0) {
        feedbackCupom.className = 'cart-coupon-feedback is-notice';
        situacaoCupom = `Cupom <strong>${escaparHtml(cupomAplicado)}</strong> salvo: ${percentualCupom} de desconto ao adicionar produtos.`;
      } else {
        feedbackCupom.className = 'cart-coupon-feedback is-success';
        situacaoCupom = `Cupom <strong>${escaparHtml(cupomAplicado)}</strong> aplicado (-${percentualCupom})`;
      }
      feedbackCupom.style.display = 'flex';
      feedbackCupom.innerHTML = `
        <span>${situacaoCupom}</span>
        <button type="button" class="btn-remove-coupon" id="btn-remove-coupon">Remover</button>
      `;
      if (inputCupom) {
        inputCupom.value = cupomAplicado;
        inputCupom.disabled = true;
      }
      if (btnApplyCoupon) btnApplyCoupon.disabled = true;

      const btnRemove = $('#btn-remove-coupon');
      if (btnRemove) {
        btnRemove.addEventListener('click', () => {
          removerCupom();
          if (inputCupom) {
            inputCupom.value = '';
            inputCupom.disabled = false;
          }
          if (btnApplyCoupon) btnApplyCoupon.disabled = false;
          atualizarCarrinhoUI();
          exibirToast('Cupom removido.', 'sucesso');
        });
      }
    } else {
      feedbackCupom.style.display = 'none';
      feedbackCupom.innerHTML = '';
      if (inputCupom) inputCupom.disabled = false;
      if (btnApplyCoupon) btnApplyCoupon.disabled = false;
    }
  }

  if (!containerItens) return;

  if (meuCarrinho.itens.length === 0) {
    containerItens.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        </div>
        <h3 class="cart-empty-title">Seu carrinho está vazio</h3>
        <p class="cart-empty-desc">Nenhum produto adicionado até o momento. Navegue pelo catálogo e selecione seus dispositivos.</p>
        <button class="btn-cart-shop" id="btn-cart-explore">Explorar Catálogo</button>
      </div>
    `;

    const btnExplore = $('#btn-cart-explore');
    if (btnExplore) {
      btnExplore.addEventListener('click', () => {
        fecharCarrinho();
        const secCat = $('#catalogo');
        if (secCat) secCat.scrollIntoView({ behavior: 'smooth' });
      });
    }
    return;
  }

  let itensHtml = '';
  for (let i = 0; i < meuCarrinho.itens.length; i++) {
    let item = meuCarrinho.itens[i];
    let prod = item.produto;
    let itemSubtotal = prod.preco * item.quantidade;
    let podeAumentar = item.quantidade < prod.estoque;

    itensHtml += `
      <div class="cart-item" data-codigo="${prod.codigo}">
        <div class="cart-item__thumb">
          <img src="${escaparHtml(prod.imagem)}" alt="${escaparHtml(prod.nome)}" />
        </div>
        <div class="cart-item__info">
          <h4 class="cart-item__title">${escaparHtml(prod.nome)}</h4>
          <span class="cart-item__unit-price">Unitário: ${formatarMoeda(prod.preco)}</span>
          <span class="cart-item__subtotal">Subtotal: ${formatarMoeda(itemSubtotal)}</span>
        </div>
        <div class="cart-item__controls">
          <div class="qty-counter">
            <button class="btn-qty btn-qty-minus" data-codigo="${prod.codigo}" aria-label="Diminuir quantidade">−</button>
            <span class="qty-val">${item.quantidade}</span>
            <button class="btn-qty btn-qty-plus" data-codigo="${prod.codigo}" ${podeAumentar ? '' : 'disabled'} aria-label="Aumentar quantidade">+</button>
          </div>
          <button class="btn-remove-item" data-codigo="${prod.codigo}" aria-label="Remover produto">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  containerItens.innerHTML = itensHtml;

  $$('.btn-qty-plus', containerItens).forEach(btn => {
    btn.addEventListener('click', () => {
      let cod = Number(btn.dataset.codigo);
      let produto = buscarProdutoPorCodigo(cod);
      let item = meuCarrinho.obterItem(cod);

      if (item && produto && item.quantidade >= produto.estoque) {
        exibirToast('Não é possível adicionar além do estoque (' + produto.estoque + ' unidades).', 'erro');
        return;
      }

      meuCarrinho.aumentarQuantidade(cod);
      atualizarCarrinhoUI();
    });
  });

  $$('.btn-qty-minus', containerItens).forEach(btn => {
    btn.addEventListener('click', () => {
      let cod = Number(btn.dataset.codigo);
      meuCarrinho.diminuirQuantidade(cod);
      atualizarCarrinhoUI();
    });
  });

  $$('.btn-remove-item', containerItens).forEach(btn => {
    btn.addEventListener('click', () => {
      let cod = Number(btn.dataset.codigo);
      meuCarrinho.remover(cod);
      atualizarCarrinhoUI();
      exibirToast('Produto removido do carrinho.', 'sucesso');
    });
  });
}

function abrirCarrinho() {
  const drawer = $('#cart-drawer');
  const backdrop = $('#cart-drawer-backdrop');
  if (!drawer || !backdrop) return;

  atualizarCarrinhoUI();
  drawer.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function fecharCarrinho() {
  const drawer = $('#cart-drawer');
  const backdrop = $('#cart-drawer-backdrop');
  if (!drawer || !backdrop) return;

  drawer.classList.remove('is-open');
  drawer.setAttribute('aria-hidden', 'true');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function abrirModalCheckout() {
  if (meuCarrinho.itens.length === 0) {
    exibirToast('Seu carrinho está vazio! Adicione itens para finalizar a compra.', 'erro');
    return;
  }

  if (!usuarioLogado) {
    fecharCarrinho();
    exibirToast('É necessário fazer login para continuar com a compra.', 'erro');
    abrirModalAuth('login', true);
    return;
  }

  const modal = $('#checkout-modal');
  const listElem = $('#checkout-items-list');
  const totalsElem = $('#checkout-totals-box');
  if (!modal || !listElem || !totalsElem) return;

  fecharCarrinho();

  let htmlItens = '';
  for (let i = 0; i < meuCarrinho.itens.length; i++) {
    let item = meuCarrinho.itens[i];
    let sub = item.produto.preco * item.quantidade;
    htmlItens += `
      <div class="checkout-item-row">
        <div class="checkout-item-row__left">
          <span class="checkout-item-row__qty">${item.quantidade}x</span>
          <span class="checkout-item-row__name">${escaparHtml(item.produto.nome)}</span>
        </div>
        <span class="checkout-item-row__price">${formatarMoeda(sub)}</span>
      </div>
    `;
  }
  listElem.innerHTML = htmlItens;

  let subtotal = meuCarrinho.calcularSubtotal();
  let desconto = meuCarrinho.calcularDesconto();
  let total = meuCarrinho.calcularTotal();

  totalsElem.innerHTML = `
    <div class="checkout-line">
      <span>Subtotal dos Produtos:</span>
      <span>${formatarMoeda(subtotal)}</span>
    </div>
    <div class="checkout-line checkout-line--discount">
      <span>${desconto > 0 ? (meuCarrinho.obterRegraDesconto() === 'automatico' && campanhaBlackFriday ? 'Black Friday' : 'Desconto Aplicado') + ' (' + Math.round(meuCarrinho.obterTaxaDesconto() * 100) + '%):' : 'Desconto:'}</span>
      <span>${desconto > 0 ? '- ' + formatarMoeda(desconto) : formatarMoeda(0)}</span>
    </div>
    <div class="checkout-line checkout-line--total">
      <span>Valor Total a Pagar:</span>
      <span class="checkout-total-val">${formatarMoeda(total)}</span>
    </div>
  `;

  preencherFormularioEndereco(lerEnderecoSalvo());
  mostrarFeedback('#checkout-feedback', []);

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function preencherFormularioEndereco(endereco) {
  const form = $('#form-endereco');
  if (!form || !endereco) return;

  const campos = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
  for (let i = 0; i < campos.length; i++) {
    if (endereco[campos[i]] !== undefined && endereco[campos[i]] !== null) {
      form[campos[i]].value = endereco[campos[i]];
    }
  }
}

function lerFormularioEndereco() {
  const form = $('#form-endereco');
  return {
    cep: form.cep.value.replace(/\D/g, ''),
    logradouro: form.logradouro.value.trim(),
    numero: form.numero.value.trim(),
    complemento: form.complemento.value.trim(),
    bairro: form.bairro.value.trim(),
    cidade: form.cidade.value.trim(),
    uf: form.uf.value.trim().toUpperCase()
  };
}

async function consultarCep() {
  const form = $('#form-endereco');
  const status = $('#cep-status');
  let cep = form.cep.value.replace(/\D/g, '');

  form.cep.value = cep.length > 5 ? cep.slice(0, 5) + '-' + cep.slice(5, 8) : cep;
  if (cep.length !== 8) {
    status.textContent = '';
    return;
  }

  status.textContent = 'Buscando endereço...';
  try {
    let endereco = await buscarEnderecoPorCep(cep);
    form.logradouro.value = endereco.logradouro;
    form.bairro.value = endereco.bairro;
    form.cidade.value = endereco.cidade;
    form.uf.value = endereco.uf;
    status.textContent = 'Endereço encontrado. Informe o número.';
    form.numero.focus();
  } catch (erro) {
    status.textContent = erro.message;
  }
}

function mostrarFeedback(seletor, mensagens, tipo) {
  const caixa = $(seletor);
  if (!caixa) return;

  if (!mensagens || mensagens.length === 0) {
    caixa.hidden = true;
    caixa.innerHTML = '';
    return;
  }

  let html = '';
  for (let i = 0; i < mensagens.length; i++) {
    html += '<li>' + escaparHtml(mensagens[i]) + '</li>';
  }
  caixa.className = 'form-feedback' + (tipo === 'sucesso' ? ' is-success' : '');
  caixa.innerHTML = '<ul>' + html + '</ul>';
  caixa.hidden = false;
}

function fecharModalCheckout() {
  const modal = $('#checkout-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

async function confirmarPedido() {
  if (meuCarrinho.itens.length === 0) {
    exibirToast('Não é possível concluir a compra sem produtos no carrinho.', 'erro');
    return;
  }

  if (!usuarioLogado) {
    fecharModalCheckout();
    exibirToast('É necessário fazer login para continuar com a compra.', 'erro');
    abrirModalAuth('login', true);
    return;
  }

  const btnConfirmar = $('#btn-confirm-order');
  const formaSelecionada = $('input[name="payment-method"]:checked');
  let formaPagamento = formaSelecionada ? formaSelecionada.value : 'pix';
  let endereco = lerFormularioEndereco();

  let errosEndereco = validarEndereco(endereco);
  if (errosEndereco.length > 0) {
    mostrarFeedback('#checkout-feedback', errosEndereco);
    $('#checkout-feedback').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  mostrarFeedback('#checkout-feedback', []);

  if (btnConfirmar) {
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = 'Registrando pedido...';
  }

  try {
    let resposta = await finalizarPedido(formaPagamento, endereco);
    let pedido = resposta.pedido;
    salvarEndereco(endereco);

    let totalItensComprados = 0;
    for (let i = 0; i < pedido.itens.length; i++) {
      totalItensComprados += pedido.itens[i].quantidade;
    }

    meuCarrinho.limpar();
    removerCupom();
    fecharModalCheckout();
    await recarregarCatalogo();

    const modalSucesso = $('#success-modal');
    const boxDetalhes = $('#success-order-box');

    if (modalSucesso && boxDetalhes) {
      boxDetalhes.innerHTML = `
        <div class="success-order-line">
          <span>Número do Pedido:</span>
          <strong>#${pedido.id}</strong>
        </div>
        <div class="success-order-line">
          <span>Itens adquiridos:</span>
          <strong>${totalItensComprados} ${totalItensComprados === 1 ? 'item' : 'itens'}</strong>
        </div>
        <div class="success-order-line">
          <span>Subtotal:</span>
          <strong>${formatarMoeda(pedido.subtotal)}</strong>
        </div>
        <div class="success-order-line">
          <span>Desconto:</span>
          <strong>- ${formatarMoeda(pedido.desconto)}</strong>
        </div>
        <div class="success-order-line">
          <span>Valor Total:</span>
          <strong class="text-success">${formatarMoeda(pedido.total)}</strong>
        </div>
        <div class="success-order-line">
          <span>Situação:</span>
          <strong class="text-success">${escaparHtml(pedido.situacao)}</strong>
        </div>
        <div class="success-order-line">
          <span>Entrega:</span>
          <strong>${escaparHtml(pedido.endereco.cidade + ' / ' + pedido.endereco.uf)}</strong>
        </div>
      `;

      modalSucesso.classList.add('is-open');
      modalSucesso.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    } else {
      exibirToast(resposta.mensagem, 'sucesso');
    }
  } catch (erro) {
    if (erro.status === 401) {
      usuarioLogado = null;
      atualizarAreaUsuario();
      fecharModalCheckout();
      exibirToast('Sua sessão expirou. Faça login novamente para concluir a compra.', 'erro');
      abrirModalAuth('login', true);
    } else if (erro.status === 409 || erro.status === 404) {
      fecharModalCheckout();
      await recarregarCatalogo();
      exibirToast(mensagemDeErro(erro), 'erro');
      abrirCarrinho();
    } else if (erro.status === 400 && erro.detalhes.length > 0) {
      mostrarFeedback('#checkout-feedback', erro.detalhes);
    } else {
      exibirToast(mensagemDeErro(erro), 'erro');
    }
  } finally {
    if (btnConfirmar) {
      btnConfirmar.disabled = false;
      btnConfirmar.textContent = 'Confirmar e Finalizar Pedido';
    }
  }
}

let checkoutPendenteAposLogin = false;

function atualizarAreaUsuario() {
  const area = $('#nav-user');
  const mmAuth = $('#mm-auth');
  const mmOrders = $('#mm-orders');
  const mmAccount = $('#mm-account');
  const mmAdmin = $('#mm-admin');
  const mmLogout = $('#mm-logout');
  const logado = usuarioLogado !== null;
  const admin = logado && usuarioLogado.perfil === 'admin';

  if (mmAuth) mmAuth.hidden = logado;
  if (mmOrders) mmOrders.hidden = !logado;
  if (mmAccount) mmAccount.hidden = !logado;
  if (mmAdmin) mmAdmin.hidden = !admin;
  if (mmLogout) mmLogout.hidden = !logado;

  if (!area) return;

  if (!logado) {
    area.innerHTML = '<button class="nav-auth-btn" id="btn-open-auth" type="button">Entrar</button>';
    $('#btn-open-auth').addEventListener('click', () => abrirModalAuth('login', false));
    return;
  }

  let primeiroNome = usuarioLogado.nome.split(' ')[0];
  area.innerHTML = `
    <button class="nav-user__toggle" id="btn-user-menu" type="button" aria-haspopup="true" aria-expanded="false">
      <span class="nav-user__avatar">${escaparHtml(primeiroNome.charAt(0).toUpperCase())}</span>
      <span class="nav-user__name">Olá, ${escaparHtml(primeiroNome)}</span>
    </button>
    <div class="nav-user__menu" id="nav-user-menu" hidden>
      <span class="nav-user__email">${escaparHtml(usuarioLogado.email)}${admin ? ' · ADMIN' : ''}</span>
      <button type="button" id="btn-my-orders">Meus pedidos</button>
      <button type="button" id="btn-my-account">Minha conta</button>
      ${admin ? '<a href="admin.html">Painel administrativo</a>' : ''}
      <button type="button" id="btn-logout">Sair</button>
    </div>
  `;

  const toggle = $('#btn-user-menu');
  const menu = $('#nav-user-menu');
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    toggle.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
  });
  $('#btn-my-orders').addEventListener('click', () => {
    menu.hidden = true;
    abrirMeusPedidos();
  });
  $('#btn-my-account').addEventListener('click', () => {
    menu.hidden = true;
    abrirMinhaConta();
  });
  $('#btn-logout').addEventListener('click', encerrarSessaoUsuario);
}

async function encerrarSessaoUsuario() {
  try {
    await sair();
    atualizarAreaUsuario();
    exibirToast('Você saiu da sua conta.', 'sucesso');
  } catch (erro) {
    exibirToast(mensagemDeErro(erro), 'erro');
  }
}

function mostrarFeedbackAuth(mensagens) {
  mostrarFeedback('#auth-feedback', mensagens);
}

function trocarAbaAuth(aba) {
  const formLogin = $('#form-login');
  const formCadastro = $('#form-cadastro');
  const titulo = $('#auth-modal-title');

  $$('.auth-tab').forEach(tab => {
    let ativa = tab.dataset.authTab === aba;
    tab.classList.toggle('is-active', ativa);
    tab.setAttribute('aria-selected', ativa ? 'true' : 'false');
  });

  if (formLogin) formLogin.hidden = aba !== 'login';
  if (formCadastro) formCadastro.hidden = aba !== 'cadastro';
  if (titulo) titulo.textContent = aba === 'login' ? 'Entrar' : 'Criar conta';
  mostrarFeedbackAuth([]);
}

function abrirModalAuth(aba, paraFinalizarCompra) {
  const modal = $('#auth-modal');
  const aviso = $('#auth-notice');
  if (!modal) return;

  checkoutPendenteAposLogin = Boolean(paraFinalizarCompra);
  if (aviso) aviso.hidden = !checkoutPendenteAposLogin;

  trocarAbaAuth(aba || 'login');
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  const primeiroCampo = $((aba === 'cadastro' ? '#form-cadastro' : '#form-login') + ' input');
  if (primeiroCampo) setTimeout(() => primeiroCampo.focus(), 100);
}

function fecharModalAuth() {
  const modal = $('#auth-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

async function concluirAutenticacao(resposta) {
  fecharModalAuth();
  atualizarAreaUsuario();
  exibirToast(resposta.mensagem + ' Bem-vindo(a), ' + resposta.usuario.nome.split(' ')[0] + '.', 'sucesso');

  if (checkoutPendenteAposLogin) {
    checkoutPendenteAposLogin = false;
    await recarregarCatalogo();
    abrirModalCheckout();
  }
}

async function enviarFormularioLogin(e) {
  e.preventDefault();
  const form = e.target;
  const botao = $('button[type="submit"]', form);
  let email = form.email.value;
  let senha = form.senha.value;

  let erros = validarFormularioLogin(email, senha);
  if (erros.length > 0) {
    mostrarFeedbackAuth(erros);
    return;
  }

  botao.disabled = true;
  try {
    let resposta = await entrar(email, senha);
    form.reset();
    await concluirAutenticacao(resposta);
  } catch (erro) {
    mostrarFeedbackAuth([mensagemDeErro(erro)]);
  } finally {
    botao.disabled = false;
  }
}

async function enviarFormularioCadastro(e) {
  e.preventDefault();
  const form = e.target;
  const botao = $('button[type="submit"]', form);
  let dados = {
    nome: form.nome.value,
    email: form.email.value,
    senha: form.senha.value,
    confirmacaoSenha: form.confirmacaoSenha.value
  };

  let erros = validarFormularioCadastro(dados);
  if (erros.length > 0) {
    mostrarFeedbackAuth(erros);
    return;
  }

  botao.disabled = true;
  try {
    let resposta = await cadastrar(dados);
    form.reset();
    await concluirAutenticacao(resposta);
  } catch (erro) {
    mostrarFeedbackAuth(erro.detalhes && erro.detalhes.length > 0 ? erro.detalhes : [erro.message]);
  } finally {
    botao.disabled = false;
  }
}

function formatarTempoRestante(milissegundos) {
  let segundos = Math.floor(milissegundos / 1000);
  let dias = Math.floor(segundos / 86400);
  let horas = Math.floor((segundos % 86400) / 3600);
  let minutos = Math.floor((segundos % 3600) / 60);
  let resto = segundos % 60;
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return (dias > 0 ? dias + 'd ' : '') + doisDigitos(horas) + ':' + doisDigitos(minutos) + ':' + doisDigitos(resto);
}

function encerrarBlackFriday() {
  campanhaBlackFriday = null;
  taxaDescontoAutomatico = taxaDesconto;
  document.body.classList.remove('has-black-friday');
  const barra = $('#bf-bar');
  if (barra) barra.hidden = true;
  const tag = $('#hero-tag .hero-tag__text');
  if (tag) tag.textContent = 'LANÇAMENTO EXCLUSIVO';
  atualizarCarrinhoUI();
}

function iniciarBlackFriday() {
  const barra = $('#bf-bar');
  if (!campanhaBlackFriday || !barra) return;

  const fim = new Date(campanhaBlackFriday.fim).getTime();
  const percentual = Math.round(campanhaBlackFriday.taxa * 100) + '% OFF';
  $('#bf-bar-taxa').textContent = percentual;
  $('#bf-bar-minimo').textContent = formatarMoeda(valorMinimoDesconto);
  barra.hidden = false;
  document.body.classList.add('has-black-friday');

  const tag = $('#hero-tag .hero-tag__text');
  if (tag) tag.textContent = 'BLACK FRIDAY · ' + percentual;

  const relogio = $('#bf-bar-timer');
  const atualizarRelogio = () => {
    let restante = fim - Date.now();
    if (restante <= 0) {
      clearInterval(intervalo);
      encerrarBlackFriday();
      return;
    }
    relogio.textContent = formatarTempoRestante(restante);
  };
  const intervalo = setInterval(atualizarRelogio, 1000);
  atualizarRelogio();
  atualizarCarrinhoUI();
}

async function abrirMeusPedidos() {
  const modal = $('#orders-modal');
  const lista = $('#orders-list');
  if (!modal || !lista) return;

  if (!usuarioLogado) {
    abrirModalAuth('login', false);
    return;
  }

  lista.innerHTML = '<p class="orders-empty">Carregando pedidos...</p>';
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  try {
    let pedidos = await carregarMeusPedidos();
    lista.innerHTML = renderizarListaPedidos(pedidos);
  } catch (erro) {
    lista.innerHTML = '<p class="orders-empty">' + escaparHtml(mensagemDeErro(erro)) + '</p>';
  }
}

function renderizarListaPedidos(pedidos) {
  if (pedidos.length === 0) {
    return `
      <div class="orders-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        <p>Você ainda não realizou nenhum pedido.</p>
        <a href="#catalogo" class="hero-cta hero-cta--primary" data-ir-catalogo>Explorar catálogo</a>
      </div>
    `;
  }

  let html = '';
  for (let i = 0; i < pedidos.length; i++) {
    let pedido = pedidos[i];
    let endereco = pedido.endereco;
    let podeCancelar = pedido.situacao === 'Confirmado';
    let linhasItens = '';

    for (let j = 0; j < pedido.itens.length; j++) {
      let item = pedido.itens[j];
      linhasItens += `
        <li class="order-item">
          <span class="order-item__qty">${item.quantidade}×</span>
          <span class="order-item__name">
            ${escaparHtml(item.nome)}
            <small>${formatarMoeda(item.precoUnitario)} cada</small>
          </span>
          <span class="order-item__price">${formatarMoeda(item.subtotal)}</span>
        </li>
      `;
    }

    let textoEndereco = endereco.logradouro + ', ' + endereco.numero + (endereco.complemento ? ' - ' + endereco.complemento : '') +
      ' · ' + endereco.bairro + ' · ' + endereco.cidade + '/' + endereco.uf + ' · CEP ' + endereco.cep;

    html += `
      <article class="order-card ${pedido.situacao === 'Cancelado' ? 'is-cancelled' : ''}">
        <header class="order-card__header">
          <div class="order-card__id">
            <span class="order-card__eyebrow">PEDIDO</span>
            <strong>#${String(pedido.id).padStart(4, '0')}</strong>
          </div>
          <span class="order-card__date">${formatarData(pedido.criadoEm)}</span>
          <span class="order-status ${classeSituacao(pedido.situacao)}">${escaparHtml(pedido.situacao)}</span>
        </header>
        ${renderizarEtapasPedido(pedido.situacao)}
        <ul class="order-items">${linhasItens}</ul>
        <p class="order-card__address">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span>${escaparHtml(textoEndereco)}</span>
        </p>
        <footer class="order-card__footer">
          <dl class="order-totals">
            <div><dt>Subtotal</dt><dd>${formatarMoeda(pedido.subtotal)}</dd></div>
            ${pedido.desconto > 0 ? '<div class="order-totals__discount"><dt>' + escaparHtml(pedido.regraDesconto || 'Desconto') + '</dt><dd>- ' + formatarMoeda(pedido.desconto) + '</dd></div>' : ''}
            <div class="order-totals__total"><dt>Total</dt><dd>${formatarMoeda(pedido.total)}</dd></div>
          </dl>
          ${podeCancelar ? '<button type="button" class="order-card__cancel" data-cancelar-pedido="' + pedido.id + '">Cancelar pedido</button>' : ''}
        </footer>
      </article>
    `;
  }
  return html;
}

const ETAPAS_PEDIDO = ['Confirmado', 'Em separação', 'Enviado', 'Entregue'];

function classeSituacao(situacao) {
  if (situacao === 'Cancelado') return 'is-cancelled';
  if (situacao === 'Entregue') return 'is-done';
  return 'is-progress';
}

function renderizarEtapasPedido(situacao) {
  if (situacao === 'Cancelado') {
    return '<p class="order-steps__cancelled">Pedido cancelado. Os itens foram devolvidos ao estoque.</p>';
  }

  let atual = ETAPAS_PEDIDO.indexOf(situacao);
  let html = '';
  for (let i = 0; i < ETAPAS_PEDIDO.length; i++) {
    let classe = i < atual || (i === atual && situacao === 'Entregue') ? 'is-done' : (i === atual ? 'is-current' : '');
    html += '<li class="' + classe + '"><span class="order-steps__dot"></span><span class="order-steps__label">' + ETAPAS_PEDIDO[i] + '</span></li>';
  }
  return '<ol class="order-steps">' + html + '</ol>';
}

async function cancelarPedidoCliente(pedidoId) {
  let confirmou = await confirmarAcao({
    titulo: 'Cancelar pedido #' + String(pedidoId).padStart(4, '0') + '?',
    mensagem: 'Os produtos voltam para o estoque e o pedido não poderá ser reativado. Essa ação não pode ser desfeita.',
    textoConfirmar: 'Sim, cancelar',
    textoCancelar: 'Manter pedido',
    tom: 'perigo'
  });
  if (!confirmou) {
    return;
  }

  try {
    let resposta = await cancelarMeuPedido(pedidoId);
    exibirToast(resposta.mensagem, 'sucesso', 'Pedido cancelado');
    await abrirMeusPedidos();
    await recarregarCatalogo();
  } catch (erro) {
    exibirToast(mensagemDeErro(erro), 'erro');
    await abrirMeusPedidos();
  }
}

function fecharMeusPedidos() {
  const modal = $('#orders-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

async function abrirMinhaConta() {
  const modal = $('#account-modal');
  if (!modal) return;

  if (!usuarioLogado) {
    abrirModalAuth('login', false);
    return;
  }

  mostrarFeedback('#account-feedback', []);
  $('#form-senha').reset();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  try {
    let conta = await carregarConta();
    const form = $('#form-conta');
    form.nome.value = conta.nome;
    form.email.value = conta.email;
    preencherPerfilConta(conta.nome, conta.email);
    $('#account-desde').textContent = new Date(conta.clienteDesde).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
    $('#account-pedidos').textContent = conta.totalPedidos;
  } catch (erro) {
    mostrarFeedback('#account-feedback', [mensagemDeErro(erro)]);
  }
}

function fecharMinhaConta() {
  const modal = $('#account-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function preencherPerfilConta(nome, email) {
  $('#account-avatar').textContent = nome.trim().charAt(0).toUpperCase() || '?';
  $('#account-nome').textContent = nome;
  $('#account-email').textContent = email;
}

async function enviarFormularioConta(e) {
  e.preventDefault();
  const form = e.target;
  const botao = $('button[type="submit"]', form);
  let dados = { nome: form.nome.value.trim(), email: form.email.value.trim() };

  let erros = [];
  if (dados.nome.split(/\s+/).length < 2) erros.push('Informe o nome completo (nome e sobrenome).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dados.email)) erros.push('Informe um e-mail válido.');
  if (erros.length > 0) {
    mostrarFeedback('#account-feedback', erros);
    return;
  }

  botao.disabled = true;
  try {
    let resposta = await atualizarConta(dados);
    atualizarAreaUsuario();
    preencherPerfilConta(dados.nome, dados.email);
    mostrarFeedback('#account-feedback', [resposta.mensagem], 'sucesso');
  } catch (erro) {
    mostrarFeedback('#account-feedback', erro.detalhes && erro.detalhes.length > 0 ? erro.detalhes : [erro.message]);
  } finally {
    botao.disabled = false;
  }
}

async function enviarFormularioSenha(e) {
  e.preventDefault();
  const form = e.target;
  const botao = $('button[type="submit"]', form);
  let dados = {
    senhaAtual: form.senhaAtual.value,
    novaSenha: form.novaSenha.value,
    confirmacaoSenha: form.confirmacaoSenha.value
  };

  let erros = validarFormularioSenha(dados);
  if (erros.length > 0) {
    mostrarFeedback('#account-feedback', erros);
    return;
  }

  botao.disabled = true;
  try {
    let resposta = await alterarSenha(dados);
    form.reset();
    mostrarFeedback('#account-feedback', [resposta.mensagem], 'sucesso');
  } catch (erro) {
    mostrarFeedback('#account-feedback', erro.detalhes && erro.detalhes.length > 0 ? erro.detalhes : [erro.message]);
  } finally {
    botao.disabled = false;
  }
}

function fecharModalSucesso() {
  const modal = $('#success-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function abrirModalProduto(codigo) {
  let prod = buscarProdutoPorCodigo(codigo);
  if (!prod) return;

  const modal = $('#product-modal');
  const modalBody = $('#modal-body');
  if (!modal || !modalBody) return;

  let temEstoque = prod.temEstoque();
  let textoEstoque = temEstoque ? 'Em Estoque (' + prod.estoque + ' unidades)' : 'Esgotado';
  let classeEstoque = temEstoque ? 'style="color: #2ed573;"' : 'style="color: #ff4757;"';

  let specsHtml = '';
  for (let i = 0; i < prod.specs.length; i++) {
    specsHtml += '<li>' + escaparHtml(prod.specs[i]) + '</li>';
  }

  let botaoDisabled = temEstoque ? '' : 'disabled';
  let botaoTexto = temEstoque ? 'Adicionar à Sacola +' : 'Produto Esgotado';

  modalBody.innerHTML = `
    <div class="modal-img-col">
      <img src="${escaparHtml(prod.imagem)}" alt="${escaparHtml(prod.nome)}" />
    </div>
    <div class="modal-info-col">
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span class="modal-cat">${escaparHtml(prod.categoriaNome.toUpperCase())}</span>
        <span ${classeEstoque} style="font-size: 12px; font-weight: bold;">${textoEstoque}</span>
      </div>
      <h3 class="modal-title">${escaparHtml(prod.nome)}</h3>
      <p class="modal-desc">${escaparHtml(prod.descricao)}</p>
      <ul class="modal-specs-list">
        ${specsHtml}
      </ul>
      <div class="modal-price-box">
        <span class="modal-price">${formatarMoeda(prod.preco)}</span>
      </div>
      <div class="modal-actions">
        <button class="btn-modal-add" id="btn-modal-add-item" data-codigo="${prod.codigo}" ${botaoDisabled}>
          ${botaoTexto}
        </button>
        <a href="https://wa.me/?text=Ol%C3%A1%2C%20gostaria%20de%20consultar%20sobre%20o%20${encodeURIComponent(prod.nome)}" target="_blank" rel="noopener" class="btn-modal-wa">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          Consultar via WhatsApp
        </a>
      </div>
    </div>
  `;

  const btnAdd = $('#btn-modal-add-item', modalBody);
  if (btnAdd && temEstoque) {
    btnAdd.addEventListener('click', () => {
      adicionarAoCarrinho(prod.codigo);
      fecharModalProduto();
    });
  }

  modal.classList.add('is-active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function fecharModalProduto() {
  const modal = $('#product-modal');
  if (!modal) return;
  modal.classList.remove('is-active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

const TIPOS_TOAST = {
  sucesso: {
    titulo: 'Tudo certo',
    icone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    duracao: 3500
  },
  erro: {
    titulo: 'Não foi possível',
    icone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    duracao: 5000
  },
  aviso: {
    titulo: 'Atenção',
    icone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="14"/><line x1="12" y1="19" x2="12.01" y2="19"/></svg>',
    duracao: 5000
  }
};

function fecharToast() {
  const toast = $('#toast-notification');
  if (toast) toast.classList.remove('is-show');
  if (window.toastTimer) clearTimeout(window.toastTimer);
}

function exibirToast(mensagem, tipo = 'sucesso', titulo) {
  const toast = $('#toast-notification');
  const toastText = $('#toast-text');
  const toastTitle = $('#toast-title');
  const toastIcon = $('.toast-icon', toast);
  if (!toast || !toastText) return;

  let config = TIPOS_TOAST[tipo] || TIPOS_TOAST.sucesso;
  toast.classList.remove('is-sucesso', 'is-erro', 'is-aviso');
  toast.classList.add('is-' + (TIPOS_TOAST[tipo] ? tipo : 'sucesso'));
  toast.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  if (toastTitle) toastTitle.textContent = titulo || config.titulo;
  if (toastIcon) toastIcon.innerHTML = config.icone;
  toastText.textContent = mensagem;

  toast.classList.remove('is-show');
  void toast.offsetWidth;
  toast.classList.add('is-show');

  if (window.toastTimer) clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(fecharToast, config.duracao);
}

async function iniciarLoja() {
  restaurarCupomSalvo();
  atualizarCarrinhoUI();

  let parametros = new URLSearchParams(window.location.search);
  if (parametros.get('acesso') === 'negado') {
    exibirToast('Acesso negado: o painel administrativo é exclusivo para administradores.', 'erro');
    window.history.replaceState({}, '', window.location.pathname);
  }

  await carregarRegraDesconto();
  iniciarBlackFriday();

  try {
    await carregarSessao();
  } catch (erro) {
    usuarioLogado = null;
  }
  atualizarAreaUsuario();

  try {
    await carregarCategorias();
    renderizarFiltros();
  } catch (erro) {
    categoriasLoja = [];
  }

  await recarregarCatalogo();
}

document.addEventListener('DOMContentLoaded', () => {
  iniciarLoja();

  const btnFecharToast = $('#toast-close');
  if (btnFecharToast) btnFecharToast.addEventListener('click', fecharToast);

  const btnApplyCoupon = $('#btn-apply-coupon');
  const inputCoupon = $('#cart-coupon-input');

  if (btnApplyCoupon && inputCoupon) {
    const processarCupom = async () => {
      let cod = inputCoupon.value.trim();
      if (!cod) {
        exibirToast('Digite o código do cupom (ex: ORELHA10).', 'erro');
        return;
      }
      try {
        let res = await validarCupom(cod);
        atualizarCarrinhoUI();
        if (meuCarrinho.obterRegraDesconto() === 'automatico') {
          exibirToast('Seu carrinho já tem ' + Math.round(taxaDescontoAutomatico * 100) + '% de desconto, que é maior. O cupom fica salvo para compras menores.', 'aviso', 'Cupom não acumula');
        } else if (meuCarrinho.obterQuantidadeTotal() === 0) {
          exibirToast('O desconto de ' + Math.round(taxaDesconto * 100) + '% entra assim que você adicionar produtos.', 'aviso', 'Cupom salvo');
        } else {
          exibirToast(res.mensagem, 'sucesso', 'Cupom aplicado');
        }
      } catch (erro) {
        exibirToast(mensagemDeErro(erro), 'erro', erro.status === 400 ? 'Cupom inválido' : undefined);
      }
    };

    btnApplyCoupon.addEventListener('click', processarCupom);
    inputCoupon.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        processarCupom();
      }
    });
  }

  const searchInput = $('#catalog-search-input');
  const searchClear = $('#catalog-search-clear');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      termoBuscaAtual = e.target.value;
      if (searchClear) {
        searchClear.style.display = termoBuscaAtual.length > 0 ? 'flex' : 'none';
      }
      filtrarProdutos();
    });
  }

  if (searchClear && searchInput) {
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      termoBuscaAtual = '';
      searchClear.style.display = 'none';
      searchInput.focus();
      filtrarProdutos();
    });
  }

  const btnSearchNav = $('#btn-search');
  if (btnSearchNav) {
    btnSearchNav.addEventListener('click', () => {
      const secaoCatalogo = $('#catalogo');
      if (secaoCatalogo) {
        secaoCatalogo.scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => {
          if (searchInput) searchInput.focus();
        }, 500);
      }
    });
  }

  const barraFiltros = $('#filter-bar');
  if (barraFiltros) {
    barraFiltros.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      categoriaFiltroAtual = btn.dataset.filter;
      marcarFiltroAtivo(categoriaFiltroAtual);
      filtrarProdutos();
    });
  }

  $$('.footer-filter-link').forEach(link => {
    link.addEventListener('click', (e) => {
      let filtro = link.dataset.filter;
      if (!filtro) return;

      categoriaFiltroAtual = filtro;
      marcarFiltroAtivo(filtro);
      filtrarProdutos();
    });
  });

  $$('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => trocarAbaAuth(tab.dataset.authTab));
  });

  const formLogin = $('#form-login');
  if (formLogin) formLogin.addEventListener('submit', enviarFormularioLogin);

  const formCadastro = $('#form-cadastro');
  if (formCadastro) formCadastro.addEventListener('submit', enviarFormularioCadastro);

  const btnCloseAuth = $('#btn-close-auth');
  if (btnCloseAuth) btnCloseAuth.addEventListener('click', fecharModalAuth);

  const backdropAuth = $('#auth-modal-backdrop');
  if (backdropAuth) backdropAuth.addEventListener('click', fecharModalAuth);

  const selectOrdenacao = $('#catalog-sort');
  if (selectOrdenacao) {
    selectOrdenacao.addEventListener('change', () => {
      ordenacaoAtual = selectOrdenacao.value;
      filtrarProdutos();
    });
  }

  const formEndereco = $('#form-endereco');
  if (formEndereco) {
    formEndereco.addEventListener('submit', (e) => e.preventDefault());
    formEndereco.cep.addEventListener('input', consultarCep);
  }

  const listaPedidos = $('#orders-list');
  if (listaPedidos) {
    listaPedidos.addEventListener('click', (e) => {
      const botao = e.target.closest('[data-cancelar-pedido]');
      if (botao) cancelarPedidoCliente(Number(botao.dataset.cancelarPedido));
      const irAoCatalogo = e.target.closest('[data-ir-catalogo]');
      if (irAoCatalogo) {
        e.preventDefault();
        fecharMeusPedidos();
        const catalogo = document.getElementById('catalogo');
        if (catalogo) catalogo.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  const formConta = $('#form-conta');
  if (formConta) formConta.addEventListener('submit', enviarFormularioConta);

  const formSenha = $('#form-senha');
  if (formSenha) formSenha.addEventListener('submit', enviarFormularioSenha);

  const btnCloseAccount = $('#btn-close-account');
  if (btnCloseAccount) btnCloseAccount.addEventListener('click', fecharMinhaConta);

  const backdropAccount = $('#account-modal-backdrop');
  if (backdropAccount) backdropAccount.addEventListener('click', fecharMinhaConta);

  const btnCloseOrders = $('#btn-close-orders');
  if (btnCloseOrders) btnCloseOrders.addEventListener('click', fecharMeusPedidos);

  const backdropOrders = $('#orders-modal-backdrop');
  if (backdropOrders) backdropOrders.addEventListener('click', fecharMeusPedidos);

  document.addEventListener('click', (e) => {
    const menuUsuario = $('#nav-user-menu');
    if (menuUsuario && !menuUsuario.hidden && !e.target.closest('#nav-user')) {
      menuUsuario.hidden = true;
    }
  });

  const btnCart = $('#btn-cart');
  if (btnCart) {
    btnCart.addEventListener('click', abrirCarrinho);
  }

  const btnCloseCart = $('#btn-close-cart');
  if (btnCloseCart) {
    btnCloseCart.addEventListener('click', fecharCarrinho);
  }

  const backdropCart = $('#cart-drawer-backdrop');
  if (backdropCart) {
    backdropCart.addEventListener('click', fecharCarrinho);
  }

  const btnClearCart = $('#btn-clear-cart');
  if (btnClearCart) {
    btnClearCart.addEventListener('click', () => {
      if (meuCarrinho.itens.length === 0) return;
      meuCarrinho.limpar();
      atualizarCarrinhoUI();
      exibirToast('Carrinho esvaziado com sucesso.', 'sucesso');
    });
  }

  const btnCheckout = $('#btn-checkout');
  if (btnCheckout) {
    btnCheckout.addEventListener('click', abrirModalCheckout);
  }

  const btnCloseCheckout = $('#btn-close-checkout');
  if (btnCloseCheckout) {
    btnCloseCheckout.addEventListener('click', fecharModalCheckout);
  }

  const backdropCheckout = $('#checkout-modal-backdrop');
  if (backdropCheckout) {
    backdropCheckout.addEventListener('click', fecharModalCheckout);
  }

  const btnCancelOrder = $('#btn-cancel-order');
  if (btnCancelOrder) {
    btnCancelOrder.addEventListener('click', () => {
      fecharModalCheckout();
      abrirCarrinho();
    });
  }

  const btnConfirmOrder = $('#btn-confirm-order');
  if (btnConfirmOrder) {
    btnConfirmOrder.addEventListener('click', confirmarPedido);
  }

  const btnCloseSuccess = $('#btn-close-success');
  if (btnCloseSuccess) {
    btnCloseSuccess.addEventListener('click', fecharModalSucesso);
  }

  const backdropSuccess = $('#success-modal-backdrop');
  if (backdropSuccess) {
    backdropSuccess.addEventListener('click', fecharModalSucesso);
  }

  const modalProductClose = $('#modal-close');
  if (modalProductClose) {
    modalProductClose.addEventListener('click', fecharModalProduto);
  }

  const modalProductBackdrop = $('#modal-backdrop');
  if (modalProductBackdrop) {
    modalProductBackdrop.addEventListener('click', fecharModalProduto);
  }

  const btnHeroBuy = $('#btn-buy-hero-phone');
  if (btnHeroBuy) {
    btnHeroBuy.addEventListener('click', () => {
      let produto = buscarProdutoPorCodigo(btnHeroBuy.dataset.codigo);
      if (!produto) {
        exibirToast('Produto indisponível no momento.', 'erro');
        return;
      }
      adicionarAoCarrinho(produto.codigo);
    });
  }

  const hamburger = $('#btn-hamburger');
  const menu = $('#mobile-menu');
  const closeMenuBtn = $('#btn-mobile-close');

  if (hamburger && menu) {
    hamburger.addEventListener('click', () => {
      menu.classList.add('is-open');
      menu.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    });
  }

  if (closeMenuBtn && menu) {
    closeMenuBtn.addEventListener('click', () => {
      menu.classList.remove('is-open');
      menu.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    });
  }

  $$('.mm-link').forEach(link => {
    link.addEventListener('click', () => {
      if (menu) {
        menu.classList.remove('is-open');
        menu.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
      }
    });
  });

  const mmAuth = $('#mm-auth');
  if (mmAuth) {
    mmAuth.addEventListener('click', (e) => {
      e.preventDefault();
      abrirModalAuth('login', false);
    });
  }

  const mmOrders = $('#mm-orders');
  if (mmOrders) {
    mmOrders.addEventListener('click', (e) => {
      e.preventDefault();
      abrirMeusPedidos();
    });
  }

  const mmAccount = $('#mm-account');
  if (mmAccount) {
    mmAccount.addEventListener('click', (e) => {
      e.preventDefault();
      abrirMinhaConta();
    });
  }

  const mmLogout = $('#mm-logout');
  if (mmLogout) {
    mmLogout.addEventListener('click', (e) => {
      e.preventDefault();
      encerrarSessaoUsuario();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      fecharCarrinho();
      fecharModalCheckout();
      fecharModalSucesso();
      fecharModalProduto();
      fecharModalAuth();
      fecharMeusPedidos();
      fecharMinhaConta();
      if (menu) {
        menu.classList.remove('is-open');
        menu.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
      }
    }
  });

  const hero = $('#hero');
  const spotlight = $('#hero-spotlight');
  const image = $('#spotlight-image');
  const isTouchDevice = window.matchMedia('(hover: none)').matches;

  if (hero && spotlight && image && !isTouchDevice) {
    const RADIUS = 260;
    const FEATHER = 80;
    let targetX = 0, targetY = 0;
    let currentX = 0, currentY = 0;
    let isOver = false;
    let rafId = null;

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    function applyMask(x, y) {
      const rect = image.getBoundingClientRect();
      const imgX = x - rect.left;
      const imgY = y - rect.top;
      const pctX = ((imgX / rect.width) * 100).toFixed(2) + '%';
      const pctY = ((imgY / rect.height) * 100).toFixed(2) + '%';
      const outer = RADIUS + FEATHER;

      const mask = `radial-gradient(circle ${outer}px at ${pctX} ${pctY}, black ${RADIUS}px, transparent ${outer}px)`;
      image.style.webkitMaskImage = mask;
      image.style.maskImage = mask;
    }

    function animateSpotlight() {
      currentX = lerp(currentX, targetX, 0.12);
      currentY = lerp(currentY, targetY, 0.12);
      applyMask(currentX, currentY);

      if (isOver || Math.abs(currentX - targetX) > 0.5 || Math.abs(currentY - targetY) > 0.5) {
        rafId = requestAnimationFrame(animateSpotlight);
      } else {
        rafId = null;
      }
    }

    hero.addEventListener('mouseenter', () => {
      isOver = true;
      spotlight.classList.add('is-active');
      if (!rafId) rafId = requestAnimationFrame(animateSpotlight);
    });

    hero.addEventListener('mouseleave', () => {
      isOver = false;
      spotlight.classList.remove('is-active');
      image.style.webkitMaskImage = 'radial-gradient(circle 0px at 50% 50%, black 0%, transparent 0%)';
      image.style.maskImage = 'radial-gradient(circle 0px at 50% 50%, black 0%, transparent 0%)';
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });

    hero.addEventListener('mousemove', (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(animateSpotlight);
    });
  }

  const linksNav = $$('.nav-link[href^="#"]');
  const secoesNav = linksNav
    .map(link => document.getElementById(link.getAttribute('href').slice(1)))
    .filter(Boolean);

  const marcarSecaoAtual = () => {
    const linhaDeLeitura = window.innerHeight * 0.35;
    const noFim = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let atual = secoesNav[0];
    for (let i = 0; i < secoesNav.length; i++) {
      if (secoesNav[i].getBoundingClientRect().top <= linhaDeLeitura) {
        atual = secoesNav[i];
      }
    }
    if (noFim) atual = secoesNav[secoesNav.length - 1];

    linksNav.forEach(link => {
      const ativo = atual && link.getAttribute('href') === '#' + atual.id;
      link.classList.toggle('nav-link--active', ativo);
      if (ativo) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  if (secoesNav.length > 0) {
    let agendado = false;
    window.addEventListener('scroll', () => {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(() => {
        agendado = false;
        marcarSecaoAtual();
      });
    }, { passive: true });
    window.addEventListener('resize', marcarSecaoAtual);
    marcarSecaoAtual();
  }

  const nav = $('.hero-nav');
  if (nav) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 50) {
        nav.style.background = 'rgba(0, 0, 0, 0.88)';
        nav.style.backdropFilter = 'blur(20px)';
        nav.style.webkitBackdropFilter = 'blur(20px)';
        nav.style.borderColor = 'rgba(255, 255, 255, 0.1)';
      } else {
        nav.style.background = 'transparent';
        nav.style.backdropFilter = '';
        nav.style.webkitBackdropFilter = '';
        nav.style.borderColor = 'rgba(255, 255, 255, 0.07)';
      }
    }, { passive: true });
  }

  $$('a[href^="#"]').forEach(a => {
    a.addEventListener('click', (e) => {
      const href = a.getAttribute('href');
      if (href === '#' || href === '') return;
      const elem = document.getElementById(href.slice(1));
      if (elem) {
        e.preventDefault();
        elem.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
});
