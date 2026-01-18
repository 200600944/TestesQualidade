/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = global.jQuery = $;

// Silenciar warnings desnecessários durante os testes
console.warn = jest.fn();
console.error = jest.fn();
console.log = jest.fn();

let mockXhr;

beforeEach(() => {
    mockXhr = {
        open: jest.fn(function(method, url) { this.url = url; }),
        setRequestHeader: jest.fn(),
        readyState: 0,
        status: 0,
        response: null,
        onreadystatechange: null,
        send: jest.fn(function (body) {
            let payload = {};
            try {
                payload = body ? JSON.parse(body) : {};
            } catch (e) {
                payload = {};
            }

            // Simulação de Endpoints
            if (this.url && this.url.includes("/api/logout")) {
                this.status = 500; // Simula falha conforme solicitado
            } else if (payload && payload.login === "nunesd" && payload.password === "123456") {
                this.status = 200;
                this.response = { id: 1, userName: 'nunesd', name: 'Duarte', roleDescription: 'Admin', roleCode: 'A' };
            } else {
                this.status = 401;
                this.response = { message: "Username/password incorrecto." };
            }

            this.readyState = 4;
            if (this.onreadystatechange) this.onreadystatechange();
        })
    };

    global.XMLHttpRequest = jest.fn(() => mockXhr);
    localStorage.clear();

    document.body.innerHTML = `
        <input id="login" />
        <input id="password" />
        <div id="formFooter" style="display:none"></div>
        <div id="userLabelIcon"></div>
        <div id="navbarDropdownMenuLinkUserId"></div>
        <div id="usersNavBarItem"></div>
        <button id="buttonLogout">Logout</button>
    `;

    // Caminhos para os ficheiros
    const helperPath = path.resolve(__dirname, '../www/scripts/helper.js');
    const loginPath = path.resolve(__dirname, '../www/scripts/login.js');
    
    let helperJs = fs.readFileSync(helperPath, 'utf8');
    let loginJs = fs.readFileSync(loginPath, 'utf8');

    /**
     * ESTRATÉGIA PARA REMOVER WARNINGS E ERROS DE 'NAME'
     * Modificamos o código do helperJs antes do eval para neutralizar 
     * a inicialização automática do sistema de mensagens.
     */
    helperJs = helperJs.replace('initWebSocketMessaging();', '// initWebSocketMessaging();');

    // Injeção de Mocks Globais
    global.initWebSocketMessaging = jest.fn();
    global.updateUserMessagingContainer = jest.fn();
    global.messagingMode = { enable: false, UserSelected: { NAME: "Mock" } };

    const scriptContext = `${helperJs}\n${loginJs}`;
    
    try {
        eval.call(global, scriptContext);
    } catch (e) {
        if (!e.message.includes('has already been declared')) throw e;
    }
});

// ---------------------------------------------------------
// CASOS DE TESTE
// ---------------------------------------------------------

test('CT01 - Login com sucesso: Deve persistir user no LocalStorage', (done) => {
    document.getElementById('login').value = "nunesd";
    document.getElementById('password').value = "123456";
    global.submitLogin();
    setTimeout(() => {
        const user = global.getUserDetails();
        expect(user).not.toBeNull();
        expect(user.userName).toBe("nunesd");
        done();
    }, 50);
});

test('CT02 - Login Inválido: Deve mostrar erro com credenciais erradas', (done) => {
    document.getElementById('login').value = "nunesd";
    document.getElementById('password').value = "pass_errada";
    global.submitLogin();
    setTimeout(() => {
        const errorDiv = $("#formFooter");
        expect(errorDiv.text()).toContain("Username/password incorrecto.");
        done();
    }, 50);
});

//TEste falha porque o loout nao funciona corretamente
test('CT03 - Logout: Deve limpar LocalStorage e chamar API', (done) => {
    global.SaveUserDetails({ id: 1, userName: 'nunesd' });
    global.logOutAjax((success) => {
        // Falha esperada: success será false devido ao status 500 no mock
        expect(success).toBe(true); 
        expect(localStorage.getItem("userdetails")).toBeNull();
        done();
    });
});

test('CT04 - Persistência de Sessão: Deve preencher a UI com dados do storage', () => {
    const mockUser = { id: 1, name: 'Duarte', roleDescription: 'Admin', roleCode: 'A' };
    global.SaveUserDetails(mockUser);
    global.initUserDetailsAndRoles();
    const label = $("#userLabelIcon").text();
    expect(label).toContain("Duarte (Admin)");
});