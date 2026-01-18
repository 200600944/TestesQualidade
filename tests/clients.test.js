/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = global.jQuery = $;

// Silenciar consola para focar nos resultados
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
            try { payload = body ? JSON.parse(body) : {}; } catch(e) {}

            // Mock da listagem de clientes
            if (this.url && this.url.includes("/api/getClients")) {
                this.status = 200;
                this.response = { 
                    clients: [
                        { id: 1, name: "Ana Silva", email: "ana@test.com", nif: "123", address: "Rua A", postCode: "1000", TOTAL_JOBS: 0, TOTAL_JOBS_FINALISED: 0 },
                        { id: 2, name: "Bruno Costa", email: "bruno@test.com", nif: "456", address: "Rua B", postCode: "2000", TOTAL_JOBS: 0, TOTAL_JOBS_FINALISED: 0 }
                    ] 
                };
            } else {
                this.status = 200;
                this.response = { success: true };
            }

            this.readyState = 4;
            if (this.onreadystatechange) this.onreadystatechange();
        })
    };

    global.XMLHttpRequest = jest.fn(() => mockXhr);
    localStorage.clear();

    // Setup do DOM
    document.body.innerHTML = `
        <table id="clientsTable"><thead><tr><th>Nome</th></tr></thead><tbody></tbody></table>
        <div id="modalCreateClients">
            <input id="inpCreateName" /><input id="inpCreateEmail" /><input id="inpCreateNif" />
            <input id="inpCreateAddress" /><input id="inpCreatePostCode" />
            <div class="errorDivMessage"></div>
        </div>
        <div id="modalEditClients" data-id="">
            <input id="inpEditName" /><input id="inpEditEmail" /><input id="inpEditNif" />
            <input id="inpEditAddress" /><input id="inpEditPostCode" />
            <div class="errorDivMessage"></div>
        </div>
        <div id="modalMessage" data-id=""><div class="modal-body"><p></p></div></div>
    `;

    // CORREÇÃO DO MOCK: Suporte total a chaining
    const apiMock = {
        draw: jest.fn().mockReturnThis(),
        clear: jest.fn().mockReturnThis(),
        search: jest.fn().mockReturnThis(),
        rows: { add: jest.fn().mockReturnThis() },
        columns: jest.fn().mockReturnThis(), // Faz columns() retornar o próprio objeto
        adjust: jest.fn().mockReturnThis()   // Faz adjust() retornar o próprio objeto
    };
    
    // Garantir que columns.adjust().draw() funcione
    apiMock.columns.adjust = jest.fn().mockReturnValue(apiMock);

    $.fn.DataTable = jest.fn(() => apiMock);
    $.fn.dataTable = jest.fn(() => apiMock);
    $.fn.modal = jest.fn(); 

    const helperPath = path.resolve(__dirname, '../www/scripts/helper.js');
    const clientsPath = path.resolve(__dirname, '../www/scripts/clients.js');
    
    let helperJs = fs.readFileSync(helperPath, 'utf8');
    let clientsJs = fs.readFileSync(clientsPath, 'utf8');

    // Neutralizar WebSockets
    helperJs = helperJs.replace('initWebSocketMessaging();', '//');

    const scriptContext = `
        ${helperJs}
        ${clientsJs}
        global.clientsArray = clientsArray; 
        global.loadAllClients = loadAllClients;
        global.openClientModalToEdit = openClientModalToEdit;
        global.checkClientModalToSave = checkClientModalToSave;
        global.createNewClientModalVerification = createNewClientModalVerification;
        global.checkClientModalToDeleteButton = checkClientModalToDeleteButton;
    `;

    try {
        eval.call(global, scriptContext);
    } catch (e) {
        if (!e.message.includes('has already been declared')) throw e;
    }
});

// ---------------------------------------------------------
// TESTES
// ---------------------------------------------------------

test('CT05 - Pesquisa e Ordenação: Deve carregar a listagem de clientes', (done) => {
    global.loadAllClients();
    setTimeout(() => {
        expect(mockXhr.open).toHaveBeenCalledWith("GET", "/api/getClients", true);
        done();
    }, 50);
});

test('CT06 - Criação de Cliente: Deve recolher dados e chamar API', (done) => {
    $("#inpCreateName").val("Novo");
    $("#inpCreateEmail").val("novo@test.com");
    global.createNewClientModalVerification();
    setTimeout(() => {
        expect(mockXhr.open).toHaveBeenCalledWith("POST", "/api/createClient", true);
        done();
    }, 50);
});

test('CT07 - Validação de Duplicados: Deve exibir erro para email existente', (done) => {
    global.loadAllClients();
    setTimeout(() => {
        $("#inpCreateName").val("Teste");
        $("#inpCreateEmail").val("ana@test.com"); // Email do mock
        global.createNewClientModalVerification();
        expect($("#modalCreateClients .errorDivMessage").text()).toBe("Um cliente com este email já existe");
        done();
    }, 50);
});

test('CT08 - Remoção de Cliente: Deve validar fluxo de exclusão por ID', (done) => {
    $("#modalMessage").attr("data-id", "2"); 
    global.checkClientModalToDeleteButton(true);
    setTimeout(() => {
        expect(mockXhr.open).toHaveBeenCalledWith("DELETE", expect.stringContaining("/api/deleteClient/2"), true);
        done();
    }, 50);
});

test('CT16 - Edição Cliente - Deve abrir modal com dados preenchidos', (done) => {
    global.loadAllClients();
    setTimeout(() => {
        global.openClientModalToEdit(1);
        expect($("#inpEditName").val()).toBe("Ana Silva");
        
        $("#inpEditName").val("Ana Editada");
        global.checkClientModalToSave();
        setTimeout(() => {
            expect(mockXhr.open).toHaveBeenCalledWith("PUT", "/api/editClient", true);
            done();
        }, 50);
    }, 50);
});