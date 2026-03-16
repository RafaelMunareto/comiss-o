export type StatusFase = 'Aprovado' | 'Reprovado' | 'Pendente' | 'Não Realizado' | string;

export type Modalidade =
  | 'Ampla'
  | 'PPP'
  | 'PCD'
  | 'PPP+Ampla'
  | 'PCD+Ampla'
  | 'Ampla Concorrência'
  | 'Cotas Negros'
  | 'Cotas Indígenas'
  | string;

export type Cargo =
  | 'Agente de Polícia Federal'
  | 'Escrivão de Polícia Federal'
  | 'Papiloscopista Policial Federal'
  | 'Delegado de Polícia Federal'
  | 'Perito Criminal Federal – Área 1: Contábil-Financeira'
  | 'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica'
  | 'Perito Criminal Federal – Área 3: Informática Forense'
  | 'Perito Criminal Federal – Área 5: Geologia Forense'
  | 'Perito Criminal Federal – Área 7: Engenharia Civil'
  | 'Perito Criminal Federal – Área 11: Engenharia Cartográfica'
  | 'Perito Criminal Federal – Área 12: Medicina Legal'
  | 'Perito Criminal Federal – Área 16: Física Forense'
  | 'Perito Criminal Federal – Área 17: Engenharia de Minas'
  | 'Perito Criminal Federal – Área 19: Genética Forense'
  | 'Perito Criminal Federal – Área 20: Engenharia Ambiental'
  | 'Perito Criminal Federal – Área 21: Antropologia Forense'
  | 'Perito Criminal Federal – Área 22: Meio Ambiente'
  | string;

export type Candidate = {
  id: number;
  nome: string;
  inscricao: string;
  cargo: Cargo;
  area?: string | null;
  modalidade: Modalidade;
  modalidadeOriginal?: string | null;
  classificacaoGeral: number;
  classificacaoModalidade: number;
  classificacaoAmpla: number | null;
  classificacaoPPP: number | null;
  classificacaoPCD: number | null;
  classificacaoIndigena?: number | null;
  notaTotal: number;
  subjudice?: number | null;
  biopisico?: number | null;
  hetero?: number | null;
  cb?: number | null;
  gestante?: number | null;
  notaObjetiva?: number | null;
  notaDiscursiva?: number | null;
  provaTitulos?: number | null;
  situacao?: StatusFase;
  situacaoFinal: 'Aprovado' | 'Eliminado' | 'Em Andamento' | string;
  fases: {
    objetiva: { status: StatusFase; nota?: number | null };
    discursiva: { status: StatusFase; nota?: number | null };
    taf: { status: StatusFase };
    examesMedicos: { status: StatusFase };
    biopsicossocial: { status: StatusFase };
    heteroidentificacao: { status: StatusFase };
    psicotecnico: { status: StatusFase };
    provasTitulos: { status: StatusFase; pontos?: number | null };
    cursoFormacao: { status: StatusFase };
  };
};

export const vagasPorCargo: Record<Cargo, { ampla: number; cotas: number; pcd: number }> = {
  'Agente de Polícia Federal': { ampla: 900, cotas: 270, pcd: 60 },
  'Escrivão de Polícia Federal': { ampla: 350, cotas: 105, pcd: 25 },
  'Papiloscopista Policial Federal': { ampla: 120, cotas: 36, pcd: 10 },
  'Delegado de Polícia Federal': { ampla: 120, cotas: 36, pcd: 10 },
  'Perito Criminal Federal – Área 1: Contábil-Financeira': { ampla: 15, cotas: 5, pcd: 1 },
  'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica': { ampla: 12, cotas: 4, pcd: 1 },
  'Perito Criminal Federal – Área 3: Informática Forense': { ampla: 15, cotas: 5, pcd: 1 },
  'Perito Criminal Federal – Área 5: Geologia Forense': { ampla: 8, cotas: 2, pcd: 1 },
  'Perito Criminal Federal – Área 7: Engenharia Civil': { ampla: 12, cotas: 3, pcd: 1 },
  'Perito Criminal Federal – Área 11: Engenharia Cartográfica': { ampla: 6, cotas: 2, pcd: 1 },
  'Perito Criminal Federal – Área 12: Medicina Legal': { ampla: 10, cotas: 3, pcd: 1 },
  'Perito Criminal Federal – Área 16: Física Forense': { ampla: 8, cotas: 2, pcd: 1 },
  'Perito Criminal Federal – Área 17: Engenharia de Minas': { ampla: 4, cotas: 1, pcd: 1 },
  'Perito Criminal Federal – Área 19: Genética Forense': { ampla: 10, cotas: 3, pcd: 1 },
  'Perito Criminal Federal – Área 20: Engenharia Ambiental': { ampla: 8, cotas: 2, pcd: 1 },
  'Perito Criminal Federal – Área 21: Antropologia Forense': { ampla: 4, cotas: 1, pcd: 1 },
  'Perito Criminal Federal – Área 22: Meio Ambiente': { ampla: 8, cotas: 2, pcd: 1 },
};
