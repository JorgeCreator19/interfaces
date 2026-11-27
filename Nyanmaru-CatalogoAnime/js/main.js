/* Constantes de la API y configuración de la app */
const API_BASE = 'http://localhost:3000';
const ANIME_API_URL = `${API_BASE}/meta/anilist`;
const MANGA_API_URL = `${API_BASE}/manga/mangadex`;

const ANIMES_POR_PAGINA = 42;
const MANGA_POR_PAGINA = 42;

// Referencias a elementos del DOM
const listaAnime = document.getElementById('lista-anime');
const estadoAnime = document.getElementById('estado-anime');
const inputBusquedaAnime = document.getElementById('input-busqueda-anime');
const botonBusquedaAnime = document.getElementById('boton-busqueda-anime');
const modal = document.getElementById('modal-anime');
const modalContenido = document.getElementById('modal-contenido');
const modalCerrar = document.getElementById('modal-cerrar');

/* Peticiones a la API */

// Función que hace la petición y devuelve el JSON o lanza error
async function pedirJSON(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Error ${response.status} al pedir ${url}`);
    }
    return response.json();
}

// Animes en emisión (con status RELEASING), ordenados por popularidad
async function getAnimesEnEmision() {
    const params = new URLSearchParams({
        status: 'RELEASING',
        sort: JSON.stringify(['POPULARITY_DESC']),
        perPage: ANIMES_POR_PAGINA,
    });
    const data = await pedirJSON(`${ANIME_API_URL}/advanced-search?${params}`);
    return data.results;
}

// Buscar animes por nombre
async function buscarAnimes(texto) {
    const url = `${ANIME_API_URL}/${encodeURIComponent(texto)}?perPage=${ANIMES_POR_PAGINA}`;
    const data = await pedirJSON(url);
    return data.results;
}

// Información completa de un anime (sinopsis, episodios, etc.)
async function getAnimeInfo(animeID) {
    return pedirJSON(`${ANIME_API_URL}/info/${animeID}`);
}

/*  Utilidades */

// AniList devuelve el título como objeto { romaji, english, native... }
function obtenerTitulo(title) {
    if (typeof title === 'string') return title;
    return title?.english || title?.romaji || title?.userPreferred || 'Sin título';
}

// Las descripciones de AniList traen etiquetas HTML (<br>, <i>...).
// Las convertimos a texto plano para no meter HTML externo en la página.
function limpiarHTML(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return div.textContent.trim() || 'Sin descripción.';
}

function mostrarEstado(mensaje) {
    estadoAnime.textContent = mensaje;
    estadoAnime.hidden = !mensaje;
}

/*  Mostrar en la página */

// Crear una tarjeta <li> con la portada y el título de un anime
function crearTarjetaAnime(anime) {
    const titulo = obtenerTitulo(anime.title);

    const li = document.createElement('li');
    li.className = 'tarjeta';
    li.tabIndex = 0; // para poder abrirla también con el teclado

    const img = document.createElement('img');
    img.src = anime.image;
    img.alt = `Portada de ${titulo}`;
    img.loading = 'lazy';

    const h3 = document.createElement('h3');
    h3.textContent = titulo;

    li.append(img, h3);

    // Al pulsar la tarjeta se abre el modal con la información
    li.addEventListener('click', () => abrirModalAnime(anime.id));
    li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') abrirModalAnime(anime.id);
    });

    return li;
}

// Vacía la lista y pinta los animes recibidos
function mostrarAnimes(animes) {
    listaAnime.innerHTML = '';

    if (!animes || animes.length === 0) {
        mostrarEstado('No se ha encontrado ningún anime.');
        return;
    }

    mostrarEstado('');
    animes.forEach((anime) => listaAnime.appendChild(crearTarjetaAnime(anime)));
}

// Modal con los detalles de un anime
async function abrirModalAnime(animeID) {
    modalContenido.textContent = 'Cargando información...';
    modal.showModal();

    try {
        const info = await getAnimeInfo(animeID);

        modalContenido.innerHTML = '';

        const img = document.createElement('img');
        img.src = info.image;
        img.alt = `Portada de ${obtenerTitulo(info.title)}`;

        const h2 = document.createElement('h2');
        h2.textContent = obtenerTitulo(info.title);

        const datos = document.createElement('p');
        datos.className = 'modal-datos';
        datos.textContent = [
            info.releaseDate && `Año: ${info.releaseDate}`,
            info.totalEpisodes && `Episodios: ${info.totalEpisodes}`,
            info.rating && `Nota: ${info.rating}/100`,
        ].filter(Boolean).join(' · ');

        const generos = document.createElement('p');
        generos.className = 'modal-generos';
        generos.textContent = (info.genres || []).join(', ');

        const descripcion = document.createElement('p');
        descripcion.textContent = limpiarHTML(info.description);

        modalContenido.append(img, h2, datos, generos, descripcion);
    } catch (error) {
        console.error('Error al obtener la información del anime:', error);
        modalContenido.textContent = 'No se pudo cargar la información del anime.';
    }
}

/*  Lógica de carga y búsqueda */

async function cargarAnimesEnEmision() {
    mostrarEstado('Cargando animes en emisión...');
    try {
        const animes = await getAnimesEnEmision();
        mostrarAnimes(animes);
    } catch (error) {
        console.error('Error al cargar los animes en emisión:', error);
        mostrarEstado('No se pudieron cargar los animes. ¿Está Consumet arrancado en ' + API_BASE + '?');
    }
}

async function manejarBusquedaAnime() {
    const texto = inputBusquedaAnime.value.trim();

    // Si el buscador está vacío volvemos a mostrar los de emisión
    if (!texto) {
        cargarAnimesEnEmision();
        return;
    }

    mostrarEstado(`Buscando "${texto}"...`);
    listaAnime.innerHTML = '';
    try {
        const animes = await buscarAnimes(texto);
        mostrarAnimes(animes);
    } catch (error) {
        console.error('Error al buscar animes:', error);
        mostrarEstado('Ha ocurrido un error al buscar.');
    }
}

/* Eventos */

botonBusquedaAnime.addEventListener('click', manejarBusquedaAnime);
inputBusquedaAnime.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') manejarBusquedaAnime();
});

modalCerrar.addEventListener('click', () => modal.close());
// Cerrar el modal al hacer clic fuera del contenido
modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
});

// Al cargar la página mostramos los animes en emisión
cargarAnimesEnEmision();
