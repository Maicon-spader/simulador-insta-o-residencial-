import { createFileRoute } from "@tanstack/react-router";
import { Simulator } from "@/components/sim/Simulator";

const title = "Simulador de Instalações Elétricas Residenciais";
const description =
  "Monte o quadro de disjuntores, ligue lâmpadas, interruptores e tomadas com os fios certos e veja a tensão, a corrente e a frequência do circuito.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <Simulator />;
}
