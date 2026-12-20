import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api, type ChildProfile } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Card, EmptyState, ErrorState, PageTitle, PrimaryButton, Screen, SectionTitle, colors, uiStyles } from '../../components/Ui';

export default function HomeScreen() {
  const { signOut } = useAuth();
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadChildren = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.listChildren();
      setChildren(result.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Profil anak belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadChildren(); }, [loadChildren]));

  return (
    <Screen>
      <View style={styles.topRow}>
        <View><Text style={styles.brand}>BACA</Text><Text style={styles.tagline}>Ruang tumbuh pembaca kecil</Text></View>
        <Pressable accessibilityRole="button" onPress={() => { void signOut(); }} style={styles.signOut}>
          <Text style={styles.signOutText}>Keluar</Text>
        </Pressable>
      </View>
      <PageTitle eyebrow="Kelas K01" title="Ayo belajar hari ini!" subtitle="Pilih profil anak untuk melanjutkan perjalanan membaca." />
      {loading ? <Card><Text style={uiStyles.muted}>Memuat profil belajar...</Text></Card> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => { void loadChildren(); }} /> : null}
      {!loading && !error && children.length === 0 ? (
        <EmptyState
          title="Mulai dari profil anak"
          message="Tambahkan profil anak agar Baca dapat menyiapkan pelajaran yang sesuai."
          action={<PrimaryButton title="Tambah profil anak" onPress={() => router.push('/(app)/children')} />}
        />
      ) : null}
      {!loading && !error && children.length > 0 ? (
        <>
          <SectionTitle>Anak yang belajar</SectionTitle>
          {children.map((child) => <ChildLearningCard key={child.id} child={child} />)}
        </>
      ) : null}
      <Card style={styles.promiseCard}>
        <Text style={styles.promiseTitle}>Langkah kecil, kemajuan besar</Text>
        <Text style={uiStyles.muted}>Latihan singkat membantu anak mengenal bunyi, kata, dan cerita dengan percaya diri.</Text>
      </Card>
    </Screen>
  );
}

function ChildLearningCard({ child }: { child: ChildProfile }) {
  return (
    <Card>
      <View style={styles.childHeading}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{child.name.charAt(0).toUpperCase()}</Text></View>
        <View style={styles.childMeta}>
          <Text style={styles.childName}>{child.name}</Text>
          <Text style={uiStyles.muted}>Usia {child.age} · Tahap {child.level} · {child.stars} bintang</Text>
        </View>
      </View>
      <View style={styles.actionRow}>
        <Action title="Pelajaran" onPress={() => router.push({ pathname: '/(app)/lesson', params: { childId: child.id } })} />
        <Action title="Kuis" onPress={() => router.push({ pathname: '/(app)/quiz', params: { childId: child.id } })} />
        <Action title="Membaca" onPress={() => router.push({ pathname: '/(app)/reading', params: { childId: child.id } })} />
      </View>
      <View style={styles.actionRow}>
        <Action title="Feed belajar gabungan" onPress={() => router.push({ pathname: '/child-feed', params: { childId: child.id } })} />
      </View>
    </Card>
  );
}

function Action({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && { opacity: 0.75 }]}><Text style={styles.actionText}>{title}</Text></Pressable>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: colors.tealDark, fontSize: 19, fontWeight: '900', letterSpacing: 2 },
  tagline: { color: colors.muted, fontSize: 12, marginTop: 2 },
  signOut: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  signOutText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  promiseCard: { backgroundColor: '#FFF6DC', borderColor: '#F1E3B9' },
  promiseTitle: { color: colors.ink, fontWeight: '800', fontSize: 16 },
  childHeading: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 48, height: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  avatarText: { color: colors.tealDark, fontWeight: '900', fontSize: 22 },
  childMeta: { flex: 1, gap: 4 },
  childName: { color: colors.ink, fontWeight: '800', fontSize: 19 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  action: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: colors.mint },
  actionText: { color: colors.tealDark, fontWeight: '700', fontSize: 12 },
});
