/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = global.jQuery = $;

// Silenciar consola
console.warn = jest.fn();
console.error = jest.fn();
console.log = jest.fn();

let mockWs;
let mockXhr;

beforeEach(() => {
    // 1. Mock do WebSocket
    mockWs = {
        send: jest.fn(),
        onopen: null,
        onmessage: null
    };
    global.WebSocket = jest.fn(() => mockWs);

    // 2. Mock do XMLHttpRequest para o Histórico
    mockXhr = {
        open: jest.fn(function(method, url) { this.url = url; }),
        setRequestHeader: jest.fn(),
        readyState: 0,
        status: 0,
        response: null,
        onreadystatechange: null,
        send: jest.fn(function() {
            // Simular resposta do histórico (CT17)
            this.status = 200;
            this.response = [
                { MESSAGE_ID: 1, MESSAGE_FROM_ID: 2, MESSAGE_TO_ID: 1, USERNAME_FROM: "Utilizador B", MESSAGE: "Olá!", DATE_CREATED: "2023-10-01 10:00:00" }
            ];
            this.readyState = 4;
            if (this.onreadystatechange) this.onreadystatechange();
        })
    };
    global.XMLHttpRequest = jest.fn(() => mockXhr);

    // 3. Setup do DOM do Chat
    document.body.innerHTML = `
        <div class="container-direct-menssage">
            <div id="containerDirectMenssageTitle"></div>
            <div id="dropdownMessageMenuBody"></div>
            <input id="inpWebSocketMessage" />
            <button id="buttonSendMessage"></button>
        </div>
        <div id="dropdownMessageMenuLink"><div class="dropdown-menu"></div></div>
    `;

    // 4. Carregamento e Injeção do helper.js
    const helperPath = path.resolve(__dirname, '../www/scripts/helper.js');
    const helperJs = fs.readFileSync(helperPath, 'utf8');
    
    const user = { id: 1, userName: "UserA", name: "Utilizador A" };
    global.userDetails = user;

    // Injeção forçada para expor as funções ao Jest
    const scriptContext = `
        ${helperJs.replace('initWebSocketMessaging();', '//')}
        
        // Mapeamento manual para o objeto global
        global.updateUserMessagingContainer = updateUserMessagingContainer;
        global.loadWebSocketMessagingMessagesAjax = loadWebSocketMessagingMessagesAjax;
        global.messagingMode = messagingMode;
        
        // Configurar estado inicial do chat
        messagingMode.enable = true;
        messagingMode.UserSelected = { ID: 2, NAME: "Utilizador B" };
        messagingMode.ws = global.WebSocket();
        userDetails = ${JSON.stringify(user)};
    `;

    try {
        eval.call(global, scriptContext);
    } catch (e) {
        if (!e.message.includes('has already been declared')) throw e;
    }
});

// ---------------------------------------------------------
// CASOS DE TESTE
// ---------------------------------------------------------

test('CT16 - RF16: Mensagens em Tempo Real - Deve exibir mensagem recebida via WebSocket', () => {
    global.messagingMode.Messages.push({
        MESSAGE_ID: 99,
        MESSAGE_FROM_ID: 2,
        MESSAGE_TO_ID: 1,
        USERNAME_FROM: "Utilizador B",
        MESSAGE: "Mensagem em tempo real!",
        DATE_CREATED: "2023-10-01 12:00:00"
    });

    global.updateUserMessagingContainer();

    const chatBody = $("#dropdownMessageMenuBody");
    expect(chatBody.text()).toContain("Mensagem em tempo real!");
    expect(chatBody.find(".alert-success").length).toBeGreaterThan(0); 
});

test('CT17 - RF17: Chat Privado e Histórico - Deve carregar mensagens anteriores ao trocar de utilizador', (done) => {
   
    global.loadWebSocketMessagingMessagesAjax(() => {
        try {
            global.updateUserMessagingContainer();
            const chatBody = $("#dropdownMessageMenuBody");
            expect(chatBody.text()).toContain("Olá!");
            expect(chatBody.find(".message-title").text()).toContain("Utilizador B");
            done();
        } catch (error) {
            done(error);
        }
    });
});