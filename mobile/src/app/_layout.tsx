import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { crew, useCrew } from '../data/store';
import { useColors } from '../ui/theme';

export default function RootLayout() {
  const C = useColors();
  const mode = useCrew((s) => s.mode);
  useEffect(() => { void crew.init(); }, []);

  if (mode === 'loading')
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style={C.dark ? "light" : "dark"} />
        <ActivityIndicator color={C.muted} />
      </View>
    );

  return (
    <>
      <StatusBar style={C.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="bot/[id]" />
        <Stack.Screen name="library/[id]" />
        <Stack.Screen name="browser/[id]" />
        <Stack.Screen name="apps" />
        <Stack.Screen name="permissions" />
        <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="incoming" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="new-bot" options={{ presentation: 'modal' }} />
        <Stack.Screen name="new-group" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}
