# Atualização da sala de aula da FAP Academy

Implemente esta atualização no projeto existente da FAP Academy. Use a tela “Lançar Bolsa Dissídio”, na trilha de 7EDU, para validar a entrega. Localize o componente compartilhado da sala de aula e aplique o layout às aulas que já usam esse componente. Use o HTML de referência, se anexado, como modelo de interação e hierarquia visual. Use os dados, mídias, componentes e integrações reais do projeto.

## Identidade visual

- Use a interface atual e o print original como referência visual principal. Reaproveite os tokens de tema, tipografia, ícones, tamanhos de fonte, cantos arredondados, sombras e estilos de foco que já existem no projeto. O HTML de referência demonstra a distribuição e a interação dos elementos.
- Preserve a superfície branca da janela, os cartões claros, as bordas suaves e o fundo externo azul-marinho. Mantenha a moldura escura do player e os realces azul-violeta nas abas ativas e na ação de próxima aula. Use o verde institucional para a confirmação de conclusão.
- Se o projeto ainda usa cores direto no CSS, aproveite as cores da implementação atual. Como referência visual do print, use azul vibrante próximo de `#3B5AFA`, fundo do player próximo de `#080B16` e superfície clara próxima de `#F9FBFC`. Priorize os valores reais do projeto quando estiverem disponíveis.

## Layout

- No desktop, mantenha o conteúdo principal à esquerda e a trilha à direita, alinhados no topo. Use aproximadamente 72% e 28% da largura útil, com largura mínima suficiente para ler os títulos das aulas. Deixe o player ocupar a largura de sua coluna em 16:9. Concentre o fundo escuro no player.
- No cabeçalho, mostre o nome da trilha, o título da aula, a posição na sequência, a duração e o nível quando houver dados. Se a sala de aula for um modal, mantenha o botão de fechar acessível no cabeçalho, preserve o retorno de foco e a interação por Escape e use uma única área principal de rolagem.
- Acima do conteúdo, coloque duas abas compactas: **Videoaula** e **Passo a passo (PDF)**. Mostre o material selecionado na mesma área. Ao abrir o PDF, pause a reprodução e preserve a posição do vídeo. Ao voltar, retome dessa posição quando o usuário der play. Use a API do player existente para isso, inclusive onde houver iframe compatível. No PDF, mantenha a opção de abrir ou baixar conforme a integração atual. Mostre um estado claro quando um material estiver indisponível.
- Abaixo do conteúdo, coloque uma única barra com **Aula anterior**, **Marcar como concluída** e **Próxima aula**. Mantenha a tela cheia nos controles do player. Mostre a descrição uma vez, sob **Sobre esta aula**.
- Na lateral, mostre a busca por título, o progresso real da trilha e a lista na ordem cadastrada. Destaque a aula ativa e identifique as concluídas com ícone e texto. A busca deve ignorar maiúsculas e acentos e exibir um estado vazio quando necessário.
- No celular, empilhe conteúdo e trilha em uma coluna. Forneça **Ver trilha** para localizar ou expandir a lista, sem rolagem horizontal. Deixe os botões quebrarem linha e preserve áreas de toque e foco visível.
- Garanta contraste e destaque de foco. Evite repetir título, duração e botões em seções diferentes.

## Comportamento e integração

- Use os identificadores e a ordem das aulas cadastradas. **Aula anterior** e **Próxima aula** devem seguir a ordem completa da trilha, inclusive com a busca ativa. Desabilite a ação no limite correspondente.
- Reaproveite a persistência real de progresso por aluno e aula. Durante o salvamento, bloqueie envios duplicados. Mostre confirmação após sucesso e mantenha a opção de tentar novamente em caso de erro. A atualização do progresso deve continuar compatível com os requisitos de certificação e as permissões existentes.
- Use os vídeos e PDFs já cadastrados, preserve vínculos e estados de acesso e mantenha as rotas existentes. Aproveite os componentes existentes sempre que possível. Restrinja as alterações à experiência da sala de aula e às integrações diretamente necessárias.

## Validação e entrega

Teste a tela inicial da aula, a troca de material durante a reprodução, a ausência de vídeo ou PDF, a busca sem resultados, a navegação nos limites, a conclusão com recarregamento da página e uma falha simulada de salvamento. Confira a versão móvel em 360 px e a navegação por teclado. Ao terminar, resuma os arquivos alterados e o que foi verificado no projeto.
