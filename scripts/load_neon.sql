-- Cria tabelas com as colunas novas (idempotente)
CREATE TABLE IF NOT EXISTS delegado_pf (
    inscricao INTEGER PRIMARY KEY,
    nome TEXT,
    nota_objetiva REAL,
    nota_discursiva_provisoria REAL,
    nota_discursiva_final REAL,
    TAF INT,
    exame_medico INT,
    piscotecnico INT,
    modalidade TEXT
);

CREATE TABLE IF NOT EXISTS perito_pf (
    inscricao INTEGER PRIMARY KEY,
    nome TEXT,
    area TEXT,
    nota_objetiva REAL,
    nota_discursiva_provisoria REAL,
    nota_discursiva_final REAL,
    TAF INT,
    exame_medico INT,
    piscotecnico INT,
    modalidade TEXT
);

CREATE TABLE IF NOT EXISTS escrivao_pf (
    inscricao INTEGER PRIMARY KEY,
    nome TEXT,
    nota_objetiva REAL,
    nota_discursiva_provisoria REAL,
    nota_discursiva_final REAL,
    TAF INT,
    exame_medico INT,
    piscotecnico INT,
    modalidade TEXT
);

CREATE TABLE IF NOT EXISTS agente_pf (
    inscricao INTEGER PRIMARY KEY,
    nome TEXT,
    nota_objetiva REAL,
    nota_discursiva_provisoria REAL,
    nota_discursiva_final REAL,
    TAF INT,
    exame_medico INT,
    piscotecnico INT,
    modalidade TEXT
);

-- Compatibilidade: garante colunas usadas pela API atual
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS nota_cb REAL;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS nu_cb REAL;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS nota_esp REAL;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS nu_esp REAL;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS subjudice INT;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS biopsico INT;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS gestante INT;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS hetero INT;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS cb INT;

CREATE TABLE IF NOT EXISTS papiloscopista_pf (
    inscricao INTEGER PRIMARY KEY,
    nome TEXT,
    nota_objetiva REAL,
    nota_discursiva_provisoria REAL,
    nota_discursiva_final REAL,
    TAF INT,
    exame_medico INT,
    piscotecnico INT,
    modalidade TEXT
);

-- Coluna CB em todos os cargos (mesma regra de origem de dados)
ALTER TABLE delegado_pf ADD COLUMN IF NOT EXISTS cb INT DEFAULT 0;
ALTER TABLE perito_pf ADD COLUMN IF NOT EXISTS cb INT DEFAULT 0;
ALTER TABLE escrivao_pf ADD COLUMN IF NOT EXISTS cb INT DEFAULT 0;
ALTER TABLE agente_pf ADD COLUMN IF NOT EXISTS cb INT DEFAULT 0;
ALTER TABLE papiloscopista_pf ADD COLUMN IF NOT EXISTS cb INT DEFAULT 0;

-- Limpa antes de inserir para evitar conflito de PK
TRUNCATE TABLE delegado_pf;
TRUNCATE TABLE perito_pf;
TRUNCATE TABLE escrivao_pf;
TRUNCATE TABLE agente_pf;
TRUNCATE TABLE papiloscopista_pf;

-- Insere dados dos arquivos locais
\\i data/is_delta_ob.sql
\\i data/is_perito_ob.sql
\\i data/is_escrivao_ob.sql
\\i data/is_agente.sql
\\i data/is_papilo.sql
