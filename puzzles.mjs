export const clues = {
  notice:'A balsa parte quando o relógio chegar a zero. Primeiro reativem o farol. Depois preparem uma carga de dois volumes para atravessar até o Poppers 2.0. Procurem as pistas nos Pontos do mapa. Quando alguém ler uma pista, toda a equipe pode consultá-la em Pistas deste desafio ao abrir o enigma correspondente.',
  log:'No código do painel, o símbolo Bússola aparece antes do símbolo Onda.',
  lookout:'No código do painel, o símbolo Lua vem logo depois do símbolo Onda, sem outro símbolo entre os dois.',
  radio:'No painel, o símbolo Farol ocupa a quarta e última posição do código.',
  manifest:'Levem duas caixas: uma de registro e uma de ferramenta. Somem o peso das duas. O total pode ser de até 6 unidades. As duas também precisam estar com a inspeção em dia.',
  inspection:'Caderno, Rádio e Bateria foram liberados para embarcar. A caixa do Atlas ficou fora da lista e deve ficar na ilha.'
};

export const puzzles = [
  {
    id:'beacon', title:'Acendam o farol', prompt:'Use as três pistas para montar o código do Painel do farol.',
    options:[['wave','Onda','≈'],['moon','Lua','☾'],['compass','Bússola','✧'],['light','Farol','◉']],
    count:4, needs:['log','lookout','radio'], answer:['compass','wave','moon','light'], ordered:true,
    hints:['Comecem pela pista que indica uma posição exata. Reservem essa casa antes de organizar os outros símbolos.', 'Tratem os dois símbolos que precisam ficar juntos como uma peça só. Em quais posições essa peça cabe sem contrariar a pista do Diário do faroleiro?'],
    solution:'No painel, selecione 1º Bússola, 2º Onda, 3º Lua e 4º Farol.',
    success:'O código está certo e o farol acendeu. Agora vocês podem preparar as caixas no Galpão de carregamento.'
  },
  {
    id:'cargo', title:'Preparem o embarque', prompt:'Escolha duas caixas. O manifesto indica os tipos e o peso permitidos. O posto de inspeção informa quais caixas estão autorizadas.',
    options:[['atlas','Atlas · registro · 4 un.','▤'],['logbook','Caderno · registro · 4 un.','▧'],
      ['radio','Rádio · ferramenta · 2 un.','▣'],['battery','Bateria · ferramenta · 3 un.','▰']],
    count:2, needs:['manifest','inspection'], answer:['logbook','radio'], ordered:false,
    hints:['Antes de calcular o peso, compare as caixas de registro com a lista do Posto de inspeção. Risque da lista as caixas que ficaram de fora.', 'Depois de escolher o registro, subtraia o peso dele do limite do Manifesto da balsa. Compare o espaço que sobrou com o peso de cada ferramenta autorizada.'],
    solution:'Escolha o Caderno (4 unidades) e o Rádio (2 unidades).',
    success:'Carga aprovada! Reúnam-se na Balsa para a travessia.'
  }
];
export function validate(puzzle, input){
  if(!Array.isArray(input)||input.length!==puzzle.count||new Set(input).size!==puzzle.count) return 'Escolham a quantidade indicada de símbolos ou volumes.';
  if(!input.every(id=>puzzle.options.some(([choice])=>choice===id))) return 'A seleção contém um item desconhecido.';
  const matches = puzzle.ordered ? input.every((id,i)=>id===puzzle.answer[i]) : puzzle.answer.every(id=>input.includes(id));
  if(matches) return '';
  if(puzzle.id==='cargo'&&input.includes('atlas')) return 'O Atlas está fora da lista de embarque. Confira o Posto de inspeção e escolha outro registro.';
  if(puzzle.id==='cargo'&&input.includes('logbook')&&input.includes('battery')) return 'O peso da carga passa do limite do manifesto.';
  return 'A combinação ainda não atende às pistas. Revejam as pistas deste desafio.';
}
