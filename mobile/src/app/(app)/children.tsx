import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { ApiError, api, type ChildProfile } from '../../services/api';
import { Card, EmptyState, ErrorState, InlineNotice, LoadingState, PageTitle, PrimaryButton, Screen, TextField, uiStyles } from '../../components/Ui';

export default function ChildrenScreen() {
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState({ name: '', age: '', pin: '' });
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setChildren((await api.listChildren()).items);
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Daftar anak belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function submit() {
    const ageNumber = Number(age);
    const nextErrors = {
      name: name.trim().length >= 1 && name.trim().length <= 100 ? '' : 'Nama wajib diisi (maksimal 100 karakter).',
      age: Number.isInteger(ageNumber) && ageNumber >= 1 && ageNumber <= 18 ? '' : 'Usia harus berupa angka 1–18.',
      pin: /^\d{4}$/.test(pin) ? '' : 'PIN harus terdiri dari 4 angka.',
    };
    setErrors(nextErrors);
    setFormError('');
    setSuccess('');
    if (nextErrors.name || nextErrors.age || nextErrors.pin) return;

    setSaving(true);
    try {
      await api.createChild({ name: name.trim(), age: ageNumber, pin });
      setName(''); setAge(''); setPin('');
      setSuccess('Profil anak berhasil ditambahkan.');
      await load();
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Profil belum dapat disimpan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <PageTitle eyebrow="Ruang keluarga" title="Profil anak" subtitle="Profil hanya terlihat oleh akun pendamping yang membuatnya." />
      {loading ? <LoadingState message="Memuat profil anak..." /> : null}
      {!loading && loadError ? <ErrorState message={loadError} onRetry={() => { void load(); }} /> : null}
      {!loading && !loadError && children.length === 0 ? (
        <EmptyState title="Belum ada profil" message="Isi form di bawah untuk menyiapkan perjalanan belajar pertama." />
      ) : null}
      {!loading && !loadError && children.map((child) => (
        <Card key={child.id}>
          <Text style={styles.childName}>{child.name}</Text>
          <Text style={uiStyles.muted}>Usia {child.age} · Tahap {child.level} · {child.stars} bintang</Text>
        </Card>
      ))}
      <Card>
        <Text style={styles.formTitle}>Tambah profil anak</Text>
        <Text style={uiStyles.muted}>PIN digunakan sebagai pengaturan profil. Jangan bagikan PIN ini.</Text>
        {formError ? <InlineNotice tone="error">{formError}</InlineNotice> : null}
        {success ? <InlineNotice tone="success">{success}</InlineNotice> : null}
        <TextField label="Nama panggilan" value={name} onChangeText={(value) => { setName(value); setErrors((prev) => ({ ...prev, name: '' })); }} placeholder="Contoh: Alya" maxLength={100} error={errors.name} />
        <TextField label="Usia" value={age} onChangeText={(value) => { setAge(value); setErrors((prev) => ({ ...prev, age: '' })); }} placeholder="6" keyboardType="number-pad" maxLength={2} error={errors.age} />
        <TextField label="PIN 4 angka" value={pin} onChangeText={(value) => { setPin(value.replace(/\D/g, '').slice(0, 4)); setErrors((prev) => ({ ...prev, pin: '' })); }} placeholder="••••" keyboardType="number-pad" secureTextEntry maxLength={4} error={errors.pin} />
        <PrimaryButton title="Simpan profil" onPress={() => { void submit(); }} loading={saving} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  childName: { color: '#193A42', fontWeight: '800', fontSize: 18 },
  formTitle: { color: '#193A42', fontWeight: '800', fontSize: 20 },
});
