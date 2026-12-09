import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { ApiError, api, type Lesson } from '../../services/api';
import { Card, EmptyState, ErrorState, LoadingState, PageTitle, PrimaryButton, Screen, SecondaryButton, uiStyles } from '../../components/Ui';

export default function LessonScreen() {
  const params = useLocalSearchParams<{ childId?: string }>();
  const childId = Array.isArray(params.childId) ? params.childId[0] : params.childId;
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(false);

  const load = useCallback(async () => {
    if (!childId) { setError('Pilih profil anak terlebih dahulu.'); setLoading(false); return; }
    setLoading(true); setError(''); setEmpty(false);
    try { setLesson(await api.getNextLesson(childId)); }
    catch (caught) {
      if (caught instanceof ApiError && caught.code === 'NOT_FOUND') setEmpty(true);
      else setError(caught instanceof ApiError ? caught.message : 'Pelajaran belum dapat dimuat.');
    } finally { setLoading(false); }
  }, [childId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen>
      <SecondaryButton title="Kembali ke beranda" onPress={() => router.back()} />
      <PageTitle eyebrow="Langkah belajar berikutnya" title="Pelajaran hari ini" subtitle="Belajar perlahan, ulangi bersama, lalu rayakan usaha." />
      {loading ? <LoadingState message="Menyiapkan pelajaran..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => { void load(); }} /> : null}
      {!loading && !error && empty ? <EmptyState title="Belum ada pelajaran baru" message="Coba lagi setelah latihan sebelumnya selesai." /> : null}
      {!loading && !error && lesson ? (
        <Card>
          <Text style={uiStyles.chip}>Tahap {lesson.level} · {lesson.module}</Text>
          <Text style={uiStyles.cardTitle}>{lesson.lesson}</Text>
          <Text style={uiStyles.muted}>Baca kata-kata ini bersama:</Text>
          {lesson.targetWords.map((word) => <Text key={word} style={uiStyles.body}>•  {word}</Text>)}
          <PrimaryButton title="Coba kuis" onPress={() => router.push({ pathname: '/(app)/quiz', params: { childId: lesson.childId } })} />
          <PrimaryButton title="Latihan membaca" onPress={() => router.push({ pathname: '/(app)/reading', params: { childId: lesson.childId } })} />
        </Card>
      ) : null}
    </Screen>
  );
}
