import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { colors, InlineNotice, PageTitle, PrimaryButton, Screen, TextField } from '../../components/Ui';

export default function LoginScreen() {
  const { signIn, storageError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    const normalizedEmail = email.trim().toLowerCase();
    const nextEmailError = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ? '' : 'Masukkan email yang valid.';
    const nextPasswordError = password.length >= 8 ? '' : 'Kata sandi minimal 8 karakter.';
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setRequestError('');
    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    try {
      await signIn(normalizedEmail, password);
      router.replace('/(app)');
    } catch (error) {
      setRequestError(error instanceof ApiError ? error.message : 'Belum dapat masuk. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <View style={styles.brandMark}><Text style={styles.brandLetter}>B</Text></View>
        <PageTitle eyebrow="Belajar membaca, satu langkah sehari" title="Halo, Pendamping!" subtitle="Masuk untuk membuka ruang belajar anak." />
        {storageError ? <InlineNotice tone="error">{storageError}</InlineNotice> : null}
        {requestError ? <InlineNotice tone="error">{requestError}</InlineNotice> : null}
        <TextField
          label="Email orang tua / pendamping"
          value={email}
          onChangeText={(value) => { setEmail(value); setEmailError(''); }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="nama@email.com"
          error={emailError}
          returnKeyType="next"
        />
        <TextField
          label="Kata sandi"
          value={password}
          onChangeText={(value) => { setPassword(value); setPasswordError(''); }}
          secureTextEntry
          textContentType="password"
          placeholder="Minimal 8 karakter"
          error={passwordError}
          onSubmitEditing={handleSubmit}
        />
        <PrimaryButton title="Masuk ke Baca" onPress={handleSubmit} loading={submitting} />
        <Text style={styles.footnote}>Akun ini dikelola orang tua atau pendamping. Profil anak dipilih setelah masuk.</Text>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1, justifyContent: 'center', gap: 20, paddingVertical: 26 },
  brandMark: { width: 62, height: 62, borderRadius: 22, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { color: colors.ink, fontSize: 34, fontWeight: '900' },
  footnote: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 8 },
});
