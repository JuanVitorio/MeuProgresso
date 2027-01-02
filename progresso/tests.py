import json
import shutil
import tempfile
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

from .models import Diario, Midia, Registro

JPEG = b'\xff\xd8\xff\xe0' + b'0' * 100
MP4 = b'\x00\x00\x00\x18ftypmp42' + b'0' * 100
TMP = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TMP)
class ApiTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP, ignore_errors=True)

    def put(self, url, dados):
        return self.client.put(url, json.dumps(dados), content_type='application/json')

    def enviar(self, conteudo=JPEG, nome='a.jpg', tipo='image/jpeg'):
        return self.client.post('/api/midia/', {'file': SimpleUploadedFile(nome, conteudo, content_type=tipo)})

    def test_index_e_dados_vazios(self):
        self.assertEqual(self.client.get('/').status_code, 200)
        d = self.client.get('/api/dados/').json()
        self.assertEqual(d, {'profile': None, 'checkins': [], 'diary': [], 'goal': None})

    def test_registro_criar_editar_limpar_campo_e_excluir(self):
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'waist': 90, 'train': 3, 'note': 'oi'})
        self.assertEqual(r.status_code, 200, r.content)
        r = self.put('/api/registros/2026-12-01/', {'weight': '79,5'.replace(',', '.'), 'waist': None})
        self.assertEqual(r.json()['waist'], None)
        self.assertEqual(Registro.objects.count(), 1)
        self.assertEqual(float(Registro.objects.get().weight), 79.5)
        self.assertEqual(self.client.delete('/api/registros/2026-12-01/').status_code, 200)
        self.assertEqual(Registro.objects.count(), 0)

    def test_validacoes(self):
        for dados in ({'weight': 10}, {'weight': 80, 'waist': 5}, {'weight': 80, 'train': 2.5},
                      {'weight': 80, 'fat': 90}, {'waist': 80}, {'weight': 'abc'}):
            self.assertEqual(self.put('/api/registros/2026-12-01/', dados).status_code, 400, dados)
        self.assertEqual(self.put('/api/registros/ontem/', {'weight': 80}).status_code, 400)
        self.assertEqual(self.put('/api/registros/2999-01-01/', {'weight': 80}).status_code, 400)
        self.assertEqual(Registro.objects.count(), 0)

    def test_upload_anexar_desanexar_e_desfazer(self):
        a, b = self.enviar().json(), self.enviar(MP4, 'v.mp4', 'video/mp4').json()
        self.assertEqual((a['kind'], b['kind']), ('image', 'video'))
        self.assertTrue(Path(TMP, a['url'].split('/media/')[1]).exists())
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'media': [a['id'], b['id']]}).json()
        self.assertEqual(len(r['media']), 2)
        # remover uma foto do registro: fica solta, o arquivo continua (dá para desfazer)
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'media': [b['id']]}).json()
        self.assertEqual(len(r['media']), 1)
        self.assertIsNone(Midia.objects.get(pk=a['id']).registro)
        # excluir o registro solta a mídia; salvar de novo com os ids reanexa
        self.client.delete('/api/registros/2026-12-01/')
        self.assertEqual(Midia.objects.filter(registro__isnull=True).count(), 2)
        r = self.put('/api/registros/2026-12-02/', {'weight': 80, 'media': [a['id'], b['id']]}).json()
        self.assertEqual(len(r['media']), 2)
        # apagar de vez remove o arquivo
        self.client.delete(f"/api/midia/{a['id']}/")
        self.assertFalse(Path(TMP, a['url'].split('/media/')[1]).exists())

    def test_upload_recusa_conteudo_ruim(self):
        self.assertEqual(self.enviar(b'MZ' + b'0' * 50, 'x.jpg', 'image/jpeg').status_code, 400)  # não é jpeg
        self.assertEqual(self.enviar(JPEG, 'x.png', 'image/png').status_code, 400)  # tipo não aceito
        self.assertEqual(self.enviar(b'0' * 50, 'x.avi', 'video/x-msvideo').status_code, 400)
        grande = MP4 + b'0' * (32 * 1024 * 1024)
        self.assertEqual(self.enviar(grande, 'v.mp4', 'video/mp4').status_code, 413)
        self.assertEqual(Midia.objects.count(), 0)

    def test_anexar_arquivo_inexistente(self):
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'media': ['00000000-0000-0000-0000-000000000000']})
        self.assertEqual(r.status_code, 400)
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'media': ['lixo']})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Registro.objects.count(), 0)  # transação desfeita

    def test_diario_e_meta(self):
        i = '11111111-1111-1111-1111-111111111111'
        self.assertEqual(self.put(f'/api/diario/{i}/', {'date': '2026-12-01', 'text': '  comi bem '}).status_code, 200)
        self.assertEqual(self.put(f'/api/diario/{i}/', {'date': '2026-12-01', 'text': 'editado'}).status_code, 200)
        self.assertEqual(Diario.objects.count(), 1)
        self.assertEqual(self.put(f'/api/diario/{i}/', {'date': '2026-12-01', 'text': '  '}).status_code, 400)
        self.assertEqual(self.put('/api/meta/', {'goal': 72, 'date': '2027-03-01'}).status_code, 200)
        self.assertEqual(self.put('/api/meta/', {'goal': 70, 'date': '2027-04-01', 'height': 175}).status_code, 200)
        g = self.client.get('/api/dados/').json()['goal']
        self.assertEqual(g, {'goal': 70.0, 'date': '2027-04-01', 'height': 175.0})
        self.assertEqual(self.client.delete(f'/api/diario/{i}/').status_code, 200)

    def test_csrf_e_host(self):
        c = Client(enforce_csrf_checks=True)
        r = c.put('/api/meta/', json.dumps({'goal': 70, 'date': '2027-04-01'}), content_type='application/json')
        self.assertEqual(r.status_code, 403)
        r = self.client.get('/api/dados/', HTTP_HOST='evil.example.com')
        self.assertEqual(r.status_code, 400)


class PerfilTests(TestCase):
    def put(self, url, dados):
        return self.client.put(url, json.dumps(dados), content_type='application/json')

    def test_perfil_salvar_editar_e_ler(self):
        self.assertIsNone(self.client.get('/api/dados/').json()['profile'])
        r = self.put('/api/perfil/', {'sex': 'M', 'height': 180, 'birth': '1995-05-10'})
        self.assertEqual(r.status_code, 200, r.content)
        self.put('/api/perfil/', {'sex': 'F', 'height': '165.5', 'birth': '1995-05-10'})
        self.assertEqual(self.client.get('/api/dados/').json()['profile'],
                         {'sex': 'F', 'height': 165.5, 'birth': '1995-05-10'})

    def test_perfil_validacoes(self):
        ok = {'sex': 'M', 'height': 180, 'birth': '1995-05-10'}
        for ruim in ({**ok, 'sex': ''}, {**ok, 'sex': 'X'}, {**ok, 'height': 50}, {**ok, 'height': None},
                     {**ok, 'birth': '2999-01-01'}, {**ok, 'birth': '2024-01-01'}, {**ok, 'birth': 'abc'}):
            self.assertEqual(self.put('/api/perfil/', ruim).status_code, 400, ruim)

    def test_gordura_opcional_e_marcada_como_estimada(self):
        # sem gordura: salva normalmente
        r = self.put('/api/registros/2026-12-01/', {'weight': 80}).json()
        self.assertIsNone(r['fat']); self.assertFalse(r['fat_estimated'])
        # estimada
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'fat': 22.5, 'fat_estimated': True}).json()
        self.assertEqual((r['fat'], r['fat_estimated']), (22.5, True))
        # medida pelo usuário
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'fat': 21, 'fat_estimated': False}).json()
        self.assertFalse(r['fat_estimated'])
        # sem valor de gordura, a marca "estimada" é descartada
        r = self.put('/api/registros/2026-12-01/', {'weight': 80, 'fat': None, 'fat_estimated': True}).json()
        self.assertFalse(r['fat_estimated'])
