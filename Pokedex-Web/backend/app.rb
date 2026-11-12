require 'sinatra'
require 'json'

# Leer los archivos del formulario una carpeta superior a esta
set :public_folder, File.expand_path('..', __dir__)

# Leer el archivo JSON
def leer_datos
  File.exist?(ARCHIVO) ? JSON.parse(File.read(ARCHIVO)) : []
end

# Página principal
get '/' do
  send_file File.join(settings.public_folder, 'index.html')
end