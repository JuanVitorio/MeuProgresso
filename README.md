# Meu progresso

App **local e pessoal** para acompanhar **peso, medidas, fotos e vídeos e um diário**, semana a semana.

- **Django** (com o **SQLite** que ele já traz) guarda tudo no seu computador.
- Front-end em HTML, CSS e JavaScript puros, sem build.
- Sem login: o app só atende neste computador (`localhost`). **Não o exponha para a rede.**

## Como rodar

Precisa do Python 3.10+.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Abra <http://127.0.0.1:8000>. Nas próximas vezes, basta ativar o `.venv` e rodar o `runserver`.

## Onde ficam seus dados

| O quê | Onde | No git? |
| --- | --- | --- |
| Registros, diário e meta | `db.sqlite3` | não (`.gitignore`) |
| Fotos e vídeos | pasta `media/` | não (`.gitignore`) |
| Chave secreta do Django | `.secret_key` (criada sozinha) | não (`.gitignore`) |

Este repositório é público: **nunca** remova essas linhas do `.gitignore`.

### Backup
Copie o `db.sqlite3` e a pasta `media/` para um lugar seguro (um HD externo ou uma nuvem privada). Para restaurar, coloque os dois de volta na raiz do projeto.

## Estrutura

```
manage.py
config/                          configurações do Django
progresso/models.py              Registro, Midia, Diario, Meta
progresso/views.py               API JSON (/api/...)
progresso/templates/progresso/   index.html
progresso/static/progresso/      css/style.css e js/ (main, app, store)
```

## Limites

- Fotos são reduzidas no navegador (1600 px, JPEG). Vídeos: MP4 ou WebM, até 32 MB cada. O servidor confere tipo, tamanho e o conteúdo do arquivo.
- Fotos e vídeos excluídos ou enviados e não salvos ficam "soltos" por até 1 dia (para o Desfazer) e depois são apagados sozinhos.
- Quer olhar ou editar os dados à mão? `python manage.py createsuperuser` e acesse `/admin/`.
