import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, api, type ChildProfile, type ReadingResult, type Story } from '../../services/api';
import { Card, EmptyState, ErrorState, InlineNotice, LoadingState, PageTitle, PrimaryButton, Screen, SecondaryButton, TextField, colors, uiStyles } from '../../components/Ui';

export default function ReadingScreen() {
  const params = useLocalSearchParams<{ childId?: string; storyId?: string }>();
  const childParam = Array.isArray(params.childId) ? params.childId[0] : params.childId;
  const storyParam = Array.isArray(params.storyId) ? params.storyId[0] : params.storyId;
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [childId, setChildId] = useState(childParam ?? '');
  const [storyId, setStoryId] = useState(storyParam ?? '');
  const [spokenText, setSpokenText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [validation, setValidation] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ReadingResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const [childList, library] = await Promise.all([api.listChildren(), api.getLibrary({ limit: 50 })]);
      setChildren(childList.items);
      setStories(library.stories);
      const selectedChild = childList.items.some((child) => child.id === childParam) ? childParam! : childList.items[0]?.id ?? '';
      const selectedStory = library.stories.some((story) => story.id === storyParam) ? storyParam! : library.stories[0]?.id ?? '';
      setChildId(selectedChild);
      setStoryId(selectedStory);
    } catch (caught) {
      setLoadError(caught instanceof ApiError ? caught.message : 'Data latihan belum dapat dimuat.');
    } finally { setLoading(false); }
  }, [childParam, storyParam]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function submit() {
    if (!childId || !storyId) { setValidation('Pilih profil anak dan cerita terlebih dahulu.'); return; }
    const text = spokenText.trim();
    if (!text) { setValidation('Isi transkripsi bacaan terlebih dahulu.'); return; }
    if (text.length > 5000) { setValidation('Transkripsi maksimal 5000 karakter.'); return; }
    setValidation(''); setFormError(''); setResult(null); setSaving(true);
    try {
      setResult(await api.recordReading({ childId, storyId, spokenText: text }));
      setSpokenText('');
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : 'Latihan belum dapat disimpan.');
    } finally { setSaving(false); }
  }

  return (
    <Screen>
      <SecondaryButton title="Kembali ke beranda" onPress={() => router.back()} />
      <PageTitle eyebrow="Latihan bersama" title="Baca cerita" subtitle="Pendamping dapat mengetik kata-kata yang dibaca anak untuk mencatat latihan." />
      {loading ? <LoadingState message="Memuat profil dan cerita..." /> : null}
      {!loading && loadError ? <ErrorState message={loadError} onRetry={() => { void load(); }} /> : null}
      {!loading && !loadError && children.length === 0 ? (
        <EmptyState title="Tambahkan profil anak" message="Pilih atau buat profil anak sebelum memulai latihan." action={<PrimaryButton title="Buka profil anak" onPress={() => router.push('/(app)/children')} />} />
      ) : null}
      {!loading && !loadError && children.length > 0 && stories.length === 0 ? <EmptyState title="Belum ada cerita" message="Pustaka belum memiliki cerita untuk latihan." /> : null}
      {!loading && !loadError && children.length > 0 && stories.length > 0 ? (
        <>
          {children.length > 1 ? (
            <Card>
              <Text style={uiStyles.cardTitle}>Profil anak</Text>
              <View style={styles.selector}>{children.map((child) => <Choice key={child.id} title={child.name} selected={childId === child.id} onPress={() => setChildId(child.id)} />)}</View>
            </Card>
          ) : null}
          <Card>
            <Text style={uiStyles.cardTitle}>Pilih cerita</Text>
            <View style={styles.storyList}>
              {stories.map((story) => (
                <Pressable key={story.id} onPress={() => setStoryId(story.id)} style={[styles.storyChoice, storyId === story.id && styles.storySelected]}>
                  <Text style={[styles.storyTitle, storyId === story.id && styles.selectedText]}>{story.title}</Text>
                  <Text style={[uiStyles.muted, storyId === story.id && styles.selectedText]}>{story.words} kata · {story.tema}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
          <Card>
            <Text style={uiStyles.cardTitle}>Catat bacaan</Text>
            <Text style={uiStyles.muted}>Transkripsi dipakai untuk menghitung kecocokan kata. Layanan tidak menyimpan transkripsi mentah.</Text>
            {validation ? <InlineNotice tone="error">{validation}</InlineNotice> : null}
            {formError ? <InlineNotice tone="error">{formError}</InlineNotice> : null}
            {result ? <InlineNotice tone="success">Latihan tersimpan · kecocokan {result.accuracyPercent}%</InlineNotice> : null}
            <TextField label="Kata-kata yang dibaca anak" value={spokenText} onChangeText={(value) => { setSpokenText(value); setValidation(''); }} placeholder="Ketik transkripsi bacaan di sini..." multiline maxLength={5000} />
            <PrimaryButton title="Simpan latihan" onPress={() => { void submit(); }} loading={saving} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Choice({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.selectedText]}>{title}</Text></Pressable>;
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  choiceSelected: { borderColor: colors.teal, backgroundColor: colors.teal },
  choiceText: { color: colors.ink, fontWeight: '700' },
  storyList: { gap: 8 },
  storyChoice: { padding: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, gap: 3 },
  storySelected: { borderColor: colors.teal, backgroundColor: colors.teal },
  storyTitle: { color: colors.ink, fontWeight: '700' },
  selectedText: { color: colors.white },
});
