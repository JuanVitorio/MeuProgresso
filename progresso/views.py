"""API JSON do app. Sem login: o app é local e só atende neste computador."""
import json
from datetime import date as Date
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .models import Diario, Meta, Midia, Perfil, Registro

NUMS = ['weight', 'waist', 'hip', 'chest', 'arm', 'thigh', 'fat', 'train']
MAX_MIDIA = 32 * 1024 * 1024
TIPOS = {'image/jpeg': 'image', 'video/mp4': 'video', 'video/webm': 'video'}
EXT = {'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/webm': 'webm'}


class Erro(Exception):
    def __init__(self, msg, status=400):
        self.msg, self.status = msg, status


def api(view):
    """Corpo JSON -> request.json; Erro/ValidationError -> resposta 4xx em português."""
    def inner(request, *a, **kw):
        try:
            if request.method in ('PUT', 'POST') and request.content_type == 'application/json':
                try:
                    request.json = json.loads(request.body or b'{}')
                except ValueError:
                    raise Erro('JSON inválido.')
                if not isinstance(request.json, dict):
                    raise Erro('JSON inválido.')
            return view(request, *a, **kw)
        except Erro as e:
            return JsonResponse({'erro': e.msg}, status=e.status)
        except ValidationError as e:
            return JsonResponse({'erro': 'Confira os valores enviados.', 'campos': e.message_dict if hasattr(e, 'error_dict') else None}, status=400)
    inner.__name__ = view.__name__
    return inner


def _data(s):
    try:
        return Date.fromisoformat(s)
    except (TypeError, ValueError):
        raise Erro('Data inválida.')


def _dec(v, campo):
    if v is None or v == '':
        return None
    try:
        d = Decimal(str(v))
    except InvalidOperation:
        raise Erro(f'Valor inválido: {campo}.')
    if not d.is_finite():
        raise Erro(f'Valor inválido: {campo}.')
    return d


def _f(v):
    return None if v is None else float(v)


def _midia_json(m):
    return {'id': str(m.id), 'kind': m.kind, 'url': m.file.url}


def _registro_json(r):
    o = {'date': r.date.isoformat(), 'note': r.note or '', 'fat_estimated': bool(r.fat_estimated and r.fat is not None)}
    for k in NUMS:
        o[k] = _f(getattr(r, k))
    o['media'] = [_midia_json(m) for m in r.media.all()]
    return o


@ensure_csrf_cookie
def index(request):
    return render(request, 'progresso/index.html')


def _limpar_soltas():
    """Apaga mídias soltas há mais de 1 dia (enviadas e nunca salvas, ou excluídas)."""
    for m in Midia.objects.filter(registro__isnull=True, criado_em__lt=timezone.now() - timedelta(days=1)):
        m.file.delete(save=False)
        m.delete()


@require_http_methods(['GET'])
@api
def dados(request):
    _limpar_soltas()
    meta = Meta.objects.filter(pk=1).first()
    goal = None
    if meta:
        goal = {'goal': _f(meta.goal), 'date': meta.date.isoformat()}
        if meta.height is not None:
            goal['height'] = _f(meta.height)
    perfil = Perfil.objects.filter(pk=1).first()
    return JsonResponse({
        'profile': {'sex': perfil.sex, 'height': _f(perfil.height), 'birth': perfil.birth_date.isoformat()} if perfil else None,
        'checkins': [_registro_json(r) for r in Registro.objects.prefetch_related('media')],
        'diary': [{'id': str(d.id), 'date': d.date.isoformat(), 'text': d.text} for d in Diario.objects.all()],
        'goal': goal,
    })


@require_http_methods(['PUT', 'DELETE'])
@api
def registro(request, data):
    dia = _data(data)
    if request.method == 'DELETE':
        # As mídias ficam soltas (SET_NULL): dá para desfazer; o app apaga depois.
        Registro.objects.filter(date=dia).delete()
        return JsonResponse({'ok': True})
    j = request.json
    if dia > Date.today() + timedelta(days=1):
        raise Erro('A data não pode ser no futuro.')
    ids = j.get('media') or []
    if not isinstance(ids, list) or len(ids) > 40:
        raise Erro('Lista de arquivos inválida.')
    with transaction.atomic():
        r = Registro.objects.filter(date=dia).first() or Registro(date=dia)
        for k in NUMS:
            setattr(r, k, _dec(j.get(k), k))
        if r.weight is None:
            raise Erro('Informe o peso.')
        if r.train is not None and r.train != int(r.train):
            raise Erro('Treinos precisa ser um número inteiro.')
        r.fat_estimated = bool(j.get('fat_estimated')) and r.fat is not None
        r.note = str(j.get('note') or '')
        r.full_clean()
        r.save()
        try:
            midias = list(Midia.objects.filter(id__in=ids))
        except (ValueError, ValidationError):
            raise Erro('Lista de arquivos inválida.')
        if len(midias) != len(set(ids)):
            raise Erro('Algum arquivo não existe mais. Envie de novo.')
        Midia.objects.filter(registro=r).exclude(id__in=ids).update(registro=None)
        Midia.objects.filter(id__in=ids).update(registro=r)
    r = Registro.objects.prefetch_related('media').get(pk=r.pk)
    return JsonResponse(_registro_json(r))


@require_http_methods(['POST'])
@api
def midia_enviar(request):
    f = request.FILES.get('file')
    if not f:
        raise Erro('Nenhum arquivo enviado.')
    tipo = f.content_type
    if tipo not in TIPOS:
        raise Erro('Formato não aceito. Use foto JPG ou vídeo MP4/WebM.')
    if f.size > MAX_MIDIA:
        raise Erro('O arquivo passa de 32 MB.', 413)
    cab = f.read(12)
    f.seek(0)
    ok = (cab[:3] == b'\xff\xd8\xff') if tipo == 'image/jpeg' else \
         (cab[4:8] == b'ftyp') if tipo == 'video/mp4' else (cab[:4] == b'\x1a\x45\xdf\xa3')
    if not ok:
        raise Erro('O conteúdo do arquivo não bate com o formato.')
    f.name = f'arquivo.{EXT[tipo]}'
    m = Midia.objects.create(kind=TIPOS[tipo], file=f)
    return JsonResponse(_midia_json(m), status=201)


@require_http_methods(['DELETE'])
@api
def midia_apagar(request, pk):
    m = Midia.objects.filter(pk=pk).first()
    if m:
        m.file.delete(save=False)
        m.delete()
    return JsonResponse({'ok': True})


@require_http_methods(['PUT', 'DELETE'])
@api
def diario(request, pk):
    if request.method == 'DELETE':
        Diario.objects.filter(pk=pk).delete()
        return JsonResponse({'ok': True})
    j = request.json
    d = Diario.objects.filter(pk=pk).first() or Diario(pk=pk)
    d.date = _data(j.get('date'))
    d.text = str(j.get('text') or '').strip()
    if not d.text:
        raise Erro('Escreva algo antes de salvar.')
    d.full_clean()
    d.save()
    return JsonResponse({'ok': True})


@require_http_methods(['PUT'])
@api
def meta(request):
    j = request.json
    m = Meta.objects.filter(pk=1).first() or Meta(pk=1)
    m.goal = _dec(j.get('goal'), 'meta')
    m.height = _dec(j.get('height'), 'altura')
    m.date = _data(j.get('date'))
    if m.goal is None:
        raise Erro('Informe o peso desejado.')
    m.full_clean()
    m.save()
    return JsonResponse({'ok': True})


@require_http_methods(['PUT'])
@api
def perfil(request):
    j = request.json
    p = Perfil.objects.filter(pk=1).first() or Perfil(pk=1)
    p.sex = str(j.get('sex') or '')
    if p.sex not in ('M', 'F'):
        raise Erro('Escolha o sexo.')
    p.height = _dec(j.get('height'), 'altura')
    if p.height is None:
        raise Erro('Informe a altura.')
    p.birth_date = _data(j.get('birth'))
    hoje = Date.today()
    idade = hoje.year - p.birth_date.year - ((hoje.month, hoje.day) < (p.birth_date.month, p.birth_date.day))
    if not 10 <= idade <= 120:
        raise Erro('Confira a data de nascimento.')
    p.full_clean()
    p.save()
    return JsonResponse({'ok': True})
