INSERT INTO stories (id, level, tema, title, word_count, text) VALUES
    ('story-1', 1, 'hewan', 'Kancil dan Siput', 6, 'Kancil berlari cepat di tepi sungai.'),
    ('story-2', 2, 'budaya', 'Legenda Danau Toba', 10, 'Dahulu kala di Sumatera Utara hiduplah seorang pemuda bernama Toba.'),
    ('story-3', 3, 'sains', 'Mengapa Langit Biru?', 9, 'Cahaya matahari terdiri dari berbagai warna yang dihamburkan atmosfer.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quiz_questions (id, difficulty, prompt, letter_focus) VALUES
    ('q-101', 1, 'Manakah kata yang diawali huruf B?', 'b'),
    ('q-102', 1, 'Manakah kata yang diawali huruf D?', 'd'),
    ('q-201', 2, 'Pilih kata yang memiliki bunyi awal B.', 'b'),
    ('q-301', 3, 'Pilih kata yang memiliki bunyi awal D.', 'd')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quiz_options (question_id, id, text, is_correct) VALUES
    ('q-101', 'a', 'Bola', true), ('q-101', 'b', 'Daun', false), ('q-101', 'c', 'Kucing', false),
    ('q-102', 'a', 'Dadu', true), ('q-102', 'b', 'Buku', false), ('q-102', 'c', 'Sapi', false),
    ('q-201', 'a', 'Baju', true), ('q-201', 'b', 'Mata', false), ('q-201', 'c', 'Roti', false),
    ('q-301', 'a', 'Susu', false), ('q-301', 'b', 'Domba', true), ('q-301', 'c', 'Padi', false)
ON CONFLICT (question_id, id) DO NOTHING;
