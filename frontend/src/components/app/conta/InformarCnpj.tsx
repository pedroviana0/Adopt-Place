import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CadastroField } from "@/components/app/CadastroVisual";
import { codigoDoErro } from "@/lib/data/conta";
import { mascaraCnpj } from "@/lib/documento-pessoal";
import { atualizarPerfil, type ApiError } from "@/lib/data/usuarios";
import { informarCnpjSchema, type InformarCnpjInput } from "@/lib/schemas/cadastro";

/** Mensagem para a recusa do CNPJ (contrato A5b). */
export function erroDoCnpj(erro: unknown): string {
  if (codigoDoErro(erro) === "CNPJ_ALREADY_EXISTS") {
    return "Este CNPJ já é de outra organização cadastrada.";
  }
  return (
    (erro as ApiError).fieldErrors?.cnpj?.[0] ??
    "Não foi possível salvar o CNPJ agora. Tente de novo."
  );
}

/** A organização cadastrada sem CNPJ informa o número uma única vez. */
export function InformarCnpj() {
  const queryClient = useQueryClient();
  const [paraConfirmar, setParaConfirmar] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const f = useForm<InformarCnpjInput>({
    resolver: zodResolver(informarCnpjSchema),
    defaultValues: { cnpj: "" },
  });
  const erro = f.formState.errors.cnpj?.message;

  const salvar = async () => {
    if (!paraConfirmar) return;
    setSalvando(true);
    try {
      await atualizarPerfil({ cnpj: paraConfirmar });
      toast.success("CNPJ salvo");
      // Com o CNPJ gravado, a tela de perfil deixa de mostrar esta seção.
      await queryClient.invalidateQueries({ queryKey: ["perfil"] });
    } catch (e) {
      const message = erroDoCnpj(e);
      f.setError("cnpj", { type: "server", message });
      toast.error(message);
      // Se o CNPJ já tinha sido gravado em outra aba, a tela passa a mostrá-lo.
      if (codigoDoErro(e) === "VALIDATION_ERROR") {
        void queryClient.invalidateQueries({ queryKey: ["perfil"] });
      }
    } finally {
      setSalvando(false);
      setParaConfirmar(null);
    }
  };

  return (
    <section
      aria-labelledby="informar-cnpj-titulo"
      className="mt-6 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id="informar-cnpj-titulo" className="font-serif text-xl font-semibold">
        Informar CNPJ
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A organização já tem CNPJ? Confira bem o número: depois de salvo, não dá para mudar.
      </p>
      <form
        method="post"
        noValidate
        onSubmit={f.handleSubmit(({ cnpj }) => setParaConfirmar(cnpj))}
        className="mt-4 max-w-md space-y-4"
      >
        <CadastroField label="CNPJ (14 dígitos)" htmlFor="novoCnpj" error={erro}>
          <Input
            id="novoCnpj"
            inputMode="numeric"
            maxLength={18}
            autoComplete="off"
            aria-invalid={Boolean(erro)}
            {...f.register("cnpj")}
          />
        </CadastroField>
        <Button type="submit" variant="outline" className="min-h-11 w-full sm:w-auto">
          Salvar CNPJ
        </Button>
      </form>

      <AlertDialog
        open={paraConfirmar !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !salvando) setParaConfirmar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>O CNPJ está certo?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong className="block text-lg text-foreground">
                {mascaraCnpj(paraConfirmar ?? "")}
              </strong>
              Depois de salvo, o CNPJ não pode ser mudado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={salvando} className="min-h-11">
              Voltar e conferir
            </AlertDialogCancel>
            <Button
              type="button"
              className="min-h-11"
              disabled={salvando}
              onClick={() => void salvar()}
            >
              {salvando ? "Salvando…" : "Está certo, salvar"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
