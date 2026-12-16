# Escape The Old Island — Rumo ao Poppers 2.0

Escape room cooperativo de navegador. O painel cria ilhas independentes com até cinco jogadores por ilha. A opção **Adicionar sala** gera mais códigos antes ou durante a rodada. As salas incluídas depois da largada usam o tempo restante do mesmo evento. Para 30 pessoas, use seis ilhas. Todos veem o mesmo mapa da sua equipe, com um avatar por navegador.

1. Abra o arquivo reservado da organização. No painel, escolha seis salas e clique em **Criar salas**.
2. Mantenha a aba do painel aberta. Copie os códigos das salas e distribua um por equipe. A pessoa abre a página pública, escolhe **Entrar no jogo**, digita o código, confirma o nome da equipe, escolhe avatar e apelido e entra.
3. O painel mostra quem entrou, a ocupação de cada sala e o estado da rodada. Quando os grupos estiverem prontos, clique em **Iniciar todas as salas**. Os 15 minutos da rodada começam a contar quando termina a música de abertura. Use **Estender tempo** antes da largada para ajustar a duração inicial ou durante a partida para acrescentar minutos a todas as salas em andamento. Se a rodada tiver acabado, o ajuste vale para a próxima.
4. Use **Entrar como Admin** para acompanhar uma sala, mesmo com cinco jogadores. O seu avatar está identificado como **ADMIN**. Você pode caminhar e ler pistas sem interferir no diário nem na pontuação. **Voltar ao painel** encerra a visita.
5. Use **Gerenciar** ao lado de um participante para movê-lo a uma sala aberta com vaga ou removê-lo do evento. Avatar e apelido acompanham a pessoa na troca. As pistas e a pontuação ficam na equipe que as conquistou.
6. Quando as salas terminarem, consulte nome, código e participantes em **Equipes encerradas**. Clique em **Criar salas** para preparar outra rodada na mesma aba. Cada rodada tem seu próprio ranking.
7. Use **Copiar link do ranking** para acompanhar os pontos ou **Copiar resultados** para guardar o placar.

A pontuação dá 10 por pista inédita de um enigma, 100 pelo farol, 100 pela carga e 50 pelo embarque. A pontuação máxima é de 300. Pontos parciais permanecem no ranking quando o tempo acaba. A primeira equipe a atingir a última pontuação ganha o desempate entre equipes com o mesmo total. Para testar localmente, sirva esta pasta por HTTP, por exemplo com `python3 -m http.server 8080`, e abra duas abas ou navegadores distintos.

## Jogar sozinho

Na tela inicial, escolha **Jogar sozinho**. O modo solo usa os mesmos enigmas, mapa e limite inicial de 15 minutos. As pistas ficam disponíveis em **Pistas deste desafio**, dentro de cada enigma, e o resultado aparece ao final. A tela de boas-vindas explica a missão. Quando a rodada começa, a câmera se aproxima da ilha ao som da vinheta original. A mensagem de boas-vindas aparece em seguida. O botão de música salva a preferência de silêncio neste navegador. A tela **Como jogar** ensina os controles e pode ser reaberta pelo painel na partida. Novas instruções aparecem ao liberar a carga e antes do embarque. Use **Missão atual** para reler as instruções e clique em um dos **Pontos do mapa** para ler a explicação. Durante a rodada, **Ir até o local** leva seu avatar até lá e abre a pista ou o desafio ao chegar. A partida solo fica nesta aba, sem convite e sem conexão com o serviço de salas. O placar de um evento inclui as pontuações das equipes que entraram pelos códigos de sala.

## Dados e conexão

A versão pública permite um apelido de jogo (até 12 letras) e um nome de equipe (até 24 caracteres), com validação e filtro de termos reservados ou ofensivos. A lista de apelidos aparece na própria sala e no painel de quem organiza. O ranking compartilhável mostra as equipes, seus resultados e os avatares e apelidos usados no jogo. Quem jogou continua no histórico de sua equipe ao sair, e a vaga fica livre na sala. O jogo dispensa cadastro. **Sair da sala** libera a vaga daquele participante. O apelido precisa ser único entre os participantes conectados àquela sala. Fechar ou recarregar a página do jogador libera a vaga assim que a conexão fecha. Durante a rodada, ele pode entrar de novo com o mesmo apelido e o código da sala. Os pontos ficam com a sala. Os códigos de sala usam identificadores aleatórios. O painel mantém os nomes de equipe, posições e resultados em memória. Fechar ou recarregar a aba organizadora encerra o evento. Guarde os resultados com o botão de cópia antes de fechar o painel.

O total de conexões simultâneas na prática depende do navegador, do computador e da rede da organização. Para eventos maiores, faça um teste com o público esperado.

A página estática usa GitHub Pages. O PeerJS sinaliza as conexões WebRTC. A sinalização e a conexão processam identificadores de sessão e informações de rede. Participantes convidados devem tratar o código da sua sala como um convite compartilhável. O placar confia no navegador da organização. Não inclua nomes, e-mails ou outros dados pessoais ao compartilhar o jogo.

Mapa e roteiro originais. Avatares de [Arslan Eren / Pixemith](https://arslaneren-dev.itch.io/free-top-down-rpg-characters), licença [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). PeerJS 1.5.5 distribuído sob a licença incluída em `vendor/PEERJS-LICENSE.txt`.
