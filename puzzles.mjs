export const clues = {
  notice:'A balsa parte em 20 minutos. Primeiro reativem o farol. Depois preparem uma carga de dois volumes para atravessar até o Poppers 2.0. Procurem as pistas nos Pontos do mapa. Quando alguém ler uma pista, toda a equipe pode consultá-la em Pistas deste desafio ao abrir o enigma correspondente.',
  log:'No código do painel, o símbolo Bússola aparece antes do símbolo Onda.',
  lookout:'No código do painel, o símbolo Lua vem logo depois do símbolo Onda, sem outro símbolo entre os dois.',
  radio:'No painel, o símbolo Farol ocupa a quarta e última posição do código.',
  manifest:'Levem duas caixas: uma de registro e uma de ferramenta. Somem o peso das duas. O total pode ser de até 6 unidades. As duas também precisam estar com a inspeção em dia.',
  inspection:'Caderno, Rádio e Bateria foram liberados para embarcar. A caixa do Atlas ficou fora da lista e deve ficar na ilha.'
};

export const puzzles = [
  {
    id:'beacon', title:'Acendam o farol', prompt:'Monte o código usando as três pistas. Clique nos símbolos na ordem em que devem aparecer no painel, do 1º ao 4º.',
    options:[['wave','Onda','≈'],['moon','Lua','☾'],['compass','Bússola','✧'],['light','Farol','◉']],
    count:4, needs:['log','lookout','radio'], answer:['compass','wave','moon','light'], ordered:true,
    hints:['Onda e Lua precisam ficar juntas, com Onda à esquerda da Lua. O símbolo Farol fica na quarta posição.', 'No painel, selecione os símbolos nesta ordem: 1º Bússola, 2º Onda, 3º Lua e 4º Farol.'],
    success:'O código está certo e o farol acendeu. Agora vocês podem preparar as caixas no Galpão de carregamento.'
  },
  {
    id:'cargo', title:'Preparem o embarque', prompt:'Escolha duas caixas. O manifesto indica os tipos e o peso permitidos. O posto de inspeção informa quais caixas estão autorizadas.',
    options:[['atlas','Atlas · registro · 4 un.','▤'],['logbook','Caderno · registro · 4 un.','▧'],
      ['radio','Rádio · ferramenta · 2 un.','▣'],['battery','Bateria · ferramenta · 3 un.','▰']],
    count:2, needs:['manifest','inspection'], answer:['logbook','radio'], ordered:false,
    hints:['Escolha uma caixa de registro e uma de ferramenta. Elimine as caixas que ficaram fora da lista de embarque e some os pesos das duas caixas escolhidas. O total pode ser de até 6 unidades.', 'Escolha o Caderno (4 unidades) e o Rádio (2 unidades). O Atlas deve ficar na ilha. Com o Caderno, a Bateria passaria do limite de peso.'],
    success:'Os dois volumes foram aceitos. Reúnam-se no cais e embarquem.'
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
