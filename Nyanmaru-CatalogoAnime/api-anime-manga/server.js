/**
 * Servidor de la API de anime y manga.
 * Permite a la web hacer peticiones a la API de AniList sin problemas de CORS.
 * 
 * Para usarlo:
 * cd api-anime-manga
 * npm.cmd install
 * npm.cmd start
 * 
**/
const express = require('express'); // framework web
const cors = require('cors'); // permite que la web haga peticiones a la API sin problemas de CORS
const { META } = require('@consumet/extensions'); // API de anime y manga

const app = express();
const anilist = new META.Anilist();
app.use(cors({ origin: '*' })); // permite que la web llame a la API

// Ejecuta la petición y devuelve el JSON, o un error 502 si falla
const responder = (fn) => async (req, res) => {
    try {
        res.json(await fn(req));
    } catch (error) {
        console.error(req.originalUrl, '->', error.message);
        res.status(502).json({ error: 'No se pudo obtener la información' });
    }
};

const pagina = (req) => Number(req.query.page) || 1;
const porPagina = (req) => Math.min(Number(req.query.perPage) || 20, 50);

// Listados y filtros (anime y manga). Debe ir antes de /meta/anilist/:texto
app.get('/meta/anilist/advanced-search', responder((req) => {
    const { query, type = 'ANIME', status, sort } = req.query;
    return anilist.advancedSearch(
        query, type, pagina(req), porPagina(req),
        undefined, // format
        sort ? JSON.parse(sort) : undefined,
        undefined, // genres
        undefined, // id
        undefined, // year
        status,
    );
}));

// Detalles de un anime
app.get('/meta/anilist/info/:id', responder((req) =>
    anilist.fetchAnilistInfoById(req.params.id)));

// Detalles de un manga (datos de AniList, sin lista de capítulos)
app.get('/meta/anilist-manga/info/:id', responder((req) =>
    anilist.fetchAnilistInfoById(req.params.id)));

// Búsqueda de anime por nombre
app.get('/meta/anilist/:texto', responder((req) =>
    anilist.search(req.params.texto, pagina(req), porPagina(req))));

// Obtener los enlaces de video de un episodio de anime
app.get('/meta/anilist/watch/:episodeId', responder((req) => {
    // Devuelve los enlaces de streaming de un episodio dado su ID
    return anilist.fetchEpisodeSources(req.params.episodeId);
}));

/*  MANGA: API oficial de MangaDex (https://api.mangadex.org/docs/) */
// Se habla directamente con MangaDex en vez de usar Consumet porque así:
//  - emparejamos el manga exacto con el id de AniList (MangaDex lo guarda en links.al)
//  - podemos pedir los capítulos en español o en inglés
//  - tenemos todas las versiones (grupos de traducción) de cada capítulo
const MANGADEX_API = 'https://api.mangadex.org';
const CABECERAS_MANGADEX = { 'User-Agent': 'Nyanmaru/1.0' };

// Códigos de idioma de MangaDex para cada opción de la web
const IDIOMAS = {
    es: ['es', 'es-la'], // español de España y español latino
    en: ['en'],
};

async function pedirMangaDex(ruta) {
    const respuesta = await fetch(`${MANGADEX_API}${ruta}`, { headers: CABECERAS_MANGADEX });
    if (!respuesta.ok) throw new Error(`MangaDex respondió ${respuesta.status} en ${ruta}`);
    return respuesta.json();
}

// Caché sencilla con caducidad. Solo guarda resultados correctos:
// si una petición falla, la próxima vez se vuelve a intentar.
function crearCache(minutos) {
    const datos = new Map();
    return async (clave, obtener) => {
        const guardado = datos.get(clave);
        if (guardado && guardado.caduca > Date.now()) return guardado.valor;
        const valor = await obtener();
        datos.set(clave, { valor, caduca: Date.now() + minutos * 60 * 1000 });
        return valor;
    };
}
const cacheMangas = crearCache(60);
const cacheCapitulos = crearCache(10);

// Busca en MangaDex el manga que corresponde a un id de AniList
function buscarMangaDex(anilistId) {
    return cacheMangas(anilistId, async () => {
        const info = await anilist.fetchAnilistInfoById(anilistId);
        const titulos = [info.title?.romaji, info.title?.english, info.title?.native, ...(info.synonyms || [])]
            .filter(Boolean);

        // Probamos con cada título hasta encontrar uno cuyo links.al sea nuestro id
        for (const titulo of titulos.slice(0, 4)) {
            const busqueda = await pedirMangaDex(
                `/manga?limit=20&title=${encodeURIComponent(titulo)}` +
                '&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica'
            );
            const encontrado = busqueda.data.find((m) => String(m.attributes.links?.al) === String(anilistId));
            if (encontrado) return encontrado;
        }
        return null; // MangaDex no tiene este manga
    });
}

// Todos los capítulos de un manga en los idiomas pedidos (MangaDex da 500 como máximo por petición)
async function pedirFeedCompleto(mangadexId, codigosIdioma) {
    const idiomas = codigosIdioma.map((c) => `&translatedLanguage[]=${c}`).join('');
    let todos = [];
    let offset = 0;
    let total = Infinity;

    while (offset < total) {
        const pagina = await pedirMangaDex(
            `/manga/${mangadexId}/feed?limit=500&offset=${offset}${idiomas}` +
            '&includes[]=scanlation_group&includes[]=user&order[chapter]=asc&includeExternalUrl=0' +
            '&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica'
        );
        todos = todos.concat(pagina.data);
        total = pagina.total;
        offset += 500;
    }
    return todos;
}

// Lista de capítulos. ?lang=es | en
// Devuelve { idioma, idiomasDisponibles, capitulos: [{ numero, titulo, volumen, versiones: [...] }] }
app.get('/meta/anilist-manga/chapters/:id', responder(async (req) => {
    const anilistId = req.params.id;
    const idioma = IDIOMAS[req.query.lang] ? req.query.lang : 'es';

    return cacheCapitulos(`${anilistId}-${idioma}`, async () => {
        const manga = await buscarMangaDex(anilistId);
        if (!manga) return { idioma, idiomasDisponibles: [], capitulos: [] };

        // Qué idiomas (de los nuestros) tiene este manga
        const disponibles = manga.attributes.availableTranslatedLanguages || [];
        const idiomasDisponibles = Object.keys(IDIOMAS)
            .filter((clave) => IDIOMAS[clave].some((c) => disponibles.includes(c)));

        const feed = await pedirFeedCompleto(manga.id, IDIOMAS[idioma]);

        // Agrupamos por número de capítulo: cada subida de un grupo distinto es una "versión"
        const porNumero = new Map();
        for (const cap of feed) {
            const a = cap.attributes;
            if (!a.pages) continue; // 0 páginas = solo enlaza a la web oficial
            if (!a.chapter && !a.title) continue; // Sin número de capítulo ni título
            const numero = a.chapter ?? 'Oneshot';
            if (!porNumero.has(numero)) {
                porNumero.set(numero, { numero, titulo: a.title || '', volumen: a.volume || '', versiones: [] });
            }
            // Nombre del grupo de traducción, o del usuario que lo subió si no hay grupo
            const grupo = cap.relationships.find((r) => r.type === 'scanlation_group');
            const usuario = cap.relationships.find((r) => r.type === 'user');
            porNumero.get(numero).versiones.push({
                id: cap.id,
                grupo: grupo?.attributes?.name || usuario?.attributes?.username || 'Sin grupo',
                idioma: a.translatedLanguage,
                paginas: a.pages,
                fecha: a.publishAt,
            });
        }

        const capitulos = [...porNumero.values()]
            .sort((a, b) => (parseFloat(a.numero) || 0) - (parseFloat(b.numero) || 0));

        return { idioma, idiomasDisponibles, capitulos };
    });
}));

// Páginas de un capítulo. ?calidad=data (original) | data-saver (más ligeras)
// Las URLs apuntan a nuestro propio /imagen para evitar el bloqueo de "hotlinking"
app.get('/meta/anilist-manga/read/:chapterId', responder(async (req) => {
    const calidad = req.query.calidad === 'data-saver' ? 'data-saver' : 'data';
    // at-home nos da un servidor de imágenes de MangaDex (caduca a los ~15 min, por eso no se guarda en caché)
    const servidor = await pedirMangaDex(`/at-home/server/${req.params.chapterId}`);
    const archivos = calidad === 'data' ? servidor.chapter.data : servidor.chapter.dataSaver;
    const baseProxy = `${req.protocol}://${req.get('host')}/meta/anilist-manga/imagen?url=`;

    return archivos.map((archivo, i) => ({
        page: i + 1,
        img: baseProxy + encodeURIComponent(`${servidor.baseUrl}/${calidad}/${servidor.chapter.hash}/${archivo}`),
    }));
}));

// Proxy de imágenes: el servidor descarga la imagen de MangaDex y se la pasa a la web.
// Solo acepta URLs de MangaDex para que no se pueda usar como proxy de cualquier web.
app.get('/meta/anilist-manga/imagen', async (req, res) => {
    let url;
    try {
        url = new URL(req.query.url);
    } catch {
        return res.status(400).send('URL no válida');
    }
    const permitido = url.hostname.endsWith('.mangadex.network') || url.hostname === 'uploads.mangadex.org';
    if (!permitido) return res.status(403).send('Solo se permiten imágenes de MangaDex');

    try {
        let respuesta = await fetch(url, { headers: CABECERAS_MANGADEX }).catch(() => null);
        // Si el nodo de MangaDex@Home falla, se prueba con el servidor principal de MangaDex
        if (!respuesta?.ok) {
            respuesta = await fetch(`https://uploads.mangadex.org${url.pathname}`, { headers: CABECERAS_MANGADEX });
        }
        if (!respuesta.ok) return res.status(502).send('No se pudo descargar la imagen');

        res.set('Content-Type', respuesta.headers.get('content-type') || 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=86400'); // el navegador la guarda 1 día
        res.send(Buffer.from(await respuesta.arrayBuffer()));
    } catch (error) {
        console.error('Proxy de imagen ->', error.message);
        res.status(502).send('No se pudo descargar la imagen');
    }
});

const PUERTO = process.env.PORT || 3000;
app.listen(PUERTO, () => console.log(`API alojado en -> http://localhost:${PUERTO}`));