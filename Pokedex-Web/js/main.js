const CANTIDAD = 1025;
const API_URL = "https://pokeapi.co/api/v2/pokemon";

const lista = document.getElementById("lista-pokemon");
const estado = document.getElementById("estado");

// Pide los datos de un Pokémon por su número
async function obtenerPokemon(id) {
  const respuesta = await fetch(`${API_URL}/${id}`);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar el Pokémon ${id}`);
  }
  return respuesta.json();
}

// Crea la tarjeta HTML de un Pokémon
function crearTarjeta(pokemon) {
  const tarjeta = document.createElement("li");
  tarjeta.className = "tarjeta";

  const tipos = pokemon.types
    .map((t) => `<span class="tipo ${t.type.name}">${t.type.name}</span>`)
    .join("");

  tarjeta.innerHTML = `
    <img src="${pokemon.sprites.front_default}" alt="${pokemon.name}">
    <p class="numero">#${String(pokemon.id).padStart(3, "0")}</p>
    <h2>${pokemon.name}</h2>
    <div class="tipos">${tipos}</div>
  `;

  return tarjeta;
}

// Cambia las imágenes de los Pokémon a su versión shiny
function mostrarShiny() {
  const tarjetas = lista.getElementsByTagName("li");
  for (let i = 0; i < tarjetas.length; i++) {
    const img = tarjetas[i].getElementsByTagName("img")[0];
    const id = parseInt(tarjetas[i].getElementsByClassName("numero")[0].textContent.slice(1));
    img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png`;
  }
}

// Agregar el evento al botón para mostrar los Pokémon shiny
document.getElementById("boton-shiny").addEventListener("click", mostrarShiny);

// Cambia las imágenes de los Pokémon a su versión normal
function mostrarNormal() {
  const tarjetas = lista.getElementsByTagName("li");
  for (let i = 0; i < tarjetas.length; i++) {
    const img = tarjetas[i].getElementsByTagName("img")[0];
    const id = parseInt(tarjetas[i].getElementsByClassName("numero")[0].textContent.slice(1));
    img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
  }
}

// Agregar el evento al botón para mostrar los Pokémon normales
document.getElementById("boton-shiny").addEventListener("dblclick", mostrarNormal);

// Filtra los Pokémon por nombre
function filtrarPokemons() {
  const input = document.getElementById("input-busqueda");
  const filtro = input.value.toLowerCase();
  const tarjetas = lista.getElementsByTagName("li");

  for (let i = 0; i < tarjetas.length; i++) {
    const nombre = tarjetas[i].getElementsByTagName("h2")[0].textContent.toLowerCase();
    if (nombre.includes(filtro)) {
      tarjetas[i].style.display = "";
    } else {
      tarjetas[i].style.display = "none";
    }
  }
}

// Agregar el evento de búsqueda al input para filtrar al presionar Enter
document.getElementById("input-busqueda").addEventListener("keypress", function (event) {
  if (event.key === "Enter") {
    filtrarPokemons();
  }
});

// Agregar el evento de búsqueda al botón
document.getElementById("boton-busqueda").addEventListener("click", filtrarPokemons);

// Carga los Pokémon y los muestra en orden
async function cargarPokedex() {
  try {
    const peticiones = [];
    for (let id = 1; id <= CANTIDAD; id++) {
      peticiones.push(obtenerPokemon(id));
    }

    const pokemons = await Promise.all(peticiones);
    pokemons.forEach((pokemon) => lista.appendChild(crearTarjeta(pokemon)));
    estado.remove();
  } catch (error) {
    estado.textContent = "Error al cargar los Pokémon. Inténtalo de nuevo más tarde.";
    console.error(error);
  }
}
cargarPokedex();

// Calcular las debilidades de un Pokémon a partir de sus tipos.
// Para cada tipo atacante se multiplica el daño recibido por cada uno de los tipos del Pokémon
// (x2, x0.5 o x0) y se queda con los que hacen más de x1.
async function obtenerDebilidades(tipos) {
  const multiplicadores = {};

  for (const t of tipos) {
    const respuesta = await fetch(t.type.url);
    const datosTipo = await respuesta.json();
    const relaciones = datosTipo.damage_relations;

    relaciones.double_damage_from.forEach((d) => {
      multiplicadores[d.name] = (multiplicadores[d.name] ?? 1) * 2;
    });
    relaciones.half_damage_from.forEach((d) => {
      multiplicadores[d.name] = (multiplicadores[d.name] ?? 1) * 0.5;
    });
    relaciones.no_damage_from.forEach((d) => {
      multiplicadores[d.name] = 0;
    });
  }

  return Object.entries(multiplicadores)
    .filter(([, valor]) => valor > 1)
    .map(([nombre, valor]) => ({ nombre, valor }));
}

// Devuelve el texto con lo que necesita un Pokémon para evolucionar.
// Si evoluciona por nivel devuelve "Lvl X"; si no (piedra, intercambio, amistad...) devuelve el método.
function obtenerRequisitoEvolucion(detalle) {
  // El primer Pokémon de la cadena no tiene detalles: empieza en nivel 1
  if (!detalle) return "Lvl 1";

  if (detalle.min_level) return `Lvl ${detalle.min_level}`;
  if (detalle.item) return detalle.item.name.replace(/-/g, " ");
  if (detalle.trigger.name === "trade") return "Intercambio";
  if (detalle.min_happiness) return "Amistad";
  if (detalle.known_move) return `Mov. ${detalle.known_move.name.replace(/-/g, " ")}`;

  return detalle.trigger.name.replace(/-/g, " ");
}

// Ventana que muestra la información detallada del Pokémon al hacer clic en su tarjeta
const modal = document.getElementById("modal-pokemon");
const modalContenido = document.getElementById("modal-contenido");

lista.addEventListener("click", async (event) => {
  const tarjeta = event.target.closest(".tarjeta");
  if (!tarjeta) return;

  const id = parseInt(tarjeta.getElementsByClassName("numero")[0].textContent.slice(1));

  modalContenido.innerHTML = "<p>Cargando...</p>";
  modal.showModal();

  try {
    const pokemon = await obtenerPokemon(id);

    const debilidades = await obtenerDebilidades(pokemon.types);

    const descripciones = await fetch(pokemon.species.url)
      .then((res) => res.json())
      .then((data) => data.flavor_text_entries.filter((entry) => entry.language.name === "es"));

    const tipos = pokemon.types
      .map((t) => `<span class="tipo ${t.type.name}">${t.type.name}</span>`)
      .join("");

    const habilidades = pokemon.abilities.map((a) => a.ability.name).join(", ");

    const listaDebilidades = debilidades
      .map((d) => `<span class="tipo ${d.nombre}">${d.nombre} x${d.valor}</span>`)
      .join("");

    const stats = pokemon.stats
      .map((s) => `<li><span>${s.stat.name}</span><strong>${s.base_stat}</strong></li>`)
      .join("");
      
    const totalStats = pokemon.stats.reduce((sum, s) => sum + s.base_stat, 0);

    const evoluciones = await fetch(pokemon.species.url)
      .then((res) => res.json())
      .then((data) => fetch(data.evolution_chain.url))
      .then((res) => res.json())
      .then((data) => {
        const evoluciones = [];
        let current = data.chain;

        while (current) {
          evoluciones.push({
            nombre: current.species.name,
            requisito: obtenerRequisitoEvolucion(current.evolution_details[0]),
          });
          current = current.evolves_to[0];
        }

        return evoluciones;
      });

      // Mostrar las evoluciones en el modal con el nivel que se necesita para la evolución
      const evolucionesTexto = evoluciones
        .map((e) => `<span class="nivel">${e.requisito}</span> ${e.nombre}`)
        .join(' <span class="flecha">➡️</span> ');

    modalContenido.innerHTML = `
      <img src="${tarjeta.querySelector("img").src}" alt="${pokemon.name}">
      <p class="numero">#${String(pokemon.id).padStart(3, "0")}</p>
      <h2>${pokemon.name}</h2>
      <h3>Descripción</h3>
      <p class="descripcion">${descripciones.length > 0 ? descripciones[0].flavor_text.replace(/\n|\f/g, " ") : "No hay descripción disponible."}</p>
      <hr class="separador">
      <p><strong>Altura:</strong> ${pokemon.height / 10} m | <strong>Peso:</strong> ${pokemon.weight / 10} kg</p>
      <hr class="separador">
      <h3>Tipos</h3>
      <div class="tipos">${tipos}</div>
      <hr class="separador">
      <h3>Habilidades</h3>
      <p class="habilidades">${habilidades}</p>
      <hr class="separador">
      <h3>Debilidades</h3>
      <div class="tipos debilidades">${listaDebilidades}</div>
      <hr class="separador">
      <h3>Evoluciones</h3>
      <p class="evoluciones">${evolucionesTexto}</p>
      <hr class="separador">
      <h3>Stats base</h3>
      <ul class="stats">${stats}</ul>
      <p class="total-stats">Total stats: <strong>${totalStats}</strong></p>
    `;
  } catch (error) {
    modalContenido.innerHTML = "<p>No se pudo cargar la información del Pokémon.</p>";
    console.error(error);
  }
});

// Cerrar el modal con el botón o haciendo clic fuera de él
document.getElementById("modal-cerrar").addEventListener("click", () => modal.close());
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.close();
});