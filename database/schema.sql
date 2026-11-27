DROP DATABASE IF EXISTS eletro_urnas;
CREATE DATABASE eletro_urnas CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE eletro_urnas;

CREATE TABLE categorias (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(40) NOT NULL UNIQUE,
  nome VARCHAR(60) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  senha_hash VARCHAR(100) NOT NULL,
  perfil ENUM('cliente', 'admin') NOT NULL DEFAULT 'cliente',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE produtos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  categoria_id INT NOT NULL,
  preco DECIMAL(10, 2) NOT NULL,
  estoque INT NOT NULL DEFAULT 0,
  estoque_minimo INT NOT NULL DEFAULT 3,
  imagem VARCHAR(255) NOT NULL,
  descricao TEXT,
  specs JSON,
  destaque TINYINT(1) NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_produtos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias (id),
  CONSTRAINT ck_produtos_preco CHECK (preco > 0),
  CONSTRAINT ck_produtos_estoque CHECK (estoque >= 0),
  CONSTRAINT ck_produtos_estoque_minimo CHECK (estoque_minimo >= 0)
) ENGINE=InnoDB;

CREATE TABLE pedidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  desconto DECIMAL(10, 2) NOT NULL DEFAULT 0,
  total DECIMAL(10, 2) NOT NULL,
  regra_desconto VARCHAR(80),
  forma_pagamento ENUM('pix', 'cartao') NOT NULL DEFAULT 'pix',
  situacao ENUM('Confirmado', 'Em separação', 'Enviado', 'Entregue', 'Cancelado') NOT NULL DEFAULT 'Confirmado',
  cep CHAR(8) NOT NULL,
  logradouro VARCHAR(160) NOT NULL,
  numero VARCHAR(20) NOT NULL,
  complemento VARCHAR(80),
  bairro VARCHAR(80) NOT NULL,
  cidade VARCHAR(80) NOT NULL,
  uf CHAR(2) NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pedidos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB;

CREATE TABLE itens_pedido (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT NOT NULL,
  produto_id INT NOT NULL,
  nome_produto VARCHAR(120) NOT NULL,
  quantidade INT NOT NULL,
  preco_unitario DECIMAL(10, 2) NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_itens_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id) ON DELETE CASCADE,
  CONSTRAINT fk_itens_produto FOREIGN KEY (produto_id) REFERENCES produtos (id),
  CONSTRAINT ck_itens_quantidade CHECK (quantidade > 0)
) ENGINE=InnoDB;

CREATE TABLE movimentacoes_estoque (
  id INT AUTO_INCREMENT PRIMARY KEY,
  produto_id INT NOT NULL,
  usuario_id INT NULL,
  pedido_id INT NULL,
  tipo ENUM('entrada', 'saida', 'ajuste') NOT NULL,
  quantidade INT NOT NULL,
  saldo_anterior INT NOT NULL,
  saldo_resultante INT NOT NULL,
  motivo VARCHAR(255),
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mov_produto FOREIGN KEY (produto_id) REFERENCES produtos (id),
  CONSTRAINT fk_mov_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_mov_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT ck_mov_saldo CHECK (saldo_resultante >= 0)
) ENGINE=InnoDB;

CREATE INDEX idx_pedidos_usuario ON pedidos (usuario_id);
CREATE INDEX idx_mov_produto ON movimentacoes_estoque (produto_id, criado_em);

INSERT INTO categorias (slug, nome) VALUES
  ('smartphones', 'Smartphones'),
  ('computadores', 'Computadores'),
  ('audio', 'Áudio'),
  ('tablets', 'Tablets'),
  ('smartwatches', 'Smartwatches'),
  ('acessorios', 'Acessórios');

INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES
  ('Administrador Eletro Urnas', 'admin@eletrournas.com', '$2b$10$TUn229c3kM.kej3WktIIWeCNkPOCBq8F96TEkn1Ds/.zde4GsX8dW', 'admin'),
  ('Cliente Demonstração', 'cliente@eletrournas.com', '$2b$10$PfgnqfAqbQm2zALTTBOXL.PYDdaJBJT.Kanjgfed925sOqX5tVqPy', 'cliente');

INSERT INTO produtos (id, nome, categoria_id, preco, estoque, estoque_minimo, imagem, descricao, specs, destaque) VALUES
  (1, 'iPhone 18 Pro Max', 1, 12499.00, 5, 2, 'assets/iphone.png',
   'Forjado em titânio aeroespacial grau 5 com chip Apple A18 Pro, câmera tripla de 48MP com zoom 5x e tela Super Retina XDR.',
   JSON_ARRAY('Chip A18 Pro 3nm', 'Tela 6.9" Super Retina', '36h Bateria', 'Câmera Tripla 48MP Pro'), 1),
  (2, 'MacBook Pro 16" M4 Max', 2, 28999.00, 3, 2, 'assets/macbook.png',
   'Chip M4 Max de 16 núcleos, 48GB de memória unificada ultrarrápida e armazenamento SSD de 1TB em tela Liquid Retina XDR.',
   JSON_ARRAY('Chip M4 Max 16-core', '48GB RAM Unificada', 'SSD 1TB Ultrarrápido', 'Tela Mini-LED 120Hz'), 1),
  (3, 'AirPods Pro 3', 3, 2799.00, 8, 3, 'assets/airpods.png',
   'Cancelamento ativo de ruído 2x mais potente, Áudio Espacial personalizado com rastreamento da cabeça e estojo MagSafe USB-C.',
   JSON_ARRAY('Cancelamento Ativo (ANC)', 'Áudio Espacial Dolby', 'Até 30h com Estojo', 'Resistência IP54'), 0),
  (4, 'iPhone 18 Standard', 1, 8999.00, 6, 2, 'assets/iphone.png',
   'Performance com o chip A18 Bionic, Dynamic Island, sistema de câmera dupla de 48MP e acabamento em alumínio aeroespacial.',
   JSON_ARRAY('Chip A18 Bionic', 'Câmera Dupla 48MP', 'Dynamic Island', 'OLED Super Retina'), 0),
  (5, 'AirPods Max 2', 3, 4999.00, 4, 2, 'assets/airpods.png',
   'Som de estúdio de alta fidelidade com drivers desenvolvidos pela Apple, cancelamento de ruído pro e conexão USB-C Lossless.',
   JSON_ARRAY('Áudio Lossless USB-C', 'Almofadas com Memória', 'Cancelamento Pro', '20h de Bateria'), 0),
  (6, 'iPad Pro M4 13"', 4, 11499.00, 0, 2, 'assets/ipad.jpg',
   'O dispositivo mais fino da história da Apple (5.1mm) com nova tela Ultra Retina Tandem OLED e chip Apple M4.',
   JSON_ARRAY('Chip M4 10-core', 'Tandem OLED Ultra Retina', 'Espessura 5.1mm', 'Apple Pencil Pro'), 0),
  (7, 'Apple Watch Ultra 3', 5, 7999.00, 5, 2, 'assets/watch.jpg',
   'Caixa em titânio reforçado, GPS de precisão e dupla frequência, profundímetro integrado e bateria para expedições.',
   JSON_ARRAY('Caixa Titânio 49mm', 'Tela OLED 3.000 nits', 'Bateria até 72h', 'Resistente à Água 100m'), 0),
  (8, 'Carregador MagSafe Duo', 6, 899.00, 10, 3, 'assets/carregador.png',
   'Carregamento sem fio rápido e simultâneo para iPhone, Apple Watch e estojo de AirPods em design dobrável portátil.',
   JSON_ARRAY('Carregamento Rápido 15W', 'Compatível Qi / MagSafe', 'Design Articulado', 'Conexão USB-C'), 0),
  (9, 'Cabo USB-C Trançado 2m', 6, 149.90, 15, 5, 'assets/cabo-usbc.svg',
   'Cabo USB-C para USB-C com revestimento em nylon trançado, suporte a carregamento de 60W e transferência de dados.',
   JSON_ARRAY('Comprimento 2 metros', 'Carregamento até 60W', 'Nylon Trançado', 'USB-C nas duas pontas'), 0),
  (10, 'Capa MagSafe de Silicone', 6, 249.00, 12, 4, 'assets/capa-magsafe.svg',
   'Capa de silicone com toque aveludado, interior em microfibra e ímãs integrados compatíveis com acessórios MagSafe.',
   JSON_ARRAY('Compatível MagSafe', 'Silicone Aveludado', 'Interior em Microfibra', 'Proteção das Câmeras'), 0),
  (11, 'Película de Vidro Premium', 6, 99.90, 4, 5, 'assets/pelicula.svg',
   'Película de vidro temperado 9H com bordas arredondadas, camada oleofóbica e kit de aplicação sem bolhas.',
   JSON_ARRAY('Vidro Temperado 9H', 'Camada Oleofóbica', 'Kit de Aplicação', 'Alta Transparência'), 0),
  (12, 'iPhone Duo', 1, 16999.00, 4, 2, 'assets/iphone-fold.png',
   'O primeiro iPhone dobrável: abre como um tablet de 7,8" e fecha como um smartphone, com dobradiça em titânio e chip A19 Pro.',
   JSON_ARRAY('Tela Interna Dobrável 7.8"', 'Chip A19 Pro', 'Câmera Dupla 48MP', 'Dobradiça em Titânio'), 1);

INSERT INTO movimentacoes_estoque (produto_id, usuario_id, tipo, quantidade, saldo_anterior, saldo_resultante, motivo)
SELECT id, 1, 'entrada', estoque, 0, estoque, 'Estoque inicial'
FROM produtos
WHERE estoque > 0;
