'use strict';

class ErroRequisicao extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem);
    this.status = status;
    this.detalhes = Array.isArray(detalhes) ? detalhes : [];
  }
}

class ApiCliente {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  async requisitar(metodo, caminho, corpo) {
    const opcoes = {
      method: metodo,
      headers: { 'Accept': 'application/json' },
      credentials: 'same-origin'
    };

    if (corpo instanceof FormData) {
      opcoes.body = corpo;
    } else if (corpo !== undefined) {
      opcoes.headers['Content-Type'] = 'application/json';
      opcoes.body = JSON.stringify(corpo);
    }

    let resposta;
    try {
      resposta = await fetch(this.baseUrl + caminho, opcoes);
    } catch (erro) {
      throw new ErroRequisicao(0, 'Falha de comunicação com o servidor. Verifique se o backend está em execução.');
    }

    let dados = null;
    try {
      dados = await resposta.json();
    } catch (erro) {
      dados = null;
    }

    if (!resposta.ok) {
      const mensagem = dados && dados.erro ? dados.erro : 'Erro inesperado (' + resposta.status + ').';
      throw new ErroRequisicao(resposta.status, mensagem, dados && dados.detalhes);
    }

    return dados;
  }

  get(caminho) {
    return this.requisitar('GET', caminho);
  }

  post(caminho, corpo) {
    return this.requisitar('POST', caminho, corpo || {});
  }

  put(caminho, corpo) {
    return this.requisitar('PUT', caminho, corpo || {});
  }

  patch(caminho, corpo) {
    return this.requisitar('PATCH', caminho, corpo || {});
  }

  enviarArquivo(caminho, campo, arquivo) {
    const dados = new FormData();
    dados.append(campo, arquivo);
    return this.requisitar('POST', caminho, dados);
  }
}

const api = new ApiCliente('/api');

function mensagemDeErro(erro) {
  if (erro instanceof ErroRequisicao && erro.detalhes.length > 0) {
    const textos = [];
    for (let i = 0; i < erro.detalhes.length; i++) {
      const detalhe = erro.detalhes[i];
      textos.push(typeof detalhe === 'string' ? detalhe : detalhe.motivo);
    }
    return erro.message + ' ' + textos.join(' ');
  }
  return erro.message || 'Ocorreu um erro inesperado.';
}
