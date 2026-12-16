export const clues = {
  notice:'A balsa parte em 20 minutos. Primeiro reativem o farol. Depois preparem uma carga de dois volumes para atravessar até o Poppers 2.0. Há pistas separadas pelo mapa. Ao lerem uma, ela fica disponível para todo o grupo no diário de bordo.',
  log:'A Bússola vem antes da Onda no protocolo de sinalização.',
  lookout:'No código de partida, a Lua vem imediatamente depois da Onda.',
  radio:'Canal da balsa · A luz do Farol sempre é o quarto sinal.',
  manifest:'Transportem exatamente um registro e uma ferramenta. As duas caixas juntas podem pesar até 6 unidades. Apenas volumes com a inspeção vigente podem embarcar.',
  inspection:'Caderno, Rádio e Bateria estão com a inspeção em dia. A inspeção do Atlas venceu na última virada de maré.'
};

export const puzzles = [
  {
    id:'beacon', title:'Acendam o farol', prompt:'Selecione os quatro símbolos da esquerda para a direita, na ordem indicada pelas pistas.',
    options:[['wave','Onda','≈'],['moon','Lua','☾'],['compass','Bússola','✧'],['light','Farol','◉']],
    count:4, needs:['log','lookout','radio'], answer:['compass','wave','moon','light'], ordered:true,
    hints:['Tratem Onda e Lua como um bloco. Reservem primeiro o último espaço.', 'O final é Farol. Antes dele, leiam Bússola → Onda → Lua.'],
    success:'A sequência acendeu o farol. O painel de carregamento do cais está liberado.'
  },
  {
    id:'cargo', title:'Preparem o embarque', prompt:'Escolha duas caixas. O manifesto indica os tipos e o peso permitidos. O posto de inspeção informa quais caixas estão autorizadas.',
    options:[['atlas','Atlas · registro · 4','▤'],['logbook','Caderno · registro · 4','▧'],
      ['radio','Rádio · ferramenta · 2','▣'],['battery','Bateria · ferramenta · 3','▰']],
    count:2, needs:['manifest','inspection'], answer:['logbook','radio'], ordered:false,
    hints:['Cruzem as regras de peso e tipo com a lista de inspeção da maré atual.', 'O Atlas perdeu a validade. Com o Caderno de 4 unidades, só o Rádio de 2 cabe.'],
    success:'Os dois volumes foram aceitos. Reúnam-se no cais e embarquem.'
  }
];
export function validate(puzzle, input){
  if(!Array.isArray(input)||input.length!==puzzle.count||new Set(input).size!==puzzle.count) return 'Escolham a quantidade indicada de símbolos ou volumes.';
  if(!input.every(id=>puzzle.options.some(([choice])=>choice===id))) return 'A seleção contém um item desconhecido.';
  const matches = puzzle.ordered ? input.every((id,i)=>id===puzzle.answer[i]) : puzzle.answer.every(id=>input.includes(id));
  if(matches) return '';
  if(puzzle.id==='cargo'&&input.includes('atlas')) return 'O Atlas aparece no posto de inspeção. Confiram se a liberação dele ainda vale.';
  if(puzzle.id==='cargo'&&input.includes('logbook')&&input.includes('battery')) return 'O peso da carga passa do limite do manifesto.';
  return 'A combinação ainda não atende às pistas. Comparem as anotações do diário de bordo.';
}
