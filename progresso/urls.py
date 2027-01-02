from django.urls import path

from . import views

urlpatterns = [
    path('', views.index, name='index'),
    path('api/dados/', views.dados),
    path('api/registros/<str:data>/', views.registro),
    path('api/midia/', views.midia_enviar),
    path('api/midia/<uuid:pk>/', views.midia_apagar),
    path('api/diario/<uuid:pk>/', views.diario),
    path('api/meta/', views.meta),
    path('api/perfil/', views.perfil),
]
