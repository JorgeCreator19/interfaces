/* Constantes de la API y configuración de la app */
const API_BASE = 'http://localhost:3000';
const ANIME_API_URL = `${API_BASE}/meta/anilist`;
const MANGA_API_URL = `${API_BASE}/meta/anilist-manga`;

const ANIMES_POR_PAGINA = 50;
const MANGAS_POR_PAGINA = 50;

// Guardar en localStorage la URL base de la API
localStorage.setItem('API_BASE', API_BASE);

// Guardar en localStorage la URL base de la API para animes y mangas
localStorage.setItem('ANIME_API_URL', ANIME_API_URL);
localStorage.setItem('MANGA_API_URL', MANGA_API_URL);

// Guardar en localStorage la cantidad de animes y mangas que el usuario ha visto en la página
localStorage.setItem('ANIMES_POR_PAGINA', ANIMES_POR_PAGINA);
localStorage.setItem('MANGAS_POR_PAGINA', MANGAS_POR_PAGINA);

// Referencias a elementos del DOM
const listaAnime = document.getElementById('lista-anime');
const estadoAnime = document.getElementById('estado-anime');
const inputBusquedaAnime = document.getElementById('input-busqueda-anime');
const botonBusquedaAnime = document.getElementById('boton-busqueda-anime');
const listaManga = document.getElementById('lista-manga');
const estadoManga = document.getElementById('estado-manga');
const inputBusquedaManga = document.getElementById('input-busqueda-manga');
const botonBusquedaManga = document.getElementById('boton-busqueda-manga');
const modalAnime = document.getElementById('modal-anime');
const modalManga = document.getElementById('modal-manga');
const modalContenidoAnime = document.getElementById('modal-contenido-anime');
const modalContenidoManga = document.getElementById('modal-contenido-manga');
const modalCerrarAnime = document.getElementById('modal-cerrar-anime');
const modalCerrarManga = document.getElementById('modal-cerrar-manga');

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

// Mangas en emisión (con status RELEASING), ordenados por popularidad
async function getMangasEnEmision() {
    const params = new URLSearchParams({
        type: 'MANGA',
        status: 'RELEASING',
        sort: JSON.stringify(['POPULARITY_DESC']),
        perPage: MANGAS_POR_PAGINA,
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

// Buscar mangas por nombre
async function buscarMangas(texto) {
    const params = new URLSearchParams({
        type: 'MANGA',
        query: texto,
        perPage: MANGAS_POR_PAGINA,
    });
    const data = await pedirJSON(`${ANIME_API_URL}/advanced-search?${params}`);
    return data.results;
}

// Información de un anime (sinopsis, géneros, nota, nº de episodios...).
// Se usa /data y no /info porque /info intenta sacar la lista de episodios
// de un proveedor de streaming (gogoanime) que ya no funciona
async function getAnimeInfo(animeID) {
    return pedirJSON(`${ANIME_API_URL}/info/${animeID}`);
}

// Información completa de un manga (sinopsis, capítulos, etc.)
async function getMangaInfo(mangaID) {
    return pedirJSON(`${MANGA_API_URL}/info/${mangaID}?provider=mangadex`);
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

// Muestra un mensaje en el <p> de estado que le pasemos (anime o manga)
function mostrarEstado(elemento, mensaje) {
    elemento.textContent = mensaje;
    elemento.hidden = !mensaje;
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

// Crear la tarjeta con la portada y el título de un manga
function crearTarjetaManga(manga) {
    const titulo = obtenerTitulo(manga.title);

    const li = document.createElement('li');
    li.className = 'tarjeta';
    li.tabIndex = 0;

    const img = document.createElement('img');
    img.src = manga.image;
    img.alt = `Portada de ${titulo}`;
    img.loading = 'lazy';

    const h3 = document.createElement('h3');
    h3.textContent = titulo;

    li.append(img, h3);

    // Al pulsar la tarjeta se abre el modal con la información
    li.addEventListener('click', () => abrirModalManga(manga));
    li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') abrirModalManga(manga);
    });

    return li; // ¡sin esto appendChild recibe undefined y falla!
}

// Vacía la lista y pinta los animes recibidos
function mostrarAnimes(animes) {
    listaAnime.innerHTML = '';

    if (!animes || animes.length === 0) {
        mostrarEstado(estadoAnime, 'No se ha encontrado ningún anime.');
        return;
    }

    mostrarEstado(estadoAnime, '');
    animes.forEach((anime) => listaAnime.appendChild(crearTarjetaAnime(anime)));
}

// Vaciar la lista y pintar los mangas recibidos
function mostrarMangas(mangas) {
    listaManga.innerHTML = '';

    if (!mangas || mangas.length === 0) {
        mostrarEstado(estadoManga, 'No se ha encontrado ningún manga.');
        return;
    }

    mostrarEstado(estadoManga, '');
    mangas.forEach((manga) => listaManga.appendChild(crearTarjetaManga(manga)));
}

// Modal con los detalles de un anime
async function abrirModalAnime(animeID) {
    modalContenidoAnime.textContent = 'Cargando información...';
    modalAnime.showModal();

    try {
        const info = await getAnimeInfo(animeID);

        modalContenidoAnime.innerHTML = '';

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

        const buttonVerEpisodios = document.createElement('button');
        buttonVerEpisodios.textContent = 'Ver episodios';
        buttonVerEpisodios.className = 'modal-button';
        buttonVerEpisodios.addEventListener('click', () => {
            // Abrir la página de episodios desde el html /pages/anime-ver.html
            window.location.href = `pages/anime-ver.html?id=${animeID}`;
        });

        modalContenidoAnime.append(img, h2, datos, generos, descripcion, buttonVerEpisodios);
    } catch (error) {
        console.error('Error al obtener la información del anime:', error);
        modalContenidoAnime.textContent = 'No se pudo cargar la información del anime.';
    }
}

// Pinta los datos de un manga dentro del modal de manga
function pintarInfoManga(info) {
    modalContenidoManga.innerHTML = '';

    const img = document.createElement('img');
    img.src = info.image;
    img.alt = `Portada de ${obtenerTitulo(info.title)}`;

    const h2 = document.createElement('h2');
    h2.textContent = obtenerTitulo(info.title);

    const datos = document.createElement('p');
    datos.className = 'modal-datos';
    datos.textContent = [
        info.releaseDate && `Año: ${info.releaseDate}`,
        info.chapters?.length && `Capítulos: ${info.chapters.length}`,
        info.rating && `Nota: ${info.rating}/100`,
    ].filter(Boolean).join(' · ');

    const generos = document.createElement('p');
    generos.className = 'modal-generos';
    generos.textContent = (info.genres || []).join(', ');

    const descripcion = document.createElement('p');
    descripcion.textContent = limpiarHTML(info.description);

    const buttonVerEpisodios = document.createElement('button');
        buttonVerEpisodios.textContent = 'Leer manga';
        buttonVerEpisodios.className = 'modal-button';
        buttonVerEpisodios.addEventListener('click', () => {
            // Abrir la página de lectura desde el html /pages/manga-ver.html
            window.location.href = `pages/manga-ver.html?id=${info.id}`;
        });

    modalContenidoManga.append(img, h2, datos, generos, descripcion, buttonVerEpisodios);
}

// Modal con los detalles de un manga.
// Recibe el manga entero de la lista, si la petición de info falla,
// al menos mostramos los datos que ya se tenía.
async function abrirModalManga(manga) {
    modalContenidoManga.textContent = 'Cargando información...';
    modalManga.showModal();

    try {
        const info = await getMangaInfo(manga.id);
        pintarInfoManga(info);
    } catch (error) {
        console.error('Error al obtener la información del manga:', error);
        pintarInfoManga(manga);
    }
}

/*  Lógica de carga y búsqueda */

async function cargarAnimesEnEmision() {
    mostrarEstado(estadoAnime, 'Cargando animes en emisión...');
    try {
        const animes = await getAnimesEnEmision();
        mostrarAnimes(animes);
    } catch (error) {
        console.error('Error al cargar los animes en emisión:', error);
        mostrarEstado(estadoAnime, 'No se pudieron cargar los animes. ¿Está Consumet arrancado en ' + API_BASE + '?');
    }
}

async function cargarMangasEnEmision() {
    mostrarEstado(estadoManga, 'Cargando mangas en emisión...');
    try {
        const mangas = await getMangasEnEmision();
        mostrarMangas(mangas);
    } catch (error) {
        console.error('Error al cargar los mangas en emisión:', error);
        mostrarEstado(estadoManga, 'No se pudieron cargar los mangas. ¿Está Consumet arrancado en ' + API_BASE + '?');
    }
}

async function manejarBusquedaAnime() {
    const texto = inputBusquedaAnime.value.trim();

    // Si el buscador está vacío volvemos a mostrar los de emisión
    if (!texto) {
        cargarAnimesEnEmision();
        return;
    }

    mostrarEstado(estadoAnime, `Buscando "${texto}"...`);
    listaAnime.innerHTML = '';
    try {
        const animes = await buscarAnimes(texto);
        mostrarAnimes(animes);
    } catch (error) {
        console.error('Error al buscar animes:', error);
        mostrarEstado(estadoAnime, 'Ha ocurrido un error al buscar.');
    }
}

async function manejarBusquedaManga() {
    const texto = inputBusquedaManga.value.trim();

    // Si el buscador está vacío se vuelve a mostrar los de emisión
    if (!texto) {
        cargarMangasEnEmision();
        return;
    }

    mostrarEstado(estadoManga, `Buscando "${texto}"...`);
    listaManga.innerHTML = '';
    try {
        const mangas = await buscarMangas(texto);
        mostrarMangas(mangas);
    } catch (error) {
        console.error('Error al buscar mangas:', error);
        mostrarEstado(estadoManga, 'Ha ocurrido un error al buscar.');
    }
}

/* Eventos */

botonBusquedaAnime.addEventListener('click', manejarBusquedaAnime);
inputBusquedaAnime.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') manejarBusquedaAnime();
});

botonBusquedaManga.addEventListener('click', manejarBusquedaManga);
inputBusquedaManga.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') manejarBusquedaManga();
});

modalCerrarAnime.addEventListener('click', () => modalAnime.close());
modalCerrarManga.addEventListener('click', () => modalManga.close());

// Cerrar el modal al hacer clic fuera del contenido
modalAnime.addEventListener('click', (e) => {
    if (e.target === modalAnime) modalAnime.close();
});
modalManga.addEventListener('click', (e) => {
    if (e.target === modalManga) modalManga.close();
});

// Al cargar la página mostramos los animes y mangas en emisión
cargarAnimesEnEmision();
cargarMangasEnEmision();