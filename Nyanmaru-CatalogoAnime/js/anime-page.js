// ============================================================
//  Nyanmaru - Página de ver anime (pages/anime-ver.html?id=XXX&ep=N)
// ============================================================
//  1. Lee el id de AniList de la URL.
//  2. Pide los datos del anime a Consumet (/meta/anilist/info/:id).
//  3. Construye la lista de episodios a partir del nº de episodios.
//  4. Al elegir un episodio, pide su fuente de vídeo
//     y la carga en el reproductor Video.js.
// ============================================================

const API_BASE = 'http://localhost:3000';
const ANIME_API_URL = `${API_BASE}/meta/anilist`;

const EPISODIOS_POR_RANGO = 100;              // para animes largos
const IDIOMAS_PREFERIDOS = ['es', 'en'];      // orden de preferencia de subtítulos

// Referencias al DOM
const elNombre = document.getElementById('anime-nombre');
const elSinopsis = document.getElementById('anime-sinopsis');
const elGeneros = document.getElementById('anime-generos');
const elEstado = document.getElementById('anime-estado');
const elTemporada = document.getElementById('anime-temporadas');
const elEpisodios = document.getElementById('anime-episodios');
const elImagen = document.getElementById('anime-imagen-src');
const elEpisodioActual = document.getElementById('episodio-actual');
const listaEpisodios = document.getElementById('lista-episodios');
const estadoEpisodios = document.getElementById('estado-episodios');
const selectorRango = document.getElementById('selector-rango');
const botonAnterior = document.getElementById('boton-anterior');
const botonSiguiente = document.getElementById('boton-siguiente');

// Estado de la página
const params = new URLSearchParams(window.location.search);
const animeID = params.get('id');
let totalEpisodios = 0;
let episodioActual = null;
let urlsTemporales = []; // blobs creados al convertir .srt -> .vtt (para liberarlos)
let listaEpisodiosMapeados = []; // lista de episodios con su ID interno de Consumet (para poder pedir la fuente de vídeo)

/* Reproductor Video.js */
// Crear el reproductor con opciones básicas. El src se pondrá al elegir un episodio.
const player = videojs('reproductor', {
    fluid: true,                               // se adapta al ancho del contenedor
    playbackRates: [0.75, 1, 1.25, 1.5, 2],
    userActions: { hotkeys: true },            // espacio = pausa, F = pantalla completa, flechas izq/der = 5s, flechas arriba/abajo = volumen
    html5: {
        vhs: { overrideNative: !videojs.browser.IS_SAFARI },
        nativeAudioTracks: false,
        nativeVideoTracks: false,
        nativeTextTracks: false,               // subtítulos dibujados por Video.js
    },
});

//  Peticiones de JSON a la API de Consumet (AniList)
async function pedirJSON(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Error ${response.status} al pedir ${url}`);
    }
    return response.json();
}

async function getAnimeData(id) {
    return pedirJSON(`${ANIME_API_URL}/info/${id}`);
}

/* FUENTE DEL VÍDEO DE UN EPISODIO */

// Esta es la unica función que sabe de dónde sale el vídeo.
async function obtenerFuenteEpisodio(idAnime, numeroEpisodio) {
try {
    // Se busca si existe un mapeo específico en la lista
    const episodioEncontrado = listaEpisodiosMapeados.find(ep => ep.number === Number(numeroEpisodio));
    const idFinal = episodioEncontrado ? episodioEncontrado.id : `${idAnime}-episode-${numeroEpisodio}`;

    // Proveedor unificado multiserver compatible
    const urlEmbed = `https://smashystream.com/${idFinal}&episode=${numeroEpisodio}`;

    return {
        url: urlEmbed,
        tipo: 'embed', // Avisamos al reproductor que es un IFRAME y no un .m3u8 maestro
        subtitulos: []
    };
} catch (error) {
        console.error("Error detallado en obtenerFuenteEpisodio:", error);
        throw error;
    }
}

/* Subtítulos */

// Función para convertir un texto SRT a VTT. Solo cambia la cabecera y el formato de los milisegundos.
function srtAVtt(textoSrt) {
    const cuerpo = textoSrt
        .replace(/\r/g, '')
        .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return `WEBVTT\n\n${cuerpo}`;
}

// Devuelve una URL que el reproductor pueda usar directamente.
// Si es .srt, lo descarga, lo convierte y crea una URL temporal (Blob).
async function prepararSubtitulo(src) {
    if (!src.toLowerCase().endsWith('.srt')) return src;

    const respuesta = await fetch(src);
    const vtt = srtAVtt(await respuesta.text());
    const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
    urlsTemporales.push(url);
    return url;
}

// Elige el subtítulo por defecto: español si hay, si no inglés, si no el primero
function elegirSubtituloPorDefecto(subtitulos) {
    for (const idioma of IDIOMAS_PREFERIDOS) {
        const encontrado = subtitulos.find((s) => s.idioma?.toLowerCase().startsWith(idioma));
        if (encontrado) return encontrado;
    }
    return subtitulos[0];
}

// Quita los subtítulos del episodio anterior y libera las URLs temporales
function limpiarSubtitulos() {
    const pistas = player.remoteTextTracks();
    for (let i = pistas.length - 1; i >= 0; i--) {
        player.removeRemoteTextTrack(pistas[i]);
    }
    urlsTemporales.forEach((url) => URL.revokeObjectURL(url));
    urlsTemporales = [];
}

// Carga los subtítulos en el reproductor, activando solo el idioma preferido
async function cargarSubtitulos(subtitulos = []) {
    limpiarSubtitulos();
    if (subtitulos.length === 0) return;

    const porDefecto = elegirSubtituloPorDefecto(subtitulos);

    for (const sub of subtitulos) {
        try {
            const src = await prepararSubtitulo(sub.src);
            const pista = player.addRemoteTextTrack({
                kind: 'subtitles',
                src,
                srclang: sub.idioma,
                label: sub.etiqueta || sub.idioma,
            }, false);

            // Activamos solo el idioma preferido, el resto queda en el menú "CC"
            pista.track.mode = sub === porDefecto ? 'showing' : 'disabled';
        } catch (error) {
            console.warn('No se pudo cargar el subtítulo', sub.src, error);
        }
    }
}

/* Reproducir un episodio */

// Cambiar el episodio actual, actualizar la URL y cargar el vídeo o iframe embed
async function reproducirEpisodio(numero) {
    episodioActual = numero;
    elEpisodioActual.textContent = `Episodio ${numero} - cargando...`;
    marcarEpisodioActivo(); 
    actualizarBotonesNavegacion();

    // Se guarda el episodio en la URL (?id=..&ep=..) para que al recargar siga ahí
    params.set('ep', numero);
    history.replaceState(null, '', `?${params}`);

    try {
        const fuente = await obtenerFuenteEpisodio(animeID, numero);
        const contenedorVideo = document.getElementById('reproductor');

        if (fuente.tipo === 'embed') {
            // Pausamos y ocultamos el reproductor nativo de Video.js
            if (player) {
                player.pause();
            }

            // Se busca si ya se creó un iframe previo, si no, se crea en el contenedor
            let iframe = document.getElementById('reproductor-embed');
            if (!iframe) {
                iframe = document.createElement('iframe');
                iframe.id = 'reproductor-embed';
                iframe.style.width = '100%';
                iframe.style.height = '450px';
                iframe.style.border = '0';
                iframe.style.backgroundColor = '#000';
                iframe.setAttribute('allowfullscreen', 'true');
                iframe.setAttribute('scrolling', 'no');
                // Lo inyectamos justo al lado o dentro del área del reproductor
                contenedorVideo.parentNode.insertBefore(iframe, contenedorVideo);
            }

            iframe.src = fuente.url;
            iframe.style.display = 'block';
            contenedorVideo.style.display = 'none'; // Se esconde el tag de video antiguo
            limpiarSubtitulos(); // No son necesarios los subtitulos locales, los trae el embed
        } else {
            // Comportamiento por defecto original por si vuelve el .m3u8 en el futuro
            const iframe = document.getElementById('reproductor-embed');
            if (iframe) iframe.style.display = 'none';

            player.show();
            player.src({ src: fuente.url, type: fuente.tipo });
            await cargarSubtitulos(fuente.subtitulos);
        }

        elEpisodioActual.textContent = `Episodio ${numero}`;
        marcarComoVisto(numero);
    } catch (error) {
        console.error('Error al cargar el episodio:', error);
        elEpisodioActual.textContent = `No se pudo cargar el episodio ${numero}.`;
    }
}

function actualizarBotonesNavegacion() {
    botonAnterior.disabled = !episodioActual || episodioActual <= 1;
    botonSiguiente.disabled = !episodioActual || episodioActual >= totalEpisodios;
}

botonAnterior.addEventListener('click', () => reproducirEpisodio(episodioActual - 1));
botonSiguiente.addEventListener('click', () => reproducirEpisodio(episodioActual + 1));

// Al terminar un episodio pasamos al siguiente automáticamente
player.on('ended', () => {
    if (episodioActual < totalEpisodios) reproducirEpisodio(episodioActual + 1);
});

//  Episodios vistos (estos se guardan en el navegador con localStorage)
const claveVistos = `nyanmaru-vistos-${animeID}`;

function obtenerVistos() {
    return new Set(JSON.parse(localStorage.getItem(claveVistos) || '[]'));
}

function marcarComoVisto(numero) {
    const vistos = obtenerVistos();
    vistos.add(numero);
    localStorage.setItem(claveVistos, JSON.stringify([...vistos]));
    listaEpisodios.querySelector(`[data-episodio="${numero}"]`)?.classList.add('visto');
}

/*  Lista de episodios */

// Cuántos episodios hay ya disponibles.
// Si está en emisión, AniList dice cuál es el próximo en salir así podemos calcular cuántos están disponibles.
function calcularEpisodiosDisponibles(data) {
    if (data.episodes && data.episodes.length > 0) return data.episodes.length;
    if (data.nextAiringEpisode?.episode) return data.nextAiringEpisode.episode - 1;
    return data.currentEpisode || data.totalEpisodes || 0;
}

// Rellena el <select> con rangos "1-100", "101-200"... si hay muchos episodios
function crearSelectorRangos() {
    if (totalEpisodios <= EPISODIOS_POR_RANGO) return;

    for (let inicio = 1; inicio <= totalEpisodios; inicio += EPISODIOS_POR_RANGO) {
        const fin = Math.min(inicio + EPISODIOS_POR_RANGO - 1, totalEpisodios);
        const opcion = document.createElement('option');
        opcion.value = inicio;
        opcion.textContent = `${inicio} - ${fin}`;
        selectorRango.appendChild(opcion);
    }
    selectorRango.hidden = false;
    selectorRango.addEventListener('change', () => pintarEpisodios(Number(selectorRango.value)));
}

// Pintar los botones de episodios del rango indicado (inicio..inicio+99)
function pintarEpisodios(inicio = 1) {
    listaEpisodios.innerHTML = '';
    const fin = Math.min(inicio + EPISODIOS_POR_RANGO - 1, totalEpisodios);
    const vistos = obtenerVistos();

    for (let n = inicio; n <= fin; n++) {
        const li = document.createElement('li');
        const boton = document.createElement('button');
        boton.textContent = n;
        boton.title = `Episodio ${n}`;
        boton.dataset.episodio = n;
        if (vistos.has(n)) boton.classList.add('visto');
        boton.addEventListener('click', () => {
            reproducirEpisodio(n);
            document.getElementById('reproductor-contenedor').scrollIntoView({ behavior: 'smooth' });
        });
        li.appendChild(boton);
        listaEpisodios.appendChild(li);
    }
    marcarEpisodioActivo();
}

// Marca el episodio actual en la lista de episodios (de forma resaltada y con scroll automático si no se ve)
function marcarEpisodioActivo() {
    listaEpisodios.querySelectorAll('.activo').forEach((b) => b.classList.remove('activo'));
    listaEpisodios.querySelector(`[data-episodio="${episodioActual}"]`)?.classList.add('activo');
}

// Muestra el rango donde está un episodio concreto (por ejemplo, al entrar con ?ep=233)
function irAlRangoDe(numero) {
    const inicio = Math.floor((numero - 1) / EPISODIOS_POR_RANGO) * EPISODIOS_POR_RANGO + 1;
    if (!selectorRango.hidden) selectorRango.value = inicio;
    pintarEpisodios(inicio);
}

/*  Datos del anime */
// Devuelve el título en español si hay, si no en inglés, si no en romaji, si no userPreferred, si no "Sin título"
function obtenerTitulo(title) {
    if (typeof title === 'string') return title;
    return title?.english || title?.romaji || title?.userPreferred || 'Sin título';
}

function limpiarHTML(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return div.textContent.trim() || 'Sin descripción.';
}

const ESTADOS = {
    Ongoing: 'En emisión',
    Completed: 'Finalizado',
    'Not yet aired': 'Próximamente',
    Cancelled: 'Cancelado',
    Hiatus: 'En pausa',
};

const TEMPORADAS = { WINTER: 'Invierno', SPRING: 'Primavera', SUMMER: 'Verano', FALL: 'Otoño' };

function pintarDatosAnime(data) {
    const titulo = obtenerTitulo(data.title);
    document.title = `Nyanmaru - ${titulo}`;

    elNombre.textContent = titulo;
    elSinopsis.textContent = limpiarHTML(data.description);
    elGeneros.textContent = `Géneros: ${(data.genres || []).join(', ')}`;
    elEstado.textContent = `Estado: ${ESTADOS[data.status] || data.status || 'Desconocido'}`;
    elTemporada.textContent = `Temporada: ${TEMPORADAS[data.season] || data.season || '?'} ${data.releaseDate || ''}`;
    elEpisodios.textContent = `Episodios: ${totalEpisodios}${data.totalEpisodes ? ` / ${data.totalEpisodes}` : ''}`;
    elImagen.src = data.image;
    elImagen.alt = `Portada de ${titulo}`;

    // Portada del anime como imagen previa del reproductor
    player.poster(data.cover || data.image);
}

/*  Inicializar los capítulos de cada anime */

// Cargar los datos del anime y pintar la lista de episodios.
async function initializeAnime() {
    if (!animeID) {
        elNombre.textContent = 'No se ha indicado ningún anime.';
        estadoEpisodios.textContent = '';
        return;
    }

    try {
        const data = await getAnimeData(animeID);
        totalEpisodios = calcularEpisodiosDisponibles(data);

        // Si la API devuelve episodios se guarda, si viene vacío se hace el mapeo numérico básico
        if (data.episodes && data.episodes.length > 0) {
            listaEpisodiosMapeados = data.episodes;
        } else {
            listaEpisodiosMapeados = Array.from({ length: totalEpisodios },  (_, i) => ({
                number: i + 1,
                id: `${animeID}-episode-${i + 1}` // Formato de respaldo estandarizado
            }));
        }

        pintarDatosAnime(data);

        if (totalEpisodios === 0) {
            estadoEpisodios.textContent = 'Este anime todavía no tiene episodios.';
            return;
        }

        estadoEpisodios.hidden = true;
        crearSelectorRangos();

        // Si la URL trae ?ep=N empezamos por ese episodio
        const epInicial = Number(params.get('ep'));
        if (epInicial >= 1 && epInicial <= totalEpisodios) {
            irAlRangoDe(epInicial);
            reproducirEpisodio(epInicial);
        } else {
            pintarEpisodios(1);
        }
    } catch (error) {
        console.error('Error al cargar el anime:', error);
        elNombre.textContent = 'No se pudo cargar el anime.';
        estadoEpisodios.textContent = `¿Está Consumet arrancado en ${API_BASE}?`;
    }
}

initializeAnime();