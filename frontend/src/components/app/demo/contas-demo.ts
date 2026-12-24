// Contas fictícias criadas pelo seed de demonstração (contrato 5 da spec 012).
// A de administrador fica de fora de propósito: a senha dela é sorteada pelo seed.
// Só pode ser importado por ContasDemo, que só entra no pacote da demonstração.
export const CONTAS_DEMO = [
  { email: "organizacao.teste@example.com", papel: "Organização", area: "Volta Redonda" },
  {
    email: "organizacao.resende@example.com",
    papel: "Organização",
    area: "Abrigo Serra da Bocaina · Resende",
  },
  { email: "acolhedor.teste@example.com", papel: "Acolhedor", area: "Barra Mansa" },
  { email: "acolhedor.angra@example.com", papel: "Acolhedor", area: "Angra dos Reis" },
  { email: "adotante.aprovado@example.com", papel: "Adotante", area: "Triagem concluída" },
  { email: "adotante.pendente@example.com", papel: "Adotante", area: "Triagem pendente" },
] as const;
