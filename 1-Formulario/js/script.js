// Guarda si los elementos del formulario ya se mostraron por consola,
// para no repetir el aviso aunque este bloque llegara a ejecutarse más de una vez
let elementosYaMostrados = false;

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('contactForm');
    const formDataDisplay = document.getElementById('formDataDisplay');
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

    // Muestra el resultado (éxito o error) que devuelve el backend
    function mostrarResultado(mensaje, ok) {
        formDataDisplay.textContent = mensaje;
        formDataDisplay.classList.remove('ok', 'error');
        formDataDisplay.classList.add(ok ? 'ok' : 'error');
    }

    // Botón "Enviar": valida los campos obligatorios y, si están bien,
    // envía los datos al backend de Ruby
    form.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const campos = camposRequeridos();
        const vacios = campos.filter(campo => !campo.value.trim());

        if (vacios.length > 0) {
            alert('Faltan campos por rellenar');
            vacios[0].focus();
            return;
        }

        const datos = Object.fromEntries(new FormData(form));

        try {
            const respuesta = await fetch('api/contacto', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datos)
            });
            const resultado = await respuesta.json();

            mostrarResultado(resultado.ok ? resultado.mensaje : resultado.error, resultado.ok);

            if (resultado.ok) {
                mostrarAviso('Formulario enviado');
                campos.forEach(campo => { campo.value = ''; });
            }
        } catch (error) {
            mostrarResultado('No se pudo conectar con el servidor', false);
        }
    });

    // Botón "Reset": comprueba que haya algo que resetear antes de vaciar el formulario
    form.addEventListener('reset', (evento) => {
        const conContenido = camposRequeridos().filter(campo => campo.value.trim());

        if (conContenido.length === 0) {
            evento.preventDefault();
            alert('No hay campos que resetear');
            return;
        }

        mostrarAviso('Formulario reiniciado');
        formDataDisplay.textContent = '';
        formDataDisplay.classList.remove('ok', 'error');
    });

    // Elementos del formulario mostrados por consola una única vez
    const elementosFormulario = Array.from(form.elements);
    if (!elementosYaMostrados) {
        console.log(elementosFormulario);
        elementosYaMostrados = true;
    }

    // Botón "Classic Mode": alterna entre el fondo de madera y el de papel
    const paperThemeButton = document.getElementById('paperThemeButton');
    paperThemeButton.addEventListener('click', () => {
        document.body.classList.toggle('paperTheme');
    });
});