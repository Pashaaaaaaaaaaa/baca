import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ApiError,
  api,
  type ChildFeedMode,
  type CompositeChildFeed,
} from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Card,
  EmptyState,
  ErrorState,
  InlineNotice,
  LoadingState,
  PageTitle,
  Screen,
  SecondaryButton,
  colors,
  uiStyles,
} from '../components/Ui';

const modes: ChildFeedMode[] = ['ok', 'empty', 'error', 'slow'];

export default function ChildFeedScreen() {
  const params = useLocalSearchParams<{ childId?: string }>();
  const childId = Array.isArray(params.childId) ? params.childId[0] : params.childId;
  const { token, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<ChildFeedMode>('ok');
  const [feed, setFeed] = useState<CompositeChildFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (authLoading) return;
    if (!childId) {
      setFeed(null);
      setError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      setFeed(await api.getCompositeChildFeed(childId, mode, token));
    } catch (caught) {
      setFeed(null);
      setError(caught instanceof ApiError
        ? caught.message
        : 'Feed gabungan belum dapat dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [authLoading, childId, mode, token]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const degradedSources = feed ? [
    feed.sourceStatus.baca.degraded ? 'baca' : null,
    feed.sourceStatus.partnerA.degraded ? 'partnerA' : null,
    feed.sourceStatus.partnerB.degraded ? 'partnerB' : null,
  ].filter((source): source is string => source !== null) : [];

  return (
    <Screen>
      <SecondaryButton title="Kembali" onPress={() => router.back()} />
      <PageTitle
        eyebrow="Feed belajar anak"
        title="Belajar dan membaca"
        subtitle="Materi Baca dan rekomendasi mitra digabung di satu tampilan."
      />

      <Card>
        <Text style={uiStyles.cardTitle}>Mode demo</Text>
        <Text style={uiStyles.muted}>Pilih kondisi untuk melihat respons integrasi.</Text>
        <View style={styles.modeRow}>
          {modes.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === option }}
              onPress={() => setMode(option)}
              style={[styles.modeButton, mode === option && styles.modeSelected]}
            >
              <Text style={[styles.modeText, mode === option && styles.modeTextSelected]}>{option}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {authLoading || loading ? <LoadingState message="Menggabungkan materi belajar..." /> : null}
      {!authLoading && !loading && error ? <ErrorState message={error} onRetry={() => { void load(); }} /> : null}
      {!authLoading && !loading && !error && !childId ? (
        <EmptyState title="Pilih profil anak" message="Buka feed ini dari kartu anak di beranda agar materi dikaitkan ke profil yang benar." />
      ) : null}

      {!authLoading && !loading && !error && feed ? (
        <>
          {!token ? (
            <InlineNotice>
              Belum masuk ke Baca. Materi inti memerlukan JWT; rekomendasi mock tetap dapat ditampilkan.
            </InlineNotice>
          ) : null}
          {feed.degraded ? (
            <InlineNotice tone="error">
              Feed sebagian tersedia. Sumber terdegradasi: {degradedSources.length ? degradedSources.join(', ') : 'tidak diketahui'}. Materi yang berhasil dimuat tetap ditampilkan.
            </InlineNotice>
          ) : null}
          <View style={styles.statusRow}>
            <Text style={uiStyles.chip}>baca · {feed.sourceStatus.baca.degraded ? 'sebagian gagal' : 'tersedia'}</Text>
            <Text style={uiStyles.chip}>partnerA · mock{feed.sourceStatus.partnerA.degraded ? ' · gagal' : ''}</Text>
            <Text style={uiStyles.chip}>partnerB · mock{feed.sourceStatus.partnerB.degraded ? ' · gagal' : ''}</Text>
          </View>

          <Card>
            <Text style={uiStyles.cardTitle}>Pelajaran berikutnya</Text>
            {feed.data.nextPath ? (
              <>
                <Text style={uiStyles.body}>{feed.data.nextPath.lesson}</Text>
                <Text style={uiStyles.muted}>Modul: {feed.data.nextPath.module} · tahap {feed.data.nextPath.level}</Text>
                {feed.data.nextPath.targetWords?.length ? (
                  <Text style={uiStyles.body}>{feed.data.nextPath.targetWords.join(' · ')}</Text>
                ) : null}
              </>
            ) : <Text style={uiStyles.muted}>Pelajaran Baca tidak tersedia pada sesi ini.</Text>}
          </Card>

          <Card>
            <Text style={uiStyles.cardTitle}>Pustaka Baca</Text>
            {feed.data.libraryStories.length ? feed.data.libraryStories.map((story) => (
              <View key={story.id} style={styles.item}>
                <Text style={styles.itemTitle}>{story.title}</Text>
                <Text style={uiStyles.muted}>{story.tema} · tahap {story.level}</Text>
              </View>
            )) : <Text style={uiStyles.muted}>Belum ada cerita Baca yang tersedia.</Text>}
          </Card>

          <Card>
            <Text style={uiStyles.cardTitle}>Cerita Partner A · mock</Text>
            {feed.data.partnerStories.length ? feed.data.partnerStories.map((story) => (
              <View key={story.id} style={styles.item}>
                <Text style={styles.itemTitle}>{story.title}</Text>
                <Text style={uiStyles.muted}>Tema {story.theme ?? 'umum'} · contoh simulasi</Text>
              </View>
            )) : <Text style={uiStyles.muted}>Belum ada cerita dari Partner A untuk mode ini.</Text>}
          </Card>

          <Card>
            <Text style={uiStyles.cardTitle}>Rekomendasi Partner B · mock</Text>
            {feed.data.recommendations.length ? feed.data.recommendations.map((item) => (
              <View key={item.id} style={styles.item}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                {item.reason ? <Text style={uiStyles.muted}>{item.reason}</Text> : null}
              </View>
            )) : <Text style={uiStyles.muted}>Belum ada rekomendasi dari Partner B untuk mode ini.</Text>}
          </Card>

          {feed.data.progress ? (
            <Card>
              <Text style={uiStyles.cardTitle}>Progres anak</Text>
              <Text style={uiStyles.muted}>
                {feed.data.progress.stars} bintang · {feed.data.progress.masteredWords} kata dikuasai · streak {feed.data.progress.streakDays} hari
              </Text>
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  modeSelected: { backgroundColor: colors.teal, borderColor: colors.teal },
  modeText: { color: colors.ink, fontWeight: '700', textTransform: 'capitalize' },
  modeTextSelected: { color: colors.white },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { paddingVertical: 6, gap: 3 },
  itemTitle: { color: colors.ink, fontWeight: '700', fontSize: 15 },
});
