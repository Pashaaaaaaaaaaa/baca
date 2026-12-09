import { Redirect, Stack } from 'expo-router';
import { LoadingState, Screen, colors } from '../../components/Ui';
import { useAuth } from '../../context/AuthContext';

export default function AuthLayout() {
  const { token, loading } = useAuth();
  if (loading) return <Screen><LoadingState message="Menyiapkan ruang belajar..." /></Screen>;
  if (token) return <Redirect href="/(app)" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }} />;
}
