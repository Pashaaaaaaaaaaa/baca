import { Redirect } from 'expo-router';
import { LoadingState, Screen } from '../components/Ui';
import { useAuth } from '../context/AuthContext';

export default function IndexRoute() {
  const { token, loading } = useAuth();
  if (loading) return <Screen><LoadingState message="Menyiapkan ruang belajar..." /></Screen>;
  return <Redirect href={token ? '/(app)' : '/(auth)/login'} />;
}
