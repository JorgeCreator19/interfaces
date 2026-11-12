// Lista de canciones
const canciones = [
    {   titulo: "Tak Ingin Usai", 
        artista: "Keisya Levronka", 
        portada: "",
        audio: ""
    },
    {   titulo: "Bisa Tanpamu", 
        artista: "Andmesh", 
        portada: "",
        audio: ""
    },
    {   titulo: "Tutur Batin", 
        artista: "Yura Yunita", 
        portada: "",
        audio: ""
    },
    { titulo: "Pergi Tak Meninggalkan", 
        artista: "Ekhsan", 
        portada: "",
        audio: ""
    },
    {   titulo: "Himmno de España", 
        artista: "Manuel de Espinosa", 
        portada: "assets/Himno-Nacional-de-España-cover.jpg",
        audio: "audio/Himno-Nacional-de-España.mp3"
    },
    {   titulo: "Paquito el Chocolatero",   
        artista: "King Africa", 
        portada: "assets/Paquito-el-chocolatero-cover.jpg", 
        audio: "audio/King-Africa-Paquito el chocolatero.mp3" 
    },
    {
        titulo: "Cara al sol",
        artista: "Francisco Franco",
        portada: "",
        audio:""
    }
];

const ICONO_PLAY = "—";
const ICONO_PAUSA = "⏸";

const lista = document.getElementById("song-list");
const portada = document.querySelector(".album-art img");

// Un único reproductor de audio para todas las canciones
const audio = new Audio();

// Índice de la canción que está sonando
let actual = -1;

function pintarCanciones() {
    lista.innerHTML = "";

    canciones.forEach((cancion, indice) => {
        const sonando = indice === actual;

        const li = document.createElement("li");
        li.className = sonando ? "song active" : "song";

        const info = document.createElement("div");
        info.className = "song-info";

        const titulo = document.createElement("h2");
        titulo.className = "song-title";
        titulo.textContent = cancion.titulo;

        const artista = document.createElement("p");
        artista.className = "song-artist";
        artista.textContent = cancion.artista;

        info.append(titulo, artista);

        const boton = document.createElement("button");
        boton.className = "round-button play-button";
        boton.textContent = sonando ? ICONO_PAUSA : ICONO_PLAY;
        boton.setAttribute("aria-label", sonando ? "Pausar" : "Reproducir");
        boton.addEventListener("click", () => seleccionarCancion(indice));

        li.append(info, boton);
        lista.appendChild(li);
    });

    if (actual >= 0) {
        portada.src = canciones[actual].portada;
        portada.alt = `Portada de ${canciones[actual].titulo}`;
    }
}

// Funcion para hacer que se escuche la canción seleccionada
function reproducirCancion(indice) {
    const cancion = canciones[indice];

    // Solo se cambia el archivo si es otra canción
    if (!audio.src.endsWith(encodeURI(cancion.audio))) {
        audio.src = cancion.audio;
    }
    audio.play();
}

// Funcion para pausar la canción
function pausarCancion() {
    audio.pause();
}

// Funcion para seleccionar si se pausa la canción
function seleccionarCancion(indice) {
    // Las canciones sin archivo de audio no hacen nada
    if (!canciones[indice].audio) {
        console.warn(`"${canciones[indice].titulo}" no tiene audio todavía`);
        return;
    }

    if (indice === actual) {
        pausarCancion();
        actual = -1;
    } else {
        reproducirCancion(indice);
        actual = indice;
    }
    pintarCanciones();
}

// Cuando la canción termina, se quita la marca de "sonando"
audio.addEventListener("ended", () => {
    actual = -1;
    pintarCanciones();
});

pintarCanciones();