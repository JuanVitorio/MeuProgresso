# Meu progresso

App **local e pessoal** para acompanhar **peso, medidas, fotos e vÃ­deos e um diÃ¡rio**, semana a semana.

- **Django** (com o **SQLite** que ele jÃ¡ traz) guarda tudo no seu computador.
- Front-end em HTML, CSS e JavaScript puros, sem build.
- Sem login: o app sÃ³ atende neste computador (`localhost`). **NÃ£o o exponha para a rede.**

## Como rodar

Precisa do Python 3.10+.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Abra <http://127.0.0.1:8000>. Nas prÃ³ximas vezes, basta ativar o `.venv` e rodar o `runserver`.

## Onde ficam seus dados

| O quÃª | Onde | No git? |
| --- | --- | --- |
| Registros, diÃ¡rio e meta | `db.sqlite3` | nÃ£o (`.gitignore`) |
| Fotos e vÃ­deos | pasta `media/` | nÃ£o (`.gitignore`) |
| Chave secreta do Django | `.secret_key` (criada sozinha) | nÃ£o (`.gitignore`) |

Este repositÃ³rio Ã© pÃºblico: **nunca** remova essas linhas do `.gitignore`.

### Backup
Copie o `db.sqlite3` e a pasta `media/` para um lugar seguro (um HD externo ou uma nuvem privada). Para restaurar, coloque os dois de volta na raiz do projeto.

## Perfil e estimativa de gordura

O percentual de gordura é **opcional** no registro. Se você não tem como medir, preencha o **Meu perfil** (menu: sexo, altura e data de nascimento) e o app sugere uma estimativa a cada registro:

- **Fórmulas:** Deurenberg (IMC, idade e sexo) e, se você informar a cintura, a média com o RFM (altura e cintura). Só para maiores de 18 anos.
- **É uma referência, não uma medição.** O valor sugerido aparece no campo, marcado como estimado (`~21%` nas telas), e você pode alterar ou apagar. Se digitar outro valor, ele passa a valer como informado por você.
- O perfil pode ser editado quando quiser. As estimativas já salvas não mudam sozinhas; mudam se você reabrir e salvar o registro.
- Os dados do perfil ficam só no seu `db.sqlite3`.
## Estrutura

```
manage.py
config/                          configuraÃ§Ãµes do Django
progresso/models.py              Registro, Midia, Diario, Meta
progresso/views.py               API JSON (/api/...)
progresso/templates/progresso/   index.html
progresso/static/progresso/      css/style.css e js/ (main, app, store)
```

## Limites

- Fotos sÃ£o reduzidas no navegador (1600 px, JPEG). VÃ­deos: MP4 ou WebM, atÃ© 32 MB cada. O servidor confere tipo, tamanho e o conteÃºdo do arquivo.
- Fotos e vÃ­deos excluÃ­dos ou enviados e nÃ£o salvos ficam "soltos" por atÃ© 1 dia (para o Desfazer) e depois sÃ£o apagados sozinhos.
- Quer olhar ou editar os dados Ã  mÃ£o? `python manage.py createsuperuser` e acesse `/admin/`.
