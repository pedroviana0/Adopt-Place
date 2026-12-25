import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, MapPin, ScrollText, UsersRound } from "lucide-react";
import { CampoLocalizacao } from "@/components/app/CampoLocalizacao";
import { CadastroField, CadastroSection, CadastroShell, CadastroSubmit } from "@/components/app/CadastroVisual";
import { MarcacoesLegais } from "@/components/app/conta/MarcacoesLegais";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { codigoDoErro, versoesLegaisQuery } from "@/lib/data/conta";
import { numeroOpcional } from "@/lib/schemas/common";
import {
  ACEITES_VAZIOS,
  cadastroOrganizacaoSchema,
  type CadastroOrganizacaoForm,
  type CadastroOrganizacaoInput,
} from "@/lib/schemas/cadastro";
import { cadastrarOrganizacao, contaFoiCriada, type ApiError } from "@/lib/data/usuarios";
import { toast } from "sonner";

export const Route = createFileRoute("/cadastro/organizacao")({
  head: () => ({ meta: [{ title: "Cadastro de organização — AdoptPlace" }, { name: "description", content: "Cadastre sua organização protetora." }] }),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const versoes = useQuery(versoesLegaisQuery);
  // O formulário guarda os campos das duas opções; o schema valida e fica só com os da escolhida.
  const resolver = zodResolver(cadastroOrganizacaoSchema) as unknown as Resolver<
    CadastroOrganizacaoForm,
    unknown,
    CadastroOrganizacaoInput
  >;
  const f = useForm<CadastroOrganizacaoForm, unknown, CadastroOrganizacaoInput>({ resolver, mode: "onBlur", reValidateMode: "onChange", defaultValues: { ...ACEITES_VAZIOS, semCnpj: false } });
  const onSubmit = async (data: CadastroOrganizacaoInput) => {
    // Sem a versão dos textos, a seção do aceite já mostra o erro e a nova tentativa.
    if (!versoes.data) {
      toast.error("Ainda não deu para carregar os termos. Tente de novo em instantes.");
      return;
    }
    try {
      await cadastrarOrganizacao(data, versoes.data);
      toast.success("Organização cadastrada!");
      navigate({ to: "/dashboard" });
    } catch (error) {
      if (contaFoiCriada(error)) {
        toast.warning((error as Error).message);
        navigate({ to: "/login", search: { next: "/dashboard" } });
        return;
      }
      if (codigoDoErro(error) === "TERMS_OUTDATED") {
        f.setValue("aceitaTermos", false);
        f.setValue("cientePrivacidade", false);
        void versoes.refetch();
        toast.error("Os termos mudaram agora há pouco. Leia a versão nova e marque de novo.");
        return;
      }
      for (const [field, messages] of Object.entries((error as ApiError).fieldErrors ?? {})) {
        if (messages?.[0]) f.setError(field as keyof CadastroOrganizacaoForm, { type: "server", message: messages[0] }, { shouldFocus: true });
      }
      if (codigoDoErro(error) === "CPF_ALREADY_EXISTS") {
        const message = "Este CPF já responde por uma organização cadastrada.";
        f.setError("responsavelCpf", { type: "server", message }, { shouldFocus: true });
        toast.error(message);
        return;
      }
      toast.error(error instanceof Error ? error.message : "Erro no cadastro");
    }
  };

  const semCnpj = f.watch("semCnpj");

  return (
    <CadastroShell icon={Building2} eyebrow="Proteção animal em rede" title="Cadastro de organização" description="Apresente sua organização e tenha um espaço completo para divulgar animais e acompanhar adoções.">
      <form method="post" noValidate onSubmit={f.handleSubmit(onSubmit)} className="mt-8 space-y-6">
        <CadastroSection icon={Building2} title="Dados da organização" description="Identificação institucional e credenciais de acesso.">
          <CadastroField label="Razão social" htmlFor="razaoSocial" error={f.formState.errors.razaoSocial?.message}>
            <Input id="razaoSocial" maxLength={160} autoComplete="organization" aria-invalid={Boolean(f.formState.errors.razaoSocial)} {...f.register("razaoSocial")} />
          </CadastroField>
          <div className="grid gap-4 sm:grid-cols-2">
            <CadastroField label="E-mail" htmlFor="email" error={f.formState.errors.email?.message}>
              <Input id="email" type="email" maxLength={254} autoComplete="email" aria-invalid={Boolean(f.formState.errors.email)} {...f.register("email")} />
            </CadastroField>
            <CadastroField label="Senha" htmlFor="senha" error={f.formState.errors.senha?.message} hint="Use uma senha segura para proteger a equipe.">
              <PasswordInput id="senha" maxLength={128} autoComplete="new-password" aria-invalid={Boolean(f.formState.errors.senha)} {...f.register("senha")} />
            </CadastroField>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-surface-subtle p-3">
            <Checkbox
              id="semCnpj"
              className="mt-0.5 h-5 w-5"
              checked={semCnpj}
              onCheckedChange={(valor) => {
                f.setValue("semCnpj", valor === true);
                f.clearErrors(["cnpj", "responsavelCpf", "instagram"]);
              }}
            />
            <label htmlFor="semCnpj" className="cursor-pointer text-sm leading-relaxed">
              <span className="font-medium">Ainda não temos CNPJ</span>
              <span className="block text-muted-foreground">
                Nesse caso, pedimos o CPF do responsável e o Instagram da organização.
              </span>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {semCnpj ? (
              <>
                <CadastroField label="CPF do responsável (11 dígitos)" htmlFor="responsavelCpf" error={f.formState.errors.responsavelCpf?.message} hint="Cada CPF pode cadastrar uma organização.">
                  <Input id="responsavelCpf" inputMode="numeric" maxLength={14} autoComplete="off" aria-invalid={Boolean(f.formState.errors.responsavelCpf)} {...f.register("responsavelCpf")} />
                </CadastroField>
                <CadastroField label="Instagram da organização" htmlFor="instagram" error={f.formState.errors.instagram?.message}>
                  <Input id="instagram" maxLength={120} autoCapitalize="none" autoComplete="off" placeholder="@suaong" aria-invalid={Boolean(f.formState.errors.instagram)} {...f.register("instagram")} />
                </CadastroField>
              </>
            ) : (
              <CadastroField label="CNPJ (14 dígitos)" htmlFor="cnpj" error={f.formState.errors.cnpj?.message}>
                <Input id="cnpj" inputMode="numeric" maxLength={18} aria-invalid={Boolean(f.formState.errors.cnpj)} {...f.register("cnpj")} />
              </CadastroField>
            )}
            <CadastroField label="Telefone" htmlFor="telefone" error={f.formState.errors.telefone?.message}>
              <Input id="telefone" type="tel" maxLength={16} autoComplete="tel" aria-invalid={Boolean(f.formState.errors.telefone)} {...f.register("telefone")} />
            </CadastroField>
          </div>
        </CadastroSection>

        <CadastroSection icon={UsersRound} title="Responsável e capacidade" description="Quem responde pela organização e quantos animais ela consegue acolher.">
          <div className="grid gap-4 sm:grid-cols-2">
            <CadastroField label="Nome do responsável" htmlFor="responsavelNome" error={f.formState.errors.responsavelNome?.message}>
              <Input id="responsavelNome" maxLength={120} autoComplete="name" aria-invalid={Boolean(f.formState.errors.responsavelNome)} {...f.register("responsavelNome")} />
            </CadastroField>
            <CadastroField label="Capacidade máxima (opcional)" htmlFor="capacidadeMaxima" error={f.formState.errors.capacidadeMaxima?.message} hint="Quantidade máxima de animais sob cuidado simultâneo.">
              <Input id="capacidadeMaxima" inputMode="numeric" aria-invalid={Boolean(f.formState.errors.capacidadeMaxima)} {...f.register("capacidadeMaxima", { setValueAs: numeroOpcional })} />
            </CadastroField>
          </div>
        </CadastroSection>

        <CadastroSection icon={MapPin} title="Localização" description="Endereço público utilizado para aproximar adotantes da organização.">
          <CampoLocalizacao valor={{ cep: f.watch("cep") ?? "", municipioId: f.watch("municipioId") }} onChange={(value) => { f.setValue("cep", value.cep, { shouldValidate: value.cep.length === 8 }); f.setValue("municipioId", value.municipioId); }} onLogradouro={(logradouro) => { if (!f.getValues("endereco")) f.setValue("endereco", logradouro); }} erro={f.formState.errors.cep?.message} />
          <CadastroField label="Endereço" htmlFor="endereco" error={f.formState.errors.endereco?.message}>
            <Input id="endereco" maxLength={200} autoComplete="street-address" placeholder="Rua, número e complemento" aria-invalid={Boolean(f.formState.errors.endereco)} {...f.register("endereco")} />
          </CadastroField>
        </CadastroSection>

        <CadastroSection icon={ScrollText} title="Termos e privacidade" description="Leia e marque cada item para criar a conta.">
          <MarcacoesLegais
            valores={f.watch()}
            erros={f.formState.errors}
            onMudar={(campo, valor) => f.setValue(campo, valor, { shouldValidate: true })}
            falhouCarregar={versoes.isError}
            onTentarDeNovo={() => void versoes.refetch()}
          />
        </CadastroSection>

        <CadastroSubmit pending={f.formState.isSubmitting} />
      </form>
    </CadastroShell>
  );
}
