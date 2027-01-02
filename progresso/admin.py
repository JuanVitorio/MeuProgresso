from django.contrib import admin

from .models import Diario, Meta, Midia, Perfil, Registro

admin.site.register(Registro)
admin.site.register(Midia)
admin.site.register(Diario)
admin.site.register(Meta)
admin.site.register(Perfil)
