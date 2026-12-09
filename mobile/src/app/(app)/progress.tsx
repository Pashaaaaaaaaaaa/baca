import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api, type ChildProfile, type ChildProgress } from '../../services/api';
import { Card, EmptyState, ErrorState, LoadingState, PageTitle, Screen, colors, uiStyles } from '../../components/Ui';

export default function ProgressScreen() {
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [progress, setProgress] = useState<ChildProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await api.listChildren();
      setChildren(result.items);
      if (result.items.length === 0) { setProgress(null); return; }
      const nextId = result.items.some((child) => child.id === selectedId) ? selectedId : result.items[0].id;
      setSelectedId(nextId);
      setProgress(await api.getProgress(nextId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Progres belum dapat dimuat.');
    } finally { setLoading(false); }
  }, [selectedId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function selectChild(childId: string) {
    setSelectedId(childId); setLoading(true); setError(''); setProgress(null);
    try { setProgress(await api.getProgress(childId)); }
    catch (caught) { setError(caught instanceof ApiError ? caught.message : 'Progres belum dapat dimuat.'); }
    finally { setLoading(false); }
  }

  return (
    <Screen>
      <PageTitle eyebrow="Catatan tumbuh" title="Progres belajar" subtitle="Rayakan latihan dan kata yang mulai dikuasai." />
      {loading && children.length === 0 ? <LoadingState message="Memuat progres..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => { void load(); }} /> : null}
      {!loading && !error && children.length === 0 ? <EmptyState title="Belum ada progres" message="Tambahkan profil anak dan mulai satu latihan untuk melihat perkembangannya." /> : null}
      {children.length > 1 ? (
        <View style={styles.selector}>
          {children.map((child) => (
            <Pressable key={child.id} onPress={() => { void selectChild(child.id); }} style={[styles.chip, selectedId === child.id && styles.chipActive]}>
              <Text style={[styles.chipText, selectedId === child.id && styles.chipTextActive]}>{child.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {loading && children.length > 0 ? <LoadingState message="Menghitung progres..." /> : null}
      {!loading && !error && progress ? (
        <>
          <Card style={styles.hero}>
            <Text style={styles.heroLabel}>Bintang terkumpul</Text>
            <Text style={styles.stars}>{progress.stars} ✦</Text>
            <Text style={styles.heroLabel}>Rentetan belajar {progress.streakDays} hari</Text>
          </Card>
          <View style={styles.stats}>
            <Card style={styles.stat}><Text style={styles.statValue}>{progress.masteredWords}</Text><Text style={uiStyles.muted}>kata dikuasai</Text></Card>
            <Card style={styles.stat}><Text style={styles.statValue}>{progress.weakLetters.length}</Text><Text style={uiStyles.muted}>bunyi untuk dilatih</Text></Card>
          </View>
          <Card>
            <Text style={uiStyles.cardTitle}>Lencana</Text>
            {progress.badges.length ? <View style={styles.badges}>{progress.badges.map((badge) => <Text key={badge} style={uiStyles.chip}>{badge}</Text>)}</View> : <Text style={uiStyles.muted}>Lencana pertama menunggu latihan berikutnya.</Text>}
          </Card>
          {progress.weakLetters.length ? <Card><Text style={uiStyles.cardTitle}>Latihan berikutnya</Text><Text style={uiStyles.muted}>Ulangi bunyi: {progress.weakLetters.join(', ')}</Text></Card> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  chipText: { color: colors.ink, fontWeight: '700' },
  chipTextActive: { color: colors.white },
  hero: { alignItems: 'center', backgroundColor: colors.tealDark, borderColor: colors.tealDark, paddingVertical: 24 },
  heroLabel: { color: '#D4EFEB', fontWeight: '700' },
  stars: { color: '#FFE18B', fontSize: 42, fontWeight: '900' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', padding: 14 },
  statValue: { color: colors.ink, fontSize: 27, fontWeight: '900' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
