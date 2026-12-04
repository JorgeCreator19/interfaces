// ============================================================
//  Nyanmaru - Página de leer manga
//  pages/manga-ver.html?id=XXX&lang=es&cap=12
// ============================================================
//  1. Lee el id de AniList de la URL.
//  2. Pide a la vez los datos del manga (/info/:id) y sus capítulos en el
//     idioma elegido (/chapters/:id?lang=es|en, que el server.js saca de MangaDex).
//  3. Pinta la lista de capítulos. Cada capítulo puede tener varias
//     "versiones" (subidas de distintos grupos): son los servidores.
//  4. Al elegir uno pide sus páginas (/read/:chapterId?calidad=...) y las
//     muestra una debajo de otra (lectura en cascada).
// ============================================================

const API_BASE = 'http://localhost:3000';
const MANGA_API_URL = `${API_BASE}/meta/anilist-manga`;

// Referencias al DOM
const elNombre = document.getElementById('manga-nombre');
const elSinopsis = document.getElementById('manga-sinopsis');
const elGeneros = document.getElementById('manga-generos');
const elEstado = document.getElementById('manga-estado');
const elCapitulos = document.getElementById('manga-capitulos');
const elImagen = document.getElementById('manga-imagen-src');
const botonEmpezar = document.getElementById('boton-empezar');

const lector = document.getElementById('lector');
const visorManga = document.getElementById('visor-manga');
const selectorCapitulos = document.getElementById('selector-capitulos');
const selectorServidor = document.getElementById('selector-servidor');
const selectorCalidad = document.getElementById('selector-calidad');
const botonCapAnterior = document.getElementById('boton-cap-anterior');
const botonCapSiguiente = document.getElementById('boton-cap-siguiente');
const botonCerrarLector = document.getElementById('boton-cerrar-lector');
const botonFinAnterior = document.getElementById('boton-fin-anterior');
const botonFinSiguiente = document.getElementById('boton-fin-siguiente');

const listaCapitulos = document.getElementById('lista-capitulos');
const estadoCapitulos = document.getElementById('estado-capitulos');
const botonOrden = document.getElementById('boton-orden');
const botonesIdioma = document.querySelectorAll('.boton-idioma');

// Estado de la página
const params = new URLSearchParams(window.location.search);
const mangaID = params.get('id');
let capitulos = [];        // [{ numero, titulo, volumen, versiones: [{ id, grupo, idioma, paginas }] }]
let indiceActual = -1;     // posición del capítulo abierto dentro de "capitulos"
let versionActual = null;  // versión (servidor) que se está leyendo
let ordenAscendente = true;
let peticionActual = 0;    // para descartar respuestas viejas si cambias rápido de capítulo

// Preferencias guardadas en el navegador
let idioma = params.get('lang') || localStorage.getItem('nyanmaru-idioma') || 'es';
let calidad = localStorage.getItem('nyanmaru-calidad') || 'data';
let grupoPreferido = null; // si lees con un grupo, el siguiente capítulo intenta usar el mismo
selectorCalidad.value = calidad;

//  Peticiones al server.js
async function pedirJSON(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Error ${response.status} al pedir ${url}`);
    }
    return response.json();
}

/*  Funciones para obtener datos del manga */
const getMangaInfo = (id) => pedirJSON(`${MANGA_API_URL}/info/${id}`);
const getCapitulos = (id, lang) => pedirJSON(`${MANGA_API_URL}/chapters/${id}?lang=${lang}`);
const getPaginas = (chapterId, cal) => pedirJSON(`${MANGA_API_URL}/read/${chapterId}?calidad=${cal}`);

/*  Utilidades */

// Devolver el título del manga, en inglés o romaji si no hay inglés, o userPreferred si no hay ninguno de los dos
function obtenerTitulo(title) {
    if (typeof title === 'string') return title;
    return title?.english || title?.romaji || title?.userPreferred || 'Sin título';
}

function limpiarHTML(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return div.textContent.trim() || 'Sin descripción.';
}

function nombreCapitulo(cap) {
    return `Capítulo ${cap.numero}${cap.titulo ? ` - ${cap.titulo}` : ''}`;
}

const ESTADOS = {
    Ongoing: 'En publicación',
    Completed: 'Finalizado',
    'Not yet aired': 'Próximamente',
    Cancelled: 'Cancelado',
    Hiatus: 'En pausa',
};

const NOMBRES_IDIOMA = { es: 'ES', 'es-la': 'ES-LA', en: 'EN' };

// Actualiza la URL sin recargar la página (para poder recargar o compartir el enlace)
function actualizarURL() {
    params.set('lang', idioma);
    const cap = capitulos[indiceActual];
    if (cap) params.set('cap', cap.numero);
    else params.delete('cap');
    history.replaceState(null, '', `?${params}`);
}

/*  Capítulos leídos */
// Se guarda por número de capítulo, así cuenta como leído en cualquier idioma
const claveLeidos = `nyanmaru-leidos-${mangaID}`;

function obtenerLeidos() {
    return new Set(JSON.parse(localStorage.getItem(claveLeidos) || '[]'));
}

function marcarComoLeido(numero) {
    const leidos = obtenerLeidos();
    leidos.add(numero);
    localStorage.setItem(claveLeidos, JSON.stringify([...leidos]));
    listaCapitulos.querySelector(`[data-numero="${CSS.escape(numero)}"]`)?.classList.add('leido');
}

/*  Datos del manga */
// Pinta los datos del manga (título, sinopsis, géneros, estado, imagen) en la página
function pintarDatosManga(data) {
    const titulo = obtenerTitulo(data.title);
    document.title = `Nyanmaru - ${titulo}`;

    elNombre.textContent = titulo;
    elSinopsis.textContent = limpiarHTML(data.description);
    elGeneros.textContent = `Géneros: ${(data.genres || []).join(', ')}`;
    elEstado.textContent = `Estado: ${ESTADOS[data.status] || data.status || 'Desconocido'}`;
    elImagen.src = data.image;
    elImagen.alt = `Portada de ${titulo}`;
}

/*  Idioma */

// Marca el botón del idioma activo y desactiva los idiomas que no tiene el manga
function actualizarBotonesIdioma(disponibles = ['es', 'en']) {
    botonesIdioma.forEach((boton) => {
        const lang = boton.dataset.idioma;
        boton.classList.toggle('activo', lang === idioma);
        boton.disabled = !disponibles.includes(lang);
        boton.title = boton.disabled ? 'No hay capítulos en este idioma' : '';
    });
}

botonesIdioma.forEach((boton) => {
    boton.addEventListener('click', () => {
        if (boton.dataset.idioma === idioma) return;
        idioma = boton.dataset.idioma;
        localStorage.setItem('nyanmaru-idioma', idioma);

        // Si estabas leyendo, se intenta abrir el mismo capítulo en el otro idioma
        const numeroAbierto = capitulos[indiceActual]?.numero;
        cargarCapitulos(numeroAbierto);
    });
});

/*  Lista de capítulos */

// Pinta la lista de capítulos en el DOM, con botón para abrir cada capítulo
function pintarListaCapitulos() {
    listaCapitulos.innerHTML = '';
    const leidos = obtenerLeidos();
    const orden = ordenAscendente ? capitulos : [...capitulos].reverse();

    orden.forEach((cap) => {
        const li = document.createElement('li');
        const boton = document.createElement('button');
        boton.dataset.numero = cap.numero;
        if (leidos.has(cap.numero)) boton.classList.add('leido');

        const numero = document.createElement('span');
        numero.className = 'cap-numero';
        numero.textContent = `Cap. ${cap.numero}`;

        const titulo = document.createElement('span');
        titulo.className = 'cap-titulo';
        titulo.textContent = cap.titulo || '';

        const extra = document.createElement('span');
        extra.className = 'cap-extra';
        const servidores = cap.versiones.length;
        extra.textContent = [
            cap.volumen && `Vol. ${cap.volumen}`,
            servidores > 1 ? `${servidores} servidores` : cap.versiones[0].grupo,
        ].filter(Boolean).join(' · ');

        boton.append(numero, titulo, extra);
        boton.addEventListener('click', () => abrirCapitulo(capitulos.indexOf(cap)));
        li.appendChild(boton);
        listaCapitulos.appendChild(li);
    });

    marcarCapituloActivo();
}

// Rellenar el selector de capítulos con los capítulos disponibles
function rellenarSelector() {
    selectorCapitulos.innerHTML = '';
    capitulos.forEach((cap, i) => {
        const opcion = document.createElement('option');
        opcion.value = i;
        opcion.textContent = nombreCapitulo(cap);
        selectorCapitulos.appendChild(opcion);
    });
}

// Rellenar el selector de servidores con las versiones del capítulo abierto
function rellenarServidores(cap) {
    selectorServidor.innerHTML = '';
    cap.versiones.forEach((version, i) => {
        const opcion = document.createElement('option');
        opcion.value = i;
        opcion.textContent = `${i + 1}. ${version.grupo} (${NOMBRES_IDIOMA[version.idioma] || version.idioma}, ${version.paginas} págs.)`;
        selectorServidor.appendChild(opcion);
    });
    selectorServidor.disabled = cap.versiones.length < 2;
}

// Marcar en la lista de capítulos cuál es el capítulo abierto actualmente
function marcarCapituloActivo() {
    listaCapitulos.querySelectorAll('.activo').forEach((b) => b.classList.remove('activo'));
    const actual = capitulos[indiceActual];
    if (actual) listaCapitulos.querySelector(`[data-numero="${CSS.escape(actual.numero)}"]`)?.classList.add('activo');
}

botonOrden.addEventListener('click', () => {
    ordenAscendente = !ordenAscendente;
    botonOrden.textContent = ordenAscendente ? 'Orden: 1 -> último' : 'Orden: último -> 1';
    pintarListaCapitulos();
});

/*  Lector */

// Abrir un capítulo: elegir servidor y cargar sus páginas
function abrirCapitulo(indice) {
    if (indice < 0 || indice >= capitulos.length) return;

    indiceActual = indice;
    const cap = capitulos[indice];

    // Servidor por defecto: el mismo grupo que el capítulo anterior si lo tiene, si no el primero
    const indiceGrupo = cap.versiones.findIndex((v) => v.grupo === grupoPreferido);
    const indiceVersion = indiceGrupo !== -1 ? indiceGrupo : 0;

    rellenarServidores(cap);
    selectorServidor.value = indiceVersion;

    lector.hidden = false;
    selectorCapitulos.value = indice;
    actualizarBotonesNavegacion();
    marcarCapituloActivo();
    actualizarURL();
    lector.scrollIntoView({ behavior: 'smooth' });

    cargarPaginas(cap.versiones[indiceVersion]);
}

// Pedir las páginas de una versión (servidor) y pintarlas en el visor
async function cargarPaginas(version) {
    versionActual = version;
    const cap = capitulos[indiceActual];
    const estaPeticion = ++peticionActual;

    mostrarMensajeVisor('Cargando páginas...');

    try {
        const paginas = await getPaginas(version.id, calidad);

        // Si mientras cargaba se ha elegido otro capítulo o servidor, no se pinta este
        if (estaPeticion !== peticionActual) return;

        if (!paginas || paginas.length === 0) {
            mostrarMensajeVisor('Este servidor no tiene páginas. Prueba con otro servidor.');
            return;
        }

        visorManga.innerHTML = '';
        paginas.forEach((pagina, i) => {
            const img = document.createElement('img');
            img.src = pagina.img;
            img.alt = `${nombreCapitulo(cap)} - página ${pagina.page ?? i + 1}`;
            // Las 3 primeras se cargan ya, el resto según vas bajando
            img.loading = i < 3 ? 'eager' : 'lazy';
            img.addEventListener('error', () => reintentarImagen(img, pagina.page ?? i + 1));
            visorManga.appendChild(img);
        });

        grupoPreferido = version.grupo;
        marcarComoLeido(cap.numero);
    } catch (error) {
        console.error('Error al cargar las páginas:', error);
        if (estaPeticion === peticionActual) {
            mostrarMensajeVisor('No se pudieron cargar las páginas. Prueba con otro servidor o calidad.');
        }
    }
}

// Si una imagen falla se reintenta una vez; si vuelve a fallar se muestra un aviso
function reintentarImagen(img, numero) {
    if (!img.dataset.reintentado) {
        img.dataset.reintentado = 'si';
        img.src = `${img.src}&reintento=${Date.now()}`;
        return;
    }
    img.replaceWith(crearAvisoPaginaRota(numero));
}

// Mostrar un mensaje en el visor de manga
function mostrarMensajeVisor(texto) {
    visorManga.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'estado';
    p.textContent = texto;
    visorManga.appendChild(p);
}

// Crear un aviso de página rota (no se pudo cargar la imagen)
function crearAvisoPaginaRota(numero) {
    const div = document.createElement('div');
    div.className = 'pagina-rota';
    div.textContent = `No se pudo cargar la página ${numero}. Prueba con otro servidor o calidad.`;
    return div;
}

// Cerrar el lector y volver a la lista de capítulos
function cerrarLector() {
    lector.hidden = true;
    visorManga.innerHTML = '';
    indiceActual = -1;
    peticionActual++;
    marcarCapituloActivo();
    actualizarURL();
    document.getElementById('capitulos-contenedor').scrollIntoView({ behavior: 'smooth' });
}

// Actualizar el estado de los botones de navegación según el capítulo actual
function actualizarBotonesNavegacion() {
    const hayAnterior = indiceActual > 0;
    const haySiguiente = indiceActual < capitulos.length - 1;
    botonCapAnterior.disabled = botonFinAnterior.disabled = !hayAnterior;
    botonCapSiguiente.disabled = botonFinSiguiente.disabled = !haySiguiente;
}

/* Eventos de los botones y selectores */
const irAnterior = () => abrirCapitulo(indiceActual - 1);
const irSiguiente = () => abrirCapitulo(indiceActual + 1);

botonCapAnterior.addEventListener('click', irAnterior);
botonCapSiguiente.addEventListener('click', irSiguiente);
botonFinAnterior.addEventListener('click', irAnterior);
botonFinSiguiente.addEventListener('click', irSiguiente);
botonCerrarLector.addEventListener('click', cerrarLector);
selectorCapitulos.addEventListener('change', () => abrirCapitulo(Number(selectorCapitulos.value)));
botonEmpezar.addEventListener('click', () => abrirCapitulo(0));

// Cambiar de servidor: se recarga el mismo capítulo con la versión de otro grupo
selectorServidor.addEventListener('change', () => {
    cargarPaginas(capitulos[indiceActual].versiones[Number(selectorServidor.value)]);
});

// Cambiar de calidad: se guarda la preferencia y se recarga el capítulo
selectorCalidad.addEventListener('change', () => {
    calidad = selectorCalidad.value;
    localStorage.setItem('nyanmaru-calidad', calidad);
    if (versionActual && !lector.hidden) cargarPaginas(versionActual);
});

// Atajos de teclado: <- y -> cambian de capítulo, Esc cierra el lector
document.addEventListener('keydown', (e) => {
    if (lector.hidden || e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowLeft') irAnterior();
    if (e.key === 'ArrowRight') irSiguiente();
    if (e.key === 'Escape') cerrarLector();
});

/* Cargar capítulos en el idioma elegido */
// numeroAbrir: si se indica, se abre ese capítulo al terminar (por ejemplo al cambiar de idioma)
async function cargarCapitulos(numeroAbrir = null) {
    actualizarBotonesIdioma();
    estadoCapitulos.hidden = false;
    estadoCapitulos.textContent = 'Buscando capítulos en MangaDex...';
    listaCapitulos.innerHTML = '';
    botonEmpezar.hidden = true;
    botonOrden.hidden = true;

    let datos;
    try {
        datos = await getCapitulos(mangaID, idioma);
    } catch (error) {
        console.error('Error al cargar los capítulos:', error);
        estadoCapitulos.textContent = `No se pudieron cargar los capítulos. ¿Está el servidor arrancado en ${API_BASE}?`;
        return;
    }

    // Si no hay capítulos en el idioma elegido pero sí en el otro, se cambia automáticamente
    if (datos.capitulos.length === 0 && datos.idiomasDisponibles.length > 0 && !datos.idiomasDisponibles.includes(idioma)) {
        idioma = datos.idiomasDisponibles[0];
        return cargarCapitulos(numeroAbrir);
    }

    capitulos = datos.capitulos;
    actualizarBotonesIdioma(datos.idiomasDisponibles);
    elCapitulos.textContent = `Capítulos disponibles (${idioma === 'es' ? 'español' : 'inglés'}): ${capitulos.length}`;

    if (capitulos.length === 0) {
        estadoCapitulos.textContent = datos.idiomasDisponibles.length
            ? 'No hay capítulos en este idioma.'
            : 'Este manga no tiene capítulos disponibles en MangaDex (muchos mangas con licencia oficial solo se pueden leer en su web oficial).';
        if (!lector.hidden) cerrarLector();
        return;
    }

    estadoCapitulos.hidden = true;
    botonEmpezar.hidden = false;
    botonOrden.hidden = false;
    rellenarSelector();
    indiceActual = -1;
    pintarListaCapitulos();

    // Abrir el capítulo pedido (por la URL o porque se cambió de idioma)
    const indice = numeroAbrir != null ? capitulos.findIndex((c) => c.numero === String(numeroAbrir)) : -1;
    if (indice !== -1) {
        abrirCapitulo(indice);
    } else {
        if (numeroAbrir != null && !lector.hidden) cerrarLector();
        actualizarURL();
    }
}

/* Inicializar el lector */
async function initializeMangaReader() {
    if (!mangaID) {
        elNombre.textContent = 'No se ha indicado ningún manga.';
        estadoCapitulos.textContent = '';
        return;
    }

    // Datos del manga y capítulos a la vez: si una falla, la otra sigue sirviendo
    getMangaInfo(mangaID)
        .then(pintarDatosManga)
        .catch((error) => {
            console.error('Error al cargar el manga:', error);
            elNombre.textContent = 'No se pudo cargar el manga.';
        });

    // Si la URL trae ?cap=12 abrimos directamente ese capítulo
    cargarCapitulos(params.get('cap'));
}

initializeMangaReader();