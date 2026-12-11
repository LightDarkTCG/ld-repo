# Security Summary

Esta revisão cobriu os três pilares solicitados — **imagens das cartas e vídeos**, **loja e pagamentos** e **dados dos usuários** — eliminando exposições críticas de dados pessoais, bloqueando abusos de rotas do servidor e fortalecendo a proteção visual de mídias.

### 1. Imagens das Cartas e Vídeos
- **Proxy de imagens restrito a hosts confiáveis (`server.ts`)**: A rota `/api/image-proxy` (usada pelo gerador de imagem de deck) passou a aceitar apenas URLs `https://` de domínios permitidos de hospedagem de cartas (Imgur, Google Drive/GoogleUserContent, Firebase Storage, Cloudinary e Discord), bloqueando endereços locais/internos após resolução de DNS, validando redirecionamentos, exigindo tipo MIME de imagem raster (`png/jpeg/webp/gif/avif`), impondo limite de 10 MB e removendo o cabeçalho aberto `Access-Control-Allow-Origin: *`.
- **Proteção contra cópia casual de cartas e vídeos (`LazyCardImage.tsx`, `App.tsx`, `index.css` e players de vídeo)**:
  - Bloqueio de arrastar e soltar (`dragstart`), toque longo em celulares (`-webkit-touch-callout: none`), menu de contexto, atalhos `Ctrl+S` / `Ctrl+U` para visitantes não administradores e ocultação das artes das cartas na impressão/PDF (`@media print`).
  - Adição de camada transparente protetora sobre as cartas em `LazyCardImage.tsx`.
  - Adição de `controlsList="nodownload noplaybackrate"`, `disablePictureInPicture`, `disableRemotePlayback` e bloqueio de clique direito em todos os players `<video>` públicos (Home, Novidades, Loja, Detalhes do Produto, Lore e Mapa Cósmico).
- **Renderização segura da lore das cartas (`CardDetailModal.tsx`)**: Substituído `dangerouslySetInnerHTML` por renderização de texto segura do React na descrição de lore das cartas.

### 2. Loja, Pagamentos e Alertas de WhatsApp
- **Isolamento dos pedidos da loja (`firestore.rules`, `storeService.ts`, `CustomerOrdersArea.tsx`)**:
  - Antes, qualquer visitante podia baixar a coleção inteira `storeOrders` (expondo nome completo, CPF, telefone, e-mail e endereço de entrega de todos os compradores) e alterar o status de pedidos de terceiros.
  - Agora, as regras do Firestore bloqueiam listagens abertas da coleção `storeOrders`: apenas o administrador vê todos os pedidos, e clientes autenticados consultam somente pedidos vinculados ao seu `userId` ou `userEmail`. Pedidos de convidados só podem ser consultados com o código exato gerado de forma aleatória forte (`LD-YYYYMMDD-XXXXXXXX` com 8 caracteres hexadecimais aleatórios).
  - Atualizações feitas por clientes ficam restritas apenas a pedidos pendentes (`awaiting_payment`) pertencentes ao próprio comprador, bloqueando qualquer alteração de valor total, itens, endereço ou pedidos já pagos/enviados.
- **Proteção do Robô de WhatsApp e segredos da loja (`server.ts`, `AdminStoreManager.tsx`, `storeService.ts`)**:
  - As rotas `/api/whatsapp/status`, `/api/whatsapp/connect` e `/api/whatsapp/disconnect` agora exigem autenticação de administrador verificada via token Firebase (`Authorization: Bearer`), impedindo que terceiros capturem o QR Code ou desconectem o WhatsApp da loja.
  - A rota `/api/whatsapp/notify-order` passou a aplicar limite de requisições por IP, validar o formato do pedido/valor, exigir permissão de administrador para alertas de teste e ignorar telefone/chaves/webhooks enviados pelo navegador — utilizando apenas variáveis de ambiente do servidor.
  - Chaves de CallMeBot e URLs de Webhook foram removidas do documento público `homeSettings/storeSettings`.
- **Validação nas rotas do Mercado Pago (`server.ts`, `api/mercadopago/*`)**:
  - Validação estrita da URL de retorno (`originUrl` somente `https://` ou `localhost`), limites de quantidade/valor nos itens e remoção do envio de detalhes internos brutos da API em respostas de erro.

### 3. Dados dos Usuários e Permissões
- **Regra padrão de negação (`firestore.rules`)**: Adicionada regra explícita de bloqueio padrão para caminhos não autorizados.
- **Proteção contra escalonamento de privilégios (`users/{userId}`)**: Impedida a autoatribuição de campos administrativos (`isAdmin`, `role`, `isCollaborator`, `isJudge`).
- **Isolamento de dados e ações da comunidade (`firestore.rules`, `rarePrintService.ts`, `InteractionsFaqSection.tsx`)**:
  - `albumVerificationRequests`: leitura restrita ao administrador ou ao próprio autor da solicitação (`userId == request.auth.uid`), com consulta filtrada no cliente.
  - `users/{userId}/championshipHistory` e `communityWishlists/{userId}`: escrita restrita ao próprio dono (e juiz/admin no histórico de campeonatos).
  - `communityDecks/{deckId}`: criação/exclusão restrita ao dono (ou admin); usuários autenticados só podem alterar curtidas (`likedBy`, `likesCount`) em decks de terceiros e não podem marcar decks como meta oficial.
  - `tournaments/{tournamentId}`: exigida autenticação para atualizações de participantes/partidas.
  - `faqInteractions/{interactionId}`: edição e exclusão restritas ao administrador e aos embaixadores oficiais cadastrados (`homeSettings/faqAmbassadors.emails`, juízes ou colaboradores).
  - `marketplaceListings` e `marketplaceSellerReviews`: reforço de imutabilidade de autoria (`sellerId`/`buyerId`) e limites de preço/texto.
- **Observação sobre dependências**: A verificação de pacotes apontou avisos transitivos no módulo interno `@grpc/grpc-js` trazido pela biblioteca `firebase` (usado apenas em cenários Node gRPC, não no navegador dos clientes).

## PoC Verification

| Verificação | Cenário Testado | Resultado Após Correção |
| :--- | :--- | :--- |
| Proxy de Imagens | Requisição para `/api/image-proxy` apontando para host não autorizado ou endereço interno (`http://127.0.0.1`, host arbitrário) | Rejeitada com HTTP 403 (`Image host not permitted`) antes de qualquer conexão externa. |
| Painel de WhatsApp | Chamada sem token de administrador para `/api/whatsapp/status`, `/api/whatsapp/connect` ou `/api/whatsapp/disconnect` | Bloqueada com HTTP 403 (`Acesso restrito ao administrador`). |
| Alerta de Pedido | Envio de `webhookUrl` ou `phone` personalizados no corpo de `/api/whatsapp/notify-order` | Campos do cliente são ignorados; apenas a configuração do servidor é usada e o alerta de teste exige token de administrador. |
| Privacidade de Pedidos | Tentativa de leitura em massa de `storeOrders` por cliente comum ou alteração de valor/itens em pedido existente | Bloqueada pelas regras do Firestore (`allow list` exige filtro por `userId`/`userEmail` do usuário autenticado; `allow update` impede alteração de itens/valor/endereço). |
| Dados e Ações de Usuários | Tentativa de editar/excluir FAQ por usuário comum, ler solicitações de verificação de outro usuário ou alterar deck/wishlist alheios | Bloqueada pelas regras do Firestore publicadas no projeto. |
| Proteção de Cartas e Vídeos | Arraste de imagens de cartas, menu de contexto, impressão em PDF e controles nativos de download/PiP nos vídeos | Bloqueados/ocultados na interface e nas folhas de estilo globais. |
