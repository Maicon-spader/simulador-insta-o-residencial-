import type { CompType } from "./model";

/** Explicações curtas, em linguagem simples, para quem está começando. */
export const INFO: Record<CompType, string> = {
  fonte:
    "É por aqui que a energia da rua chega. F1 e F2 são as fases (os fios 'vivos'), N é o neutro (o caminho de volta) e PE é o terra (segurança).",
  barra_n: "Uma barra de metal onde todos os fios de neutro (azuis) se encontram.",
  barra_pe: "Uma barra de metal onde todos os fios de terra (verdes) se encontram.",
  disj1:
    "O disjuntor é o guarda-costas do circuito: se passar corrente demais, ele desliga sozinho para o fio não esquentar. O número (ex.: 16) é o máximo de ampères que ele deixa passar.",
  disj2: "Disjuntor para duas fases ao mesmo tempo. É usado em aparelhos fortes de 220 V, como o chuveiro.",
  dr: "O DR protege as pessoas: ele compara a corrente que vai com a que volta. Se uma parte 'escapar' (por exemplo, pelo corpo de alguém), ele desliga em um instante.",
  dps: "O DPS protege os aparelhos contra raios e picos de energia, desviando o excesso para o terra.",
  lamp_inc:
    "Lâmpada antiga, com um fiozinho (filamento) que fica tão quente que brilha. Gasta muita energia e esquenta bastante.",
  lamp_hal: "Parecida com a incandescente, mas com um gás especial que a deixa um pouco mais econômica e brilhante.",
  lamp_led: "A mais moderna: ilumina muito gastando bem pouca energia. Repare como a corrente dela é pequena!",
  lamp_tub:
    "Lâmpada comprida, em forma de tubo, muito usada em cozinhas, escolas e garagens. Ilumina uma área grande gastando pouca energia.",
  int_simples: "Liga e desliga a lâmpada de um único lugar. Ele abre ou fecha o caminho da fase.",
  int_duplo: "Duas teclas na mesma placa: cada uma comanda uma lâmpada diferente.",
  int_paralelo:
    "Use dois destes para ligar e desligar a mesma lâmpada de dois lugares (como no começo e no fim de um corredor).",
  int_inter:
    "Vai no meio de dois interruptores paralelos para comandar a mesma lâmpada de três ou mais lugares.",
  sensor:
    "Acende a lâmpada sozinho quando alguém passa na frente dele e apaga quando a pessoa vai embora. Precisa de fase (F) e neutro (N) para funcionar; o parafuso R leva a energia até a lâmpada.",
  rele_foto:
    "Tem um 'olho' que percebe a luz do dia: quando escurece ele acende a lâmpada sozinho, e quando amanhece ele apaga. Muito usado em postes e luzes de jardim. Precisa de fase (F) e neutro (N); o parafuso R leva a energia até a lâmpada.",
  int_tomada:
    "Duas peças na mesma placa: a tecla liga e desliga uma lâmpada (parafusos de cima e de baixo, à esquerda) e a tomada serve para ligar um aparelho (F, N e PE).",
  dimmer:
    "Um botão giratório que deixa a lâmpada mais forte ou mais fraca. Ele vai no caminho da fase, no lugar do interruptor. Clique no botão para mudar o brilho.",
  minuteria:
    "Acende a luz e, depois de alguns segundos, apaga sozinha — muito usada em escadas e corredores de prédios. L é a fase, N é o neutro, Lo leva a energia até a lâmpada e RN recebe o fio do botão que dá a partida.",
  tomada:
    "Onde ligamos os aparelhos. Tem três furos: fase, neutro e terra. Escolha um aparelho para ver quanta corrente ele puxa.",
  chuveiro:
    "Um dos aparelhos que mais gasta energia na casa. Precisa de fio grosso e disjuntor próprio.",
  campainha:
    "Toca quando recebe energia. Ligue um interruptor no caminho da fase para ele funcionar como o botão da porta.",
};

export const TERMS = {
  tensao: "Tensão (volts): a 'força' que empurra a eletricidade.",
  corrente: "Corrente (ampères): a quantidade de eletricidade passando.",
  potencia: "Potência (watts): quanta energia o aparelho usa.",
  frequencia: "Frequência (hertz): quantas vezes por segundo a corrente vai e volta.",
};
