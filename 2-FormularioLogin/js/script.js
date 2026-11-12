const seccionEmail = document.getElementById("seccion-email");
const seccionPassword = document.getElementById("seccion-password");
const seccionBienvenida = document.getElementById("seccion-bienvenida");

// Mostrar solo la sección inicial
seccionPassword.style.display = "none";
seccionBienvenida.style.display = "none";

// Sección de enviar correo
document.getElementById("form-email").addEventListener("submit", (e) => {
    e.preventDefault();
    seccionEmail.style.display = "none";
    seccionPassword.style.display = "grid";
    document.getElementById("password").focus();
});

// Sección de enviar contraseña
document.getElementById("form-password").addEventListener("submit", (e) => {
    e.preventDefault();
    seccionPassword.style.display = "none";
    seccionBienvenida.style.display = "flex";
});

// Mostrar/ocultar la contraseña
document.getElementById("show-password").addEventListener("change", (e) => {
    const input = document.getElementById("password");
    document.body.classList.toggle('mostrar-passInput');
    input.type = e.target.checked ? "text" : "password";
});