import { useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pdfFileName, saveProjectPdf } from "./exportPdf";

interface Props {
  className: string;
  network: string;
  /** Chamado ao abrir, para tirar marcações de seleção que não devem sair na imagem. */
  onOpen: () => void;
}

export function SavePdf({ className, network, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState("");
  const [author, setAuthor] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const svg = document.querySelector<SVGSVGElement>('svg[data-project-drawing="true"]');
    if (!svg) return;
    setBusy(true);
    try {
      const file = await saveProjectPdf(svg, { project, author, network });
      toast.success(`Projeto salvo como ${file}`);
      setOpen(false);
    } catch {
      toast.error("Não deu para salvar o PDF. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        title="Salvar a imagem do projeto em PDF"
        className={className}
        onClick={() => {
          onOpen();
          setOpen(true);
        }}
      >
        <FileDown className="size-4" /> Salvar PDF
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Salvar projeto em PDF</DialogTitle>
            <DialogDescription>A imagem do cômodo é salva com estes nomes no rodapé.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="pdf-project">Nome do arquivo</Label>
              <Input id="pdf-project" value={project} maxLength={80} placeholder="projeto-eletrico" autoFocus onChange={(e) => setProject(e.target.value)} />
              <p className="text-xs text-muted-foreground">Será salvo como {pdfFileName(project)}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pdf-author">Seu nome</Label>
              <Input id="pdf-author" value={author} maxLength={60} placeholder="Nome de quem fez o projeto" onChange={(e) => setAuthor(e.target.value)} />
            </div>
            <DialogFooter>
              <button type="button" className="rounded-md border border-border px-4 py-2 text-sm font-bold hover:bg-accent" onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button type="submit" disabled={busy} className="flex items-center justify-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60">
                <FileDown className="size-4" /> {busy ? "Salvando…" : "Salvar PDF"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
