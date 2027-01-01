import uuid

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


def _num(lo, hi, casas=2, digitos=6):
    return dict(
        max_digits=digitos, decimal_places=casas, null=True, blank=True,
        validators=[MinValueValidator(lo), MaxValueValidator(hi)],
    )


class Registro(models.Model):
    """Registro semanal: uma linha por data."""
    date = models.DateField('data', unique=True)
    weight = models.DecimalField('peso (kg)', max_digits=6, decimal_places=2,
                                 validators=[MinValueValidator(30), MaxValueValidator(300)])
    waist = models.DecimalField('cintura (cm)', **_num(15, 250))
    hip = models.DecimalField('quadril (cm)', **_num(15, 250))
    chest = models.DecimalField('peito (cm)', **_num(15, 250))
    arm = models.DecimalField('braço (cm)', **_num(15, 250))
    thigh = models.DecimalField('coxa (cm)', **_num(15, 250))
    fat = models.DecimalField('gordura (%)', **_num(3, 70, digitos=5))
    fat_estimated = models.BooleanField('gordura estimada pelo app', default=False)
    train = models.PositiveSmallIntegerField('treinos', null=True, blank=True,
                                             validators=[MaxValueValidator(21)])
    note = models.TextField('como foi a semana', blank=True, max_length=5000)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['date']
        verbose_name = 'registro semanal'
        verbose_name_plural = 'registros semanais'

    def __str__(self):
        return f'{self.date} · {self.weight} kg'


def _caminho_midia(instance, filename):
    ext = filename.rsplit('.', 1)[-1].lower()
    return f'fotos/{uuid.uuid4().hex}.{ext}'


class Midia(models.Model):
    """Foto ou vídeo. Sem registro (registro=None) = solto, ainda não salvo ou excluído."""
    KINDS = [('image', 'Foto'), ('video', 'Vídeo')]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    registro = models.ForeignKey(Registro, null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name='media')
    kind = models.CharField(max_length=5, choices=KINDS)
    file = models.FileField(upload_to=_caminho_midia)
    criado_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['criado_em']

    def __str__(self):
        return f'{self.kind} {self.id}'


class Diario(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    date = models.DateField('data')
    text = models.TextField('texto', max_length=5000)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-date', '-criado_em']
        verbose_name = 'entrada do diário'
        verbose_name_plural = 'diário'


class Meta(models.Model):
    """Meta de peso. Só existe uma linha (pk=1)."""
    goal = models.DecimalField('peso desejado (kg)', max_digits=6, decimal_places=2,
                               validators=[MinValueValidator(30), MaxValueValidator(300)])
    date = models.DateField('data alvo')
    height = models.DecimalField('altura (cm)', max_digits=5, decimal_places=1, null=True, blank=True,
                                 validators=[MinValueValidator(100), MaxValueValidator(250)])

    class Meta:
        verbose_name = 'meta'
        verbose_name_plural = 'meta'


class Perfil(models.Model):
    """Dados físicos do usuário, usados para estimar o % de gordura. Só existe uma linha (pk=1)."""
    SEXOS = [('M', 'Masculino'), ('F', 'Feminino')]
    sex = models.CharField('sexo', max_length=1, choices=SEXOS)
    height = models.DecimalField('altura (cm)', max_digits=5, decimal_places=1,
                                 validators=[MinValueValidator(100), MaxValueValidator(250)])
    birth_date = models.DateField('data de nascimento')

    class Meta:
        verbose_name = 'perfil'
        verbose_name_plural = 'perfil'
