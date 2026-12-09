import { Redirect, Tabs } from 'expo-router';
import { LoadingState, Screen, colors } from '../../components/Ui';
import { useAuth } from '../../context/AuthContext';

export default function AppTabsLayout() {
  const { token, loading } = useAuth();
  if (loading) return <Screen><LoadingState message="Menyiapkan ruang belajar..." /></Screen>;
  if (!token) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.tealDark,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { height: 62, paddingTop: 7, paddingBottom: 8, backgroundColor: colors.white, borderTopColor: colors.border },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarLabel: 'Beranda' }} />
      <Tabs.Screen name="children" options={{ title: 'Anak', tabBarLabel: 'Anak' }} />
      <Tabs.Screen name="library" options={{ title: 'Pustaka', tabBarLabel: 'Pustaka' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progres', tabBarLabel: 'Progres' }} />
      <Tabs.Screen name="lesson" options={{ href: null }} />
      <Tabs.Screen name="quiz" options={{ href: null }} />
      <Tabs.Screen name="reading" options={{ href: null }} />
    </Tabs>
  );
}
