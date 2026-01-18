/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = global.jQuery = $;

// Silenciar consola para focar nos resultados dos testes
console.warn = jest.fn();
console.error = jest.fn();
console.log = jest.fn();

let mockXhr;

beforeEach(() => {
    // 1. Mock do XMLHttpRequest
    mockXhr = {
        open: jest.fn(function(method, url) { this.url = url; }),
        setRequestHeader: jest.fn(),
        readyState: 0,
        status: 0,
        response: null,
        onreadystatechange: null,
        send: jest.fn(function (body) {
            // Mock para o Estado Inicial (Dropdowns e Prioridades)
            if (this.url && this.url.includes("/api/getUserInfoInitState")) {
                this.status = 200;
                this.response = { 
                    initPageState: [
                        [{code: "1", description: "Em progresso"}, {code: "4", description: "Concluído"}], // Status
                        [{code: "1", description: "Equipamento A"}], // Tipos
                        [{code: "1", description: "Procedimento X"}], // Procedimentos
                        [{code: "1", description: "Marca Y"}], // Marcas
                        [{ID: 1, NAME: "Cliente Teste"}], // Clientes
                        [{code: "1", description: "Alta"}, {code: "4", description: "Baixa"}] // Prioridades
                    ] 
                };
            } 
            // Mock para Listagem de Trabalhos
            else if (this.url && this.url.includes("/api/getListJobs")) {
                this.status = 200;
                this.response = { 
                    jobs: [
                        { JOB_ID: 101, STATUS_PROGRESS_CODE: "4", CLIENT_NAME: "Ana Silva", CLIENT_EMAIL: "ana@test.com", PRIORITY_CODE: "1", PRIORITY_WORK: 1 },
                        { JOB_ID: 102, STATUS_PROGRESS_CODE: "1", CLIENT_NAME: "Bruno Costa", CLIENT_EMAIL: "bruno@test.com", PRIORITY_CODE: "4", PRIORITY_WORK: 2 }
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
    
    // Configuração do Utilizador Global (Essencial para evitar erro 'reading id')
    const user = { id: 1, userName: "admin" };
    global.userDetails = user;

    // 2. Setup do DOM com a hierarquia exata do home.js
    document.body.innerHTML = `
        <table id="jobsTable"><thead><tr><th>ID</th></tr></thead><tbody></tbody></table>
        <select id="dropDownTypeJobList">
            <option value="ALL">Todos</option>
            <option value="4">Concluídos</option>
        </select>
        
        <div id="newCreateServiceContainer" style="display:none">
            <select id="dropCreateClient"><option value="0">Selecionar</option><option value="1">C1</option></select>
            <select id="inputEquipmentType1"></select><select id="inputEquipmentBrand1"></select>
            <select id="inputEquipmentProcedure1"></select><select id="inputJobStatus1"></select>
            <textarea id="textareaJobNotes1"></textarea>
            <div class="jobCreateCardDetailsPriority">
                <div class="card-body-header"></div>
                <div class="card-body-body"></div>
            </div>
            <div class="newCreateServiceContainerOuterBodyFooter">
                <button class="btnSave">Gravar</button>
            </div>
        </div>

        <div id="newServiceContainer" style="display:none">
            <div class="newServiceContainerOuterBodyFooter">
                <button class="btnReopen" data-id="101">Reabrir</button>
                <button class="btnSave">Salvar</button>
            </div>
        </div>
    `;

    // 3. Mock do DataTables
    const apiMock = {
        draw: jest.fn().mockReturnThis(),
        clear: jest.fn().mockReturnThis(),
        rows: { add: jest.fn().mockReturnThis() },
        columns: { adjust: jest.fn().mockReturnThis() }
    };
    apiMock.columns.adjust = jest.fn().mockReturnValue(apiMock);
    $.fn.DataTable = jest.fn(() => apiMock);
    $.fn.modal = jest.fn();

    // 4. Carregamento e Injeção dos Scripts
    const helperJs = fs.readFileSync(path.resolve(__dirname, '../www/scripts/helper.js'), 'utf8');
    const homeJs = fs.readFileSync(path.resolve(__dirname, '../www/scripts/home.js'), 'utf8');

    const scriptContext = `
        ${helperJs.replace('initWebSocketMessaging();', '//')}
        ${homeJs}
        // Forçar injeção do userDetails no contexto do eval
        userDetails = ${JSON.stringify(user)};
        global.loadListJobs = loadListJobs;
        global.createJobInformation = createJobInformation;
        global.editOrderPriority = editOrderPriority;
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

test('CT11 - Listagem: Deve carregar dados na tabela', (done) => {
    global.loadListJobs();
    setTimeout(() => {
        expect(mockXhr.open).toHaveBeenCalledWith("POST", "/api/getListJobs", true);
        done();
    }, 50);
});

test('CT12 - Validação: Deve alertar se não houver cliente selecionado', () => {
    global.window.alert = jest.fn();
    $("#dropCreateClient").val("0");
    global.createJobInformation();
    expect(global.window.alert).toHaveBeenCalledWith("Cliente tem de ser especificado.");
});

test('CT13 - Filtro por Estado: Deve enviar o status correto para a API', (done) => {
    mockXhr.send.mockClear();
    $("#dropDownTypeJobList").val("4");
    global.loadListJobs();

    setTimeout(() => {
        expect(mockXhr.send).toHaveBeenCalledWith(expect.stringContaining('"4"'));
        done();
    }, 50);
});

test('CT14 - Drag and Drop: Deve disparar o Ajax de prioridade', () => {
    const startRow = { id: 101, priority: "1", priorityWork: 1 };
    const endRow = { id: 102, priority: "1", priorityWork: 2 };

    global.editOrderPriority(startRow, endRow, (success) => {
        expect(success).toBe(true);
    });

    expect(mockXhr.open).toHaveBeenCalledWith("PUT", "/api/editOrderPriority", true);
});

test('CT15 - Reabertura: Deve chamar o endpoint correto ao clicar no botão', (done) => {
    mockXhr.open.mockClear();

    const jobIdParaReabrir = 101;

    global.reopenJobAjax(jobIdParaReabrir, (success) => {
        try {
            // 4. Validar se a função abriu o túnel correto com o servidor
            expect(mockXhr.open).toHaveBeenCalledWith("PUT", "/api/reopenJob", true);
            
            expect(mockXhr.send).toHaveBeenCalledWith(JSON.stringify({ JobId: jobIdParaReabrir }));
            
            expect(success).toBe(true);
            done();
        } catch (error) {
            done(error);
        }
    });
});