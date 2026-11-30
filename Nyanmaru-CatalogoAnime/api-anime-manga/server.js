/**
 * Servidor de la API de anime y manga.
 * Permite a la web hacer peticiones a la API de AniList sin problemas de CORS.
 * 
 * Para usarlo:
 * cd mi-api-anime
 * npm.cmd install
 * npm.cmd start
 * 
**/
const express = require('express'); // framework web
const cors = require('cors'); // permite que la web haga peticiones a la API sin problemas de CORS
const { META } = require('@consumet/extensions'); // API de anime y manga

const app = express();
const anilist = new META.Anilist();
app.use(cors()); // permite que la web llame a la API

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
app.get('/meta/anilist/data/:id', responder((req) =>
    anilist.fetchAnilistInfoById(req.params.id)));

// Detalles de un manga (datos de AniList, sin lista de capítulos)
app.get('/meta/anilist-manga/info/:id', responder((req) =>
    anilist.fetchAnilistInfoById(req.params.id)));

// Búsqueda de anime por nombre
app.get('/meta/anilist/:texto', responder((req) =>
    anilist.search(req.params.texto, pagina(req), porPagina(req))));

app.listen(3000, () => console.log('API alojado en -> http://localhost:3000'));