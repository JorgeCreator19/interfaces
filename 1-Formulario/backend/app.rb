require 'sinatra'
require 'json'

# Leer los archivos del formulario una carpeta superior a esta
set :public_folder, File.expand_path('..', __dir__)

ARCHIVO = File.join(__dir__, 'form_datos.json')

# Leer el archivo JSON
def leer_datos
  File.exist?(ARCHIVO) ? JSON.parse(File.read(ARCHIVO)) : []
end

# Página principal
get '/' do
  send_file File.join(settings.public_folder, 'index.html')
end

# Recibe el formulario enviado del Javascript
post '/api/contacto' do
  content_type :json

  begin
    datos = JSON.parse(request.body.read)
  rescue JSON::ParserError
    status 400
    return { ok: false, error: 'JSON not validate' }.to_json
  end

  name       = datos['name'].to_s.strip
  apellidos  = datos['apellidos'].to_s.strip
  sexo       = datos['sexo'].to_s.strip
  email      = datos['email'].to_s.strip
  nick       = datos['nick'].to_s.strip
  comentario = datos['comentario'].to_s.strip

  email_valido = email.match?(/\A[^@\s]+@[^@\s]+\z/)

  if name.empty? || apellidos.empty? || sexo.empty? || nick.empty? || comentario.empty? || !email_valido
    status 400
    return { ok: false, error: 'Revisa los campos del formulario' }.to_json
  end

  form_datos = leer_datos
  form_datos << { nombre: name, apellidos: apellidos, sexo: sexo, email: email, nick: nick, comentario: comentario, fecha: Time.now.to_s }
  File.write(ARCHIVO, JSON.pretty_generate(form_datos))

  { ok: true, mensaje: "Gracias, #{nick}, Formulario recibido." }.to_json
end

# Para ver el archivo JSON con una URL
get '/api/form_datos' do
  content_type :json
  leer_datos.to_json
end