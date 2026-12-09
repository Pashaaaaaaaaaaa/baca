import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ApiError, api, type QuizAnswerResult, type QuizQuestion } from '../../services/api';
import { Card, EmptyState, ErrorState, InlineNotice, LoadingState, PageTitle, PrimaryButton, Screen, SecondaryButton, colors, uiStyles } from '../../components/Ui';

export default function QuizScreen() {
  const params = useLocalSearchParams<{ childId?: string }>();
  const childId = Array.isArray(params.childId) ? params.childId[0] : params.childId;
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<QuizAnswerResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(false);
  const [validation, setValidation] = useState('');

  const load = useCallback(async () => {
    if (!childId) { setError('Pilih profil anak terlebih dahulu.'); setLoading(false); return; }
    setLoading(true); setError(''); setEmpty(false); setQuestion(null); setSelected(''); setResult(null); setValidation('');
    try { setQuestion(await api.getNextQuiz(childId)); }
    catch (caught) {
      if (caught instanceof ApiError && caught.code === 'NOT_FOUND') setEmpty(true);
      else setError(caught instanceof ApiError ? caught.message : 'Soal belum dapat dimuat.');
    } finally { setLoading(false); }
  }, [childId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function submit() {
    if (!question || !selected) { setValidation('Pilih satu jawaban sebelum mengirim.'); return; }
    setValidation(''); setError(''); setSubmitting(true);
    try {
      setResult(await api.submitQuizAnswer({
        childId: question.childId,
        questionId: question.questionId,
        selectedOptionId: selected,
      }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Jawaban belum dapat disimpan.');
    } finally { setSubmitting(false); }
  }

  return (
    <Screen>
      <SecondaryButton title="Kembali ke beranda" onPress={() => router.back()} />
      <PageTitle eyebrow="Kuis ringan" title="Pilih jawaban" subtitle="Tidak apa-apa jika belum tepat. Kita belajar bersama." />
      {loading ? <LoadingState message="Menyiapkan soal..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => { void load(); }} /> : null}
      {!loading && !error && empty ? <EmptyState title="Kuis selesai untuk sekarang" message="Semua soal di tahap ini sudah dicoba. Kembali lagi nanti untuk latihan berikutnya." /> : null}
      {!loading && !error && question ? (
        <Card>
          <Text style={uiStyles.chip}>Tahap kesulitan {question.difficulty}</Text>
          <Text style={uiStyles.cardTitle}>{question.prompt}</Text>
          {question.options.map((option) => (
            <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: selected === option.id }} onPress={() => { if (!result) { setSelected(option.id); setValidation(''); } }} style={[styles.option, selected === option.id && styles.optionSelected]}>
              <Text style={[styles.optionLetter, selected === option.id && styles.optionLetterSelected]}>{option.id.toUpperCase()}</Text>
              <Text style={styles.optionText}>{option.text}</Text>
            </Pressable>
          ))}
          {validation ? <InlineNotice tone="error">{validation}</InlineNotice> : null}
          {result ? <InlineNotice tone={result.correct ? 'success' : 'info'}>{result.correct ? 'Hebat! Jawabanmu tepat.' : 'Terima kasih sudah mencoba.'} {result.recommendation}</InlineNotice> : null}
          {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}
          {result
            ? <PrimaryButton title="Soal berikutnya" onPress={() => { void load(); }} />
            : <PrimaryButton title="Kirim jawaban" onPress={() => { void submit(); }} loading={submitting} />}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  optionSelected: { borderColor: colors.teal, backgroundColor: colors.mint },
  optionLetter: { width: 30, height: 30, textAlign: 'center', textAlignVertical: 'center', borderRadius: 10, overflow: 'hidden', backgroundColor: colors.paper, color: colors.muted, fontWeight: '800' },
  optionLetterSelected: { backgroundColor: colors.teal, color: colors.white },
  optionText: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '700' },
});
