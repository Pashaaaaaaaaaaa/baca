import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Text } from 'react-native';
import { ApiError, api, type Story } from '../../services/api';
import { Card, EmptyState, ErrorState, LoadingState, PageTitle, PrimaryButton, Screen, uiStyles } from '../../components/Ui';

export default function LibraryScreen() {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(''); setEmpty(false);
    try {
      const result = await api.getLibrary({ limit: 50 });
      setStories(result.stories);
      setEmpty(result.stories.length === 0);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'NOT_FOUND') setEmpty(true);
      else setError(caught instanceof ApiError ? caught.message : 'Pustaka belum dapat dimuat.');
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen>
      <PageTitle eyebrow="Baca bersama" title="Pustaka cerita" subtitle="Pilih cerita untuk berlatih membaca dengan pendamping." />
      {loading ? <LoadingState message="Mencari cerita..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => { void load(); }} /> : null}
      {!loading && !error && empty ? <EmptyState title="Cerita belum tersedia" message="Coba lagi nanti saat pustaka sudah diperbarui." /> : null}
      {!loading && !error && stories.map((story) => (
        <Card key={story.id}>
          <Text style={uiStyles.chip}>Tahap {story.level} · {story.tema}</Text>
          <Text style={uiStyles.cardTitle}>{story.title}</Text>
          <Text style={uiStyles.muted}>{story.words} kata</Text>
          <Text style={uiStyles.body}>{story.text}</Text>
          <PrimaryButton title="Latihan cerita ini" onPress={() => router.push({ pathname: '/(app)/reading', params: { storyId: story.id } })} />
        </Card>
      ))}
    </Screen>
  );
}
