// Importa e inicializa o SDK do Firebase no Service Worker
// Certifique-se de que estes scripts estão acessíveis na raiz do seu projeto
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// Suas credenciais de configuração do Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAGUGmdy5-eS1bX4_UAHQ561chau60sCnw",
  authDomain: "transporte-interno-43fe3.firebaseapp.com",
  databaseURL: "https://transporte-interno-43fe3-default-rtdb.firebaseio.com",
  projectId: "transporte-interno-43fe3",
  storageBucket: "transporte-interno-43fe3.firebasestorage.app",
  messagingSenderId: "1087527000558",
  appId: "1:1087527000558:web:f81b42630e68cf8e6b56ff"
};

// Inicializa o Firebase no Service Worker
firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

console.log('[FCM SW] Firebase Messaging Service Worker inicializado.');

// --- Listener para notificações push em background (app fechado) ---
messaging.onBackgroundMessage((payload) => {
    console.log('[FCM SW] Notificação de background recebida:', payload);

    // Extrai dados da notificação
    const notificationTitle = payload.notification?.title || '🚌 Nascentes - Alerta de Ônibus';
    const notificationOptions = {
        body: payload.notification?.body || 'Seu ônibus está se aproximando ou iniciou a rota!',
        icon: payload.notification?.icon || '/icon-192x192.png', // Ícone para a notificação
        badge: payload.notification?.badge || '/icon-192x192.png', // Badge para o ícone do app
        image: payload.notification?.image, // Imagem opcional na notificação
        data: payload.data, // Dados adicionais para manipulação no clique
        vibrate: [200, 100, 200, 100, 200], // Padrão de vibração
        sound: '/notification-sound.mp3', // Caminho para o arquivo de som personalizado
        requireInteraction: true, // Mantém a notificação visível até o usuário interagir
        actions: [ // Botões de ação na notificação
            { action: 'open_app', title: 'Abrir App' },
            { action: 'track_bus', title: 'Rastrear Ônibus' }
        ]
    };

    // Exibe a notificação visual
    self.registration.showNotification(notificationTitle, notificationOptions)
        .then(() => {
            console.log('[FCM SW] Notificação exibida com sucesso.');
            // Toca o som (o som é especificado em notificationOptions.sound e é tocado automaticamente pelo navegador)
            // A vibração também é automática via notificationOptions.vibrate
        })
        .catch((error) => {
            console.error('[FCM SW] Erro ao exibir notificação:', error);
        });
});

// --- Listener para clique na notificação ---
self.addEventListener('notificationclick', (event) => {
    console.log('[FCM SW] Notificação clicada:', event.notification.tag);

    event.notification.close(); // Fecha a notificação após o clique

    const clickAction = event.action; // Pega a ação do botão clicado (se houver)
    const notificationData = event.notification.data; // Pega os dados adicionais

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // Tenta focar em uma janela existente do aplicativo
                for (const client of clientList) {
                    if (client.url.startsWith(self.location.origin) && 'focus' in client) {
                        console.log('[FCM SW] Focando em janela existente.');
                        if (clickAction === 'track_bus' && notificationData?.routeId) {
                            // Exemplo: Navegar para uma rota específica dentro do app
                            client.postMessage({ type: 'NAVIGATE_TO_ROUTE', routeId: notificationData.routeId });
                        }
                        return client.focus();
                    }
                }

                // Se nenhuma janela existente for encontrada, abre uma nova
                console.log('[FCM SW] Abrindo nova janela do aplicativo.');
                let urlToOpen = self.location.origin + '/'; // URL padrão para abrir o app

                if (clickAction === 'track_bus' && notificationData?.routeId) {
                    // Exemplo: Abrir o app e ir direto para o rastreamento do ônibus
                    urlToOpen = self.location.origin + `/?action=track&routeId=${notificationData.routeId}`;
                } else if (clickAction === 'open_app') {
                    urlToOpen = self.location.origin + '/';
                }

                return clients.openWindow(urlToOpen);
            })
            .catch((error) => {
                console.error('[FCM SW] Erro ao manipular clique na notificação:', error);
            })
    );
});

// --- Tratamento de erros ---
self.addEventListener('error', (event) => {
    console.error('[FCM SW] Erro global no Service Worker:', event.message, event.filename, event.lineno);
});

self.addEventListener('unhandledrejection', (event) => {
    console.error('[FCM SW] Promise Rejeitada não tratada:', event.reason);
});

console.log('[FCM SW] Service Worker para Firebase Messaging carregado e configurado.');