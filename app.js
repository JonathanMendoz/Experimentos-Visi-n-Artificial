// Colores HSV y contraste
    const CATALOGO_COLORES_HSV = {
        verde:    { nombre: "🟢 Verde",          rangos: [[32, 35, 35], [95, 255, 255]] },
        rojo:     { nombre: "🔴 Rojo",           rangos: [[0, 70, 55], [10, 255, 255], [168, 70, 55], [179, 255, 255]] },
        azul:     { nombre: "🔵 Azul",           rangos: [[95, 65, 50], [135, 255, 255]] },
        amarillo: { nombre: "🟡 Amarillo",       rangos: [[18, 65, 65], [34, 255, 255]] },
        naranja:  { nombre: "🟠 Naranja",        rangos: [[10, 75, 65], [22, 255, 255]] },
        morado:   { nombre: "🟣 Morado / Rosa",  rangos: [[135, 50, 50], [168, 255, 255]] },
        blanco:   { nombre: "⚪ Blanco / Claro", rangos: [[0, 0, 175], [179, 45, 255]] },
        negro:    { nombre: "⚫ Negro / Oscuro", rangos: [[0, 0, 0], [179, 255, 65]] },
        dark:     { nombre: "🌓 Contraste Oscuro (Fondo Claro)", modo: "dark" },
        bright:   { nombre: "☀️ Contraste Brillante (Fondo Oscuro)", modo: "bright" }
    };

    function obtenerConfigColor(colorKey) {
        return CATALOGO_COLORES_HSV[colorKey] || CATALOGO_COLORES_HSV.verde;
    }

    function generarMascaraPorColor(srcRgba, colorKey) {
        const config = obtenerConfigColor(colorKey);
        const maskFinal = cv.Mat.zeros(srcRgba.rows, srcRgba.cols, cv.CV_8UC1);

        if (config.modo === "dark" || config.modo === "bright") {
            const gray = new cv.Mat();
            const blurred = new cv.Mat();
            cv.cvtColor(srcRgba, gray, cv.COLOR_RGBA2GRAY);
            cv.GaussianBlur(gray, blurred, new cv.Size(9, 9), 0);
            if (config.modo === "dark") {
                cv.threshold(blurred, maskFinal, 105, 255, cv.THRESH_BINARY_INV);
            } else {
                cv.threshold(blurred, maskFinal, 160, 255, cv.THRESH_BINARY);
            }
            const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
            cv.morphologyEx(maskFinal, maskFinal, cv.MORPH_OPEN, kernel);
            cv.morphologyEx(maskFinal, maskFinal, cv.MORPH_CLOSE, kernel);
            gray.delete();
            blurred.delete();
            kernel.delete();
            return maskFinal;
        }

        const rgb = new cv.Mat();
        const hsv = new cv.Mat();
        cv.cvtColor(srcRgba, rgb, cv.COLOR_RGBA2RGB);
        cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);

        for (let i = 0; i < config.rangos.length; i += 2) {
            const minC = config.rangos[i];
            const maxC = config.rangos[i + 1];
            const low = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [minC[0], minC[1], minC[2], 0]);
            const high = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [maxC[0], maxC[1], maxC[2], 0]);
            const parcial = new cv.Mat();

            cv.inRange(hsv, low, high, parcial);
            cv.bitwise_or(maskFinal, parcial, maskFinal);

            low.delete();
            high.delete();
            parcial.delete();
        }

        const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
        cv.morphologyEx(maskFinal, maskFinal, cv.MORPH_OPEN, kernel);
        cv.morphologyEx(maskFinal, maskFinal, cv.MORPH_CLOSE, kernel);

        rgb.delete();
        hsv.delete();
        kernel.delete();
        return maskFinal;
    }

    function poblarSelectoresDeColor() {
        const selectMru = document.getElementById('colorFilter');
        const selectCaida = document.getElementById('caidaFilter');
        const entradas = Object.entries(CATALOGO_COLORES_HSV);

        if (selectMru) {
            selectMru.innerHTML = entradas
                .map(([key, val]) => `<option value="${key}">${val.nombre}</option>`)
                .join("");
            selectMru.value = "verde";
        }

        if (selectCaida) {
            selectCaida.innerHTML = entradas
                .map(([key, val]) => `<option value="${key}">${val.nombre}</option>`)
                .join("");
            selectCaida.value = "verde";
        }
    }

    // Historial en localStorage
    const STORAGE_KEY_HISTORIAL = "holobody_historial_usuario_v1";
    let ultimoDiagnosticoContexto = null;
    let reporteTextoMru = "";
    let reporteTextoCaida = "";
    let reporteTextoSim = "";
    let borradoresHistorial = {
        mru: null,
        caida: null,
        sim: null
    };
    let historialVisible = true;

    function obtenerHistorialLocal() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_HISTORIAL);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            return [];
        }
    }

    function guardarArregloHistorial(lista) {
        try {
            localStorage.setItem(STORAGE_KEY_HISTORIAL, JSON.stringify(lista.slice(0, 40)));
        } catch (err) {
            console.warn("No se pudo guardar en localStorage:", err);
        }
    }

    function registrarEnHistorial(entrada, evitarDuplicadoReciente = false) {
        if (!entrada) return;
        const lista = obtenerHistorialLocal();

        if (evitarDuplicadoReciente && lista.length > 0) {
            const primero = lista[0];
            if (primero.titulo === entrada.titulo && primero.resumen === entrada.resumen) {
                return;
            }
        }

        const nuevoItem = {
            id: "exp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            fecha: obtenerFechaHoraActual(),
            ...entrada
        };

        lista.unshift(nuevoItem);
        guardarArregloHistorial(lista);
        renderHistorialLocal();
    }

    function guardarReporteEnHistorial(tipo, btnEl) {
        const borrador = borradoresHistorial[tipo];
        if (!borrador) return;
        registrarEnHistorial(borrador, false);

        if (btnEl) {
            const orig = btnEl.innerText;
            btnEl.innerText = "✅ Guardado";
            btnEl.style.background = "#059669";
            setTimeout(() => {
                btnEl.innerText = orig;
                btnEl.style.background = "#10b981";
            }, 1800);
        }
    }

    function eliminarRegistroHistorial(id) {
        const lista = obtenerHistorialLocal().filter(item => item.id !== id);
        guardarArregloHistorial(lista);
        renderHistorialLocal();
    }

    function limpiarHistorialLocal() {
        const lista = obtenerHistorialLocal();
        if (lista.length === 0) return;
        if (confirm("¿Borrar todos tus registros guardados en este navegador?")) {
            localStorage.removeItem(STORAGE_KEY_HISTORIAL);
            renderHistorialLocal();
        }
    }

    function copiarDesdeHistorial(id) {
        const item = obtenerHistorialLocal().find(x => x.id === id);
        if (!item || !item.textoReporte) return;
        navigator.clipboard.writeText(item.textoReporte).then(() => {
            alert("Resumen del experimento copiado al portapapeles.");
        });
    }

    function verDetalleHistorial(id) {
        const item = obtenerHistorialLocal().find(x => x.id === id);
        if (!item) return;
        alert(`${item.titulo}\nFecha: ${item.fecha}\n\n${item.textoReporte || item.resumen}`);
    }

    function toggleHistorialLista() {
        historialVisible = !historialVisible;
        document.getElementById('historyList').style.display = historialVisible ? 'flex' : 'none';
    }

    function renderHistorialLocal() {
        const cont = document.getElementById('historyList');
        if (!cont) return;
        const lista = obtenerHistorialLocal();

        if (lista.length === 0) {
            cont.innerHTML = `<div class="history-empty">Aún no tienes experimentos guardados en este navegador. Realiza una simulación o un análisis de video y guarda tu reporte aquí.</div>`;
            return;
        }

        cont.innerHTML = lista.map(item => {
            const chipsHtml = (item.chips || [])
                .map(c => `<span class="history-chip">${c}</span>`)
                .join("");

            return `
                <div class="history-card">
                    <div class="history-info">
                        <div class="history-title">${item.titulo}</div>
                        <div class="history-meta">${item.modulo} • ${item.fecha}</div>
                        <div class="history-metrics">${chipsHtml}</div>
                    </div>
                    <div class="history-card-actions">
                        <button class="btn-mini" onclick="verDetalleHistorial('${item.id}')">👁️ Ver</button>
                        <button class="btn-mini" onclick="copiarDesdeHistorial('${item.id}')">📋 Copiar</button>
                        <button class="btn-mini btn-mini-del" onclick="eliminarRegistroHistorial('${item.id}')">🗑️ Eliminar</button>
                    </div>
                </div>
            `;
        }).join("");
    }

    function copiarReporte(tipo) {
        let texto = reporteTextoMru;
        let btnId = 'copyMruReportBtn';
        if (tipo === 'caida') {
            texto = reporteTextoCaida;
            btnId = 'copyCaidaReportBtn';
        } else if (tipo === 'sim') {
            texto = reporteTextoSim;
            btnId = 'copySimReportBtn';
        }
        const btn = document.getElementById(btnId);
        if (!texto || !btn) return;

        navigator.clipboard.writeText(texto).then(() => {
            const original = btn.innerText;
            btn.innerText = "✅ ¡Reporte Copiado!";
            btn.style.background = "#10b981";
            btn.style.color = "#fff";
            setTimeout(() => {
                btn.innerText = original;
                btn.style.background = "#38bdf8";
                btn.style.color = "#0f172a";
            }, 2200);
        }).catch(() => {
            alert("No se pudo copiar automáticamente al portapapeles.");
        });
    }

    function obtenerFechaHoraActual() {
        const ahora = new Date();
        return ahora.toLocaleDateString('es-MX', {
            year: 'numeric', month: 'short', day: '2-digit',
            hour: '2-digit', minute: '2-digit'
        });
    }

    // Ayuda y diagnostico
    const faqData = [
        {
            id: 'cal-cuadricula',
            tema: 'calibracion',
            keywords: ['calibrar', 'escala', 'pixeles', 'cuadro', 'cm', 'metros', 'clics', 'regla'],
            pregunta: '¿Cómo calibro la escala con dos clics sobre el video?',
            respuesta: 'Indica la distancia real (por ejemplo, <strong>5 cm</strong> o <strong>1.5 m</strong>) y haz dos clics en los extremos de una referencia visible en el video. Medir varios cuadros juntos reduce el error de redondeo.',
            tip: 'Tip: Si te equivocas de punto, haz un tercer clic para reiniciar el trazo.'
        },
        {
            id: 'cal-recorte',
            tema: 'calibracion',
            keywords: ['inicio', 'fin', 'recortar', 'tiempo', 'segundos', 'trim'],
            pregunta: '¿Para qué sirven los campos de Inicio (s) y Fin (s)?',
            respuesta: 'Sirven para analizar únicamente el tramo útil del movimiento y evitar segundos donde el objeto está quieto, rebota o aparece tu mano soltándolo.',
            tip: 'Tip: Coloca "Inicio (s)" justo en el fotograma en que el objeto queda libre.'
        },
        {
            id: 'det-color',
            tema: 'deteccion',
            keywords: ['color', 'verde', 'rojo', 'azul', 'amarillo', 'naranja', 'morado', 'blanco', 'negro', 'pelota', 'detecta', 'filtro'],
            pregunta: '¿Cómo funciona el selector "¿De qué color es el objeto?"?',
            respuesta: 'Todos los colores (verde, rojo, azul, amarillo, naranja, morado/rosa, blanco, negro y modos de contraste) están centralizados en una función común para rastrear objetos sobre distintos fondos, incluso con movimiento rápido.',
            tip: 'Tip: Si una pelota verde baja rápido por una rampa con fondo claro, selecciona Verde y recorta el tramo del descenso.'
        },
        {
            id: 'det-mano',
            tema: 'deteccion',
            keywords: ['mano', 'sombra', 'confunde', 'detecta', 'pelota', 'hsv', 'filtro', 'ruido'],
            pregunta: '¿Qué hago si el programa confunde la pelota con mi mano o con sombras?',
            respuesta: 'Recorta el tiempo de inicio para omitir la mano, usa iluminación pareja y selecciona el color exacto de tu pelota en el selector.',
            tip: 'Tip: Si un video tiene demasiada interferencia, prueba primero la pestaña Simulación para ver cómo se comportan las curvas.'
        },
        {
            id: 'fis-mru-mrua',
            tema: 'fisica',
            keywords: ['mru', 'mrua', 'aceleracion', 'velocidad', 'ecuacion', 'rectilineo'],
            pregunta: '¿Cómo se diferencia MRU de MRUA en los resultados?',
            respuesta: 'Si la velocidad se mantiene casi constante con poca dispersión, el sistema lo clasifica como <strong>MRU</strong>; si la velocidad cambia de forma marcada, lo clasifica como <strong>MRUA</strong> y muestra su modelo cuadrático.',
            tip: 'Tip: Observa la gráfica de Velocidad vs. Tiempo para ver si es plana o inclinada.'
        },
        {
            id: 'fis-caida',
            tema: 'fisica',
            keywords: ['caida', 'gravedad', 'masa', 'aire', 'resistencia', 'excel', 'reporte', 'historial'],
            pregunta: '¿Cómo funciona Caída Libre, el historial, el reporte y el Excel?',
            respuesta: 'Calcula altura recorrida, tiempo, velocidad inicial (v₀), velocidad final (v_f) y gravedad experimental (g), mostrando comparativa, gráficas, tabla, ficha de reporte, guardado en tu historial local y descarga a <strong>.xlsx</strong>.',
            tip: 'Tip: Tu historial queda guardado solo en tu navegador actual.'
        },
        {
            id: 'fis-simulacion',
            tema: 'fisica',
            keywords: ['simulacion', 'videojuego', 'muro', 'pista', 'rampa', 'tiro', 'vertical', 'objeto'],
            pregunta: '¿Qué escenarios y objetos puedo probar en la Simulación?',
            respuesta: 'Puedes probar <strong>Caída Libre desde Muro</strong>, <strong>Pista Horizontal (MRU/MRUA)</strong>, <strong>Plano Inclinado (Rampa)</strong> y <strong>Tiro Vertical</strong> con 5 objetos predeterminados.',
            tip: 'Tip: Sube el ángulo θ en la Rampa para ver cómo aumenta la aceleración a lo largo del plano.'
        }
    ];

    let temaActual = 'todos';

    function toggleAssistant() {
        const drawer = document.getElementById('assistantDrawer');
        drawer.classList.toggle('open');
        if (drawer.classList.contains('open')) {
            renderFaqMenu();
        }
    }

    function seleccionarTema(tema, btnEl) {
        temaActual = tema;
        document.querySelectorAll('.topic-pill').forEach(b => b.classList.remove('active'));
        if (btnEl) btnEl.classList.add('active');
        renderFaqMenu();
    }

    function renderFaqMenu() {
        const body = document.getElementById('assistantBody');
        const inputEl = document.getElementById('assistantSearchInput');
        const query = (inputEl ? inputEl.value : '').trim().toLowerCase();

        const filtradas = faqData.filter(item => {
            const coincideTema = temaActual === 'todos' || item.tema === temaActual;
            if (!coincideTema) return false;
            if (!query) return true;
            const textoBuscable = `${item.pregunta} ${item.respuesta} ${item.keywords.join(' ')}`.toLowerCase();
            return textoBuscable.includes(query);
        });

        let html = `<p style="margin:0; font-size:12.5px; color:#cbd5e1;">${query ? `Resultados para "${query}":` : 'Selecciona una duda frecuente o busca una palabra clave:'}</p><div class="faq-list">`;

        if (filtradas.length === 0) {
            html += `<div class="answer-box">No encontré una coincidencia exacta para "<strong>${query}</strong>". Prueba con palabras como <em>rampa</em>, <em>tiro</em>, <em>historial</em>, <em>color</em>, <em>calibrar</em> o <em>excel</em>.</div>`;
        } else {
            filtradas.forEach(item => {
                html += `<button class="faq-btn" onclick="mostrarRespuesta('${item.id}')">${item.pregunta}</button>`;
            });
        }
        html += `</div>`;
        body.innerHTML = html;
    }

    function mostrarRespuesta(id) {
        const item = faqData.find(q => q.id === id);
        if (!item) return;
        const body = document.getElementById('assistantBody');
        body.innerHTML = `
            <button class="btn-back-faq" onclick="renderFaqMenu()">⬅ Volver a las preguntas</button>
            <div class="answer-box">
                <h4>${item.pregunta}</h4>
                <div>${item.respuesta}</div>
                <div class="tip-box">${item.tip}</div>
            </div>
        `;
    }

    function diagnosticarUltimoAnalisis() {
        const body = document.getElementById('assistantBody');
        if (!ultimoDiagnosticoContexto) {
            body.innerHTML = `
                <button class="btn-back-faq" onclick="renderFaqMenu()">⬅ Volver a las preguntas</button>
                <div class="answer-box">
                    <h4>Sin análisis recientes todavía</h4>
                    <div>Aún no has ejecutado un análisis de video ni una simulación en esta sesión. Puedes cargar un video o probar la pestaña <strong>🎮 Simulación</strong> y luego volver aquí para obtener un diagnóstico automático.</div>
                </div>
            `;
            return;
        }

        const ctxData = ultimoDiagnosticoContexto;
        let diagnosticoHtml = "";
        let tipHtml = "";

        if (ctxData.tipo === 'caida_video') {
            const difPct = Math.abs(((ctxData.gExp - 9.81) / 9.81) * 100);
            diagnosticoHtml = `Último análisis: <strong>Caída Libre (Video)</strong> con altura de <strong>${ctxData.altura.toFixed(2)} m</strong> en <strong>${ctxData.tiempo.toFixed(2)} s</strong>, v₀ = <strong>${ctxData.vIni.toFixed(2)} m/s</strong>, v_f = <strong>${ctxData.vFin.toFixed(2)} m/s</strong> y g experimental = <strong>${ctxData.gExp.toFixed(2)} m/s²</strong> (diferencia de <strong>${difPct.toFixed(1)}%</strong> frente a 9.81 m/s²).`;
            tipHtml = difPct > 25 && ctxData.dragK === 0
                ? `Sugerencia IA Nivel 1: La diferencia respecto a 9.81 m/s² es amplia. Revisa que los dos clics de calibración correspondan a la altura real en metros y que el color seleccionado coincida con el objeto.`
                : `Sugerencia IA Nivel 1: La medición es consistente con el tramo grabado. Puedes guardar o copiar tu reporte, o descargar el archivo Excel de Caída Libre.`;
        } else if (ctxData.tipo === 'mru_video') {
            diagnosticoHtml = `Último análisis: <strong>${ctxData.modelo}</strong> con distancia recorrida de <strong>${ctxData.distancia.toFixed(1)} cm</strong>, velocidad máxima de <strong>${ctxData.velMax.toFixed(1)} cm/s</strong> y aceleración media de <strong>${ctxData.accMed.toFixed(1)} cm/s²</strong>.`;
            tipHtml = `Sugerencia IA Nivel 1: Si ves picos bruscos en la aceleración, revisa que el recorte de tiempo no incluya el arranque manual o el frenado brusco al final del video.`;
        } else if (ctxData.tipo === 'simulacion') {
            diagnosticoHtml = `Último análisis: <strong>Simulación (${ctxData.escena})</strong> con <strong>${ctxData.objeto}</strong>, desplazamiento de <strong>${ctxData.distancia.toFixed(2)} m</strong> en <strong>${ctxData.tiempo.toFixed(2)} s</strong>, pasando de v₀ = <strong>${ctxData.vIni.toFixed(2)} m/s</strong> a v_f = <strong>${ctxData.vFin.toFixed(2)} m/s</strong>.`;
            tipHtml = `Sugerencia IA Nivel 1: Esta simulación ya quedó registrada en tu historial local. Prueba cambiar de escenario o de objeto para comparar resultados.`;
        }

        body.innerHTML = `
            <button class="btn-back-faq" onclick="renderFaqMenu()">⬅ Volver a las preguntas</button>
            <div class="answer-box">
                <h4>✨ Diagnóstico Automático del Último Resultado</h4>
                <div>${diagnosticoHtml}</div>
                <div class="tip-box">${tipHtml}</div>
            </div>
        `;
    }

    function cambiarTab(tabId, btnEl) {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

        document.getElementById(tabId).classList.add('active');
        if (btnEl) btnEl.classList.add('active');

        if (tabId === 'mruTab') {
            redibujarCanvasBase();
        } else if (tabId === 'caidaTab') {
            redibujarCaidaCanvasBase();
        } else if (tabId === 'simTab') {
            dibujarEscenaInicialSim();
        }
    }

    const simCanvas = document.getElementById('simCanvas');
    const simCtx = simCanvas.getContext('2d');
    const statusSimText = document.getElementById('statusSimText');
    const simPhysicsCard = document.getElementById('simPhysicsCard');
    const simReportCard = document.getElementById('simReportCard');
    const simResultsSection = document.getElementById('simResultsSection');
    const simTableBody = document.getElementById('simTableBody');
    const simDownloadBtn = document.getElementById('simDownloadBtn');

    let simAnimId = null;
    let simCorriendo = false;
    let simPausado = false;
    let simTiempoActual = 0;
    let simLastTimestamp = 0;
    let simDatosSerie = [];
    let simResumenExcel = [];
    let chartSimP, chartSimV, chartSimA;
    let simFaseTiro = "subida";

    const presetsObjetos = {
        tenis: { nombre: "Pelota de Tenis", color: "#a3e635", radio: 13, masa: 0.06, drag: 0.02, friccion: 0.05 },
        esfera: { nombre: "Esfera Metálica", color: "#94a3b8", radio: 12, masa: 0.50, drag: 0.005, friccion: 0.02 },
        balon: { nombre: "Balón Ligero", color: "#fb923c", radio: 16, masa: 0.25, drag: 0.08, friccion: 0.08 },
        pluma: { nombre: "Pluma / Alto Arrastre", color: "#e879f9", radio: 14, masa: 0.02, drag: 0.25, friccion: 0.15 },
        canica: { nombre: "Canica Pesada", color: "#38bdf8", radio: 10, masa: 1.20, drag: 0.002, friccion: 0.01 }
    };

    function aplicarPresetObjeto() {
        const key = document.getElementById('simObjeto').value;
        const preset = presetsObjetos[key];
        if (preset) {
            document.getElementById('simMasa').value = preset.masa;
            document.getElementById('simDrag').value = preset.drag;
            document.getElementById('simRampaFriccion').value = preset.friccion;
        }
        reiniciarSimulacion();
    }

    function actualizarControlesSim() {
        const escena = document.getElementById('simEscena').value;
        document.getElementById('simCaidaControls').style.display = escena === 'caida' ? 'block' : 'none';
        document.getElementById('simPistaControls').style.display = escena === 'mru_mrua' ? 'block' : 'none';
        document.getElementById('simRampaControls').style.display = escena === 'rampa' ? 'block' : 'none';
        document.getElementById('simTiroVerticalControls').style.display = escena === 'tiro_vertical' ? 'block' : 'none';
        reiniciarSimulacion();
    }

    function reiniciarSimulacion() {
        simCorriendo = false;
        simPausado = false;
        simTiempoActual = 0;
        simDatosSerie = [];
        simFaseTiro = "subida";
        if (simAnimId) cancelAnimationFrame(simAnimId);
        simPhysicsCard.style.display = "none";
        simReportCard.style.display = "none";
        simResultsSection.style.display = "none";
        simDownloadBtn.style.display = "none";
        statusSimText.innerText = "🎮 Escena reiniciada. Presiona 'Soltar / Iniciar' para comenzar.";
        statusSimText.style.background = "#0284c7";
        dibujarEscenaInicialSim();
    }

    function pausarSimulacion() {
        if (!simCorriendo) return;
        simPausado = !simPausado;
        if (!simPausado) {
            simLastTimestamp = performance.now();
            simAnimId = requestAnimationFrame(pasoSimulacion);
            statusSimText.innerText = "▶️ Simulación en curso...";
            statusSimText.style.background = "#f59e0b";
        } else {
            if (simAnimId) cancelAnimationFrame(simAnimId);
            statusSimText.innerText = "⏸️ Simulación en pausa.";
            statusSimText.style.background = "#64748b";
        }
    }

    function obtenerGeometriaRampa() {
        const anguloDeg = Math.min(60, Math.max(5, parseFloat(document.getElementById('simRampaAngulo').value) || 25));
        const rad = (anguloDeg * Math.PI) / 180;
        const xTop = 70;
        const yTop = 65;
        const rampaPxLen = 330;
        const xBot = xTop + Math.cos(rad) * rampaPxLen;
        const yBot = Math.min(315, yTop + Math.sin(rad) * rampaPxLen);
        return { anguloDeg, rad, xTop, yTop, xBot, yBot };
    }

    function dibujarCuadriculaFondo() {
        simCtx.clearRect(0, 0, simCanvas.width, simCanvas.height);
        simCtx.strokeStyle = "rgba(148, 163, 184, 0.12)";
        simCtx.lineWidth = 1;
        for (let x = 0; x <= simCanvas.width; x += 30) {
            simCtx.beginPath(); simCtx.moveTo(x, 0); simCtx.lineTo(x, simCanvas.height); simCtx.stroke();
        }
        for (let y = 0; y <= simCanvas.height; y += 30) {
            simCtx.beginPath(); simCtx.moveTo(0, y); simCtx.lineTo(simCanvas.width, y); simCtx.stroke();
        }
    }

    function dibujarEscenaInicialSim() {
        const escena = document.getElementById('simEscena').value;
        const objKey = document.getElementById('simObjeto').value;
        const preset = presetsObjetos[objKey] || presetsObjetos.tenis;

        dibujarCuadriculaFondo();

        if (escena === 'caida') {
            const alturaM = parseFloat(document.getElementById('simAltura').value) || 5;
            simCtx.fillStyle = "#334155";
            simCtx.fillRect(40, 40, 28, 270);
            simCtx.fillStyle = "#475569";
            simCtx.fillRect(40, 40, 120, 14);
            simCtx.fillStyle = "#1e293b";
            simCtx.fillRect(0, 310, simCanvas.width, 50);
            simCtx.strokeStyle = "#38bdf8";
            simCtx.lineWidth = 2;
            simCtx.beginPath(); simCtx.moveTo(0, 310); simCtx.lineTo(simCanvas.width, 310); simCtx.stroke();

            simCtx.fillStyle = "#94a3b8";
            simCtx.font = "12px Segoe UI";
            simCtx.fillText(`Muro: ${alturaM.toFixed(1)} m`, 76, 30);

            simCtx.beginPath();
            simCtx.arc(170, 54 + preset.radio, preset.radio, 0, Math.PI * 2);
            simCtx.fillStyle = preset.color;
            simCtx.fill();
            simCtx.strokeStyle = "#fff";
            simCtx.lineWidth = 1.5;
            simCtx.stroke();
        } else if (escena === 'mru_mrua') {
            const distM = parseFloat(document.getElementById('simDistancia').value) || 10;
            simCtx.fillStyle = "#1e293b";
            simCtx.fillRect(0, 220, simCanvas.width, 140);
            simCtx.strokeStyle = "#38bdf8";
            simCtx.lineWidth = 3;
            simCtx.beginPath(); simCtx.moveTo(30, 220); simCtx.lineTo(simCanvas.width - 30, 220); simCtx.stroke();

            simCtx.fillStyle = "#94a3b8";
            simCtx.font = "12px Segoe UI";
            simCtx.fillText(`Pista: ${distM.toFixed(1)} m`, 34, 40);

            simCtx.beginPath();
            simCtx.arc(46, 220 - preset.radio, preset.radio, 0, Math.PI * 2);
            simCtx.fillStyle = preset.color;
            simCtx.fill();
            simCtx.strokeStyle = "#fff";
            simCtx.lineWidth = 1.5;
            simCtx.stroke();
        } else if (escena === 'rampa') {
            const geom = obtenerGeometriaRampa();
            const longM = parseFloat(document.getElementById('simRampaLongitud').value) || 6;

            simCtx.fillStyle = "#1e293b";
            simCtx.fillRect(0, 320, simCanvas.width, 40);
            simCtx.fillStyle = "rgba(51, 65, 85, 0.7)";
            simCtx.beginPath();
            simCtx.moveTo(geom.xTop, geom.yTop);
            simCtx.lineTo(geom.xBot, geom.yBot);
            simCtx.lineTo(geom.xTop, geom.yBot);
            simCtx.closePath();
            simCtx.fill();

            simCtx.strokeStyle = "#38bdf8";
            simCtx.lineWidth = 4;
            simCtx.beginPath();
            simCtx.moveTo(geom.xTop, geom.yTop);
            simCtx.lineTo(geom.xBot, geom.yBot);
            simCtx.stroke();

            simCtx.fillStyle = "#94a3b8";
            simCtx.font = "12px Segoe UI";
            simCtx.fillText(`Rampa: ${longM.toFixed(1)} m • θ = ${geom.anguloDeg}°`, 24, 30);

            const nx = Math.sin(geom.rad);
            const ny = -Math.cos(geom.rad);
            const cx = geom.xTop + nx * preset.radio;
            const cy = geom.yTop + ny * preset.radio;

            simCtx.beginPath();
            simCtx.arc(cx, cy, preset.radio, 0, Math.PI * 2);
            simCtx.fillStyle = preset.color;
            simCtx.fill();
            simCtx.strokeStyle = "#fff";
            simCtx.lineWidth = 1.5;
            simCtx.stroke();
        } else if (escena === 'tiro_vertical') {
            const v0 = parseFloat(document.getElementById('simTiroVelIni').value) || 8;
            const g = Math.max(0.5, parseFloat(document.getElementById('simTiroGravedad').value) || 9.81);
            const hMaxTeorica = (v0 * v0) / (2 * g);

            simCtx.fillStyle = "#1e293b";
            simCtx.fillRect(0, 315, simCanvas.width, 45);
            simCtx.strokeStyle = "#38bdf8";
            simCtx.lineWidth = 3;
            simCtx.beginPath(); simCtx.moveTo(20, 315); simCtx.lineTo(simCanvas.width - 20, 315); simCtx.stroke();

            simCtx.setLineDash([5, 5]);
            simCtx.strokeStyle = "rgba(250, 204, 21, 0.45)";
            simCtx.lineWidth = 1.5;
            simCtx.beginPath(); simCtx.moveTo(70, 55); simCtx.lineTo(simCanvas.width - 40, 55); simCtx.stroke();
            simCtx.setLineDash([]);

            simCtx.fillStyle = "#facc15";
            simCtx.font = "12px Segoe UI";
            simCtx.fillText(`h_máx teórica: ${hMaxTeorica.toFixed(2)} m`, 76, 46);

            simCtx.beginPath();
            simCtx.arc(240, 315 - preset.radio, preset.radio, 0, Math.PI * 2);
            simCtx.fillStyle = preset.color;
            simCtx.fill();
            simCtx.strokeStyle = "#fff";
            simCtx.lineWidth = 1.5;
            simCtx.stroke();
        }
    }

    function iniciarSimulacion() {
        if (simCorriendo && !simPausado) return;
        if (simPausado) {
            pausarSimulacion();
            return;
        }

        simCorriendo = true;
        simPausado = false;
        simTiempoActual = 0;
        simDatosSerie = [];
        simFaseTiro = "subida";
        simPhysicsCard.style.display = "none";
        simReportCard.style.display = "none";
        simResultsSection.style.display = "none";
        simDownloadBtn.style.display = "none";

        statusSimText.innerText = "⏳ Simulación en ejecución...";
        statusSimText.style.background = "#f59e0b";

        const escena = document.getElementById('simEscena').value;
        const preset = presetsObjetos[document.getElementById('simObjeto').value] || presetsObjetos.tenis;

        if (escena === 'caida') {
            const g = parseFloat(document.getElementById('simGravedad').value) || 9.81;
            simDatosSerie.push({ t: 0, pos: 0, v: 0, a: g, drawX: 170, drawY: 54 + preset.radio });
        } else if (escena === 'mru_mrua') {
            const v0 = parseFloat(document.getElementById('simVelInicial').value) || 0;
            const acc = parseFloat(document.getElementById('simAceleracion').value) || 0;
            simDatosSerie.push({ t: 0, pos: 0, v: v0, a: acc, drawX: 46, drawY: 220 - preset.radio });
        } else if (escena === 'rampa') {
            const geom = obtenerGeometriaRampa();
            const g = parseFloat(document.getElementById('simRampaGravedad').value) || 9.81;
            const mu = parseFloat(document.getElementById('simRampaFriccion').value) || 0;
            const acc0 = Math.max(0, g * Math.sin(geom.rad) - mu * g * Math.cos(geom.rad));
            const nx = Math.sin(geom.rad);
            const ny = -Math.cos(geom.rad);
            simDatosSerie.push({ t: 0, pos: 0, v: 0, a: acc0, drawX: geom.xTop + nx * preset.radio, drawY: geom.yTop + ny * preset.radio });
        } else if (escena === 'tiro_vertical') {
            const v0 = parseFloat(document.getElementById('simTiroVelIni').value) || 8;
            const g = parseFloat(document.getElementById('simTiroGravedad').value) || 9.81;
            simDatosSerie.push({ t: 0, pos: 0, v: v0, a: -g, drawX: 240, drawY: 315 - preset.radio });
        }

        simLastTimestamp = performance.now();
        simAnimId = requestAnimationFrame(pasoSimulacion);
    }

    function pasoSimulacion(timestamp) {
        if (!simCorriendo || simPausado) return;

        const dtReal = Math.min(0.05, (timestamp - simLastTimestamp) / 1000);
        simLastTimestamp = timestamp;
        simTiempoActual += dtReal;

        const escena = document.getElementById('simEscena').value;
        const objKey = document.getElementById('simObjeto').value;
        const preset = presetsObjetos[objKey] || presetsObjetos.tenis;

        let terminado = false;

        if (escena === 'caida') {
            const alturaTotal = Math.max(0.5, parseFloat(document.getElementById('simAltura').value) || 5);
            const g = Math.max(0.1, parseFloat(document.getElementById('simGravedad').value) || 9.81);
            const m = Math.max(0.01, parseFloat(document.getElementById('simMasa').value) || 0.1);
            const k = Math.max(0, parseFloat(document.getElementById('simDrag').value) || 0);

            const prev = simDatosSerie[simDatosSerie.length - 1];
            const dtStep = Math.max(0.005, simTiempoActual - prev.t);
            const accInst = g - (k * prev.v) / m;
            let velInst = Math.max(0, prev.v + accInst * dtStep);
            let hDesc = prev.pos + velInst * dtStep;

            if (hDesc >= alturaTotal) {
                hDesc = alturaTotal;
                terminado = true;
            }

            const yTop = 54 + preset.radio;
            const yBot = 310 - preset.radio;
            const drawY = yTop + (hDesc / alturaTotal) * (yBot - yTop);
            const drawX = 170 + Math.sin(simTiempoActual * 6) * (k * 12);

            simDatosSerie.push({ t: simTiempoActual, pos: hDesc, v: velInst, a: accInst, drawX, drawY });
        } else if (escena === 'mru_mrua') {
            const distTotal = Math.max(1, parseFloat(document.getElementById('simDistancia').value) || 10);
            const v0 = parseFloat(document.getElementById('simVelInicial').value) || 0;
            const acc = parseFloat(document.getElementById('simAceleracion').value) || 0;

            let posX = v0 * simTiempoActual + 0.5 * acc * simTiempoActual * simTiempoActual;
            let velInst = v0 + acc * simTiempoActual;

            if (posX >= distTotal) {
                posX = distTotal;
                terminado = true;
            } else if (posX <= 0 && simTiempoActual > 0.2) {
                posX = 0;
                terminado = true;
            }

            const xStart = 46;
            const xEnd = simCanvas.width - 46;
            const drawX = xStart + (Math.max(0, posX) / distTotal) * (xEnd - xStart);
            const drawY = 220 - preset.radio;

            simDatosSerie.push({ t: simTiempoActual, pos: Math.max(0, posX), v: velInst, a: acc, drawX, drawY });
        } else if (escena === 'rampa') {
            const geom = obtenerGeometriaRampa();
            const longTotal = Math.max(1, parseFloat(document.getElementById('simRampaLongitud').value) || 6);
            const g = Math.max(0.5, parseFloat(document.getElementById('simRampaGravedad').value) || 9.81);
            const mu = Math.max(0, parseFloat(document.getElementById('simRampaFriccion').value) || 0);

            const accRampa = Math.max(0.05, g * Math.sin(geom.rad) - mu * g * Math.cos(geom.rad));
            let sRecorrido = 0.5 * accRampa * simTiempoActual * simTiempoActual;
            let velInst = accRampa * simTiempoActual;

            if (sRecorrido >= longTotal) {
                sRecorrido = longTotal;
                terminado = true;
            }

            const frac = sRecorrido / longTotal;
            const nx = Math.sin(geom.rad);
            const ny = -Math.cos(geom.rad);
            const drawX = geom.xTop + frac * (geom.xBot - geom.xTop) + nx * preset.radio;
            const drawY = geom.yTop + frac * (geom.yBot - geom.yTop) + ny * preset.radio;

            simDatosSerie.push({ t: simTiempoActual, pos: sRecorrido, v: velInst, a: accRampa, drawX, drawY });
        } else if (escena === 'tiro_vertical') {
            const v0 = Math.max(1, parseFloat(document.getElementById('simTiroVelIni').value) || 8);
            const g = Math.max(0.5, parseFloat(document.getElementById('simTiroGravedad').value) || 9.81);
            const hMax = (v0 * v0) / (2 * g);
            const tVuelo = (2 * v0) / g;

            if (simTiempoActual >= tVuelo) {
                simTiempoActual = tVuelo;
                terminado = true;
            }

            let yAlt = v0 * simTiempoActual - 0.5 * g * simTiempoActual * simTiempoActual;
            let velInst = v0 - g * simTiempoActual;
            if (yAlt < 0) yAlt = 0;

            if (velInst < 0 && simFaseTiro === "subida") {
                simFaseTiro = "bajada";
                statusSimText.innerText = "⬇️ Alcanzó altura máxima — regresando por gravedad...";
            }

            const yBase = 315 - preset.radio;
            const yMaxPx = 55 + preset.radio;
            const normH = hMax > 0 ? Math.min(1, yAlt / hMax) : 0;
            const drawY = yBase - normH * (yBase - yMaxPx);
            const drawX = 240;

            simDatosSerie.push({ t: simTiempoActual, pos: yAlt, v: velInst, a: -g, drawX, drawY });
        }

        renderizarCuadroSimulacion(escena, preset);

        if (terminado || simTiempoActual >= 18) {
            simCorriendo = false;
            statusSimText.innerText = "✅ ¡Simulación completada! Guardada en tu historial local.";
            statusSimText.style.background = "#10b981";
            finalizarDatosSimulacion(escena, preset);
            return;
        }

        simAnimId = requestAnimationFrame(pasoSimulacion);
    }

    function renderizarCuadroSimulacion(escena, preset) {
        dibujarEscenaInicialSim();

        if (simDatosSerie.length > 1) {
            simCtx.beginPath();
            simCtx.moveTo(simDatosSerie[0].drawX, simDatosSerie[0].drawY);
            for (let i = 1; i < simDatosSerie.length; i++) {
                simCtx.lineTo(simDatosSerie[i].drawX, simDatosSerie[i].drawY);
            }
            simCtx.strokeStyle = "#38bdf8";
            simCtx.lineWidth = 2.5;
            simCtx.stroke();
        }

        const act = simDatosSerie[simDatosSerie.length - 1];
        simCtx.beginPath();
        simCtx.arc(act.drawX, act.drawY, preset.radio, 0, Math.PI * 2);
        simCtx.fillStyle = preset.color;
        simCtx.fill();
        simCtx.strokeStyle = "#facc15";
        simCtx.lineWidth = 2;
        simCtx.stroke();

        simCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
        simCtx.fillRect(simCanvas.width - 170, 12, 158, 52);
        simCtx.fillStyle = "#38bdf8";
        simCtx.font = "bold 12px monospace";
        simCtx.fillText(`t: ${act.t.toFixed(2)} s`, simCanvas.width - 160, 31);
        simCtx.fillStyle = "#22c55e";
        simCtx.fillText(`v: ${act.v.toFixed(2)} m/s`, simCanvas.width - 160, 51);
    }

    function finalizarDatosSimulacion(escena, preset) {
        if (simDatosSerie.length < 2) return;

        const primero = simDatosSerie[0];
        const ultimo = simDatosSerie[simDatosSerie.length - 1];
        const tiempoTotal = Math.max(0.01, ultimo.t);
        const vIni = primero.v;
        const vFin = ultimo.v;

        let desplazamiento = ultimo.pos;
        let accMedia = (vFin - vIni) / tiempoTotal;
        let explicacion = "";
        let comparacion = "";
        let tituloReporte = "";
        let etiquetaEscena = "";

        if (escena === 'caida') {
            etiquetaEscena = "Caída Libre desde Muro";
            const masa = parseFloat(document.getElementById('simMasa').value) || 0.1;
            const drag = parseFloat(document.getElementById('simDrag').value) || 0;
            const g = parseFloat(document.getElementById('simGravedad').value) || 9.81;
            explicacion = `Simulación de <strong>${etiquetaEscena}</strong> con <strong>${preset.nombre}</strong> (${masa} kg, k = ${drag}) desde ${desplazamiento.toFixed(2)} m con g = ${g.toFixed(2)} m/s².`;
            comparacion = `<strong>Comparativa de Velocidades:</strong> Inició en <strong>v₀ = ${vIni.toFixed(2)} m/s</strong> y llegó al suelo con <strong>v_f = ${vFin.toFixed(2)} m/s</strong> (cambio de <strong>${(vFin - vIni) >= 0 ? '+' : ''}${(vFin - vIni).toFixed(2)} m/s</strong>).`;
            tituloReporte = `Simulación: Caída Libre (${preset.nombre})`;
        } else if (escena === 'mru_mrua') {
            const modeloSim = Math.abs(accMedia) < 0.05 ? "MRU (Velocidad Constante)" : "MRUA (Aceleración Constante)";
            etiquetaEscena = `Pista Horizontal • ${modeloSim}`;
            explicacion = `Simulación en <strong>Pista Horizontal</strong> con <strong>${preset.nombre}</strong> clasificada como <strong>${modeloSim}</strong>.`;
            comparacion = `<strong>Comparativa de Velocidades:</strong> Inició en <strong>v₀ = ${vIni.toFixed(2)} m/s</strong> y terminó en <strong>v_f = ${vFin.toFixed(2)} m/s</strong> (variación de <strong>${(vFin - vIni) >= 0 ? '+' : ''}${(vFin - vIni).toFixed(2)} m/s</strong> en ${tiempoTotal.toFixed(2)} s).`;
            tituloReporte = `Simulación: ${modeloSim}`;
        } else if (escena === 'rampa') {
            const geom = obtenerGeometriaRampa();
            const mu = parseFloat(document.getElementById('simRampaFriccion').value) || 0;
            etiquetaEscena = `Plano Inclinado (θ = ${geom.anguloDeg}°)`;
            accMedia = ultimo.a;
            explicacion = `Simulación en <strong>${etiquetaEscena}</strong> con <strong>${preset.nombre}</strong> y coeficiente de fricción μ = ${mu.toFixed(2)}. La aceleración efectiva a lo largo de la rampa fue de <strong>${accMedia.toFixed(2)} m/s²</strong>.`;
            comparacion = `<strong>Comparativa de Velocidades:</strong> Partió desde <strong>v₀ = ${vIni.toFixed(2)} m/s</strong> y alcanzó <strong>v_f = ${vFin.toFixed(2)} m/s</strong> al final de la rampa de ${desplazamiento.toFixed(2)} m.`;
            tituloReporte = `Simulación: Rampa ${geom.anguloDeg}° (${preset.nombre})`;
        } else if (escena === 'tiro_vertical') {
            const maxAlt = Math.max(...simDatosSerie.map(d => d.pos));
            desplazamiento = maxAlt;
            etiquetaEscena = "Tiro Vertical (Subida y Bajada)";
            explicacion = `Simulación de <strong>${etiquetaEscena}</strong> con <strong>${preset.nombre}</strong>. Alcanzó una altura máxima de <strong>${maxAlt.toFixed(2)} m</strong> en ${tiempoTotal.toFixed(2)} s de vuelo total.`;
            comparacion = `<strong>Comparativa de Velocidades:</strong> Salió hacia arriba con <strong>v₀ = +${vIni.toFixed(2)} m/s</strong>, frenó hasta 0 m/s en el punto más alto y regresó al suelo con <strong>v_f = ${vFin.toFixed(2)} m/s</strong>.`;
            tituloReporte = `Simulación: Tiro Vertical (${preset.nombre})`;
        }

        document.getElementById('sDist').innerText = `${desplazamiento.toFixed(2)} m`;
        document.getElementById('sTiempo').innerText = `${tiempoTotal.toFixed(2)} s`;
        document.getElementById('sVelIni').innerText = `${vIni.toFixed(2)} m/s`;
        document.getElementById('sVelFin').innerText = `${vFin.toFixed(2)} m/s`;
        document.getElementById('sAcc').innerText = `${accMedia.toFixed(2)} m/s²`;

        document.getElementById('simExplicacion').innerHTML = explicacion;
        document.getElementById('simComparacion').innerHTML = comparacion;
        simPhysicsCard.style.display = "block";

        ultimoDiagnosticoContexto = {
            tipo: 'simulacion',
            escena: etiquetaEscena,
            objeto: preset.nombre,
            distancia: desplazamiento,
            tiempo: tiempoTotal,
            vIni,
            vFin
        };

        simTableBody.innerHTML = "";
        simResumenExcel = [
            { "Parámetro": "Escenario", "Valor": etiquetaEscena },
            { "Parámetro": "Objeto Predeterminado", "Valor": preset.nombre },
            { "Parámetro": "Desplazamiento / Altura Máx (m)", "Valor": parseFloat(desplazamiento.toFixed(3)) },
            { "Parámetro": "Tiempo Total (s)", "Valor": parseFloat(tiempoTotal.toFixed(3)) },
            { "Parámetro": "Velocidad Inicial v0 (m/s)", "Valor": parseFloat(vIni.toFixed(3)) },
            { "Parámetro": "Velocidad Final vf (m/s)", "Valor": parseFloat(vFin.toFixed(3)) },
            { "Parámetro": "Aceleración Media (m/s²)", "Valor": parseFloat(accMedia.toFixed(3)) }
        ];

        simDatosSerie.forEach(d => {
            simTableBody.innerHTML += `<tr>
                <td>${d.t.toFixed(3)}</td>
                <td>${d.pos.toFixed(3)}</td>
                <td style="color:#22c55e; font-weight:bold;">${d.v.toFixed(3)}</td>
                <td style="color:#a855f7; font-weight:bold;">${d.a.toFixed(3)}</td>
            </tr>`;
        });

        simResultsSection.style.display = "block";
        simDownloadBtn.style.display = "block";

        if (chartSimP) chartSimP.destroy();
        if (chartSimV) chartSimV.destroy();
        if (chartSimA) chartSimA.destroy();

        const labelsSim = simDatosSerie.map(d => d.t.toFixed(2));
        chartSimP = new Chart(document.getElementById('chartSimPosicion'), {
            type: 'line',
            data: {
                labels: labelsSim,
                datasets: [{
                    label: escena === 'caida' ? 'Altura Descendida (m)' : (escena === 'tiro_vertical' ? 'Altura Vertical (m)' : 'Desplazamiento (m)'),
                    data: simDatosSerie.map(d => d.pos),
                    borderColor: '#38bdf8',
                    backgroundColor: 'rgba(56, 189, 248, 0.15)',
                    tension: 0.25,
                    fill: true
                }]
            }
        });

        chartSimV = new Chart(document.getElementById('chartSimVelocidad'), {
            type: 'line',
            data: {
                labels: labelsSim,
                datasets: [{
                    label: 'Velocidad (m/s)',
                    data: simDatosSerie.map(d => d.v),
                    borderColor: '#22c55e',
                    backgroundColor: 'rgba(34, 197, 94, 0.15)',
                    tension: 0.25,
                    fill: true
                }]
            }
        });

        chartSimA = new Chart(document.getElementById('chartSimAceleracion'), {
            type: 'line',
            data: {
                labels: labelsSim,
                datasets: [{
                    label: 'Aceleración (m/s²)',
                    data: simDatosSerie.map(d => d.a),
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168, 85, 247, 0.15)',
                    tension: 0.2,
                    fill: true
                }]
            }
        });

        const fechaReporte = obtenerFechaHoraActual();
        document.getElementById('repSimTitulo').innerText = `Reporte de ${tituloReporte}`;
        document.getElementById('repSimFecha').innerText = `HOLOBODY • ${fechaReporte} • ${etiquetaEscena}`;
        document.getElementById('repSimGrid').innerHTML = `
            <div class="report-item"><div class="r-label">Escenario</div><div class="r-val" style="font-size:14px;">${etiquetaEscena}</div></div>
            <div class="report-item"><div class="r-label">Objeto</div><div class="r-val">${preset.nombre}</div></div>
            <div class="report-item"><div class="r-label">Desplazamiento / Alt.</div><div class="r-val">${desplazamiento.toFixed(2)} m</div></div>
            <div class="report-item"><div class="r-label">Tiempo Total</div><div class="r-val">${tiempoTotal.toFixed(2)} s</div></div>
            <div class="report-item"><div class="r-label">Velocidad Inicial (v₀)</div><div class="r-val">${vIni.toFixed(2)} m/s</div></div>
            <div class="report-item"><div class="r-label">Velocidad Final (v_f)</div><div class="r-val">${vFin.toFixed(2)} m/s</div></div>
        `;
        const conclusionSim = `En ${etiquetaEscena} con ${preset.nombre}, el recorrido fue de ${desplazamiento.toFixed(2)} m en ${tiempoTotal.toFixed(2)} s, pasando de v₀ = ${vIni.toFixed(2)} m/s a v_f = ${vFin.toFixed(2)} m/s.`;
        document.getElementById('repSimConclusion').innerText = conclusionSim;
        simReportCard.style.display = "block";

        reporteTextoSim =
`REPORTE DE SIMULACIÓN - HOLOBODY
${tituloReporte}
Escenario: ${etiquetaEscena}
Fecha: ${fechaReporte}
----------------------------------------
• Objeto: ${preset.nombre}
• Desplazamiento / Altura: ${desplazamiento.toFixed(2)} m
• Tiempo total: ${tiempoTotal.toFixed(2)} s
• Velocidad inicial (v0): ${vIni.toFixed(2)} m/s
• Velocidad final (vf): ${vFin.toFixed(2)} m/s
• Aceleración media: ${accMedia.toFixed(2)} m/s²
----------------------------------------
Conclusión: ${conclusionSim}`;

        const entradaSim = {
            modulo: "Simulación Interactiva",
            titulo: `${tituloReporte} (${etiquetaEscena})`,
            resumen: conclusionSim,
            chips: [
                `d: ${desplazamiento.toFixed(2)} m`,
                `t: ${tiempoTotal.toFixed(2)} s`,
                `v₀: ${vIni.toFixed(2)} m/s`,
                `v_f: ${vFin.toFixed(2)} m/s`
            ],
            textoReporte: reporteTextoSim
        };
        borradoresHistorial.sim = entradaSim;
        registrarEnHistorial(entradaSim, true);
    }

    function exportarSimulacionExcel() {
        if (simDatosSerie.length === 0) return;
        const rows = simDatosSerie.map(d => ({
            "Tiempo (s)": parseFloat(d.t.toFixed(3)),
            "Posición / Altura (m)": parseFloat(d.pos.toFixed(3)),
            "Velocidad (m/s)": parseFloat(d.v.toFixed(3)),
            "Aceleración (m/s²)": parseFloat(d.a.toFixed(3))
        }));
        const workbook = XLSX.utils.book_new();
        const wsResumen = XLSX.utils.json_to_sheet(simResumenExcel);
        const wsDatos = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(workbook, wsResumen, "Resumen_Simulacion");
        XLSX.utils.book_append_sheet(workbook, wsDatos, "Datos_Simulados");
        XLSX.writeFile(workbook, "Simulacion_HOLOBODY.xlsx");
    }

    dibujarEscenaInicialSim();

    const caidaVideoInput = document.getElementById('caidaVideoInput');
    const caidaVideoPlayer = document.getElementById('caidaVideoPlayer');
    const caidaProcessedVideoPlayer = document.getElementById('caidaProcessedVideoPlayer');
    const caidaCanvasOutput = document.getElementById('caidaCanvasOutput');
    const caidaCtx = caidaCanvasOutput.getContext('2d');
    const caidaProcessBtn = document.getElementById('caidaProcessBtn');
    const caidaDownloadBtn = document.getElementById('caidaDownloadBtn');
    const statusCaidaText = document.getElementById('statusCaidaText');
    const caidaCard = document.getElementById('caidaCard');
    const caidaReportCard = document.getElementById('caidaReportCard');
    const caidaResultsSection = document.getElementById('caidaResultsSection');
    const caidaTableBody = document.getElementById('caidaTableBody');

    let caidaClickPuntos = [];
    let datosGlobalesExcelCaida = [];
    let resumenExcelCaida = [];
    let chartCaidaV, chartCaidaA, chartCaidaH;

    caidaVideoInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        caidaVideoPlayer.src = URL.createObjectURL(file);
        caidaVideoPlayer.load();

        caidaVideoPlayer.onloadeddata = function() {
            caidaCanvasOutput.width = 480;
            caidaCanvasOutput.height = (caidaVideoPlayer.videoHeight / caidaVideoPlayer.videoWidth) * 480;
            document.getElementById('caidaEndTime').value = caidaVideoPlayer.duration.toFixed(1);
            statusCaidaText.innerText = "📐 Haz clic en dos puntos del video para marcar una distancia de referencia conocida en metros.";
            statusCaidaText.style.background = "#0284c7";

            caidaCanvasOutput.style.display = "block";
            caidaProcessedVideoPlayer.style.display = "none";
            caidaCard.style.display = "none";
            caidaReportCard.style.display = "none";
            caidaResultsSection.style.display = "none";
            caidaDownloadBtn.style.display = "none";
            caidaClickPuntos = [];
            caidaVideoPlayer.currentTime = parseFloat(document.getElementById('caidaStartTime').value);
        };
    });

    caidaVideoPlayer.addEventListener('seeked', () => { redibujarCaidaCanvasBase(); });

    function redibujarCaidaCanvasBase() {
        if (caidaVideoPlayer.src === "") return;
        caidaCtx.drawImage(caidaVideoPlayer, 0, 0, caidaCanvasOutput.width, caidaCanvasOutput.height);
        caidaClickPuntos.forEach(p => {
            caidaCtx.beginPath(); caidaCtx.arc(p.x, p.y, 5, 0, 2 * Math.PI); caidaCtx.fillStyle = "#ef4444"; caidaCtx.fill();
        });
        if (caidaClickPuntos.length === 2) {
            caidaCtx.beginPath(); caidaCtx.moveTo(caidaClickPuntos[0].x, caidaClickPuntos[0].y); caidaCtx.lineTo(caidaClickPuntos[1].x, caidaClickPuntos[1].y);
            caidaCtx.strokeStyle = "#ef4444"; caidaCtx.lineWidth = 2; caidaCtx.stroke();
        }
    }

    caidaCanvasOutput.addEventListener('click', (e) => {
        if (caidaVideoPlayer.src === "") return;
        const rect = caidaCanvasOutput.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (caidaClickPuntos.length >= 2) caidaClickPuntos = [];
        caidaClickPuntos.push({ x, y });
        redibujarCaidaCanvasBase();

        if (caidaClickPuntos.length === 2) {
            let dx = caidaClickPuntos[1].x - caidaClickPuntos[0].x;
            let dy = caidaClickPuntos[1].y - caidaClickPuntos[0].y;
            let distPx = Math.sqrt(dx * dx + dy * dy);
            document.getElementById('caidaPixelScale').value = Math.round(distPx);
            statusCaidaText.innerText = `Calibración Caída Libre: ${Math.round(distPx)} px equivalen a los metros fijados.`;
            statusCaidaText.style.background = "#10b981";
        }
    });

    caidaProcessBtn.addEventListener('click', async () => {
        const start = parseFloat(document.getElementById('caidaStartTime').value);
        const end = parseFloat(document.getElementById('caidaEndTime').value);
        const pxRef = parseFloat(document.getElementById('caidaPixelScale').value);
        const mRef = parseFloat(document.getElementById('caidaMetersScale').value);
        const m_por_pixel = mRef / pxRef;
        const filterType = document.getElementById('caidaFilter').value;
        const masa = parseFloat(document.getElementById('caidaMasa').value);
        const dragK = parseFloat(document.getElementById('caidaAirDrag').value);

        statusCaidaText.innerText = "⏳ Extrayendo datos de caída vertical en vivo...";
        statusCaidaText.style.background = "#f59e0b";
        caidaCard.style.display = "none";
        caidaReportCard.style.display = "none";
        caidaResultsSection.style.display = "none";
        caidaDownloadBtn.style.display = "none";

        caidaVideoPlayer.currentTime = start;
        let posicionesY = [];
        let fps = 30;
        let interval = 1000 / fps;

        caidaVideoPlayer.play();

        let trackCaida = setInterval(() => {
            if (caidaVideoPlayer.currentTime >= end || caidaVideoPlayer.paused || caidaVideoPlayer.ended) {
                clearInterval(trackCaida);
                caidaVideoPlayer.pause();

                statusCaidaText.innerText = "🍎 ¡Análisis de Caída Libre Completado!";
                statusCaidaText.style.background = "#10b981";

                procesarCaidaLibreFisica(posicionesY, m_por_pixel, masa, dragK);
                return;
            }

            caidaCtx.drawImage(caidaVideoPlayer, 0, 0, caidaCanvasOutput.width, caidaCanvasOutput.height);
            let src = cv.imread(caidaCanvasOutput);
            let mask = generarMascaraPorColor(src, filterType);

            let contours = new cv.MatVector();
            let hierarchy = new cv.Mat();
            cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

            let mejorContorno = null;
            let maxArea = 0;

            for (let i = 0; i < contours.size(); ++i) {
                let cnt = contours.get(i);
                let area = cv.contourArea(cnt);
                if (area > 12 && area < 9000) {
                    let circle = cv.minEnclosingCircle(cnt);
                    if (posicionesY.length > 0 && circle.center.y < posicionesY[posicionesY.length - 1].y - 25) {
                        continue;
                    }
                    if (area > maxArea) {
                        maxArea = area;
                        mejorContorno = cnt;
                    }
                }
            }

            if (mejorContorno) {
                let circle = cv.minEnclosingCircle(mejorContorno);
                posicionesY.push({ t: caidaVideoPlayer.currentTime, y: circle.center.y, x: circle.center.x });
            }

            if (posicionesY.length > 1) {
                caidaCtx.beginPath();
                caidaCtx.moveTo(posicionesY[0].x, posicionesY[0].y);
                for (let j = 1; j < posicionesY.length; j++) {
                    caidaCtx.lineTo(posicionesY[j].x, posicionesY[j].y);
                }
                caidaCtx.strokeStyle = "#38bdf8";
                caidaCtx.lineWidth = 3;
                caidaCtx.stroke();
            }

            if (posicionesY.length > 0) {
                let act = posicionesY[posicionesY.length - 1];
                caidaCtx.beginPath();
                caidaCtx.arc(act.x, act.y, 8, 0, 2 * Math.PI);
                caidaCtx.strokeStyle = "#ef4444";
                caidaCtx.lineWidth = 4;
                caidaCtx.stroke();
            }

            src.delete(); mask.delete(); contours.delete(); hierarchy.delete();
        }, interval);
    });

    function procesarCaidaLibreFisica(pos, escala_m, masa, k) {
        if (pos.length < 3) {
            alert("Rastreo insuficiente en el video de caída. Ajusta el recorte de tiempo o el color seleccionado.");
            return;
        }

        let tiempos = [];
        let posY_m = [];
        let alturaDescendida = [];
        let velocidades = [0];
        let aceleraciones = [0, 0];

        const t0 = pos[0].t;
        const y0 = pos[0].y * escala_m;

        pos.forEach(p => {
            const tRel = p.t - t0;
            const yAct = p.y * escala_m;
            tiempos.push(tRel);
            posY_m.push(yAct);
            alturaDescendida.push(Math.max(0, yAct - y0));
        });

        for (let i = 1; i < pos.length; i++) {
            let dt = tiempos[i] - tiempos[i - 1];
            if (dt <= 0) dt = 0.033;
            let vy = Math.abs(posY_m[i] - posY_m[i - 1]) / dt;
            velocidades.push(vy);
        }

        velocidades[0] = velocidades[1] || 0;

        for (let i = 2; i < velocidades.length; i++) {
            let dt = tiempos[i] - tiempos[i - 1];
            if (dt <= 0) dt = 0.033;
            let ay = (velocidades[i] - velocidades[i - 1]) / dt;
            aceleraciones.push(ay);
        }
        aceleraciones[0] = aceleraciones[2] || 0;
        aceleraciones[1] = aceleraciones[2] || 0;

        let total_t = tiempos[tiempos.length - 1];
        if (total_t <= 0) total_t = 0.033;

        let delta_h = alturaDescendida[alturaDescendida.length - 1];
        let v_inicial = velocidades[0];
        let v_final = velocidades[velocidades.length - 1];

        let g_exp = (2 * Math.max(0, delta_h - v_inicial * total_t)) / (total_t * total_t);
        if (g_exp <= 0.1) {
            g_exp = (2 * delta_h) / (total_t * total_t);
        }

        const deltaV = v_final - v_inicial;
        const factorAumento = v_inicial > 0.05
            ? `${((deltaV / v_inicial) * 100).toFixed(1)}% más rápida que al inicio`
            : `partió prácticamente desde el reposo (v₀ ≈ 0 m/s)`;

        let comparacionTexto = `<strong>Comparativa de Velocidades:</strong> El objeto inició el tramo analizado con una velocidad inicial <strong>v₀ = ${v_inicial.toFixed(2)} m/s</strong> y alcanzó una velocidad final <strong>v_f = ${v_final.toFixed(2)} m/s</strong> `;
        if (deltaV >= 0) {
            comparacionTexto += `(un incremento neto de <strong>+${deltaV.toFixed(2)} m/s</strong>, ${factorAumento}), confirmando que la aceleración gravitacional incrementa continuamente su rapidez durante la caída.`;
        } else {
            comparacionTexto += `(variación de <strong>${deltaV.toFixed(2)} m/s</strong>; verifica el recorte de tiempo si el objeto ya había rebotado o frenado al final del clip).`;
        }

        let explicacion = `El objeto recorrió una altura vertical de <strong>${delta_h.toFixed(2)} m</strong> en <strong>${total_t.toFixed(2)} s</strong>. ` +
            `El cálculo por visión artificial determinó una aceleración gravitacional experimental de <strong>g = ${g_exp.toFixed(2)} m/s²</strong>. `;

        if (k > 0) {
            explicacion += `Se configuró una resistencia del aire k = ${k} para un objeto de masa ${masa} kg, considerando la oposición aerodinámica durante el descenso.`;
        } else {
            explicacion += `Comparado con la constante teórica terrestre (9.81 m/s²), la diferencia relativa es del <strong>${Math.abs(((g_exp - 9.81) / 9.81) * 100).toFixed(1)}%</strong>.`;
        }

        document.getElementById('cDist').innerText = `${delta_h.toFixed(2)} m`;
        document.getElementById('cTiempo').innerText = `${total_t.toFixed(2)} s`;
        document.getElementById('cVelInicial').innerText = `${v_inicial.toFixed(2)} m/s`;
        document.getElementById('cVelocidad').innerText = `${v_final.toFixed(2)} m/s`;
        document.getElementById('cGravedad').innerText = `${g_exp.toFixed(2)} m/s²`;
        document.getElementById('caidaExplicacion').innerHTML = explicacion;
        document.getElementById('caidaComparacionVel').innerHTML = comparacionTexto;

        caidaCard.style.display = "block";

        ultimoDiagnosticoContexto = {
            tipo: 'caida_video',
            altura: delta_h,
            tiempo: total_t,
            vIni: v_inicial,
            vFin: v_final,
            gExp: g_exp,
            dragK: k
        };

        caidaTableBody.innerHTML = "";
        datosGlobalesExcelCaida = [];

        for (let i = 0; i < pos.length; i++) {
            const t_val = tiempos[i].toFixed(3);
            const h_val = alturaDescendida[i].toFixed(3);
            const y_val = posY_m[i].toFixed(3);
            const v_val = velocidades[i].toFixed(3);
            const a_val = aceleraciones[i].toFixed(3);

            caidaTableBody.innerHTML += `<tr>
                <td>${t_val}</td>
                <td>${h_val}</td>
                <td>${y_val}</td>
                <td style="color:#22c55e; font-weight:bold;">${v_val}</td>
                <td style="color:#a855f7; font-weight:bold;">${a_val}</td>
            </tr>`;

            datosGlobalesExcelCaida.push({
                "Tiempo (s)": parseFloat(t_val),
                "Altura Descendida (m)": parseFloat(h_val),
                "Posición Y (m)": parseFloat(y_val),
                "Velocidad (m/s)": parseFloat(v_val),
                "Aceleración (m/s²)": parseFloat(a_val)
            });
        }

        const errorRelativo = Math.abs(((g_exp - 9.81) / 9.81) * 100).toFixed(1);
        resumenExcelCaida = [
            { "Parámetro": "Experimento", "Valor": "Caída Libre y Gravedad" },
            { "Parámetro": "Altura Recorrida (m)", "Valor": parseFloat(delta_h.toFixed(3)) },
            { "Parámetro": "Tiempo Total (s)", "Valor": parseFloat(total_t.toFixed(3)) },
            { "Parámetro": "Velocidad Inicial v0 (m/s)", "Valor": parseFloat(v_inicial.toFixed(3)) },
            { "Parámetro": "Velocidad Final vf (m/s)", "Valor": parseFloat(v_final.toFixed(3)) },
            { "Parámetro": "Incremento de Velocidad Δv (m/s)", "Valor": parseFloat(deltaV.toFixed(3)) },
            { "Parámetro": "Gravedad Experimental g (m/s²)", "Valor": parseFloat(g_exp.toFixed(3)) },
            { "Parámetro": "Error Relativo vs 9.81 m/s² (%)", "Valor": parseFloat(errorRelativo) },
            { "Parámetro": "Masa Configurada (kg)", "Valor": masa },
            { "Parámetro": "Coeficiente Resistencia Aire (k)", "Valor": k }
        ];

        caidaResultsSection.style.display = "block";
        caidaDownloadBtn.style.display = "block";

        if (chartCaidaV) chartCaidaV.destroy();
        if (chartCaidaA) chartCaidaA.destroy();
        if (chartCaidaH) chartCaidaH.destroy();

        const labelsCaida = tiempos.map(t => t.toFixed(2));

        chartCaidaV = new Chart(document.getElementById('chartCaidaVelocidad'), {
            type: 'line',
            data: {
                labels: labelsCaida,
                datasets: [{
                    label: 'Velocidad de Caída (m/s)',
                    data: velocidades,
                    borderColor: '#22c55e',
                    backgroundColor: 'rgba(34, 197, 94, 0.15)',
                    tension: 0.25,
                    fill: true
                }]
            }
        });

        chartCaidaA = new Chart(document.getElementById('chartCaidaAceleracion'), {
            type: 'line',
            data: {
                labels: labelsCaida,
                datasets: [{
                    label: 'Aceleración Vertical (m/s²)',
                    data: aceleraciones,
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168, 85, 247, 0.15)',
                    tension: 0.2,
                    fill: true
                }]
            }
        });

        chartCaidaH = new Chart(document.getElementById('chartCaidaAltura'), {
            type: 'line',
            data: {
                labels: labelsCaida,
                datasets: [{
                    label: 'Altura Descendida (m)',
                    data: alturaDescendida,
                    borderColor: '#38bdf8',
                    backgroundColor: 'rgba(56, 189, 248, 0.15)',
                    tension: 0.25,
                    fill: true
                }]
            }
        });

        const fechaReporte = obtenerFechaHoraActual();
        document.getElementById('repCaidaFecha').innerText = `HOLOBODY • ${fechaReporte} • ${pos.length} fotogramas analizados`;
        document.getElementById('repCaidaGrid').innerHTML = `
            <div class="report-item"><div class="r-label">Altura Recorrida</div><div class="r-val">${delta_h.toFixed(2)} m</div></div>
            <div class="report-item"><div class="r-label">Tiempo de Caída</div><div class="r-val">${total_t.toFixed(2)} s</div></div>
            <div class="report-item"><div class="r-label">Velocidad Inicial (v₀)</div><div class="r-val">${v_inicial.toFixed(2)} m/s</div></div>
            <div class="report-item"><div class="r-label">Velocidad Final (v_f)</div><div class="r-val">${v_final.toFixed(2)} m/s</div></div>
            <div class="report-item"><div class="r-label">Gravedad Exp. (g)</div><div class="r-val">${g_exp.toFixed(2)} m/s²</div></div>
            <div class="report-item"><div class="r-label">Masa / Resistencia Aire</div><div class="r-val">${masa} kg / k=${k}</div></div>
        `;
        const conclusionCaida = `Comparativa: pasó de v₀ = ${v_inicial.toFixed(2)} m/s a v_f = ${v_final.toFixed(2)} m/s (Δv = ${deltaV >= 0 ? '+' : ''}${deltaV.toFixed(2)} m/s) en ${total_t.toFixed(2)} s, obteniendo g = ${g_exp.toFixed(2)} m/s² (diferencia de ${errorRelativo}% frente a 9.81 m/s²).`;
        document.getElementById('repCaidaConclusion').innerText = conclusionCaida;
        caidaReportCard.style.display = "block";

        reporteTextoCaida =
`REPORTE EXPERIMENTAL - HOLOBODY
Experimento: Caída Libre y Gravedad
Fecha: ${fechaReporte}
----------------------------------------
• Altura recorrida: ${delta_h.toFixed(2)} m
• Tiempo medido: ${total_t.toFixed(2)} s
• Velocidad inicial (v0): ${v_inicial.toFixed(2)} m/s
• Velocidad final (vf): ${v_final.toFixed(2)} m/s
• Cambio de velocidad (Δv): ${deltaV >= 0 ? '+' : ''}${deltaV.toFixed(2)} m/s
• Gravedad experimental (g): ${g_exp.toFixed(2)} m/s² (Error vs 9.81 m/s²: ${errorRelativo}%)
• Masa / Resistencia aire: ${masa} kg / k = ${k}
----------------------------------------
Conclusión: ${conclusionCaida}`;

        borradoresHistorial.caida = {
            modulo: "Video: Caída Libre",
            titulo: `Caída Libre (${delta_h.toFixed(2)} m, g = ${g_exp.toFixed(2)} m/s²)`,
            resumen: conclusionCaida,
            chips: [
                `h: ${delta_h.toFixed(2)} m`,
                `t: ${total_t.toFixed(2)} s`,
                `v_f: ${v_final.toFixed(2)} m/s`,
                `g: ${g_exp.toFixed(2)} m/s²`
            ],
            textoReporte: reporteTextoCaida
        };
    }

    caidaDownloadBtn.addEventListener('click', () => {
        if (datosGlobalesExcelCaida.length === 0) return;
        const workbook = XLSX.utils.book_new();
        const wsDatos = XLSX.utils.json_to_sheet(datosGlobalesExcelCaida);
        const wsResumen = XLSX.utils.json_to_sheet(resumenExcelCaida);
        XLSX.utils.book_append_sheet(workbook, wsResumen, "Resumen_Caida_Libre");
        XLSX.utils.book_append_sheet(workbook, wsDatos, "Datos_Experimentales");
        XLSX.writeFile(workbook, "Caida_Libre_HOLOBODY.xlsx");
    });

    // Colores HSV y contraste
    const videoInput = document.getElementById('videoInput');
    const videoPlayer = document.getElementById('videoPlayer');
    const processedVideoPlayer = document.getElementById('processedVideoPlayer');
    const canvasOutput = document.getElementById('canvasOutput');
    const ctx = canvasOutput.getContext('2d');
    const processBtn = document.getElementById('processBtn');
    const downloadBtn = document.getElementById('downloadBtn');
    const statusText = document.getElementById('statusText');
    const resultsSection = document.getElementById('resultsSection');
    const physicsCard = document.getElementById('physicsCard');
    const mruReportCard = document.getElementById('mruReportCard');
    const tableBody = document.getElementById('tableBody');
    const pixelScaleInput = document.getElementById('pixelScale');

    let datosGlobalesExcel = [];
    let chartT, chartV, chartA;
    let mediaRecorder, recordedChunks = [];
    let clickPuntos = [];

    cv['onRuntimeInitialized'] = () => {
        statusText.innerText = "✅ Sistema Listo. Sube tu video e interactúa con la pantalla.";
        statusText.style.background = "#10b981";
    };

    videoInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        videoPlayer.src = URL.createObjectURL(file);
        videoPlayer.load();

        videoPlayer.onloadeddata = function() {
            canvasOutput.width = 480;
            canvasOutput.height = (videoPlayer.videoHeight / videoPlayer.videoWidth) * 480;
            document.getElementById('endTime').value = videoPlayer.duration.toFixed(1);
            statusText.innerText = "📐 Opcional: Haz clic en dos extremos de un cuadro de tu cuadrícula sobre el video para calibrar los píxeles.";
            statusText.style.background = "#0284c7";

            canvasOutput.style.display = "block";
            processedVideoPlayer.style.display = "none";
            resultsSection.style.display = "none";
            physicsCard.style.display = "none";
            mruReportCard.style.display = "none";
            clickPuntos = [];
            videoPlayer.currentTime = parseFloat(document.getElementById('startTime').value);
        };
    });

    videoPlayer.addEventListener('seeked', () => { redibujarCanvasBase(); });

    function redibujarCanvasBase() {
        if (videoPlayer.src === "") return;
        ctx.drawImage(videoPlayer, 0, 0, canvasOutput.width, canvasOutput.height);
        clickPuntos.forEach(p => {
            ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 2 * Math.PI); ctx.fillStyle = "#ef4444"; ctx.fill();
        });
        if (clickPuntos.length === 2) {
            ctx.beginPath(); ctx.moveTo(clickPuntos[0].x, clickPuntos[0].y); ctx.lineTo(clickPuntos[1].x, clickPuntos[1].y);
            ctx.strokeStyle = "#ef4444"; ctx.lineWidth = 2; ctx.stroke();
        }
    }

    canvasOutput.addEventListener('click', (e) => {
        if (videoPlayer.src === "") return;
        const rect = canvasOutput.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (clickPuntos.length >= 2) clickPuntos = [];
        clickPuntos.push({ x, y });
        redibujarCanvasBase();

        if (clickPuntos.length === 2) {
            let dx = clickPuntos[1].x - clickPuntos[0].x;
            let dy = clickPuntos[1].y - clickPuntos[0].y;
            let distanciaPixeles = Math.sqrt(dx * dx + dy * dy);
            pixelScaleInput.value = Math.round(distanciaPixeles);
            statusText.innerText = `Calibración fijada: ${Math.round(distanciaPixeles)} px equivalen a los cm reales declarados.`;
            statusText.style.background = "#10b981";
        }
    });

    processBtn.addEventListener('click', async () => {
        const start = parseFloat(document.getElementById('startTime').value);
        const end = parseFloat(document.getElementById('endTime').value);
        const pixelesCuadro = parseFloat(pixelScaleInput.value);
        const cmReales = parseFloat(document.getElementById('cmScale').value);
        const cm_por_pixel = cmReales / pixelesCuadro;
        const filterType = document.getElementById('colorFilter').value;
        const colorCfg = obtenerConfigColor(filterType);
        const esColorHsv = !colorCfg.modo;
        const movementType = document.getElementById('movementType').value;

        statusText.innerText = "⏳ Extrayendo datos y mapeando trayectoria en vivo...";
        statusText.style.background = "#f59e0b";
        downloadBtn.style.display = "none";
        resultsSection.style.display = "none";
        physicsCard.style.display = "none";
        mruReportCard.style.display = "none";

        recordedChunks = [];
        const stream = canvasOutput.captureStream(30);
        mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm; codecs=vp9" });
        mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunks, { type: "video/webm" });
            processedVideoPlayer.src = URL.createObjectURL(blob);
            canvasOutput.style.display = "none";
            processedVideoPlayer.style.display = "block";
        };

        videoPlayer.currentTime = start;
        let posiciones = [];
        let cuadrosSinDeteccion = 0;
        let fps = 30;
        let interval = 1000 / fps;

        mediaRecorder.start();
        videoPlayer.play();

        let trackVideo = setInterval(() => {
            if (videoPlayer.currentTime >= end || videoPlayer.paused || videoPlayer.ended) {
                clearInterval(trackVideo);
                videoPlayer.pause();
                mediaRecorder.stop();

                statusText.innerText = "📈 ¡Análisis Exitoso! Gráficas y modelado matemático completados.";
                statusText.style.background = "#10b981";

                if (movementType === 'rectilineo' && posiciones.length > 2) {
                    posiciones = aplicarCalibracionRectilinea(posiciones);
                }

                procesarFisicasYGraficar(posiciones, cm_por_pixel);
                return;
            }

            ctx.drawImage(videoPlayer, 0, 0, canvasOutput.width, canvasOutput.height);
            let src = cv.imread(canvasOutput);
            let mask = generarMascaraPorColor(src, filterType);

            let contours = new cv.MatVector();
            let hierarchy = new cv.Mat();
            cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

            let mejorContorno = null;
            let mejorPuntaje = -1;

            const ultimoPunto = posiciones.length > 0 ? posiciones[posiciones.length - 1] : null;
            const saltoMax = ultimoPunto ? Math.min(220, 120 + cuadrosSinDeteccion * 35) : 9999;

            for (let i = 0; i < contours.size(); ++i) {
                let cnt = contours.get(i);
                let area = cv.contourArea(cnt);
                if (area > 10 && area < 10000) {
                    let perimeter = cv.arcLength(cnt, true);
                    let circularity = perimeter > 0 ? (4 * Math.PI * area) / (perimeter * perimeter) : 0;
                    let circle = cv.minEnclosingCircle(cnt);

                    if (!esColorHsv && circularity < 0.22) {
                        continue;
                    }

                    let puntaje = area;
                    if (ultimoPunto) {
                        let distFisica = Math.hypot(circle.center.x - ultimoPunto.x, circle.center.y - ultimoPunto.y);
                        if (distFisica > saltoMax) {
                            continue;
                        }
                        puntaje = area * (1 + Math.max(0, 1 - distFisica / saltoMax));
                    }

                    if (puntaje > mejorPuntaje) {
                        mejorPuntaje = puntaje;
                        mejorContorno = cnt;
                    }
                }
            }

            if (mejorContorno) {
                let circle = cv.minEnclosingCircle(mejorContorno);
                posiciones.push({ t: videoPlayer.currentTime, x: circle.center.x, y: circle.center.y });
                cuadrosSinDeteccion = 0;
            } else {
                cuadrosSinDeteccion++;
            }

            if (posiciones.length > 1) {
                ctx.beginPath();
                ctx.moveTo(posiciones[0].x, posiciones[0].y);
                for (let j = 1; j < posiciones.length; j++) {
                    ctx.lineTo(posiciones[j].x, posiciones[j].y);
                }
                ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 3; ctx.stroke();
            }

            if (posiciones.length > 0) {
                let act = posiciones[posiciones.length - 1];
                ctx.beginPath(); ctx.arc(act.x, act.y, 8, 0, 2 * Math.PI); ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 4; ctx.stroke();
            }

            src.delete(); mask.delete(); contours.delete(); hierarchy.delete();
        }, interval);
    });

    function aplicarCalibracionRectilinea(datos) {
        let primera = datos[0], ultima = datos[datos.length - 1];
        let deltaX = Math.abs(ultima.x - primera.x), deltaY = Math.abs(ultima.y - primera.y);

        if (deltaY > deltaX * 1.5) {
            let xPromedio = datos.reduce((sum, p) => sum + p.x, 0) / datos.length;
            return datos.map(p => ({ t: p.t, x: xPromedio, y: p.y }));
        } else if (deltaX > deltaY * 1.5) {
            let yPromedio = datos.reduce((sum, p) => sum + p.y, 0) / datos.length;
            return datos.map(p => ({ t: p.t, x: p.x, y: yPromedio }));
        }
        return datos;
    }

    function procesarFisicasYGraficar(datos, escala_cm) {
        if (datos.length < 3) {
            alert("Rastreo insuficiente. Revisa el color seleccionado, el recorte de tiempo o la iluminación.");
            return;
        }

        let tiempo = [], x_cm = [], y_cm = [], velocidad = [0], aceleracion = [0, 0];
        datosGlobalesExcel = []; tableBody.innerHTML = "";

        datos.forEach(d => {
            tiempo.push(d.t);
            x_cm.push(d.x * escala_cm);
            y_cm.push(d.y * escala_cm);
        });

        for (let i = 1; i < datos.length; i++) {
            let dt = tiempo[i] - tiempo[i - 1]; if (dt <= 0) dt = 0.033;
            let vx = (x_cm[i] - x_cm[i - 1]) / dt;
            let vy = (y_cm[i] - y_cm[i - 1]) / dt;
            velocidad.push(Math.sqrt(vx * vx + vy * vy));
        }

        for (let i = 2; i < velocidad.length; i++) {
            let dt = tiempo[i] - tiempo[i - 1]; if (dt <= 0) dt = 0.033;
            aceleracion.push(Math.abs(velocidad[i] - velocidad[i - 1]) / dt);
        }

        let vValidas = velocidad.slice(1);
        let aValidas = aceleracion.slice(2);
        let vPromedio = vValidas.reduce((a, b) => a + b, 0) / vValidas.length;
        let aPromedio = aValidas.length > 0 ? aValidas.reduce((a, b) => a + b, 0) / aValidas.length : 0;
        let variacionV = Math.sqrt(vValidas.reduce((sum, v) => sum + Math.pow(v - vPromedio, 2), 0) / vValidas.length);

        let tipoMovimiento = "Movimiento Rectilíneo Uniforme (MRU)";
        let ecuacionTexto = `x(t) = ${x_cm[0].toFixed(1)} + ${vPromedio.toFixed(1)} · t`;

        if (variacionV > vPromedio * 0.15) {
            tipoMovimiento = "Movimiento Rectilíneo Uniformemente Acelerado (MRUA)";
            ecuacionTexto = `x(t) = ${x_cm[0].toFixed(1)} + ${(velocidad[1] || 0).toFixed(1)}·t + 0.5·(${aPromedio.toFixed(1)})·t²`;
        }

        let distTotal = Math.sqrt(Math.pow(x_cm[x_cm.length - 1] - x_cm[0], 2) + Math.pow(y_cm[y_cm.length - 1] - y_cm[0], 2));
        let tiempoTotalMru = Math.max(0.033, tiempo[tiempo.length - 1] - tiempo[0]);
        let velMaxMru = Math.max(...velocidad);

        document.getElementById('predictionText').innerHTML = `El sistema detectó un: <strong>${tipoMovimiento}</strong>.`;
        document.getElementById('mDist').innerText = `${distTotal.toFixed(1)} cm`;
        document.getElementById('mVelMax').innerText = `${velMaxMru.toFixed(1)} cm/s`;
        document.getElementById('mAccMed').innerText = `${aPromedio.toFixed(1)} cm/s²`;
        document.getElementById('mEcuacion').innerText = ecuacionTexto;

        physicsCard.style.display = "block";

        ultimoDiagnosticoContexto = {
            tipo: 'mru_video',
            modelo: tipoMovimiento,
            distancia: distTotal,
            velMax: velMaxMru,
            accMed: aPromedio
        };

        const fechaReporte = obtenerFechaHoraActual();
        document.getElementById('repMruTitulo').innerText = `Reporte Experimental: ${tipoMovimiento}`;
        document.getElementById('repMruFecha').innerText = `HOLOBODY • ${fechaReporte} • ${datos.length} fotogramas analizados`;
        document.getElementById('repMruGrid').innerHTML = `
            <div class="report-item"><div class="r-label">Modelo Detectado</div><div class="r-val">${tipoMovimiento.includes('MRUA') ? 'MRUA' : 'MRU'}</div></div>
            <div class="report-item"><div class="r-label">Distancia Total</div><div class="r-val">${distTotal.toFixed(1)} cm</div></div>
            <div class="report-item"><div class="r-label">Tiempo Analizado</div><div class="r-val">${tiempoTotalMru.toFixed(2)} s</div></div>
            <div class="report-item"><div class="r-label">Velocidad Máxima</div><div class="r-val">${velMaxMru.toFixed(1)} cm/s</div></div>
            <div class="report-item"><div class="r-label">Aceleración Media</div><div class="r-val">${aPromedio.toFixed(1)} cm/s²</div></div>
            <div class="report-item"><div class="r-label">Ecuación Ajustada</div><div class="r-val" style="font-size:13px; font-family:monospace; color:#38bdf8;">${ecuacionTexto}</div></div>
        `;
        const conclusionMru = `El cuerpo recorrió ${distTotal.toFixed(1)} cm en ${tiempoTotalMru.toFixed(2)} s con velocidad media de ${vPromedio.toFixed(1)} cm/s y aceleración media de ${aPromedio.toFixed(1)} cm/s², ajustándose a ${tipoMovimiento}.`;
        document.getElementById('repMruConclusion').innerText = conclusionMru;
        mruReportCard.style.display = "block";

        reporteTextoMru =
`REPORTE EXPERIMENTAL - HOLOBODY
Modelo: ${tipoMovimiento}
Fecha: ${fechaReporte}
----------------------------------------
• Distancia recorrida: ${distTotal.toFixed(1)} cm
• Tiempo analizado: ${tiempoTotalMru.toFixed(2)} s
• Velocidad media: ${vPromedio.toFixed(1)} cm/s
• Velocidad máxima: ${velMaxMru.toFixed(1)} cm/s
• Aceleración media: ${aPromedio.toFixed(1)} cm/s²
• Ecuación de movimiento: ${ecuacionTexto}
----------------------------------------
Conclusión: ${conclusionMru}`;

        borradoresHistorial.mru = {
            modulo: "Video: MRU / MRUA",
            titulo: `${tipoMovimiento.includes('MRUA') ? 'MRUA' : 'MRU'} (${distTotal.toFixed(1)} cm)`,
            resumen: conclusionMru,
            chips: [
                `d: ${distTotal.toFixed(1)} cm`,
                `t: ${tiempoTotalMru.toFixed(2)} s`,
                `v_máx: ${velMaxMru.toFixed(1)} cm/s`,
                `a_med: ${aPromedio.toFixed(1)} cm/s²`
            ],
            textoReporte: reporteTextoMru
        };

        for (let i = 0; i < datos.length; i++) {
            let t_val = tiempo[i].toFixed(3);
            let x_val = x_cm[i].toFixed(2);
            let y_val = y_cm[i].toFixed(2);
            let v_val = (velocidad[i] || 0).toFixed(2);
            let a_val = (aceleracion[i] || 0).toFixed(2);

            tableBody.innerHTML += `<tr>
                <td>${t_val}</td><td>${x_val}</td><td>${y_val}</td>
                <td style="color:#22c55e; font-weight:bold;">${v_val}</td>
                <td style="color:#a855f7; font-weight:bold;">${a_val}</td>
            </tr>`;

            datosGlobalesExcel.push({
                "Tiempo (s)": t_val, "Posición X (cm)": x_val, "Posición Y (cm)": y_val, "Velocidad (cm/s)": v_val, "Aceleración (cm/s²)": a_val
            });
        }

        resultsSection.style.display = "block";
        downloadBtn.style.display = "block";

        if (chartT) chartT.destroy(); if (chartV) chartV.destroy(); if (chartA) chartA.destroy();

        chartT = new Chart(document.getElementById('chartTrayectoria'), {
            type: 'scatter',
            data: { datasets: [{ label: 'Trayectoria Cinemática Estabilizada (X vs Y)', data: x_cm.map((x, i) => ({ x: x, y: y_cm[i] })), backgroundColor: '#ef4444', borderColor: '#38bdf8', showLine: true }] }
        });

        chartV = new Chart(document.getElementById('chartVelocidad'), {
            type: 'line',
            data: { labels: tiempo.map(t => t.toFixed(2)), datasets: [{ label: 'Velocidad Lineal (cm/s)', data: velocidad, borderColor: '#22c55e', fill: false }] }
        });

        chartA = new Chart(document.getElementById('chartAceleracion'), {
            type: 'line',
            data: { labels: tiempo.map(t => t.toFixed(2)), datasets: [{ label: 'Aceleración Directa (cm/s²)', data: aceleracion, borderColor: '#a855f7', fill: false }] }
        });
    }

    downloadBtn.addEventListener('click', () => {
        if (datosGlobalesExcel.length === 0) return;
        const worksheet = XLSX.utils.json_to_sheet(datosGlobalesExcel);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Cinemática");
        XLSX.writeFile(workbook, "Analisis_Movimiento_HOLOBODY.xlsx");
    });

    // Historial en localStorage
    poblarSelectoresDeColor();
    renderHistorialLocal();
