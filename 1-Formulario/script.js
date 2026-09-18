document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('contactForm');
    const notification = document.getElementById('notification');
    let notificationTimer;

    // Función de mostrar un aviso con un mensaje durante 3 segundos
    function mostrarAviso(mensaje) {
        clearTimeout(notificationTimer);
        notification.textContent = mensaje;
        notification.classList.add('show');
        notificationTimer = setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    // Función que devuelve un array con los campos requeridos del formulario
    function camposRequeridos() {
        return Array.from(form.querySelectorAll('[required]'));
    }

    // Botón Submit que comprueba que los campos obligatorios estén rellenados
    form.addEventListener('submit', (evento) => {
        evento.preventDefault();

        const vacios = camposRequeridos().filter(campo => !campo.value.trim());

        if (vacios.length > 0) {
            alert('Faltan campos por rellenar');
            vacios[0].focus();
            return;
        }
        // Muestra un aviso del formulario enviado
        mostrarAviso('Formulario enviado');
    });

    // Botón Reset que comprueba que haya algo que resetear antes de vaciar el formulario
    form.addEventListener('reset', (evento) => {
        const conContenido = camposRequeridos().filter(campo => campo.value.trim());

        if (conContenido.length === 0) {
            evento.preventDefault();
            alert('No hay campos que resetear');
            return;
        }
        // Muestra un aviso del formulario se reinició
        mostrarAviso('Formulario reiniciado');
    });
});