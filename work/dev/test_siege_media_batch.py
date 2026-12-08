import io
import json
import os
import sys
import tempfile
import unittest
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

GAME = Path(__file__).resolve().parents[1] / 'game'
sys.path.insert(0, str(GAME))
import siege_media_library as library
import siege_speech


class BatchTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(os.environ, {'SIEGE_MEDIA_DATABASE': str(Path(tmp.name)/'media.sqlite3'), 'DASHSCOPE_API_KEY':''})
        env.start()
        self.addCleanup(env.stop)
        self.sample = (GAME/'siege-media-templates/example.zip').read_bytes()
        with zipfile.ZipFile(io.BytesIO(self.sample)) as src:
            self.files = {name: src.read(name) for name in src.namelist()}
        self.manifest = json.loads(self.files.pop('manifest.json'))

    def package(self):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('manifest.json',json.dumps(self.manifest))
            for name,audio in self.files.items():
                archive.writestr(name,audio)
        return buffer.getvalue()

    def custom(self):
        return [row for row in library.public_rows() if row['unit']=='教师题库']

    def test_concurrent_retries_and_private_fields(self):
        preview = library.batch(self.sample,save=False)
        self.assertEqual(len(preview['questions']),5)
        self.assertEqual(self.custom(),[])
        with ThreadPoolExecutor(max_workers=3) as workers:
            outcomes=list(workers.map(lambda _: library.batch(self.sample,save=True), range(3)))
        self.assertEqual(sorted(item['added'] for item in outcomes),[0,0,5])
        self.assertEqual(sorted(item['skipped'] for item in outcomes),[0,5,5])
        public=self.custom()
        self.assertEqual(len(public),5)
        for row in public:
            self.assertTrue({'script','answer','rubric','answerIndex'}.isdisjoint(row))
            if row['type'].startswith('listen'):
                question=library.find_question(row['id'])
                grade=siege_speech.grade({'questionId':row['id'],'choice':question['answer']})
                self.assertEqual(grade['verdict'],'correct')
                self.assertTrue(library.get_audio(row['id']))
        self.assertEqual(library.batch(self.sample,save=False)['skipped'],5)

    def test_conflict_rollback(self):
        library.batch(self.sample,save=True)
        items=self.manifest['questions']
        items[2]['answer']='Changed text'
        items.insert(0, dict(items[-1],id='a-new-question'))
        with self.assertRaisesRegex(ValueError,'第 4 题（borrow-pencil）'):
            library.batch(self.package(),save=True)
        self.assertEqual(len(self.custom()),5)

    def test_audio_and_format_errors(self):
        path='audio/pic-boat.mp3'
        question=self.manifest['questions'][0]
        for label, change, error in [
            ('unknown version', lambda: self.manifest.update(version=2), '版本'),
            ('incorrect name', lambda: question.update(audio='audio/dialogue-time.mp3'), 'pic-boat.mp3'),
            ('missing audio', lambda: self.files.pop(path), '缺少'),
            ('invalid media', lambda: self.files.update({path:b'ID3garbage'}), 'MP3'),
            ('extra file', lambda: self.files.update({'audio/unused.mp3':b'garbage'}), '未匹配'),
            ('duplicate ref', lambda: self.manifest['questions'].append(self.manifest['questions'][-1]), '重复'),
        ]:
            with self.subTest(case=label):
                saved_manifest=json.dumps(self.manifest)
                saved_files=self.files.copy()
                change()
                with self.assertRaisesRegex(ValueError,error):
                    library.batch(self.package(),save=True)
                self.assertEqual(self.custom(),[])
                self.manifest=json.loads(saved_manifest)
                question=self.manifest['questions'][0]
                self.files=saved_files


if __name__=='__main__':
    unittest.main()
