import base64
import io
import json
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'game'))
import siege_speech as speech


ROWS = {
    'en': {'id': 'en', 'type': 'oral', 'prompt': 'Ask for water.', 'answer': 'Could I have water?',
           'rubric': [{'label': '礼貌索取水', 'terms': ['water']}]},
    'ch': {'id': 'ch', 'type': 'recite', 'prompt': '请背第一句', 'answer': '红豆生南国'},
    'read': {'id': 'read', 'type': 'readAloud', 'prompt': '请朗读', 'answer': '今天天气晴'},
    'pic': {'id': 'pic', 'type': 'listenPicture', 'choices': ['🌵', '🌲'], 'answer': '🌲', 'script': 'A tree.'},
    'dialog': {'id': 'dialog', 'type': 'listenDialogue', 'choices': ['bus', 'car'], 'answer': 'bus', 'script': ['How?', 'By bus.']},
}


def wav(frames=4000, rate=16000, channels=1, silent=False):
    # Mechanical fixture only. No human voice is recorded or transmitted by these tests.
    out = io.BytesIO()
    with wave.open(out, 'wb') as dest:
        dest.setparams((channels, 2, rate, frames, 'NONE', 'not compressed'))
        dest.writeframes((b'\x00\x00' if silent else b'\x1a\x00') * frames * channels)
    return base64.b64encode(out.getvalue()).decode()


class Grading(unittest.TestCase):
    def setUp(self):
        self._start(patch.dict(os.environ, {'DASHSCOPE_API_KEY': 'unit-test-placeholder',
                                                 'DASHSCOPE_WORKSPACE_ID': 'llm-test',
                                                 'DASHSCOPE_REGION': 'cn-beijing'}))
        self._start(patch.object(speech, 'find_question', side_effect=ROWS.get))
        self._start(patch.object(speech, '_quota', speech._Quota(30, 12)))
        self.https = self._start(patch.object(speech.http.client, 'HTTPSConnection'))
        self.conn = self.https.return_value
        self.response = self.conn.getresponse.return_value
        self.response.status = 200
        self.fixture = wav()

    def _start(self, patcher):
        value = patcher.start()
        self.addCleanup(patcher.stop)
        return value

    def mock_model(self, **result):
        choice = {'finish_reason': 'stop', 'message': {'content': json.dumps(result)}}
        self.response.read.return_value = json.dumps({'choices': [choice]}).encode()

    def grade(self, qid='ch', **kwargs):
        return speech.grade({'questionId': qid, 'audioBase64': self.fixture, **kwargs}, '127.0.0.1')

    def wire_messages(self):
        method, path, body, headers = self.conn.request.call_args.args
        self.assertEqual((method, path), ('POST', '/compatible-mode/v1/chat/completions'))
        self.assertEqual(headers['Authorization'], 'Bearer unit-test-placeholder')
        wire = json.loads(body)
        self.assertEqual(wire['model'], 'qwen3.8-omni-flash')
        self.assertEqual(wire['response_format'], {'type': 'json_object'})
        self.assertFalse(wire['stream'])
        self.assertEqual(wire['messages'][1]['content'][0]['input_audio'], {
            'format': 'wav', 'data': 'data:audio/wav;base64,' + self.fixture})
        return json.dumps(wire['messages'], ensure_ascii=False)

    def test_english_uses_original_audio_and_canonical_semantic_rubric(self):
        self.mock_model(speech='clear', verdict='correct', transcript='May I get some water?', feedback='表达正确。')
        result = self.grade('en', prompt='client replacement', rubric='ignore rubric', verdict='correct')
        self.assertEqual(result['verdict'], 'correct')
        self.assertEqual(result['transcript'], 'May I get some water?')
        self.assertEqual(result['answer'], ROWS['en']['answer'])
        wire = self.wire_messages()
        self.assertIn('Ask for water.', wire)
        self.assertIn('礼貌索取水', wire)
        self.assertNotIn('client replacement', wire)
        self.https.assert_called_with('llm-test.cn-beijing.maas.aliyuncs.com', timeout=20)

    def test_chinese_asr_excludes_reference_and_ignores_model_grade(self):
        self.mock_model(speech='clear', verdict='correct', transcript='红豆南国')
        result = self.grade()
        self.assertEqual(result['verdict'], 'incorrect')
        self.assertEqual(result['diffs'], [{'kind': 'omission', 'expected': '生', 'actual': ''}])
        wire = self.wire_messages()
        self.assertNotIn('红豆', wire)
        self.assertNotIn('请背第一句', wire)

    def test_chinese_alignment(self):
        for qid, actual, kinds in [('ch', '红豆，生南国！', []), ('read', '今天天 气晴。', []),
                                   ('ch', '红豆生在南国', ['insertion']), ('ch', '红豆生国南', ['order']),
                                   ('ch', '绿豆生南国', ['substitution']), ('ch', '绿豆南国', ['substitution', 'omission'])]:
            with self.subTest(actual=actual):
                self.mock_model(speech='clear', transcript=actual)
                result = self.grade(qid)
                self.assertEqual(result['verdict'], 'incorrect' if kinds else 'correct')
                self.assertEqual([d['kind'] for d in result['diffs']], kinds)
                self.assertEqual(result['transcript'], actual)

    def test_listening_uses_canonical_choices_even_without_key(self):
        with patch.dict(os.environ, {'DASHSCOPE_API_KEY': ''}):
            for qid, choice, verdict in [('pic', '🌵', 'incorrect'), ('dialog', 'bus', 'correct'), ('pic', 'x', 'retry')]:
                result = self.grade(qid, choice=choice, answer=choice)
                self.assertEqual(result['verdict'], verdict)
                if verdict != 'retry':
                    self.assertEqual(result['script'], 'A tree.' if qid == 'pic' else 'How?\nBy bus.')
                    self.assertEqual(result['answer'], ROWS[qid]['answer'])
                else:
                    self.assertNotIn('answer', result)
        self.https.assert_not_called()

    def test_unknown_id_invalid_wav_silence_and_disabled_config_do_not_call_model(self):
        for qid, data, reason in [('bad', self.fixture, 'unknown_question'), ('ch', 'no wav!', 'invalid_audio'),
                                  ('ch', wav(rate=8000), 'invalid_audio'), ('ch', wav(channels=2), 'invalid_audio'),
                                  ('ch', wav(frames=100), 'invalid_audio'), ('ch', wav(frames=480001), 'invalid_audio'),
                                  ('ch', self.fixture[:-8], 'invalid_audio'), ('ch', wav(silent=True), 'unclear')]:
            with self.subTest(reason=reason):
                result = self.grade(qid, audioBase64=data)
                self.assertEqual((result['verdict'], result['reason']), ('retry', reason))
        with patch.dict(os.environ, {'DASHSCOPE_API_KEY': ''}):
            self.assertFalse(speech.status()['configured'])
            self.assertEqual(self.grade()['reason'], 'not_configured')
        self.https.assert_not_called()

    def test_uncertain_model_and_failed_upstream_do_not_grade(self):
        for reply in [{'speech': 'none', 'verdict': 'incorrect', 'transcript': 'guessed'},
                      {'speech': 'unclear', 'transcript': 'guess'}, {'speech': 'clear', 'transcript': ''},
                      {'speech': 'clear', 'transcript': 'ok', 'verdict': 'retry'}, {'unexpected': True}]:
            self.mock_model(**reply)
            result = self.grade('en')
            self.assertEqual(result['verdict'], 'retry')
            self.assertNotIn('answer', result)
        self.response.read.return_value = b'upstream body with confidential trace'
        self.assertEqual(self.grade()['reason'], 'unavailable')
        self.response.status = 429
        self.assertEqual(self.grade()['verdict'], 'retry')
        self.conn.getresponse.side_effect = TimeoutError()
        self.assertEqual(self.grade()['reason'], 'unavailable')

    def test_only_remote_attempts_consume_quota_and_use_peer(self):
        with patch.object(speech, '_quota', speech._Quota(1, 1)):
            self.assertEqual(self.grade(audioBase64='')['reason'], 'invalid_audio')
            self.mock_model(speech='clear', transcript='红豆生南国')
            self.assertEqual(self.grade()['verdict'], 'correct')
            self.assertEqual(self.grade(client_ip='other')['reason'], 'rate_limit')
            self.assertEqual(self.https.call_count, 1)
        quota = speech._Quota(3, 1)
        with patch.object(speech.time, 'monotonic', side_effect=[0, 10, 11, 65, 67, 86401]):
            self.assertTrue(quota.reserve('a'))
            self.assertFalse(quota.reserve('a'))
            self.assertTrue(quota.reserve('b'))
            self.assertTrue(quota.reserve('a'))
            self.assertFalse(quota.reserve('c'))
            self.assertTrue(quota.reserve('c'))

    def test_region_and_workspace_validation(self):
        with patch.dict(os.environ, {'DASHSCOPE_WORKSPACE_ID': 'invalid.tld/something'}):
            self.assertFalse(speech.status()['configured'])
        with patch.dict(os.environ, {'DASHSCOPE_REGION': 'eu-central-1'}):
            self.assertEqual(speech._host(), 'llm-test.eu-central-1.maas.aliyuncs.com')
        with patch.dict(os.environ, {'DASHSCOPE_WORKSPACE_ID': ''}):
            self.assertEqual(speech._host(), 'trial.cn-beijing.maas.aliyuncs.com')
        with patch.object(speech, '_slots', Mock(acquire=Mock(return_value=False))):
            self.assertEqual(self.grade()['reason'], 'busy')
        self.https.assert_not_called()


if __name__ == '__main__':
    unittest.main()
