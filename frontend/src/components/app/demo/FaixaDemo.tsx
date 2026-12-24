// Aviso do ambiente de demonstração (spec 012, RF-02). Fica no fluxo da página,
// acima da navbar: sai de cena na rolagem, e a navbar fixa continua no topo.
export default function FaixaDemo() {
  return (
    <p
      role="note"
      data-faixa-demo=""
      className="bg-warning px-3 py-1.5 text-center text-xs font-medium text-warning-foreground"
    >
      Demonstração: todos os dados são fictícios.
    </p>
  );
}
