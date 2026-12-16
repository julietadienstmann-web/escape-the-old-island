# Escape The Old Island — Rumo ao Poppers 2.0

Escape room cooperativo de navegador. O painel cria ilhas independentes com até cinco jogadores por ilha. A opção **Adicionar sala** gera mais convites antes ou durante a rodada. As salas incluídas depois da largada usam o tempo restante do mesmo evento. Para 30 pessoas, use seis ilhas. Todos veem o mesmo mapa da sua equipe, com um avatar por navegador.

1. Na tela inicial, escolha seis salas e clique em **Criar evento**.
2. Mantenha a aba do painel aberta. Copie um convite por equipe e compartilhe cada código com seu grupo.
3. Quando os grupos entrarem, clique em **Iniciar todas as salas**. A rodada dura até 20 minutos.
4. Use **Copiar link do ranking** para acompanhar os pontos ou **Copiar resultados** para guardar o placar.

A pontuação dá 10 por pista inédita de um enigma, 100 pelo farol, 100 pela carga e 50 pelo embarque. A pontuação máxima é de 300. Pontos parciais permanecem no ranking quando o tempo acaba. A primeira equipe a atingir a última pontuação ganha o desempate entre equipes com o mesmo total. Para testar localmente, sirva esta pasta por HTTP, por exemplo com `python3 -m http.server 8080`, e abra duas abas ou navegadores distintos.

## Jogar sozinho

Na tela inicial, escolha **Jogar sozinho**. Os dois enigmas, o mapa e os 20 minutos são os mesmos. As pistas entram no seu diário e o resultado aparece ao final. Briefings aparecem ao iniciar, ao liberar a carga e antes do embarque. Use **Ver a missão atual** para reler as instruções e **Pontos do mapa** para ir aos marcos. A partida solo fica nesta aba, sem convite e sem conexão com o serviço de salas. O placar de um evento inclui as pontuações das equipes que entraram pelos convites do painel.

## Dados e conexão

A versão pública usa avatares com rótulos automáticos e ranking por equipe, sem formulário de cadastro. Convites usam identificadores aleatórios. O painel mantém os nomes de equipe, posições e resultados em memória. Fechar ou recarregar a aba organizadora encerra o evento. Guarde os resultados com o botão de cópia antes de fechar o painel.

O total de conexões simultâneas na prática depende do navegador, do computador e da rede da organização. Para eventos maiores, faça um teste com o público esperado.

A página estática usa GitHub Pages. O PeerJS sinaliza as conexões WebRTC. A sinalização e a conexão processam identificadores de sessão e informações de rede. Participantes convidados devem tratar o link da sala como um convite compartilhável. O placar confia no navegador da organização. Não inclua nomes, e-mails ou outros dados pessoais ao compartilhar o jogo.

Mapa e roteiro originais. Avatares de [Arslan Eren / Pixemith](https://arslaneren-dev.itch.io/free-top-down-rpg-characters), licença [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). PeerJS 1.5.5 distribuído sob a licença incluída em `vendor/PEERJS-LICENSE.txt`.
