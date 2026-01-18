/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = global.jQuery = $;

console.warn = jest.fn();
console.error = jest.fn();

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
            this.status = 200;
            this.response = { success: true };
            this.readyState = 4;
            if (this.onreadystatechange) this.onreadystatechange();
        })
    };

    global.XMLHttpRequest = jest.fn(() => mockXhr);
    localStorage.clear();

    // DOM Completo com IDs do helper.js e users.js
    document.body.innerHTML = `
        <div id="usersNavBarItem" style="display: block;">Gestão de Utilizadores</div>
        <div id="userLabelIcon"></div>
        <div id="navbarDropdownMenuLinkUserId"></div>
        
        <div id="modalCreateUser">
            <input id="inpCreateName" />
            <input id="inpCreateUserName" />
            <input id="inpCreateEmail" />
            
            <select id="inpUserType">
                <option value="-1">Seleccionar...</option>
                <option value="A">Admin</option>
                <option value="B">Operador</option>
            </select>
            <input id="inpPassword" />
            <input id="inpConfirmPassword" />
            
            <div class="errorDivMessage" style="display:none;"></div>
        </div>
    `;

    // Mocks de plugins
    $.fn.DataTable = jest.fn(() => ({
        clear: jest.fn().mockReturnThis(),
        draw: jest.fn().mockReturnThis(),
        rows: { add: jest.fn().mockReturnThis() },
        columns: { adjust: jest.fn().mockReturnThis() }
    }));
    $.fn.modal = jest.fn();

    const helperPath = path.resolve(__dirname, '../www/scripts/helper.js');
    const usersPath = path.resolve(__dirname, '../www/scripts/users.js');

    const helperJs = fs.readFileSync(helperPath, 'utf8');
    const usersJs = fs.readFileSync(usersPath, 'utf8');

    // Neutralizar WebSockets para evitar ReferenceErrors
    const scriptContext = helperJs.replace('initWebSocketMessaging();', '//') + '\n' + usersJs;

    try {
        eval.call(global, scriptContext);
    } catch (e) {
        if (!e.message.includes('has already been declared')) throw e;
    }
});

// ---------------------------------------------------------
// CASOS DE TESTE
// ---------------------------------------------------------

test('CT09 - Restrição de Role: Operador não deve ver menu de Gestão de Utilizadores', () => {
    // 1. Simular login de Operador (Role "B") no LocalStorage
    const operatorUser = { 
        name: "Duarte Operador", 
        roleDescription: "Operador", 
        roleCode: "B", 
        userName: "duarte_op" 
    };
    localStorage.setItem("userdetails", JSON.stringify(operatorUser));

    // 2. Disparar a lógica de controlo de acessos do helper.js
    global.initUserDetailsAndRoles();

    // 3. Validar se o menu foi escondido
    const usersMenu = $("#usersNavBarItem");
    
    // O helper.js faz: if (userDetails.roleCode != "A") { $("#usersNavBarItem").hide(); }
    expect(usersMenu.is(":visible")).toBe(false);
});

test('CT10 - Registo de Utilizador: Deve validar passwords divergentes', () => {
    // Preencher campos obrigatórios para chegar à validação de password
    $("#inpCreateName").val("Teste");
    $("#inpCreateUserName").val("teste_user");
    $("#inpCreateEmail").val("teste@email.com");
    $("#inpUserType").val("B"); // Selecionar Operador

    // Passwords diferentes
    $("#inpPassword").val("12345");
    $("#inpConfirmPassword").val("abcde");

    // Executar a função de validação do users.js
    global.createNewUserModalVerification();

    // Validar se a mensagem de erro correta apareceu
    const errorDiv = $("#modalCreateUser .errorDivMessage");
    expect(errorDiv.text()).toBe("As passwords não correspondem.");
    expect(errorDiv.css('display')).toBe('block');
    
    // Garantir que o AJAX não foi disparado
    expect(mockXhr.send).not.toHaveBeenCalled();
});