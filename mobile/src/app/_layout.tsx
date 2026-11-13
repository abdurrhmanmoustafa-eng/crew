import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { C } from '../ui/theme';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="incoming" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="new-bot" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}
