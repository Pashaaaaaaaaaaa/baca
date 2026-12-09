import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  ink: '#193A42',
  muted: '#637A7E',
  teal: '#167D78',
  tealDark: '#0E615F',
  mint: '#E5F4EF',
  paper: '#F7F8F3',
  white: '#FFFFFF',
  yellow: '#F6C65B',
  border: '#DCE7E2',
  error: '#A83434',
  errorBg: '#FCEBE8',
};

export function Screen({ children, scroll = true }: PropsWithChildren<{ scroll?: boolean }>) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : <View style={styles.screen}>{children}</View>}
    </SafeAreaView>
  );
}

export function PageTitle({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  return (
    <View style={styles.titleBlock}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function PrimaryButton({ title, onPress, disabled = false, loading = false }: {
  title: string; onPress: () => void; disabled?: boolean; loading?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.primaryButton, (disabled || loading) && styles.disabledButton, pressed && !disabled && styles.pressedButton]}
    >
      {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>{title}</Text>}
    </Pressable>
  );
}

export function SecondaryButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressedButton]}>
      <Text style={styles.secondaryButtonText}>{title}</Text>
    </Pressable>
  );
}

export function TextField({ label, error, keyboardType, multiline, ...props }: TextInputProps & {
  label: string; error?: string; keyboardType?: KeyboardTypeOptions;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        keyboardType={keyboardType}
        multiline={multiline}
        placeholderTextColor="#819397"
        style={[styles.input, multiline && styles.multilineInput, error && styles.inputError]}
        accessibilityLabel={label}
      />
      {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: object }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <View style={styles.sectionRow}><Text style={styles.sectionTitle}>{children}</Text>{action}</View>;
}

export function LoadingState({ message = 'Sedang memuat...' }: { message?: string }) {
  return <View style={styles.stateBox}><ActivityIndicator size="large" color={colors.teal} /><Text style={styles.stateText}>{message}</Text></View>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[styles.stateBox, styles.errorBox]}>
      <Text style={styles.stateTitle}>Belum berhasil</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? <SecondaryButton title="Coba lagi" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <View style={styles.stateBox}>
      <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>B</Text></View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateText}>{message}</Text>
      {action}
    </View>
  );
}

export function InlineNotice({ children, tone = 'info' }: PropsWithChildren<{ tone?: 'info' | 'error' | 'success' }>) {
  return <Text accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[styles.notice, tone === 'error' && styles.noticeError, tone === 'success' && styles.noticeSuccess]}>{children}</Text>;
}

export const uiStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  chip: { alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.mint, color: colors.tealDark, fontSize: 12, fontWeight: '700' },
  cardTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  screen: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 36, gap: 20, backgroundColor: colors.paper },
  titleBlock: { gap: 7, marginBottom: 2 },
  eyebrow: { color: colors.teal, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  pageTitle: { color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  primaryButton: { minHeight: 50, borderRadius: 15, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 13 },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  secondaryButton: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15, paddingVertical: 10 },
  secondaryButtonText: { color: colors.tealDark, fontSize: 14, fontWeight: '700' },
  disabledButton: { opacity: 0.56 },
  pressedButton: { opacity: 0.83 },
  field: { gap: 7 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 14, color: colors.ink, backgroundColor: colors.white, fontSize: 16 },
  multilineInput: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
  inputError: { borderColor: colors.error },
  fieldError: { color: colors.error, fontSize: 13 },
  card: { padding: 17, gap: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  stateBox: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, minHeight: 180, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  errorBox: { backgroundColor: colors.errorBg, borderColor: '#F3D2CC' },
  stateTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  errorText: { color: colors.error, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  emptyMark: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  emptyMarkText: { color: colors.tealDark, fontSize: 24, fontWeight: '900' },
  notice: { color: colors.tealDark, fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 12, backgroundColor: colors.mint },
  noticeError: { color: colors.error, backgroundColor: colors.errorBg },
  noticeSuccess: { color: '#27613F', backgroundColor: '#E7F5E8' },
});
