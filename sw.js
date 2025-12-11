// sw.js - Service Worker Principal

// Constantes de versão de cache
const CACHE_VERSION = 'v1.0.0'; // Altere esta versão para forçar a atualização do cache
const CACHE_NAME = `nascentes-pwa-cache-${CACHE_VERSION}`;

// Lista de URLs para pré-cache (App Shell)
// Inclua todos os recursos críticos para o funcionamento offline do seu aplicativo.
// Todos os caminhos são relativos à raiz do projeto.
const APP_SHELL_URLS = [
    '/', // A página inicial
    '/index.html',
    '/manifest.json',
    '/style.css', // Assumindo que style.css é um arquivo separado na raiz
    '/icon-192x192.png', // Ícone principal
    '/icon-512x512.png', // Ícone de alta resolução
    '/logotipo1.png', // Logotipo usado no HTML
    // Recursos externos de CDN (Leaflet, Firebase, Font Awesome)
    'https://unpkg.com/leaflet/dist/leaflet.css',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
    'https://unpkg.com/leaflet/dist/leaflet.js',
    'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js',
    'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js',
    // Adicione outros recursos estáticos importantes aqui (ex: fontes, imagens adicionais)
    // Exemplo: '/fonts/myfont.woff2', '/images/background.jpg'
];

// Evento 'install': Ocorre quando o Service Worker é instalado
self.addEventListener('install', (event) => {
    console.log('[Service Worker] Instalando Service Worker...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[Service Worker] Pré-caching App Shell...');
                // Usa Promise.allSettled para tentar adicionar todos os recursos ao cache.
                // Isso garante que o SW ainda será instalado mesmo se um recurso falhar,
                // tornando o pré-caching mais robusto.
                return Promise.allSettled(APP_SHELL_URLS.map(url => {
                    // Adiciona um log para cada tentativa de cache
                    console.log(`[Service Worker] Tentando pré-cache de: ${url}`);
                    return cache.add(url);
                }))
                    .then((results) => {
                        results.forEach((result, index) => {
                            if (result.status === 'fulfilled') {
                                console.log(`[Service Worker] ✅ Pré-cache de ${APP_SHELL_URLS[index]} concluído.`);
                            } else {
                                console.error(`[Service Worker] ❌ Falha no pré-cache de ${APP_SHELL_URLS[index]}:`, result.reason);
                            }
                        });
                        console.log('[Service Worker] Pré-caching de App Shell finalizado.');
                    });
            })
            .then(() => {
                console.log('[Service Worker] self.skipWaiting() chamado para ativar imediatamente.');
                self.skipWaiting(); // Força o Service Worker a se tornar ativo imediatamente
            })
            .catch((error) => console.error('[Service Worker] ❌ Erro ao abrir cache durante a instalação:', error))
    );
});

// Evento 'activate': Ocorre quando o Service Worker é ativado
self.addEventListener('activate', (event) => {
    console.log('[Service Worker] Ativando Service Worker...');
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    // Limpa caches antigos que não correspondem ao CACHE_NAME atual
                    // e que pertencem ao nosso PWA (prefixo 'nascentes-pwa-cache-')
                    if (cacheName !== CACHE_NAME && cacheName.startsWith('nascentes-pwa-cache-')) {
                        console.log('[Service Worker] Limpando cache antigo:', cacheName);
                        return caches.delete(cacheName);
                    }
                    return Promise.resolve();
                })
            );
        }).then(() => {
            console.log('[Service Worker] Cache antigo limpo. Service Worker ativado.');
            return self.clients.claim(); // Assume o controle de todas as páginas abertas imediatamente
        }).catch((error) => console.error('[Service Worker] ❌ Erro durante a ativação:', error))
    );
});

// Evento 'fetch': Intercepta todas as requisições de rede
self.addEventListener('fetch', (event) => {
    const requestUrl = new URL(event.request.url);
    const isSameOrigin = requestUrl.origin === self.location.origin;

    // 1. Determina se é uma requisição de API (Network-first)
    // Inclui endpoints /api/* do mesmo domínio e o Firebase Realtime Database
    const isApiRequest = (isSameOrigin && requestUrl.pathname.startsWith('/api/')) ||
                         requestUrl.hostname.includes('firebaseio.com');

    // 2. Determina se é um recurso estático (Cache-first)
    // Verifica se está na lista de pré-cache ou se é um tipo de arquivo estático comum
    const isStaticAsset = APP_SHELL_URLS.includes(event.request.url) || // Verifica se está na lista de pré-cache
                          (isSameOrigin && ( // Recursos estáticos do mesmo domínio
                              requestUrl.pathname.endsWith('.js') ||
                              requestUrl.pathname.endsWith('.css') ||
                              requestUrl.pathname.endsWith('.png') ||
                              requestUrl.pathname.endsWith('.jpg') ||
                              requestUrl.pathname.endsWith('.jpeg') ||
                              requestUrl.pathname.endsWith('.svg') ||
                              requestUrl.pathname.endsWith('.gif') ||
                              requestUrl.pathname.endsWith('.woff') ||
                              requestUrl.pathname.endsWith('.woff2') ||
                              requestUrl.pathname.endsWith('.ttf') ||
                              requestUrl.pathname.endsWith('.eot') ||
                              requestUrl.pathname.endsWith('.mp3') // Para sons de notificação
                          )) ||
                          requestUrl.hostname.includes('unpkg.com') || // CDNs como Leaflet
                          requestUrl.hostname.includes('cdnjs.cloudflare.com') || // CDNs como Font Awesome
                          requestUrl.hostname.includes('gstatic.com'); // CDNs do Firebase, Google Fonts

    // Estratégia para requisições de API: Network-first, depois Cache
    if (isApiRequest) {
        event.respondWith(
            fetch(event.request)
                .then(async (response) => {
                    // Verifica se a resposta é válida antes de armazenar no cache
                    if (!response || response.status !== 200 || response.type !== 'basic') {
                        console.log(`[Service Worker] 🌐 API Network-first: Rede OK, mas resposta inválida para cache (${response?.status}): ${requestUrl.pathname}`);
                        return response;
                    }
                    // Armazena a resposta fresca no cache
                    const cache = await caches.open(CACHE_NAME);
                    cache.put(event.request, response.clone());
                    console.log(`[Service Worker] 🌐 API Network-first: Rede OK, cache atualizado para: ${requestUrl.pathname}`);
                    return response;
                })
                .catch(async (error) => {
                    console.warn(`[Service Worker] ❌ API Network-first: Rede falhou para ${requestUrl.pathname}. Erro: ${error}`);
                    // Se a rede falhar, tenta obter do cache
                    const cachedResponse = await caches.match(event.request);
                    if (cachedResponse) {
                        console.log(`[Service Worker] 📦 API Network-first: Rede falhou, servindo do cache para: ${requestUrl.pathname}`);
                        return cachedResponse;
                    }
                    console.error(`[Service Worker] ❌ API Network-first: Rede falhou e sem cache para: ${requestUrl.pathname}`);
                    // Se não houver cache e a rede falhar, retorna uma resposta offline genérica
                    return new Response('<h1>Offline</h1><p>Não foi possível conectar ao servidor e não há dados em cache para esta API.</p>', {
                        headers: { 'Content-Type': 'text/html' },
                        status: 503,
                        statusText: 'Service Unavailable'
                    });
                })
        );
        return; // Importante para evitar processamento adicional
    }

    // Estratégia para recursos estáticos e requisições de navegação: Cache-first, depois Network
    if (isStaticAsset || event.request.mode === 'navigate') {
        event.respondWith(
            caches.match(event.request)
                .then((response) => {
                    if (response) {
                        console.log(`[Service Worker] 📦 Cache-first: Servindo do cache para: ${requestUrl.pathname}`);
                        return response;
                    }
                    // Se não estiver no cache, busca na rede
                    return fetch(event.request)
                        .then(async (networkResponse) => {
                            // Verifica se a resposta é válida antes de armazenar no cache
                            if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
                                console.log(`[Service Worker] 🌐 Cache-first: Rede OK, mas resposta inválida para cache (${networkResponse?.status}): ${requestUrl.pathname}`);
                                return networkResponse;
                            }
                            // Armazena a resposta fresca no cache
                            const cache = await caches.open(CACHE_NAME);
                            cache.put(event.request, networkResponse.clone());
                            console.log(`[Service Worker] 🌐 Cache-first: Rede OK, cache atualizado para: ${requestUrl.pathname}`);
                            return networkResponse;
                        })
                        .catch((error) => {
                            console.warn(`[Service Worker] ❌ Cache-first: Rede falhou para ${requestUrl.pathname}. Erro: ${error}`);
                            // Se a rede falhar e não houver cache, para requisições de navegação,
                            // retorna a página inicial em cache para suporte offline.
                            if (event.request.mode === 'navigate') {
                                console.log('[Service Worker] 📦 Servindo index.html em modo offline para navegação.');
                                return caches.match('/index.html'); // Fallback para index.html em cache
                            }
                            // Para outros recursos estáticos, retorna uma resposta de erro genérica
                            return new Response('<h1>Offline</h1><p>Não foi possível carregar o recurso e não há dados em cache.</p>', {
                                headers: { 'Content-Type': 'text/html' },
                                status: 503,
                                statusText: 'Service Unavailable'
                            });
                        });
                })
        );
        return;
    }

    // Estratégia padrão para outras requisições: Network-only
    // Para requisições não explicitamente tratadas acima, apenas tenta buscar na rede.
    // Isso evita o cache indiscriminado de recursos não essenciais.
    console.log(`[Service Worker] 🌐 Default: Rede-only para: ${requestUrl.pathname}`);
    event.respondWith(fetch(event.request));
});