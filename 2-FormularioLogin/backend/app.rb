require 'sinatra'
require 'json'

# Leer los archivos del formulario una carpeta superior a esta
set :public_folder, File.expand_path('..', __dir__)

ARCHIVO = File.join(__dir__, 'cuentas_datos.json')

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

  email = datos['email'].to_s.strip
  password = datos['password'].to_s.strip

  email_valido = email.match?(/\A[^@\s]+@[^@\s]+\z/)

  if password.empty? || !email_valido
    status 400
    return { ok: false, error: 'Revisa los campos del formulario' }.to_json
  end

  form_datos = leer_datos
  form_datos << { email: email, password: password, fecha: Time.now.to_s }
  File.write(ARCHIVO, JSON.pretty_generate(form_datos))

  { ok: true, mensaje: "Gracias, #{email}, Formulario recibido." }.to_json
end

# Para ver el archivo JSON con una URL
get '/api/form_datos' do
  content_type :json
  leer_datos.to_json
end